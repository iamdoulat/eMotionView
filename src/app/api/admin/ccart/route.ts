import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server-auth';
import { getMongoDb } from '@/lib/mongodb';
import {
  ABANDONED_CART_THRESHOLD_MS,
  USER_CARTS_COLLECTION,
  VERIFY_INTERVAL_MS,
  getVerifiedUserWishlists,
  removePurchasedItemsFromUserCart,
  removeUserWishlistItem,
  verifyAndCleanUserCarts,
} from '@/lib/cart-sync-server';
import {
  getUserAutomationSummaryMap,
  runAutomationForSingleUser,
  runDailyAutomationSweep,
} from '@/lib/automation-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function loadCcartAndWishlistPayload() {
  const [cartData, wishlistData] = await Promise.all([
    verifyAndCleanUserCarts(),
    getVerifiedUserWishlists(),
  ]);

  const cartUserIds = cartData.carts.map((c) => c.userId);
  const wishlistUserIds = wishlistData.wishlists.map((w) => w.userId);

  const [cartAutoMap, wishlistAutoMap] = await Promise.all([
    getUserAutomationSummaryMap(cartUserIds, 'abandoned_cart'),
    getUserAutomationSummaryMap(wishlistUserIds, 'wishlist_added'),
  ]);

  const enrichedCarts = cartData.carts.map((c) => ({
    ...c,
    automation: cartAutoMap.get(c.userId) || {
      status: 'idle' as const,
      pendingCount: 0,
      sentCount: 0,
      failedCount: 0,
      cancelledCount: 0,
    },
  }));

  const enrichedWishlists = wishlistData.wishlists.map((w) => ({
    ...w,
    automation: wishlistAutoMap.get(w.userId) || {
      status: 'idle' as const,
      pendingCount: 0,
      sentCount: 0,
      failedCount: 0,
      cancelledCount: 0,
    },
  }));

  return {
    carts: enrichedCarts,
    stats: cartData.stats,
    wishlists: enrichedWishlists,
    wishlistStats: wishlistData.stats,
    abandonedThresholdMs: ABANDONED_CART_THRESHOLD_MS,
    verifyIntervalMs: VERIFY_INTERVAL_MS,
  };
}

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const payload = await loadCcartAndWishlistPayload();
    return NextResponse.json(payload);
  } catch (error: any) {
    console.error('Admin ccart verify error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to load abandoned carts' },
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
    const body = await req.json().catch(() => ({}));

    if (body?.action === 'run_user_automation') {
      const userId = String(body?.userId || '').trim();
      const trigger =
        body?.trigger === 'wishlist_added' ? 'wishlist_added' : 'abandoned_cart';
      if (!userId) {
        return NextResponse.json({ error: 'userId is required' }, { status: 400 });
      }
      const runResult = await runAutomationForSingleUser({ trigger, userId });
      const payload = await loadCcartAndWishlistPayload();
      return NextResponse.json({ success: true, runResult, ...payload });
    }

    await runDailyAutomationSweep().catch(() => {});
    const payload = await loadCcartAndWishlistPayload();
    return NextResponse.json(payload);
  } catch (error: any) {
    console.error('Admin ccart manual verify/run error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to verify or run abandoned cart automation' },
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
    const userId = req.nextUrl.searchParams.get('userId')?.trim() || '';
    const productId = req.nextUrl.searchParams.get('productId')?.trim() || '';
    const target = req.nextUrl.searchParams.get('target')?.trim() || 'cart';

    if (!userId) {
      return NextResponse.json({ error: 'userId is required' }, { status: 400 });
    }

    if (target === 'wishlist') {
      await removeUserWishlistItem(userId, productId || undefined);
    } else if (productId) {
      await removePurchasedItemsFromUserCart(userId, [{ productId }]);
    } else {
      const db = await getMongoDb();
      await db.collection(USER_CARTS_COLLECTION).deleteOne({ _id: userId as any });
    }

    const updated = await loadCcartAndWishlistPayload();
    return NextResponse.json({
      success: true,
      ...updated,
    });
  } catch (error: any) {
    console.error('Admin ccart delete error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to remove record' },
      { status: 500 }
    );
  }
}
