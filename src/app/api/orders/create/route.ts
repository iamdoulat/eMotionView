import { NextRequest, NextResponse } from 'next/server';
import { getMongoDb } from '@/lib/mongodb';
import { getAuthenticatedUser } from '@/lib/server-auth';
import { enforceRateLimit } from '@/lib/rate-limit';
import { computeAuthoritativeOrder, finalizeAndPersistOrder, generateServerOrderIds } from '@/lib/order-server';
import { getStoreCurrency, normalizeCheckoutInput } from '@/lib/payment-gateways';
import { generateTransactionId } from '@/lib/trx-id';
import { resolveAuthorizedWalletDeduction } from '@/lib/wallet-server';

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
    const body = await req.json();
    const input = normalizeCheckoutInput(body, user);
    const computed = await computeAuthoritativeOrder({
      items: input.items,
      shippingMethodId: input.shippingMethodId,
      couponCode: input.couponCode,
    });

    const walletUsed =
      input.walletAmountUsed > 0
        ? await resolveAuthorizedWalletDeduction(
            {
              uid: user.uid,
              email: user.email || input.customerEmail,
              name: input.customerName,
              phone: input.shippingAddress?.phone,
            },
            input.walletAmountUsed,
            computed.total
          )
        : 0;

    const remainingPayable = Math.max(0, Math.round((computed.total - walletUsed) * 100) / 100);
    const isFullWallet = walletUsed > 0 && remainingPayable === 0;

    if (!isFullWallet) {
      const codDoc = await db.collection('admin_settings').findOne({ _id: 'cod_payment' as any });
      if (codDoc && codDoc.isEnabled === false) {
        return NextResponse.json({ success: false, error: 'Cash on Delivery is currently disabled.' }, { status: 400 });
      }
    }

    const currency = await getStoreCurrency();
    const { orderId, orderNumber } = generateServerOrderIds();
    const paymentMethod = isFullWallet ? 'wallet' : 'cod';
    const paymentStatus = isFullWallet ? 'completed' : 'pending';
    const trxId = generateTransactionId(paymentMethod);

    const createdOrder = await finalizeAndPersistOrder({
      orderId,
      orderNumber,
      user,
      customerName: input.customerName,
      customerAvatar: input.customerAvatar,
      currency,
      shippingAddress: input.shippingAddress,
      notes: input.notes,
      paymentMethod,
      paymentStatus,
      paymentDetails: {
        method: paymentMethod,
        status: paymentStatus,
        transactionId: trxId,
        trxID: trxId,
        amount: remainingPayable,
        ...(walletUsed > 0 ? { walletAmountUsed: walletUsed, payableDue: remainingPayable } : {}),
        currency,
        createdAt: new Date().toISOString(),
        ...(isFullWallet ? { paidAt: new Date().toISOString() } : {}),
      },
      computed,
      walletAmountUsed: walletUsed,
    });

    return NextResponse.json({
      success: true,
      orderId: createdOrder.id,
      orderNumber: createdOrder.orderNumber,
      total: createdOrder.total,
      walletAmountUsed: walletUsed,
      payableDue: remainingPayable,
      trxID: trxId,
    });
  } catch (error: any) {
    console.error('COD Order creation error:', error);
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to place order.' },
      { status: 400 }
    );
  }
}
