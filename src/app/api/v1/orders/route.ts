import { NextRequest } from 'next/server';
import { apiJsonResponse, authenticateApiRequest, findPaginatedCollection, handleApiOptions } from '@/lib/api-gateway';

export async function OPTIONS(req: NextRequest) {
  return handleApiOptions(req);
}

export async function GET(req: NextRequest) {
  const auth = await authenticateApiRequest(req, 'orders:read');
  if (!auth.ok) return auth.response;

  const { ctx } = auth;
  try {
    const sp = req.nextUrl.searchParams;
    const status = sp.get('status')?.trim();
    const paymentStatus = sp.get('paymentStatus')?.trim();
    const page = Math.max(1, Number(sp.get('page') || 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(sp.get('limit') || 25) || 25));

    const filter: Record<string, any> = {};
    if (status) filter.status = status;
    if (paymentStatus) filter.paymentStatus = paymentStatus;

    const { items: orders, total } = await findPaginatedCollection('orders', filter, {
      sort: { createdAt: -1 },
      page,
      limit,
    });

    return apiJsonResponse(
      req,
      {
        data: orders,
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
      { error: err?.message || 'Failed to fetch orders.' },
      { status: 500, headers: ctx.rateHeaders },
      ctx.config
    );
  }
}
