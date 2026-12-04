import { NextRequest, NextResponse } from 'next/server';
import { findOne } from '@/lib/mongodb';
import { decryptSecret } from '@/lib/crypto';
import { enforceRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, 'auth:verify-captcha', 30, 60_000);
  if (limited) return limited;

  try {
    const body = await req.json().catch(() => ({}));
    const token = typeof body?.token === 'string' ? body.token.trim() : '';
    const mode = body?.mode === 'register' ? 'register' : 'login';

    const general = await findOne('settings', { _id: 'general' } as any);
    const captchaEnabled = Boolean(general?.captchaEnabled);
    const modeEnabled =
      mode === 'register'
        ? general?.captchaOnRegister !== false
        : general?.captchaOnLogin !== false;
    const siteKey = typeof general?.captchaSiteKey === 'string' ? general.captchaSiteKey.trim() : '';
    const secretKey = decryptSecret(general?.captchaSecretKey).trim();
    const provider = String(general?.captchaProvider || 'turnstile');

    if (!captchaEnabled || !modeEnabled || !siteKey || !secretKey) {
      return NextResponse.json({ required: false, verified: true });
    }

    if (!token) {
      return NextResponse.json(
        { required: true, verified: false, error: 'Please complete the security captcha verification.' },
        { status: 400 }
      );
    }

    const verifyUrl =
      provider === 'turnstile'
        ? 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
        : 'https://www.google.com/recaptcha/api/siteverify';

    const form = new URLSearchParams();
    form.set('secret', secretKey);
    form.set('response', token);

    const remoteIp = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
    if (remoteIp) form.set('remoteip', remoteIp);

    const verifyRes = await fetch(verifyUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    const verifyData = await verifyRes.json().catch(() => ({ success: false }));

    if (!verifyRes.ok || !verifyData?.success) {
      return NextResponse.json(
        { required: true, verified: false, error: 'Captcha verification failed. Please try again.' },
        { status: 400 }
      );
    }

    if (provider === 'recaptcha-v3' && typeof verifyData.score === 'number' && verifyData.score < 0.3) {
      return NextResponse.json(
        { required: true, verified: false, error: 'Automated traffic detected. Please try again.' },
        { status: 400 }
      );
    }

    return NextResponse.json({ required: true, verified: true });
  } catch (error) {
    console.error('Captcha verification error:', error);
    return NextResponse.json(
      { required: true, verified: false, error: 'Unable to verify captcha right now.' },
      { status: 500 }
    );
  }
}
