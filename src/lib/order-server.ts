import 'server-only';
import crypto from 'crypto';
import { getMongoDb, normalizeMongoFilter } from '@/lib/mongodb';
import { escapeRegex } from '@/lib/security';
import { dispatchOrderNotifications } from '@/lib/notifications';
import { removePurchasedItemsFromUserCart } from '@/lib/cart-sync-server';
import { recordRecentPurchaseFromOrder } from '@/lib/recent-purchase-server';
import { cancelPendingCartAutomationJobs } from '@/lib/automation-server';
import { revalidatePublicCache } from '@/lib/public-data';
import type { AuthenticatedUser } from '@/lib/server-auth';
import type { Currency, Order, PaymentMethod } from '@/lib/placeholder-data';
import { generateTransactionId } from '@/lib/trx-id';
import { applyWalletTransaction } from '@/lib/wallet-server';
import { getTaxSettings } from '@/lib/tax-server';
import { computeTax, computeTaxedTotal, type TaxBreakdown } from '@/lib/tax';

export interface RequestedCartItem {
  productId: string;
  quantity: number;
}

export interface ComputedOrderSummary {
  orderItems: Order['items'];
  subtotal: number;
  shippingMethod: { id: string; title: string; cost: number };
  shippingCost: number;
  couponId?: any;
  couponCode?: string;
  couponDiscount: number;
  /** Tax charged on this order (zero when tax is disabled). */
  tax: TaxBreakdown;
  total: number;
}

