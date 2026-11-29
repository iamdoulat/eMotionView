import nodemailer from 'nodemailer';
import { getMongoDb } from '@/lib/mongodb';
import { 
  type NotificationSettings, 
  defaultNotificationSettings 
} from '@/lib/notification-settings';
import { type Order } from '@/lib/placeholder-data';

export type NotificationEventType = 
  | 'order_placed'
  | 'order_shipped'
  | 'order_delivered'
  | 'order_cancelled';

export interface SendNotificationPayload {
  event: NotificationEventType;
  order: Order;
  customMessage?: string;
}

export interface NotificationDispatchResult {
  email: { attempted: boolean; success: boolean; message?: string };
  whatsapp: { attempted: boolean; success: boolean; message?: string };
  sms: { attempted: boolean; success: boolean; message?: string };
}

// Helper to fetch notification settings from DB with fallback
export async function getNotificationSettings(): Promise<NotificationSettings> {
  try {
    const db = await getMongoDb();
    const doc = await db.collection('admin_settings').findOne({ _id: 'notifications' as any });
    if (doc) {
      return {
        ...defaultNotificationSettings,
        ...doc,
        smtp: { ...defaultNotificationSettings.smtp, ...(doc.smtp || {}) },
        whatsapp: { ...defaultNotificationSettings.whatsapp, ...(doc.whatsapp || {}) },
        sms: { ...defaultNotificationSettings.sms, ...(doc.sms || {}) },
        events: { ...defaultNotificationSettings.events, ...(doc.events || {}) },
      };
    }
  } catch (err) {
    console.error('Failed to load notification settings from DB:', err);
  }
  return defaultNotificationSettings;
}

// 1. Send Email via configured SMTP
export async function sendSMTPEmail(
  smtp: NotificationSettings['smtp'],
  to: string,
  subject: string,
  htmlContent: string
): Promise<{ success: boolean; message?: string }> {
  if (!smtp.enabled || !smtp.host || !to) {
    return { success: false, message: 'SMTP disabled or missing host/recipient' };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port || 587,
      secure: smtp.secure || false,
      auth: smtp.user && smtp.pass ? {
        user: smtp.user,
        pass: smtp.pass,
      } : undefined,
    });

    await transporter.sendMail({
      from: `"${smtp.fromName || 'eMotionView'}" <${smtp.fromEmail || smtp.user}>`,
      to,
      replyTo: smtp.replyTo || smtp.fromEmail,
      subject,
      html: htmlContent,
    });

    return { success: true };
  } catch (err: any) {
    console.error('SMTP Email send error:', err);
    return { success: false, message: err?.message || 'SMTP dispatch failed' };
  }
}

