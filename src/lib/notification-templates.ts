import { type Order } from '@/lib/placeholder-data';
import { escapeHtml } from '@/lib/security';

export interface EmailTemplate {
  subject: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
}

export interface TextTemplate {
  body: string;
}

export interface EventTemplateGroup {
  email: EmailTemplate;
  whatsapp: TextTemplate;
  sms: TextTemplate;
}

export interface NotificationTemplates {
  orderPlaced: EventTemplateGroup;
  orderPending: EventTemplateGroup;
  orderProcessing: EventTemplateGroup;
  orderShipped: EventTemplateGroup;
  orderDelivered: EventTemplateGroup;
  orderCancelled: EventTemplateGroup;
  newAccount: EventTemplateGroup;
  passwordReset: EventTemplateGroup;
  lowStock: EventTemplateGroup;
  abandonedCart: EventTemplateGroup;
  wishlistReminder: EventTemplateGroup;
}

export const AVAILABLE_TEMPLATE_TAGS = [
  { tag: '{customerName}', description: 'Customer full name' },
  { tag: '{customerEmail}', description: 'Customer account email address' },
  { tag: '{customerPhone}', description: 'Customer contact phone' },
  { tag: '{orderNumber}', description: 'Order number / ID' },
  { tag: '{orderStatus}', description: 'Current status name' },
  { tag: '{totalAmount}', description: 'Total formatted price (e.g. ৳3,450)' },
  { tag: '{paymentMethod}', description: 'Payment method (COD, bKash, etc.)' },
  { tag: '{itemsList}', description: 'List of ordered/cart items with quantities' },
  { tag: '{itemsCount}', description: 'Number of items' },
  { tag: '{cartTotal}', description: 'Abandoned cart subtotal amount' },
  { tag: '{cartItemsCount}', description: 'Number of items in abandoned cart' },
  { tag: '{cartUrl}', description: 'Direct link to customer cart page' },
  { tag: '{checkoutUrl}', description: 'Direct link to checkout page' },
  { tag: '{wishlistUrl}', description: 'Direct link to customer wishlist page' },
  { tag: '{discountCode}', description: 'Active auto-generated offer coupon code' },
  { tag: '{discountPercent}', description: 'Active offer percentage (e.g. 5% or 10%)' },
  { tag: '{discountCode5}', description: 'Auto-generated 5% OFF single-use coupon code' },
  { tag: '{discountCode10}', description: 'Auto-generated 10% OFF single-use coupon code' },
  { tag: '{shippingAddress}', description: 'Customer delivery address' },
  { tag: '{trackUrl}', description: 'Live order tracking URL' },
  { tag: '{invoiceUrl}', description: 'Permanent invoice URL (shortened via configured provider)' },
  { tag: '{accountUrl}', description: 'Customer account dashboard URL' },
  { tag: '{resetUrl}', description: 'Secure password reset link' },
  { tag: '{expiryTime}', description: 'Reset link expiry period (e.g. 1 hour)' },
  { tag: '{productName}', description: 'Product title / name' },
  { tag: '{productBrand}', description: 'Product brand' },
  { tag: '{productSku}', description: 'Product SKU code' },
  { tag: '{remainingStock}', description: 'Current stock count' },
  { tag: '{stockThreshold}', description: 'Low stock threshold limit' },
  { tag: '{inventoryUrl}', description: 'Admin inventory management URL' },
  { tag: '{carrierName}', description: 'Courier / Carrier service name' },
  { tag: '{trackingCode}', description: 'Consignment / Tracking ID' },
  { tag: '{storeName}', description: 'Store name' },
  { tag: '{storePhone}', description: 'Store helpline number' },
  { tag: '{storeEmail}', description: 'Store support email' },
  { tag: '{googleReviewUrl}', description: 'Direct Google My Business review link' },
  { tag: '{googleReviewShortUrl}', description: 'Tiny Google review link (/r) for SMS & WhatsApp' },
  { tag: '{year}', description: 'Current year' },
];

