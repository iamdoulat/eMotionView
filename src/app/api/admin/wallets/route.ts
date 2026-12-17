import { NextRequest, NextResponse } from 'next/server';
import { getMongoDb } from '@/lib/mongodb';
import { getStaffAndAdminIdentifiers, isAdminRole, requireAdmin } from '@/lib/server-auth';
import { applyWalletTransaction, redeemWalletVoucher } from '@/lib/wallet-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const db = await getMongoDb();
    const staffIds = await getStaffAndAdminIdentifiers();

    const [customerDocs, userDocs, txDocs, voucherDocs] = await Promise.all([
      db.collection('customers').find({}).toArray(),
      db.collection('users').find({}).toArray(),
      db.collection('wallet_transactions').find({}).sort({ createdAt: -1 }).limit(250).toArray(),
      db.collection('wallet_vouchers').find({}).sort({ createdAt: -1 }).toArray(),
    ]);

    const userMap = new Map<string, any>();
    for (const u of userDocs as any[]) {
      const uid = String(u.uid || u._id || '').trim();
      const emailLower = String(u.email || '').trim().toLowerCase();
      if (uid) userMap.set(uid, u);
      if (emailLower) userMap.set(emailLower, u);
    }

    const seedEmails = new Set([
      'olivia.martin@email.com',
      'jackson.lee@email.com',
      'isabella.nguyen@email.com',
    ]);

    const customers: any[] = [];
    for (const doc of customerDocs as any[]) {
      const uid = String(doc.uid || doc.id || doc._id || '').trim();
      const email = String(doc.email || '').trim();
      const emailLower = email.toLowerCase();

      if (!uid) continue;
      if (uid.endsWith('_seed_uid') || doc.isSeedDemo || seedEmails.has(emailLower)) continue;
      if (staffIds.uids.has(uid) || (emailLower && staffIds.emails.has(emailLower))) continue;
      const linkedUser = userMap.get(uid) || (emailLower ? userMap.get(emailLower) : undefined);
      if (isAdminRole(doc.role) || isAdminRole(linkedUser?.role)) continue;

      customers.push({
        id: uid,
        uid,
        name: String(doc.name || linkedUser?.name || email.split('@')[0] || 'Customer'),
        email,
        mobileNumber: String(
          doc.mobileNumber || doc.phoneNumber || doc.phone || doc.shippingAddress?.phone || ''
        ),
        walletBalance: Math.round((Number(doc.walletBalance || 0)) * 100) / 100,
        points: Number(doc.points || 0),
        status: doc.status === 'Inactive' ? 'Inactive' : 'Active',
      });
    }

    customers.sort((a, b) => b.walletBalance - a.walletBalance || a.name.localeCompare(b.name));

    const transactions = (txDocs as any[]).map((tx) => ({
      id: String(tx.id || tx._id),
      customerId: String(tx.customerId || ''),
      customerName: String(tx.customerName || 'Customer'),
      customerEmail: String(tx.customerEmail || ''),
      type: String(tx.type || 'credit'),
      amount: Number(tx.amount || 0),
      balanceBefore: Number(tx.balanceBefore || 0),
      balanceAfter: Number(tx.balanceAfter || 0),
      description: String(tx.description || ''),
      referenceId: tx.referenceId ? String(tx.referenceId) : undefined,
      voucherCode: tx.voucherCode ? String(tx.voucherCode) : undefined,
      createdBy: tx.createdBy ? String(tx.createdBy) : undefined,
      createdAt: String(tx.createdAt || ''),
    }));

    const vouchers = (voucherDocs as any[]).map((v) => ({
      id: String(v.id || v._id),
      code: String(v.code || ''),
      amount: Number(v.amount || 0),
      description: String(v.description || ''),
      maxUses: v.maxUses ?? null,
      usedCount: Number(v.usedCount || 0),
      expiresAt: v.expiresAt || null,
      isActive: v.isActive !== false,
      createdBy: v.createdBy ? String(v.createdBy) : '',
      createdAt: String(v.createdAt || ''),
    }));

    const totalBalance = Math.round(customers.reduce((s, c) => s + c.walletBalance, 0) * 100) / 100;
    const totalCredited =
      Math.round(
        transactions
          .filter((t) => t.type !== 'debit')
          .reduce((s, t) => s + Number(t.amount || 0), 0) * 100
      ) / 100;
    const totalDebited =
      Math.round(
        transactions
          .filter((t) => t.type === 'debit')
          .reduce((s, t) => s + Number(t.amount || 0), 0) * 100
      ) / 100;

    return NextResponse.json({
      customers,
      transactions,
      vouchers,
      stats: {
        totalBalance,
        activeWallets: customers.filter((c) => c.walletBalance > 0).length,
        totalCredited,
        totalDebited,
        activeVouchers: vouchers.filter((v) => v.isActive).length,
      },
    });
  } catch (error: any) {
    console.error('Admin wallets GET error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to load customer wallets.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const action = String(body?.action || '').trim();
    const customerId = String(body?.customerId || '').trim();
    const customerEmail = String(body?.customerEmail || '').trim();
    const customerName = String(body?.customerName || '').trim();

    if (!customerId && !customerEmail) {
      return NextResponse.json({ error: 'Please select a customer.' }, { status: 400 });
    }

    if (action === 'apply_voucher') {
      const code = String(body?.voucherCode || '').trim().toUpperCase();
      const result = await redeemWalletVoucher({
        code,
        customerIdentifier: { uid: customerId, id: customerId, email: customerEmail, name: customerName },
        actorEmail: admin.email || admin.uid,
      });
      return NextResponse.json({ success: true, ...result });
    }

    const amount = Number(body?.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: 'Enter a valid positive amount.' }, { status: 400 });
    }

    const description = String(body?.description || '').trim();
    const referenceId = String(body?.referenceId || '').trim() || undefined;

    if (action === 'add') {
      const res = await applyWalletTransaction({
        customerIdentifier: { uid: customerId, id: customerId, email: customerEmail, name: customerName },
        type: 'credit',
        amount,
        description: description || 'Admin added wallet balance',
        referenceId,
        createdBy: admin.email || admin.uid,
      });
      return NextResponse.json({ success: true, ...res });
    }

    if (action === 'refund' || action === 'return_refund') {
      const res = await applyWalletTransaction({
        customerIdentifier: { uid: customerId, id: customerId, email: customerEmail, name: customerName },
        type: 'refund',
        amount,
        description: description || 'Order return refund credited to wallet',
        referenceId,
        createdBy: admin.email || admin.uid,
      });
      return NextResponse.json({ success: true, ...res });
    }

    if (action === 'deduct' || action === 'return_balance') {
      const res = await applyWalletTransaction({
        customerIdentifier: { uid: customerId, id: customerId, email: customerEmail, name: customerName },
        type: 'debit',
        amount,
        description: description || 'Balance returned / withdrawn by Admin',
        referenceId,
        createdBy: admin.email || admin.uid,
      });
      return NextResponse.json({ success: true, ...res });
    }

    return NextResponse.json({ error: 'Unsupported wallet action.' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Wallet operation failed.' },
      { status: 400 }
    );
  }
}
