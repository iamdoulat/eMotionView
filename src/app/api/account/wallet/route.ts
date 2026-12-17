import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/server-auth';
import { getMongoDb } from '@/lib/mongodb';
import { enforceRateLimit } from '@/lib/rate-limit';
import { ensureCustomerWalletDoc, redeemWalletVoucher } from '@/lib/wallet-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const db = await getMongoDb();
    const customer = await ensureCustomerWalletDoc(db, {
      uid: user.uid,
      email: user.email,
    });

    const canonicalId = String(customer.uid || customer.id || customer._id);
    const txDocs = await db
      .collection('wallet_transactions')
      .find({
        $or: [
          { customerId: canonicalId },
          { customerId: user.uid },
          ...(user.email ? [{ customerEmail: user.email }, { customerEmail: user.email.toLowerCase() }] : []),
        ],
      })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();

    const transactions = (txDocs as any[]).map((tx) => ({
      id: String(tx.id || tx._id),
      customerId: String(tx.customerId || canonicalId),
      type: String(tx.type || 'credit'),
      amount: Number(tx.amount || 0),
      balanceBefore: Number(tx.balanceBefore || 0),
      balanceAfter: Number(tx.balanceAfter || 0),
      description: String(tx.description || ''),
      referenceId: tx.referenceId ? String(tx.referenceId) : undefined,
      voucherCode: tx.voucherCode ? String(tx.voucherCode) : undefined,
      createdAt: String(tx.createdAt || ''),
    }));

    return NextResponse.json({
      customerId: canonicalId,
      walletBalance: Math.round((Number(customer.walletBalance || 0)) * 100) / 100,
      transactions,
    });
  } catch (error: any) {
    console.error('Account wallet GET error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to load wallet.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, 'wallet-redeem', 12, 60_000);
  if (limited) return limited;

  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const body = await req.json();
    const code = String(body?.code || '').trim().toUpperCase();
    if (!code) {
      return NextResponse.json({ error: 'Please enter a voucher code.' }, { status: 400 });
    }

    const redeemed = await redeemWalletVoucher({
      code,
      customerIdentifier: {
        uid: user.uid,
        email: user.email,
      },
      actorEmail: user.email,
    });

    return NextResponse.json({
      success: true,
      voucherCode: redeemed.voucherCode,
      amount: redeemed.amount,
      walletBalance: redeemed.balanceAfter,
      transaction: redeemed.transaction,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Could not redeem voucher code.' },
      { status: 400 }
    );
  }
}
