import { getMongoDb } from '@/lib/mongodb';
import { decryptSecret } from '@/lib/crypto';
import {
  defaultInvoiceSettings,
  type LinkShortenerProvider,
  type SwitchyPixelEntry,
} from '@/lib/invoice-settings';

export interface LinkShortenerConfig {
  enabled: boolean;
  provider: LinkShortenerProvider;
  switchyApiKey: string;
  switchyDomain: string;
  switchyTags: string;
  switchyFolderId: string;
  switchyPixels: SwitchyPixelEntry[];
  tinyurlApiKey: string;
  tinyurlDomain: string;
  bitlyApiKey: string;
  bitlyDomain: string;
  bitlyGroupGuid: string;
}

export interface SwitchyFolderItem {
  id: number | string;
  name: string;
}

export interface SwitchyDomainItem {
  id: number | string;
  name: string;
}

export interface SwitchyWorkspaceMeta {
  success: boolean;
  domains: SwitchyDomainItem[];
  folders: SwitchyFolderItem[];
  pixels: SwitchyPixelEntry[];
  error?: string;
}

export interface ShortenUrlOptions {
  title?: string;
  description?: string;
  tags?: string[];
  /** Skip MongoDB short-link cache (e.g. when running an admin connection test) */
  skipCache?: boolean;
}

export interface ShortenUrlResult {
  shortUrl: string;
  longUrl: string;
  provider: LinkShortenerProvider;
  shortened: boolean;
  cached?: boolean;
  error?: string;
}

const REQUEST_TIMEOUT_MS = 25000;
const RETRY_DELAY_MS = 600;

function ensureHttpsPrefix(value: string): string {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function normalizeDomain(value: string): string {
  return String(value || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
}

function parseTags(rawTags?: string, extraTags?: string[]): string[] {
  const merged = [
    ...(rawTags ? rawTags.split(',') : []),
    ...(Array.isArray(extraTags) ? extraTags : []),
  ]
    .map((t) => t.trim())
    .filter(Boolean);
  return Array.from(new Set(merged)).slice(0, 10);
}

function extractSwitchyFolderId(raw: string): number | null {
  const value = String(raw || '').trim();
  if (!value) return null;
  // Support full Switchy folder URLs like https://www.switchy.io/31576 or plain numeric IDs like 31576
  const urlMatch = value.match(/switchy\.io\/(?:folders?\/)?(\d+)/i);
  const digits = urlMatch ? urlMatch[1] : (value.match(/(\d+)\s*$/)?.[1] || '');
  if (!digits) return null;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export async function getLinkShortenerConfig(): Promise<LinkShortenerConfig> {
  try {
    const db = await getMongoDb();
    const doc = await db.collection('admin_settings').findOne({ _id: 'invoice' as any });
    const data = (doc || {}) as Record<string, any>;
    const providerRaw = String(
      data.linkShortenerProvider || defaultInvoiceSettings.linkShortenerProvider || 'switchy'
    ).toLowerCase();
    const provider: LinkShortenerProvider =
      providerRaw === 'tinyurl' || providerRaw === 'bitly' || providerRaw === 'none'
        ? providerRaw
        : 'switchy';

    const rawPixels = Array.isArray(data.switchyPixels) ? data.switchyPixels : [];
    const switchyPixels: SwitchyPixelEntry[] = rawPixels
      .filter((p: any) => p && typeof p === 'object' && String(p.value || p.id || '').trim())
      .map((p: any) => ({
        id: String(p.id || p.value || '').trim(),
        platform: String(p.platform || 'facebook').trim().toLowerCase(),
        title: String(p.title || '').trim() || undefined,
        value: String(p.value || p.id || '').trim(),
        ...(p.workspaceId ? { workspaceId: Number(p.workspaceId) } : {}),
      }));

    return {
      enabled: data.linkShortenerEnabled !== false,
      provider,
      switchyApiKey: decryptSecret(data.switchyApiKey).trim(),
      switchyDomain: normalizeDomain(String(data.switchyDomain || '')),
      switchyTags: String(data.switchyTags ?? defaultInvoiceSettings.switchyTags ?? 'invoice').trim(),
      switchyFolderId: String(data.switchyFolderId || '').trim(),
      switchyPixels,
      tinyurlApiKey: decryptSecret(data.tinyurlApiKey).trim(),
      tinyurlDomain: normalizeDomain(String(data.tinyurlDomain || 'tinyurl.com')) || 'tinyurl.com',
      bitlyApiKey: decryptSecret(data.bitlyApiKey).trim(),
      bitlyDomain: normalizeDomain(String(data.bitlyDomain || 'bit.ly')) || 'bit.ly',
      bitlyGroupGuid: String(data.bitlyGroupGuid || '').trim(),
    };
  } catch (err) {
    console.error('Failed to load link shortener settings:', err);
    return {
      enabled: true,
      provider: 'switchy',
      switchyApiKey: '',
      switchyDomain: '',
      switchyTags: 'invoice',
      switchyFolderId: '',
      switchyPixels: [],
      tinyurlApiKey: '',
      tinyurlDomain: 'tinyurl.com',
      bitlyApiKey: '',
      bitlyDomain: 'bit.ly',
      bitlyGroupGuid: '',
    };
  }
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: 'no-store' });
  } finally {
    clearTimeout(timer);
  }
}

