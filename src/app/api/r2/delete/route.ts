import { NextRequest, NextResponse } from 'next/server';
import { deleteFile } from '@/lib/r2-server';
import { requireAdmin } from '@/lib/server-auth';
import { sanitizeR2Key } from '@/lib/security-server';

export async function POST(req: NextRequest) {
  const adminUser = await requireAdmin(req);
  if (!adminUser) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    const { key } = await req.json();
    const safeKey = typeof key === 'string' ? sanitizeR2Key(key) : null;
    if (!safeKey) {
      return NextResponse.json({ success: false, error: 'Valid key is required' }, { status: 400 });
    }
    await deleteFile(safeKey);
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: false, error: 'Failed to delete storage object' }, { status: 500 });
  }
}