// 2. Send WhatsApp Notification
export async function sendWhatsAppMessage(
  whatsapp: NotificationSettings['whatsapp'],
  toPhone: string,
  messageText: string
): Promise<{ success: boolean; message?: string }> {
  if (!whatsapp.enabled || !toPhone) {
    return { success: false, message: 'WhatsApp disabled or missing phone number' };
  }

  // Clean phone number (e.g. +8801851046320 -> digits only)
  const cleanPhone = toPhone.replace(/[^0-9]/g, '');

  try {
    const formattedPhone = cleanPhone.startsWith('+') ? cleanPhone : (cleanPhone.startsWith('880') ? `+${cleanPhone}` : `+88${cleanPhone}`);

    if (whatsapp.provider === 'bipsms') {
      if (!whatsapp.apiKey) {
        return { success: false, message: 'Missing BipSMS API key' };
      }
      const endpoint = whatsapp.apiUrl || 'https://my.bipsms.com/api/v1/messages/whatsapp';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${whatsapp.apiKey.trim()}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({
          to: formattedPhone,
          body: messageText,
          type: 'text',
          ...(whatsapp.phoneNumberId ? { wa_account_id: whatsapp.phoneNumberId } : {}),
        }),
      });

      const resData = await res.json().catch(() => null);
      if (!res.ok) {
        return { success: false, message: resData?.message || resData?.error || `BipSMS Error (${res.status})` };
      }
      return { success: true };

    } else if (whatsapp.provider === 'whatsapp_cloud_api') {
      if (!whatsapp.apiUrl || !whatsapp.apiKey || !whatsapp.phoneNumberId) {
        return { success: false, message: 'Missing WhatsApp Cloud API credentials' };
      }

      const res = await fetch(`${whatsapp.apiUrl}/${whatsapp.phoneNumberId}/messages`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${whatsapp.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: cleanPhone,
          type: 'text',
          text: { preview_url: true, body: messageText },
        }),
      });

      const resData = await res.json();
      if (!res.ok) {
        return { success: false, message: resData?.error?.message || 'WhatsApp Cloud API error' };
      }
      return { success: true };

    } else if (whatsapp.provider === 'twilio') {
      if (!whatsapp.apiKey || !whatsapp.accountSid || !whatsapp.phoneNumberId) {
        return { success: false, message: 'Missing Twilio WhatsApp credentials' };
      }
      const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${whatsapp.accountSid}/Messages.json`;
      const params = new URLSearchParams();
      params.append('From', `whatsapp:${whatsapp.phoneNumberId}`);
      params.append('To', `whatsapp:${formattedPhone}`);
      params.append('Body', messageText);

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Basic ${Buffer.from(`${whatsapp.accountSid}:${whatsapp.apiKey}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });
      return { success: res.ok };
    }

    return { success: false, message: `Unsupported WhatsApp provider: ${whatsapp.provider}` };
  } catch (err: any) {
    console.error('WhatsApp send error:', err);
    return { success: false, message: err?.message || 'WhatsApp dispatch failed' };
  }
}

// 3. Send SMS Notification
export async function sendSMSNotification(
  sms: NotificationSettings['sms'],
  toPhone: string,
  messageText: string
): Promise<{ success: boolean; message?: string }> {
  if (!sms.enabled || !toPhone) {
    return { success: false, message: 'SMS disabled or missing phone number' };
  }

  const cleanPhone = toPhone.replace(/[^0-9]/g, '');
  const formattedPhone = cleanPhone.startsWith('+') ? cleanPhone : (cleanPhone.startsWith('880') ? `+${cleanPhone}` : `+88${cleanPhone}`);

  try {
    if (sms.provider === 'bipsms') {
      if (!sms.apiKey) {
        return { success: false, message: 'Missing BipSMS API key' };
      }
      const endpoint = sms.apiUrl || 'https://my.bipsms.com/api/v1/messages/sms';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${sms.apiKey.trim()}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({
          channel: 'sms',
          to: formattedPhone,
          body: messageText,
          ...(sms.senderId ? { sender_id: sms.senderId } : {}),
        }),
      });

      const resData = await res.json().catch(() => null);
      if (!res.ok) {
        return { success: false, message: resData?.message || resData?.error || `BipSMS SMS Error (${res.status})` };
      }
      return { success: true };

    } else if (sms.provider === 'bulksmsbd') {
      const endpoint = sms.apiUrl || 'http://bulksmsbd.net/api/smsapi';
      const url = `${endpoint}?api_key=${encodeURIComponent(sms.apiKey)}&type=text&number=${encodeURIComponent(cleanPhone)}&senderid=${encodeURIComponent(sms.senderId)}&message=${encodeURIComponent(messageText)}`;
      const res = await fetch(url);
      return { success: res.ok };

    } else if (sms.provider === 'greenweb') {
      const endpoint = sms.apiUrl || 'http://api.greenweb.com.bd/api.php';
      const url = `${endpoint}?token=${encodeURIComponent(sms.apiKey)}&to=${encodeURIComponent(cleanPhone)}&message=${encodeURIComponent(messageText)}`;
      const res = await fetch(url);
      return { success: res.ok };
    }

    return { success: false, message: `Unsupported SMS provider: ${sms.provider}` };
  } catch (err: any) {
    console.error('SMS send error:', err);
    return { success: false, message: err?.message || 'SMS dispatch failed' };
  }
}

