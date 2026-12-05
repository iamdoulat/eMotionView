import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server-auth';
import { getMongoDb } from '@/lib/mongodb';
import {
  JOBS_COLLECTION,
  WORKFLOWS_COLLECTION,
  deleteAutomationWorkflow,
  listAutomationJobs,
  listAutomationWorkflows,
  saveAutomationWorkflow,
} from '@/lib/automation-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const [workflows, jobs] = await Promise.all([
      listAutomationWorkflows(),
      listAutomationJobs(200),
    ]);
    return NextResponse.json({ workflows, jobs });
  } catch (error: any) {
    console.error('Automation workflows GET error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to load automation workflows' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const saved = await saveAutomationWorkflow(body || {});
    const [workflows, jobs] = await Promise.all([
      listAutomationWorkflows(),
      listAutomationJobs(200),
    ]);
    return NextResponse.json({ success: true, saved, workflows, jobs });
  } catch (error: any) {
    console.error('Automation workflow save error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to save workflow' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const id = String(body?.id || '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Workflow id is required' }, { status: 400 });
    }

    const db = await getMongoDb();
    const updates: Record<string, any> = { updatedAt: new Date().toISOString() };
    if (typeof body.enabled === 'boolean') updates.enabled = body.enabled;
    if (typeof body.name === 'string' && body.name.trim()) updates.name = body.name.trim();

    await db.collection(WORKFLOWS_COLLECTION).updateOne({ _id: id as any }, { $set: updates });
    const [workflows, jobs] = await Promise.all([
      listAutomationWorkflows(),
      listAutomationJobs(200),
    ]);
    return NextResponse.json({ success: true, workflows, jobs });
  } catch (error: any) {
    console.error('Automation workflow PATCH error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to update workflow' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const target = req.nextUrl.searchParams.get('target')?.trim() || '';
    if (target === 'jobs') {
      const db = await getMongoDb();
      const res = await db.collection(JOBS_COLLECTION).deleteMany({});
      const workflows = await listAutomationWorkflows();
      return NextResponse.json({
        success: true,
        deletedCount: res.deletedCount || 0,
        workflows,
        jobs: [],
      });
    }

    const id = req.nextUrl.searchParams.get('id')?.trim() || '';
    if (!id) {
      return NextResponse.json({ error: 'Workflow id is required' }, { status: 400 });
    }
    await deleteAutomationWorkflow(id);
    const [workflows, jobs] = await Promise.all([
      listAutomationWorkflows(),
      listAutomationJobs(200),
    ]);
    return NextResponse.json({ success: true, workflows, jobs });
  } catch (error: any) {
    console.error('Automation workflow DELETE error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to delete workflow' },
      { status: 500 }
    );
  }
}
