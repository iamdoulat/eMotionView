import { NextRequest } from 'next/server';
import { z } from 'zod';
import { apiJsonResponse, authenticateApiRequest, handleApiOptions } from '@/lib/api-gateway';
import { deleteOne, findOne, updateOne } from '@/lib/mongodb';
import { stripPublicProductSecrets } from '@/lib/security';

const updateProductSchema = z.object({
  name: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(20000).optional(),
  price: z.number().min(0).optional(),
  originalPrice: z.number().min(0).optional(),
  stock: z.number().int().min(0).optional(),
  sku: z.string().trim().max(80).optional(),
  brand: z.string().trim().max(100).optional(),
  categories: z.array(z.string().trim().max(100)).max(20).optional(),
  images: z.array(z.string().trim().max(1000)).max(20).optional(),
  featured: z.boolean().optional(),
  status: z.enum(['active', 'draft', 'archived']).optional(),
});

async function findProductByIdOrSlug(idOrSlug: string) {
  return (
    (await findOne('products', { _id: idOrSlug } as any)) ||
    (await findOne('products', { permalink: idOrSlug } as any))
  );
}

export async function OPTIONS(req: NextRequest) {
  return handleApiOptions(req);
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateApiRequest(req, 'catalog:read');
  if (!auth.ok) return auth.response;

  const { ctx } = auth;
  const { id } = await context.params;

  const product = await findProductByIdOrSlug(id);
  if (!product) {
    return apiJsonResponse(req, { error: 'Product not found.' }, { status: 404, headers: ctx.rateHeaders }, ctx.config);
  }

  return apiJsonResponse(
    req,
    { data: stripPublicProductSecrets(product) },
    { headers: ctx.rateHeaders },
    ctx.config
  );
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateApiRequest(req, 'catalog:write');
  if (!auth.ok) return auth.response;

  const { ctx } = auth;
  const { id } = await context.params;

  const existing = await findProductByIdOrSlug(id);
  if (!existing) {
    return apiJsonResponse(req, { error: 'Product not found.' }, { status: 404, headers: ctx.rateHeaders }, ctx.config);
  }

  try {
    const body = await req.json();
    const parsed = updateProductSchema.safeParse(body);
    if (!parsed.success) {
      return apiJsonResponse(
        req,
        { error: parsed.error.issues[0]?.message || 'Invalid product update payload.' },
        { status: 400, headers: ctx.rateHeaders },
        ctx.config
      );
    }

    const updates = {
      ...parsed.data,
      updatedAt: new Date().toISOString(),
    };
    await updateOne('products', { _id: existing._id } as any, updates);
    const updated = await findOne('products', { _id: existing._id } as any);

    return apiJsonResponse(
      req,
      { data: stripPublicProductSecrets(updated || { ...existing, ...updates }) },
      { headers: ctx.rateHeaders },
      ctx.config
    );
  } catch (err: any) {
    return apiJsonResponse(
      req,
      { error: err?.message || 'Failed to update product.' },
      { status: 500, headers: ctx.rateHeaders },
      ctx.config
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateApiRequest(req, 'catalog:write');
  if (!auth.ok) return auth.response;

  const { ctx } = auth;
  const { id } = await context.params;
  const existing = await findProductByIdOrSlug(id);
  if (!existing) {
    return apiJsonResponse(req, { error: 'Product not found.' }, { status: 404, headers: ctx.rateHeaders }, ctx.config);
  }

  await deleteOne('products', { _id: existing._id } as any);
  return apiJsonResponse(req, { deleted: true, id: existing._id }, { headers: ctx.rateHeaders }, ctx.config);
}
