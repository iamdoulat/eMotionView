import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/server-auth';
import { enforceRateLimit } from '@/lib/rate-limit';
import { computeAuthoritativeOrder, generateServerOrderIds } from '@/lib/order-server';
import {
  createBkashPayment,
  getDecryptedBkashConfig,
  grantBkashToken,
  normalizeCheckoutInput,
  resolveSiteOrigin,
  savePendingGatewayOrder,
} from '@/lib/payment-gateways';
import { resolveAuthorizedWalletDeduction } from '@/lib/wallet-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, 'bkash-create', 10, 60_000);
  if (limited) return limited;

  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const cfg = await getDecryptedBkashConfig();
    if (!cfg || !cfg.isEnabled) {
      return NextResponse.json({ error: 'bKash payment is not enabled.' }, { status: 400 });
    }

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
    const gatewayAmount = Math.max(0, Math.round((computed.total - walletUsed) * 100) / 100);

    if (gatewayAmount <= 0) {
      return NextResponse.json(
        { error: 'Wallet balance covers full total. Complete checkout via Wallet directly.' },
        { status: 400 }
      );
    }

    const { orderId, orderNumber } = generateServerOrderIds();
    const tokenData = await grantBkashToken(cfg);
    const origin = resolveSiteOrigin(req);

    const bkashRes = await createBkashPayment(cfg, tokenData.id_token, {
      amount: gatewayAmount.toFixed(2),
      currency: 'BDT',
      merchantInvoiceNumber: orderNumber,
      callbackURL: `${origin}/checkout/callback`,
      payerReference: input.shippingAddress?.phone || user.email || orderNumber,
    });

    await savePendingGatewayOrder({
      _id: String(bkashRes.paymentID),
      gateway: 'bkash',
      orderId,
      orderNumber,
      userId: user.uid,
      customerEmail: user.email || input.customerEmail || '',
      customerName: input.customerName,
      customerAvatar: input.customerAvatar,
      currency: 'BDT',
      shippingAddress: input.shippingAddress,
      notes: input.notes,
      computed,
      walletAmountUsed: walletUsed,
      expectedTotal: gatewayAmount,
      consumed: false,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
    });

    return NextResponse.json({
      success: true,
      paymentID: bkashRes.paymentID,
      bkashURL: bkashRes.bkashURL,
      orderId,
      orderNumber,
      amount: computed.total,
    });
  } catch (error: any) {
    console.error('bKash create payment error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to create bKash payment' },
      { status: 400 }
    );
  }
}
