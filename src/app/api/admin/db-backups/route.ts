import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server-auth';
import {
  createDatabaseBackup,
  deleteDatabaseBackup,
  getDatabaseOverview,
  listDatabaseBackups,
} from '@/lib/db-backup';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin || admin.role !== 'Admin') {
    return NextResponse.json({ success: false, error: 'Forbidden: Super Admin access required' }, { status: admin ? 403 : 401 });
  }

  try {
    const [overview, backups] = await Promise.all([
      getDatabaseOverview().catch((err) => {
        console.error('Database overview error:', err);
        return null;
      }),
      listDatabaseBackups(),
    ]);
    return NextResponse.json({ success: true, overview, backups });
  } catch (err: any) {
    console.error('GET /api/admin/db-backups error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to load database backups' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin || admin.role !== 'Admin') {
    return NextResponse.json({ success: false, error: 'Forbidden: Super Admin access required' }, { status: admin ? 403 : 401 });
  }

  try {
    let label = '';
    try {
      const body = await req.json();
      if (typeof body?.label === 'string') label = body.label;
    } catch {}

    const backup = await createDatabaseBackup(admin.email || admin.uid || 'admin', label);
    const backups = await listDatabaseBackups();
    const overview = await getDatabaseOverview().catch(() => null);

    return NextResponse.json({ success: true, backup, backups, overview });
  } catch (err: any) {
    console.error('POST /api/admin/db-backups error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to create database backup' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin || admin.role !== 'Admin') {
    return NextResponse.json({ success: false, error: 'Forbidden: Super Admin access required' }, { status: admin ? 403 : 401 });
  }

  try {
    const id = req.nextUrl.searchParams.get('id')?.trim() || '';
    if (!id) {
      return NextResponse.json({ success: false, error: 'Missing backup id' }, { status: 400 });
    }
    await deleteDatabaseBackup(id);
    const backups = await listDatabaseBackups();
    return NextResponse.json({ success: true, backups });
  } catch (err: any) {
    console.error('DELETE /api/admin/db-backups error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Failed to delete database backup' },
      { status: 500 }
    );
  }
}