export const defaultNotificationTemplates: NotificationTemplates = {
  orderPlaced: {
    email: {
      subject: 'Order Confirmed: #{orderNumber} - {storeName}',
      body: 'Thank you for your order! Your purchase of {totalAmount} has been confirmed.\n\nWe are now preparing your items for dispatch. You can track your order status anytime using the link below.',
    },
    whatsapp: {
      body: '🛍️ *Order Confirmed: #{orderNumber}*\nHello *{customerName}*,\nThank you for shopping with *{storeName}*! Your order has been successfully placed.\n\n💵 *Total:* {totalAmount} ({paymentMethod})\n📍 *Address:* {shippingAddress}\n\n📦 *Items:*\n{itemsList}\n\n🔍 *Track Order:* {trackUrl}\n📞 *Helpline:* {storePhone}',
    },
    sms: {
      body: '{storeName}: Order #{orderNumber} confirmed! Total {totalAmount} ({paymentMethod}). Track: {trackUrl}',
    },
  },
  orderPending: {
    email: {
      subject: 'Order #{orderNumber} Pending Verification - {storeName}',
      body: 'Your order #{orderNumber} of {totalAmount} is currently pending payment confirmation or phone verification.\n\nOur customer care team is reviewing your details. Once confirmed, your parcel will be queued for immediate processing.',
    },
    whatsapp: {
      body: '⏳ *Order Pending: #{orderNumber}*\nHello *{customerName}*,\nYour order of *{totalAmount}* is currently pending verification.\n\nOur team is reviewing the payment and shipping details. We will notify you once verified.\n\n🔍 *Track Status:* {trackUrl}\n📞 *Questions? Call:* {storePhone}',
    },
    sms: {
      body: '{storeName}: Order #{orderNumber} is pending verification. Total: {totalAmount}. Track: {trackUrl}',
    },
  },
  orderProcessing: {
    email: {
      subject: 'Order #{orderNumber} is Being Processed - {storeName}',
      body: 'Great news! Your order #{orderNumber} has been verified and is now being picked and packed at our warehouse.\n\nOur team is preparing your package for courier handover.',
    },
    whatsapp: {
      body: '⚙️ *Order Processing: #{orderNumber}*\nHello *{customerName}*,\nYour order is now being processed and carefully packed at our warehouse!\n\n💵 *Total Payable:* {totalAmount} ({paymentMethod})\n📦 *Items:*\n{itemsList}\n\n🔍 *Track Status:* {trackUrl}\n📞 *Support:* {storePhone}',
    },
    sms: {
      body: '{storeName}: Order #{orderNumber} is now being processed and packed for delivery. Track: {trackUrl}',
    },
  },
  orderShipped: {
    email: {
      subject: 'Order #{orderNumber} Proceeded to Carrier / Shipped - {storeName}',
      body: 'Exciting news! Your order #{orderNumber} has proceeded to carrier and is on its way to you.\n\nCarrier: {carrierName}\nTracking Code: {trackingCode}\n\nClick below to track your live delivery.',
    },
    whatsapp: {
      body: '🚚 *Proceeded to Carrier: #{orderNumber}*\nHello *{customerName}*,\nYour package has been dispatched and handed over to courier!\n\n🚚 *Carrier:* {carrierName}\n🔖 *Tracking Code:* {trackingCode}\n📍 *Destination:* {shippingAddress}\n\n🔍 *Track Live Delivery:* {trackUrl}\n📞 *Helpline:* {storePhone}',
    },
    sms: {
      body: '{storeName}: Order #{orderNumber} handed over to courier ({carrierName}). Track parcel: {trackUrl}',
    },
  },
  orderDelivered: {
    email: {
      subject: 'Order Delivered: #{orderNumber} - {storeName}',
      body: 'Your order #{orderNumber} has been successfully delivered! We hope you love your new purchase.\n\nIf you have any questions or require warranty support, our team is always here to help.',
    },
    whatsapp: {
      body: '🎉 *Order Completed & Delivered: #{orderNumber}*\nHello *{customerName}*,\nYour order of *{totalAmount}* has been successfully delivered.\n\nThank you for shopping with *{storeName}*! If you need any warranty assistance, feel free to contact us.\n\n⭐ *Helpline:* {storePhone}',
    },
    sms: {
      body: '{storeName}: Order #{orderNumber} has been delivered. Thank you for shopping with us! Support: {storePhone}',
    },
  },
  orderCancelled: {
    email: {
      subject: 'Order Cancelled: #{orderNumber} - {storeName}',
      body: 'Your order #{orderNumber} for {totalAmount} has been cancelled.\n\nIf this was done by mistake or if you need help placing a replacement order, please contact our support team.',
    },
    whatsapp: {
      body: '❌ *Order Cancelled: #{orderNumber}*\nHello *{customerName}*,\nYour order #{orderNumber} for *{totalAmount}* has been cancelled.\n\nIf you need assistance or believe this was an error, please contact us at {storePhone} or {storeEmail}.',
    },
    sms: {
      body: '{storeName}: Order #{orderNumber} has been cancelled. Inquiries: {storePhone}',
    },
  },
  newAccount: {
    email: {
      subject: 'Welcome to {storeName}, {customerName}! 🎉',
      body: 'Hello {customerName},\n\nWelcome to {storeName}! We are thrilled to have you with us.\n\nYour customer account has been successfully created with email: {customerEmail}.\n\nYou can now browse thousands of authentic smart devices, manage your orders, earn club points, and access member-only promotions.\n\nAccess your account: {accountUrl}\n\nWarm regards,\n{storeName} Team',
    },
    whatsapp: {
      body: '🎉 *Welcome to {storeName}!* 👋\nHello *{customerName}*,\nYour customer account has been created successfully!\n\n📧 *Email:* {customerEmail}\n🌐 *Dashboard:* {accountUrl}\n\nEnjoy official warranty and express delivery across Bangladesh. Need help? Call: {storePhone}',
    },
    sms: {
      body: '{storeName}: Welcome {customerName}! Your account is ready ({customerEmail}). Explore official gadgets & deals: {accountUrl}',
    },
  },
  passwordReset: {
    email: {
      subject: 'Password Reset Request - {storeName}',
      body: 'Hello {customerName},\n\nWe received a request to reset your password for your account associated with {customerEmail}.\n\nClick the link below to set a new password:\n{resetUrl}\n\nFor your security, this password reset link will expire in {expiryTime}.\n\nIf you did not request this change, please ignore this email or contact our support team immediately.\n\nSecurity Team,\n{storeName}',
    },
    whatsapp: {
      body: '🔐 *Password Reset Request - {storeName}*\nHello *{customerName}*,\nA password reset was requested for your account ({customerEmail}).\n\n🔗 *Reset Link:* {resetUrl}\n⏳ *Expires In:* {expiryTime}\n\nIf you did not request this, please contact support immediately at {storePhone}.',
    },
    sms: {
      body: '{storeName}: Use this link to reset your account password: {resetUrl}. Valid for {expiryTime}. Never share this link.',
    },
  },
  lowStock: {
    email: {
      subject: '⚠️ Low Stock Alert: {productName} ({remainingStock} left) - {storeName}',
      body: 'Attention Admin,\n\nThis is an automated inventory warning from {storeName}.\n\nThe following product has reached or dropped below its low stock threshold:\n\n• Product: {productName}\n• Brand: {productBrand}\n• SKU: {productSku}\n• Remaining Quantity: {remainingStock} units\n• Alert Threshold: {stockThreshold} units\n\nPlease restock this item promptly to prevent order fulfillment delays.\n\nManage Inventory: {inventoryUrl}\n\nAutomated Inventory Monitor,\n{storeName}',
    },
    whatsapp: {
      body: '⚠️ *[Low Stock Alert - {storeName}]*\nProduct: *{productName}*\nBrand: {productBrand}\nSKU: {productSku}\n📦 *Stock Remaining:* *{remainingStock} units* (Threshold: {stockThreshold})\n\n🔗 *Manage Inventory:* {inventoryUrl}',
    },
    sms: {
      body: '{storeName} Alert: {productName} has only {remainingStock} units left (SKU: {productSku}). Restock now: {inventoryUrl}',
    },
  },
  abandonedCart: {
    email: {
      subject: 'You left items in your cart ({cartItemsCount} item) - Take {discountPercent} OFF at {storeName}!',
      body: 'Hello {customerName},\n\nYou left great gear waiting in your cart ({cartTotal}):\n{itemsList}\n\nUse your exclusive {discountPercent} OFF coupon code *{discountCode5}* at checkout before stock runs out!\n\n[button:Complete Checkout Now|{checkoutUrl}]\n[button:Review My Cart|{cartUrl}]',
      ctaLabel: 'Complete Order ({discountPercent} OFF)',
      ctaUrl: '{checkoutUrl}',
    },
    whatsapp: {
      body: '🛒 *Items Waiting in Your Cart - {storeName}*\nHello *{customerName}*,\nYou left these product(s) in your cart (*{cartTotal}*):\n{itemsList}\n\n🎁 Enjoy an exclusive *5% OFF* with code: *{discountCode5}* (or *10% OFF*: *{discountCode10}*)\n🔗 *Checkout Now:* {checkoutUrl}',
    },
    sms: {
      body: '{storeName}: Forgot something? Complete your cart ({cartTotal}) & get 5% OFF with code {discountCode5}. Checkout: {checkoutUrl}',
    },
  },
  wishlistReminder: {
    email: {
      subject: 'Your saved wishlist items are ready - Claim {discountPercent} OFF at {storeName}',
      body: 'Hello {customerName},\n\nItems in your wishlist are in high demand right now:\n{itemsList}\n\nApply code *{discountCode10}* at checkout for an exclusive {discountPercent} discount.\n\n[button:Shop My Wishlist|{wishlistUrl}]',
      ctaLabel: 'View My Wishlist',
      ctaUrl: '{wishlistUrl}',
    },
    whatsapp: {
      body: '❤️ *Wishlist Reminder - {storeName}*\nHello *{customerName}*,\nYour saved wishlist items are selling fast:\n{itemsList}\n\n🎁 Use code *{discountCode10}* for *10% OFF*!\n🔗 *Open Wishlist:* {wishlistUrl}',
    },
    sms: {
      body: '{storeName}: Your wishlist item(s) are waiting! Use code {discountCode10} for 10% OFF: {wishlistUrl}',
    },
  },
};

