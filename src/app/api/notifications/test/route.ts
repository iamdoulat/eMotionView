import { NextRequest, NextResponse } from 'next/server';
import { sendSMTPEmail, sendWhatsAppMessage, sendSMSNotification, getNotificationSettings, getGeneralStoreSettings } from '@/lib/notifications';
import { requireAdmin } from '@/lib/server-auth';
import { enforceRateLimit } from '@/lib/rate-limit';
import { isMaskedSecret } from '@/lib/crypto';
import { assertSafePublicUrl } from '@/lib/security-server';

export async function POST(req: NextRequest) {
  const limited = enforceRateLimit(req, 'notifications-test', 20, 60_000);
  if (limited) return limited;

  try {
    const admin = await requireAdmin(req);
    if (!admin) {
      return NextResponse.json({ success: false, message: 'Unauthorized. Admin privileges required.' }, { status: 401 });
    }

    const body = await req.json();
    const { channel, recipient, customSettings } = body;

    const [settings, generalStore] = await Promise.all([
      getNotificationSettings(),
      getGeneralStoreSettings(),
    ]);
    const storeName = generalStore.storeName || 'Online Store';

    if (channel === 'smtp') {
      const incomingSmtp = customSettings?.smtp || {};
      const smtpConfig = { ...settings.smtp, ...incomingSmtp };
      if (isMaskedSecret(incomingSmtp.pass)) {
        smtpConfig.pass = settings.smtp.pass;
      }
      if (!recipient) {
        return NextResponse.json({ success: false, message: 'Please provide a test recipient email address' }, { status: 400 });
      }

      const res = await sendSMTPEmail(
        smtpConfig,
        recipient,
        `${storeName} SMTP Test Email`,
        `
        <div style="font-family: sans-serif; padding: 20px; border: 1px solid #7c3aed; border-radius: 10px;">
          <h2 style="color: #7c3aed;">SMTP Connection Successful!</h2>
          <p>This is a test notification from your <strong>${storeName}</strong> store SMTP configuration.</p>
          <p>Timestamp: ${new Date().toLocaleString()}</p>
        </div>
        `
      );
      return NextResponse.json(res);

    } else if (channel === 'whatsapp') {
      const incomingWa = customSettings?.whatsapp || {};
      const whatsappConfig = { ...settings.whatsapp, ...incomingWa };
      if (isMaskedSecret(incomingWa.apiKey)) {
        whatsappConfig.apiKey = settings.whatsapp.apiKey;
      }
      if (isMaskedSecret(incomingWa.accountSid)) {
        whatsappConfig.accountSid = settings.whatsapp.accountSid;
      }
      if (whatsappConfig.apiUrl) {
        await assertSafePublicUrl(whatsappConfig.apiUrl, { allowLocalhost: false });
      }
      if (!recipient) {
        return NextResponse.json({ success: false, message: 'Please provide a test WhatsApp phone number' }, { status: 400 });
      }

      const res = await sendWhatsAppMessage(
        whatsappConfig,
        recipient,
        `✅ *${storeName} WhatsApp Test*\nYour WhatsApp notification service is successfully connected!\nTimestamp: ${new Date().toLocaleString()}`
      );
      return NextResponse.json(res);

    } else if (channel === 'sms') {
      const incomingSms = customSettings?.sms || {};
      const smsConfig = { ...settings.sms, ...incomingSms };
      if (isMaskedSecret(incomingSms.apiKey)) {
        smsConfig.apiKey = settings.sms.apiKey;
      }
      if (smsConfig.apiUrl) {
        await assertSafePublicUrl(smsConfig.apiUrl, { allowLocalhost: false });
      }
      if (!recipient) {
        return NextResponse.json({ success: false, message: 'Please provide a test phone number' }, { status: 400 });
      }

      const res = await sendSMSNotification(
        smsConfig,
        recipient,
        `${storeName}: SMS Gateway test successful! ${new Date().toLocaleTimeString()}`
      );
      return NextResponse.json(res);
    }

    return NextResponse.json({ success: false, message: 'Invalid channel' }, { status: 400 });

  } catch (error: any) {
    console.error('Test notification error:', error);
    return NextResponse.json({ success: false, message: error?.message || 'Test failed' }, { status: 500 });
  }
}
