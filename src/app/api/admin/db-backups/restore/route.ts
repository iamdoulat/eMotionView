import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server-auth';
import {
  getDatabaseOverview,
  listDatabaseBackups,
  restoreDatabaseFromBackupId,
  restoreDatabaseFromBuffer,
} from '@/lib/db-backup';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin || admin.role !== 'Admin') {
    return NextResponse.json({ success: false, error: 'Forbidden: Super Admin access required' }, { status: admin ? 403 : 401 });
  }

  try {
    const contentType = (req.headers.get('content-type') || '').toLowerCase();
    let result;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file');
      const modeRaw = String(formData.get('mode') || 'replace');
      const mode = modeRaw === 'merge' ? 'merge' : 'replace';

      if (!(file instanceof File)) {
        return NextResponse.json({ success: false, error: 'No backup file uploaded.' }, { status: 400 });
      }
      if (file.size > 100 * 1024 * 1024) {
        return NextResponse.json({ success: false, error: 'Backup file exceeds 100 MB limit.' }, { status: 400 });
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      result = await restoreDatabaseFromBuffer(buffer, {
        filenameHint: file.name,
        mode,
      });
    } else {
      const body = await req.json();
      const id = String(body?.id || '').trim();
      const mode = body?.mode === 'merge' ? 'merge' : 'replace';
      if (!id) {
        return NextResponse.json({ success: false, error: 'Missing backup id.' }, { status: 400 });
      }
      result = await restoreDatabaseFromBackupId(id, mode);
    }

    const [overview, backups] = await Promise.all([
      getDatabaseOverview().catch(() => null),
      listDatabaseBackups().catch(() => []),
    ]);

    return NextResponse.json({ success: true, result, overview, backups });
  } catch (err: any) {
    console.error('POST /api/admin/db-backups/restore error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Database restore failed.' },
      { status: 500 }
    );
  }
}
