import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server-auth';
import {
  getLinkShortenerConfig,
  shortenUrlWithConfig,
  type LinkShortenerConfig,
} from '@/lib/link-shortener';
import type { LinkShortenerProvider } from '@/lib/invoice-settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const adminCheck = await requireAdmin(req);
  if (adminCheck instanceof NextResponse) return adminCheck;

  try {
    const body = await req.json().catch(() => ({}));
    const saved = await getLinkShortenerConfig();

    const providerRaw = String(body.provider || saved.provider || 'switchy').toLowerCase();
    const provider: LinkShortenerProvider =
      providerRaw === 'tinyurl' || providerRaw === 'bitly' || providerRaw === 'none'
        ? providerRaw
        : 'switchy';

    const testUrl = String(body.url || 'https://example.com/invoice/sample-test').trim();
    if (!/^https?:\/\//i.test(testUrl)) {
      return NextResponse.json(
        { success: false, error: 'Please provide a valid http/https URL to test.' },
        { status: 400 }
      );
    }

    const config: LinkShortenerConfig = {
      enabled: true,
      provider,
      switchyApiKey:
        body.switchyApiKey !== undefined ? String(body.switchyApiKey).trim() : saved.switchyApiKey,
      switchyDomain:
        body.switchyDomain !== undefined ? String(body.switchyDomain).trim() : saved.switchyDomain,
      switchyTags:
        body.switchyTags !== undefined ? String(body.switchyTags).trim() : saved.switchyTags,
      switchyFolderId:
        body.switchyFolderId !== undefined ? String(body.switchyFolderId).trim() : saved.switchyFolderId,
      switchyPixels: Array.isArray(body.switchyPixels)
        ? body.switchyPixels
            .filter((p: any) => p && String(p.value || p.id || '').trim())
            .map((p: any) => ({
              id: String(p.id || p.value || '').trim(),
              platform: String(p.platform || 'facebook').trim().toLowerCase(),
              title: String(p.title || '').trim() || undefined,
              value: String(p.value || p.id || '').trim(),
              ...(p.workspaceId ? { workspaceId: Number(p.workspaceId) } : {}),
            }))
        : saved.switchyPixels,
      tinyurlApiKey:
        body.tinyurlApiKey !== undefined ? String(body.tinyurlApiKey).trim() : saved.tinyurlApiKey,
      tinyurlDomain:
        body.tinyurlDomain !== undefined ? String(body.tinyurlDomain).trim() : saved.tinyurlDomain,
      bitlyApiKey:
        body.bitlyApiKey !== undefined ? String(body.bitlyApiKey).trim() : saved.bitlyApiKey,
      bitlyDomain:
        body.bitlyDomain !== undefined ? String(body.bitlyDomain).trim() : saved.bitlyDomain,
      bitlyGroupGuid:
        body.bitlyGroupGuid !== undefined ? String(body.bitlyGroupGuid).trim() : saved.bitlyGroupGuid,
    };

    const result = await shortenUrlWithConfig(testUrl, config, {
      title: 'eMotionView Invoice Link Test',
      description: 'Connection test from Admin Invoice Templates settings',
      tags: ['test', 'invoice'],
      skipCache: true,
    });

    if (!result.shortened) {
      return NextResponse.json(
        {
          success: false,
          provider: result.provider,
          error: result.error || 'Could not shorten link with the selected provider.',
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      provider: result.provider,
      longUrl: result.longUrl,
      shortUrl: result.shortUrl,
    });
  } catch (err: any) {
    console.error('Link shortener test error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Unexpected error testing link shortener.' },
      { status: 500 }
    );
  }
}
