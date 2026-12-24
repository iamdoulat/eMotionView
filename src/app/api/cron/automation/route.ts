import { NextRequest, NextResponse } from 'next/server';
import { runDailyAutomationSweep } from '@/lib/automation-server';
import { runDailyExternalProductSyncSweep } from '@/lib/external-product-sync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isAuthorizedCron(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return true;
  const authHeader = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
  const querySecret = req.nextUrl.searchParams.get('secret')?.trim();
  return authHeader === secret || querySecret === secret;
}

export async function GET(req: NextRequest) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const result = await runDailyAutomationSweep();
    const externalProductSync = await runDailyExternalProductSyncSweep();
    return NextResponse.json({ success: true, ...result, externalProductSync });
  } catch (error: any) {
    console.error('Daily automation cron GET error:', error);
    return NextResponse.json(
      { error: error?.message || 'Daily automation sweep failed' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  return GET(req);
}