// Format human-readable event message
export function buildEventMessageText(event: NotificationEventType, order: Order, recipient: 'customer' | 'admin'): {
  subject: string;
  textBody: string;
  htmlBody: string;
} {
  const orderNum = order.orderNumber || order.id;
  const customerName = order.customerName || 'Valued Customer';
  const total = `৳${(order.total || 0).toLocaleString()}`;
  const itemsText = order.items?.map(i => `• ${i.name} (x${i.quantity})`).join('\n') || 'Items';
  const trackUrl = `https://motionview.com.bd/track-order?orderId=${encodeURIComponent(orderNum)}`;

  let title = '';
  let customerIntro = '';

  switch (event) {
    case 'order_placed':
      title = `Order Confirmed: #${orderNum}`;
      customerIntro = `Thank you for your order! Your purchase of ${total} has been confirmed.`;
      break;
    case 'order_shipped':
      title = `Order Shipped: #${orderNum}`;
      customerIntro = `Great news! Your package for order #${orderNum} has been handed over to courier.`;
      break;
    case 'order_delivered':
      title = `Order Delivered: #${orderNum}`;
      customerIntro = `Your order #${orderNum} has been delivered. Thank you for shopping with eMotionView!`;
      break;
    case 'order_cancelled':
      title = `Order Cancelled: #${orderNum}`;
      customerIntro = `Your order #${orderNum} has been cancelled.`;
      break;
  }

  // Plaintext for WhatsApp / SMS
  const textBody = recipient === 'admin'
    ? `🚨 *[eMotionView Admin Alert]*\nEvent: *${event.replace('_', ' ').toUpperCase()}*\nOrder: *#${orderNum}*\nCustomer: ${customerName}\nPhone: ${order.shippingAddress?.phone || 'N/A'}\nTotal: *${total}* (${order.paymentMethod?.toUpperCase()})\n\nItems:\n${itemsText}`
    : `🛍️ *${title}*\nHello *${customerName}*,\n${customerIntro}\n\n💵 *Total:* ${total} (${order.paymentMethod?.toUpperCase() || 'COD'})\n📍 *Address:* ${order.shippingAddress?.street || ''}, ${order.shippingAddress?.city || ''}\n\n🔍 *Track Order:* ${trackUrl}\nHelpline: 09677460460`;

  // Branded HTML email
  const htmlBody = `
    <!DOCTYPE html>
    <html>
    <head><meta charset="utf-8"></head>
    <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b;">
      <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
        <div style="background: linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%); padding: 32px 24px; text-align: center; color: white;">
          <h1 style="margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px;">eMotionView</h1>
          <p style="margin: 8px 0 0; font-size: 14px; opacity: 0.9;">Official Store Notification</p>
        </div>
        <div style="padding: 32px 24px;">
          <h2 style="font-size: 20px; font-weight: 700; margin: 0 0 12px; color: #0f172a;">${title}</h2>
          <p style="font-size: 14px; line-height: 1.6; color: #475569; margin: 0 0 24px;">
            ${customerIntro}
          </p>
          <div style="background: #f1f5f9; border-radius: 12px; padding: 16px; margin-bottom: 24px;">
            <table style="width: 100%; font-size: 13px; border-collapse: collapse;">
              <tr><td style="color: #64748b; padding-bottom: 6px;">Order Number:</td><td style="font-weight: 700; text-align: right; color: #0f172a;">#${orderNum}</td></tr>
              <tr><td style="color: #64748b; padding-bottom: 6px;">Payment Method:</td><td style="font-weight: 700; text-align: right; color: #0f172a; text-transform: uppercase;">${order.paymentMethod || 'COD'}</td></tr>
              <tr><td style="color: #64748b; padding-bottom: 6px;">Total Payable:</td><td style="font-weight: 800; font-size: 15px; text-align: right; color: #7c3aed;">${total}</td></tr>
            </table>
          </div>
          <div style="text-align: center; margin: 32px 0 16px;">
            <a href="${trackUrl}" style="display: inline-block; background: #7c3aed; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 700; padding: 12px 28px; border-radius: 10px;">
              Track Order Status
            </a>
          </div>
        </div>
        <div style="background: #f8fafc; padding: 16px 24px; text-align: center; border-top: 1px solid #e2e8f0; font-size: 12px; color: #94a3b8;">
          eMotionView • 10/25 Eastern Plaza, Hatirpool, Dhaka • Helpline: 09677460460
        </div>
      </div>
    </body>
    </html>
  `;

  return { subject: `[eMotionView] ${title}`, textBody, htmlBody };
}

