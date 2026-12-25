import { NextRequest, NextResponse } from 'next/server';
import { getMongoDb } from '@/lib/mongodb';
import { getAuthenticatedUser } from '@/lib/server-auth';
import { isMembershipActive, normalizeMobileForMatch } from '@/lib/membership';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const db = await getMongoDb();
    const customer = await db.collection('customers').findOne({
      $or: [{ _id: user.uid as any }, { uid: user.uid }, ...(user.email ? [{ email: user.email }] : [])],
    });

    const matchClauses: any[] = [{ customerId: user.uid }];
    if (customer?.mobileNumber) {
      matchClauses.push({ normalizedMobile: normalizeMobileForMatch(String(customer.mobileNumber)) });
      matchClauses.push({ mobileNumber: String(customer.mobileNumber) });
    }
    if (user.email) {
      matchClauses.push({ email: user.email });
      matchClauses.push({ email: user.email.toLowerCase() });
    }

    const memDoc = await db.collection('memberships').findOne({ $or: matchClauses });
    if (!memDoc) {
      return NextResponse.json({ membership: null });
    }

    return NextResponse.json({
      membership: {
        id: String(memDoc._id || memDoc.id),
        customerName: String(memDoc.customerName || customer?.name || user.email?.split('@')[0] || 'Member'),
        mobileNumber: String(memDoc.mobileNumber || customer?.mobileNumber || ''),
        email: String(memDoc.email || user.email || ''),
        avatar: String(memDoc.avatar || customer?.avatar || ''),
        planName: String(memDoc.planName || ''),
        tierType: memDoc.tierType === 'paid' ? 'paid' : 'free',
        discountPercent: Math.max(0, Math.min(100, Number(memDoc.discountPercent) || 0)),
        theme: memDoc.theme || 'violet',
        cardNumber: String(memDoc.cardNumber || ''),
        status: memDoc.status || 'active',
        active: isMembershipActive(memDoc as any),
        startedAt: memDoc.startedAt,
        expiresAt: memDoc.expiresAt,
        totalSavings: Number(memDoc.totalSavings || 0),
        usageCount: Number(memDoc.usageCount || 0),
      },
    });
  } catch (err: any) {
    console.error('GET /api/account/membership error:', err);
    return NextResponse.json({ error: 'Failed to load membership' }, { status: 500 });
  }
}
