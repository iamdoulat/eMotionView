import { NextRequest, NextResponse } from 'next/server';
import { enforceRateLimit } from '@/lib/rate-limit';
import {
  finalizePendingGatewayOrder,
  getDecryptedSslcommerzConfig,
  validateSslcommerzTransaction,
} from '@/lib/payment-gateways';
import { generateTransactionId } from '@/lib/trx-id';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/sslcommerz/ipn
 * Server-to-server Instant Payment Notification from SSLCommerz.
 * Always re-validates `val_id` against SSLCommerz validation API before finalizing an order.
 */
export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, 'sslcommerz-ipn', 30, 60_000);
  if (limited) return limited;

  try {
    let payload: Record<string, any> = {};
    const contentType = req.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      payload = await req.json();
    } else {
      const formData = await req.formData();
      formData.forEach((v, k) => {
        payload[k] = typeof v === 'string' ? v : '';
      });
    }

    const valId = String(payload.val_id || '').trim();
    const status = String(payload.status || '').toUpperCase();
    if (!valId || (status !== 'VALID' && status !== 'VALIDATED')) {
      return NextResponse.json({ received: true, finalized: false });
    }

    const cfg = await getDecryptedSslcommerzConfig();
    if (!cfg) {
      return NextResponse.json({ error: 'Gateway not configured' }, { status: 400 });
    }

    const validated = await validateSslcommerzTransaction(cfg, valId);
    if (validated.status !== 'VALID' && validated.status !== 'VALIDATED') {
      return NextResponse.json({ error: 'Validation check failed' }, { status: 400 });
    }

    const tranId = String(validated.tran_id || '').trim();
    if (!tranId) {
      return NextResponse.json({ error: 'Missing tran_id' }, { status: 400 });
    }

    const curr = String(validated.currency_type || validated.currency || 'BDT').toUpperCase();
    if (curr !== 'BDT') {
      return NextResponse.json({ error: 'Currency mismatch' }, { status: 400 });
    }

    const verifiedAmount = parseFloat(String(validated.amount ?? '0'));
    const uniqueTrxId = validated.bank_tran_id || validated.tran_id || generateTransactionId('sslcommerz');

    const finalized = await finalizePendingGatewayOrder({
      pendingKey: tranId,
      gateway: 'sslcommerz',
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
          val_id: String(validated.val_id || valId),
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
      return NextResponse.json({ error: finalized.error }, { status: finalized.status });
    }

    return NextResponse.json({
      received: true,
      finalized: true,
      orderId: finalized.orderId,
      orderNumber: finalized.orderNumber,
    });
  } catch (error: any) {
    console.error('SSLCommerz IPN error:', error);
    return NextResponse.json({ error: error?.message || 'IPN processing error' }, { status: 500 });
  }
}