export async function computeAuthoritativeOrder(params: {
  items: RequestedCartItem[];
  shippingMethodId?: string;
  couponCode?: string;
}): Promise<ComputedOrderSummary> {
  const { items, shippingMethodId, couponCode } = params;

  if (!Array.isArray(items) || items.length === 0 || items.length > 50) {
    throw new Error('Order must include between 1 and 50 line items.');
  }

  const db = await getMongoDb();
  const orderItems: Order['items'] = [];
  let subtotal = 0;

  for (const rawItem of items) {
    const productId = typeof rawItem?.productId === 'string' ? rawItem.productId.trim() : '';
    const quantity = Math.floor(Number(rawItem?.quantity));
    if (!productId || !Number.isFinite(quantity) || quantity < 1 || quantity > 100) {
      throw new Error('Invalid product or quantity in cart.');
    }

    const filter = normalizeMongoFilter({ _id: productId } as any);
    const product = await db.collection('products').findOne(filter);
    if (!product) {
      throw new Error(`Product not found: ${productId}`);
    }

    const manageStock = product.manageStock ?? true;
    const availableStock = Number(product.stock ?? 0);
    if (manageStock && availableStock < quantity) {
      throw new Error(`Insufficient stock for "${product.name}". Only ${availableStock} remaining.`);
    }

    const unitPrice = Number(product.price);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new Error(`Invalid catalog price for "${product.name}".`);
    }

    subtotal += unitPrice * quantity;
    orderItems.push({
      productId: product._id.toString(),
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
  }

  subtotal = Math.round(subtotal * 100) / 100;

  // Authoritative shipping method resolution
  let shippingMethod = {
    id: 'flat_rate',
    title: 'Flat Rate',
    cost: 5,
  };
  const shippingDoc = await db.collection('admin_settings').findOne({ _id: 'shipping' as any });
  const methods: any[] = Array.isArray(shippingDoc?.methods) ? shippingDoc.methods : [];
  const enabledMethods = methods.filter((m) => m?.isEnabled);

  if (enabledMethods.length > 0) {
    const requested = shippingMethodId
      ? enabledMethods.find((m) => m.id === shippingMethodId)
      : undefined;
    const freeMethod = enabledMethods.find(
      (m) => m.type === 'free_shipping' && subtotal >= Number(m.minOrderAmount || 0)
    );
    const chosen = requested
      ? requested.type === 'free_shipping' && subtotal < Number(requested.minOrderAmount || 0)
        ? enabledMethods.find((m) => m.type !== 'free_shipping') || enabledMethods[0]
        : requested
      : freeMethod || enabledMethods[0];

    shippingMethod = {
      id: String(chosen.id),
      title: String(chosen.title || 'Standard Shipping'),
      cost: Math.max(0, Number(chosen.cost || 0)),
    };
  }

  const shippingCost = shippingMethod.cost;

  // Authoritative coupon validation
  let couponId: any = undefined;
  let validCouponCode: string | undefined = undefined;
  let couponDiscount = 0;

  if (couponCode && typeof couponCode === 'string' && couponCode.trim()) {
    const cleanCode = couponCode.trim().toUpperCase();
    const couponDoc = await db.collection('coupons').findOne({
      code: { $regex: new RegExp(`^${escapeRegex(cleanCode)}$`, 'i') },
    });

    if (!couponDoc) {
      throw new Error(`Promo code "${cleanCode}" is invalid.`);
    }
    if (couponDoc.isActive === false) {
      throw new Error(`Promo code "${cleanCode}" is currently disabled.`);
    }

    const now = new Date();
    if (couponDoc.startDate && now < new Date(couponDoc.startDate)) {
      throw new Error(`Promo code "${cleanCode}" is not active yet.`);
    }
    if (couponDoc.endDate && now > new Date(couponDoc.endDate)) {
      throw new Error(`Promo code "${cleanCode}" has expired.`);
    }

    const usageLimit = couponDoc.usageLimit !== undefined && couponDoc.usageLimit !== null ? Number(couponDoc.usageLimit) : undefined;
    const usedCount = Number(couponDoc.usedCount || 0);
    if (usageLimit !== undefined && usedCount >= usageLimit) {
      throw new Error(`Promo code "${cleanCode}" redemption limit has been reached.`);
    }

    const minSpend = couponDoc.minSpend !== undefined && couponDoc.minSpend !== null ? Number(couponDoc.minOrderAmount ?? couponDoc.minSpend) : undefined;
    if (minSpend && subtotal < minSpend) {
      throw new Error(`Minimum order of ৳${minSpend} required for promo code "${cleanCode}".`);
    }

    const discountAmount = Number(couponDoc.discountAmount || 0);
    const maxDiscount = couponDoc.maxDiscount !== undefined && couponDoc.maxDiscount !== null ? Number(couponDoc.maxDiscount) : undefined;

    if (couponDoc.discountType === 'percentage') {
      couponDiscount = (subtotal * discountAmount) / 100;
      if (maxDiscount && maxDiscount > 0 && couponDiscount > maxDiscount) {
        couponDiscount = maxDiscount;
      }
    } else {
      couponDiscount = Math.min(discountAmount, subtotal);
    }

    couponDiscount = Math.round(couponDiscount * 100) / 100;
    couponId = couponDoc._id;
    validCouponCode = String(couponDoc.code || cleanCode);
  }

  // Authoritative tax calculation. Each line is taxed at its category rate
  // (Bangladesh VAT varies by sector), with the store default as fallback.
  const taxSettings = await getTaxSettings();
  const discountedSubtotal = Math.max(0, subtotal - couponDiscount);
  // Distribute the coupon proportionally so category rates stay accurate.
  const discountRatio = subtotal > 0 ? discountedSubtotal / subtotal : 1;
  const tax = computeTax(
    taxSettings,
    discountedSubtotal,
    shippingCost,
    orderItems.map((item) => ({
      amount: Math.round(item.price * item.quantity * discountRatio * 100) / 100,
      categories: (item as any).categories,
    }))
  );

  const total = computeTaxedTotal(discountedSubtotal, shippingCost, tax);

  return {
    orderItems,
    subtotal,
    shippingMethod,
    shippingCost,
    couponId,
    couponCode: validCouponCode,
    couponDiscount,
    tax,
    total,
  };
}

export function generateServerOrderIds() {
  const orderId = crypto.randomUUID();
  const orderNumber = `ORD-${crypto.randomInt(100000, 999999)}`;
  return { orderId, orderNumber };
}

export async function finalizeAndPersistOrder(params: {
  orderId: string;
  orderNumber: string;
  user: AuthenticatedUser;
  customerName: string;
  customerAvatar: string;
  currency: string;
  shippingAddress: Order['shippingAddress'];
  notes?: string;
  paymentMethod: PaymentMethod;
  paymentStatus: 'pending' | 'completed';
  paymentDetails: Order['paymentDetails'];
  computed: ComputedOrderSummary;
  walletAmountUsed?: number;
}): Promise<Order> {
  const db = await getMongoDb();
  const {
    orderId,
    orderNumber,
    user,
    customerName,
    customerAvatar,
    currency,
    shippingAddress,
    notes,
    paymentMethod,
    paymentStatus,
    paymentDetails,
    computed,
    walletAmountUsed = 0,
  } = params;

  const cleanWalletUsed = Math.max(0, Math.round((Number(walletAmountUsed) || 0) * 100) / 100);
  if (cleanWalletUsed > 0) {
    await applyWalletTransaction({
      customerIdentifier: {
        uid: user.uid,
        email: user.email || '',
        phone: shippingAddress?.phone,
        name: customerName,
      },
      type: 'debit',
      amount: cleanWalletUsed,
      description: `Wallet balance adjusted on Order ${orderNumber}`,
      referenceId: orderId,
      createdBy: user.email || user.uid,
    });
  }

  // Atomically consume coupon if one was applied (prevents race condition exceeding usageLimit)
  if (computed.couponId) {
    const couponRes = await db.collection('coupons').updateOne(
      {
        _id: computed.couponId,
        $or: [
          { usageLimit: { $exists: false } },
          { usageLimit: null },
          { $expr: { $lt: [{ $ifNull: ['$usedCount', 0] }, '$usageLimit'] } },
        ],
      } as any,
      {
        $inc: { usedCount: 1 },
        $set: { updatedAt: new Date().toISOString() },
      }
    );
    if (couponRes.matchedCount === 0) {
      throw new Error('Coupon redemption limit was exceeded during checkout.');
    }
  }

  // Atomically decrement stock for stock-managed products with rollback if any item runs out concurrently
  const decremented: Array<{ filter: any; quantity: number }> = [];
  for (const item of computed.orderItems) {
    const baseFilter = normalizeMongoFilter({ _id: item.productId } as any);
    const prodMeta = await db.collection('products').findOne(baseFilter, { projection: { manageStock: 1, name: 1 } });
    if (prodMeta && prodMeta.manageStock === false) continue;

    const decRes = await db.collection('products').updateOne(
      { ...baseFilter, manageStock: { $ne: false }, stock: { $gte: item.quantity } } as any,
      { $inc: { stock: -item.quantity } }
    );
    if (decRes.matchedCount === 0) {
      // Roll back already decremented items and coupon usage
      for (const prev of decremented) {
        await db.collection('products').updateOne(prev.filter, { $inc: { stock: prev.quantity } }).catch(() => {});
      }
      if (computed.couponId) {
        await db.collection('coupons').updateOne({ _id: computed.couponId } as any, { $inc: { usedCount: -1 } }).catch(() => {});
      }
      if (cleanWalletUsed > 0) {
        await applyWalletTransaction({
          customerIdentifier: {
            uid: user.uid,
            email: user.email || '',
            phone: shippingAddress?.phone,
            name: customerName,
          },
          type: 'refund',
          amount: cleanWalletUsed,
          description: `Auto-refund: stock unavailable for Order ${orderNumber}`,
          referenceId: orderId,
          createdBy: 'system',
        }).catch(() => {});
      }
      throw new Error(`"${item.name}" just sold out while completing your order.`);
    }
    decremented.push({ filter: baseFilter, quantity: item.quantity });
  }
  revalidatePublicCache('products');

  const finalTrxId =
    paymentDetails?.trxID ||
    paymentDetails?.transactionId ||
    generateTransactionId(paymentMethod);

  const payableDue = Math.max(0, Math.round((computed.total - cleanWalletUsed) * 100) / 100);

  const newOrder: Order = {
    id: orderId,
    userId: user.uid,
    customerEmail: user.email || '',
    orderNumber,
    date: new Date().toISOString(),
    customerName: customerName.trim() || 'Customer',
    customerAvatar,
    status: 'Pending',
    total: computed.total,
    ...(cleanWalletUsed > 0 ? { walletAmountUsed: cleanWalletUsed } : {}),
    currency: (currency || 'BDT') as Currency,
    ...(computed.couponCode ? { couponCode: computed.couponCode } : {}),
    ...(computed.couponDiscount > 0 ? { couponDiscount: computed.couponDiscount } : {}),
    ...(computed.tax?.applied
      ? {
          taxLabel: computed.tax.label,
          taxRate: computed.tax.rate,
          taxAmount: computed.tax.amount,
          taxMode: computed.tax.mode,
        }
      : {}),
    shippingMethod: computed.shippingMethod,
    paymentMethod,
    paymentStatus,
    paymentDetails: {
      ...paymentDetails,
      method: paymentMethod,
      status: paymentStatus,
      transactionId: finalTrxId,
      trxID: finalTrxId,
      amount: payableDue,
      ...(cleanWalletUsed > 0 ? { walletAmountUsed: cleanWalletUsed, payableDue } : {}),
      currency: (currency || 'BDT') as Currency,
    },
    shippingAddress,
    ...(notes ? { notes: notes.slice(0, 500) } : {}),
    items: computed.orderItems,
  };

  await db.collection('orders').replaceOne(
    { _id: orderId as any },
    { ...newOrder, _id: orderId as any },
    { upsert: true }
  );

  // Immediately clear purchased items from the user's abandoned/active cart record
  removePurchasedItemsFromUserCart(user.uid, computed.orderItems).catch((err) => {
    console.error('Failed to clean purchased items from user cart:', err);
  });
  cancelPendingCartAutomationJobs(user.uid, 'Customer completed order').catch(() => {});

  // Record purchase for frontend Social Proof / Recent Purchase Notification queue
  recordRecentPurchaseFromOrder(newOrder).catch((err) => {
    console.error('Failed to record recent purchase notification:', err);
  });

  // Dispatch server-side order placed notifications asynchronously
  dispatchOrderNotifications({ event: 'order_placed', order: newOrder }).catch((err) => {
    console.error('Order notification dispatch error:', err);
  });

  return newOrder;
}
