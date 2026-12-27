import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getMongoDb, normalizeMongoFilter } from '@/lib/mongodb';
import { requireAdmin } from '@/lib/server-auth';
import { rewriteR2Value } from '@/lib/data-api-policy';
import { escapeRegex } from '@/lib/security';
import { getStoreCurrency } from '@/lib/payment-gateways';
import { generateTransactionId, getOrderTransactionId } from '@/lib/trx-id';
import { applyWalletTransaction, resolveAuthorizedWalletDeduction } from '@/lib/wallet-server';
import {
  dispatchLowStockAlert,
  dispatchOrderNotifications,
  getGeneralStoreSettings,
  getInvoiceReviewSettings,
  getNotificationSettings,
  sendSMTPEmail,
  sendSMSNotification,
  sendWhatsAppMessage,
} from '@/lib/notifications';
import {
  computeMembershipDiscount,
  generateShortInvoiceCode,
  isMembershipActive,
  normalizeMobileForMatch,
} from '@/lib/membership';
import { recordRecentPurchaseFromOrder } from '@/lib/recent-purchase-server';
import { shortenUrl } from '@/lib/link-shortener';
import { wrapEmailInBrandedTemplate, EMAIL_ITEMS_PLACEHOLDER } from '@/lib/notification-templates';
import { revalidatePublicCache } from '@/lib/public-data';
import { getTaxSettings } from '@/lib/tax-server';
import { computeTax, computeTaxedTotal } from '@/lib/tax';
import type { Currency, Order, PaymentMethod } from '@/lib/placeholder-data';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export interface PosGatewayInfo {
  id: PaymentMethod;
  label: string;
  subtitle: string;
  enabled: boolean;
  isConfigured: boolean;
}

