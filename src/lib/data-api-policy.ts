import 'server-only';
import { encryptSettingsPayload, maskAdminSettingsDoc } from '@/lib/crypto';
import { stripPublicProductSecrets } from '@/lib/security';

export const COLLECTION_NAME_RE = /^[a-z0-9_-]{2,64}$/i;

export const SITEMAP_COLLECTIONS = new Set(['products', 'categories', 'brands', 'pages']);

export const PUBLIC_COLLECTION_READS = new Set([
  'products',
  'categories',
  'brands',
  'attributes',
  'outlets',
  'public_content',
  'pages',
  'reviews',
  'product_questions',
]);

export const PUBLIC_SETTINGS_IDS = new Set(['general', 'topbar', 'tracking']);

export const PUBLIC_ADMIN_SETTINGS_IDS = new Set([
  'currency',
  'shipping',
  'invoice',
  'tax',
  'cod_payment',
  'bkash_payment',
  'sslcommerz_payment',
  'stripe_payment',
  'paypal_payment',
]);

export const SELF_SCOPED_COLLECTIONS = new Set(['staffs', 'users', 'customers', 'wishlists', 'orders']);

const PUBLIC_GENERAL_FIELDS = new Set([
  '_id',
  'id',
  'storeName',
  'companyName',
  'storeTagline',
  'storeDescription',
  'logo',
  'logoWidth',
  'logoHeight',
  'favicon',
  'pwaAppName',
  'pwaShortName',
  'pwaLogo',
  'address',
  'phone',
  'email',
  'browserTitle',
  'titleSeparator',
  'seoDescription',
  'seoKeywords',
  'canonicalUrl',
  'robotsIndex',
  'ogImage',
  'sitemapEnabled',
  'sitemapUrl',
  'permalinkProductStructure',
  'permalinkCategoryStructure',
  'trailingSlash',
  'captchaEnabled',
  'captchaProvider',
  'captchaSiteKey',
  'captchaOnLogin',
  'captchaOnRegister',
  'captchaOnCheckout',
  'googleLoginEnabled',
  'googleClientId',
  'facebookLoginEnabled',
  'facebookAppId',
  'maintenanceMode',
  'maintenanceTitle',
  'maintenanceMessage',
  'maintenanceEstimatedTime',
  'maintenanceAllowAdminAccess',
  'tawkEnabled',
  'tawkChatUrl',
  'liveChatProvider',
  'whatsappChatUrl',
  'defaultLanguage',
  'defaultTheme',
]);

const PUBLIC_INVOICE_FIELDS = new Set([
  '_id',
  'id',
  'templateStyle',
  'posTemplateStyle',
  'storeName',
  'storeLogoUrl',
  'companyAddress',
  'companyPhone',
  'companyEmail',
  'companyWebsite',
  'taxOrBinNumber',
  'invoicePrefix',
  'accentColor',
  'showQrCode',
  'showCustomerPhone',
  'showProductThumbnails',
  'showAuthorizedSignature',
  'authorizedSignatureTitle',
  'footerNotes',
  'termsAndConditions',
  'googleReviewUrl',
  'googleReviewQrUrl',
  'showGoogleReviewQr',
  'googleReviewMessage',
]);

export function rewriteR2Value(item: any): any {
  if (typeof item === 'string' && item.includes('.r2.cloudflarestorage.com')) {
    try {
      const urlObj = new URL(item);
      const parts = urlObj.pathname.split('/').filter(Boolean);
      if (urlObj.hostname.split('.').length <= 4) {
        parts.shift();
      }
      const fileKey = decodeURIComponent(parts.join('/'));
      return `/api/r2/proxy?key=${encodeURIComponent(fileKey)}`;
    } catch {
      return item;
    }
  }
  if (Array.isArray(item)) return item.map(rewriteR2Value);
  if (item && typeof item === 'object') {
    const out: Record<string, any> = {};
    for (const k of Object.keys(item)) {
      out[k] = rewriteR2Value(item[k]);
    }
    return out;
  }
  return item;
}

