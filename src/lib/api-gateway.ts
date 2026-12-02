import 'server-only';
import crypto from 'crypto';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { findMany, findOne, getMongoDb, insertOne, updateOne } from '@/lib/mongodb';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { decryptSecret, encryptSecret, maskSecret } from '@/lib/crypto';
import {
  ALL_API_SCOPES,
  DEFAULT_API_GATEWAY_CONFIG,
  type ApiAuditLogEntry,
  type ApiGatewayConfig,
  type ApiKeySummary,
  type ApiScope,
  type McpAuthType,
  type McpConnectionSummary,
  type McpDiscoveredTool,
} from '@/lib/integration-types';

const CONFIG_COLLECTION = 'admin_settings';
const CONFIG_DOC_ID = 'api_integration';
const KEYS_COLLECTION = 'api_keys';
const MCP_COLLECTION = 'mcp_connections';
const AUDIT_COLLECTION = 'api_audit_logs';

const VALID_SCOPE_SET = new Set<string>(ALL_API_SCOPES);

export function sanitizeScopes(input: unknown): ApiScope[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<ApiScope>();
  for (const raw of input) {
    if (typeof raw === 'string' && VALID_SCOPE_SET.has(raw)) {
      seen.add(raw as ApiScope);
    }
  }
  return Array.from(seen);
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey.trim(), 'utf8').digest('hex');
}

export function generateRawApiKey(): {
  rawKey: string;
  prefix: string;
  last4: string;
  keyHash: string;
} {
  const token = crypto.randomBytes(24).toString('base64url');
  const rawKey = `emv_live_${token}`;
  return {
    rawKey,
    prefix: rawKey.slice(0, 14),
    last4: rawKey.slice(-4),
    keyHash: hashApiKey(rawKey),
  };
}

export async function getApiGatewayConfig(): Promise<ApiGatewayConfig> {
  try {
    const doc = await findOne(CONFIG_COLLECTION, { _id: CONFIG_DOC_ID } as any);
    if (!doc) return { ...DEFAULT_API_GATEWAY_CONFIG };
    return {
      apiEnabled: doc.apiEnabled ?? DEFAULT_API_GATEWAY_CONFIG.apiEnabled,
      mcpServerEnabled: doc.mcpServerEnabled ?? DEFAULT_API_GATEWAY_CONFIG.mcpServerEnabled,
      globalRateLimitPerMin:
        typeof doc.globalRateLimitPerMin === 'number' && doc.globalRateLimitPerMin >= 10
          ? Math.min(5000, Math.floor(doc.globalRateLimitPerMin))
          : DEFAULT_API_GATEWAY_CONFIG.globalRateLimitPerMin,
      allowedOrigins: Array.isArray(doc.allowedOrigins)
        ? doc.allowedOrigins.filter((v: unknown): v is string => typeof v === 'string' && v.trim().length > 0)
        : [],
      auditLoggingEnabled: doc.auditLoggingEnabled ?? DEFAULT_API_GATEWAY_CONFIG.auditLoggingEnabled,
      updatedAt: doc.updatedAt,
    };
  } catch {
    return { ...DEFAULT_API_GATEWAY_CONFIG };
  }
}

export async function saveApiGatewayConfig(partial: Partial<ApiGatewayConfig>): Promise<ApiGatewayConfig> {
  const current = await getApiGatewayConfig();
  const next: ApiGatewayConfig = {
    apiEnabled: partial.apiEnabled ?? current.apiEnabled,
    mcpServerEnabled: partial.mcpServerEnabled ?? current.mcpServerEnabled,
    globalRateLimitPerMin:
      typeof partial.globalRateLimitPerMin === 'number'
        ? Math.min(5000, Math.max(10, Math.floor(partial.globalRateLimitPerMin)))
        : current.globalRateLimitPerMin,
    allowedOrigins: Array.isArray(partial.allowedOrigins)
      ? Array.from(new Set(partial.allowedOrigins.map((o) => o.trim()).filter(Boolean)))
      : current.allowedOrigins,
    auditLoggingEnabled: partial.auditLoggingEnabled ?? current.auditLoggingEnabled,
    updatedAt: new Date().toISOString(),
  };

  await updateOne(CONFIG_COLLECTION, { _id: CONFIG_DOC_ID } as any, next, true);
  return next;
}

