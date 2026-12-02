import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/server-auth';
import { deleteOne, findOne, insertOne, updateOne } from '@/lib/mongodb';
import { assertSafePublicUrl } from '@/lib/security-server';
import { isMaskedSecret } from '@/lib/crypto';
import { createEncryptedMcpSecret, toMcpConnectionSummary } from '@/lib/api-gateway';

const upsertMcpSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(2, 'Connection name is required').max(80),
  url: z.string().trim().url('A valid public https:// or http:// MCP endpoint URL is required').max(500),
  description: z.string().trim().max(300).optional().default(''),
  authType: z.enum(['none', 'bearer', 'header']).default('bearer'),
  headerName: z.string().trim().max(80).optional().default('Authorization'),
  secret: z.string().max(1000).optional().default(''),
  enabled: z.boolean().optional().default(true),
});

const patchMcpSchema = z.object({
  id: z.string().min(1),
  enabled: z.boolean(),
});

const BLOCKED_CUSTOM_HEADERS = new Set(['host', 'content-length', 'connection', 'cookie', 'origin', 'referer']);

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = upsertMcpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid MCP connection details.' },
        { status: 400 }
      );
    }

    // Strict SSRF validation: third-party MCP servers must resolve to public non-reserved IPs
    try {
      await assertSafePublicUrl(parsed.data.url, { allowLocalhost: false });
    } catch (ssrfErr: any) {
      return NextResponse.json(
        { error: ssrfErr?.message || 'Blocked unsafe third-party MCP URL.' },
        { status: 400 }
      );
    }

    const cleanHeaderName = (parsed.data.headerName || 'Authorization').replace(/[\r\n:]/g, '').trim() || 'Authorization';
    if (parsed.data.authType === 'header' && BLOCKED_CUSTOM_HEADERS.has(cleanHeaderName.toLowerCase())) {
      return NextResponse.json(
        { error: `Header "${cleanHeaderName}" is restricted for security reasons.` },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();

    if (parsed.data.id) {
      const existing = await findOne('mcp_connections', { _id: parsed.data.id } as any);
      if (!existing) {
        return NextResponse.json({ error: 'MCP connection not found.' }, { status: 404 });
      }

      let encryptedSecret = existing.encryptedSecret || '';
      if (parsed.data.authType === 'none') {
        encryptedSecret = '';
      } else if (parsed.data.secret && !isMaskedSecret(parsed.data.secret)) {
        encryptedSecret = await createEncryptedMcpSecret(parsed.data.secret);
      }

      const updates = {
        name: parsed.data.name,
        url: parsed.data.url.trim(),
        description: parsed.data.description,
        authType: parsed.data.authType,
        headerName: parsed.data.authType === 'bearer' ? 'Authorization' : cleanHeaderName,
        encryptedSecret,
        enabled: parsed.data.enabled,
        updatedAt: now,
      };

      await updateOne('mcp_connections', { _id: parsed.data.id } as any, updates);
      const refreshed = await findOne('mcp_connections', { _id: parsed.data.id } as any);
      return NextResponse.json({ connection: toMcpConnectionSummary(refreshed || { ...existing, ...updates }) });
    }

    const id = crypto.randomUUID();
    const encryptedSecret =
      parsed.data.authType === 'none' || !parsed.data.secret
        ? ''
        : await createEncryptedMcpSecret(parsed.data.secret);

    const record = {
      _id: id,
      name: parsed.data.name,
      url: parsed.data.url.trim(),
      description: parsed.data.description,
      authType: parsed.data.authType,
      headerName: parsed.data.authType === 'bearer' ? 'Authorization' : cleanHeaderName,
      encryptedSecret,
      enabled: parsed.data.enabled,
      status: 'untested',
      discoveredTools: [],
      lastTestedAt: null,
      lastError: null,
      createdAt: now,
      updatedAt: now,
    };

    await insertOne('mcp_connections', record as any);
    return NextResponse.json({ connection: toMcpConnectionSummary(record) }, { status: 201 });
  } catch (error: any) {
    console.error('Failed to save MCP connection:', error);
    return NextResponse.json(
      { error: error?.message || 'Could not save third-party MCP connection.' },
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
    const parsed = patchMcpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid update payload.' }, { status: 400 });
    }

    const existing = await findOne('mcp_connections', { _id: parsed.data.id } as any);
    if (!existing) {
      return NextResponse.json({ error: 'MCP connection not found.' }, { status: 404 });
    }

    await updateOne('mcp_connections', { _id: parsed.data.id } as any, {
      enabled: parsed.data.enabled,
      updatedAt: new Date().toISOString(),
    });
    const refreshed = await findOne('mcp_connections', { _id: parsed.data.id } as any);
    return NextResponse.json({ connection: toMcpConnectionSummary(refreshed || existing) });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Failed to toggle MCP connection.' }, { status: 500 });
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
      return NextResponse.json({ error: 'Missing MCP connection ID.' }, { status: 400 });
    }

    const result = await deleteOne('mcp_connections', { _id: id } as any);
    if (!result.deletedCount) {
      return NextResponse.json({ error: 'MCP connection not found.' }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, id });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Could not delete MCP connection.' }, { status: 500 });
  }
}
