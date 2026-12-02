import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/server-auth';
import { findOne, updateOne } from '@/lib/mongodb';
import { assertSafePublicUrl, readResponseTextWithLimit } from '@/lib/security-server';
import { isMaskedSecret } from '@/lib/crypto';
import { decryptMcpSecret, logApiAudit, toMcpConnectionSummary } from '@/lib/api-gateway';
import type { McpDiscoveredTool } from '@/lib/integration-types';

const testMcpSchema = z.object({
  id: z.string().optional(),
  url: z.string().trim().url().optional(),
  authType: z.enum(['none', 'bearer', 'header']).optional(),
  headerName: z.string().max(80).optional(),
  secret: z.string().max(1000).optional(),
});

function parseMcpRpcPayload(rawText: string, contentType: string): any {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  if (contentType.includes('text/event-stream') || trimmed.startsWith('event:') || trimmed.startsWith('data:')) {
    const dataLines = trimmed
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
      .filter((d) => d && d !== '[DONE]');

    for (let i = dataLines.length - 1; i >= 0; i--) {
      try {
        return JSON.parse(dataLines[i]);
      } catch {}
    }
  }

  return JSON.parse(trimmed);
}

async function sendMcpJsonRpc(
  endpointUrl: string,
  headers: Record<string, string>,
  method: string,
  params: Record<string, unknown>,
  rpcId: number
): Promise<{ payload: any; sessionId: string | null }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);

  try {
    const res = await fetch(endpointUrl, {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: rpcId,
        method,
        params,
      }),
      redirect: 'error',
      signal: controller.signal,
    });

    const text = await readResponseTextWithLimit(res, 1024 * 1024);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from MCP server: ${text.slice(0, 200)}`);
    }

    const sessionId = res.headers.get('mcp-session-id');
    const contentType = res.headers.get('content-type') || '';
    const payload = parseMcpRpcPayload(text, contentType);
    if (payload?.error) {
      throw new Error(payload.error.message || `MCP RPC error (${payload.error.code})`);
    }
    return { payload, sessionId };
  } finally {
    clearTimeout(timeout);
  }
}

export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  const start = Date.now();
  let connectionId: string | undefined;
  let targetUrl = '';

  try {
    const body = await req.json();
    const parsed = testMcpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid MCP test parameters.' }, { status: 400 });
    }

    connectionId = parsed.data.id;
    let existing: Record<string, any> | null = null;
    if (connectionId) {
      existing = await findOne('mcp_connections', { _id: connectionId } as any);
      if (!existing) {
        return NextResponse.json({ error: 'Saved MCP connection not found.' }, { status: 404 });
      }
    }

    targetUrl = parsed.data.url || existing?.url || '';
    if (!targetUrl) {
      return NextResponse.json({ error: 'MCP endpoint URL is required.' }, { status: 400 });
    }

    await assertSafePublicUrl(targetUrl, { allowLocalhost: false });

    const authType = parsed.data.authType || existing?.authType || 'none';
    const headerName = parsed.data.headerName || existing?.headerName || 'Authorization';
    let plainSecret = '';
    if (parsed.data.secret && !isMaskedSecret(parsed.data.secret)) {
      plainSecret = parsed.data.secret.trim();
    } else if (existing?.encryptedSecret) {
      plainSecret = await decryptMcpSecret(existing.encryptedSecret);
    }

    const headers: Record<string, string> = {};
    if (authType === 'bearer' && plainSecret) {
      headers['Authorization'] = `Bearer ${plainSecret}`;
    } else if (authType === 'header' && plainSecret) {
      headers[headerName.replace(/[\r\n:]/g, '').trim() || 'X-API-Key'] = plainSecret;
    }

    const initResult = await sendMcpJsonRpc(
      targetUrl,
      headers,
      'initialize',
      {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: { name: 'eMotionView-Admin-MCP-Client', version: '1.0.0' },
      },
      1
    );

    if (initResult.sessionId) {
      headers['Mcp-Session-Id'] = initResult.sessionId;
    }

    let discoveredTools: McpDiscoveredTool[] = [];
    try {
      const toolsResult = await sendMcpJsonRpc(targetUrl, headers, 'tools/list', {}, 2);
      const rawTools = toolsResult.payload?.result?.tools;
      if (Array.isArray(rawTools)) {
        discoveredTools = rawTools
          .slice(0, 100)
          .map((t: any) => ({
            name: String(t?.name || ''),
            description: typeof t?.description === 'string' ? t.description.slice(0, 240) : undefined,
          }))
          .filter((t: McpDiscoveredTool) => t.name.length > 0);
      }
    } catch {
      // Some minimal MCP endpoints only respond to initialize; treat initialize success as connected
    }

    const latencyMs = Date.now() - start;
    const now = new Date().toISOString();

    if (connectionId) {
      await updateOne('mcp_connections', { _id: connectionId } as any, {
        status: 'connected',
        latencyMs,
        discoveredTools,
        lastTestedAt: now,
        lastError: null,
        updatedAt: now,
      });
    }

    void logApiAudit({
      channel: 'mcp-outbound',
      method: 'POST',
      target: targetUrl,
      status: 200,
      keyName: existing?.name || 'Ad-hoc Test',
      message: `Discovered ${discoveredTools.length} MCP tools in ${latencyMs}ms`,
    });

    const refreshed = connectionId ? await findOne('mcp_connections', { _id: connectionId } as any) : null;
    return NextResponse.json({
      success: true,
      latencyMs,
      serverInfo: initResult.payload?.result?.serverInfo || null,
      protocolVersion: initResult.payload?.result?.protocolVersion || '2024-11-05',
      tools: discoveredTools,
      connection: refreshed ? toMcpConnectionSummary(refreshed) : null,
    });
  } catch (err: any) {
    const latencyMs = Date.now() - start;
    const message = err?.name === 'AbortError'
      ? 'MCP server connection timed out after 12s.'
      : (err?.message || 'Failed to connect to external MCP server.');

    if (connectionId) {
      await updateOne('mcp_connections', { _id: connectionId } as any, {
        status: 'error',
        latencyMs,
        lastTestedAt: new Date().toISOString(),
        lastError: message.slice(0, 300),
      }).catch(() => {});
    }

    if (targetUrl) {
      void logApiAudit({
        channel: 'mcp-outbound',
        method: 'POST',
        target: targetUrl,
        status: 502,
        message,
      });
    }

    return NextResponse.json(
      { success: false, error: message, latencyMs },
      { status: 502 }
    );
  }
}
