import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server-auth';
import { enforceRateLimit } from '@/lib/rate-limit';
import { isMaskedSecret } from '@/lib/crypto';
import {
  getLinkShortenerConfig,
  shortenUrlWithConfig,
  type LinkShortenerConfig,
} from '@/lib/link-shortener';
import type { LinkShortenerProvider } from '@/lib/invoice-settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function resolveKey(incoming: unknown, savedValue: string): string {
  if (incoming === undefined) return savedValue;
  const trimmed = String(incoming).trim();
  if (!trimmed || isMaskedSecret(trimmed)) return savedValue;
  return trimmed;
}

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, 'admin:test-shortener', 15, 60_000);
  if (limited) return limited;

  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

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
      switchyApiKey: resolveKey(body.switchyApiKey, saved.switchyApiKey),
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
      tinyurlApiKey: resolveKey(body.tinyurlApiKey, saved.tinyurlApiKey),
      tinyurlDomain:
        body.tinyurlDomain !== undefined ? String(body.tinyurlDomain).trim() : saved.tinyurlDomain,
      bitlyApiKey: resolveKey(body.bitlyApiKey, saved.bitlyApiKey),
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
