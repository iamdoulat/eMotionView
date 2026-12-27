import nodemailer from 'nodemailer';
import { getMongoDb } from '@/lib/mongodb';
import { decryptSecret } from '@/lib/crypto';
import { escapeHtml } from '@/lib/security';
import { normalizeAndVerifyMobileNumber } from '@/lib/automation-workflows';
import { 
  type NotificationSettings, 
  type NotificationTemplates,
  defaultNotificationSettings,
  defaultNotificationTemplates
} from '@/lib/notification-settings';
import {
  buildNotificationVariables,
  EMAIL_ITEMS_PLACEHOLDER,
  renderTemplate,
  resolveEmailImageUrl,
  wrapEmailInBrandedTemplate,
  getRootSiteUrl,
} from '@/lib/notification-templates';
import { type Order } from '@/lib/placeholder-data';
import { shortenUrl } from '@/lib/link-shortener';

export type NotificationEventType = 
  | 'order_placed'
  | 'order_pending'
  | 'order_processing'
  | 'order_shipped'
  | 'order_delivered'
  | 'order_cancelled'
  | 'new_account'
  | 'password_reset'
  | 'low_stock';

export interface SendNotificationPayload {
  event: NotificationEventType;
  order: Order;
  customMessage?: string;
  channelOverrides?: {
    email?: boolean;
    whatsapp?: boolean;
    sms?: boolean;
  };
}

export interface NotificationDispatchResult {
  email: { attempted: boolean; success: boolean; message?: string };
  whatsapp: { attempted: boolean; success: boolean; message?: string };
  sms: { attempted: boolean; success: boolean; message?: string };
}

// Helper to fetch notification settings from DB with transparent secret decryption
export async function getNotificationSettings(): Promise<NotificationSettings> {
  try {
    const db = await getMongoDb();
    const doc = await db.collection('admin_settings').findOne({ _id: 'notifications' as any });
    if (doc) {
      const merged = {
        ...defaultNotificationSettings,
        ...doc,
        smtp: { ...defaultNotificationSettings.smtp, ...(doc.smtp || {}) },
        whatsapp: { ...defaultNotificationSettings.whatsapp, ...(doc.whatsapp || {}) },
        sms: { ...defaultNotificationSettings.sms, ...(doc.sms || {}) },
        events: { ...defaultNotificationSettings.events, ...(doc.events || {}) },
        templates: { ...defaultNotificationTemplates, ...(doc.templates || {}) },
      };
      merged.smtp.pass = decryptSecret(merged.smtp.pass);
      merged.whatsapp.apiKey = decryptSecret(merged.whatsapp.apiKey);
      if (merged.whatsapp.accountSid) {
        merged.whatsapp.accountSid = decryptSecret(merged.whatsapp.accountSid);
      }
      merged.sms.apiKey = decryptSecret(merged.sms.apiKey);
      return merged;
    }
  } catch (err) {
    console.error('Failed to load notification settings from DB:', err);
  }
  return defaultNotificationSettings;
}

// Helper to fetch store branding info from general settings
export async function getGeneralStoreSettings(): Promise<{ storeName: string; phone: string; email: string; canonicalUrl: string; logo: string }> {
  const fallback = { storeName: 'Online Store', phone: '09677460460', email: 'motionview22@gmail.com.bd', canonicalUrl: '', logo: '' };
  try {
    const db = await getMongoDb();
    const doc = await db.collection('settings').findOne({ _id: 'general' as any });
    if (doc) {
      return {
        storeName: doc.storeName || doc.companyName || fallback.storeName,
        phone: doc.phone || fallback.phone,
        email: doc.email || fallback.email,
        canonicalUrl: doc.canonicalUrl || fallback.canonicalUrl,
        logo: doc.logo || doc.logoUrl || fallback.logo,
      };
    }
  } catch (err) {
    console.warn('Could not read general store settings:', err);
  }
  return fallback;
}

