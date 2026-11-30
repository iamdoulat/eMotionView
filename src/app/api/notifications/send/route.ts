import { NextRequest, NextResponse } from 'next/server';
import { dispatchOrderNotifications, type NotificationEventType } from '@/lib/notifications';
import { type Order } from '@/lib/placeholder-data';
import { requireAdmin } from '@/lib/server-auth';
import { enforceRateLimit } from '@/lib/rate-limit';

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, 'notifications-send', 30, 60_000);
  if (limited) return limited;

  try {
    const admin = await requireAdmin(req);
    if (!admin) {
      return NextResponse.json(
        { success: false, message: 'Unauthorized. Admin privileges required.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { event, order } = body as { event: NotificationEventType; order: Order };

    if (!event || !order) {
      return NextResponse.json(
        { success: false, message: 'Missing event or order in payload' },
        { status: 400 }
      );
    }

    const result = await dispatchOrderNotifications({ event, order });
    return NextResponse.json({ success: true, result });
  } catch (error: any) {
    console.error('Notification dispatch API error:', error);
    return NextResponse.json(
      { success: false, message: error?.message || 'Failed to dispatch notifications' },
      { status: 500 }
    );
  }
}