// Master Dispatcher: Trigger notifications for an event based on Admin matrix settings
export async function dispatchOrderNotifications(payload: SendNotificationPayload): Promise<NotificationDispatchResult> {
  const { event, order } = payload;
  const settings = await getNotificationSettings();
  const result: NotificationDispatchResult = {
    email: { attempted: false, success: false },
    whatsapp: { attempted: false, success: false },
    sms: { attempted: false, success: false },
  };

  const customerEmail = order.customerEmail;
  const customerPhone = order.shippingAddress?.phone;
  const adminEmail = settings.events.adminEmailRecipient;
  const adminPhone = settings.events.adminWhatsAppRecipient;

  // Determine channels for this event from matrix
  let channelConfig: any = null;
  switch (event) {
    case 'order_placed':
      channelConfig = settings.events.orderPlaced;
      break;
    case 'order_shipped':
      channelConfig = settings.events.orderShipped;
      break;
    case 'order_delivered':
      channelConfig = settings.events.orderDelivered;
      break;
    case 'order_cancelled':
      channelConfig = settings.events.orderCancelled;
      break;
  }

  if (!channelConfig) return result;

  const customerMsg = buildEventMessageText(event, order, 'customer');
  const adminMsg = buildEventMessageText(event, order, 'admin');

  // 1. Customer Email
  if (channelConfig.customerEmail && customerEmail && settings.smtp.enabled) {
    result.email.attempted = true;
    const res = await sendSMTPEmail(settings.smtp, customerEmail, customerMsg.subject, customerMsg.htmlBody);
    result.email.success = res.success;
    result.email.message = res.message;
  }

  // 2. Admin Email Alert
  if (channelConfig.adminEmail && adminEmail && settings.smtp.enabled) {
    result.email.attempted = true;
    await sendSMTPEmail(settings.smtp, adminEmail, `[ADMIN ALERT] ${adminMsg.subject}`, adminMsg.htmlBody);
  }

  // 3. Customer WhatsApp
  if (channelConfig.customerWhatsApp && customerPhone && settings.whatsapp.enabled) {
    result.whatsapp.attempted = true;
    const res = await sendWhatsAppMessage(settings.whatsapp, customerPhone, customerMsg.textBody);
    result.whatsapp.success = res.success;
    result.whatsapp.message = res.message;
  }

  // 4. Admin WhatsApp Alert
  if (channelConfig.adminWhatsApp && adminPhone && settings.whatsapp.enabled) {
    result.whatsapp.attempted = true;
    await sendWhatsAppMessage(settings.whatsapp, adminPhone, adminMsg.textBody);
  }

  // 5. Customer SMS
  if (channelConfig.customerSMS && customerPhone && settings.sms.enabled) {
    result.sms.attempted = true;
    const shortSms = `eMotionView: Order #${order.orderNumber || order.id} ${event.replace('_', ' ')}. Total ৳${order.total}. Track: https://motionview.com.bd/track-order?orderId=${order.orderNumber || order.id}`;
    const res = await sendSMSNotification(settings.sms, customerPhone, shortSms);
    result.sms.success = res.success;
    result.sms.message = res.message;
  }

  // Log to database
  try {
    const db = await getMongoDb();
    await db.collection('notification_logs').insertOne({
      event,
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerEmail,
      customerPhone,
      timestamp: new Date().toISOString(),
      result,
    });
  } catch (err) {
    console.error('Failed to log notification dispatch:', err);
  }

  return result;
}
