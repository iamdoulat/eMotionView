import { NextRequest } from 'next/server';
import { apiJsonResponse, authenticateApiRequest, findPaginatedCollection, handleApiOptions } from '@/lib/api-gateway';

export async function OPTIONS(req: NextRequest) {
  return handleApiOptions(req);
}

export async function GET(req: NextRequest) {
  const auth = await authenticateApiRequest(req, 'customers:read');
  if (!auth.ok) return auth.response;

  const { ctx } = auth;
  try {
    const sp = req.nextUrl.searchParams;
    const page = Math.max(1, Number(sp.get('page') || 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(sp.get('limit') || 25) || 25));

    const { items: customers, total } = await findPaginatedCollection('customers', {}, {
      sort: { createdAt: -1 },
      page,
      limit,
      projection: {
        _id: 1,
        name: 1,
        email: 1,
        phone: 1,
        status: 1,
        clubPoints: 1,
        createdAt: 1,
      },
    });

    return apiJsonResponse(
      req,
      {
        data: customers,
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
      { error: err?.message || 'Failed to list customers.' },
      { status: 500, headers: ctx.rateHeaders },
      ctx.config
    );
  }
}