export function toApiKeySummary(doc: Record<string, any>): ApiKeySummary {
  return {
    id: String(doc._id || doc.id),
    name: String(doc.name || 'Unnamed Key'),
    prefix: String(doc.prefix || 'emv_live_'),
    last4: String(doc.last4 || '••••'),
    scopes: sanitizeScopes(doc.scopes),
    enabled: doc.enabled !== false,
    rateLimitPerMin: typeof doc.rateLimitPerMin === 'number' ? doc.rateLimitPerMin : 60,
    allowedIps: Array.isArray(doc.allowedIps) ? doc.allowedIps : [],
    expiresAt: typeof doc.expiresAt === 'string' ? doc.expiresAt : null,
    requestCount: typeof doc.requestCount === 'number' ? doc.requestCount : 0,
    lastUsedAt: typeof doc.lastUsedAt === 'string' ? doc.lastUsedAt : null,
    createdAt: typeof doc.createdAt === 'string' ? doc.createdAt : new Date().toISOString(),
    createdBy: typeof doc.createdBy === 'string' ? doc.createdBy : undefined,
  };
}

export async function listApiKeySummaries(): Promise<ApiKeySummary[]> {
  const docs = await findMany('api_keys', {}, { createdAt: -1 }, 100);
  return docs.map(toApiKeySummary);
}

export function toMcpConnectionSummary(doc: Record<string, any>): McpConnectionSummary {
  const encryptedSecret = typeof doc.encryptedSecret === 'string' ? doc.encryptedSecret : '';
  const hasSecret = Boolean(encryptedSecret);
  const discoveredTools: McpDiscoveredTool[] = Array.isArray(doc.discoveredTools)
    ? doc.discoveredTools.map((t: any) => ({
        name: String(t?.name || ''),
        description: typeof t?.description === 'string' ? t.description : undefined,
      })).filter((t: McpDiscoveredTool) => t.name.length > 0)
    : [];

  return {
    id: String(doc._id || doc.id),
    name: String(doc.name || 'MCP Server'),
    url: String(doc.url || ''),
    description: String(doc.description || ''),
    authType: (['none', 'bearer', 'header'].includes(doc.authType) ? doc.authType : 'none') as McpAuthType,
    headerName: String(doc.headerName || 'Authorization'),
    secretMask: hasSecret ? maskSecret(encryptedSecret) : '',
    hasSecret,
    enabled: doc.enabled !== false,
    status: doc.status === 'connected' || doc.status === 'error' ? doc.status : 'untested',
    latencyMs: typeof doc.latencyMs === 'number' ? doc.latencyMs : undefined,
    discoveredTools,
    lastTestedAt: typeof doc.lastTestedAt === 'string' ? doc.lastTestedAt : null,
    lastError: typeof doc.lastError === 'string' ? doc.lastError : null,
    createdAt: typeof doc.createdAt === 'string' ? doc.createdAt : new Date().toISOString(),
    updatedAt: typeof doc.updatedAt === 'string' ? doc.updatedAt : new Date().toISOString(),
  };
}

export async function listMcpConnections(): Promise<McpConnectionSummary[]> {
  const docs = await findMany(MCP_COLLECTION, {}, { updatedAt: -1 }, 100);
  return docs.map(toMcpConnectionSummary);
}

export async function logApiAudit(entry: Omit<ApiAuditLogEntry, 'id' | 'createdAt'>): Promise<void> {
  try {
    const id = crypto.randomUUID();
    await insertOne(AUDIT_COLLECTION, {
      _id: id,
      ...entry,
      createdAt: new Date().toISOString(),
    } as any);

    // Keep audit collection bounded cleanly to recent 250 entries
    const db = await getMongoDb();
    const excess = await db
      .collection(AUDIT_COLLECTION)
      .find({}, { projection: { _id: 1 } })
      .sort({ createdAt: -1 })
      .skip(250)
      .toArray();
    if (excess.length > 0) {
      await db.collection(AUDIT_COLLECTION).deleteMany({
        _id: { $in: excess.map((d) => d._id) },
      });
    }
  } catch {
    // Non-blocking audit logging
  }
}