export interface EmailProductItem {
  name: string;
  quantity: number;
  price?: number;
  image?: string;
}

export const EMAIL_ITEMS_PLACEHOLDER = '[[__EMAIL_ITEMS_LIST__]]';

export interface EmailButtonToken {
  label: string;
  url: string;
}

export function resolveEmailImageUrl(rawUrl: string | undefined, rootUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  let resolved = trimmed;
  if (!/^https?:\/\//i.test(trimmed) && !/^data:image\//i.test(trimmed)) {
    const cleanRoot = String(rootUrl || '').replace(/\/+$/, '');
    if (trimmed.startsWith('/')) {
      resolved = cleanRoot ? `${cleanRoot}${trimmed}` : trimmed;
    } else {
      resolved = cleanRoot ? `${cleanRoot}/${trimmed.replace(/^\/+/, '')}` : trimmed;
    }
  }
  // Gmail's image proxy corrupts transparent WebP/AVIF alpha channels into black blocks.
  // Request a white-flattened PNG from our R2 proxy for crisp rendering across all email clients.
  if (
    resolved.includes('/api/r2/proxy?') &&
    !/[?&]format=/i.test(resolved) &&
    !/\.svg(\b|%2e)/i.test(resolved)
  ) {
    resolved += '&format=png';
  }
  return resolved;
}

