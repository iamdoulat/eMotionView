import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server-auth';
import { enforceRateLimit } from '@/lib/rate-limit';
import { getDecryptedBkashConfig, grantBkashToken } from '@/lib/payment-gateways';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/bkash/grant-token
 * Admin-only diagnostic endpoint; customer checkout obtains tokens strictly on the server.
 */
export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, 'bkash-grant-token', 15, 60_000);
  if (limited) return limited;

  try {
    const admin = await requireAdmin(req);
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized. Admin privileges required.' }, { status: 401 });
    }

    const cfg = await getDecryptedBkashConfig();
    if (!cfg) {
      return NextResponse.json({ error: 'bKash settings not configured.' }, { status: 400 });
    }
    if (!cfg.isEnabled) {
      return NextResponse.json({ error: 'bKash payment is not enabled.' }, { status: 400 });
    }

    const data = await grantBkashToken(cfg);
    return NextResponse.json({
      success: true,
      token_type: data.token_type,
      expires_in: data.expires_in,
      statusMessage: data.statusMessage,
    });
  } catch (error: any) {
    console.error('bKash grant token error:', error);
    return NextResponse.json({ error: error?.message || 'Failed to get bKash token' }, { status: 500 });
  }
}
