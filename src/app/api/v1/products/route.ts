import crypto from 'crypto';
import { NextRequest } from 'next/server';
import { z } from 'zod';
import { apiJsonResponse, authenticateApiRequest, findPaginatedCollection, handleApiOptions } from '@/lib/api-gateway';
import { insertOne } from '@/lib/mongodb';
import { escapeRegex, stripPublicProductSecrets } from '@/lib/security';

const createProductSchema = z.object({
  name: z.string().trim().min(2).max(200),
  description: z.string().trim().max(20000).optional().default(''),
  price: z.number().min(0),
  originalPrice: z.number().min(0).optional(),
  stock: z.number().int().min(0).default(0),
  sku: z.string().trim().max(80).optional().default(''),
  brand: z.string().trim().max(100).optional().default(''),
  categories: z.array(z.string().trim().max(100)).max(20).optional().default([]),
  permalink: z.string().trim().max(200).optional(),
  images: z.array(z.string().trim().max(1000)).max(20).optional().default([]),
  featured: z.boolean().optional().default(false),
  status: z.enum(['active', 'draft', 'archived']).optional().default('active'),
});

function toSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '') || `product-${Date.now()}`;
}

export async function OPTIONS(req: NextRequest) {
  return handleApiOptions(req);
}

export async function GET(req: NextRequest) {
  const auth = await authenticateApiRequest(req, 'catalog:read');
  if (!auth.ok) return auth.response;

  const { ctx } = auth;
  try {
    const sp = req.nextUrl.searchParams;
    const q = sp.get('q')?.trim();
    const category = sp.get('category')?.trim();
    const brand = sp.get('brand')?.trim();
    const page = Math.max(1, Number(sp.get('page') || 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(sp.get('limit') || 25) || 25));

    const filter: Record<string, any> = {};
    if (q) {
      const rx = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ name: rx }, { sku: rx }, { brand: rx }];
    }
    if (category) {
      filter.categories = { $regex: new RegExp(`^${escapeRegex(category)}$`, 'i') };
    }
    if (brand) {
      filter.brand = { $regex: new RegExp(`^${escapeRegex(brand)}$`, 'i') };
    }

    const { items, total } = await findPaginatedCollection('products', filter, {
      sort: { createdAt: -1 },
      page,
      limit,
    });

    return apiJsonResponse(
      req,
      {
        data: items.map((p: any) => stripPublicProductSecrets(p)),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      },
      { headers: ctx.rateHeaders },
      ctx.config
    );
  } catch (err: any) {
    return apiJsonResponse(
      req,
      { error: err?.message || 'Failed to query products.' },
      { status: 500, headers: ctx.rateHeaders },
      ctx.config
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await authenticateApiRequest(req, 'catalog:write');
  if (!auth.ok) return auth.response;

  const { ctx } = auth;
  try {
    const body = await req.json();
    const parsed = createProductSchema.safeParse(body);
    if (!parsed.success) {
      return apiJsonResponse(
        req,
        { error: parsed.error.issues[0]?.message || 'Invalid product payload.' },
        { status: 400, headers: ctx.rateHeaders },
        ctx.config
      );
    }

    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const permalink = parsed.data.permalink?.trim() || `${toSlug(parsed.data.name)}-${id.slice(0, 6)}`;

    const docData = {
      _id: id,
      ...parsed.data,
      permalink,
      createdAt: now,
      updatedAt: now,
    };

    await insertOne('products', docData as any);

    return apiJsonResponse(
      req,
      { data: { ...docData, id } },
      { status: 201, headers: ctx.rateHeaders },
      ctx.config
    );
  } catch (err: any) {
    return apiJsonResponse(
      req,
      { error: err?.message || 'Failed to create product.' },
      { status: 500, headers: ctx.rateHeaders },
      ctx.config
    );
  }
}