export function renderEmailProductItemsHtml(
  items: EmailProductItem[],
  rootUrl: string
): string {
  if (!items || items.length === 0) return '';

  const rows = items.map((item, idx) => {
    const safeName = escapeHtml(item.name || 'Product');
    const qty = Math.max(1, Number(item.quantity || 1));
    const imageUrl = resolveEmailImageUrl(item.image, rootUrl);
    const imgBlock = imageUrl
      ? `<div style="margin: 0 auto 8px; text-align: center;"><img src="${escapeHtml(imageUrl)}" alt="${safeName}" width="120" height="120" style="display: inline-block; width: 120px; height: 120px; object-fit: contain; border-radius: 10px; border: 1px solid #e2e8f0; background-color: #ffffff; padding: 6px;" /></div>`
      : '';
    return `<div style="margin: 0 auto 18px; text-align: center;">${imgBlock}<p style="margin: 0; font-size: 14px; line-height: 1.5; color: #0f172a; text-align: center;">${idx + 1}. <strong style="font-weight: 700;">${safeName}</strong> x ${qty}</p></div>`;
  });

  return `<div style="margin: 18px 0; text-align: center;">${rows.join('')}</div>`;
}

function linkifyEscapedText(raw: string): string {
  const escaped = escapeHtml(raw);
  return escaped.replace(
    /(https?:\/\/[^\s<>"')]+)/gi,
    (url) =>
      `<a href="${url}" target="_blank" rel="noopener noreferrer" style="color: #4f46e5; text-decoration: underline; word-break: break-all;">${url}</a>`
  );
}

export function sanitizeEmailButtonUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
    return trimmed;
  }
  return '#';
}

export function parseEmailButtonsAndText(content: string): {
  lines: Array<
    | { type: 'text'; text: string }
    | { type: 'button'; button: EmailButtonToken }
    | { type: 'items_list' }
  >;
} {
  const rows = String(content || '').split(/\r?\n/);
  const lines: Array<
    | { type: 'text'; text: string }
    | { type: 'button'; button: EmailButtonToken }
    | { type: 'items_list' }
  > = [];
  const btnRe = /^\[button:([^|\]]+)\|([^\]]+)\]$/i;

  for (const row of rows) {
    const trimmed = row.trim();
    const m = trimmed.match(btnRe);
    if (m) {
      lines.push({
        type: 'button',
        button: { label: m[1].trim(), url: sanitizeEmailButtonUrl(m[2].trim()) },
      });
    } else if (trimmed === EMAIL_ITEMS_PLACEHOLDER || trimmed === '{itemsList}') {
      lines.push({ type: 'items_list' });
    } else if (row.includes(EMAIL_ITEMS_PLACEHOLDER)) {
      const parts = row.split(EMAIL_ITEMS_PLACEHOLDER);
      parts.forEach((part, idx) => {
        if (part.trim()) {
          lines.push({ type: 'text', text: part });
        }
        if (idx < parts.length - 1) {
          lines.push({ type: 'items_list' });
        }
      });
    } else {
      lines.push({ type: 'text', text: row });
    }
  }
  return { lines };
}