function normalizeId(doc: any): any {
  if (!doc || typeof doc !== 'object') return doc;
  const clone = { ...doc };
  if (clone._id) {
    const idStr =
      typeof clone._id.toString === 'function' && clone._id.toString() !== '[object Object]'
        ? clone._id.toString()
        : clone._id.buffer
        ? Object.values(clone._id.buffer)
            .map((b: any) => Number(b).toString(16).padStart(2, '0'))
            .join('')
        : String(clone._id);
    clone._id = idStr;
    if (!clone.id) clone.id = idStr;
  }
  return clone;
}

export function sanitizeDocForResponse(collection: string, rawDoc: any, isAdmin: boolean): any {
  if (!rawDoc) return rawDoc;
  const doc = rewriteR2Value(normalizeId(rawDoc));
  const docId = String(doc._id || doc.id || '');

  if (isAdmin) {
    if (collection === 'settings' || collection === 'admin_settings') {
      return maskAdminSettingsDoc(collection, docId, doc);
    }
    return doc;
  }

  // Public product sanitization: never expose paid digital product downloadUrl/notes
  if (collection === 'products') {
    return stripPublicProductSecrets(doc);
  }

  // Public general settings: strict allowlist only (never AI keys, OAuth secrets, captcha secret, internal email)
  if (collection === 'settings' && docId === 'general') {
    const clean: Record<string, any> = {};
    for (const k of Object.keys(doc)) {
      if (PUBLIC_GENERAL_FIELDS.has(k)) {
        clean[k] = doc[k];
      }
    }
    return clean;
  }

  // Public admin_settings: strictly scoped per document ID
  if (collection === 'admin_settings') {
    if (docId.endsWith('_payment')) {
      return {
        _id: docId,
        id: docId,
        isEnabled: Boolean(doc.isEnabled),
      };
    }
    if (docId === 'currency') {
      return { _id: 'currency', id: 'currency', currency: doc.currency || 'BDT' };
    }
    if (docId === 'shipping') {
      return {
        _id: 'shipping',
        id: 'shipping',
        methods: Array.isArray(doc.methods) ? doc.methods : [],
        ...(doc.deliveryServices ? { deliveryServices: doc.deliveryServices } : {}),
      };
    }
    if (docId === 'invoice') {
      const clean: Record<string, any> = {};
      for (const k of Object.keys(doc)) {
        if (PUBLIC_INVOICE_FIELDS.has(k)) {
          clean[k] = doc[k];
        }
      }
      return clean;
    }
    return null;
  }

  return doc;
}

function isSafePrimitive(val: unknown): boolean {
  if (val === null || typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return true;
  }
  if (Array.isArray(val)) {
    return val.length <= 50 && val.every((item) => isSafePrimitive(item));
  }
  return false;
}

export function buildSafeMongoFilter(rawFilters: string | null): Record<string, any> {
  const filter: Record<string, any> = {};
  if (!rawFilters) return filter;
  try {
    const parsed = JSON.parse(rawFilters);
    if (!Array.isArray(parsed) || parsed.length > 20) return filter;
    for (const f of parsed) {
      if (!f || typeof f.field !== 'string') continue;
      const field = f.field.trim();
      // Reject operator injection ($where, $or, $expr), prototype pollution, or malformed paths
      if (
        field.startsWith('$') ||
        field.includes('__proto__') ||
        field.includes('constructor') ||
        field.includes('prototype') ||
        !/^[a-zA-Z0-9_.]{1,64}$/.test(field)
      ) {
        continue;
      }
      if (!isSafePrimitive(f.value)) continue;

      switch (f.op) {
        case '==': filter[field] = f.value; break;
        case '!=': filter[field] = { $ne: f.value }; break;
        case '>': filter[field] = { $gt: f.value }; break;
        case '>=': filter[field] = { $gte: f.value }; break;
        case '<': filter[field] = { $lt: f.value }; break;
        case '<=': filter[field] = { $lte: f.value }; break;
        case 'in':
          if (Array.isArray(f.value)) filter[field] = { $in: f.value };
          break;
        case 'array-contains':
          filter[field] = { $in: [f.value] };
          break;
        case 'not-in':
          if (Array.isArray(f.value)) filter[field] = { $nin: f.value };
          break;
        default:
          filter[field] = f.value;
      }
    }
  } catch {}
  return filter;
}