export async function listApiAuditLogs(limit = 30): Promise<ApiAuditLogEntry[]> {
  const docs = await findMany(AUDIT_COLLECTION, {}, { createdAt: -1 }, limit);
  return docs.map((d: any) => ({
    id: String(d._id || d.id),
    channel: d.channel === 'mcp' || d.channel === 'mcp-outbound' ? d.channel : 'api',
    method: String(d.method || 'GET'),
    target: String(d.target || '/api/v1'),
    status: typeof d.status === 'number' ? d.status : 200,
    keyPrefix: typeof d.keyPrefix === 'string' ? d.keyPrefix : undefined,
    keyName: typeof d.keyName === 'string' ? d.keyName : undefined,
    ip: typeof d.ip === 'string' ? d.ip : undefined,
    message: typeof d.message === 'string' ? d.message : undefined,
    createdAt: typeof d.createdAt === 'string' ? d.createdAt : new Date().toISOString(),
  }));
}

export async function findPaginatedCollection(
  collectionName: string,
  filter: Record<string, any>,
  options: {
    sort?: Record<string, 1 | -1>;
    page: number;
    limit: number;
    projection?: Record<string, 0 | 1>;
  }
): Promise<{ items: any[]; total: number }> {
  const db = await getMongoDb();
  const col = db.collection(collectionName);
  const skip = Math.max(0, (options.page - 1) * options.limit);

  const [docs, total] = await Promise.all([
    col
      .find(filter, options.projection ? { projection: options.projection } : undefined)
      .sort(options.sort || { createdAt: -1 })
      .skip(skip)
      .limit(options.limit)
      .toArray(),
    col.countDocuments(filter),
  ]);

  const items = docs.map((d: any) => {
    const id = d?._id ? String(d._id) : undefined;
    return {
      ...d,
      ...(id ? { _id: id, id: d.id || id } : {}),
    };
  });

  return { items, total };
}

export function buildApiCorsHeaders(req: Request | NextRequest, config: ApiGatewayConfig): Record<string, string> {
  const origin = req.headers.get('origin');
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-API-Key, Mcp-Session-Id',
    'Vary': 'Origin',
    'X-Content-Type-Options': 'nosniff',
  };

  if (origin && config.allowedOrigins.length > 0) {
    if (config.allowedOrigins.includes('*')) {
      headers['Access-Control-Allow-Origin'] = '*';
    } else if (config.allowedOrigins.includes(origin)) {
      headers['Access-Control-Allow-Origin'] = origin;
    }
  }

  return headers;
}

export function apiJsonResponse(
  req: Request | NextRequest,
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {},
  config?: ApiGatewayConfig
): NextResponse {
  const cors = config ? buildApiCorsHeaders(req, config) : { 'X-Content-Type-Options': 'nosniff' };
  return NextResponse.json(body, {
    status: init.status ?? 200,
    headers: {
      ...cors,
      ...(init.headers || {}),
    },
  });
}

export async function handleApiOptions(req: NextRequest): Promise<NextResponse> {
  const config = await getApiGatewayConfig();
  return new NextResponse(null, {
    status: 204,
    headers: buildApiCorsHeaders(req, config),
  });
}

