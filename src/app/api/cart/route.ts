import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, isAdminRole } from '@/lib/server-auth';
import { getMongoDb } from '@/lib/mongodb';
import { syncAuthenticatedUserCart, USER_CARTS_COLLECTION } from '@/lib/cart-sync-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ synced: false, error: 'Unauthorized' }, { status: 401 });
    }

    // Keep Staff / Admin accounts out of customer shopping cart tracking & automations
    if (isAdminRole(user.role)) {
      const db = await getMongoDb();
      await db.collection(USER_CARTS_COLLECTION).deleteOne({ _id: user.uid as any });
      return NextResponse.json({ synced: false, skippedAdmin: true, count: 0 });
    }

    const body = await req.json().catch(() => ({}));
    const items = Array.isArray(body?.items) ? body.items : [];
    const result = await syncAuthenticatedUserCart(user, items);
    return NextResponse.json(result);
  } catch (error: any) {
    console.error('Cart sync error:', error);
    return NextResponse.json(
      { synced: false, error: error?.message || 'Failed to sync cart' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json({ synced: false, error: 'Unauthorized' }, { status: 401 });
    }

    // Keep Staff / Admin accounts out of customer shopping cart tracking & automations
    if (isAdminRole(user.role)) {
      const db = await getMongoDb();
      await db.collection(USER_CARTS_COLLECTION).deleteOne({ _id: user.uid as any });
      return NextResponse.json({ synced: false, skippedAdmin: true, count: 0 });
    }

    const db = await getMongoDb();
    await db.collection(USER_CARTS_COLLECTION).deleteOne({ _id: user.uid as any });
    return NextResponse.json({ synced: true, count: 0 });
  } catch (error: any) {
    console.error('Cart clear sync error:', error);
    return NextResponse.json(
      { synced: false, error: error?.message || 'Failed to clear synced cart' },
      { status: 500 }
    );
  }
}
