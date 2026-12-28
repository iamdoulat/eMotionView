// Server-side credential encryption utilities.
// Uses standard 'crypto' module which resolves cleanly in Node runtime and
// fallbacks to empty/stub in client bundler environments.
import crypto from 'crypto';

const ENC_PREFIX = 'enc:v1:';
const MASK_MARKER = '••••';

function getMasterKey(): Buffer {
  const explicitKey = process.env.CREDENTIALS_ENCRYPTION_KEY || process.env.ENCRYPTION_KEY;
  if (explicitKey && explicitKey.trim()) {
    const trimmed = explicitKey.trim();
    if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
      return Buffer.from(trimmed, 'hex');
    }
    try {
      const b64 = Buffer.from(trimmed, 'base64');
      if (b64.length === 32) return b64;
    } catch {}
    return crypto.createHash('sha256').update(trimmed).digest();
  }

  // Deterministic server-derived key from private Firebase Admin key + project context
  const fallbackSeed =
    process.env.FIREBASE_SERVICE_ACCOUNT_KEY ||
    process.env.MONGODB_URI ||
    `emotionview-local-dev-key-${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'default'}`;

  return Buffer.from(
    crypto.hkdfSync(
      'sha256',
      Buffer.from(fallbackSeed, 'utf-8'),
      Buffer.from('eMotionView-credentials-salt-v1', 'utf-8'),
      Buffer.from('aes-256-gcm-v1', 'utf-8'),
      32
    )
  );
}

export function isEncryptedSecret(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith(ENC_PREFIX);
}

export function isMaskedSecret(value: unknown): boolean {
  return typeof value === 'string' && value.includes(MASK_MARKER);
}

