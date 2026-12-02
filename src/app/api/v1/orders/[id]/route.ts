import { NextRequest } from 'next/server';
import { z } from 'zod';
import { apiJsonResponse, authenticateApiRequest, handleApiOptions } from '@/lib/api-gateway';
import { findOne, updateOne } from '@/lib/mongodb';

const patchOrderSchema = z.object({
  status: z.enum(['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled', 'Returned']).optional(),
  paymentStatus: z.enum(['Pending', 'Paid', 'Failed', 'Refunded']).optional(),
  trackingCode: z.string().trim().max(120).optional(),
  note: z.string().trim().max(500).optional(),
});

async function findOrder(idOrNumber: string) {
  return (
    (await findOne('orders', { _id: idOrNumber } as any)) ||
    (await findOne('orders', { orderNumber: idOrNumber } as any))
  );
}

export async function OPTIONS(req: NextRequest) {
  return handleApiOptions(req);
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateApiRequest(req, 'orders:read');
  if (!auth.ok) return auth.response;

  const { ctx } = auth;
  const { id } = await context.params;
  const order = await findOrder(id);
  if (!order) {
    return apiJsonResponse(req, { error: 'Order not found.' }, { status: 404, headers: ctx.rateHeaders }, ctx.config);
  }

  return apiJsonResponse(req, { data: order }, { headers: ctx.rateHeaders }, ctx.config);
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateApiRequest(req, 'orders:write');
  if (!auth.ok) return auth.response;

  const { ctx } = auth;
  const { id } = await context.params;
  const existing = await findOrder(id);
  if (!existing) {
    return apiJsonResponse(req, { error: 'Order not found.' }, { status: 404, headers: ctx.rateHeaders }, ctx.config);
  }

  try {
    const body = await req.json();
    const parsed = patchOrderSchema.safeParse(body);
    if (!parsed.success) {
      return apiJsonResponse(
        req,
        { error: parsed.error.issues[0]?.message || 'Invalid order update payload.' },
        { status: 400, headers: ctx.rateHeaders },
        ctx.config
      );
    }

    const updates = {
      ...parsed.data,
      updatedAt: new Date().toISOString(),
    };
    await updateOne('orders', { _id: existing._id } as any, updates);
    const updated = await findOne('orders', { _id: existing._id } as any);

    return apiJsonResponse(req, { data: updated || { ...existing, ...updates } }, { headers: ctx.rateHeaders }, ctx.config);
  } catch (err: any) {
    return apiJsonResponse(
      req,
      { error: err?.message || 'Failed to update order.' },
      { status: 500, headers: ctx.rateHeaders },
      ctx.config
    );
  }
}
