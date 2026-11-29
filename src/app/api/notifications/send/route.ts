import { NextRequest, NextResponse } from 'next/server';
import { dispatchOrderNotifications, type NotificationEventType } from '@/lib/notifications';
import { type Order } from '@/lib/placeholder-data';

export async function POST(req: NextRequest) {
  try {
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