async function createSwitchyLink(
  longUrl: string,
  config: LinkShortenerConfig,
  options?: ShortenUrlOptions
): Promise<ShortenUrlResult> {
  if (!config.switchyApiKey) {
    return {
      shortUrl: longUrl,
      longUrl,
      provider: 'switchy',
      shortened: false,
      error: 'Switchy.io API key is not configured.',
    };
  }

  const tags = parseTags(config.switchyTags, options?.tags);
  const linkPayload: Record<string, any> = {
    url: longUrl,
    showGDPR: false,
  };
  if (config.switchyDomain) linkPayload.domain = config.switchyDomain;
  if (options?.title) linkPayload.title = options.title.slice(0, 120);
  if (options?.description) linkPayload.description = options.description.slice(0, 240);
  if (tags.length > 0) linkPayload.tags = tags;

  if (config.switchyFolderId) {
    const parsedFolderId = extractSwitchyFolderId(config.switchyFolderId);
    if (parsedFolderId !== null) {
      linkPayload.folderId = parsedFolderId;
    }
  }

  if (Array.isArray(config.switchyPixels) && config.switchyPixels.length > 0) {
    const formattedPixels = config.switchyPixels
      .filter((p) => p && String(p.value || '').trim())
      .map((p) => {
        const entry: Record<string, any> = {
          id: String(p.id || p.value).trim(),
          platform: String(p.platform || 'facebook').trim().toLowerCase(),
          title: String(p.title || `${p.platform || 'Retargeting'} Pixel`).trim(),
          value: String(p.value).trim(),
        };
        if (p.workspaceId && Number.isFinite(Number(p.workspaceId))) {
          entry.workspaceId = Number(p.workspaceId);
        }
        return entry;
      });
    if (formattedPixels.length > 0) {
      linkPayload.pixels = formattedPixels;
    }
  }

  // Per https://developers.switchy.io/docs/overview/index:
  // REST endpoint bound to the workspace of the Api-Authorization token.
  const res = await fetchWithTimeout('https://api.switchy.io/v1/links/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'Api-Authorization': config.switchyApiKey,
    },
    body: JSON.stringify({ link: linkPayload }),
  });

  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  if (!res.ok) {
    const message =
      json?.message ||
      json?.error ||
      (Array.isArray(json?.errors) ? json.errors.join(', ') : '') ||
      `Switchy.io API error (HTTP ${res.status})`;
    return {
      shortUrl: longUrl,
      longUrl,
      provider: 'switchy',
      shortened: false,
      error: String(message),
    };
  }

  const entity = json?.link || json?.data || json || {};
  const directShort = entity.shortUrl || entity.short_url || entity.shortLink || json?.shortUrl || json?.short_url;
  let resolved = directShort ? ensureHttpsPrefix(String(directShort)) : '';

  if (!resolved) {
    const domain = normalizeDomain(entity.domain || config.switchyDomain || 'hi.switchy.io');
    const slug = String(entity.id || entity.uniqId || entity.slug || '').trim().replace(/^\/+/, '');
    if (domain && slug) {
      resolved = `https://${domain}/${slug}`;
    }
  }

  if (!resolved) {
    return {
      shortUrl: longUrl,
      longUrl,
      provider: 'switchy',
      shortened: false,
      error: 'Switchy.io responded without a short link URL.',
    };
  }

  return {
    shortUrl: resolved,
    longUrl,
    provider: 'switchy',
    shortened: true,
  };
}

