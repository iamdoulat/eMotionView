import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { signHmacToken } from '@/lib/crypto';
import { enforceRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/contact/captcha
 * Generates a short-lived HMAC-signed math challenge verified server-side on POST /api/contact.
 */
export async function GET(req: NextRequest) {
  const limited = enforceRateLimit(req, 'contact-captcha', 30, 60_000);
  if (limited) return limited;

  const num1 = Math.floor(Math.random() * 8) + 2;
  const num2 = Math.floor(Math.random() * 8) + 1;
  const challengeToken = signHmacToken({
    answer: num1 + num2,
    nonce: crypto.randomUUID(),
    exp: Date.now() + 10 * 60 * 1000, // 10 minutes
  });

  return NextResponse.json({
    num1,
    num2,
    challengeToken,
  });
}
