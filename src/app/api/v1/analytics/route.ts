import { NextRequest } from 'next/server';
import { apiJsonResponse, authenticateApiRequest, handleApiOptions } from '@/lib/api-gateway';
import { aggregate, countDocuments, findOne } from '@/lib/mongodb';

export async function OPTIONS(req: NextRequest) {
  return handleApiOptions(req);
}

export async function GET(req: NextRequest) {
  const auth = await authenticateApiRequest(req, 'analytics:read');
  if (!auth.ok) return auth.response;

  const { ctx } = auth;
  try {
    const [
      totalProducts,
      lowStockProducts,
      totalOrders,
      pendingOrders,
      totalCustomers,
      revenueRows,
      currencySettings,
    ] = await Promise.all([
      countDocuments('products', {}),
      countDocuments('products', { stock: { $lte: 5 } } as any),
      countDocuments('orders', {}),
      countDocuments('orders', { status: 'Pending' } as any),
      countDocuments('customers', {}),
      aggregate('orders', [
        { $match: { status: { $ne: 'Cancelled' } } },
        { $group: { _id: null, revenue: { $sum: { $ifNull: ['$total', '$totalAmount'] } } } },
      ]),
      findOne('admin_settings', { _id: 'currency' } as any),
    ]);

    const totalRevenue = Number(revenueRows?.[0]?.revenue || 0);

    return apiJsonResponse(
      req,
      {
        data: {
          totalProducts,
          lowStockProducts,
          totalOrders,
          pendingOrders,
          totalCustomers,
          totalRevenue,
          currency: currencySettings?.code || 'BDT',
          generatedAt: new Date().toISOString(),
        },
      },
      { headers: ctx.rateHeaders },
      ctx.config
    );
  } catch (err: any) {
    return apiJsonResponse(
      req,
      { error: err?.message || 'Failed to load analytics.' },
      { status: 500, headers: ctx.rateHeaders },
      ctx.config
    );
  }
}
