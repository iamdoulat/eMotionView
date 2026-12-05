import 'server-only';
import { getMongoDb, normalizeMongoFilter } from '@/lib/mongodb';
import {
  getStaffAndAdminIdentifiers,
  isAdminRole,
  type AuthenticatedUser,
} from '@/lib/server-auth';
import { rewriteR2Value } from '@/lib/data-api-policy';
import {
  cancelPendingCartAutomationJobs,
  enqueueAutomationForCart,
  runDailyAutomationSweep,
} from '@/lib/automation-server';

export const USER_CARTS_COLLECTION = 'user_carts';
export const ABANDONED_CART_THRESHOLD_MS = 60 * 60 * 1000; // 1 hour
export const VERIFY_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

export interface StoredCartProductItem {
  productId: string;
  name: string;
  image: string;
  price: number;
  quantity: number;
  permalink?: string;
  addedAt: string;
  updatedAt: string;
}

export interface UserCartRecord {
  _id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userPhone?: string;
  items: StoredCartProductItem[];
  subtotal: number;
  totalQuantity: number;
  firstAddedAt: string;
  updatedAt: string;
  lastVerifiedAt?: string;
}

export interface VerifiedCartItem extends StoredCartProductItem {
  lineTotal: number;
  ageMinutes: number;
  isAbandoned: boolean;
}

export interface VerifiedUserCart {
  userId: string;
  userName: string;
  userEmail: string;
  userPhone?: string;
  items: VerifiedCartItem[];
  subtotal: number;
  totalQuantity: number;
  firstAddedAt: string;
  updatedAt: string;
  lastVerifiedAt: string;
  oldestAgeMinutes: number;
  isAbandoned: boolean;
  abandonedItemsCount: number;
  abandonedValue: number;
}

function resolveProductId(raw: any): string {
  return String(raw?.productId || raw?.id || raw?._id || '').trim();
}

function summarizeCart(items: StoredCartProductItem[]) {
  const subtotal = Math.round(
    items.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0), 0) * 100
  ) / 100;
  const totalQuantity = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const firstAddedAt = items.reduce((earliest, item) => {
    const t = Date.parse(item.addedAt);
    const e = Date.parse(earliest);
    return Number.isFinite(t) && (!Number.isFinite(e) || t < e) ? item.addedAt : earliest;
  }, items[0]?.addedAt || new Date().toISOString());

  return { subtotal, totalQuantity, firstAddedAt };
}

export async function syncAuthenticatedUserCart(user: AuthenticatedUser, rawItems: unknown[]) {
  const db = await getMongoDb();
  const col = db.collection(USER_CARTS_COLLECTION);

  // Staff / Admin accounts remain strictly in Administration
  if (isAdminRole(user.role)) {
    await col.deleteOne({ _id: user.uid as any });
    return { synced: false, skippedAdmin: true, count: 0 };
  }

  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    await col.deleteOne({ _id: user.uid as any });
    cancelPendingCartAutomationJobs(user.uid, 'Customer cleared cart').catch(() => { });
    return { synced: true, count: 0 };
  }

  const existing = (await col.findOne({ _id: user.uid as any })) as UserCartRecord | null;
  const existingAddedAtMap = new Map<string, string>();
  if (existing && Array.isArray(existing.items)) {
    for (const prev of existing.items) {
      if (prev?.productId && prev?.addedAt) {
        existingAddedAtMap.set(prev.productId, prev.addedAt);
      }
    }
  }

  const nowIso = new Date().toISOString();
  const deduped = new Map<string, StoredCartProductItem>();

  for (const raw of rawItems) {
    const productId = resolveProductId(raw);
    if (!productId) continue;
    const itemObj = raw as Record<string, any>;
    const qty = Math.min(999, Math.max(1, Math.round(Number(itemObj.quantity || 1))));
    const price = Math.max(0, Number(itemObj.price || 0));
    const image =
      Array.isArray(itemObj.images) && itemObj.images[0]
        ? String(itemObj.images[0])
        : typeof itemObj.image === 'string'
          ? itemObj.image
          : '';

    const prev = deduped.get(productId);
    if (prev) {
      prev.quantity = Math.min(999, prev.quantity + qty);
      continue;
    }

    deduped.set(productId, {
      productId,
      name: String(itemObj.name || 'Product').trim().slice(0, 180),
      image: rewriteR2Value(image),
      price,
      quantity: qty,
      ...(typeof itemObj.permalink === 'string' && itemObj.permalink ? { permalink: itemObj.permalink } : {}),
      addedAt: existingAddedAtMap.get(productId) || nowIso,
      updatedAt: nowIso,
    });
  }

  const items = Array.from(deduped.values());
  if (items.length === 0) {
    await col.deleteOne({ _id: user.uid as any });
    return { synced: true, count: 0 };
  }

  // Enrich customer contact metadata from customers/users collections
  const customerDoc =
    (await db.collection('customers').findOne({ $or: [{ _id: user.uid as any }, { uid: user.uid }] })) ||
    (await db.collection('users').findOne({ $or: [{ _id: user.uid as any }, { uid: user.uid }] }));

  const userName =
    String(customerDoc?.name || existing?.userName || user.email?.split('@')[0] || 'Customer').trim();
  const userEmail = String(customerDoc?.email || existing?.userEmail || user.email || '').trim();
  const userPhone = String(
    customerDoc?.mobileNumber ||
    customerDoc?.shippingAddress?.mobileNumber ||
    customerDoc?.shippingAddress?.phone ||
    existing?.userPhone ||
    ''
  ).trim();

  const { subtotal, totalQuantity, firstAddedAt } = summarizeCart(items);

  const nextDoc: UserCartRecord = {
    _id: user.uid,
    userId: user.uid,
    userName,
    userEmail,
    ...(userPhone ? { userPhone } : {}),
    items,
    subtotal,
    totalQuantity,
    firstAddedAt,
    updatedAt: nowIso,
    lastVerifiedAt: nowIso,
  };

  await col.replaceOne({ _id: user.uid as any }, nextDoc as any, { upsert: true });
  enqueueAutomationForCart(user, items).catch((err) => {
    console.error('Abandoned cart workflow enqueue error:', err);
  });
  return { synced: true, count: items.length };
}

