import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  // RFC 9116 Section 4: If a request is made to /security.txt, the server SHOULD redirect to /.well-known/security.txt
  const url = new URL('/.well-known/security.txt', req.url);
  return NextResponse.redirect(url, 308);
}
