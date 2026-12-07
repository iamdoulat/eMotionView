import { NextRequest, NextResponse } from 'next/server';
import { findMany, findOne, insertOne, updateOne, deleteOne } from '@/lib/mongodb';
import { getAuthenticatedUser, isAdminRole, requireAdmin } from '@/lib/server-auth';
import { triggerSitemapRegeneration } from '@/lib/sitemap-generator';
import { revalidatePublicCache } from '@/lib/public-data';
import { enqueueAutomationForWishlist } from '@/lib/automation-server';
import { hasUserPurchasedProduct } from '@/lib/purchase-verification';
import {
  COLLECTION_NAME_RE,
  PUBLIC_ADMIN_SETTINGS_IDS,
  PUBLIC_COLLECTION_READS,
  PUBLIC_SETTINGS_IDS,
  SELF_SCOPED_COLLECTIONS,
  SITEMAP_COLLECTIONS,
  buildSafeMongoFilter,
  prepareAdminWriteData,
  sanitizeCustomerSelfUpdate,
  sanitizeDocForResponse,
  sanitizeProductQuestionWrite,
  sanitizeReviewWrite,
} from '@/lib/data-api-policy';

export async function GET(req: NextRequest, { params }: { params: Promise<{ collection: string }> }) {
  const { collection } = await params;
  if (!COLLECTION_NAME_RE.test(collection)) {
    return NextResponse.json({ error: 'Invalid collection' }, { status: 400 });
  }

  const url = new URL(req.url);
  const id = url.searchParams.get('id');
  const field = url.searchParams.get('field');
  const value = url.searchParams.get('value');
  const rawFilters = url.searchParams.get('filters');
  const sortField = url.searchParams.get('sort');
  const sortDir = url.searchParams.get('dir') === 'desc' ? -1 : 1;
  const rawLimit = url.searchParams.get('limit');
  const parsedLimit = rawLimit ? parseInt(rawLimit, 10) : undefined;

  const user = await getAuthenticatedUser(req);
  const isAdmin = isAdminRole(user?.role);

  const isAllowedSingleSetting =
    Boolean(id) &&
    ((collection === 'settings' && PUBLIC_SETTINGS_IDS.has(id!)) ||
      (collection === 'admin_settings' && PUBLIC_ADMIN_SETTINGS_IDS.has(id!)));

  // Enforce strict Read Access Control Policy
  if (!isAdmin) {
    if (isAllowedSingleSetting) {
      // Allowed single public config lookup (sanitized strictly per ID)
    } else if (PUBLIC_COLLECTION_READS.has(collection)) {
      // Allowed public catalog/content lookup
    } else if (SELF_SCOPED_COLLECTIONS.has(collection)) {
      if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
      if ((collection === 'staffs' || collection === 'users' || collection === 'customers' || collection === 'wishlists') && (!id || id !== user.uid)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    } else {
      // All other collections (notifications, notification_logs, mail_logs, contact_messages, suppliers, coupons, analytics, settings list, etc.)
      return NextResponse.json({ error: user ? 'Forbidden' : 'Unauthorized' }, { status: user ? 403 : 401 });
    }
  }

  try {
    if (id) {
      let doc = await findOne(collection, { _id: id } as any);
      if (!doc && (collection === 'staffs' || collection === 'users' || collection === 'customers')) {
        doc = await findOne(collection, { uid: id } as any);
        if (!doc && user?.email && user.emailVerified && (id === user.uid || isAdmin)) {
          doc = await findOne(collection, {
            $or: [{ email: user.email }, { email: user.email.toLowerCase() }],
          } as any);
        }
      }
      if (!doc) {
        if (collection === 'admin_settings') {
          if (id === 'currency') return NextResponse.json({ _id: 'currency', currency: 'BDT' });
          if (id === 'shipping') {
            return NextResponse.json({
              _id: 'shipping',
              methods: [
                {
                  id: 'flat_rate',
                  type: 'flat_rate',
                  title: 'Flat Rate',
                  cost: 5,
                  isEnabled: true,
                  description: 'Standard shipping',
                },
              ],
            });
          }
          if (id === 'cod_payment') return NextResponse.json({ _id: 'cod_payment', isEnabled: true });
          if (id.endsWith('_payment')) return NextResponse.json({ _id: id, isEnabled: false });
        }
        return NextResponse.json({ error: 'Not found' }, { status: 404 });
      }
      if (collection === 'orders' && !isAdmin && (!user?.uid || doc.userId !== user.uid)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }

      const sanitized = sanitizeDocForResponse(collection, doc, isAdmin);
      if (!sanitized) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      return NextResponse.json(sanitized);
    }

    const filter = buildSafeMongoFilter(rawFilters);
    if (field && value !== null && /^[a-zA-Z0-9_.]{1,64}$/.test(field) && !field.startsWith('$')) {
      filter[field] = value;
    }

    if (collection === 'orders' && !isAdmin) {
      filter.userId = user!.uid;
    }
    if (collection === 'reviews' && !isAdmin) {
      filter.status = 'approved';
    }

    const safeSortField = sortField && /^[a-zA-Z0-9_.]{1,64}$/.test(sortField) && !sortField.startsWith('$') ? sortField : undefined;
    const maxAllowed = isAdmin ? 5000 : 500;
    const safeLimit = parsedLimit && !Number.isNaN(parsedLimit) && parsedLimit > 0
      ? Math.min(parsedLimit, maxAllowed)
      : maxAllowed;

    const docs = await findMany(
      collection,
      filter as any,
      safeSortField ? ({ [safeSortField]: sortDir } as any) : undefined,
      safeLimit
    );

    return NextResponse.json(
      docs
        .map((d: any) => sanitizeDocForResponse(collection, d, isAdmin))
        .filter((d: any) => d !== null)
    );
  } catch {
    return NextResponse.json({ error: 'Database query failed' }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ collection: string }> }) {
  const { collection } = await params;
  if (!COLLECTION_NAME_RE.test(collection)) {
    return NextResponse.json({ error: 'Invalid collection' }, { status: 400 });
  }

  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const isAdmin = isAdminRole(user.role);

  try {
    let body = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    if (!isAdmin) {
      if (collection === 'customers') {
        const existing = await findOne('customers', { _id: user.uid } as any);
        body = sanitizeCustomerSelfUpdate(body, user.uid, user.email, existing);
      } else if (collection === 'wishlists') {
        const productIds = Array.isArray(body.productIds)
          ? body.productIds.filter((x: any) => typeof x === 'string').slice(0, 200)
          : [];
        body = { _id: user.uid, productIds };
      } else if (collection === 'reviews') {
        body = sanitizeReviewWrite(body, user.uid);
        if (!body.productId || !body.comment) {
          return NextResponse.json({ error: 'productId and comment are required' }, { status: 400 });
        }
        const purchased = await hasUserPurchasedProduct(user.uid, body.productId);
        if (!purchased) {
          return NextResponse.json(
            { error: 'Only customers who have purchased this product can submit a review.' },
            { status: 403 }
          );
        }
      } else if (collection === 'product_questions') {
        body = sanitizeProductQuestionWrite(body, user.uid);
        if (!body.productId || !body.question) {
          return NextResponse.json({ error: 'productId and question are required' }, { status: 400 });
        }
        const purchased = await hasUserPurchasedProduct(user.uid, body.productId);
        if (purchased) {
          return NextResponse.json(
            { error: 'Pre-purchase questions are closed because you have already purchased this product.' },
            { status: 403 }
          );
        }
      } else {
        // Orders MUST be created through /api/orders/create or payment gateway execution endpoints!
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    } else {
      const targetId = String(body._id || body.id || '');
      const existing = targetId ? await findOne(collection, { _id: targetId } as any) : null;
      body = prepareAdminWriteData(collection, targetId, body, existing);
    }

    const id = await insertOne(collection, body);
    revalidatePublicCache(collection, id);
    if (!isAdmin && collection === 'wishlists' && Array.isArray((body as any).productIds) && (body as any).productIds.length > 0) {
      enqueueAutomationForWishlist(user.uid, (body as any).productIds).catch(() => {});
    }
    if (SITEMAP_COLLECTIONS.has(collection)) {
      triggerSitemapRegeneration();
    }
    return NextResponse.json({ id }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Failed to create record' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ collection: string }> }) {
  const { collection } = await params;
  if (!COLLECTION_NAME_RE.test(collection)) {
    return NextResponse.json({ error: 'Invalid collection' }, { status: 400 });
  }

  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const isAdmin = isAdminRole(user.role);

  try {
    const body = await req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }
    const { _id, ...rawData } = body;
    const url = new URL(req.url);
    const targetId = _id || url.searchParams.get('id');
    if (!targetId || typeof targetId !== 'string') {
      return NextResponse.json({ error: '_id is required' }, { status: 400 });
    }

    let dataToSave = rawData;

    if (!isAdmin) {
      if (collection === 'customers' && targetId === user.uid) {
        const existing = await findOne('customers', { _id: targetId } as any);
        dataToSave = sanitizeCustomerSelfUpdate(rawData, user.uid, user.email, existing);
      } else if (collection === 'wishlists' && targetId === user.uid) {
        const productIds = Array.isArray(rawData.productIds)
          ? rawData.productIds.filter((x: any) => typeof x === 'string').slice(0, 200)
          : [];
        dataToSave = { productIds };
      } else {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    } else {
      const existing = await findOne(collection, { _id: targetId } as any);
      dataToSave = prepareAdminWriteData(collection, targetId, rawData, existing);
    }

    await updateOne(collection, { _id: targetId } as any, dataToSave, true);
    revalidatePublicCache(collection, targetId);
    if (!isAdmin && collection === 'wishlists' && Array.isArray((dataToSave as any).productIds) && (dataToSave as any).productIds.length > 0) {
      enqueueAutomationForWishlist(user.uid, (dataToSave as any).productIds).catch(() => {});
    }
    if (SITEMAP_COLLECTIONS.has(collection)) {
      triggerSitemapRegeneration();
    }
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Failed to update record' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ collection: string }> }) {
  const { collection } = await params;
  if (!COLLECTION_NAME_RE.test(collection)) {
    return NextResponse.json({ error: 'Invalid collection' }, { status: 400 });
  }

  const adminUser = await requireAdmin(req);
  if (!adminUser) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const url = new URL(req.url);
  const id = url.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id query param required' }, { status: 400 });
  try {
    await deleteOne(collection, { _id: id } as any);
    revalidatePublicCache(collection, id);
    if (SITEMAP_COLLECTIONS.has(collection)) {
      triggerSitemapRegeneration();
    }
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Failed to delete record' }, { status: 500 });
  }
}
