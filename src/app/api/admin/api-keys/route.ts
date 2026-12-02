import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/server-auth';
import { deleteOne, findOne, insertOne, updateOne } from '@/lib/mongodb';
import {
  generateRawApiKey,
  sanitizeScopes,
  toApiKeySummary,
} from '@/lib/api-gateway';
import { ALL_API_SCOPES } from '@/lib/integration-types';

const createKeySchema = z.object({
  name: z.string().trim().min(2, 'Key name must be at least 2 characters').max(80),
  scopes: z.array(z.enum(ALL_API_SCOPES as [string, ...string[]])).min(1, 'Select at least one permission scope'),
  rateLimitPerMin: z.number().int().min(5).max(3000).default(60),
  allowedIps: z.array(z.string().trim().max(64)).max(25).optional().default([]),
  expiresInDays: z.number().int().min(1).max(3650).nullable().optional().default(null),
});

const patchKeySchema = z.object({
  id: z.string().min(1, 'Key ID is required'),
  enabled: z.boolean().optional(),
  name: z.string().trim().min(2).max(80).optional(),
  scopes: z.array(z.enum(ALL_API_SCOPES as [string, ...string[]])).min(1).optional(),
  rateLimitPerMin: z.number().int().min(5).max(3000).optional(),
  allowedIps: z.array(z.string().trim().max(64)).max(25).optional(),
});

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = createKeySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid API key payload.' },
        { status: 400 }
      );
    }

    const { rawKey, prefix, last4, keyHash } = generateRawApiKey();
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const expiresAt = parsed.data.expiresInDays
      ? new Date(Date.now() + parsed.data.expiresInDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

    const record = {
      _id: id,
      name: parsed.data.name,
      prefix,
      last4,
      keyHash,
      scopes: sanitizeScopes(parsed.data.scopes),
      enabled: true,
      rateLimitPerMin: parsed.data.rateLimitPerMin,
      allowedIps: parsed.data.allowedIps.filter(Boolean),
      expiresAt,
      requestCount: 0,
      lastUsedAt: null,
      createdAt: now,
      createdBy: admin.email || admin.uid,
    };

    await insertOne('api_keys', record as any);

    // Raw API key is returned ONCE upon creation and never retrievable again
    return NextResponse.json({
      key: toApiKeySummary(record),
      rawKey,
    }, { status: 201 });
  } catch (error: any) {
    console.error('Failed to create API key:', error);
    return NextResponse.json(
      { error: error?.message || 'Could not create API key.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = patchKeySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid API key update payload.' },
        { status: 400 }
      );
    }

    const existing = await findOne('api_keys', { _id: parsed.data.id } as any);
    if (!existing) {
      return NextResponse.json({ error: 'API key not found.' }, { status: 404 });
    }

    const updates: Record<string, any> = {};
    if (typeof parsed.data.enabled === 'boolean') updates.enabled = parsed.data.enabled;
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.scopes !== undefined) updates.scopes = sanitizeScopes(parsed.data.scopes);
    if (parsed.data.rateLimitPerMin !== undefined) updates.rateLimitPerMin = parsed.data.rateLimitPerMin;
    if (parsed.data.allowedIps !== undefined) updates.allowedIps = parsed.data.allowedIps.filter(Boolean);

    await updateOne('api_keys', { _id: parsed.data.id } as any, updates);
    const refreshed = await findOne('api_keys', { _id: parsed.data.id } as any);
    return NextResponse.json({ key: toApiKeySummary(refreshed || { ...existing, ...updates }) });
  } catch (error: any) {
    console.error('Failed to update API key:', error);
    return NextResponse.json(
      { error: error?.message || 'Could not update API key.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const id = req.nextUrl.searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Missing API key ID.' }, { status: 400 });
    }

    const result = await deleteOne('api_keys', { _id: id } as any);
    if (!result.deletedCount) {
      return NextResponse.json({ error: 'API key not found.' }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, id });
  } catch (error: any) {
    console.error('Failed to delete API key:', error);
    return NextResponse.json(
      { error: error?.message || 'Could not delete API key.' },
      { status: 500 }
    );
  }
}
