import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server-auth';
import { getMongoDb } from '@/lib/mongodb';
import {
  RECENT_PURCHASES_COLLECTION,
  listAdminRecentPurchases,
  syncRecentPurchaseNotifications,
} from '@/lib/recent-purchase-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const data = await listAdminRecentPurchases();
    return NextResponse.json(data);
  } catch (error: any) {
    console.error('Admin recent purchases GET error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to load recent purchase notifications' },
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
    const insertedCount = await syncRecentPurchaseNotifications();
    const data = await listAdminRecentPurchases();
    return NextResponse.json({ ...data, insertedCount });
  } catch (error: any) {
    console.error('Admin recent purchases sync error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to sync recent purchase notifications' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const db = await getMongoDb();
    const coll = db.collection(RECENT_PURCHASES_COLLECTION);
    const nowIso = new Date().toISOString();

    if (body?.bulkAction === 'enable_all' || body?.bulkAction === 'disable_all') {
      const enabled = body.bulkAction === 'enable_all';
      await coll.updateMany(
        { deleted: { $ne: true } },
        { $set: { enabled, updatedAt: nowIso } }
      );
      const data = await listAdminRecentPurchases();
      return NextResponse.json({ success: true, ...data });
    }

    const id = String(body?.id || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Notification id is required' }, { status: 400 });
    }

    const updates: Record<string, any> = { updatedAt: nowIso };
    if (typeof body.headline === 'string') {
      updates.headline = body.headline.trim() || 'Someone recently bought';
    }
    if (typeof body.customerName === 'string') {
      updates.customerName = body.customerName.trim() || 'Someone';
    }
    if (typeof body.productName === 'string') {
      updates.productName = body.productName.trim() || 'Featured Product';
    }
    if (typeof body.productImage === 'string' && body.productImage.trim()) {
      updates.productImage = body.productImage.trim();
    }
    if (typeof body.productPermalink === 'string') {
      updates.productPermalink = body.productPermalink.trim() || undefined;
    }
    if (typeof body.location === 'string') {
      updates.location = body.location.trim() || 'Bangladesh';
    }
    if (typeof body.footerText === 'string') {
      updates.footerText = body.footerText.trim() || 'Popular item right now';
    }
    if (typeof body.timeTextOverride === 'string') {
      updates.timeTextOverride = body.timeTextOverride.trim();
    }
    if (typeof body.purchasedAt === 'string' && !Number.isNaN(new Date(body.purchasedAt).getTime())) {
      updates.purchasedAt = new Date(body.purchasedAt).toISOString();
    }
    if (typeof body.enabled === 'boolean') {
      updates.enabled = body.enabled;
    }

    await coll.updateOne({ _id: id as any }, { $set: updates });
    const data = await listAdminRecentPurchases();
    return NextResponse.json({ success: true, ...data });
  } catch (error: any) {
    console.error('Admin recent purchases PATCH error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to update recent purchase notification' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const id = req.nextUrl.searchParams.get('id')?.trim() || '';
    if (!id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 });
    }

    const db = await getMongoDb();
    await db.collection(RECENT_PURCHASES_COLLECTION).updateOne(
      { _id: id as any },
      { $set: { deleted: true, enabled: false, updatedAt: new Date().toISOString() } }
    );

    const data = await listAdminRecentPurchases();
    return NextResponse.json({ success: true, ...data });
  } catch (error: any) {
    console.error('Admin recent purchases DELETE error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to delete recent purchase notification' },
      { status: 500 }
    );
  }
}
