import { NextRequest, NextResponse } from 'next/server';
import { getMongoDb } from '@/lib/mongodb';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Tiny permanent redirect link (`/r`) for Google Reviews used in SMS, WhatsApp, and Emails.
 */
export async function GET(req: NextRequest) {
  try {
    const db = await getMongoDb();
    const doc = await db.collection('admin_settings').findOne({ _id: 'invoice' as any });
    const rawUrl = typeof doc?.googleReviewUrl === 'string' ? doc.googleReviewUrl.trim() : '';

    if (rawUrl && /^https?:\/\//i.test(rawUrl)) {
      return NextResponse.redirect(rawUrl, 302);
    }

    return NextResponse.redirect(new URL('/', req.url), 302);
  } catch (err) {
    console.error('Google Review tiny link redirect error:', err);
    return NextResponse.redirect(new URL('/', req.url), 302);
  }
}
