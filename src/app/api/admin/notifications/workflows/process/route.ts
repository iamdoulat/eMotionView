import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server-auth';
import {
  dispatchSingleWorkflowNode,
  listAutomationJobs,
  processDueAutomationJobs,
} from '@/lib/automation-server';
import type { AutomationFlowNode, AutomationTriggerType } from '@/lib/automation-workflows';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => ({}));

    // Optional single-step test run from the Flow Builder UI
    if (body?.mode === 'test_node' && body?.node) {
      const trigger: AutomationTriggerType =
        body.trigger === 'wishlist_added' ? 'wishlist_added' : 'abandoned_cart';
      const node = body.node as AutomationFlowNode;
      const testEmail = String(body.testEmail || admin.email || '').trim();
      const testPhone = String(body.testPhone || '').trim();

      const res = await dispatchSingleWorkflowNode({
        trigger,
        workflowId: String(body.workflowId || 'test-workflow'),
        workflowName: String(body.workflowName || 'Workflow Test Dispatch'),
        node,
        userId: admin.uid,
        userName: String(body.testCustomerName || 'Test Customer'),
        userEmail: testEmail,
        userPhone: testPhone,
        itemsSummary: [
          { name: 'Anker Soundcore R50i Wireless Earbuds', quantity: 1, price: 2250 },
        ],
        subtotal: 2250,
      });

      const jobs = await listAutomationJobs(200);
      return NextResponse.json({ ...res, jobs });
    }

    const summary = await processDueAutomationJobs(50);
    const jobs = await listAutomationJobs(200);
    return NextResponse.json({ success: true, summary, jobs });
  } catch (error: any) {
    console.error('Process automation workflows error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to process automation jobs' },
      { status: 500 }
    );
  }
}
