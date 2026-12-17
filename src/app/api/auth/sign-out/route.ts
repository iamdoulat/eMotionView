import { auth } from '@/lib/firebase-admin';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_IMPERSONATION_COOKIE } from '@/lib/impersonation';

export async function POST() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get('session')?.value;
  cookieStore.delete('session');
  cookieStore.delete(ADMIN_IMPERSONATION_COOKIE);

  if (sessionCookie && auth && typeof auth.verifySessionCookie === 'function') {
    try {
      const decodedClaims = await auth.verifySessionCookie(sessionCookie);
      await auth.revokeRefreshTokens(decodedClaims.sub);
    } catch (error) {
      console.error('Error revoking session cookie:', error);
    }
  }

  return NextResponse.json({ status: 'signed_out' });
}

// Keep GET safe against Logout CSRF (<img>/prefetch): do NOT revoke tokens on GET
export async function GET(request: NextRequest) {
  return NextResponse.redirect(new URL('/', request.url));
}
