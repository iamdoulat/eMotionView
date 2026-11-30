import { type NextRequest, NextResponse } from 'next/server';
import { enforceRateLimit } from '@/lib/rate-limit';

const JWT_SHAPE_RE = /^[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}$/;

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Global Edge DDoS & flood protection on all API endpoints (180 requests/min/IP)
  if (pathname.startsWith('/api/')) {
    // Allow slightly higher read burst for public images/proxy while guarding abuse
    const maxPerMinute = pathname.startsWith('/api/r2/proxy') ? 300 : 180;
    const limited = enforceRateLimit(request, `api:${pathname.startsWith('/api/r2/proxy') ? 'media' : 'global'}`, maxPerMinute, 60_000);
    if (limited) return limited;
    return NextResponse.next();
  }

  // Protected App Routes (/admin, /account)
  if (pathname.startsWith('/admin') || pathname.startsWith('/account')) {
    const session = request.cookies.get('session')?.value;
    if (!session || !JWT_SHAPE_RE.test(session)) {
      const signInUrl = new URL('/sign-in', request.url);
      signInUrl.searchParams.set('redirect', pathname);
      const res = NextResponse.redirect(signInUrl);
      if (session) res.cookies.delete('session');
      return res;
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/admin/:path*',
    '/account/:path*',
    '/api/:path*',
  ],
};
