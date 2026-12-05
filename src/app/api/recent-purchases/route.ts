import { NextResponse } from 'next/server';
import { getPublicRecentPurchases } from '@/lib/recent-purchase-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const notifications = await getPublicRecentPurchases(10);
    return NextResponse.json(
      { notifications },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (error: any) {
    console.error('Public recent purchases fetch error:', error);
    return NextResponse.json({ notifications: [] }, { status: 200 });
  }
}