export async function removePurchasedItemsFromUserCart(
  userId: string,
  purchasedItems: Array<{ productId?: string }>
): Promise<void> {
  if (!userId || !Array.isArray(purchasedItems) || purchasedItems.length === 0) return;

  const db = await getMongoDb();
  const col = db.collection(USER_CARTS_COLLECTION);
  const existing = (await col.findOne({ _id: userId as any })) as UserCartRecord | null;
  if (!existing || !Array.isArray(existing.items)) return;

  const purchasedIds = new Set(
    purchasedItems.map((i) => String(i.productId || '').trim()).filter(Boolean)
  );
  const remaining = existing.items.filter((item) => !purchasedIds.has(String(item.productId)));

  if (remaining.length === 0) {
    await col.deleteOne({ _id: userId as any });
    return;
  }

  const nowIso = new Date().toISOString();
  const { subtotal, totalQuantity, firstAddedAt } = summarizeCart(remaining);
  await col.updateOne(
    { _id: userId as any },
    {
      $set: {
        items: remaining,
        subtotal,
        totalQuantity,
        firstAddedAt,
        updatedAt: nowIso,
        lastVerifiedAt: nowIso,
      },
    }
  );
}

export async function verifyAndCleanUserCarts() {
  const db = await getMongoDb();
  const col = db.collection(USER_CARTS_COLLECTION);
  const rawCarts = (await col.find({}).toArray()) as unknown as UserCartRecord[];

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (rawCarts.length === 0) {
    return {
      carts: [] as VerifiedUserCart[],
      stats: {
        totalUsers: 0,
        abandonedUsers: 0,
        activeUsers: 0,
        abandonedItemsCount: 0,
        abandonedTotalValue: 0,
        removedCount: 0,
        lastVerifiedAt: nowIso,
      },
    };
  }

  // Exclude Staff, Manager & Admin accounts — only real Customers belong in User-Wise Cart Products
  const staffIds = await getStaffAndAdminIdentifiers();
  const filteredRawCarts: UserCartRecord[] = [];
  for (const cart of rawCarts) {
    const uid = String(cart.userId || cart._id || '').trim();
    const mail = String(cart.userEmail || '').trim().toLowerCase();
    if (staffIds.uids.has(uid) || (mail && staffIds.emails.has(mail))) {
      await col.deleteOne({ _id: cart._id as any });
      continue;
    }
    filteredRawCarts.push(cart);
  }

  if (filteredRawCarts.length === 0) {
    return {
      carts: [] as VerifiedUserCart[],
      stats: {
        totalUsers: 0,
        abandonedUsers: 0,
        activeUsers: 0,
        abandonedItemsCount: 0,
        abandonedTotalValue: 0,
        removedCount: 0,
        lastVerifiedAt: nowIso,
      },
    };
  }

  const userIds = filteredRawCarts.map((c) => String(c.userId || c._id)).filter(Boolean);
  const allProductIds = Array.from(
    new Set(filteredRawCarts.flatMap((c) => (Array.isArray(c.items) ? c.items.map((i) => String(i.productId)) : [])))
  ).filter(Boolean);

  // Fetch non-cancelled orders, valid products (using normalizeMongoFilter for ObjectId + string IDs), and customer/user profiles
  const [recentOrders, productDocs, customerDocs, userDocs] = await Promise.all([
    db
      .collection('orders')
      .find({ userId: { $in: userIds }, status: { $ne: 'Cancelled' } })
      .project({ userId: 1, date: 1, items: 1 })
      .toArray(),
    allProductIds.length > 0
      ? db
          .collection('products')
          .find(
            normalizeMongoFilter({
              $or: [{ _id: { $in: allProductIds as any } }, { id: { $in: allProductIds } }],
            } as any)
          )
          .project({ _id: 1, id: 1, name: 1, price: 1, images: 1, permalink: 1, slug: 1 })
          .toArray()
      : Promise.resolve([]),
    db
      .collection('customers')
      .find(
        normalizeMongoFilter({
          $or: [{ _id: { $in: userIds as any } }, { uid: { $in: userIds } }],
        } as any)
      )
      .project({ _id: 1, uid: 1, name: 1, email: 1, mobileNumber: 1, phone: 1, shippingAddress: 1 })
      .toArray(),
    db
      .collection('users')
      .find(
        normalizeMongoFilter({
          $or: [{ _id: { $in: userIds as any } }, { uid: { $in: userIds } }],
        } as any)
      )
      .project({ _id: 1, uid: 1, name: 1, displayName: 1, email: 1, mobileNumber: 1, phone: 1 })
      .toArray(),
  ]);

  const productMap = new Map<string, any>();
  for (const p of productDocs) {
    const pId = p._id ? p._id.toString() : '';
    if (pId) productMap.set(pId, p);
    if (p.id) productMap.set(String(p.id), p);
  }

  const customerMap = new Map<string, any>();
  for (const cust of [...userDocs, ...customerDocs]) {
    const cId = cust._id ? cust._id.toString() : '';
    const uId = cust.uid ? String(cust.uid) : '';
    if (cId) customerMap.set(cId, { ...(customerMap.get(cId) || {}), ...cust });
    if (uId) customerMap.set(uId, { ...(customerMap.get(uId) || {}), ...cust });
  }

  // Build map of userId -> latest non-cancelled purchase timestamp per productId
  const userPurchasedMap = new Map<string, Map<string, number>>();
  for (const order of recentOrders) {
    const uid = String(order.userId || '');
    const orderMs = Date.parse(String(order.date || ''));
    if (!uid || !Number.isFinite(orderMs) || !Array.isArray(order.items)) continue;
    let prodTimeMap = userPurchasedMap.get(uid);
    if (!prodTimeMap) {
      prodTimeMap = new Map<string, number>();
      userPurchasedMap.set(uid, prodTimeMap);
    }
    for (const item of order.items) {
      const pid = String(item?.productId || '');
      if (!pid) continue;
      const prevTime = prodTimeMap.get(pid) || 0;
      if (orderMs > prevTime) prodTimeMap.set(pid, orderMs);
    }
  }

  let removedCount = 0;
  const verifiedCarts: VerifiedUserCart[] = [];

  for (const cart of filteredRawCarts) {
    const uid = String(cart.userId || cart._id);
    const prodPurchases = userPurchasedMap.get(uid);
    const origItems = Array.isArray(cart.items) ? cart.items : [];
    const survivingItems: StoredCartProductItem[] = [];
    let modified = false;

    for (const item of origItems) {
      const pid = String(item.productId || '');
      if (!pid) {
        modified = true;
        removedCount += 1;
        continue;
      }

      const addedMs = Date.parse(item.addedAt || cart.updatedAt || nowIso);
      const purchasedMs = prodPurchases?.get(pid);
      // If purchased after adding to cart, strip from abandoned cart
      if (purchasedMs && Number.isFinite(addedMs) && purchasedMs >= addedMs - 5000) {
        modified = true;
        removedCount += 1;
        continue;
      }

      // Verify product still exists in catalog
      const catalogProduct = productMap.get(pid);
      if (!catalogProduct) {
        modified = true;
        removedCount += 1;
        continue;
      }

      const freshImage =
        Array.isArray(catalogProduct.images) && catalogProduct.images[0]
          ? rewriteR2Value(String(catalogProduct.images[0]))
          : rewriteR2Value(item.image || '');

      survivingItems.push({
        ...item,
        name: String(catalogProduct.name || item.name),
        price: Number.isFinite(Number(catalogProduct.price)) ? Number(catalogProduct.price) : item.price,
        image: freshImage,
        permalink: catalogProduct.permalink || item.permalink,
      });
    }

    if (survivingItems.length === 0) {
      await col.deleteOne({ _id: cart._id as any });
      continue;
    }

    const cust = customerMap.get(uid);
    const userName = String(cust?.name || cart.userName || 'Customer').trim();
    const userEmail = String(cust?.email || cart.userEmail || '').trim();
    const userPhone = String(
      cust?.mobileNumber ||
      cust?.shippingAddress?.mobileNumber ||
      cust?.shippingAddress?.phone ||
      cart.userPhone ||
      ''
    ).trim();

    const { subtotal, totalQuantity, firstAddedAt } = summarizeCart(survivingItems);

    if (modified || survivingItems.length !== origItems.length) {
      await col.updateOne(
        { _id: cart._id as any },
        {
          $set: {
            userName,
            userEmail,
            ...(userPhone ? { userPhone } : {}),
            items: survivingItems,
            subtotal,
            totalQuantity,
            firstAddedAt,
            lastVerifiedAt: nowIso,
          },
        }
      );
    } else {
      await col.updateOne({ _id: cart._id as any }, { $set: { lastVerifiedAt: nowIso } });
    }

    const verifiedItems: VerifiedCartItem[] = survivingItems.map((item) => {
      const refMs = Date.parse(item.addedAt || cart.updatedAt || nowIso);
      const ageMs = Math.max(0, nowMs - (Number.isFinite(refMs) ? refMs : nowMs));
      const ageMinutes = Math.floor(ageMs / 60_000);
      const isAbandoned = ageMs >= ABANDONED_CART_THRESHOLD_MS;
      return {
        ...item,
        lineTotal: Math.round(item.price * item.quantity * 100) / 100,
        ageMinutes,
        isAbandoned,
      };
    });

    const oldestAgeMinutes = verifiedItems.reduce(
      (max, it) => (it.ageMinutes > max ? it.ageMinutes : max),
      0
    );
    const abandonedItems = verifiedItems.filter((it) => it.isAbandoned);
    const isAbandoned = abandonedItems.length > 0;
    const abandonedValue =
      Math.round(abandonedItems.reduce((s, it) => s + it.lineTotal, 0) * 100) / 100;

    verifiedCarts.push({
      userId: uid,
      userName,
      userEmail,
      ...(userPhone ? { userPhone } : {}),
      items: verifiedItems,
      subtotal,
      totalQuantity,
      firstAddedAt,
      updatedAt: cart.updatedAt || nowIso,
      lastVerifiedAt: nowIso,
      oldestAgeMinutes,
      isAbandoned,
      abandonedItemsCount: abandonedItems.length,
      abandonedValue,
    });
  }

  verifiedCarts.sort((a, b) => {
    if (a.isAbandoned !== b.isAbandoned) return a.isAbandoned ? -1 : 1;
    return b.oldestAgeMinutes - a.oldestAgeMinutes;
  });

  const abandonedUsersList = verifiedCarts.filter((c) => c.isAbandoned);

  runDailyAutomationSweep().catch((err) => {
    console.error('Background daily automation sweep error during cart verify:', err);
  });

  return {
    carts: verifiedCarts,
    stats: {
      totalUsers: verifiedCarts.length,
      abandonedUsers: abandonedUsersList.length,
      activeUsers: verifiedCarts.length - abandonedUsersList.length,
      abandonedItemsCount: abandonedUsersList.reduce((s, c) => s + c.abandonedItemsCount, 0),
      abandonedTotalValue:
        Math.round(abandonedUsersList.reduce((s, c) => s + c.abandonedValue, 0) * 100) / 100,
      removedCount,
      lastVerifiedAt: nowIso,
    },
  };
}

