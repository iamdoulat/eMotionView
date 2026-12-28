import { NextRequest, NextResponse } from 'next/server';
import { getR2Client, getR2Config } from '@/lib/r2-server';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { sanitizeR2Key } from '@/lib/security-server';

const ALLOWED_ORIGINS = new Set([
  'http://localhost:3000',
  'https://emotionview.vercel.app',
  'https://emotionview.com.bd',
  'https://motionview.com.bd',
]);

if (process.env.NEXT_PUBLIC_BASE_URL) {
  ALLOWED_ORIGINS.add(process.env.NEXT_PUBLIC_BASE_URL.replace(/\/+$/, ''));
}

const MAX_PNG_CONVERT_BYTES = 8 * 1024 * 1024; // 8 MB safety cap against CPU/memory DoS
const MAX_PNG_CACHE_ENTRIES = 80;
const pngCache = new Map<string, Buffer>();

function getCachedPng(key: string): Buffer | undefined {
  const hit = pngCache.get(key);
  if (!hit) return undefined;
  // Refresh LRU recency
  pngCache.delete(key);
  pngCache.set(key, hit);
  return hit;
}

function setCachedPng(key: string, buf: Buffer): void {
  if (buf.byteLength > 2 * 1024 * 1024) return;
  if (pngCache.size >= MAX_PNG_CACHE_ENTRIES) {
    const oldest = pngCache.keys().next().value;
    if (oldest !== undefined) pngCache.delete(oldest);
  }
  pngCache.set(key, buf);
}

const RESTRICTED_PREFIXES = ['private/', 'backups/', 'secrets/', 'invoices/'];

const ACTIVE_SCRIPT_TYPES = [
  'text/html',
  'application/xhtml+xml',
  'image/svg+xml',
  'text/javascript',
  'application/javascript',
  'application/xml',
  'text/xml',
];

function getCorsHeaders(req: NextRequest): Record<string, string> {
  const origin = req.headers.get('origin') || '';
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    return {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Expose-Headers': 'ETag',
      'Access-Control-Max-Age': '3600',
      Vary: 'Origin',
    };
  }
  return {
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    Vary: 'Origin',
  };
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(req),
  });
}

export async function GET(req: NextRequest) {
  try {
    const rawKey = req.nextUrl.searchParams.get('key');
    if (!rawKey) {
      return NextResponse.json({ success: false, error: 'key query parameter is required' }, { status: 400 });
    }

    const safeKey = sanitizeR2Key(rawKey);
    if (!safeKey) {
      return NextResponse.json({ success: false, error: 'Invalid object key' }, { status: 400 });
    }

    const lowerKey = safeKey.toLowerCase();
    if (RESTRICTED_PREFIXES.some((prefix) => lowerKey.startsWith(prefix))) {
      return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const client = await getR2Client();
    const config = await getR2Config();

    const command = new GetObjectCommand({
      Bucket: config.bucket,
      Key: safeKey,
    });

    const response = await client.send(command);

    if (!response.Body) {
      return NextResponse.json({ success: false, error: 'File not found' }, { status: 404 });
    }

    const contentType = (response.ContentType || 'application/octet-stream').toLowerCase();
    const isActiveContent =
      ACTIVE_SCRIPT_TYPES.some((t) => contentType.includes(t)) ||
      lowerKey.endsWith('.svg') ||
      lowerKey.endsWith('.html') ||
      lowerKey.endsWith('.htm');

    const headers: Record<string, string> = {
      ...getCorsHeaders(req),
      'Content-Type': isActiveContent ? 'application/octet-stream' : response.ContentType || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cache-Control': 'public, max-age=31536000, immutable',
      ...(response.ContentLength ? { 'Content-Length': String(response.ContentLength) } : {}),
    };

    if (isActiveContent) {
      headers['Content-Disposition'] = 'attachment';
    }

    const requestedFormat = (req.nextUrl.searchParams.get('format') || '').toLowerCase();
    const isConvertibleImage =
      !isActiveContent &&
      (contentType.startsWith('image/') || /\.(webp|avif|png|jpe?g)$/i.test(lowerKey));

    if (requestedFormat === 'png' && isConvertibleImage) {
      const cachedPng = getCachedPng(safeKey);
      if (cachedPng) {
        headers['Content-Type'] = 'image/png';
        headers['Content-Length'] = String(cachedPng.byteLength);
        return new NextResponse(new Uint8Array(cachedPng), { status: 200, headers });
      }
      try {
        const declaredLen = Number(response.ContentLength || 0);
        if (declaredLen <= MAX_PNG_CONVERT_BYTES) {
          const bytes = await response.Body.transformToByteArray();
          if (bytes.byteLength <= MAX_PNG_CONVERT_BYTES) {
            const sharpMod = await import('sharp');
            const sharp = sharpMod.default || sharpMod;
            const pngBuffer = await sharp(Buffer.from(bytes))
              .flatten({ background: '#ffffff' })
              .png({ compressionLevel: 8 })
              .toBuffer();

            setCachedPng(safeKey, pngBuffer);
            headers['Content-Type'] = 'image/png';
            headers['Content-Length'] = String(pngBuffer.byteLength);
            return new NextResponse(new Uint8Array(pngBuffer), { status: 200, headers });
          }
        }
      } catch (convErr) {
        console.warn('R2 proxy PNG conversion fallback:', convErr);
      }
    }

    const stream = response.Body.transformToWebStream();
    return new NextResponse(stream, { status: 200, headers });
  } catch (error) {
    console.error('R2 proxy error:', error);
    return NextResponse.json({ success: false, error: 'Unable to retrieve requested file' }, { status: 500 });
  }
}
