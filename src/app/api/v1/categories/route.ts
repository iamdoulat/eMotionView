import crypto from 'crypto';
import { NextRequest } from 'next/server';
import { z } from 'zod';
import { apiJsonResponse, authenticateApiRequest, handleApiOptions } from '@/lib/api-gateway';
import { findMany, insertOne } from '@/lib/mongodb';

const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).optional().default(''),
  permalink: z.string().trim().max(150).optional(),
  parentId: z.string().trim().max(120).optional().default(''),
  image: z.string().trim().max(1000).optional().default(''),
});

export async function OPTIONS(req: NextRequest) {
  return handleApiOptions(req);
}

export async function GET(req: NextRequest) {
  const auth = await authenticateApiRequest(req, 'catalog:read');
  if (!auth.ok) return auth.response;

  const { ctx } = auth;
  const items = await findMany('categories', {}, { name: 1 }, 500);
  return apiJsonResponse(req, { data: items }, { headers: ctx.rateHeaders }, ctx.config);
}

export async function POST(req: NextRequest) {
  const auth = await authenticateApiRequest(req, 'catalog:write');
  if (!auth.ok) return auth.response;

  const { ctx } = auth;
  try {
    const body = await req.json();
    const parsed = createCategorySchema.safeParse(body);
    if (!parsed.success) {
      return apiJsonResponse(
        req,
        { error: parsed.error.issues[0]?.message || 'Invalid category payload.' },
        { status: 400, headers: ctx.rateHeaders },
        ctx.config
      );
    }

    const id = crypto.randomUUID();
    const slug = parsed.data.permalink?.trim() ||
      parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const now = new Date().toISOString();

    const record = {
      _id: id,
      ...parsed.data,
      permalink: slug || id,
      createdAt: now,
      updatedAt: now,
    };

    await insertOne('categories', record as any);
    return apiJsonResponse(req, { data: { ...record, id } }, { status: 201, headers: ctx.rateHeaders }, ctx.config);
  } catch (err: any) {
    return apiJsonResponse(
      req,
      { error: err?.message || 'Failed to create category.' },
      { status: 500, headers: ctx.rateHeaders },
      ctx.config
    );
  }
}
