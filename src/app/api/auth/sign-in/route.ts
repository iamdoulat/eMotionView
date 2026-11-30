import { auth } from '@/lib/firebase-admin';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { enforceRateLimit } from '@/lib/rate-limit';

export async function POST(request: NextRequest) {
  const limited = enforceRateLimit(request, 'auth:sign-in', 15, 60_000);
  if (limited) return limited;

  try {
    const body = await request.json().catch(() => null);
    const idToken = body?.idToken;

    if (!idToken || typeof idToken !== 'string' || idToken.length < 20) {
      return NextResponse.json({ error: 'Valid ID token is required' }, { status: 400 });
    }

    if (!auth || typeof auth.verifyIdToken !== 'function' || typeof auth.createSessionCookie !== 'function') {
      return NextResponse.json({ error: 'Authentication service unavailable' }, { status: 503 });
    }

    // Verify ID token strictly (including revocation check) before minting session cookie
    await auth.verifyIdToken(idToken, true);

    const expiresIn = 60 * 60 * 24 * 5 * 1000; // 5 days
    const sessionCookie = await auth.createSessionCookie(idToken, { expiresIn });

    (await cookies()).set('session', sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: expiresIn / 1000,
      path: '/',
    });

    return NextResponse.json({ status: 'success' });
  } catch (error) {
    console.error('Error creating session cookie:', error);
    return NextResponse.json({ error: 'Failed to create session' }, { status: 401 });
  }
}
