import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getMongoDb, normalizeMongoFilter } from '@/lib/mongodb';
import { requireAdmin } from '@/lib/server-auth';
import {
  generateMembershipCardNumber,
  normalizeMobileForMatch,
  type MembershipCardTheme,
} from '@/lib/membership';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PLANS_COLLECTION = 'membership_plans';
const MEMBERS_COLLECTION = 'memberships';

const VALID_THEMES = new Set<MembershipCardTheme>(['violet', 'emerald', 'amber', 'slate', 'rose']);

function cleanPlan(d: any) {
  return {
    id: String(d._id || d.id),
    name: String(d.name || ''),
    tierType: d.tierType === 'paid' ? 'paid' : 'free',
    discountPercent: Math.max(0, Math.min(100, Number(d.discountPercent) || 0)),
    fee: Math.max(0, Number(d.fee) || 0),
    durationDays: Math.max(0, Math.floor(Number(d.durationDays) || 0)),
    benefits: String(d.benefits || ''),
    theme: VALID_THEMES.has(d.theme) ? d.theme : d.tierType === 'paid' ? 'amber' : 'emerald',
    isActive: d.isActive !== false,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}

function cleanMember(d: any) {
  return {
    id: String(d._id || d.id),
    customerId: d.customerId ? String(d.customerId) : '',
    customerName: String(d.customerName || ''),
    mobileNumber: String(d.mobileNumber || ''),
    normalizedMobile: String(d.normalizedMobile || normalizeMobileForMatch(d.mobileNumber)),
    email: String(d.email || ''),
    avatar: String(d.avatar || ''),
    planId: String(d.planId || ''),
    planName: String(d.planName || ''),
    tierType: d.tierType === 'paid' ? 'paid' : 'free',
    discountPercent: Math.max(0, Math.min(100, Number(d.discountPercent) || 0)),
    theme: VALID_THEMES.has(d.theme) ? d.theme : d.tierType === 'paid' ? 'amber' : 'emerald',
    cardNumber: String(d.cardNumber || ''),
    status: d.status === 'expired' || d.status === 'suspended' ? d.status : 'active',
    feePaid: Math.max(0, Number(d.feePaid) || 0),
    startedAt: String(d.startedAt || d.createdAt || new Date().toISOString()),
    expiresAt: d.expiresAt ? String(d.expiresAt) : undefined,
    notes: String(d.notes || ''),
    totalSavings: Math.max(0, Number(d.totalSavings) || 0),
    usageCount: Math.max(0, Math.floor(Number(d.usageCount) || 0)),
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const db = await getMongoDb();
    const [planDocs, memberDocs, customerDocs] = await Promise.all([
      db.collection(PLANS_COLLECTION).find({}).sort({ discountPercent: 1 }).toArray(),
      db.collection(MEMBERS_COLLECTION).find({}).sort({ createdAt: -1 }).toArray(),
      db
        .collection('customers')
        .find({})
        .project({ _id: 1, id: 1, uid: 1, name: 1, email: 1, mobileNumber: 1, avatar: 1, points: 1 })
        .limit(500)
        .toArray(),
    ]);

    const pointsByCustId = new Map<string, number>();
    const pointsByMobile = new Map<string, number>();
    const pointsByEmail = new Map<string, number>();
    let totalClubPoints = 0;

    const cleanedCustomers = customerDocs.map((c: any) => {
      const id = String(c.uid || c.id || c._id);
      const pts = Math.max(0, Number(c.points || 0));
      totalClubPoints += pts;
      pointsByCustId.set(id, pts);
      if (c._id) pointsByCustId.set(String(c._id), pts);
      const norm = normalizeMobileForMatch(c.mobileNumber);
      if (norm) pointsByMobile.set(norm, pts);
      if (c.email) pointsByEmail.set(String(c.email).toLowerCase(), pts);
      return {
        id,
        name: String(c.name || ''),
        email: String(c.email || ''),
        mobileNumber: String(c.mobileNumber || ''),
        avatar: String(c.avatar || ''),
        points: pts,
      };
    });

    const enrichedMembers = memberDocs.map((d: any) => {
      const m = cleanMember(d);
      const pts =
        (m.customerId && pointsByCustId.get(m.customerId)) ??
        (m.normalizedMobile && pointsByMobile.get(m.normalizedMobile)) ??
        (m.email && pointsByEmail.get(m.email.toLowerCase())) ??
        0;
      return {
        ...m,
        points: Number(pts) || 0,
      };
    });

    return NextResponse.json({
      plans: planDocs.map(cleanPlan),
      members: enrichedMembers,
      customers: cleanedCustomers,
      totalClubPoints,
    });
  } catch (err: any) {
    console.error('GET /api/admin/memberships error:', err);
    return NextResponse.json({ error: err?.message || 'Failed to load memberships' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const kind = body?.kind === 'plan' ? 'plan' : 'member';
    const db = await getMongoDb();
    const nowIso = new Date().toISOString();

    if (kind === 'plan') {
      const name = String(body.name || '').trim();
      if (!name) return NextResponse.json({ error: 'Plan name is required' }, { status: 400 });
      const id = body.id ? String(body.id) : `mplan_${crypto.randomUUID().slice(0, 8)}`;
      const tierType = body.tierType === 'paid' ? 'paid' : 'free';
      const payload = {
        id,
        name,
        tierType,
        discountPercent: Math.max(0, Math.min(100, Number(body.discountPercent) || 0)),
        fee: tierType === 'paid' ? Math.max(0, Number(body.fee) || 0) : 0,
        durationDays: Math.max(0, Math.floor(Number(body.durationDays) || 0)),
        benefits: String(body.benefits || '').trim(),
        theme: VALID_THEMES.has(body.theme) ? body.theme : tierType === 'paid' ? 'amber' : 'emerald',
        isActive: body.isActive !== false,
        updatedAt: nowIso,
      };

      if (body.id) {
        await db.collection(PLANS_COLLECTION).updateOne(
          normalizeMongoFilter({ _id: id } as any),
          { $set: payload },
          { upsert: true }
        );
        // Keep enrolled members synced with updated plan metadata
        await db.collection(MEMBERS_COLLECTION).updateMany(
          { planId: id },
          {
            $set: {
              planName: payload.name,
              tierType: payload.tierType,
              discountPercent: payload.discountPercent,
              theme: payload.theme,
              updatedAt: nowIso,
            },
          }
        );
      } else {
        await db.collection(PLANS_COLLECTION).insertOne({
          ...payload,
          _id: id as any,
          createdAt: nowIso,
        });
      }

      return NextResponse.json({ success: true, plan: cleanPlan(payload) });
    }

    // Create / Update member
    const mobileNumber = String(body.mobileNumber || '').trim();
    const normalizedMobile = normalizeMobileForMatch(mobileNumber);
    if (!normalizedMobile) {
      return NextResponse.json({ error: 'Valid mobile number is required for membership' }, { status: 400 });
    }
    const customerName = String(body.customerName || '').trim();
    if (!customerName) {
      return NextResponse.json({ error: 'Customer name is required' }, { status: 400 });
    }

    let planDoc: any = null;
    if (body.planId) {
      planDoc = await db.collection(PLANS_COLLECTION).findOne(normalizeMongoFilter({ _id: String(body.planId) } as any));
    }

    const tierType = body.tierType === 'paid' || planDoc?.tierType === 'paid' ? 'paid' : 'free';
    const discountPercent =
      body.discountPercent !== undefined
        ? Math.max(0, Math.min(100, Number(body.discountPercent) || 0))
        : Math.max(0, Math.min(100, Number(planDoc?.discountPercent) || 0));
    const theme: MembershipCardTheme = VALID_THEMES.has(body.theme)
      ? body.theme
      : VALID_THEMES.has(planDoc?.theme)
        ? planDoc.theme
        : tierType === 'paid'
          ? 'amber'
          : 'emerald';

    const id = body.id ? String(body.id) : `mem_${crypto.randomUUID().slice(0, 10)}`;
    const existing = body.id
      ? await db.collection(MEMBERS_COLLECTION).findOne(normalizeMongoFilter({ _id: id } as any))
      : await db.collection(MEMBERS_COLLECTION).findOne({ normalizedMobile });

    const finalId = existing ? String(existing._id || existing.id) : id;
    const durationDays = Number(planDoc?.durationDays || 0);
    const startedAt = body.startedAt || existing?.startedAt || nowIso;
    const computedExpiresAt =
      body.expiresAt !== undefined
        ? body.expiresAt || undefined
        : durationDays > 0
          ? new Date(new Date(startedAt).getTime() + durationDays * 86400_000).toISOString()
          : undefined;

    const payload = {
      id: finalId,
      customerId: String(body.customerId || existing?.customerId || '').trim(),
      customerName,
      mobileNumber,
      normalizedMobile,
      email: String(body.email || existing?.email || '').trim(),
      avatar: String(body.avatar || existing?.avatar || '').trim(),
      planId: String(body.planId || planDoc?.id || existing?.planId || ''),
      planName: String(body.planName || planDoc?.name || existing?.planName || (tierType === 'paid' ? 'Paid Member' : 'Free Member')),
      tierType,
      discountPercent,
      theme,
      cardNumber: String(body.cardNumber || existing?.cardNumber || generateMembershipCardNumber()),
      status: body.status === 'expired' || body.status === 'suspended' ? body.status : 'active',
      feePaid: Math.max(0, Number(body.feePaid ?? planDoc?.fee ?? existing?.feePaid ?? 0) || 0),
      startedAt,
      ...(computedExpiresAt ? { expiresAt: computedExpiresAt } : {}),
      notes: String(body.notes || existing?.notes || '').trim(),
      totalSavings: Math.max(0, Number(existing?.totalSavings || 0)),
      usageCount: Math.max(0, Math.floor(Number(existing?.usageCount || 0))),
      updatedAt: nowIso,
    };

    if (existing) {
      await db.collection(MEMBERS_COLLECTION).updateOne(
        { _id: existing._id },
        { $set: payload }
      );
    } else {
      await db.collection(MEMBERS_COLLECTION).insertOne({
        ...payload,
        _id: finalId as any,
        createdAt: nowIso,
      });
    }

    return NextResponse.json({ success: true, member: cleanMember(payload) });
  } catch (err: any) {
    console.error('POST /api/admin/memberships error:', err);
    return NextResponse.json({ error: err?.message || 'Failed to save membership' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const kind = req.nextUrl.searchParams.get('kind') === 'plan' ? 'plan' : 'member';
    const id = req.nextUrl.searchParams.get('id') || '';
    if (!id) return NextResponse.json({ error: 'Missing id' }, { status: 400 });

    const db = await getMongoDb();
    const coll = kind === 'plan' ? PLANS_COLLECTION : MEMBERS_COLLECTION;
    await db.collection(coll).deleteOne(normalizeMongoFilter({ _id: id } as any));
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to delete' }, { status: 500 });
  }
}
