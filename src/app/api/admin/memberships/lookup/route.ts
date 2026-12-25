import { NextRequest, NextResponse } from 'next/server';
import { getMongoDb } from '@/lib/mongodb';
import { requireAdmin } from '@/lib/server-auth';
import { isMembershipActive, normalizeMobileForMatch } from '@/lib/membership';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rawMobile = req.nextUrl.searchParams.get('mobile') || '';
  const normalized = normalizeMobileForMatch(rawMobile);
  if (!normalized || normalized.length < 6) {
    return NextResponse.json({ found: false, membership: null });
  }

  try {
    const db = await getMongoDb();
    const doc = await db.collection('memberships').findOne({
      $or: [
        { normalizedMobile: normalized },
        { mobileNumber: rawMobile.trim() },
      ],
    });

    if (!doc) {
      return NextResponse.json({ found: false, membership: null });
    }

    const membership = {
      id: String(doc._id || doc.id),
      customerId: String(doc.customerId || ''),
      customerName: String(doc.customerName || ''),
      mobileNumber: String(doc.mobileNumber || ''),
      normalizedMobile: String(doc.normalizedMobile || normalized),
      email: String(doc.email || ''),
      planId: String(doc.planId || ''),
      planName: String(doc.planName || ''),
      tierType: doc.tierType === 'paid' ? 'paid' : 'free',
      discountPercent: Math.max(0, Math.min(100, Number(doc.discountPercent) || 0)),
      theme: doc.theme || 'violet',
      cardNumber: String(doc.cardNumber || ''),
      status: doc.status || 'active',
      expiresAt: doc.expiresAt,
      active: isMembershipActive(doc as any),
    };

    return NextResponse.json({
      found: true,
      active: membership.active,
      membership,
    });
  } catch (err: any) {
    console.error('Membership lookup error:', err);
    return NextResponse.json({ found: false, membership: null }, { status: 500 });
  }
}
