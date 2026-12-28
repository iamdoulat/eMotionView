import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { runDailyAutomationSweep } from '@/lib/automation-server';
import { runDailyExternalProductSyncSweep } from '@/lib/external-product-sync';
import { requireAdmin } from '@/lib/server-auth';
import { enforceRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function isAuthorizedCron(req: NextRequest): Promise<boolean> {
  const secret = process.env.CRON_SECRET?.trim();
  if (secret) {
    const authHeader = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() || '';
    const querySecret = req.nextUrl.searchParams.get('secret')?.trim() || '';
    if (authHeader && timingSafeMatch(authHeader, secret)) return true;
    if (querySecret && timingSafeMatch(querySecret, secret)) return true;
  }

  // Allow authenticated Admin users to trigger manually; fail closed otherwise
  const admin = await requireAdmin(req);
  return Boolean(admin && admin.role === 'Admin');
}

export async function GET(req: NextRequest) {
  const limited = enforceRateLimit(req, 'cron:automation', 10, 60_000);
  if (limited) return limited;

  if (!(await isAuthorizedCron(req))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const result = await runDailyAutomationSweep();
    const externalProductSync = await runDailyExternalProductSyncSweep();
    return NextResponse.json({ success: true, ...result, externalProductSync });
  } catch (error: any) {
    console.error('Daily automation cron GET error:', error);
    return NextResponse.json(
      { error: 'Daily automation sweep failed' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  return GET(req);
}