export const WISHLISTS_COLLECTION = 'wishlists';

export interface VerifiedWishlistItem {
  productId: string;
  name: string;
  image: string;
  price: number;
  stock?: number;
  manageStock?: boolean;
  permalink?: string;
}

export interface VerifiedUserWishlist {
  userId: string;
  userName: string;
  userEmail: string;
  userPhone?: string;
  items: VerifiedWishlistItem[];
  totalValue: number;
  updatedAt?: string;
}

export interface VerifiedWishlistStats {
  totalWishlistUsers: number;
  totalWishlistItems: number;
  totalWishlistValue: number;
}

function buildWishlistProductKeySet(doc: Record<string, any>): string[] {
  const keys: string[] = [];
  if (doc?._id !== undefined && doc?._id !== null) keys.push(String(doc._id));
  if (typeof doc?.id === 'string' && doc.id.trim()) keys.push(doc.id.trim());
  return keys;
}

function extractWishlistImageUrl(product: Record<string, any>): string {
  const firstImg = Array.isArray(product?.images) ? product.images[0] : undefined;
  const raw =
    typeof firstImg === 'string'
      ? firstImg
      : typeof firstImg?.url === 'string'
        ? firstImg.url
        : typeof firstImg?.src === 'string'
          ? firstImg.src
          : typeof product?.image === 'string'
            ? product.image
            : '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/api/r2/proxy') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('/')
  ) {
    return trimmed;
  }
  return `/api/r2/proxy?key=${encodeURIComponent(trimmed)}`;
}

