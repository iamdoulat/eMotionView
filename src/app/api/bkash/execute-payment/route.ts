import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/server-auth';
import { enforceRateLimit } from '@/lib/rate-limit';
import {
  executeBkashPayment,
  finalizePendingGatewayOrder,
  getDecryptedBkashConfig,
  grantBkashToken,
} from '@/lib/payment-gateways';
import { generateTransactionId } from '@/lib/trx-id';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, 'bkash-execute', 15, 60_000);
  if (limited) return limited;

  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ success: false, error: 'Authentication required.' }, { status: 401 });
    }

    const body = await req.json();
    const paymentID = typeof body?.paymentID === 'string' ? body.paymentID.trim() : '';
    if (!paymentID) {
      return NextResponse.json({ success: false, error: 'Payment ID is required.' }, { status: 400 });
    }

    const cfg = await getDecryptedBkashConfig();
    if (!cfg) {
      return NextResponse.json({ success: false, error: 'bKash settings not configured.' }, { status: 400 });
    }

    const tokenData = await grantBkashToken(cfg);
    const executed = await executeBkashPayment(cfg, tokenData.id_token, paymentID);

    if (executed.transactionStatus !== 'Completed') {
      return NextResponse.json(
        { success: false, error: executed?.statusMessage || 'bKash payment was not completed.' },
        { status: 400 }
      );
    }

    const verifiedAmount = parseFloat(String(executed.amount ?? '0'));
    const uniqueTrxId = executed.trxID || executed.transactionID || generateTransactionId('bkash');

    const finalized = await finalizePendingGatewayOrder({
      pendingKey: paymentID,
      gateway: 'bkash',
      actorUser: user,
      verifiedAmount,
      paymentMethod: 'bkash',
      paymentDetails: {
        method: 'bkash',
        status: 'completed',
        transactionId: uniqueTrxId,
        trxID: uniqueTrxId,
        amount: verifiedAmount,
        currency: executed.currency || 'BDT',
        paidAt: new Date().toISOString(),
        bkash: {
          paymentID: String(executed.paymentID || paymentID),
          transactionID: uniqueTrxId,
          trxID: uniqueTrxId,
          payerReference: executed.payerReference,
          customerMsisdn: executed.customerMsisdn,
          amount: verifiedAmount,
          currency: executed.currency || 'BDT',
          intent: executed.intent || 'sale',
          merchantInvoiceNumber: executed.merchantInvoiceNumber,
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
    console.error('bKash execute payment error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to execute bKash payment' },
      { status: 500 }
    );
  }
}
