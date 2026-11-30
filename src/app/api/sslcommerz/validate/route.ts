import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/server-auth';
import { enforceRateLimit } from '@/lib/rate-limit';
import {
  finalizePendingGatewayOrder,
  getDecryptedSslcommerzConfig,
  validateSslcommerzTransaction,
} from '@/lib/payment-gateways';
import { generateTransactionId } from '@/lib/trx-id';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, 'sslcommerz-validate', 15, 60_000);
  if (limited) return limited;

  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    }

    const body = await req.json();
    const val_id = typeof body?.val_id === 'string' ? body.val_id.trim() : '';
    if (!val_id) {
      return NextResponse.json({ success: false, error: 'Validation ID is required.' }, { status: 400 });
    }

    const cfg = await getDecryptedSslcommerzConfig();
    if (!cfg) {
      return NextResponse.json({ success: false, error: 'SSLCommerz settings not configured.' }, { status: 400 });
    }

    const validated = await validateSslcommerzTransaction(cfg, val_id);
    if (validated.status !== 'VALID' && validated.status !== 'VALIDATED') {
      return NextResponse.json(
        { success: false, error: 'SSLCommerz payment validation failed.' },
        { status: 400 }
      );
    }

    const tranId = String(validated.tran_id || '').trim();
    if (!tranId) {
      return NextResponse.json({ success: false, error: 'Missing transaction reference from SSLCommerz.' }, { status: 400 });
    }

    const curr = String(validated.currency_type || validated.currency || 'BDT').toUpperCase();
    if (curr !== 'BDT') {
      return NextResponse.json({ success: false, error: 'Currency mismatch on payment validation.' }, { status: 400 });
    }

    const verifiedAmount = parseFloat(String(validated.amount ?? '0'));
    const uniqueTrxId = validated.bank_tran_id || validated.tran_id || generateTransactionId('sslcommerz');

    const finalized = await finalizePendingGatewayOrder({
      pendingKey: tranId,
      gateway: 'sslcommerz',
      actorUser: user,
      verifiedAmount,
      paymentMethod: 'sslcommerz',
      paymentDetails: {
        method: 'sslcommerz',
        status: 'completed',
        transactionId: uniqueTrxId,
        trxID: uniqueTrxId,
        amount: verifiedAmount,
        currency: 'BDT',
        paidAt: validated.tran_date || new Date().toISOString(),
        sslcommerz: {
          tran_id: tranId,
          val_id: String(validated.val_id || val_id),
          amount: verifiedAmount,
          card_type: validated.card_type,
          store_amount: validated.store_amount ? Number(validated.store_amount) : undefined,
          card_no: validated.card_no,
          bank_tran_id: validated.bank_tran_id,
          status: validated.status,
          tran_date: validated.tran_date || new Date().toISOString(),
          currency: 'BDT',
        },
      },
    });

    if (!finalized.ok) {
      return NextResponse.json({ success: false, error: finalized.error }, { status: finalized.status });
    }

    return NextResponse.json({
      success: true,
      alreadyProcessed: finalized.alreadyProcessed,
      orderId: finalized.orderId,
      orderNumber: finalized.orderNumber,
      trxID: finalized.trxID,
    });
  } catch (error: any) {
    console.error('SSLCommerz validation error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
