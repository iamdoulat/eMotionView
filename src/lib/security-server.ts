import 'server-only';
import dns from 'dns/promises';
import net from 'net';
import sanitizeHtmlLib from 'sanitize-html';

function ipv4ToInt(ip: string): number {
  const parts = ip.split('.').map(Number);
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function inIpv4Cidr(ip: string, cidrBase: string, maskBits: number): boolean {
  const ipNum = ipv4ToInt(ip);
  const baseNum = ipv4ToInt(cidrBase);
  const mask = maskBits === 0 ? 0 : (~((1 << (32 - maskBits)) - 1)) >>> 0;
  return (ipNum & mask) === (baseNum & mask);
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.trim().toLowerCase();
  if (!clean) return true;

  // Handle IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1)
  if (clean.startsWith('::ffff:')) {
    const v4 = clean.slice(7);
    if (net.isIPv4(v4)) return isPrivateOrReservedIp(v4);
  }

  if (net.isIPv4(clean)) {
    return (
      inIpv4Cidr(clean, '0.0.0.0', 8) ||       // "This" network
      inIpv4Cidr(clean, '10.0.0.0', 8) ||      // Private RFC1918
      inIpv4Cidr(clean, '100.64.0.0', 10) ||   // Carrier-grade NAT RFC6598
      inIpv4Cidr(clean, '127.0.0.0', 8) ||     // Loopback
      inIpv4Cidr(clean, '169.254.0.0', 16) ||  // Link-local & Cloud Metadata (169.254.169.254)
      inIpv4Cidr(clean, '172.16.0.0', 12) ||   // Private RFC1918
      inIpv4Cidr(clean, '192.0.0.0', 24) ||    // IETF Protocol Assignments
      inIpv4Cidr(clean, '192.0.2.0', 24) ||    // TEST-NET-1
      inIpv4Cidr(clean, '192.168.0.0', 16) ||  // Private RFC1918
      inIpv4Cidr(clean, '198.18.0.0', 15) ||   // Benchmarking
      inIpv4Cidr(clean, '198.51.100.0', 24) || // TEST-NET-2
      inIpv4Cidr(clean, '203.0.113.0', 24) ||  // TEST-NET-3
      inIpv4Cidr(clean, '224.0.0.0', 4) ||     // Multicast
      inIpv4Cidr(clean, '240.0.0.0', 4)        // Reserved
    );
  }

  if (net.isIPv6(clean)) {
    if (clean === '::' || clean === '::1' || clean === '0:0:0:0:0:0:0:1') return true;
    // Unique local (fc00::/7 -> fc.. or fd..)
    if (clean.startsWith('fc') || clean.startsWith('fd')) return true;
    // Link-local (fe80::/10 -> fe8., fe9., fea., feb.)
    if (/^fe[89ab]/.test(clean)) return true;
    // Multicast (ff00::/8)
    if (clean.startsWith('ff')) return true;
    return false;
  }

  return true;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
  'instance-data',
]);

/**
 * SSRF Defense: verifies URL uses HTTP(S), carries no embedded credentials,
 * does not target localhost/metadata/internal hostnames, and resolves strictly to public IPs.
 */
export async function assertSafePublicUrl(
  rawUrl: string,
  options: { allowLocalhost?: boolean; requireHttps?: boolean; allowedHosts?: string[] } = {}
): Promise<URL> {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw new Error('URL is required.');
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Invalid URL format.');
  }

  const allowedProtocols = options.requireHttps ? ['https:'] : ['https:', 'http:'];
  if (!allowedProtocols.includes(parsed.protocol)) {
    throw new Error(`Disallowed URL protocol: ${parsed.protocol}`);
  }

  if (parsed.username || parsed.password) {
    throw new Error('URL credentials in hostname are not allowed.');
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!hostname) {
    throw new Error('URL hostname is missing.');
  }

  if (options.allowedHosts && options.allowedHosts.length > 0) {
    const allowed = options.allowedHosts.some(
      (h) => hostname === h.toLowerCase() || hostname.endsWith(`.${h.toLowerCase()}`)
    );
    if (!allowed) {
      throw new Error('Hostname is not in the allowed providers list.');
    }
  }

  const isLocal =
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.localhost');

  if (isLocal) {
    if (options.allowLocalhost && (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1')) {
      return parsed;
    }
    throw new Error('Access to internal or loopback hostnames is blocked.');
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      if (options.allowLocalhost && (hostname === '127.0.0.1' || hostname === '::1')) {
        return parsed;
      }
      throw new Error('Access to private or reserved IP ranges is blocked.');
    }
    return parsed;
  }

  // Resolve DNS records and block private/metadata targets (guards against DNS rebinding to internal IPs)
  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records || records.length === 0) {
      throw new Error('Hostname could not be resolved.');
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        throw new Error('Resolved IP points to a private or reserved network.');
      }
    }
  } catch (err: any) {
    if (err?.message?.includes('blocked') || err?.message?.includes('private')) {
      throw err;
    }
    throw new Error(`Could not resolve target host safely: ${hostname}`);
  }

  return parsed;
}

/**
 * Reads an HTTP Response body safely up to `maxBytes` to prevent memory exhaustion DoS.
 */
export async function readResponseTextWithLimit(res: Response, maxBytes = 2 * 1024 * 1024): Promise<string> {
  const contentLength = Number(res.headers.get('content-length') || 0);
  if (contentLength > maxBytes) {
    throw new Error('External response exceeds maximum allowed size.');
  }
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error('External response exceeded size limit while streaming.');
      }
      chunks.push(value);
    }
  }

  return Buffer.concat(chunks).toString('utf-8');
}

/**
 * Validates R2 object key against path traversal and control characters.
 */
export function sanitizeR2Key(rawKey: string): string | null {
  if (!rawKey || typeof rawKey !== 'string') return null;
  const trimmed = rawKey.trim().replace(/^\/+/, '');
  if (!trimmed || trimmed.length > 512) return null;
  if (trimmed.includes('..') || trimmed.includes('\\') || /[\u0000-\u001F\u007F]/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

/**
 * Full AST-based HTML sanitization using sanitize-html for storefront Server Components.
 */
export function sanitizeServerHtml(dirtyHtml: string | null | undefined): string {
  if (!dirtyHtml || typeof dirtyHtml !== 'string') return '';
  return sanitizeHtmlLib(dirtyHtml, {
    allowedTags: [
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'p', 'br', 'hr', 'blockquote', 'pre', 'code',
      'ul', 'ol', 'li', 'dl', 'dt', 'dd',
      'strong', 'b', 'em', 'i', 'u', 's', 'mark', 'small', 'sub', 'sup',
      'a', 'img', 'div', 'span',
      'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
    ],
    allowedAttributes: {
      a: ['href', 'name', 'target', 'rel'],
      img: ['src', 'alt', 'title', 'width', 'height'],
      '*': ['class'],
      td: ['colspan', 'rowspan'],
      th: ['colspan', 'rowspan'],
    },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attribs) => {
        if (attribs.target === '_blank') {
          attribs.rel = 'noopener noreferrer nofollow';
        }
        return { tagName, attribs };
      },
    },
  });
}

/**
 * Sanitizes `.env` values by rejecting embedded newlines/CRs that would inject additional env vars.
 */
export function assertSafeEnvValue(key: string, value: string): string {
  if (/[\r\n\0]/.test(value)) {
    throw new Error(`Invalid newline or null character in env variable "${key}".`);
  }
  return value;
}
