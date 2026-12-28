import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server-auth';
import { enforceRateLimit } from '@/lib/rate-limit';
import { isMaskedSecret } from '@/lib/crypto';
import { fetchSwitchyWorkspaceMeta, getLinkShortenerConfig } from '@/lib/link-shortener';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, 'admin:switchy-meta', 20, 60_000);
  if (limited) return limited;

  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const saved = await getLinkShortenerConfig();
    const incomingKey = body.apiKey !== undefined ? String(body.apiKey).trim() : '';
    const apiKey = !incomingKey || isMaskedSecret(incomingKey) ? saved.switchyApiKey : incomingKey;

    if (!apiKey) {
      return NextResponse.json(
        { success: false, error: 'Enter your Switchy.io API key first.' },
        { status: 400 }
      );
    }

    const meta = await fetchSwitchyWorkspaceMeta(apiKey);
    if (!meta.success) {
      return NextResponse.json(
        { success: false, error: meta.error || 'Could not load workspace data from Switchy.io.' },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      domains: meta.domains,
      folders: meta.folders,
      pixels: meta.pixels,
    });
  } catch (err: any) {
    console.error('Switchy workspace meta error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Unexpected error fetching Switchy workspace data.' },
      { status: 500 }
    );
  }
}
