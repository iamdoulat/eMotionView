import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server-auth';
import { readBackupArchive } from '@/lib/db-backup';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const { filename, buffer } = await readBackupArchive(decodeURIComponent(id));
    const isGzip = filename.toLowerCase().endsWith('.gz');

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': isGzip ? 'application/gzip' : 'application/json',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': String(buffer.byteLength),
        'Cache-Control': 'no-store',
      },
    });
  } catch (err: any) {
    console.error('Backup download error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Backup file not found' },
      { status: 404 }
    );
  }
}