function timingSafeHexEquals(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

function extractPresentedApiKey(req: Request | NextRequest): string | null {
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const xApiKey = req.headers.get('x-api-key');
  if (xApiKey && xApiKey.trim()) {
    return xApiKey.trim();
  }
  return null;
}

export type VerifiedApiContext = {
  config: ApiGatewayConfig;
  key: ApiKeySummary;
  ip: string;
  rateHeaders: Record<string, string>;
};

export async function authenticateApiRequest(
  req: NextRequest,
  requiredScope?: ApiScope,
  options: { channel?: 'api' | 'mcp' } = {}
): Promise<{ ok: true; ctx: VerifiedApiContext } | { ok: false; response: NextResponse }> {
  const channel = options.channel || 'api';
  const target = req.nextUrl.pathname;
  const ip = getClientIp(req);
  const config = await getApiGatewayConfig();

  const fail = async (status: number, error: string, extraHeaders: Record<string, string> = {}, keyMeta?: { prefix?: string; name?: string }) => {
    if (config.auditLoggingEnabled) {
      void logApiAudit({
        channel,
        method: req.method,
        target,
        status,
        keyPrefix: keyMeta?.prefix,
        keyName: keyMeta?.name,
        ip,
        message: error,
      });
    }
    return {
      ok: false as const,
      response: apiJsonResponse(req, { error }, { status, headers: extraHeaders }, config),
    };
  };

  if (channel === 'api' && !config.apiEnabled) {
    return fail(503, 'Application API Gateway is currently disabled by administrator.');
  }
  if (channel === 'mcp' && !config.mcpServerEnabled) {
    return fail(503, 'Application MCP Server is currently disabled by administrator.');
  }

  // Enforce strict origin allowlist if browser Origin header is present and allowlist is configured
  const origin = req.headers.get('origin');
  if (origin && config.allowedOrigins.length > 0) {
    const allowed = config.allowedOrigins.includes('*') || config.allowedOrigins.includes(origin);
    if (!allowed) {
      return fail(403, `Origin "${origin}" is not in the API CORS allowlist.`);
    }
  }

  // Global API gateway rate limit check
  const globalLimit = checkRateLimit(`${channel}:global:${ip}`, config.globalRateLimitPerMin, 60_000);
  if (!globalLimit.allowed) {
    return fail(
      429,
      'Global API rate limit exceeded. Please retry later.',
      {
        'Retry-After': String(globalLimit.retryAfterSeconds),
        'X-RateLimit-Limit': String(globalLimit.limit),
        'X-RateLimit-Remaining': '0',
      }
    );
  }

  const rawKey = extractPresentedApiKey(req);
  if (!rawKey || !rawKey.startsWith('emv_live_')) {
    return fail(401, 'Missing or invalid API key. Provide Authorization: Bearer emv_live_... or X-API-Key.');
  }

  const candidateHash = hashApiKey(rawKey);
  const keyDoc = await findOne(KEYS_COLLECTION, { keyHash: candidateHash } as any);
  if (!keyDoc || !timingSafeHexEquals(String(keyDoc.keyHash || ''), candidateHash)) {
    return fail(401, 'Invalid or revoked API key.');
  }

  const summary = toApiKeySummary(keyDoc);
  if (!summary.enabled) {
    return fail(403, 'This API key is currently disabled.', {}, { prefix: summary.prefix, name: summary.name });
  }

  if (summary.expiresAt && new Date(summary.expiresAt).getTime() <= Date.now()) {
    return fail(401, 'This API key has expired.', {}, { prefix: summary.prefix, name: summary.name });
  }

  if (summary.allowedIps.length > 0 && !summary.allowedIps.includes(ip)) {
    return fail(403, `Client IP "${ip}" is not permitted for this API key.`, {}, { prefix: summary.prefix, name: summary.name });
  }

  const keyLimit = checkRateLimit(`${channel}:key:${summary.id}`, summary.rateLimitPerMin, 60_000);
  const rateHeaders: Record<string, string> = {
    'X-RateLimit-Limit': String(keyLimit.limit),
    'X-RateLimit-Remaining': String(keyLimit.remaining),
    'X-RateLimit-Reset': String(Math.ceil(keyLimit.resetAt / 1000)),
  };

  if (!keyLimit.allowed) {
    return fail(
      429,
      'API key rate limit exceeded.',
      { ...rateHeaders, 'Retry-After': String(keyLimit.retryAfterSeconds) },
      { prefix: summary.prefix, name: summary.name }
    );
  }

  if (requiredScope && !summary.scopes.includes(requiredScope)) {
    return fail(
      403,
      `Insufficient permissions. Missing required scope: "${requiredScope}".`,
      rateHeaders,
      { prefix: summary.prefix, name: summary.name }
    );
  }

  // Update key usage counter asynchronously
  void updateOne(KEYS_COLLECTION, { _id: summary.id } as any, {
    requestCount: { _increment: 1 },
    lastUsedAt: new Date().toISOString(),
  }).catch(() => {});

  if (config.auditLoggingEnabled) {
    void logApiAudit({
      channel,
      method: req.method,
      target,
      status: 200,
      keyPrefix: summary.prefix,
      keyName: summary.name,
      ip,
    });
  }

  return {
    ok: true,
    ctx: {
      config,
      key: summary,
      ip,
      rateHeaders,
    },
  };
}

export async function createEncryptedMcpSecret(plainSecret?: string): Promise<string> {
  if (!plainSecret || !plainSecret.trim()) return '';
  return encryptSecret(plainSecret.trim());
}

export async function decryptMcpSecret(encryptedSecret?: string): Promise<string> {
  if (!encryptedSecret) return '';
  return decryptSecret(encryptedSecret);
}
