import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/server-auth';
import { enforceRateLimit } from '@/lib/rate-limit';
import { computeAuthoritativeOrder, generateServerOrderIds } from '@/lib/order-server';
import {
  getDecryptedSslcommerzConfig,
  initSslcommerzSession,
  normalizeCheckoutInput,
  resolveSiteOrigin,
  savePendingGatewayOrder,
} from '@/lib/payment-gateways';
import { resolveAuthorizedWalletDeduction } from '@/lib/wallet-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, 'sslcommerz-init', 10, 60_000);
  if (limited) return limited;

  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const cfg = await getDecryptedSslcommerzConfig();
    if (!cfg || !cfg.isEnabled) {
      return NextResponse.json({ error: 'SSLCommerz payment is not enabled.' }, { status: 400 });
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
    const origin = resolveSiteOrigin(req);
    const addr = input.shippingAddress!;

    const apiResponse = await initSslcommerzSession(cfg, {
      total_amount: gatewayAmount.toFixed(2),
      currency: 'BDT',
      tran_id: orderNumber,
      success_url: `${origin}/checkout/sslcommerz/success`,
      fail_url: `${origin}/checkout/sslcommerz/fail`,
      cancel_url: `${origin}/checkout/sslcommerz/cancel`,
      ipn_url: `${origin}/api/sslcommerz/ipn`,
      shipping_method: 'Courier',
      num_of_item: computed.orderItems.length,
      product_name: computed.orderItems.map((i) => i.name).join(', ').slice(0, 250) || 'eCommerce Order',
      product_category: 'Electronics',
      product_profile: 'physical-goods',
      cus_name: input.customerName,
      cus_email: input.customerEmail || user.email || 'customer@emotionview.com',
      cus_add1: addr.street,
      cus_add2: '',
      cus_city: addr.city,
      cus_state: addr.state || addr.city,
      cus_postcode: addr.zipCode || '1000',
      cus_country: addr.country || 'Bangladesh',
      cus_phone: addr.phone || '',
      cus_fax: addr.phone || '',
      ship_name: input.customerName,
      ship_add1: addr.street,
      ship_add2: '',
      ship_city: addr.city,
      ship_state: addr.state || addr.city,
      ship_postcode: addr.zipCode || '1000',
      ship_country: addr.country || 'Bangladesh',
      value_a: orderId,
      value_b: user.uid,
    });

    await savePendingGatewayOrder({
      _id: orderNumber,
      gateway: 'sslcommerz',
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
      status: 'SUCCESS',
      GatewayPageURL: apiResponse.GatewayPageURL,
      sessionkey: apiResponse.sessionkey,
      orderId,
      orderNumber,
    });
  } catch (error: any) {
    console.error('SSLCommerz payment initialization error:', error);
    return NextResponse.json(
      { error: error?.message || 'Internal server error' },
      { status: 400 }
    );
  }
}
