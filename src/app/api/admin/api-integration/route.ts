import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/server-auth';
import {
  getApiGatewayConfig,
  listApiAuditLogs,
  listApiKeySummaries,
  listMcpConnections,
  saveApiGatewayConfig,
} from '@/lib/api-gateway';

const updateGatewayConfigSchema = z.object({
  apiEnabled: z.boolean().optional(),
  mcpServerEnabled: z.boolean().optional(),
  globalRateLimitPerMin: z.number().int().min(10).max(5000).optional(),
  allowedOrigins: z.array(z.string().max(255)).max(50).optional(),
  auditLoggingEnabled: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const [config, keys, mcpConnections, auditLogs] = await Promise.all([
      getApiGatewayConfig(),
      listApiKeySummaries(),
      listMcpConnections(),
      listApiAuditLogs(30),
    ]);

    return NextResponse.json({
      config,
      keys,
      mcpConnections,
      auditLogs,
    });
  } catch (error: any) {
    console.error('Failed to load API integration state:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to load API & MCP integration settings.' },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = updateGatewayConfigSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid gateway configuration payload.' },
        { status: 400 }
      );
    }

    const updated = await saveApiGatewayConfig(parsed.data);
    return NextResponse.json({ config: updated });
  } catch (error: any) {
    console.error('Failed to update API gateway config:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to save API & MCP configuration.' },
      { status: 500 }
    );
  }
}