async function createTinyUrlLink(
  longUrl: string,
  config: LinkShortenerConfig
): Promise<ShortenUrlResult> {
  if (!config.tinyurlApiKey) {
    return {
      shortUrl: longUrl,
      longUrl,
      provider: 'tinyurl',
      shortened: false,
      error: 'TinyURL API token is not configured.',
    };
  }

  const res = await fetchWithTimeout('https://api.tinyurl.com/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${config.tinyurlApiKey}`,
    },
    body: JSON.stringify({
      url: longUrl,
      domain: config.tinyurlDomain || 'tinyurl.com',
    }),
  });

  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  if (!res.ok) {
    const message =
      (Array.isArray(json?.errors) && json.errors.length > 0 ? json.errors.join(', ') : '') ||
      json?.message ||
      `TinyURL API error (HTTP ${res.status})`;
    return {
      shortUrl: longUrl,
      longUrl,
      provider: 'tinyurl',
      shortened: false,
      error: String(message),
    };
  }

  const tinyUrl = json?.data?.tiny_url;
  if (!tinyUrl) {
    return {
      shortUrl: longUrl,
      longUrl,
      provider: 'tinyurl',
      shortened: false,
      error: 'TinyURL responded without a tiny_url field.',
    };
  }

  return {
    shortUrl: String(tinyUrl),
    longUrl,
    provider: 'tinyurl',
    shortened: true,
  };
}