export function sanitizeCustomerSelfUpdate(
  incoming: Record<string, any>,
  userUid: string,
  userEmail: string | undefined,
  existing: Record<string, any> | null
): Record<string, any> {
  const safe: Record<string, any> = {};

  if (typeof incoming.name === 'string') safe.name = incoming.name.trim().slice(0, 120);
  if (typeof incoming.email === 'string') safe.email = incoming.email.trim().slice(0, 200);
  else if (!existing && userEmail) safe.email = userEmail;

  if (typeof incoming.mobileNumber === 'string') safe.mobileNumber = incoming.mobileNumber.trim().slice(0, 40);
  if (typeof incoming.avatar === 'string') safe.avatar = incoming.avatar.trim().slice(0, 500);
  if (typeof incoming.lastLogin === 'string') safe.lastLogin = incoming.lastLogin;

  if (incoming.shippingAddress && typeof incoming.shippingAddress === 'object' && !Array.isArray(incoming.shippingAddress)) {
    const addr = incoming.shippingAddress;
    safe.shippingAddress = {
      ...(typeof addr.fullName === 'string' ? { fullName: addr.fullName.trim().slice(0, 120) } : {}),
      ...(typeof addr.firstName === 'string' ? { firstName: addr.firstName.trim().slice(0, 80) } : {}),
      ...(typeof addr.lastName === 'string' ? { lastName: addr.lastName.trim().slice(0, 80) } : {}),
      ...(typeof addr.mobileNumber === 'string' ? { mobileNumber: addr.mobileNumber.trim().slice(0, 40) } : {}),
      ...(typeof addr.street === 'string' ? { street: addr.street.trim().slice(0, 300) } : {}),
      ...(typeof addr.upazila === 'string' ? { upazila: addr.upazila.trim().slice(0, 80) } : {}),
      ...(typeof addr.city === 'string' ? { city: addr.city.trim().slice(0, 100) } : {}),
      ...(typeof addr.state === 'string' ? { state: addr.state.trim().slice(0, 100) } : {}),
      ...(typeof addr.zipCode === 'string' ? { zipCode: addr.zipCode.trim().slice(0, 30) } : {}),
      ...(typeof addr.country === 'string' ? { country: addr.country.trim().slice(0, 100) } : {}),
      ...(addr.addressType === 'office' || addr.addressType === 'home' ? { addressType: addr.addressType } : {}),
    };
  }

  // Only allow default initial role/points/status when creating a new customer doc (never elevate or tamper points!)
  if (!existing) {
    safe._id = userUid;
    safe.uid = userUid;
    safe.role = 'Customer';
    safe.status = 'Active';
    safe.points = 0;
    safe.registeredDate = new Date().toISOString();
  }

  return safe;
}

export function sanitizeReviewWrite(incoming: Record<string, any>, userUid: string): Record<string, any> {
  const numRating = Math.min(5, Math.max(1, Math.round(Number(incoming.rating) || 5)));
  return {
    productId: String(incoming.productId || '').trim().slice(0, 100),
    userId: userUid,
    author: String(incoming.author || 'Customer').trim().slice(0, 100),
    avatar: typeof incoming.avatar === 'string' ? incoming.avatar.trim().slice(0, 500) : '',
    rating: numRating,
    title: typeof incoming.title === 'string' ? incoming.title.trim().slice(0, 150) : '',
    comment: String(incoming.comment || '').trim().slice(0, 2000),
    date: new Date().toISOString(),
    status: 'pending',
  };
}

export function sanitizeProductQuestionWrite(incoming: Record<string, any>, userUid: string): Record<string, any> {
  return {
    productId: String(incoming.productId || '').trim().slice(0, 100),
    userId: userUid,
    author: String(incoming.author || 'Customer').trim().slice(0, 100),
    avatar: typeof incoming.avatar === 'string' ? incoming.avatar.trim().slice(0, 500) : '',
    question: String(incoming.question || '').trim().slice(0, 2000),
    date: new Date().toISOString(),
    status: 'unanswered',
  };
}

export function prepareAdminWriteData(
  collection: string,
  docId: string,
  body: Record<string, any>,
  existing?: Record<string, any> | null
): Record<string, any> {
  if (collection === 'settings' || collection === 'admin_settings') {
    return encryptSettingsPayload(collection, docId, body, existing);
  }
  return body;
}