export function renderTemplate(template: string, vars: Record<string, string>): string {
  if (!template) return '';
  return template.replace(/\{(\w+)\}/g, (match, key) => {
    return vars[key] !== undefined ? vars[key] : match;
  });
}

/**
 * Resolves the root site domain/URL dynamically:
 * 1. In browser environment: uses window.location.origin (e.g. http://localhost:3000 or production domain)
 * 2. In server environment: uses canonicalUrl/siteUrl from General Settings
 * 3. Fallback: NEXT_PUBLIC_APP_URL / APP_URL / VERCEL_URL or default project domain
 */
export function getRootSiteUrl(storeSettings?: any): string {
  // 1. Browser client-side: directly read active window origin
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }

  // 2. Explicitly configured canonicalUrl or siteUrl in storeSettings
  const configured = storeSettings?.canonicalUrl || storeSettings?.siteUrl;
  if (configured && typeof configured === 'string' && configured.trim()) {
    let clean = configured.trim();
    if (!/^https?:\/\//i.test(clean)) {
      clean = `https://${clean}`;
    }
    return clean.replace(/\/+$/, '');
  }

  // 3. Environment variables
  const envUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '');
  if (envUrl && typeof envUrl === 'string' && envUrl.trim()) {
    let clean = envUrl.trim();
    if (!/^https?:\/\//i.test(clean)) {
      clean = `https://${clean}`;
    }
    return clean.replace(/\/+$/, '');
  }

  // 4. Default fallback
  return 'https://emotionview.com.bd';
}

const SAMPLE_PREVIEW_SVG_WATCH =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><rect width="120" height="120" rx="14" fill="#f1f5f9"/><rect x="44" y="16" width="32" height="18" rx="4" fill="#64748b"/><rect x="44" y="86" width="32" height="18" rx="4" fill="#64748b"/><rect x="30" y="30" width="60" height="60" rx="14" fill="#0f172a"/><rect x="36" y="36" width="48" height="48" rx="10" fill="#7c3aed" opacity="0.9"/><text x="60" y="65" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" font-weight="700" fill="#ffffff">10:09</text></svg>`
  );

