import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, isAdminRole } from '@/lib/server-auth';
import { enforceRateLimit } from '@/lib/rate-limit';
import { getMongoDb } from '@/lib/mongodb';
import { getDecryptedBkashConfig, grantBkashToken, queryBkashPayment } from '@/lib/payment-gateways';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, 'bkash-query', 20, 60_000);
  if (limited) return limited;

  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const body = await req.json();
    const paymentID = typeof body?.paymentID === 'string' ? body.paymentID.trim() : '';
    if (!paymentID) {
      return NextResponse.json({ error: 'Payment ID is required' }, { status: 400 });
    }

    if (!isAdminRole(user.role)) {
      const db = await getMongoDb();
      const pending = await db.collection('pending_orders').findOne({ _id: paymentID as any, gateway: 'bkash' });
      if (!pending || pending.userId !== user.uid) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    }

    const cfg = await getDecryptedBkashConfig();
    if (!cfg) {
      return NextResponse.json({ error: 'bKash settings not configured' }, { status: 400 });
    }

    const tokenData = await grantBkashToken(cfg);
    const result = await queryBkashPayment(cfg, tokenData.id_token, paymentID);
    return NextResponse.json(result);
  } catch (error: any) {
    console.error('bKash query payment error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to query bKash payment' },
      { status: 500 }
    );
  }
}