async function createBitlyLink(
  longUrl: string,
  config: LinkShortenerConfig
): Promise<ShortenUrlResult> {
  if (!config.bitlyApiKey) {
    return {
      shortUrl: longUrl,
      longUrl,
      provider: 'bitly',
      shortened: false,
      error: 'Bitly access token is not configured.',
    };
  }

  const payload: Record<string, any> = {
    long_url: longUrl,
    domain: config.bitlyDomain || 'bit.ly',
  };
  if (config.bitlyGroupGuid) payload.group_guid = config.bitlyGroupGuid;

  const res = await fetchWithTimeout('https://api-ssl.bitly.com/v4/shorten', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${config.bitlyApiKey}`,
    },
    body: JSON.stringify(payload),
  });

  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  if (!res.ok) {
    const message =
      json?.description ||
      json?.message ||
      `Bitly API error (HTTP ${res.status})`;
    return {
      shortUrl: longUrl,
      longUrl,
      provider: 'bitly',
      shortened: false,
      error: String(message),
    };
  }

  const link = json?.link;
  if (!link) {
    return {
      shortUrl: longUrl,
      longUrl,
      provider: 'bitly',
      shortened: false,
      error: 'Bitly responded without a link field.',
    };
  }

  return {
    shortUrl: String(link),
    longUrl,
    provider: 'bitly',
    shortened: true,
  };
}

async function runProviderShorten(
  longUrl: string,
  config: LinkShortenerConfig,
  options?: ShortenUrlOptions
): Promise<ShortenUrlResult> {
  switch (config.provider) {
    case 'switchy':
      return createSwitchyLink(longUrl, config, options);
    case 'tinyurl':
      return createTinyUrlLink(longUrl, config);
    case 'bitly':
      return createBitlyLink(longUrl, config);
    default:
      return { shortUrl: longUrl, longUrl, provider: 'none', shortened: false };
  }
}

function isRetryableShortenerError(error?: string): boolean {
  if (!error) return false;
  return /timed out|timeout|HTTP 5\d\d|HTTP 429|fetch failed|ECONNRESET|ETIMEDOUT|network/i.test(error);
}

export async function shortenUrlWithConfig(
  rawUrl: string,
  config: LinkShortenerConfig,
  options?: ShortenUrlOptions
): Promise<ShortenUrlResult> {
  const longUrl = String(rawUrl || '').trim();
  if (!longUrl || !/^https?:\/\//i.test(longUrl)) {
    return {
      shortUrl: longUrl,
      longUrl,
      provider: config.provider,
      shortened: false,
      error: 'Only valid http/https URLs can be shortened.',
    };
  }

  if (!config.enabled || config.provider === 'none') {
    return {
      shortUrl: longUrl,
      longUrl,
      provider: 'none',
      shortened: false,
    };
  }

  const activeDomain =
    config.provider === 'switchy'
      ? config.switchyDomain
      : config.provider === 'tinyurl'
        ? config.tinyurlDomain
        : config.bitlyDomain;
  const cacheKey = `${config.provider}::${activeDomain || 'default'}::${longUrl}`;

  if (!options?.skipCache) {
    try {
      const db = await getMongoDb();
      const cached = await db.collection('short_links').findOne({ _id: cacheKey as any });
      if (cached?.shortUrl && typeof cached.shortUrl === 'string') {
        return {
          shortUrl: cached.shortUrl,
          longUrl,
          provider: config.provider,
          shortened: true,
          cached: true,
        };
      }
    } catch {
      // Cache lookup failures are non-fatal
    }
  }

  let result: ShortenUrlResult;
  try {
    result = await runProviderShorten(longUrl, config, options);
    if (!result.shortened && isRetryableShortenerError(result.error)) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
      result = await runProviderShorten(longUrl, config, options);
    }
  } catch (err: any) {
    const isAbort = err?.name === 'AbortError';
    const firstError = isAbort
      ? `${config.provider} request timed out.`
      : err?.message || `Failed to shorten URL with ${config.provider}.`;
    try {
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
      result = await runProviderShorten(longUrl, config, options);
    } catch (retryErr: any) {
      const retryAbort = retryErr?.name === 'AbortError';
      result = {
        shortUrl: longUrl,
        longUrl,
        provider: config.provider,
        shortened: false,
        error: retryAbort
          ? `${config.provider} request timed out (after retry).`
          : retryErr?.message || firstError,
      };
    }
  }

  if (!result.shortened && result.error) {
    console.warn(`[link-shortener] Failed via ${config.provider} for ${longUrl}: ${result.error}`);
  }

  if (result.shortened && !options?.skipCache) {
    try {
      const db = await getMongoDb();
      await db.collection('short_links').updateOne(
        { _id: cacheKey as any },
        {
          $set: {
            shortUrl: result.shortUrl,
            longUrl,
            provider: result.provider,
            domain: activeDomain || '',
            updatedAt: new Date().toISOString(),
          },
          $setOnInsert: {
            createdAt: new Date().toISOString(),
          },
        },
        { upsert: true }
      );
    } catch {
      // Cache write failures are non-fatal
    }
  }

  return result;
}

export async function shortenUrl(
  longUrl: string,
  options?: ShortenUrlOptions
): Promise<ShortenUrlResult> {
  const config = await getLinkShortenerConfig();
  return shortenUrlWithConfig(longUrl, config, options);
}

/**
 * Fetches workspace domains, folders, and retargeting pixels from Switchy.io GraphQL API.
 * Endpoint: https://graphql.switchy.io/v1/graphql
 */
export async function fetchSwitchyWorkspaceMeta(apiKey: string): Promise<SwitchyWorkspaceMeta> {
  const token = String(apiKey || '').trim();
  if (!token) {
    return {
      success: false,
      domains: [],
      folders: [],
      pixels: [],
      error: 'Switchy.io API key is required.',
    };
  }

  const query = `
    query GetWorkspaceMeta {
      domains {
        name
        workspaceId
      }
      folders {
        id
        name
      }
      pixels {
        id
        title
        platform
        value
        workspaceId
      }
    }
  `;

  try {
    const res = await fetchWithTimeout('https://graphql.switchy.io/v1/graphql', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Api-Authorization': token,
      },
      body: JSON.stringify({ query }),
    });

    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }

    if (!res.ok) {
      return {
        success: false,
        domains: [],
        folders: [],
        pixels: [],
        error: json?.message || json?.error || `Switchy GraphQL error (HTTP ${res.status})`,
      };
    }

    if (Array.isArray(json?.errors) && json.errors.length > 0) {
      return {
        success: false,
        domains: [],
        folders: [],
        pixels: [],
        error: json.errors.map((e: any) => e?.message || String(e)).join('; '),
      };
    }

    const data = json?.data || {};
    const customDomains: SwitchyDomainItem[] = Array.isArray(data.domains)
      ? data.domains
          .filter((d: any) => d && d.name)
          .map((d: any) => ({
            id: d.name,
            name: normalizeDomain(String(d.name || '')),
          }))
          .filter((d: SwitchyDomainItem) => Boolean(d.name))
      : [];
    const seenDomains = new Set(customDomains.map((d) => d.name.toLowerCase()));
    const defaultDomains: SwitchyDomainItem[] = ['hi.switchy.io', 'swiy.co']
      .filter((name) => !seenDomains.has(name))
      .map((name) => ({ id: name, name }));
    const domains: SwitchyDomainItem[] = [...customDomains, ...defaultDomains];
    const folders: SwitchyFolderItem[] = Array.isArray(data.folders)
      ? data.folders
          .filter((f: any) => f && f.id !== undefined && f.id !== null)
          .map((f: any) => ({ id: f.id, name: String(f.name || `Folder #${f.id}`) }))
      : [];
    const pixels: SwitchyPixelEntry[] = Array.isArray(data.pixels)
      ? data.pixels
          .filter((p: any) => p && (p.value || p.id))
          .map((p: any) => ({
            id: String(p.id || p.value),
            platform: String(p.platform || 'facebook').toLowerCase(),
            title: String(p.title || '').trim() || undefined,
            value: String(p.value || p.id),
            ...(p.workspaceId ? { workspaceId: Number(p.workspaceId) } : {}),
          }))
      : [];

    return { success: true, domains, folders, pixels };
  } catch (err: any) {
    return {
      success: false,
      domains: [],
      folders: [],
      pixels: [],
      error:
        err?.name === 'AbortError'
          ? 'Switchy.io GraphQL request timed out.'
          : err?.message || 'Failed to fetch Switchy.io workspace domains, folders, and pixels.',
    };
  }
}
