import { NextRequest, NextResponse } from 'next/server';
import { getMongoDb, normalizeMongoFilter } from '@/lib/mongodb';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Permanent, never-expiring tiny invoice URL (`/i/[code]`).
 * Resolves a shortInvoiceCode, orderNumber, or order _id directly to `/invoice/[orderId]`.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const raw = decodeURIComponent(code || '').trim();
  if (!raw) {
    return NextResponse.redirect(new URL('/', req.url));
  }

  try {
    const db = await getMongoDb();
    const upper = raw.toUpperCase();
    const order = await db.collection('orders').findOne(
      normalizeMongoFilter({
        $or: [
          { shortInvoiceCode: upper },
          { shortInvoiceCode: raw },
          { orderNumber: upper },
          { orderNumber: raw },
          { _id: raw as any },
          { id: raw },
        ],
      } as any),
      { projection: { _id: 1, id: 1 } }
    );

    if (!order) {
      return NextResponse.json(
        { error: 'Invoice not found for this link.' },
        { status: 404 }
      );
    }

    const orderId = String(order._id || order.id);
    return NextResponse.redirect(new URL(`/invoice/${encodeURIComponent(orderId)}`, req.url), 302);
  } catch (err: any) {
    console.error('Short invoice redirect error:', err);
    return NextResponse.json(
      { error: 'Could not resolve invoice link.' },
      { status: 500 }
    );
  }
}
