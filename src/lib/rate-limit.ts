import { NextRequest, NextResponse } from 'next/server';

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

interface RateLimitStore {
  buckets: Map<string, RateLimitEntry>;
  lastCleanup: number;
}

const globalStore = globalThis as typeof globalThis & { __emvRateLimitStore?: RateLimitStore };

function getStore(): RateLimitStore {
  if (!globalStore.__emvRateLimitStore) {
    globalStore.__emvRateLimitStore = {
      buckets: new Map(),
      lastCleanup: Date.now(),
    };
  }
  return globalStore.__emvRateLimitStore;
}

export function getClientIp(req: Request | NextRequest): string {
  const cfIp = req.headers.get('cf-connecting-ip');
  if (cfIp) return cfIp.split(',')[0].trim();

  const realIp = req.headers.get('x-real-ip');
  if (realIp) return realIp.split(',')[0].trim();

  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();

  return 'unknown';
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  limit: number;
  resetAt: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): RateLimitResult {
  const store = getStore();
  const now = Date.now();

  // Periodic cleanup + hard cap to prevent unbounded Map growth under DDoS
  if (now - store.lastCleanup > 60_000 || store.buckets.size > 15_000) {
    for (const [k, entry] of store.buckets.entries()) {
      if (entry.resetAt <= now) {
        store.buckets.delete(k);
      }
    }
    if (store.buckets.size > 20_000) {
      const overflow = store.buckets.size - 18_000;
      let removed = 0;
      for (const k of store.buckets.keys()) {
        store.buckets.delete(k);
        removed += 1;
        if (removed >= overflow) break;
      }
    }
    store.lastCleanup = now;
  }

  const existing = store.buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    const resetAt = now + windowMs;
    store.buckets.set(key, { count: 1, resetAt });
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - 1),
      limit: maxRequests,
      resetAt,
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }

  existing.count += 1;
  const remaining = Math.max(0, maxRequests - existing.count);
  const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));

  return {
    allowed: existing.count <= maxRequests,
    remaining,
    limit: maxRequests,
    resetAt: existing.resetAt,
    retryAfterSeconds,
  };
}

export function enforceRateLimit(
  req: Request | NextRequest,
  bucket: string,
  maxRequests: number,
  windowMs: number
): NextResponse | null {
  const ip = getClientIp(req);
  const res = checkRateLimit(`${bucket}:${ip}`, maxRequests, windowMs);
  if (res.allowed) return null;

  return NextResponse.json(
    {
      success: false,
      error: 'Too many requests. Please slow down and try again shortly.',
      retryAfterSeconds: res.retryAfterSeconds,
    },
    {
      status: 429,
      headers: {
        'Retry-After': String(res.retryAfterSeconds),
        'X-RateLimit-Limit': String(res.limit),
        'X-RateLimit-Remaining': '0',
        'X-RateLimit-Reset': String(Math.ceil(res.resetAt / 1000)),
      },
    }
  );
}