const VALID_POS_METHODS = new Set<PaymentMethod>([
  'cod',
  'card',
  'bkash',
  'sslcommerz',
  'stripe',
  'paypal',
  'wallet',
]);

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const db = await getMongoDb();
    const [
      productDocs,
      categoryDocs,
      couponDocs,
      adminSettingsDocs,
      recentOrderDocs,
      currency,
      generalStore,
      notifSettings,
    ] = await Promise.all([
      db
        .collection('products')
        .find({})
        .project({
          _id: 1,
          id: 1,
          name: 1,
          sku: 1,
          barcode: 1,
          barcodeSymbology: 1,
          price: 1,
          originalPrice: 1,
          discountPercentage: 1,
          stock: 1,
          manageStock: 1,
          images: 1,
          image: 1,
          categories: 1,
          brand: 1,
          productType: 1,
          permalink: 1,
        })
        .toArray(),
      db.collection('categories').find({}).project({ _id: 1, id: 1, name: 1, slug: 1 }).toArray(),
      db.collection('coupons').find({ isActive: { $ne: false } }).toArray(),
      db
        .collection('admin_settings')
        .find({
          _id: {
            $in: [
              'cod_payment',
              'bkash_payment',
              'sslcommerz_payment',
              'stripe_payment',
              'paypal_payment',
            ] as any[],
          },
        })
        .toArray(),
      db
        .collection('orders')
        .find({ $or: [{ orderSource: 'POS' }, { 'paymentDetails.posTerminal': true }] })
        .sort({ date: -1 })
        .limit(500)
        .toArray(),
      getStoreCurrency(),
      getGeneralStoreSettings(),
      getNotificationSettings(),
    ]);

    const products = (productDocs as any[]).map((p) => {
      const cleaned = rewriteR2Value({
        id: String(p._id || p.id),
        name: String(p.name || 'Product'),
        sku: String(p.sku || ''),
        barcode: String(p.barcode || ''),
        barcodeSymbology: String(p.barcodeSymbology || 'CODE128'),
        price: Number(p.price || 0),
        originalPrice: p.originalPrice ? Number(p.originalPrice) : undefined,
        discountPercentage: p.discountPercentage ? Number(p.discountPercentage) : undefined,
        stock: Number(p.stock ?? 0),
        manageStock: p.manageStock ?? true,
        images: Array.isArray(p.images)
          ? p.images
          : p.image
            ? [String(p.image)]
            : [],
        categories: Array.isArray(p.categories) ? p.categories : [],
        brand: p.brand ? String(p.brand) : '',
        productType: p.productType || 'Physical',
        permalink: p.permalink ? String(p.permalink) : String(p._id || p.id),
      });
      return cleaned;
    });

    const categories = (categoryDocs as any[])
      .map((c) => ({
        id: String(c._id || c.id),
        name: String(c.name || ''),
        slug: String(c.slug || ''),
      }))
      .filter((c) => c.name);

    const now = new Date();
    const activeCoupons = (couponDocs as any[])
      .filter((c) => {
        if (c.startDate && now < new Date(c.startDate)) return false;
        if (c.endDate && now > new Date(c.endDate)) return false;
        if (
          c.usageLimit !== undefined &&
          c.usageLimit !== null &&
          Number(c.usedCount || 0) >= Number(c.usageLimit)
        ) {
          return false;
        }
        return true;
      })
      .map((c) => ({
        id: String(c._id || c.id),
        code: String(c.code || ''),
        discountType: c.discountType === 'percentage' ? 'percentage' : 'fixed',
        discountAmount: Number(c.discountAmount || 0),
        minOrderAmount: Number(c.minOrderAmount ?? c.minSpend ?? 0),
        maxDiscount: c.maxDiscount ? Number(c.maxDiscount) : undefined,
      }));

    const gwMap = new Map<string, any>();
    for (const s of adminSettingsDocs as any[]) {
      gwMap.set(String(s._id), s);
    }

    const codDoc = gwMap.get('cod_payment');
    const bkashDoc = gwMap.get('bkash_payment');
    const sslDoc = gwMap.get('sslcommerz_payment');
    const stripeDoc = gwMap.get('stripe_payment');
    const paypalDoc = gwMap.get('paypal_payment');

    const gateways: PosGatewayInfo[] = [
      {
        id: 'cod',
        label: 'Cash Counter',
        subtitle: codDoc?.isEnabled === false ? 'COD Online Disabled (Counter Active)' : 'Instant Cash Settlement',
        enabled: true,
        isConfigured: true,
      },
      {
        id: 'card',
        label: 'POS Card / Bank',
        subtitle: 'Visa / Mastercard / Debit Terminal',
        enabled: true,
        isConfigured: true,
      },
      {
        id: 'bkash',
        label: 'bKash Payment',
        subtitle: bkashDoc?.isEnabled ? 'bKash Gateway Connected' : 'Manual / Merchant bKash',
        enabled: bkashDoc?.isEnabled === true,
        isConfigured: Boolean(bkashDoc?.appKey || bkashDoc?.username),
      },
      {
        id: 'sslcommerz',
        label: 'SSLCommerz',
        subtitle: sslDoc?.isEnabled ? 'SSLCommerz Active' : 'Manual SSLCommerz / MFS',
        enabled: sslDoc?.isEnabled === true,
        isConfigured: Boolean(sslDoc?.storeId),
      },
      {
        id: 'stripe',
        label: 'Stripe',
        subtitle: stripeDoc?.isEnabled ? 'Stripe Connected' : 'Card / Stripe Manual',
        enabled: stripeDoc?.isEnabled === true,
        isConfigured: Boolean(stripeDoc?.publishableKey || stripeDoc?.secretKey),
      },
      {
        id: 'paypal',
        label: 'PayPal',
        subtitle: paypalDoc?.isEnabled ? 'PayPal Connected' : 'PayPal Reference',
        enabled: paypalDoc?.isEnabled === true,
        isConfigured: Boolean(paypalDoc?.clientId),
      },
    ];

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayOrders = (recentOrderDocs as any[]).filter((ord) => {
      const ms = Date.parse(String(ord.date || ''));
      return Number.isFinite(ms) && ms >= startOfToday.getTime();
    });

    const todaySales = todayOrders.reduce((s, o) => s + Number(o.total || 0), 0);
    const cashSalesToday = todayOrders
      .filter((o) => o.paymentMethod === 'cod')
      .reduce((s, o) => s + Number(o.total || 0), 0);

    const recentPosOrders = (recentOrderDocs as any[]).map((ord) => ({
      id: String(ord.id || ord._id),
      orderNumber: String(ord.orderNumber || ord.id || ''),
      trxId: getOrderTransactionId(ord),
      customerName: String(ord.customerName || 'Walk-in Customer'),
      customerEmail: String(ord.customerEmail || ''),
      customerPhone: String(ord.shippingAddress?.phone || ''),
      total: Number(ord.total || 0),
      couponDiscount: Number(ord.couponDiscount || 0),
      manualDiscount: Number(ord.manualDiscount || 0),
      walletAmountUsed: Number(ord.walletAmountUsed || ord.paymentDetails?.walletAmountUsed || 0),
      paymentMethod: String(ord.paymentMethod || 'cod'),
      paymentStatus: String(ord.paymentStatus || 'completed'),
      paymentDetails: ord.paymentDetails
        ? {
            trxID: ord.paymentDetails.trxID,
            transactionId: ord.paymentDetails.transactionId,
            cashTendered: ord.paymentDetails.cashTendered,
            changeDue: ord.paymentDetails.changeDue,
            walletAmountUsed: ord.paymentDetails.walletAmountUsed,
          }
        : undefined,
      shippingAddress: ord.shippingAddress
        ? { phone: String(ord.shippingAddress.phone || '') }
        : undefined,
      items: Array.isArray(ord.items)
        ? ord.items.map((it: any) => ({
            name: String(it.name || 'Item'),
            quantity: Number(it.quantity || 1),
            price: Number(it.price || 0),
          }))
        : [],
      status: String(ord.status || 'Delivered'),
      date: String(ord.date || ''),
      itemsCount: Array.isArray(ord.items)
        ? ord.items.reduce((s: number, it: any) => s + Number(it.quantity || 1), 0)
        : 0,
    }));

    return NextResponse.json({
      products,
      categories,
      coupons: activeCoupons,
      gateways,
      currency,
      store: {
        storeName: generalStore.storeName,
        phone: generalStore.phone,
        email: generalStore.email,
      },
      tax: await getTaxSettings(),
      notifications: {
        smtpEnabled: Boolean(notifSettings.smtp?.enabled),
        whatsappEnabled: Boolean(notifSettings.whatsapp?.enabled),
        smsEnabled: Boolean(notifSettings.sms?.enabled),
      },
      stats: {
        todaySales: Math.round(todaySales * 100) / 100,
        todayOrdersCount: todayOrders.length,
        cashSalesToday: Math.round(cashSalesToday * 100) / 100,
        digitalSalesToday: Math.round((todaySales - cashSalesToday) * 100) / 100,
        lowStockCount: products.filter(
          (p) => (p.manageStock ?? true) && p.stock > 0 && p.stock <= 5
        ).length,
      },
      recentPosOrders,
    });
  } catch (error: any) {
    console.error('POS GET error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to load POS workspace data' },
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
    const rawItems = Array.isArray(body?.items) ? body.items : [];
    if (rawItems.length === 0 || rawItems.length > 50) {
      return NextResponse.json(
        { error: 'Please add between 1 and 50 items to complete a POS sale.' },
        { status: 400 }
      );
    }

    const db = await getMongoDb();
    const currency = await getStoreCurrency();

    // 1. Authoritatively validate inventory & prices from MongoDB
    const orderItems: Order['items'] = [];
    let subtotal = 0;
    const stockUpdates: Array<{
      productId: string;
      name: string;
      brand: string;
      sku: string;
      manageStock: boolean;
      newStock: number;
    }> = [];

    for (const rawItem of rawItems) {
      const productId = String(rawItem?.productId || '').trim();
      const quantity = Math.floor(Number(rawItem?.quantity));
      if (!productId || !Number.isFinite(quantity) || quantity < 1 || quantity > 500) {
        return NextResponse.json({ error: 'Invalid product or quantity in POS cart.' }, { status: 400 });
      }

      const product = await db
        .collection('products')
        .findOne(normalizeMongoFilter({ _id: productId } as any));
      if (!product) {
        return NextResponse.json({ error: `Product not found: ${productId}` }, { status: 404 });
      }

      const manageStock = product.manageStock ?? true;
      const availableStock = Number(product.stock ?? 0);
      if (manageStock && availableStock < quantity) {
        return NextResponse.json(
          { error: `Insufficient stock for "${product.name}". Only ${availableStock} unit(s) left.` },
          { status: 400 }
        );
      }

      const unitPrice = Number(product.price || 0);
      subtotal += unitPrice * quantity;
      orderItems.push({
        productId: String(product._id),
        name: String(product.name || 'Product'),
        image: Array.isArray(product.images) && product.images[0] ? String(product.images[0]) : '',
        quantity,
        price: unitPrice,
        productType: product.productType || 'Physical',
        sku: product.sku,
        downloadUrl: product.downloadUrl,
        digitalProductNote: product.digitalProductNote,
        permalink: product.permalink,
        categories: Array.isArray(product.categories) ? product.categories.map(String) : [],
      });

      stockUpdates.push({
        productId: String(product._id),
        name: String(product.name || 'Product'),
        brand: String(product.brand || ''),
        sku: String(product.sku || ''),
        manageStock,
        newStock: Math.max(0, availableStock - quantity),
      });
    }

    subtotal = Math.round(subtotal * 100) / 100;

    // 2. Validate optional coupon code
    let couponId: any = undefined;
    let validCouponCode: string | undefined = undefined;
    let couponDiscount = 0;

    const rawCouponCode = typeof body?.couponCode === 'string' ? body.couponCode.trim() : '';
    if (rawCouponCode) {
      const cleanCode = rawCouponCode.toUpperCase();
      const couponDoc = await db.collection('coupons').findOne({
        code: { $regex: new RegExp(`^${escapeRegex(cleanCode)}$`, 'i') },
      });
      if (!couponDoc || couponDoc.isActive === false) {
        return NextResponse.json({ error: `Promo code "${cleanCode}" is invalid or inactive.` }, { status: 400 });
      }
      const now = new Date();
      if (couponDoc.startDate && now < new Date(couponDoc.startDate)) {
        return NextResponse.json({ error: `Promo code "${cleanCode}" is not active yet.` }, { status: 400 });
      }
      if (couponDoc.endDate && now > new Date(couponDoc.endDate)) {
        return NextResponse.json({ error: `Promo code "${cleanCode}" has expired.` }, { status: 400 });
      }
      const usageLimit = couponDoc.usageLimit !== undefined && couponDoc.usageLimit !== null ? Number(couponDoc.usageLimit) : undefined;
      if (usageLimit !== undefined && Number(couponDoc.usedCount || 0) >= usageLimit) {
        return NextResponse.json({ error: `Promo code "${cleanCode}" limit reached.` }, { status: 400 });
      }
      const minSpend = Number(couponDoc.minOrderAmount ?? couponDoc.minSpend ?? 0);
      if (minSpend > 0 && subtotal < minSpend) {
        return NextResponse.json(
          { error: `Minimum subtotal of ${minSpend} required for promo code "${cleanCode}".` },
          { status: 400 }
        );
      }

      const discountVal = Number(couponDoc.discountAmount || 0);
      if (couponDoc.discountType === 'percentage') {
        couponDiscount = (subtotal * discountVal) / 100;
        const maxDiscount = Number(couponDoc.maxDiscount || 0);
        if (maxDiscount > 0 && couponDiscount > maxDiscount) {
          couponDiscount = maxDiscount;
        }
      } else {
        couponDiscount = Math.min(discountVal, subtotal);
      }
      couponDiscount = Math.round(couponDiscount * 100) / 100;
      couponId = couponDoc._id;
      validCouponCode = String(couponDoc.code || cleanCode);
    }

    const rawManualDiscount = Math.max(0, Number(body?.manualDiscount || 0) || 0);
    const maxAllowedManual = Math.max(0, subtotal - couponDiscount);
    const manualDiscount = Math.min(Math.round(rawManualDiscount * 100) / 100, maxAllowedManual);

    // 2a. Resolve Membership by mobile number / customerId & auto-apply extra discount %
    const custInputRaw = body?.customer || {};
    const lookupPhoneRaw = String(body?.membershipMobile || custInputRaw.phone || '').trim();
    const lookupNormPhone = normalizeMobileForMatch(lookupPhoneRaw);
    const lookupCustId = String(custInputRaw.id || '').trim();
    let activeMembership: any = null;
    if (lookupNormPhone || (lookupCustId && lookupCustId !== 'walk-in')) {
      const memMatch: any[] = [];
      if (lookupNormPhone) {
        memMatch.push({ normalizedMobile: lookupNormPhone }, { mobileNumber: lookupPhoneRaw });
      }
      if (lookupCustId && lookupCustId !== 'walk-in') {
        memMatch.push({ customerId: lookupCustId });
      }
      const memDoc = await db.collection('memberships').findOne({ $or: memMatch });
      if (memDoc && isMembershipActive(memDoc as any)) {
        activeMembership = memDoc;
      }
    }
    const membershipDiscountPercent = activeMembership
      ? Math.max(0, Math.min(100, Number(activeMembership.discountPercent) || 0))
      : 0;
    const baseAfterCouponAndManual = Math.max(0, subtotal - couponDiscount - manualDiscount);
    const membershipDiscountAmount = activeMembership
      ? Math.min(computeMembershipDiscount(subtotal, membershipDiscountPercent), baseAfterCouponAndManual)
      : 0;

    const combinedDiscount = Math.round((couponDiscount + manualDiscount + membershipDiscountAmount) * 100) / 100;
    const discountedSubtotal = Math.max(0, Math.round((subtotal - combinedDiscount) * 100) / 100);

    // 2b. Authoritative tax calculation (POS has no shipping charge).
    //     Each line is taxed at its category rate, with the store default as fallback.
    const taxSettings = await getTaxSettings();
    const discountRatio = subtotal > 0 ? discountedSubtotal / subtotal : 1;
    const tax = computeTax(
      taxSettings,
      discountedSubtotal,
      0,
      orderItems.map((item) => ({
        amount: Math.round(item.price * item.quantity * discountRatio * 100) / 100,
        categories: (item as any).categories,
      }))
    );
    const total = computeTaxedTotal(discountedSubtotal, 0, tax);

    // 3. Payment & Customer Wallet validation
    const custInput = body?.customer || {};
    let customerId = String(custInput.id || '').trim();
    const customerName = String(custInput.name || '').trim() || 'Walk-in Customer';
    const customerEmail = String(custInput.email || '').trim();
    const customerPhone = String(custInput.phone || '').trim();
    const customerAddress = String(custInput.address || '').trim() || 'In-Store POS Pickup';
    const customerCountry = String(custInput.country || '').trim() || 'Bangladesh';
    const isWalkIn = customerId === 'walk-in' || (!customerId && !customerEmail && !customerPhone);

    const requestedMethod = String(body?.paymentMethod || 'cod').trim().toLowerCase() as PaymentMethod;
    let paymentMethod: PaymentMethod = VALID_POS_METHODS.has(requestedMethod) ? requestedMethod : 'cod';

    const requestedWalletAmount = isWalkIn
      ? 0
      : paymentMethod === 'wallet' && (body?.walletAmountUsed === undefined || Number(body?.walletAmountUsed || 0) <= 0)
        ? total
        : Math.max(0, Math.round((Number(body?.walletAmountUsed || 0) || 0) * 100) / 100);

    if (paymentMethod === 'wallet' && isWalkIn) {
      return NextResponse.json(
        { error: 'Wallet payment is only available for selected customers.' },
        { status: 400 }
      );
    }

    const walletAmountUsed =
      !isWalkIn && requestedWalletAmount > 0
        ? await resolveAuthorizedWalletDeduction(
            { uid: customerId || '', email: customerEmail, phone: customerPhone, name: customerName },
            requestedWalletAmount,
            total
          )
        : 0;

    if (paymentMethod === 'wallet' && walletAmountUsed < total) {
      return NextResponse.json(
        {
          error: `Insufficient wallet balance (${walletAmountUsed.toFixed(2)}) for full Wallet payment (${total.toFixed(2)}). Select another method for the remaining balance.`,
        },
        { status: 400 }
      );
    }

    const payableRemaining = Math.max(0, Math.round((total - walletAmountUsed) * 100) / 100);
    if (walletAmountUsed > 0 && payableRemaining === 0) {
      paymentMethod = 'wallet';
    }

    const paymentStatus: 'completed' | 'pending' =
      paymentMethod === 'wallet'
        ? 'completed'
        : body?.paymentStatus === 'pending'
          ? 'pending'
          : 'completed';
    const cashTendered = Math.max(0, Number(body?.cashTendered ?? payableRemaining) || 0);
    const changeDue =
      paymentMethod === 'cod' && paymentStatus === 'completed'
        ? Math.max(0, Math.round((cashTendered - payableRemaining) * 100) / 100)
        : 0;
    const gatewayReference = String(body?.gatewayReference || '').trim();

    // 4. Customer resolution & upsert into customers collection
    const pointsEarned = !isWalkIn && paymentStatus === 'completed' ? Math.max(0, Math.floor(total / 100)) : 0;

    if (!isWalkIn) {
      if (!customerId) {
        customerId = `pos_${crypto.randomUUID()}`;
      }
      const normPhone = normalizeMobileForMatch(customerPhone);
      const matchClauses: any[] = [{ _id: customerId as any }, { uid: customerId }, { id: customerId }];
      if (customerEmail) matchClauses.push({ email: customerEmail }, { email: customerEmail.toLowerCase() });
      if (customerPhone) {
        matchClauses.push({ mobileNumber: customerPhone });
        if (normPhone) matchClauses.push({ normalizedMobile: normPhone });
      }

      let existingCust = await db
        .collection('customers')
        .findOne(normalizeMongoFilter({ $or: matchClauses } as any));

      // Fallback normalized phone scan so "+8801..." and "01..." never create duplicate customers
      if (!existingCust && normPhone) {
        const candidates = await db
          .collection('customers')
          .find({ mobileNumber: { $exists: true, $ne: '' } })
          .toArray();
        existingCust =
          (candidates as any[]).find((c) => normalizeMobileForMatch(c.mobileNumber) === normPhone) || null;
      }

      if (existingCust) {
        customerId = String(existingCust.uid || existingCust._id);
        await db.collection('customers').updateOne(
          { _id: existingCust._id },
          {
            $set: {
              ...(customerName && customerName !== 'Walk-in Customer' ? { name: customerName } : {}),
              ...(customerEmail ? { email: customerEmail } : {}),
              ...(customerPhone ? { mobileNumber: customerPhone, ...(normPhone ? { normalizedMobile: normPhone } : {}) } : {}),
              updatedAt: new Date().toISOString(),
            },
            ...(pointsEarned > 0 ? { $inc: { points: pointsEarned } } : {}),
          }
        );
      } else {
        const nowIso = new Date().toISOString();
        await db.collection('customers').insertOne({
          _id: customerId as any,
          id: customerId,
          uid: customerId,
          name: customerName,
          email: customerEmail,
          mobileNumber: customerPhone,
          ...(normPhone ? { normalizedMobile: normPhone } : {}),
          country: customerCountry,
          role: 'Customer',
          status: 'Active',
          points: pointsEarned,
          registeredDate: nowIso,
          lastLogin: nowIso,
          updatedAt: nowIso,
          source: 'POS',
        });
      }
    } else {
      customerId = 'walk-in-pos';
    }

    // 5. Consume coupon & decrement product stock atomically
    if (couponId) {
      await db.collection('coupons').updateOne(
        { _id: couponId },
        { $inc: { usedCount: 1 }, $set: { updatedAt: new Date().toISOString() } }
      );
    }

    const lowStockTriggered: string[] = [];
    for (const su of stockUpdates) {
      if (!su.manageStock) continue;
      const itemQty = orderItems.find((o) => o.productId === su.productId)?.quantity || 1;
      await db.collection('products').updateOne(
        { ...normalizeMongoFilter({ _id: su.productId } as any), stock: { $gte: itemQty } } as any,
        { $inc: { stock: -itemQty }, $set: { updatedAt: new Date().toISOString() } }
      );
      if (su.newStock <= 5) {
        lowStockTriggered.push(`${su.name} (${su.newStock} left)`);
        dispatchLowStockAlert({
          productName: su.name,
          productBrand: su.brand,
          productSku: su.sku,
          remainingStock: su.newStock,
          stockThreshold: 5,
        }).catch(() => {});
      }
    }
    revalidatePublicCache('products');

    // 6. Create official Order document compatible with Orders, Payments & Invoices
    const orderId = crypto.randomUUID();
    const orderNumber = `POS-${crypto.randomInt(100000, 999999)}`;
    const shortInvoiceCode = generateShortInvoiceCode();
    const hasPrefilledWalletTrx =
      paymentMethod === 'wallet' && /^WAL-[A-Z0-9-]+$/i.test(gatewayReference);
    const existingWithTrx = hasPrefilledWalletTrx
      ? await db.collection('orders').findOne({ 'paymentDetails.trxID': gatewayReference })
      : null;
    const trxId =
      hasPrefilledWalletTrx && !existingWithTrx
        ? gatewayReference
        : generateTransactionId(paymentMethod);

    if (!isWalkIn && walletAmountUsed > 0) {
      await applyWalletTransaction({
        customerIdentifier: {
          uid: customerId,
          id: customerId,
          email: customerEmail,
          phone: customerPhone,
          name: customerName,
        },
        type: 'debit',
        amount: walletAmountUsed,
        description: `POS purchase wallet adjustment (${orderNumber})`,
        referenceId: orderId,
        createdBy: admin.email || admin.uid,
      });
    }
    const fulfillmentStatus: Order['status'] =
      body?.fulfillmentStatus === 'Processing' || body?.fulfillmentStatus === 'Pending'
        ? body.fulfillmentStatus
        : paymentStatus === 'completed'
          ? 'Delivered'
          : 'Pending';

    const notesText = String(body?.notes || '').trim();
    const nameParts = customerName.split(/\s+/);
    const firstName = nameParts[0] || 'Walk-in';
    const lastName = nameParts.slice(1).join(' ') || 'Customer';

    const newOrder: Order & {
      orderSource?: string;
      manualDiscount?: number;
      cashierEmail?: string;
      shortInvoiceCode?: string;
      membershipId?: string;
      membershipCardNumber?: string;
      membershipPlanName?: string;
      membershipTierType?: string;
      membershipDiscountPercent?: number;
      membershipDiscountAmount?: number;
    } = {
      id: orderId,
      shortInvoiceCode,
      userId: customerId,
      customerEmail,
      orderNumber,
      date: new Date().toISOString(),
      customerName,
      customerAvatar: '',
      status: fulfillmentStatus,
      total,
      ...(walletAmountUsed > 0 ? { walletAmountUsed } : {}),
      currency: (currency || 'BDT') as Currency,
      ...(validCouponCode || manualDiscount > 0 || membershipDiscountAmount > 0
        ? {
            couponCode: validCouponCode || (activeMembership ? activeMembership.cardNumber : 'POS-DISCOUNT'),
            couponDiscount: combinedDiscount,
          }
        : {}),
      ...(manualDiscount > 0 ? { manualDiscount } : {}),
      ...(activeMembership
        ? {
            membershipId: String(activeMembership._id || activeMembership.id),
            membershipCardNumber: String(activeMembership.cardNumber || ''),
            membershipPlanName: String(activeMembership.planName || ''),
            membershipTierType: String(activeMembership.tierType || 'free'),
            membershipDiscountPercent,
            membershipDiscountAmount,
          }
        : {}),
      ...(tax.applied
        ? {
            taxLabel: tax.label,
            taxRate: tax.rate,
            taxAmount: tax.amount,
            taxMode: tax.mode,
          }
        : {}),
      shippingMethod: {
        id: 'pos_counter',
        title: 'In-Store POS Counter Pickup',
        cost: 0,
      },
      paymentMethod,
      paymentStatus,
      paymentDetails: {
        method: paymentMethod,
        status: paymentStatus,
        transactionId: trxId,
        trxID: trxId,
        amount: payableRemaining,
        ...(walletAmountUsed > 0 ? { walletAmountUsed, payableDue: payableRemaining } : {}),
        currency: (currency || 'BDT') as Currency,
        posTerminal: true,
        cashierUid: admin.uid,
        cashierEmail: admin.email || '',
        cashTendered: paymentMethod === 'cod' ? cashTendered : payableRemaining,
        changeDue,
        ...(gatewayReference ? { gatewayReference } : {}),
        createdAt: new Date().toISOString(),
      } as Order['paymentDetails'],
      shippingAddress: {
        firstName,
        lastName,
        phone: customerPhone || 'N/A',
        street: customerAddress,
        city: 'Store Counter',
        state: 'Store Counter',
        zipCode: '',
        country: customerCountry,
      },
      ...(notesText ? { notes: notesText.slice(0, 500) } : {}),
      items: orderItems,
      orderSource: 'POS',
      cashierEmail: admin.email || '',
    };

    await db.collection('orders').replaceOne(
      { _id: orderId as any },
      { ...newOrder, _id: orderId as any },
      { upsert: true }
    );

    if (activeMembership && membershipDiscountAmount > 0) {
      await db.collection('memberships').updateOne(
        { _id: activeMembership._id },
        {
          $inc: { totalSavings: membershipDiscountAmount, usageCount: 1 },
          $set: { updatedAt: new Date().toISOString() },
        }
      );
    }

    recordRecentPurchaseFromOrder(newOrder).catch(() => {});

    const [storeMeta, reviewMeta] = await Promise.all([
      getGeneralStoreSettings().catch(() => ({ storeName: 'Our Store', canonicalUrl: '' } as any)),
      getInvoiceReviewSettings().catch(() => ({
        showGoogleReviewQr: false,
        googleReviewUrl: '',
        googleReviewQrUrl: '',
        googleReviewMessage: '',
        companyWebsite: '',
      })),
    ]);

    const originHeader = req.headers.get('origin') || '';
    const forwardedHost = req.headers.get('x-forwarded-host') || req.headers.get('host') || '';
    const forwardedProto = (req.headers.get('x-forwarded-proto') || 'https').split(',')[0].trim();
    const requestHostOrigin = forwardedHost ? `${forwardedProto}://${forwardedHost.split(',')[0].trim()}` : '';
    const isLocalUrl = (val: string) => /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/|$)/i.test(val.trim());

    const configuredSiteUrl = [
      storeMeta?.canonicalUrl,
      reviewMeta?.companyWebsite,
      process.env.NEXT_PUBLIC_SITE_URL,
      process.env.NEXT_PUBLIC_APP_URL,
      process.env.APP_URL,
      originHeader,
      requestHostOrigin,
    ].find((val) => typeof val === 'string' && val.trim() && !isLocalUrl(val));

    const rawBaseUrl =
      (configuredSiteUrl
        ? /^https?:\/\//i.test(configuredSiteUrl.trim())
          ? configuredSiteUrl.trim()
          : `https://${configuredSiteUrl.trim()}`
        : '') ||
      originHeader ||
      requestHostOrigin ||
      'http://localhost:3000';
    const cleanBaseUrl = rawBaseUrl.replace(/\/+$/, '');
    const internalTinyInvoiceUrl = `${cleanBaseUrl}/i/${shortInvoiceCode}`;
    const fullInvoiceUrl = `${cleanBaseUrl}/invoice/${orderId}`;
    let tinyInvoiceUrl = internalTinyInvoiceUrl;
    let shortenerProvider: string = 'internal';

    const reqChannels =
      body?.notificationChannels && typeof body.notificationChannels === 'object'
        ? {
            email: Boolean(body.notificationChannels.email),
            whatsapp: Boolean(body.notificationChannels.whatsapp),
            sms: Boolean(body.notificationChannels.sms),
          }
        : undefined;
    const hasAnySelectedChannel =
      !reqChannels || reqChannels.email || reqChannels.whatsapp || reqChannels.sms;

    let notificationResult: any = null;
    if (!isWalkIn && body?.sendNotifications !== false && hasAnySelectedChannel && (customerEmail || customerPhone)) {
      const storeName = storeMeta?.storeName || 'Our Store';
      const hasReview = Boolean(
        reviewMeta.showGoogleReviewQr && (reviewMeta.googleReviewUrl || reviewMeta.googleReviewQrUrl)
      );

      // Run invoice & Google review link shortening in parallel so checkout stays fast
      const [invoiceShortRes, reviewShortRes] = await Promise.all([
        shortenUrl(fullInvoiceUrl, {
          title: `POS Invoice ${orderNumber}`,
          description: `Permanent invoice for ${customerName}`,
          tags: ['invoice', 'pos'],
        }).catch((err: any) => {
          console.warn('POS invoice shortener error:', err?.message || err);
          return {
            shortUrl: internalTinyInvoiceUrl,
            longUrl: fullInvoiceUrl,
            provider: 'none' as const,
            shortened: false,
            error: err?.message,
          };
        }),
        hasReview && reviewMeta.googleReviewUrl
          ? shortenUrl(reviewMeta.googleReviewUrl, {
              title: `Review ${storeName} on Google`,
              description: `Google review link sent with ${orderNumber}`,
              tags: ['review', 'google'],
            }).catch(() => null)
          : Promise.resolve(null),
      ]);

      if (invoiceShortRes.shortened && invoiceShortRes.shortUrl) {
        tinyInvoiceUrl = invoiceShortRes.shortUrl;
        shortenerProvider = invoiceShortRes.provider;
        db.collection('orders')
          .updateOne(
            { _id: orderId as any },
            { $set: { shortInvoiceLink: tinyInvoiceUrl, shortenerProvider } }
          )
          .catch(() => {});
      } else if (invoiceShortRes.error) {
        console.warn(`POS invoice short link skipped (${invoiceShortRes.provider}): ${invoiceShortRes.error}`);
      }

      let tinyReviewUrl = reviewMeta.googleReviewUrl ? `${cleanBaseUrl}/r` : '';
      if (reviewShortRes?.shortened && reviewShortRes.shortUrl) {
        tinyReviewUrl = reviewShortRes.shortUrl;
      }
      const reviewQrFull = reviewMeta.googleReviewQrUrl
        ? /^https?:\/\//i.test(reviewMeta.googleReviewQrUrl)
          ? reviewMeta.googleReviewQrUrl
          : `${cleanBaseUrl}${reviewMeta.googleReviewQrUrl.startsWith('/') ? '' : '/'}${reviewMeta.googleReviewQrUrl}`
        : '';

      const welcomeText = `Welcome to ${storeName}, ${customerName}! Thank you for your purchase (${orderNumber}). Total: ${total.toFixed(2)} ${currency || 'BDT'}${activeMembership ? ` (Member ${activeMembership.discountPercent}% saved!)` : ''}. View your permanent invoice here: ${tinyInvoiceUrl}${hasReview && tinyReviewUrl ? ` | Share your review on Google: ${tinyReviewUrl}` : ''}`;

      const channelResults: Record<string, any> = {};
      const notifSettings = await getNotificationSettings().catch(() => null);
      if (notifSettings) {
        if ((!reqChannels || reqChannels.sms) && customerPhone) {
          channelResults.sms = await sendSMSNotification(
            notifSettings.sms,
            customerPhone,
            welcomeText
          ).catch((e: any) => ({ error: e?.message }));
        }
        if ((!reqChannels || reqChannels.whatsapp) && customerPhone) {
          channelResults.whatsapp = await sendWhatsAppMessage(
            notifSettings.whatsapp,
            customerPhone,
            welcomeText
          ).catch((e: any) => ({ error: e?.message }));
        }
        if ((!reqChannels || reqChannels.email) && customerEmail) {
          const posEmailSubject = `Welcome & Your POS Invoice ${orderNumber} - ${storeName}`;
          const posItems = (Array.isArray(newOrder.items) ? newOrder.items : []).map((item: any) => ({
            name: String(item.name || 'Product'),
            quantity: Math.max(1, Number(item.quantity || 1)),
            price: Number(item.price || 0),
            image: item.image
              ? /^https?:\/\//i.test(String(item.image))
                ? String(item.image)
                : `${cleanBaseUrl}${String(item.image).startsWith('/') ? '' : '/'}${String(item.image)}`
              : '',
          }));
          const posBodyLines = [
            `Hi ${customerName},`,
            '',
            `Thank you for shopping at ${storeName}! Below is your permanent POS purchase summary:`,
            ...(posItems.length > 0 ? [EMAIL_ITEMS_PLACEHOLDER] : []),
            ...(activeMembership
              ? [
                  `Membership Savings: ${activeMembership.planName} (${activeMembership.discountPercent}% OFF) — Saved ${membershipDiscountAmount.toFixed(2)} ${currency || 'BDT'}`,
                ]
              : []),
            '',
            `[button:View Permanent Invoice|${tinyInvoiceUrl}]`,
          ].join('\n');

          const posStoreLogo = storeMeta?.logo
            ? /^https?:\/\//i.test(String(storeMeta.logo))
              ? String(storeMeta.logo)
              : `${cleanBaseUrl}${String(storeMeta.logo).startsWith('/') ? '' : '/'}${String(storeMeta.logo)}`
            : '';

          const posEmailHtml = wrapEmailInBrandedTemplate(
            posEmailSubject,
            posBodyLines,
            {
              storeName,
              storePhone: storeMeta?.phone || '',
              storeEmail: storeMeta?.email || '',
              storeLogo: posStoreLogo,
              canonicalUrl: cleanBaseUrl,
              orderNumber,
              paymentMethod: String(newOrder.paymentMethod || 'cash').toUpperCase(),
              totalAmount: `${total.toFixed(2)} ${currency || 'BDT'}`,
              customerName,
              invoiceUrl: tinyInvoiceUrl,
              googleReviewUrl: hasReview ? (tinyReviewUrl || reviewMeta.googleReviewUrl || '') : '',
              googleReviewShortUrl: hasReview ? (tinyReviewUrl || '') : '',
              googleReviewQrUrl: hasReview ? reviewQrFull : '',
              googleReviewMessage: hasReview ? reviewMeta.googleReviewMessage || '' : '',
            },
            posItems
          );

          channelResults.email = await sendSMTPEmail(
            notifSettings.smtp,
            customerEmail,
            posEmailSubject,
            posEmailHtml
          ).catch((e: any) => ({ error: e?.message }));
        }
      }

      notificationResult = {
        tinyInvoiceUrl,
        shortenerProvider,
        channels: channelResults,
      };
    }

    return NextResponse.json({
      success: true,
      order: newOrder,
      invoiceUrl: `/invoice/${orderId}`,
      shortInvoiceUrl: `/i/${shortInvoiceCode}`,
      shortInvoiceCode,
      tinyInvoiceUrl,
      shortenerProvider,
      membershipDiscountAmount,
      membership: activeMembership
        ? {
            planName: activeMembership.planName,
            cardNumber: activeMembership.cardNumber,
            discountPercent: membershipDiscountPercent,
          }
        : null,
      changeDue,
      walletAmountUsed,
      payableDue: payableRemaining,
      pointsEarned,
      lowStockTriggered,
      notificationResult,
    });
  } catch (error: any) {
    console.error('POS POST error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to complete POS transaction' },
      { status: 500 }
    );
  }
}
