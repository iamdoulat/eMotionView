import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server-auth';
import { getMongoDb } from '@/lib/mongodb';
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

      // Pull up to 2 real products (with images) for realistic test email previews
      let testItems: { name: string; quantity: number; price: number; image?: string }[] = [
        { name: 'Kospet Tank T2 Smartwatch', quantity: 1, price: 3450 },
        { name: 'Oraimo Halo Airy Type-C', quantity: 1, price: 1400 },
      ];
      try {
        const db = await getMongoDb();
        const sampleProducts = await db
          .collection('products')
          .find(
            { $or: [{ image: { $exists: true, $ne: '' } }, { 'images.0': { $exists: true } }] },
            { projection: { name: 1, price: 1, image: 1, images: 1 } }
          )
          .limit(2)
          .toArray();
        if (sampleProducts.length > 0) {
          testItems = sampleProducts.map((p: any) => ({
            name: String(p.name || 'Product'),
            quantity: 1,
            price: Math.max(0, Number(p.price || 0)),
            image: String(p.image || (Array.isArray(p.images) ? p.images[0] : '') || '') || undefined,
          }));
        }
      } catch (err) {
        console.error('Failed to load sample products for workflow test:', err);
      }
      const testSubtotal =
        Math.round(testItems.reduce((s, it) => s + it.price * it.quantity, 0) * 100) / 100;

      const res = await dispatchSingleWorkflowNode({
        trigger,
        workflowId: String(body.workflowId || 'test-workflow'),
        workflowName: String(body.workflowName || 'Workflow Test Dispatch'),
        node,
        userId: admin.uid,
        userName: String(body.testCustomerName || 'Test Customer'),
        userEmail: testEmail,
        userPhone: testPhone,
        itemsSummary: testItems,
        subtotal: testSubtotal,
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
