/**
 * Universal security helpers (safe for both Client and Server Components).
 */

/**
 * Validates a post-login or callback redirect path to prevent Open Redirect attacks.
 */
export function getSafeRedirectPath(rawRedirect: string | null | undefined, fallback = '/account'): string {
  if (!rawRedirect || typeof rawRedirect !== 'string') return fallback;
  const trimmed = rawRedirect.trim();
  if (!trimmed.startsWith('/')) return fallback;
  // Block protocol-relative URLs (//evil.com), backslash tricks (/\evil.com), and control chars
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\') || /[\u0000-\u001F\u007F]/.test(trimmed)) {
    return fallback;
  }
  try {
    const parsed = new URL(trimmed, 'https://example.invalid');
    if (parsed.origin !== 'https://example.invalid') return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

/**
 * Escapes HTML special characters for email templates and plain strings.
 */
export function escapeHtml(input: unknown): string {
  if (input === null || input === undefined) return '';
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Escapes regular expression metacharacters to prevent ReDoS and regex injection.
 */
export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Prevents CSV / Spreadsheet Formula Injection (CWE-1236) when exporting data.
 */
export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Strict validation for third-party tracking IDs before inline script interpolation.
 */
export function isValidGtmId(id: string): boolean {
  return /^GTM-[A-Z0-9]{4,12}$/i.test(id.trim());
}

export function isValidGaId(id: string): boolean {
  return /^(?:G|UA|AW|DC)-[A-Z0-9-]{4,20}$/i.test(id.trim());
}

export function isValidFbPixelId(id: string): boolean {
  return /^\d{5,25}$/.test(id.trim());
}

export function isValidGoogleAdsId(id: string): boolean {
  return /^AW-\d{6,15}$/i.test(id.trim());
}

export function isValidTiktokPixelId(id: string): boolean {
  return /^[A-Za-z0-9_-]{8,40}$/.test(id.trim());
}

/**
 * Lightweight universal HTML sanitizer for client previews and fallback sanitization
 * (server pages also run full AST sanitization via sanitize-server.ts).
 */
export function sanitizeClientHtml(html: string): string {
  if (!html || typeof html !== 'string') return '';
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
    .replace(/<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi, '')
    .replace(/<embed\b[^>]*>/gi, '')
    .replace(/<form\b[^<]*(?:(?!<\/form>)<[^<]*)*<\/form>/gi, '')
    .replace(/<meta\b[^>]*>/gi, '')
    .replace(/<base\b[^>]*>/gi, '')
    .replace(/<link\b[^>]*>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src|action|formaction)\s*=\s*(["'])\s*(?:javascript|vbscript|data\s*:\s*text\/html):[^"']*\2/gi, '$1=$2#$2');
}

/**
 * Strips sensitive fulfillment fields from product objects before passing to public client components.
 */
export function stripPublicProductSecrets<T extends Record<string, any>>(product: T): Omit<T, 'downloadUrl' | 'digitalProductNote'> {
  if (!product || typeof product !== 'object') return product;
  const { downloadUrl: _d, digitalProductNote: _n, ...safe } = product;
  return safe;
}