const SAMPLE_PREVIEW_SVG_AUDIO =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><rect width="120" height="120" rx="14" fill="#f1f5f9"/><circle cx="42" cy="46" r="14" fill="#1e293b"/><circle cx="78" cy="46" r="14" fill="#1e293b"/><rect x="38" y="56" width="8" height="32" rx="4" fill="#64748b"/><rect x="74" y="56" width="8" height="32" rx="4" fill="#64748b"/><circle cx="42" cy="46" r="5" fill="#7c3aed"/><circle cx="78" cy="46" r="5" fill="#7c3aed"/></svg>`
  );

export function getSampleEmailItems(): EmailProductItem[] {
  return [
    {
      name: 'Kospet Tank T2 Smartwatch',
      quantity: 1,
      price: 3450,
      image: SAMPLE_PREVIEW_SVG_WATCH,
    },
    {
      name: 'Oraimo Halo Airy Type-C',
      quantity: 1,
      price: 1400,
      image: SAMPLE_PREVIEW_SVG_AUDIO,
    },
  ];
}

export function getSampleTemplateVariables(storeSettings?: any): Record<string, string> {
  const storeName = storeSettings?.storeName || storeSettings?.companyName || 'Online Store';
  const storePhone = storeSettings?.phone || '09677460460';
  const storeEmail = storeSettings?.email || 'orders@motionview.com.bd';
  const rootUrl = getRootSiteUrl(storeSettings);

  return {
    customerName: 'Tanvir Ahmed',
    customerEmail: 'tanvir.ahmed@example.com',
    orderNumber: 'MV-10294',
    orderStatus: 'Processing',
    totalAmount: '৳4,850',
    paymentMethod: 'bKash Online',
    itemsList: '• Kospet Tank T2 Smartwatch (x1)\n• Oraimo Halo Airy Type-C (x1)',
    itemsCount: '2',
    shippingAddress: 'House 14, Road 5, Dhanmondi, Dhaka-1205',
    customerPhone: '+8801851046320',
    trackUrl: `${rootUrl}/track-order?orderId=MV-10294`,
    cartUrl: `${rootUrl}/cart`,
    checkoutUrl: `${rootUrl}/checkout`,
    wishlistUrl: `${rootUrl}/wishlist`,
    cartTotal: '৳4,850',
    cartItemsCount: '2',
    discountCode: 'SAVE5-A8F2K',
    discountPercent: '5%',
    discountCode5: 'SAVE5-A8F2K',
    discountCode10: 'SAVE10-K9M4Q',
    accountUrl: `${rootUrl}/account`,
    resetUrl: `${rootUrl}/auth/reset-password?token=sample_reset_token_8a92b`,
    expiryTime: '1 Hour',
    productName: 'Anker Nano USB-C Hub 7-in-1 (4K HDMI)',
    productBrand: 'Anker',
    productSku: 'ANKE-ANU',
    remainingStock: '3',
    stockThreshold: '5',
    inventoryUrl: `${rootUrl}/admin/inventory`,
    carrierName: 'Steadfast Courier',
    trackingCode: 'ST-98765432',
    storeName,
    storePhone,
    storeEmail,
    storeLogo: resolveEmailImageUrl(storeSettings?.logo || storeSettings?.logoUrl, rootUrl),
    year: String(new Date().getFullYear()),
  };
}

export function buildNotificationVariables(order: Order, storeSettings?: any): Record<string, string> {
  const orderNum = order.orderNumber || order.id || 'N/A';
  const customerName = order.customerName || 'Valued Customer';
  const total = `৳${(order.total || 0).toLocaleString()}`;
  const itemsText = order.items?.map(i => `• ${i.name} (x${i.quantity})`).join('\n') || 'Items';
  const itemsCount = String(order.items?.reduce((acc, i) => acc + (i.quantity || 1), 0) || order.items?.length || 1);
  const rootUrl = getRootSiteUrl(storeSettings);
  const trackUrl = `${rootUrl}/track-order?orderId=${encodeURIComponent(orderNum)}`;
  const existingShortInvoice = String((order as any).shortInvoiceLink || '').trim();
  const invoiceUrl = /^https?:\/\//i.test(existingShortInvoice)
    ? existingShortInvoice
    : order.id
      ? `${rootUrl}/invoice/${encodeURIComponent(String(order.id))}`
      : (order as any).shortInvoiceCode
        ? `${rootUrl}/i/${encodeURIComponent(String((order as any).shortInvoiceCode))}`
        : '';
  const accountUrl = `${rootUrl}/account`;
  const resetUrl = (order as any).resetUrl || `${rootUrl}/auth/reset-password?token=${encodeURIComponent((order as any).resetToken || '')}`;
  const inventoryUrl = `${rootUrl}/admin/inventory`;

  const street = order.shippingAddress?.street || '';
  const city = order.shippingAddress?.city || '';
  const fullAddress = [street, city].filter(Boolean).join(', ') || 'Customer Address';

  const carrier = (order as any).carrier || (order as any).courierName || 'Courier Service';
  const tracking = (order as any).trackingCode || (order as any).consignmentId || orderNum;

  const storeName = storeSettings?.storeName || storeSettings?.companyName || 'Online Store';
  const storePhone = storeSettings?.phone || '09677460460';
  const storeEmail = storeSettings?.email || 'orders@motionview.com.bd';

  return {
    customerName,
    customerEmail: order.customerEmail || '',
    orderNumber: orderNum,
    orderStatus: String(order.status || 'Updated'),
    totalAmount: total,
    paymentMethod: (order.paymentMethod || 'COD').toUpperCase(),
    itemsList: itemsText,
    itemsCount,
    shippingAddress: fullAddress,
    customerPhone: order.shippingAddress?.phone || '',
    trackUrl,
    invoiceUrl,
    accountUrl,
    resetUrl,
    expiryTime: (order as any).expiryTime || '1 Hour',
    inventoryUrl,
    carrierName: carrier,
    trackingCode: tracking,
    storeName,
    storePhone,
    storeEmail,
    storeLogo: resolveEmailImageUrl(storeSettings?.logo || storeSettings?.logoUrl, rootUrl),
    year: String(new Date().getFullYear()),
  };
}

export function wrapEmailInBrandedTemplate(
  subject: string,
  bodyContent: string,
  vars: Record<string, string>,
  items?: EmailProductItem[]
): string {
  // If the body already looks like a full HTML document, return as is
  if (/<!DOCTYPE\s+html/i.test(bodyContent) || /<html[\s>]/i.test(bodyContent)) {
    return bodyContent;
  }

  const rootUrl = getRootSiteUrl(
    vars.canonicalUrl ? { canonicalUrl: vars.canonicalUrl } : undefined
  );
  const hasStructuredItems = Array.isArray(items) && items.length > 0;
  const itemsHtml = hasStructuredItems ? renderEmailProductItemsHtml(items!, rootUrl) : '';

  // Convert plain text newlines, [button:Label|URL] markers, and product list placeholders to safe HTML
  let formattedBody = bodyContent;
  if (!/<[a-z][\s\S]*>/i.test(bodyContent)) {
    const parsed = parseEmailButtonsAndText(bodyContent);
    const htmlChunks: string[] = [];
    for (const entry of parsed.lines) {
      if (entry.type === 'button') {
        const href = escapeHtml(entry.button.url);
        const label = escapeHtml(entry.button.label);
        htmlChunks.push(
          `<div style="margin: 14px 0; text-align: center;"><a href="${href}" target="_blank" rel="noopener noreferrer" style="display: inline-block; background: linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%); color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 700; padding: 12px 26px; border-radius: 10px;">${label}</a></div>`
        );
      } else if (entry.type === 'items_list') {
        if (itemsHtml) {
          htmlChunks.push(itemsHtml);
        } else if (vars.itemsList) {
          htmlChunks.push(
            `<p style="margin: 0 0 10px; line-height: 1.6; white-space: pre-line;">${escapeHtml(vars.itemsList)}</p>`
          );
        }
      } else if (entry.text.trim() === '') {
        htmlChunks.push('<div style="height: 8px;"></div>');
      } else {
        htmlChunks.push(`<p style="margin: 0 0 10px; line-height: 1.6;">${linkifyEscapedText(entry.text)}</p>`);
      }
    }
    formattedBody = htmlChunks.join('');
  } else if (itemsHtml && formattedBody.includes(EMAIL_ITEMS_PLACEHOLDER)) {
    formattedBody = formattedBody.split(EMAIL_ITEMS_PLACEHOLDER).join(itemsHtml);
  }

  const storeName = escapeHtml(vars.storeName || 'Online Store');
  const storePhone = escapeHtml(vars.storePhone || '09677460460');
  const storeEmail = escapeHtml(vars.storeEmail || 'orders@motionview.com.bd');
  const storeLogo = resolveEmailImageUrl(vars.storeLogo || '/logo.png', rootUrl);
  const trackUrl = escapeHtml(vars.trackUrl || '#');
  const orderNumber = escapeHtml(vars.orderNumber || '');
  const totalAmount = escapeHtml(vars.totalAmount || '');
  const paymentMethod = escapeHtml(vars.paymentMethod || 'COD');
  const googleReviewUrl = String(vars.googleReviewShortUrl || vars.googleReviewUrl || '').trim();
  const googleReviewQrUrl = resolveEmailImageUrl(vars.googleReviewQrUrl || '', rootUrl);
  const googleReviewMessage = String(
    vars.googleReviewMessage ||
      'Loved our service? Please share your satisfaction review on Google My Business! Your feedback helps us improve our services.'
  ).trim();
  const showReviewSection = Boolean(googleReviewUrl || googleReviewQrUrl);

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${escapeHtml(subject)}</title>
    </head>
    <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b;">
      <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
        <!-- Header -->
        <div style="background: linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%); padding: 32px 24px; text-align: center; color: white;">
          ${storeLogo ? `<div style="margin: 0 auto 12px; text-align: center;"><img src="${escapeHtml(storeLogo)}" alt="${storeName}" style="display: inline-block; max-height: 44px; max-width: 180px; width: auto; height: auto; object-fit: contain; background-color: #ffffff; border-radius: 10px; padding: 6px 12px;" /></div>` : ''}
          <h1 style="margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px;">${storeName}</h1>
          <p style="margin: 8px 0 0; font-size: 14px; opacity: 0.9;">Official Notification</p>
        </div>

        <!-- Main Content -->
        <div style="padding: 32px 24px;">
          <h2 style="font-size: 20px; font-weight: 700; margin: 0 0 16px; color: #0f172a;">${escapeHtml(subject)}</h2>
          <div style="font-size: 14px; line-height: 1.6; color: #475569; margin: 0 0 24px;">
            ${formattedBody}
          </div>

          <!-- Order Summary Card -->
          ${orderNumber ? `
          <div style="background: #f1f5f9; border-radius: 12px; padding: 16px; margin-bottom: 24px;">
            <table style="width: 100%; font-size: 13px; border-collapse: collapse;">
              <tr><td style="color: #64748b; padding-bottom: 6px;">Order Number:</td><td style="font-weight: 700; text-align: right; color: #0f172a;">#${orderNumber}</td></tr>
              <tr><td style="color: #64748b; padding-bottom: 6px;">Payment Method:</td><td style="font-weight: 700; text-align: right; color: #0f172a; text-transform: uppercase;">${paymentMethod}</td></tr>
              ${totalAmount ? `<tr><td style="color: #64748b; padding-bottom: 6px;">Total Payable:</td><td style="font-weight: 800; font-size: 15px; text-align: right; color: #7c3aed;">${totalAmount}</td></tr>` : ''}
              ${vars.invoiceUrl ? `<tr><td style="color: #64748b; padding-top: 6px;">Invoice Link:</td><td style="font-weight: 700; text-align: right; padding-top: 6px;"><a href="${escapeHtml(vars.invoiceUrl)}" target="_blank" rel="noopener noreferrer" style="color: #4f46e5; text-decoration: underline;">${escapeHtml(vars.invoiceUrl)}</a></td></tr>` : ''}
            </table>
          </div>
          ` : ''}

          <!-- Action Button -->
          ${/\[button:[^|\]]+\|[^\]]+\]/i.test(bodyContent) ? '' : orderNumber && vars.trackUrl ? `
          <div style="text-align: center; margin: 28px 0 16px;">
            <a href="${trackUrl}" style="display: inline-block; background: #7c3aed; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 700; padding: 12px 28px; border-radius: 10px;">
              Track Order Live
            </a>
          </div>
          ` : vars.cartUrl && !orderNumber && !vars.remainingStock ? `
          <div style="text-align: center; margin: 28px 0 16px;">
            <a href="${escapeHtml(vars.checkoutUrl || vars.cartUrl)}" style="display: inline-block; background: #7c3aed; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 700; padding: 12px 28px; border-radius: 10px;">
              Complete Checkout Now
            </a>
          </div>
          ` : vars.wishlistUrl && !orderNumber && !vars.remainingStock ? `
          <div style="text-align: center; margin: 28px 0 16px;">
            <a href="${escapeHtml(vars.wishlistUrl)}" style="display: inline-block; background: #7c3aed; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 700; padding: 12px 28px; border-radius: 10px;">
              View My Wishlist
            </a>
          </div>
          ` : vars.accountUrl && !orderNumber && !vars.remainingStock ? `
          <div style="text-align: center; margin: 28px 0 16px;">
            <a href="${escapeHtml(vars.accountUrl)}" style="display: inline-block; background: #7c3aed; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 700; padding: 12px 28px; border-radius: 10px;">
              Access My Account
            </a>
          </div>
          ` : vars.resetUrl && !orderNumber ? `
          <div style="text-align: center; margin: 28px 0 16px;">
            <a href="${escapeHtml(vars.resetUrl)}" style="display: inline-block; background: #7c3aed; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 700; padding: 12px 28px; border-radius: 10px;">
              Reset Password
            </a>
          </div>
          ` : vars.inventoryUrl && !orderNumber ? `
          <div style="text-align: center; margin: 28px 0 16px;">
            <a href="${escapeHtml(vars.inventoryUrl)}" style="display: inline-block; background: #e11d48; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 700; padding: 12px 28px; border-radius: 10px;">
              Manage Inventory
            </a>
          </div>
          ` : ''}
        </div>

        <!-- Google Reviews Section -->
        ${showReviewSection ? `
        <div style="margin: 0 24px 24px; padding: 18px 20px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 12px; text-align: center;">
          <p style="margin: 0 0 6px; font-size: 14px; font-weight: 800; color: #92400e;">&#11088; Rate Your Experience on Google</p>
          <p style="margin: 0 0 12px; font-size: 12px; line-height: 1.5; color: #78350f;">${escapeHtml(googleReviewMessage)}</p>
          ${googleReviewQrUrl ? `<div style="margin: 0 auto 12px; text-align: center;"><a href="${escapeHtml(googleReviewUrl || '#')}" target="_blank" rel="noopener noreferrer"><img src="${escapeHtml(googleReviewQrUrl)}" alt="Google Reviews QR Code" width="110" height="110" style="display: inline-block; width: 110px; height: 110px; object-fit: contain; border-radius: 10px; border: 1px solid #fcd34d; background: #ffffff; padding: 6px;" /></a></div>` : ''}
          ${googleReviewUrl ? `<a href="${escapeHtml(googleReviewUrl)}" target="_blank" rel="noopener noreferrer" style="display: inline-block; background: #f59e0b; color: #ffffff; text-decoration: none; font-size: 12px; font-weight: 700; padding: 9px 20px; border-radius: 8px;">Leave a Google Review</a>` : ''}
        </div>
        ` : ''}

        <!-- Footer -->
        <div style="background: #f8fafc; padding: 20px 24px; text-align: center; border-top: 1px solid #e2e8f0; font-size: 12px; color: #94a3b8; line-height: 1.6;">
          ${storeLogo ? `<div style="margin: 0 auto 10px; text-align: center;"><img src="${escapeHtml(storeLogo)}" alt="${storeName}" style="display: inline-block; max-height: 36px; max-width: 160px; width: auto; height: auto; object-fit: contain;" /></div>` : ''}
          <div>${storeName} - Helpline: ${storePhone}</div>
          <div>Support: ${storeEmail}</div>
        </div>
      </div>
    </body>
    </html>
  `;
}
