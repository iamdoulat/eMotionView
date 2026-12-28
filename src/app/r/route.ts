import { NextRequest, NextResponse } from 'next/server';
import { getMongoDb } from '@/lib/mongodb';
import { enforceRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Tiny permanent redirect link (`/r`) for Google Reviews used in SMS, WhatsApp, and Emails.
 */
export async function GET(req: NextRequest) {
  const limited = enforceRateLimit(req, 'redirect:google-review', 60, 60_000);
  if (limited) return limited;

  const fallback = NextResponse.redirect(new URL('/', req.url), 302);
  fallback.headers.set('X-Robots-Tag', 'noindex, nofollow');
  fallback.headers.set('Cache-Control', 'no-store');

  try {
    const db = await getMongoDb();
    const doc = await db.collection('admin_settings').findOne({ _id: 'invoice' as any });
    const rawUrl = typeof doc?.googleReviewUrl === 'string' ? doc.googleReviewUrl.trim() : '';

    if (rawUrl) {
      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          const res = NextResponse.redirect(parsed.toString(), 302);
          res.headers.set('X-Robots-Tag', 'noindex, nofollow');
          res.headers.set('Cache-Control', 'no-store');
          return res;
        }
      } catch {}
    }

    return fallback;
  } catch (err) {
    console.error('Google Review tiny link redirect error:', err);
    return fallback;
  }
}