// Helper to fetch Google Review settings & website from invoice template configuration
export async function getInvoiceReviewSettings(): Promise<{
  showGoogleReviewQr: boolean;
  googleReviewUrl: string;
  googleReviewQrUrl: string;
  googleReviewMessage: string;
  companyWebsite: string;
}> {
  const fallback = {
    showGoogleReviewQr: true,
    googleReviewUrl: '',
    googleReviewQrUrl: '',
    googleReviewMessage:
      'Loved our service? Please share your satisfaction review on Google My Business! Your feedback helps us improve our services.',
    companyWebsite: '',
  };
  try {
    const db = await getMongoDb();
    const doc = await db.collection('admin_settings').findOne({ _id: 'invoice' as any });
    if (doc) {
      return {
        showGoogleReviewQr: doc.showGoogleReviewQr !== false,
        googleReviewUrl: typeof doc.googleReviewUrl === 'string' ? doc.googleReviewUrl.trim() : '',
        googleReviewQrUrl: typeof doc.googleReviewQrUrl === 'string' ? doc.googleReviewQrUrl.trim() : '',
        googleReviewMessage:
          typeof doc.googleReviewMessage === 'string' && doc.googleReviewMessage.trim()
            ? doc.googleReviewMessage.trim()
            : fallback.googleReviewMessage,
        companyWebsite: typeof doc.companyWebsite === 'string' ? doc.companyWebsite.trim() : '',
      };
    }
  } catch (err) {
    console.warn('Could not read invoice Google Review settings:', err);
  }
  return fallback;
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

    let effectiveReplyTo = smtp.replyTo;
    if (!effectiveReplyTo || effectiveReplyTo === 'info@motionview.com.bd') {
      const storeSettings = await getGeneralStoreSettings();
      effectiveReplyTo = storeSettings.email || smtp.fromEmail;
    }

    await transporter.sendMail({
      from: `"${smtp.fromName || 'Online Store'}" <${smtp.fromEmail || smtp.user}>`,
      to,
      replyTo: effectiveReplyTo,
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

  // Normalize & fix extra trunk zeros (e.g. +880 01851046320 -> +8801851046320)
  const verified = normalizeAndVerifyMobileNumber(toPhone);
  const formattedPhone = verified.formatted;
  if (!formattedPhone) {
    return { success: false, message: verified.reason || 'Invalid WhatsApp phone number' };
  }
  const cleanPhone = formattedPhone.replace(/[^0-9]/g, '');

  try {

    if (whatsapp.provider === 'bipsms') {
      if (!whatsapp.apiKey) {
        return { success: false, message: 'Missing BipSMS API key' };
      }
      const endpoint = whatsapp.apiUrl || 'https://my.bipsms.com/api/v1/messages/whatsapp';
      const cleanWaAccountId = String(whatsapp.phoneNumberId || '').trim().replace(/^#/, '');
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
          ...(cleanWaAccountId ? { wa_account_id: /^\d+$/.test(cleanWaAccountId) ? Number(cleanWaAccountId) : cleanWaAccountId } : {}),
        }),
      });

      const resData = await res.json().catch(() => null);
      if (!res.ok) {
        const validationErrors =
          resData?.errors && typeof resData.errors === 'object'
            ? Object.values(resData.errors).flat().filter(Boolean).join(' ')
            : '';
        const errMsg =
          validationErrors ||
          (typeof resData?.message === 'string' ? resData.message : '') ||
          (typeof resData?.error === 'string' ? resData.error : '') ||
          `BipSMS Error (${res.status})`;
        return { success: false, message: errMsg };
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

  // Normalize & fix extra trunk zeros (e.g. +880 01851046320 -> +8801851046320)
  const verified = normalizeAndVerifyMobileNumber(toPhone);
  const formattedPhone = verified.formatted;
  if (!formattedPhone) {
    return { success: false, message: verified.reason || 'Invalid SMS phone number' };
  }
  const cleanPhone = formattedPhone.replace(/[^0-9]/g, '');

  try {
    if (sms.provider === 'bipsms') {
      if (!sms.apiKey) {
        return { success: false, message: 'Missing BipSMS API key' };
      }
      const endpoint = sms.apiUrl || 'https://my.bipsms.com/api/v1/messages/sms';
      const cleanSenderId = String(sms.senderId || '').trim().replace(/^#/, '');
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
          ...(cleanSenderId
            ? { sender_id: /^\d+$/.test(cleanSenderId) ? Number(cleanSenderId) : cleanSenderId }
            : {}),
        }),
      });

      const resData = await res.json().catch(() => null);
      if (!res.ok) {
        const validationErrors =
          resData?.errors && typeof resData.errors === 'object'
            ? Object.values(resData.errors).flat().filter(Boolean).join(' ')
            : '';
        const errMsg =
          validationErrors ||
          (typeof resData?.message === 'string' ? resData.message : '') ||
          (typeof resData?.error === 'string' ? resData.error : '') ||
          `BipSMS SMS Error (${res.status})`;
        return { success: false, message: errMsg };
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

// Helper to get template key from event
function getTemplateKey(event: NotificationEventType): keyof NotificationTemplates {
  switch (event) {
    case 'order_placed': return 'orderPlaced';
    case 'order_pending': return 'orderPending';
    case 'order_processing': return 'orderProcessing';
    case 'order_shipped': return 'orderShipped';
    case 'order_delivered': return 'orderDelivered';
    case 'order_cancelled': return 'orderCancelled';
    case 'new_account': return 'newAccount';
    case 'password_reset': return 'passwordReset';
    case 'low_stock': return 'lowStock';
    default: return 'orderPlaced';
  }
}

// Format human-readable event message using customizable templates
export function buildEventMessageText(
  event: NotificationEventType, 
  order: Order, 
  recipient: 'customer' | 'admin',
  customTemplates?: NotificationTemplates,
  storeSettings?: any
): {
  subject: string;
  textBody: string;
  htmlBody: string;
} {
  const vars = buildNotificationVariables(order, storeSettings);
  const templateKey = getTemplateKey(event);
  const templateGroup = customTemplates?.[templateKey] || defaultNotificationTemplates[templateKey];

  // Subject and Bodies formatted with dynamic variable interpolation
  const subject = renderTemplate(templateGroup.email.subject, vars);
  const emailBodyContent = renderTemplate(templateGroup.email.body, vars);
  const htmlBody = wrapEmailInBrandedTemplate(subject, emailBodyContent, vars);
  const textBody = recipient === 'admin'
    ? `🚨 *[${vars.storeName} Admin Alert]*\nEvent: *${event.replace('_', ' ').toUpperCase()}*\nOrder: *#${vars.orderNumber}*\nCustomer: ${vars.customerName}\nPhone: ${vars.customerPhone || 'N/A'}\nTotal: *${vars.totalAmount}* (${vars.paymentMethod})\n\nItems:\n${vars.itemsList}`
    : renderTemplate(templateGroup.whatsapp.body, vars);

  return { subject: `[${vars.storeName}] ${subject}`, textBody, htmlBody };
}

// Master Dispatcher: Trigger notifications for an event based on Admin matrix settings and custom templates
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
  const templateKey = getTemplateKey(event);

  switch (event) {
    case 'order_placed':
      channelConfig = settings.events.orderPlaced;
      break;
    case 'order_pending':
      channelConfig = settings.events.orderPending;
      break;
    case 'order_processing':
      channelConfig = settings.events.orderProcessing;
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
    case 'new_account':
      channelConfig = settings.events.newAccount;
      break;
    case 'password_reset':
      channelConfig = settings.events.passwordReset;
      break;
    case 'low_stock':
      channelConfig = settings.events.lowStock;
      break;
  }

  if (!channelConfig) return result;

  const generalStoreSettings = await getGeneralStoreSettings();
  const reviewSettings = await getInvoiceReviewSettings();
  const rootUrl = getRootSiteUrl({
    canonicalUrl: generalStoreSettings.canonicalUrl || reviewSettings.companyWebsite,
  });
  let googleReviewShortUrl = reviewSettings.googleReviewUrl ? `${rootUrl}/r` : '';
  const hasActiveReview = Boolean(
    reviewSettings.showGoogleReviewQr &&
      (reviewSettings.googleReviewUrl || reviewSettings.googleReviewQrUrl)
  );

  const builtVars = buildNotificationVariables(order, {
    storeName: generalStoreSettings.storeName || settings.smtp?.fromName,
    phone: generalStoreSettings.phone,
    email: generalStoreSettings.email,
    canonicalUrl: rootUrl,
    logo: generalStoreSettings.logo,
  });

  const existingShortInvoice = String((order as any).shortInvoiceLink || '').trim();
  const [shortInv, shortTrack, shortRev] = await Promise.all([
    !existingShortInvoice && builtVars.invoiceUrl && /^https?:\/\//i.test(builtVars.invoiceUrl)
      ? shortenUrl(builtVars.invoiceUrl, {
          title: `Invoice ${order.orderNumber || order.id}`,
          description: `Order invoice for ${builtVars.customerName || 'Customer'}`,
          tags: ['invoice'],
        }).catch((err) => {
          console.warn('Invoice short link error:', err);
          return null;
        })
      : Promise.resolve(null),
    builtVars.trackUrl && /^https?:\/\//i.test(builtVars.trackUrl)
      ? shortenUrl(builtVars.trackUrl, {
          title: `Track Order ${order.orderNumber || order.id}`,
          description: `Live tracking for ${order.orderNumber || order.id}`,
          tags: ['tracking', 'order'],
        }).catch((err) => {
          console.warn('Track URL short link error:', err);
          return null;
        })
      : Promise.resolve(null),
    hasActiveReview && reviewSettings.googleReviewUrl
      ? shortenUrl(reviewSettings.googleReviewUrl, {
          title: `Review ${generalStoreSettings.storeName || 'Store'} on Google`,
          tags: ['review', 'google'],
        }).catch(() => null)
      : Promise.resolve(null),
  ]);

  if (shortInv?.shortened && shortInv.shortUrl) {
    builtVars.invoiceUrl = shortInv.shortUrl;
  } else if (shortInv?.error) {
    console.warn(`Invoice short link skipped (${shortInv.provider}): ${shortInv.error}`);
  }

  if (shortTrack?.shortened && shortTrack.shortUrl) {
    builtVars.trackUrl = shortTrack.shortUrl;
  }

  if (shortRev?.shortened && shortRev.shortUrl) {
    googleReviewShortUrl = shortRev.shortUrl;
  }

  const vars: Record<string, string> = {
    ...builtVars,
    canonicalUrl: rootUrl,
    ...(hasActiveReview
      ? {
          googleReviewUrl: reviewSettings.googleReviewUrl,
          googleReviewShortUrl,
          googleReviewQrUrl: reviewSettings.googleReviewQrUrl
            ? resolveEmailImageUrl(reviewSettings.googleReviewQrUrl, rootUrl)
            : '',
          googleReviewMessage: reviewSettings.googleReviewMessage,
        }
      : {
          googleReviewUrl: '',
          googleReviewShortUrl: '',
          googleReviewQrUrl: '',
        }),
  };
  const templateGroup = settings.templates?.[templateKey] || defaultNotificationTemplates[templateKey];

  const emailItems = (order.items || []).map((item: any) => ({
    name: String(item.name || 'Product'),
    quantity: Math.max(1, Number(item.quantity || 1)),
    price: Number(item.price || 0),
    image: item.image ? resolveEmailImageUrl(String(item.image), rootUrl) : '',
  }));
  const emailVars =
    emailItems.length > 0 ? { ...vars, itemsList: EMAIL_ITEMS_PLACEHOLDER } : vars;

  const emailSubject = renderTemplate(templateGroup.email.subject, vars);
  const emailHtml = wrapEmailInBrandedTemplate(
    emailSubject,
    renderTemplate(templateGroup.email.body, emailVars),
    vars,
    emailItems
  );
  let whatsappBody = renderTemplate(templateGroup.whatsapp.body, vars);
  let smsBody = renderTemplate(templateGroup.sms.body, vars);

  if (
    hasActiveReview &&
    googleReviewShortUrl &&
    (event === 'order_delivered' || event === 'order_placed')
  ) {
    if (!whatsappBody.includes(googleReviewShortUrl) && !whatsappBody.includes(reviewSettings.googleReviewUrl)) {
      whatsappBody += `\n\n⭐ *Rate us on Google:* ${googleReviewShortUrl}\n${reviewSettings.googleReviewMessage}`;
    }
    if (!smsBody.includes(googleReviewShortUrl) && !smsBody.includes(reviewSettings.googleReviewUrl)) {
      smsBody += ` Review us on Google: ${googleReviewShortUrl}`;
    }
  }

  const adminEmailHtml = wrapEmailInBrandedTemplate(`[ADMIN ALERT] ${emailSubject}`, `
    <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 12px; margin-bottom: 16px;">
      <strong style="color: #991b1b;">Store Admin Alert - Event: ${event.replace('_', ' ').toUpperCase()}</strong>
    </div>
    ${renderTemplate(templateGroup.email.body, emailVars)}
  `, vars, emailItems);
  const adminWhatsAppBody = `🚨 *[${vars.storeName} Admin Alert]*\nEvent: *${event.replace('_', ' ').toUpperCase()}*\nOrder: *#${vars.orderNumber}*\nCustomer: ${vars.customerName}\nPhone: ${vars.customerPhone || 'N/A'}\nTotal: *${vars.totalAmount}* (${vars.paymentMethod})\n\nItems:\n${vars.itemsList}`;

  const overrides = payload.channelOverrides;
  const sendCustomerEmail =
    overrides?.email !== undefined ? overrides.email : Boolean(channelConfig.customerEmail);
  const sendAdminEmail =
    overrides?.email !== undefined
      ? overrides.email && Boolean(channelConfig.adminEmail)
      : Boolean(channelConfig.adminEmail);
  const sendCustomerWhatsApp =
    overrides?.whatsapp !== undefined
      ? overrides.whatsapp
      : Boolean(channelConfig.customerWhatsApp);
  const sendAdminWhatsApp =
    overrides?.whatsapp !== undefined
      ? overrides.whatsapp && Boolean(channelConfig.adminWhatsApp)
      : Boolean(channelConfig.adminWhatsApp);
  const sendCustomerSMS =
    overrides?.sms !== undefined ? overrides.sms : Boolean(channelConfig.customerSMS);
  const sendAdminSMS =
    overrides?.sms !== undefined
      ? overrides.sms && Boolean(channelConfig.adminSMS)
      : Boolean(channelConfig.adminSMS);

  // 1. Customer Email
  if (sendCustomerEmail && customerEmail && settings.smtp.enabled) {
    result.email.attempted = true;
    const res = await sendSMTPEmail(settings.smtp, customerEmail, emailSubject, emailHtml);
    result.email.success = res.success;
    result.email.message = res.message;
  }

  // 2. Admin Email Alert
  if (sendAdminEmail && adminEmail && settings.smtp.enabled) {
    result.email.attempted = true;
    await sendSMTPEmail(settings.smtp, adminEmail, `[ADMIN ALERT] ${emailSubject}`, adminEmailHtml);
  }

  // 3. Customer WhatsApp
  if (sendCustomerWhatsApp && customerPhone && settings.whatsapp.enabled) {
    result.whatsapp.attempted = true;
    const res = await sendWhatsAppMessage(settings.whatsapp, customerPhone, whatsappBody);
    result.whatsapp.success = res.success;
    result.whatsapp.message = res.message;
  }

  // 4. Admin WhatsApp Alert
  if (sendAdminWhatsApp && adminPhone && settings.whatsapp.enabled) {
    result.whatsapp.attempted = true;
    await sendWhatsAppMessage(settings.whatsapp, adminPhone, adminWhatsAppBody);
  }

  // 5. Customer SMS
  if (sendCustomerSMS && customerPhone && settings.sms.enabled) {
    result.sms.attempted = true;
    const res = await sendSMSNotification(settings.sms, customerPhone, smsBody);
    result.sms.success = res.success;
    result.sms.message = res.message;
  }

  // 6. Admin SMS Alert
  if (sendAdminSMS && (settings.events.adminSMSRecipient || adminPhone) && settings.sms.enabled) {
    result.sms.attempted = true;
    const adminSmsText = `${vars.storeName}: Alert! New order #${vars.orderNumber} (${event}). Total: ${vars.totalAmount}`;
    await sendSMSNotification(settings.sms, settings.events.adminSMSRecipient || adminPhone, adminSmsText);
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

export interface LowStockNotificationPayload {
  productName: string;
  productBrand?: string;
  productSku?: string;
  remainingStock: number;
  stockThreshold?: number;
}

export async function dispatchLowStockAlert(payload: LowStockNotificationPayload): Promise<NotificationDispatchResult> {
  const settings = await getNotificationSettings();
  const channelConfig = settings.events.lowStock || {
    customerEmail: false,
    customerWhatsApp: false,
    customerSMS: false,
    adminEmail: true,
    adminWhatsApp: true,
    adminSMS: true,
  };
  const generalStoreSettings = await getGeneralStoreSettings();
  const rootUrl = getRootSiteUrl(generalStoreSettings);

  const vars: Record<string, string> = {
    productName: payload.productName,
    productBrand: payload.productBrand || 'N/A',
    productSku: payload.productSku || 'N/A',
    remainingStock: String(payload.remainingStock),
    stockThreshold: String(payload.stockThreshold ?? 5),
    inventoryUrl: `${rootUrl}/admin/inventory`,
    storeName: generalStoreSettings.storeName || settings.smtp?.fromName || 'Online Store',
    storePhone: generalStoreSettings.phone || '09677460460',
    storeEmail: generalStoreSettings.email || 'orders@motionview.com.bd',
    storeLogo: generalStoreSettings.logo || '',
    year: String(new Date().getFullYear()),
  };

  const templateGroup = settings.templates?.lowStock || defaultNotificationTemplates.lowStock;
  const emailSubject = renderTemplate(templateGroup.email.subject, vars);
  const emailHtml = wrapEmailInBrandedTemplate(emailSubject, renderTemplate(templateGroup.email.body, vars), vars);
  const whatsappBody = renderTemplate(templateGroup.whatsapp.body, vars);
  const smsBody = renderTemplate(templateGroup.sms.body, vars);

  const result: NotificationDispatchResult = {
    email: { attempted: false, success: false },
    whatsapp: { attempted: false, success: false },
    sms: { attempted: false, success: false },
  };

  const adminEmail = settings.events.adminEmailRecipient;
  const adminPhone = settings.events.adminWhatsAppRecipient;
  const adminSMSPhone = settings.events.adminSMSRecipient || adminPhone;

  // 1. Admin Email Alert
  if (channelConfig.adminEmail && adminEmail && settings.smtp.enabled) {
    result.email.attempted = true;
    const res = await sendSMTPEmail(settings.smtp, adminEmail, emailSubject, emailHtml);
    result.email.success = res.success;
    result.email.message = res.message;
  }

  // 2. Admin WhatsApp Alert
  if (channelConfig.adminWhatsApp && adminPhone && settings.whatsapp.enabled) {
    result.whatsapp.attempted = true;
    const res = await sendWhatsAppMessage(settings.whatsapp, adminPhone, whatsappBody);
    result.whatsapp.success = res.success;
    result.whatsapp.message = res.message;
  }

  // 3. Admin SMS Alert
  if (channelConfig.adminSMS && adminSMSPhone && settings.sms.enabled) {
    result.sms.attempted = true;
    const res = await sendSMSNotification(settings.sms, adminSMSPhone, smsBody);
    result.sms.success = res.success;
    result.sms.message = res.message;
  }

  // Log to database
  try {
    const db = await getMongoDb();
    await db.collection('notification_logs').insertOne({
      event: 'low_stock',
      productName: payload.productName,
      productSku: payload.productSku,
      remainingStock: payload.remainingStock,
      timestamp: new Date().toISOString(),
      result,
    });
  } catch (err) {
    console.error('Failed to log low stock notification:', err);
  }

  return result;
}
