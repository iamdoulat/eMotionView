import { NextRequest, NextResponse } from 'next/server';
import { findOne, updateOne, deleteOne, getMongoDb } from '@/lib/mongodb';
import { normalizeMobileForMatch } from '@/lib/membership';
import { getAuthenticatedUser, isAdminRole, requireAdmin } from '@/lib/server-auth';
import { triggerSitemapRegeneration } from '@/lib/sitemap-generator';
import { revalidatePublicCache } from '@/lib/public-data';
import { enqueueAutomationForWishlist } from '@/lib/automation-server';
import {
  COLLECTION_NAME_RE,
  PUBLIC_ADMIN_SETTINGS_IDS,
  PUBLIC_COLLECTION_READS,
  PUBLIC_SETTINGS_IDS,
  SELF_SCOPED_COLLECTIONS,
  SITEMAP_COLLECTIONS,
  prepareAdminWriteData,
  sanitizeCustomerSelfUpdate,
  sanitizeDocForResponse,
  sanitizeReviewWrite,
} from '@/lib/data-api-policy';

export async function GET(req: NextRequest, { params }: { params: Promise<{ collection: string; id: string }> }) {
  const { collection, id } = await params;
  if (!COLLECTION_NAME_RE.test(collection)) {
    return NextResponse.json({ error: 'Invalid collection' }, { status: 400 });
  }

  const user = await getAuthenticatedUser(req);
  const isAdmin = isAdminRole(user?.role);

  const isAllowedSingleSetting =
    (collection === 'settings' && PUBLIC_SETTINGS_IDS.has(id)) ||
    (collection === 'admin_settings' && PUBLIC_ADMIN_SETTINGS_IDS.has(id));

  if (!isAdmin) {
    if (isAllowedSingleSetting) {
      // Allowed public config doc (sanitized strictly)
    } else if (PUBLIC_COLLECTION_READS.has(collection)) {
      // Allowed public catalog/content item
    } else if (SELF_SCOPED_COLLECTIONS.has(collection)) {
      if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      if ((collection === 'staffs' || collection === 'users' || collection === 'customers' || collection === 'wishlists') && id !== user.uid) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    } else {
      return NextResponse.json({ error: user ? 'Forbidden' : 'Unauthorized' }, { status: user ? 403 : 401 });
    }
  }

  try {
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

    if (collection === 'reviews' && !isAdmin && doc.status !== 'approved' && doc.userId !== user?.uid) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    if (collection === 'orders' && !isAdmin && (!user?.uid || doc.userId !== user.uid)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const sanitized = sanitizeDocForResponse(collection, doc, isAdmin);
    if (!sanitized) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    return NextResponse.json(sanitized);
  } catch {
    return NextResponse.json({ error: 'Database query failed' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ collection: string; id: string }> }) {
  const { collection, id } = await params;
  if (!COLLECTION_NAME_RE.test(collection)) {
    return NextResponse.json({ error: 'Invalid collection' }, { status: 400 });
  }

  try {
    const user = await getAuthenticatedUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const isAdmin = isAdminRole(user.role);

    const rawData = await req.json();
    if (!rawData || typeof rawData !== 'object' || Array.isArray(rawData)) {
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
    }

    let dataToSave: Record<string, any> = rawData;

    if (!isAdmin) {
      if (collection === 'customers' && id === user.uid) {
        const existing = await findOne('customers', { _id: id } as any);
        dataToSave = sanitizeCustomerSelfUpdate(rawData, user.uid, user.email, existing);
        if (typeof dataToSave.mobileNumber === 'string' && dataToSave.mobileNumber) {
          const targetNorm = normalizeMobileForMatch(dataToSave.mobileNumber);
          if (targetNorm) {
            const dbInst = await getMongoDb();
            const allWithPhone = await dbInst
              .collection('customers')
              .find({ mobileNumber: { $exists: true, $ne: '' } })
              .project({ _id: 1, uid: 1, mobileNumber: 1 })
              .toArray();
            const conflict = (allWithPhone as any[]).find((c) => {
              if (String(c._id) === id || String(c.uid || '') === user.uid) return false;
              return normalizeMobileForMatch(c.mobileNumber) === targetNorm;
            });
            if (conflict) {
              return NextResponse.json(
                { error: 'This mobile number is already registered with another customer account.' },
                { status: 409 }
              );
            }
            dataToSave.normalizedMobile = targetNorm;
          }
        }
      } else if (collection === 'wishlists' && id === user.uid) {
        const productIds = Array.isArray(rawData.productIds)
          ? rawData.productIds.filter((x: any) => typeof x === 'string').slice(0, 200)
          : [];
        dataToSave = { productIds };
      } else if (collection === 'reviews') {
        const existing = await findOne('reviews', { _id: id } as any);
        if (existing && existing.userId !== user.uid) {
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }
        dataToSave = sanitizeReviewWrite(rawData, user.uid);
        if (!dataToSave.productId || !dataToSave.comment) {
          return NextResponse.json({ error: 'productId and comment are required' }, { status: 400 });
        }
      } else {
        // Orders cannot be client-created/modified directly via /api/data/orders/*
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
    } else {
      const existing = await findOne(collection, { _id: id } as any);
      dataToSave = prepareAdminWriteData(collection, id, rawData, existing);
    }

    if (dataToSave && typeof dataToSave === 'object') {
      delete dataToSave._id;
      delete dataToSave.id;
    }

    await updateOne(collection, { _id: id } as any, dataToSave, true);
    revalidatePublicCache(collection, id);
    if (!isAdmin && collection === 'wishlists' && Array.isArray((dataToSave as any).productIds) && (dataToSave as any).productIds.length > 0) {
      enqueueAutomationForWishlist(user.uid, (dataToSave as any).productIds).catch(() => { });
    }
    if (SITEMAP_COLLECTIONS.has(collection)) {
      triggerSitemapRegeneration();
    }
    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error(`PUT /api/data/${collection}/${id} failed:`, err);
    return NextResponse.json(
      { error: err?.message || 'Failed to update record' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ collection: string; id: string }> }) {
  const { collection, id } = await params;
  if (!COLLECTION_NAME_RE.test(collection)) {
    return NextResponse.json({ error: 'Invalid collection' }, { status: 400 });
  }

  const adminUser = await requireAdmin(req);
  if (!adminUser) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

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
