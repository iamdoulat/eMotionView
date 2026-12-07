import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/server-auth';
import { hasUserPurchasedProduct } from '@/lib/purchase-verification';

export async function GET(req: NextRequest) {
  const productId = new URL(req.url).searchParams.get('productId')?.trim() || '';
  if (!productId) {
    return NextResponse.json({ error: 'productId is required' }, { status: 400 });
  }

  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ authenticated: false, hasPurchased: false });
  }

  try {
    const hasPurchased = await hasUserPurchasedProduct(user.uid, productId);
    return NextResponse.json({ authenticated: true, hasPurchased });
  } catch {
    return NextResponse.json({ error: 'Failed to verify purchase status' }, { status: 500 });
  }
}