export function encryptSecret(plaintext: string): string {
  if (!plaintext || typeof plaintext !== 'string') return '';
  const trimmed = plaintext.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith(ENC_PREFIX)) {
    // Already encrypted — verify it can be decrypted with current key
    const test = decryptSecret(trimmed);
    if (test) return trimmed;
  }

  const key = getMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(trimmed, 'utf-8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${ENC_PREFIX}${iv.toString('base64url')}:${authTag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

export function decryptSecret(value: unknown): string {
  if (!value || typeof value !== 'string') return '';
  if (!value.startsWith(ENC_PREFIX)) {
    // Legacy plaintext value (transparent backwards compatibility)
    return value;
  }

  try {
    const rest = value.slice(ENC_PREFIX.length);
    const parts = rest.split(':');
    if (parts.length !== 3) return '';
    const [ivB64, tagB64, cipherB64] = parts;
    const iv = Buffer.from(ivB64, 'base64url');
    const authTag = Buffer.from(tagB64, 'base64url');
    const ciphertext = Buffer.from(cipherB64, 'base64url');

    const key = getMasterKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf-8');
  } catch {
    return '';
  }
}

export function maskSecret(value: unknown): string {
  const plain = decryptSecret(value);
  if (!plain) return '';
  if (plain.length <= 6) return `${MASK_MARKER}${MASK_MARKER}`;
  return `${MASK_MARKER}${MASK_MARKER}${plain.slice(-4)}`;
}

export function maskMongoUri(value: unknown): string {
  const plain = decryptSecret(value);
  if (!plain) return '';
  try {
    // Mask password inside mongodb://user:password@host/db or mongodb+srv://user:password@host/db
    const match = plain.match(/^(mongodb(?:\+srv)?:\/\/)([^:@/]+):([^@/]+)(@.+)$/i);
    if (match) {
      return `${match[1]}${match[2]}:${MASK_MARKER}${MASK_MARKER}${match[4]}`;
    }
    return plain;
  } catch {
    return `${MASK_MARKER}${MASK_MARKER}`;
  }
}

/**
 * Resolves a credential update against existing stored encrypted value:
 * - If incoming is masked (contains '••••'), preserves existingEncrypted.
 * - If incoming is empty string, clears it.
 * - Otherwise encrypts the new secret.
 */
export function resolveAndEncryptSecret(incoming: unknown, existingEncrypted?: unknown): string {
  if (incoming === undefined) {
    return typeof existingEncrypted === 'string' && existingEncrypted
      ? isEncryptedSecret(existingEncrypted)
        ? existingEncrypted
        : encryptSecret(existingEncrypted)
      : '';
  }
  if (typeof incoming !== 'string') return '';
  if (isMaskedSecret(incoming)) {
    if (typeof existingEncrypted === 'string' && existingEncrypted) {
      return isEncryptedSecret(existingEncrypted) ? existingEncrypted : encryptSecret(existingEncrypted);
    }
    return '';
  }
  return encryptSecret(incoming);
}

/**
 * Encrypts sensitive fields in settings/admin_settings documents before persisting to MongoDB.
 */
export function encryptSettingsPayload(
  collection: string,
  docId: string,
  incoming: Record<string, any>,
  existing?: Record<string, any> | null
): Record<string, any> {
  let out: Record<string, any>;
  try {
    out = structuredClone(incoming || {});
  } catch {
    out = JSON.parse(JSON.stringify(incoming || {}));
  }
  const prev = existing && typeof existing === 'object' ? existing : {};

  if (collection === 'settings' && docId === 'database') {
    out.uri = resolveAndEncryptSecret(out.uri, prev.uri);
    return out;
  }

  if (collection === 'settings' && docId === 'storage') {
    out.accessKey = resolveAndEncryptSecret(out.accessKey, prev.accessKey);
    out.secretKey = resolveAndEncryptSecret(out.secretKey, prev.secretKey);
    return out;
  }

  if (collection === 'settings' && docId === 'general') {
    out.aiApiKey = resolveAndEncryptSecret(out.aiApiKey, prev.aiApiKey);
    out.captchaSecretKey = resolveAndEncryptSecret(out.captchaSecretKey, prev.captchaSecretKey);
    out.googleClientSecret = resolveAndEncryptSecret(out.googleClientSecret, prev.googleClientSecret);
    out.facebookAppSecret = resolveAndEncryptSecret(out.facebookAppSecret, prev.facebookAppSecret);

    if (out.aiProviders && typeof out.aiProviders === 'object' && !Array.isArray(out.aiProviders)) {
      const prevProviders =
        prev.aiProviders && typeof prev.aiProviders === 'object' && !Array.isArray(prev.aiProviders)
          ? prev.aiProviders
          : {};
      for (const providerKey of Object.keys(out.aiProviders)) {
        if (out.aiProviders[providerKey] && typeof out.aiProviders[providerKey] === 'object') {
          out.aiProviders[providerKey].apiKey = resolveAndEncryptSecret(
            out.aiProviders[providerKey].apiKey,
            prevProviders[providerKey]?.apiKey
          );
          out.aiProviders[providerKey].baseUrl = resolveAndEncryptSecret(
            out.aiProviders[providerKey].baseUrl,
            prevProviders[providerKey]?.baseUrl
          );
        }
      }
    }

    // Also encrypt top-level aiBaseUrl (active provider's base URL)
    out.aiBaseUrl = resolveAndEncryptSecret(out.aiBaseUrl, prev.aiBaseUrl);
    return out;
  }

  if (collection === 'admin_settings' && docId === 'notifications') {
    if (out.smtp && typeof out.smtp === 'object') {
      out.smtp.pass = resolveAndEncryptSecret(out.smtp.pass, prev.smtp?.pass);
    }
    if (out.whatsapp && typeof out.whatsapp === 'object') {
      out.whatsapp.apiKey = resolveAndEncryptSecret(out.whatsapp.apiKey, prev.whatsapp?.apiKey);
      if (out.whatsapp.accountSid !== undefined || prev.whatsapp?.accountSid) {
        out.whatsapp.accountSid = resolveAndEncryptSecret(out.whatsapp.accountSid, prev.whatsapp?.accountSid);
      }
    }
    if (out.sms && typeof out.sms === 'object') {
      out.sms.apiKey = resolveAndEncryptSecret(out.sms.apiKey, prev.sms?.apiKey);
    }
    return out;
  }

  if (collection === 'admin_settings' && docId === 'invoice') {
    out.switchyApiKey = resolveAndEncryptSecret(out.switchyApiKey, prev.switchyApiKey);
    out.tinyurlApiKey = resolveAndEncryptSecret(out.tinyurlApiKey, prev.tinyurlApiKey);
    out.bitlyApiKey = resolveAndEncryptSecret(out.bitlyApiKey, prev.bitlyApiKey);
    return out;
  }

  if (collection === 'admin_settings' && docId.endsWith('_payment')) {
    for (const field of ['appKey', 'appSecret', 'username', 'password', 'storeId', 'storePassword', 'secretKey', 'secret']) {
      if (out[field] !== undefined || prev[field] !== undefined) {
        out[field] = resolveAndEncryptSecret(out[field], prev[field]);
      }
    }
    return out;
  }

  return out;
}

/**
 * Prepares a settings document for authenticated Admin UI display by masking secrets
 * instead of transmitting raw plaintext credentials to the browser.
 */
export function maskAdminSettingsDoc(collection: string, docId: string, doc: Record<string, any>): Record<string, any> {
  if (!doc || typeof doc !== 'object') return doc;
  const out = structuredClone(doc);

  if (collection === 'settings' && docId === 'database') {
    if (out.uri) out.uri = maskMongoUri(out.uri);
    return out;
  }

  if (collection === 'settings' && docId === 'storage') {
    if (out.accessKey) out.accessKey = maskSecret(out.accessKey);
    if (out.secretKey) out.secretKey = maskSecret(out.secretKey);
    return out;
  }

  if (collection === 'settings' && docId === 'general') {
    if (out.aiApiKey) out.aiApiKey = maskSecret(out.aiApiKey);
    if (out.aiBaseUrl) out.aiBaseUrl = decryptSecret(out.aiBaseUrl);
    if (out.captchaSecretKey) out.captchaSecretKey = maskSecret(out.captchaSecretKey);
    if (out.googleClientSecret) out.googleClientSecret = maskSecret(out.googleClientSecret);
    if (out.facebookAppSecret) out.facebookAppSecret = maskSecret(out.facebookAppSecret);
    if (out.aiProviders && typeof out.aiProviders === 'object') {
      for (const k of Object.keys(out.aiProviders)) {
        if (out.aiProviders[k]?.apiKey) {
          out.aiProviders[k].apiKey = maskSecret(out.aiProviders[k].apiKey);
        }
        if (out.aiProviders[k]?.baseUrl) {
          out.aiProviders[k].baseUrl = decryptSecret(out.aiProviders[k].baseUrl);
        }
      }
    }
    return out;
  }

  if (collection === 'admin_settings' && docId === 'notifications') {
    if (out.smtp?.pass) out.smtp.pass = maskSecret(out.smtp.pass);
    if (out.whatsapp?.apiKey) out.whatsapp.apiKey = maskSecret(out.whatsapp.apiKey);
    if (out.whatsapp?.accountSid) out.whatsapp.accountSid = maskSecret(out.whatsapp.accountSid);
    if (out.sms?.apiKey) out.sms.apiKey = maskSecret(out.sms.apiKey);
    return out;
  }

  if (collection === 'admin_settings' && docId === 'invoice') {
    if (out.switchyApiKey) out.switchyApiKey = maskSecret(out.switchyApiKey);
    if (out.tinyurlApiKey) out.tinyurlApiKey = maskSecret(out.tinyurlApiKey);
    if (out.bitlyApiKey) out.bitlyApiKey = maskSecret(out.bitlyApiKey);
    return out;
  }

  if (collection === 'admin_settings' && docId.endsWith('_payment')) {
    for (const field of ['appSecret', 'password', 'storePassword', 'secretKey', 'secret']) {
      if (out[field]) out[field] = maskSecret(out[field]);
    }
    // Decrypt non-masked identifiers so admin UI can read/display appKey/username/storeId cleanly
    for (const field of ['appKey', 'username', 'storeId']) {
      if (out[field]) out[field] = decryptSecret(out[field]);
    }
    return out;
  }

  return out;
}

/**
 * Signs & verifies short-lived HMAC tokens (e.g., server-verified CAPTCHA challenges).
 */
export function signHmacToken(payload: Record<string, any>): string {
  const json = JSON.stringify(payload);
  const b64 = Buffer.from(json, 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', getMasterKey()).update(b64).digest('base64url');
  return `${b64}.${sig}`;
}

export function verifyHmacToken<T = Record<string, any>>(token: string): T | null {
  try {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [b64, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', getMasterKey()).update(b64).digest('base64url');
    const a = Buffer.from(sig, 'utf-8');
    const b = Buffer.from(expectedSig, 'utf-8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    return JSON.parse(Buffer.from(b64, 'base64url').toString('utf-8')) as T;
  } catch {
    return null;
  }
}
