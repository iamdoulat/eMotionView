import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server-auth';
import { fetchSwitchyWorkspaceMeta, getLinkShortenerConfig } from '@/lib/link-shortener';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const adminCheck = await requireAdmin(req);
  if (adminCheck instanceof NextResponse) return adminCheck;

  try {
    const body = await req.json().catch(() => ({}));
    const saved = await getLinkShortenerConfig();
    const apiKey =
      body.apiKey !== undefined ? String(body.apiKey).trim() : saved.switchyApiKey;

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
