import { NextRequest, NextResponse } from 'next/server';
import { getFileUrl } from '@/lib/r2-server';
import { requireAdmin } from '@/lib/server-auth';
import { sanitizeR2Key } from '@/lib/security-server';

export async function GET(req: NextRequest) {
  const adminUser = await requireAdmin(req);
  if (!adminUser) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const rawKey = req.nextUrl.searchParams.get('key');
    const safeKey = rawKey ? sanitizeR2Key(rawKey) : null;
    if (!safeKey) {
      return NextResponse.json({ success: false, error: 'Valid key query parameter is required' }, { status: 400 });
    }
    const url = await getFileUrl(safeKey);
    return NextResponse.json({ success: true, url });
  } catch {
    return NextResponse.json({ success: false, error: 'Could not resolve URL' }, { status: 500 });
  }
}
