import { NextRequest, NextResponse } from 'next/server';
import { getMongoDb, normalizeMongoFilter } from '@/lib/mongodb';
import { enforceRateLimit } from '@/lib/rate-limit';
import { rewriteR2Value } from '@/lib/data-api-policy';
import { getOrderTransactionId } from '@/lib/trx-id';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Public, login-free invoice lookup endpoint.
 * Intentionally returns a strictly scoped invoice projection and strips
 * private fields (emails, cashier IDs, digital download URLs/notes).
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ orderId: string }> }
) {
  const limited = enforceRateLimit(req, 'public-invoice', 60, 60_000);
  if (limited) return limited;

  const { orderId } = await params;
  const raw = decodeURIComponent(orderId || '').trim();
  if (!raw || raw.length > 128) {
    return NextResponse.json({ error: 'Invalid invoice identifier' }, { status: 400 });
  }

  try {
    const db = await getMongoDb();
    const upper = raw.toUpperCase();

    const doc = await db.collection('orders').findOne(
      normalizeMongoFilter({
        $or: [
          { _id: raw as any },
          { id: raw },
          { shortInvoiceCode: upper },
          { shortInvoiceCode: raw },
          { orderNumber: upper },
          { orderNumber: raw },
        ],
      } as any)
    );

    if (!doc) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
    }

    const trxId = getOrderTransactionId(doc as any);
    const isPos = Boolean(doc.orderSource === 'POS' || doc.paymentDetails?.posTerminal);

    const safeItems = Array.isArray(doc.items)
      ? doc.items.map((item: any) => ({
          productId: String(item.productId || ''),
          name: String(item.name || 'Product'),
          image: item.image ? rewriteR2Value(String(item.image)) : '',
          quantity: Number(item.quantity || 1),
          price: Number(item.price || 0),
          sku: item.sku ? String(item.sku) : undefined,
          productType: item.productType || 'Physical',
        }))
      : [];

    const publicInvoice = {
      id: String(doc._id || doc.id),
      orderNumber: String(doc.orderNumber || doc._id || doc.id),
      shortInvoiceCode: doc.shortInvoiceCode ? String(doc.shortInvoiceCode) : undefined,
      date: doc.date || new Date().toISOString(),
      status: doc.status || 'Pending',
      orderSource: isPos ? 'POS' : 'Online',
      customerName: String(doc.customerName || 'Customer'),
      shippingAddress: doc.shippingAddress
        ? {
            firstName: doc.shippingAddress.firstName,
            lastName: doc.shippingAddress.lastName,
            phone: doc.shippingAddress.phone,
            street: doc.shippingAddress.street,
            upazila: doc.shippingAddress.upazila,
            city: doc.shippingAddress.city,
            state: doc.shippingAddress.state,
            zipCode: doc.shippingAddress.zipCode,
            country: doc.shippingAddress.country,
          }
        : undefined,
      shippingMethod: doc.shippingMethod
        ? {
            id: doc.shippingMethod.id,
            title: doc.shippingMethod.title,
            cost: Number(doc.shippingMethod.cost || 0),
          }
        : undefined,
      paymentMethod: doc.paymentMethod,
      paymentStatus: doc.paymentStatus,
      paymentDetails: {
        method: doc.paymentMethod,
        status: doc.paymentStatus,
        ...(trxId ? { trxID: trxId, transactionId: trxId } : {}),
        ...(isPos ? { posTerminal: true } : {}),
        ...(doc.paymentDetails?.walletAmountUsed !== undefined
          ? { walletAmountUsed: Number(doc.paymentDetails.walletAmountUsed) }
          : {}),
        ...(doc.paymentDetails?.payableDue !== undefined
          ? { payableDue: Number(doc.paymentDetails.payableDue) }
          : {}),
      },
      total: Number(doc.total || 0),
      currency: doc.currency || 'BDT',
      ...(doc.walletAmountUsed ? { walletAmountUsed: Number(doc.walletAmountUsed) } : {}),
      ...(doc.couponCode ? { couponCode: String(doc.couponCode) } : {}),
      ...(doc.couponDiscount ? { couponDiscount: Number(doc.couponDiscount) } : {}),
      ...(doc.manualDiscount ? { manualDiscount: Number(doc.manualDiscount) } : {}),
      ...(doc.membershipPlanName ? { membershipPlanName: String(doc.membershipPlanName) } : {}),
      ...(doc.membershipDiscountPercent
        ? { membershipDiscountPercent: Number(doc.membershipDiscountPercent) }
        : {}),
      ...(doc.membershipDiscountAmount
        ? { membershipDiscountAmount: Number(doc.membershipDiscountAmount) }
        : {}),
      ...(doc.taxLabel ? { taxLabel: String(doc.taxLabel) } : {}),
      ...(doc.taxRate ? { taxRate: Number(doc.taxRate) } : {}),
      ...(doc.taxAmount ? { taxAmount: Number(doc.taxAmount) } : {}),
      ...(doc.taxMode ? { taxMode: doc.taxMode } : {}),
      items: safeItems,
    };

    return NextResponse.json(
      { invoice: publicInvoice },
      {
        headers: {
          'Cache-Control': 'private, no-store, max-age=0',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      }
    );
  } catch (err: any) {
    console.error('Public invoice GET error:', err);
    return NextResponse.json({ error: 'Failed to load invoice' }, { status: 500 });
  }
}
