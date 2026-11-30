import { NextRequest, NextResponse } from 'next/server';
import { getMongoDb } from '@/lib/mongodb';
import { getAuthenticatedUser } from '@/lib/server-auth';
import { enforceRateLimit } from '@/lib/rate-limit';
import { computeAuthoritativeOrder, finalizeAndPersistOrder, generateServerOrderIds } from '@/lib/order-server';
import { getStoreCurrency, normalizeCheckoutInput } from '@/lib/payment-gateways';
import { generateTransactionId } from '@/lib/trx-id';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, 'orders-create', 10, 60_000);
  if (limited) return limited;

  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ success: false, error: 'Authentication required to place an order.' }, { status: 401 });
    }

    const db = await getMongoDb();
    const codDoc = await db.collection('admin_settings').findOne({ _id: 'cod_payment' as any });
    if (codDoc && codDoc.isEnabled === false) {
      return NextResponse.json({ success: false, error: 'Cash on Delivery is currently disabled.' }, { status: 400 });
    }

    const body = await req.json();
    const input = normalizeCheckoutInput(body, user);
    const computed = await computeAuthoritativeOrder({
      items: input.items,
      shippingMethodId: input.shippingMethodId,
      couponCode: input.couponCode,
    });

    const currency = await getStoreCurrency();
    const { orderId, orderNumber } = generateServerOrderIds();
    const codTrxId = generateTransactionId('cod');

    const createdOrder = await finalizeAndPersistOrder({
      orderId,
      orderNumber,
      user,
      customerName: input.customerName,
      customerAvatar: input.customerAvatar,
      currency,
      shippingAddress: input.shippingAddress,
      notes: input.notes,
      paymentMethod: 'cod',
      paymentStatus: 'pending',
      paymentDetails: {
        method: 'cod',
        status: 'pending',
        transactionId: codTrxId,
        trxID: codTrxId,
        amount: computed.total,
        currency,
        createdAt: new Date().toISOString(),
      },
      computed,
    });

    return NextResponse.json({
      success: true,
      orderId: createdOrder.id,
      orderNumber: createdOrder.orderNumber,
      total: createdOrder.total,
      trxID: codTrxId,
    });
  } catch (error: any) {
    console.error('COD Order creation error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to place order.' },
      { status: 400 }
    );
  }
}