export async function getVerifiedUserWishlists(): Promise<{
  wishlists: VerifiedUserWishlist[];
  stats: VerifiedWishlistStats;
}> {
  const db = await getMongoDb();
  const staffIds = await getStaffAndAdminIdentifiers();
  const wishlistDocs = (await db.collection(WISHLISTS_COLLECTION).find({}).toArray()).filter(
    (doc: any) => {
      const uid = String(doc?.userId || doc?._id || '').trim();
      return Boolean(uid) && !staffIds.uids.has(uid);
    }
  );

  const candidateUserIds = Array.from(
    new Set(
      wishlistDocs
        .map((doc: any) => String(doc?.userId || doc?._id || '').trim())
        .filter(Boolean)
    )
  );

  const candidateProductIds = Array.from(
    new Set(
      wishlistDocs.flatMap((doc: any) =>
        Array.isArray(doc?.productIds)
          ? doc.productIds.map((pid: unknown) => String(pid || '').trim()).filter(Boolean)
          : []
      )
    )
  );

  const productMap = new Map<string, Record<string, any>>();
  if (candidateProductIds.length > 0) {
    const productDocs = await db
      .collection('products')
      .find(
        {},
        {
          projection: {
            _id: 1,
            id: 1,
            name: 1,
            price: 1,
            salePrice: 1,
            regularPrice: 1,
            images: 1,
            image: 1,
            stock: 1,
            manageStock: 1,
            permalink: 1,
            slug: 1,
          },
        }
      )
      .toArray();
    for (const pDoc of productDocs) {
      for (const key of buildWishlistProductKeySet(pDoc as Record<string, any>)) {
        if (candidateProductIds.includes(key)) {
          productMap.set(key, pDoc as Record<string, any>);
        }
      }
    }
  }

  const userMap = new Map<string, Record<string, any>>();
  if (candidateUserIds.length > 0) {
    const [customerDocs, userDocs] = await Promise.all([
      db
        .collection('customers')
        .find({
          $or: [{ _id: { $in: candidateUserIds as any } }, { uid: { $in: candidateUserIds } }],
        })
        .toArray(),
      db
        .collection('users')
        .find({
          $or: [{ _id: { $in: candidateUserIds as any } }, { uid: { $in: candidateUserIds } }],
        })
        .toArray(),
    ]);

    for (const uDoc of [...userDocs, ...customerDocs]) {
      const uidKey = String((uDoc as any)?.uid || '').trim();
      const idKey = String((uDoc as any)?._id || '').trim();
      if (uidKey) userMap.set(uidKey, uDoc as Record<string, any>);
      if (idKey) userMap.set(idKey, uDoc as Record<string, any>);
    }
  }

  const wishlists: VerifiedUserWishlist[] = [];
  for (const wDoc of wishlistDocs) {
    const uid = String((wDoc as any)?.userId || (wDoc as any)?._id || '').trim();
    if (!uid) continue;

    const rawProductIds: string[] = Array.isArray((wDoc as any)?.productIds)
      ? Array.from(
        new Set(
          (wDoc as any).productIds.map((pid: unknown) => String(pid || '').trim()).filter(Boolean)
        )
      )
      : [];

    if (rawProductIds.length === 0) continue;

    const validItems: VerifiedWishlistItem[] = [];
    const validIds: string[] = [];

    for (const pid of rawProductIds) {
      const product = productMap.get(pid);
      if (!product) continue;
      validIds.push(pid);

      const rawPrice = Number(product.price ?? product.salePrice ?? product.regularPrice ?? 0);
      const price = Number.isFinite(rawPrice) ? Math.max(0, rawPrice) : 0;
      const stockNum =
        typeof product.stock === 'number' && Number.isFinite(product.stock)
          ? product.stock
          : undefined;
      const permalink =
        typeof product.permalink === 'string' && product.permalink.trim()
          ? product.permalink.trim()
          : typeof product.slug === 'string' && product.slug.trim()
            ? product.slug.trim()
            : undefined;

      validItems.push({
        productId: pid,
        name: String(product.name || 'Unnamed Product'),
        image: extractWishlistImageUrl(product),
        price,
        ...(stockNum !== undefined ? { stock: stockNum } : {}),
        ...(typeof product.manageStock === 'boolean'
          ? { manageStock: product.manageStock }
          : {}),
        ...(permalink ? { permalink } : {}),
      });
    }

    // Keep stored wishlist clean if deleted products were referenced
    if (validIds.length !== rawProductIds.length) {
      if (validIds.length === 0) {
        await db.collection(WISHLISTS_COLLECTION).deleteOne({ _id: (wDoc as any)._id });
        continue;
      }
      await db
        .collection(WISHLISTS_COLLECTION)
        .updateOne({ _id: (wDoc as any)._id }, { $set: { productIds: validIds } });
    }

    if (validItems.length === 0) continue;

    const profile = userMap.get(uid) || {};
    const profileEmailLower = String(profile.email || '').trim().toLowerCase();
    if (
      isAdminRole(profile.role) ||
      (profileEmailLower && staffIds.emails.has(profileEmailLower))
    ) {
      continue;
    }
    const fullNameFromParts = [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim();
    const userName = String(
      profile.name || profile.displayName || fullNameFromParts || profile.email || uid
    ).trim();
    const userEmail = String(profile.email || '').trim();
    const userPhone = String(profile.mobileNumber || profile.phone || '').trim();
    const totalValue =
      Math.round(validItems.reduce((sum, item) => sum + item.price, 0) * 100) / 100;

    wishlists.push({
      userId: uid,
      userName,
      userEmail,
      ...(userPhone ? { userPhone } : {}),
      items: validItems,
      totalValue,
      ...(typeof (wDoc as any)?.updatedAt === 'string'
        ? { updatedAt: (wDoc as any).updatedAt }
        : {}),
    });
  }

  wishlists.sort((a, b) => b.items.length - a.items.length || b.totalValue - a.totalValue);

  return {
    wishlists,
    stats: {
      totalWishlistUsers: wishlists.length,
      totalWishlistItems: wishlists.reduce((s, w) => s + w.items.length, 0),
      totalWishlistValue:
        Math.round(wishlists.reduce((s, w) => s + w.totalValue, 0) * 100) / 100,
    },
  };
}

export async function removeUserWishlistItem(userId: string, productId?: string): Promise<void> {
  const uid = userId.trim();
  if (!uid) return;
  const db = await getMongoDb();
  const coll = db.collection(WISHLISTS_COLLECTION);

  if (!productId || !productId.trim()) {
    await coll.deleteOne({ $or: [{ _id: uid as any }, { userId: uid }] });
    return;
  }

  const pid = productId.trim();
  const existing = await coll.findOne({ $or: [{ _id: uid as any }, { userId: uid }] });
  if (!existing) return;

  const nextIds = Array.isArray((existing as any).productIds)
    ? (existing as any).productIds.filter((id: unknown) => String(id || '').trim() !== pid)
    : [];

  if (nextIds.length === 0) {
    await coll.deleteOne({ _id: (existing as any)._id });
  } else {
    await coll.updateOne(
      { _id: (existing as any)._id },
      { $set: { productIds: nextIds, updatedAt: new Date().toISOString() } }
    );
  }
}
