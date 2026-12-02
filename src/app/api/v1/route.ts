import { NextRequest } from 'next/server';
import { apiJsonResponse, authenticateApiRequest, handleApiOptions } from '@/lib/api-gateway';
import { APPLICATION_API_ENDPOINTS } from '@/lib/integration-types';

export async function OPTIONS(req: NextRequest) {
  return handleApiOptions(req);
}

export async function GET(req: NextRequest) {
  const auth = await authenticateApiRequest(req);
  if (!auth.ok) return auth.response;

  const { ctx } = auth;
  return apiJsonResponse(
    req,
    {
      ok: true,
      service: 'eMotionView Application API v1',
      authenticatedKey: {
        name: ctx.key.name,
        prefix: ctx.key.prefix,
        scopes: ctx.key.scopes,
        rateLimitPerMin: ctx.key.rateLimitPerMin,
      },
      mcpEndpoint: '/api/mcp',
      endpoints: APPLICATION_API_ENDPOINTS,
    },
    { headers: ctx.rateHeaders },
    ctx.config
  );
}
