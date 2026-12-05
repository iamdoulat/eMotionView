import 'server-only';
import { getMongoDb } from '@/lib/mongodb';
import { rewriteR2Value } from '@/lib/data-api-policy';
import type { Order } from '@/lib/placeholder-data';

export const RECENT_PURCHASES_COLLECTION = 'recent_purchase_notifications';

export interface RecentPurchaseNotificationDoc {
  _id: string;
  id: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  headline: string;
  productId: string;
  productName: string;
  productImage: string;
  productPermalink?: string;
  location: string;
  footerText: string;
  timeTextOverride?: string;
  purchasedAt: string;
  enabled: boolean;
  deleted?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicRecentPurchaseItem {
  id: string;
  orderId: string;
  headline: string;
  productId: string;
  productName: string;
  productImage: string;
  productPermalink?: string;
  location: string;
  footerText: string;
  timeTextOverride?: string;
  purchasedAt: string;
}

function normalizeImageValue(raw: unknown): string {
  const rewritten = rewriteR2Value(raw);
  const str = typeof rewritten === 'string' ? rewritten.trim() : '';
  if (!str) return '/icon-192.png';
  if (
    str.startsWith('http://') ||
    str.startsWith('https://') ||
    str.startsWith('/api/r2/proxy') ||
    str.startsWith('data:') ||
    str.startsWith('/')
  ) {
    return str;
  }
  return `/api/r2/proxy?key=${encodeURIComponent(str)}`;
}

export function formatPurchaseLocation(shippingAddress?: Order['shippingAddress'] | null): string {
  if (!shippingAddress) return 'Bangladesh';
  const cityOrState = String(shippingAddress.city || shippingAddress.state || '').trim();
  const rawCountry = String(shippingAddress.country || '').trim();
  const country =
    !rawCountry || rawCountry.toUpperCase() === 'BD' ? 'Bangladesh' : rawCountry;

  if (cityOrState && country && cityOrState.toLowerCase() !== country.toLowerCase()) {
    return `${cityOrState}, ${country}`;
  }
  return cityOrState || country || 'Bangladesh';
}

function buildOrderNotificationDoc(
  order: Partial<Order> & Record<string, any>,
  productLookup?: Map<string, Record<string, any>>
): RecentPurchaseNotificationDoc | null {
  const orderId = String(order.id || order._id || '').trim();
  if (!orderId) return null;
  if (String(order.status || '') === 'Cancelled') return null;

  const items = Array.isArray(order.items) ? order.items : [];
  const primaryItem = items[0];
  if (!primaryItem) return null;

  const productId = String(primaryItem.productId || '').trim();
  const matchedProduct = productId ? productLookup?.get(productId) : undefined;
  const rawProductImg =
    primaryItem.image ||
    (Array.isArray(matchedProduct?.images) ? matchedProduct?.images[0] : undefined) ||
    matchedProduct?.image ||
    '';

  const productPermalink =
    typeof matchedProduct?.permalink === 'string' && matchedProduct.permalink.trim()
      ? matchedProduct.permalink.trim()
      : typeof matchedProduct?.slug === 'string' && matchedProduct.slug.trim()
        ? matchedProduct.slug.trim()
        : undefined;

  const purchasedAt =
    typeof order.date === 'string' && !Number.isNaN(new Date(order.date).getTime())
      ? order.date
      : typeof order.createdAt === 'string' && !Number.isNaN(new Date(order.createdAt).getTime())
        ? order.createdAt
        : new Date().toISOString();

  const nowIso = new Date().toISOString();

  return {
    _id: orderId,
    id: orderId,
    orderId,
    orderNumber: String(order.orderNumber || orderId.slice(0, 8)).trim(),
    customerName: String(order.customerName || 'Someone').trim() || 'Someone',
    headline: 'Someone recently bought',
    productId,
    productName: String(primaryItem.name || matchedProduct?.name || 'Featured Product').trim(),
    productImage: normalizeImageValue(rawProductImg),
    ...(productPermalink ? { productPermalink } : {}),
    location: formatPurchaseLocation(order.shippingAddress),
    footerText: 'Popular item right now',
    purchasedAt,
    enabled: true,
    deleted: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

/**
 * Inserts a Recent Purchase Notification record for a newly created order
 * without overwriting existing admin edits or deleted tombstones.
 */
export async function recordRecentPurchaseFromOrder(order: Order): Promise<void> {
  const db = await getMongoDb();
  const primaryProductId = String(order.items?.[0]?.productId || '').trim();
  const productLookup = new Map<string, Record<string, any>>();

  if (primaryProductId) {
    const productDocs = await db
      .collection('products')
      .find(
        { $or: [{ _id: primaryProductId as any }, { id: primaryProductId }] },
        { projection: { _id: 1, id: 1, name: 1, images: 1, image: 1, permalink: 1, slug: 1 } }
      )
      .toArray();
    for (const p of productDocs) {
      if ((p as any)._id) productLookup.set(String((p as any)._id), p as Record<string, any>);
      if ((p as any).id) productLookup.set(String((p as any).id), p as Record<string, any>);
    }
  }

  const doc = buildOrderNotificationDoc(order as any, productLookup);
  if (!doc) return;

  await db.collection(RECENT_PURCHASES_COLLECTION).updateOne(
    { _id: doc._id as any },
    { $setOnInsert: doc },
    { upsert: true }
  );
}

/**
 * Ensures all non-cancelled recent orders exist in `recent_purchase_notifications`.
 * Respects admin-edited fields and soft-deleted tombstones (`deleted: true`).
 */
export async function syncRecentPurchaseNotifications(): Promise<number> {
  const db = await getMongoDb();
  const ordersColl = db.collection('orders');
  const notifColl = db.collection(RECENT_PURCHASES_COLLECTION);

  const [orders, existingDocs] = await Promise.all([
    ordersColl
      .find({ status: { $ne: 'Cancelled' } })
      .sort({ date: -1 })
      .toArray(),
    notifColl.find({}, { projection: { _id: 1 } }).toArray(),
  ]);

  const existingIds = new Set(existingDocs.map((d: any) => String(d._id)));
  const missingOrders = orders.filter((o: any) => {
    const oid = String(o.id || o._id || '').trim();
    return oid && !existingIds.has(oid) && Array.isArray(o.items) && o.items.length > 0;
  });

  if (missingOrders.length === 0) return 0;

  const productDocs = await db
    .collection('products')
    .find({}, { projection: { _id: 1, id: 1, name: 1, images: 1, image: 1, permalink: 1, slug: 1 } })
    .toArray();

  const productLookup = new Map<string, Record<string, any>>();
  for (const p of productDocs) {
    if ((p as any)._id) productLookup.set(String((p as any)._id), p as Record<string, any>);
    if ((p as any).id) productLookup.set(String((p as any).id), p as Record<string, any>);
  }

  let insertedCount = 0;
  for (const order of missingOrders) {
    const doc = buildOrderNotificationDoc(order as any, productLookup);
    if (!doc) continue;
    const res = await notifColl.updateOne(
      { _id: doc._id as any },
      { $setOnInsert: doc },
      { upsert: true }
    );
    if (res.upsertedCount > 0) insertedCount += 1;
  }

  return insertedCount;
}

function serializeNotification(doc: Record<string, any>): RecentPurchaseNotificationDoc {
  const id = String(doc.id || doc._id || '').trim();
  return {
    _id: id,
    id,
    orderId: String(doc.orderId || id),
    orderNumber: String(doc.orderNumber || id.slice(0, 8)),
    customerName: String(doc.customerName || 'Someone'),
    headline: String(doc.headline || 'Someone recently bought'),
    productId: String(doc.productId || ''),
    productName: String(doc.productName || 'Featured Product'),
    productImage: normalizeImageValue(doc.productImage),
    ...(typeof doc.productPermalink === 'string' && doc.productPermalink.trim()
      ? { productPermalink: doc.productPermalink.trim() }
      : {}),
    location: String(doc.location || 'Bangladesh'),
    footerText: String(doc.footerText || 'Popular item right now'),
    ...(typeof doc.timeTextOverride === 'string' && doc.timeTextOverride.trim()
      ? { timeTextOverride: doc.timeTextOverride.trim() }
      : {}),
    purchasedAt: String(doc.purchasedAt || doc.createdAt || new Date().toISOString()),
    enabled: doc.enabled !== false,
    deleted: Boolean(doc.deleted),
    createdAt: String(doc.createdAt || new Date().toISOString()),
    updatedAt: String(doc.updatedAt || new Date().toISOString()),
  };
}

export async function listAdminRecentPurchases(): Promise<{
  notifications: RecentPurchaseNotificationDoc[];
  stats: {
    total: number;
    active: number;
    disabled: number;
    liveQueueCount: number;
  };
}> {
  await syncRecentPurchaseNotifications();
  const db = await getMongoDb();

  const docs = await db
    .collection(RECENT_PURCHASES_COLLECTION)
    .find({ deleted: { $ne: true } })
    .sort({ purchasedAt: -1, createdAt: -1 })
    .toArray();

  const notifications = docs.map((d: any) => serializeNotification(d));
  const activeCount = notifications.filter((n) => n.enabled).length;

  return {
    notifications,
    stats: {
      total: notifications.length,
      active: activeCount,
      disabled: notifications.length - activeCount,
      liveQueueCount: Math.min(10, activeCount),
    },
  };
}

export async function getPublicRecentPurchases(limit = 10): Promise<PublicRecentPurchaseItem[]> {
  await syncRecentPurchaseNotifications();
  const db = await getMongoDb();

  const docs = await db
    .collection(RECENT_PURCHASES_COLLECTION)
    .find({ deleted: { $ne: true }, enabled: { $ne: false } })
    .sort({ purchasedAt: -1, createdAt: -1 })
    .limit(Math.max(1, Math.min(20, limit)))
    .toArray();

  return docs.map((raw: any) => {
    const n = serializeNotification(raw);
    return {
      id: n.id,
      orderId: n.orderId,
      headline: n.headline,
      productId: n.productId,
      productName: n.productName,
      productImage: n.productImage,
      ...(n.productPermalink ? { productPermalink: n.productPermalink } : {}),
      location: n.location,
      footerText: n.footerText,
      ...(n.timeTextOverride ? { timeTextOverride: n.timeTextOverride } : {}),
      purchasedAt: n.purchasedAt,
    };
  });
}
