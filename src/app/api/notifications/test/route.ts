import { NextRequest, NextResponse } from 'next/server';
import { sendSMTPEmail, sendWhatsAppMessage, sendSMSNotification, getNotificationSettings } from '@/lib/notifications';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { channel, recipient, customSettings } = body;

    const settings = await getNotificationSettings();

    if (channel === 'smtp') {
      const smtpConfig = customSettings?.smtp || settings.smtp;
      if (!recipient) {
        return NextResponse.json({ success: false, message: 'Please provide a test recipient email address' }, { status: 400 });
      }

      const res = await sendSMTPEmail(
        smtpConfig,
        recipient,
        'eMotionView SMTP Test Email',
        `
        <div style="font-family: sans-serif; padding: 20px; border: 1px solid #7c3aed; border-radius: 10px;">
          <h2 style="color: #7c3aed;">SMTP Connection Successful!</h2>
          <p>This is a test notification from your <strong>eMotionView</strong> store SMTP configuration.</p>
          <p>Timestamp: ${new Date().toLocaleString()}</p>
        </div>
        `
      );
      return NextResponse.json(res);

    } else if (channel === 'whatsapp') {
      const whatsappConfig = customSettings?.whatsapp || settings.whatsapp;
      if (!recipient) {
        return NextResponse.json({ success: false, message: 'Please provide a test WhatsApp phone number' }, { status: 400 });
      }

      const res = await sendWhatsAppMessage(
        whatsappConfig,
        recipient,
        `✅ *eMotionView WhatsApp Test*\nYour WhatsApp notification service is successfully connected!\nTimestamp: ${new Date().toLocaleString()}`
      );
      return NextResponse.json(res);

    } else if (channel === 'sms') {
      const smsConfig = customSettings?.sms || settings.sms;
      if (!recipient) {
        return NextResponse.json({ success: false, message: 'Please provide a test phone number' }, { status: 400 });
      }

      const res = await sendSMSNotification(
        smsConfig,
        recipient,
        `eMotionView: SMS Gateway test successful! ${new Date().toLocaleTimeString()}`
      );
      return NextResponse.json(res);
    }

    return NextResponse.json({ success: false, message: 'Invalid channel' }, { status: 400 });

  } catch (error: any) {
    console.error('Test notification error:', error);
    return NextResponse.json({ success: false, message: error?.message || 'Test failed' }, { status: 500 });
  }
}
