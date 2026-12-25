import { NextRequest, NextResponse } from 'next/server';
import { getMongoDb, normalizeMongoFilter } from '@/lib/mongodb';
import { isMembershipActive, normalizeMobileForMatch } from '@/lib/membership';
import {
  getStaffAndAdminIdentifiers,
  isAdminRole,
  requireAdmin,
} from '@/lib/server-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export interface EnrichedAdminCustomer {
  id: string;
  uid: string;
  name: string;
  email: string;
  avatar: string;
  role: 'Customer';
  status: 'Active' | 'Inactive';
  mobileNumber: string;
  country: string;
  city: string;
  points: number;
  walletBalance: number;
  membership?: {
    planName: string;
    tierType: 'free' | 'paid';
    discountPercent: number;
    cardNumber: string;
  } | null;
  ordersCount: number;
  totalSpent: number;
  wishlistCount: number;
  cartItemsCount: number;
  registeredDate: string;
  lastLogin: string;
}

function safeIso(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && raw.trim()) {
    const ms = Date.parse(raw);
    if (Number.isFinite(ms)) return new Date(ms).toISOString();
  }
  return fallback;
}

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const db = await getMongoDb();
    const staffIds = await getStaffAndAdminIdentifiers();

    // Remove any seeded placeholder demo customers from MongoDB so demo rows never reappear
    await db.collection('customers').deleteMany({
      $or: [
        { uid: { $regex: '_seed_uid$' } },
        { id: { $regex: '_seed_uid$' } },
        { isSeedDemo: true },
        { email: { $in: ['olivia.martin@email.com', 'jackson.lee@email.com', 'isabella.nguyen@email.com'] } },
      ],
    });

    const [customerDocs, userDocs, orderDocs, cartDocs, wishlistDocs, membershipDocs] = await Promise.all([
      db.collection('customers').find({}).toArray(),
      db.collection('users').find({}).toArray(),
      db
        .collection('orders')
        .find({ status: { $ne: 'Cancelled' } })
        .project({
          userId: 1,
          customerEmail: 1,
          customerName: 1,
          customerPhone: 1,
          customerAvatar: 1,
          shippingAddress: 1,
          date: 1,
          total: 1,
        })
        .toArray(),
      db
        .collection('user_carts')
        .find({})
        .project({ _id: 1, userId: 1, userEmail: 1, userPhone: 1, items: 1 })
        .toArray(),
      db
        .collection('wishlists')
        .find({})
        .project({ _id: 1, userId: 1, productIds: 1 })
        .toArray(),
      db.collection('memberships').find({}).toArray(),
    ]);

    const membershipByCustId = new Map<string, any>();
    const membershipByMobile = new Map<string, any>();
    const membershipByEmail = new Map<string, any>();
    for (const m of membershipDocs as any[]) {
      if (!isMembershipActive(m)) continue;
      const summary = {
        planName: String(m.planName || 'Member'),
        tierType: m.tierType === 'paid' ? 'paid' : 'free',
        discountPercent: Math.max(0, Math.min(100, Number(m.discountPercent) || 0)),
        cardNumber: String(m.cardNumber || ''),
      };
      if (m.customerId) membershipByCustId.set(String(m.customerId), summary);
      const norm = normalizeMobileForMatch(m.normalizedMobile || m.mobileNumber);
      if (norm) membershipByMobile.set(norm, summary);
      if (m.email) membershipByEmail.set(String(m.email).toLowerCase(), summary);
    }

    const seedDemoEmails = new Set([
      'olivia.martin@email.com',
      'jackson.lee@email.com',
      'isabella.nguyen@email.com',
    ]);
    const isSeedDemo = (id: string, emailLower: string, doc?: Record<string, any>) => {
      if (doc?.isSeedDemo === true || doc?.isDemo === true) return true;
      if (id && (id.endsWith('_seed_uid') || id.startsWith('cust_seed_'))) return true;
      if (emailLower && seedDemoEmails.has(emailLower)) return true;
      return false;
    };

    // Include real Firebase Auth registered accounts (if Firebase Admin SDK is active)
    let firebaseAuthUsers: Record<string, any>[] = [];
    try {
      const { auth } = await import('@/lib/firebase-admin');
      if (auth && typeof auth.listUsers === 'function') {
        const listResult = await auth.listUsers(1000);
        firebaseAuthUsers = (listResult.users || []).map((fbUser) => ({
          uid: fbUser.uid,
          id: fbUser.uid,
          name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Registered Customer',
          email: fbUser.email || '',
          mobileNumber: fbUser.phoneNumber || '',
          avatar: fbUser.photoURL || '',
          registeredDate: fbUser.metadata?.creationTime || new Date().toISOString(),
          lastLogin: fbUser.metadata?.lastSignInTime || fbUser.metadata?.creationTime || new Date().toISOString(),
          status: fbUser.disabled ? 'Inactive' : 'Active',
          role: 'Customer',
        }));
      }
    } catch {
      // Ignore if Firebase Admin credentials are unavailable in this environment
    }

    // Merge all non-staff, non-admin, non-demo accounts cleanly (All are Customers except Staff & Admin)
    const customerMap = new Map<string, any>();
    const emailToId = new Map<string, string>();

    for (const raw of [...firebaseAuthUsers, ...userDocs, ...customerDocs]) {
      const doc = raw as Record<string, any>;
      const rawId = String(doc.uid || doc._id || doc.id || '').trim();
      const email = String(doc.email || '').trim();
      const emailLower = email.toLowerCase();

      if (!rawId && !emailLower) continue;
      if (isAdminRole(doc.role)) continue;
      if (rawId && staffIds.uids.has(rawId)) continue;
      if (emailLower && staffIds.emails.has(emailLower)) continue;
      if (isSeedDemo(rawId, emailLower, doc)) continue;

      const resolvedId = (emailLower && emailToId.get(emailLower)) || rawId || `cust_${emailLower}`;
      const existing = customerMap.get(resolvedId) || {};
      const pickNonEmpty = (...vals: unknown[]) => {
        for (const v of vals) {
          if (typeof v === 'string' && v.trim()) return v.trim();
        }
        return '';
      };
      const mergedPhone = pickNonEmpty(
        doc.mobileNumber,
        doc.phoneNumber,
        doc.phone,
        doc.shippingAddress?.mobileNumber,
        doc.shippingAddress?.phone,
        existing.mobileNumber,
        existing.phoneNumber,
        existing.phone,
        existing.shippingAddress?.mobileNumber,
        existing.shippingAddress?.phone
      );
      customerMap.set(resolvedId, {
        ...existing,
        ...doc,
        id: resolvedId,
        uid: existing.uid || doc.uid || resolvedId,
        email: doc.email || existing.email || '',
        name:
          doc.name && doc.name !== 'Registered Customer'
            ? doc.name
            : existing.name || doc.name || email.split('@')[0] || 'Customer',
        mobileNumber: mergedPhone,
        country: pickNonEmpty(doc.country, doc.shippingAddress?.country, existing.country, existing.shippingAddress?.country),
        city: pickNonEmpty(doc.city, doc.shippingAddress?.city, existing.city, existing.shippingAddress?.city),
        avatar: pickNonEmpty(doc.avatar, doc.photoURL, existing.avatar, existing.photoURL),
        shippingAddress: doc.shippingAddress || existing.shippingAddress,
      });
      if (emailLower) {
        emailToId.set(emailLower, resolvedId);
      }
    }

    // Also include real customers who have placed non-cancelled orders without an explicit profile doc
    for (const ord of orderDocs as any[]) {
      const orderUid = String(ord.userId || '').trim();
      const orderEmail = String(ord.customerEmail || '').trim();
      const orderEmailLower = orderEmail.toLowerCase();
      if (!orderUid && !orderEmailLower) continue;
      if (orderUid === 'guest' && !orderEmailLower) continue;
      if (orderUid && staffIds.uids.has(orderUid)) continue;
      if (orderEmailLower && staffIds.emails.has(orderEmailLower)) continue;
      if (isSeedDemo(orderUid, orderEmailLower)) continue;

      const existingKey =
        (orderUid && orderUid !== 'guest' && customerMap.has(orderUid) ? orderUid : '') ||
        (orderEmailLower && emailToId.get(orderEmailLower)) ||
        '';

      if (existingKey) {
        const existing = customerMap.get(existingKey);
        if (existing) {
          if (!existing.mobileNumber && (ord.customerPhone || ord.shippingAddress?.phone)) {
            existing.mobileNumber = ord.customerPhone || ord.shippingAddress?.phone;
          }
          if (!existing.country && ord.shippingAddress?.country) {
            existing.country = ord.shippingAddress.country;
          }
          if (!existing.shippingAddress && ord.shippingAddress) {
            existing.shippingAddress = ord.shippingAddress;
          }
        }
        continue;
      }

      const synthId =
        orderUid && orderUid !== 'guest'
          ? orderUid
          : `order_cust_${orderEmailLower || String(ord._id)}`;
      customerMap.set(synthId, {
        id: synthId,
        uid: orderUid && orderUid !== 'guest' ? orderUid : synthId,
        name: ord.customerName || ord.shippingAddress?.name || orderEmail.split('@')[0] || 'Customer',
        email: orderEmail,
        mobileNumber: ord.customerPhone || ord.shippingAddress?.phone || '',
        country: ord.shippingAddress?.country || '',
        avatar: ord.customerAvatar || '',
        shippingAddress: ord.shippingAddress,
        registeredDate: ord.date || new Date().toISOString(),
        lastLogin: ord.date || new Date().toISOString(),
        status: 'Active',
        role: 'Customer',
        points: 0,
      });
      if (orderEmailLower) {
        emailToId.set(orderEmailLower, synthId);
      }
    }

    // Aggregate order metrics by userId and fallback email
    const ordersByUid = new Map<string, { count: number; totalSpent: number }>();
    const ordersByEmail = new Map<string, { count: number; totalSpent: number }>();
    for (const ord of orderDocs as any[]) {
      const uid = String(ord.userId || '').trim();
      const email = String(ord.customerEmail || '').trim().toLowerCase();
      const amount = Number(ord.total || 0);
      if (uid) {
        const cur = ordersByUid.get(uid) || { count: 0, totalSpent: 0 };
        cur.count += 1;
        cur.totalSpent += Number.isFinite(amount) ? amount : 0;
        ordersByUid.set(uid, cur);
      } else if (email) {
        const cur = ordersByEmail.get(email) || { count: 0, totalSpent: 0 };
        cur.count += 1;
        cur.totalSpent += Number.isFinite(amount) ? amount : 0;
        ordersByEmail.set(email, cur);
      }
    }

    const cartCountByUid = new Map<string, number>();
    const phoneByUid = new Map<string, string>();
    const phoneByEmail = new Map<string, string>();
    for (const c of cartDocs as any[]) {
      const uid = String(c.userId || c._id || '').trim();
      const cEmail = String(c.userEmail || '').trim().toLowerCase();
      const qty = Array.isArray(c.items)
        ? c.items.reduce((s: number, it: any) => s + Math.max(1, Number(it?.quantity || 1)), 0)
        : 0;
      const cPhone = String(c.userPhone || '').trim();
      if (uid) {
        cartCountByUid.set(uid, qty);
        if (cPhone) phoneByUid.set(uid, cPhone);
      }
      if (cEmail && cPhone) {
        phoneByEmail.set(cEmail, cPhone);
      }
    }

    const wishlistCountByUid = new Map<string, number>();
    for (const w of wishlistDocs as any[]) {
      const uid = String(w.userId || w._id || '').trim();
      const cnt = Array.isArray(w.productIds) ? w.productIds.length : 0;
      if (uid) wishlistCountByUid.set(uid, cnt);
    }

    const nowIso = new Date().toISOString();
    const customers: EnrichedAdminCustomer[] = [];

    for (const doc of customerMap.values()) {
      const id = String(doc.id || doc._id || '').trim();
      const email = String(doc.email || '').trim();
      const fullNameParts = [doc.firstName, doc.lastName].filter(Boolean).join(' ').trim();
      const name = String(
        doc.name || doc.displayName || fullNameParts || email.split('@')[0] || 'Customer'
      ).trim();
      const mobileNumber = String(
        doc.mobileNumber ||
          doc.phoneNumber ||
          doc.phone ||
          doc.shippingAddress?.mobileNumber ||
          doc.shippingAddress?.phone ||
          phoneByUid.get(id) ||
          (email ? phoneByEmail.get(email.toLowerCase()) : '') ||
          ''
      ).trim();
      const country = String(doc.shippingAddress?.country || doc.country || 'Bangladesh').trim();
      const city = String(doc.shippingAddress?.city || doc.city || '').trim();
      const ordStats =
        ordersByUid.get(id) || (email ? ordersByEmail.get(email.toLowerCase()) : undefined) || { count: 0, totalSpent: 0 };

      const registeredDate = safeIso(doc.registeredDate || doc.createdAt, nowIso);
      const lastLogin = safeIso(doc.lastLogin || doc.updatedAt, registeredDate);
      const normMobile = normalizeMobileForMatch(mobileNumber);
      const membership =
        membershipByCustId.get(id) ||
        (normMobile ? membershipByMobile.get(normMobile) : undefined) ||
        (email ? membershipByEmail.get(email.toLowerCase()) : undefined) ||
        null;

      customers.push({
        id,
        uid: id,
        name,
        email,
        avatar: String(doc.avatar || ''),
        role: 'Customer',
        status: doc.status === 'Inactive' ? 'Inactive' : 'Active',
        mobileNumber,
        country,
        city,
        points: Math.max(0, Number(doc.points || 0)),
        walletBalance: Math.round(Math.max(0, Number(doc.walletBalance || 0)) * 100) / 100,
        membership,
        ordersCount: ordStats.count,
        totalSpent: Math.round(ordStats.totalSpent * 100) / 100,
        wishlistCount: wishlistCountByUid.get(id) || 0,
        cartItemsCount: cartCountByUid.get(id) || 0,
        registeredDate,
        lastLogin,
      });
    }

    customers.sort((a, b) => Date.parse(b.registeredDate) - Date.parse(a.registeredDate));

    const activeCustomers = customers.filter((c) => c.status === 'Active').length;
    const buyingCustomers = customers.filter((c) => c.ordersCount > 0).length;
    const totalSpent =
      Math.round(customers.reduce((s, c) => s + c.totalSpent, 0) * 100) / 100;
    const totalPoints = customers.reduce((s, c) => s + c.points, 0);

    return NextResponse.json({
      customers,
      stats: {
        totalCustomers: customers.length,
        activeCustomers,
        inactiveCustomers: customers.length - activeCustomers,
        buyingCustomers,
        totalSpent,
        totalPoints,
      },
    });
  } catch (error: any) {
    console.error('Admin customers GET error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to load customers' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const id = String(body?.id || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Customer id is required' }, { status: 400 });
    }

    const db = await getMongoDb();
    const updates: Record<string, any> = {
      role: 'Customer',
      updatedAt: new Date().toISOString(),
    };
    if (typeof body.name === 'string' && body.name.trim()) updates.name = body.name.trim();
    if (typeof body.email === 'string') updates.email = body.email.trim();
    if (typeof body.mobileNumber === 'string') updates.mobileNumber = body.mobileNumber.trim();
    if (body.status === 'Active' || body.status === 'Inactive') updates.status = body.status;
    if (typeof body.points === 'number' && Number.isFinite(body.points)) {
      updates.points = Math.max(0, Math.round(body.points));
    }
    if (typeof body.country === 'string' && body.country.trim()) {
      updates['shippingAddress.country'] = body.country.trim();
    }

    const emailForMatch = typeof body.email === 'string' ? body.email.trim() : '';
    const matchClauses: any[] = [{ _id: id as any }, { uid: id }, { id }];
    if (emailForMatch) {
      matchClauses.push({ email: emailForMatch }, { email: emailForMatch.toLowerCase() });
    }
    const existingCust = await db
      .collection('customers')
      .findOne(normalizeMongoFilter({ $or: matchClauses } as any));

    // Enforce unique normalized mobile number across all customers
    if (typeof updates.mobileNumber === 'string' && updates.mobileNumber) {
      const targetNorm = normalizeMobileForMatch(updates.mobileNumber);
      if (targetNorm) {
        const currentIdStr = existingCust ? String(existingCust._id) : id;
        const currentUidStr = existingCust?.uid ? String(existingCust.uid) : id;
        const allCustomersWithPhone = await db
          .collection('customers')
          .find({ mobileNumber: { $exists: true, $ne: '' } })
          .project({ _id: 1, uid: 1, name: 1, mobileNumber: 1 })
          .toArray();
        const conflict = (allCustomersWithPhone as any[]).find((c) => {
          const cid = String(c._id || '');
          const cuid = String(c.uid || '');
          if (cid === currentIdStr || cuid === currentUidStr || cid === id || cuid === id) return false;
          return normalizeMobileForMatch(c.mobileNumber) === targetNorm;
        });
        if (conflict) {
          return NextResponse.json(
            {
              error: `Mobile number "${updates.mobileNumber}" is already assigned to "${conflict.name || 'another customer'}". Each customer must have a unique mobile number.`,
            },
            { status: 409 }
          );
        }
        updates.normalizedMobile = targetNorm;
      }
    }

    if (existingCust) {
      await db.collection('customers').updateOne(
        { _id: existingCust._id },
        { $set: updates }
      );
    } else {
      await db.collection('customers').updateOne(
        { _id: id as any },
        { $set: { ...updates, uid: id } },
        { upsert: true }
      );
    }

    if (typeof updates.mobileNumber === 'string') {
      await db.collection('users').updateOne(
        normalizeMongoFilter({ $or: matchClauses } as any),
        { $set: { mobileNumber: updates.mobileNumber, phone: updates.mobileNumber } }
      );
      await db.collection('user_carts').updateMany(
        { $or: [{ _id: id as any }, { userId: id }, ...(emailForMatch ? [{ userEmail: emailForMatch }, { userEmail: emailForMatch.toLowerCase() }] : [])] },
        { $set: { userPhone: updates.mobileNumber } }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Admin customers PATCH error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to update customer' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const id = req.nextUrl.searchParams.get('id')?.trim() || '';
    if (!id) {
      return NextResponse.json({ error: 'Customer id is required' }, { status: 400 });
    }

    const db = await getMongoDb();
    await Promise.all([
      db.collection('customers').deleteOne(normalizeMongoFilter({ $or: [{ _id: id as any }, { uid: id }] } as any)),
      db.collection('user_carts').deleteOne({ _id: id as any }),
      db.collection('wishlists').deleteOne({ _id: id as any }),
    ]);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Admin customers DELETE error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to delete customer' },
      { status: 500 }
    );
  }
}
