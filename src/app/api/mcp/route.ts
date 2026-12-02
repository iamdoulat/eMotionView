import { NextRequest } from 'next/server';
import { z } from 'zod';
import {
  apiJsonResponse,
  authenticateApiRequest,
  handleApiOptions,
  type VerifiedApiContext,
} from '@/lib/api-gateway';
import { aggregate, countDocuments, findMany, findOne, updateOne } from '@/lib/mongodb';
import { escapeRegex, stripPublicProductSecrets } from '@/lib/security';
import { runStoreAiCompletion } from '@/lib/ai-server';
import type { ApiScope } from '@/lib/integration-types';

const MCP_PROTOCOL_VERSION = '2024-11-05';

const MCP_TOOL_SCHEMAS = [
  {
    name: 'search_products',
    description: 'Search catalog products by keyword, category, or stock limit.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Optional keyword to match product name, SKU, or brand' },
        category: { type: 'string', description: 'Optional category name filter' },
        limit: { type: 'number', description: 'Max products to return (1-50, default 10)' },
      },
    },
  },
  {
    name: 'get_product',
    description: 'Retrieve full details for a product by ID or permalink slug.',
    inputSchema: {
      type: 'object',
      properties: {
        idOrSlug: { type: 'string', description: 'Product ID or permalink' },
      },
      required: ['idOrSlug'],
    },
  },
  {
    name: 'list_categories',
    description: 'List all storefront product categories.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'list_orders',
    description: 'List recent store orders with optional fulfillment status filter.',
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', description: 'Filter status (Pending, Processing, Shipped, Delivered, Cancelled)' },
        limit: { type: 'number', description: 'Max orders to return (1-50, default 10)' },
      },
    },
  },
  {
    name: 'get_order',
    description: 'Inspect a store order by order ID or orderNumber.',
    inputSchema: {
      type: 'object',
      properties: {
        idOrOrderNumber: { type: 'string', description: 'Order _id or orderNumber' },
      },
      required: ['idOrOrderNumber'],
    },
  },
  {
    name: 'get_store_analytics',
    description: 'Fetch real-time store totals: products, low-stock count, orders, customers, and revenue.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'update_product_stock',
    description: 'Update stock quantity or status for a catalog product (requires catalog:write scope).',
    inputSchema: {
      type: 'object',
      properties: {
        idOrSlug: { type: 'string', description: 'Product ID or permalink' },
        stock: { type: 'number', description: 'New non-negative integer stock quantity' },
        status: { type: 'string', enum: ['active', 'draft', 'archived'] },
      },
      required: ['idOrSlug', 'stock'],
    },
  },
  {
    name: 'update_order_status',
    description: 'Update order status or tracking code (requires orders:write scope).',
    inputSchema: {
      type: 'object',
      properties: {
        idOrOrderNumber: { type: 'string', description: 'Order _id or orderNumber' },
        status: { type: 'string', enum: ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled', 'Returned'] },
        paymentStatus: { type: 'string', enum: ['Pending', 'Paid', 'Failed', 'Refunded'] },
        trackingCode: { type: 'string' },
      },
      required: ['idOrOrderNumber'],
    },
  },
  {
    name: 'generate_store_copy',
    description: 'Generate store marketing or product copy using the configured AI provider (requires ai:execute scope).',
    inputSchema: {
      type: 'object',
      properties: {
        targetName: { type: 'string', description: 'Product or topic title' },
        prompt: { type: 'string', description: 'Instruction for the AI writer' },
      },
      required: ['targetName'],
    },
  },
];

const MCP_RESOURCES = [
  {
    uri: 'emotionview://store/overview',
    name: 'Store Overview & Telemetry',
    description: 'Live summary of store products, orders, and revenue metrics.',
    mimeType: 'application/json',
  },
  {
    uri: 'emotionview://catalog/categories',
    name: 'Catalog Categories',
    description: 'Complete list of eMotionView product categories.',
    mimeType: 'application/json',
  },
];

function rpcResult(id: string | number | null | undefined, result: unknown) {
  return { jsonrpc: '2.0', id: id ?? null, result };
}

function rpcError(id: string | number | null | undefined, code: number, message: string) {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message } };
}

function requireExtraScope(ctx: VerifiedApiContext, scope: ApiScope) {
  if (!ctx.key.scopes.includes(scope)) {
    throw new Error(`Forbidden: API key lacks required "${scope}" scope for this MCP tool.`);
  }
}

async function executeMcpTool(name: string, args: Record<string, unknown>, ctx: VerifiedApiContext) {
  switch (name) {
    case 'search_products': {
      const parsed = z
        .object({
          query: z.string().optional(),
          category: z.string().optional(),
          limit: z.number().min(1).max(50).optional().default(10),
        })
        .parse(args || {});

      const filter: Record<string, any> = {};
      if (parsed.query?.trim()) {
        const rx = new RegExp(escapeRegex(parsed.query.trim()), 'i');
        filter.$or = [{ name: rx }, { sku: rx }, { brand: rx }];
      }
      if (parsed.category?.trim()) {
        filter.categories = { $regex: new RegExp(`^${escapeRegex(parsed.category.trim())}$`, 'i') };
      }

      const items = await findMany('products', filter, { createdAt: -1 }, parsed.limit);
      return items.map((p: any) => stripPublicProductSecrets(p));
    }

    case 'get_product': {
      const { idOrSlug } = z.object({ idOrSlug: z.string().min(1) }).parse(args || {});
      const product =
        (await findOne('products', { _id: idOrSlug } as any)) ||
        (await findOne('products', { permalink: idOrSlug } as any));
      if (!product) throw new Error(`Product "${idOrSlug}" not found.`);
      return stripPublicProductSecrets(product);
    }

    case 'list_categories': {
      return findMany('categories', {}, { name: 1 }, 200);
    }

    case 'list_orders': {
      const parsed = z
        .object({
          status: z.string().optional(),
          limit: z.number().min(1).max(50).optional().default(10),
        })
        .parse(args || {});
      const filter = parsed.status?.trim() ? { status: parsed.status.trim() } : {};
      return findMany('orders', filter, { createdAt: -1 }, parsed.limit);
    }

    case 'get_order': {
      const { idOrOrderNumber } = z.object({ idOrOrderNumber: z.string().min(1) }).parse(args || {});
      const order =
        (await findOne('orders', { _id: idOrOrderNumber } as any)) ||
        (await findOne('orders', { orderNumber: idOrOrderNumber } as any));
      if (!order) throw new Error(`Order "${idOrOrderNumber}" not found.`);
      return order;
    }

    case 'get_store_analytics': {
      const [products, lowStock, orders, customers, revRows] = await Promise.all([
        countDocuments('products', {}),
        countDocuments('products', { stock: { $lte: 5 } } as any),
        countDocuments('orders', {}),
        countDocuments('customers', {}),
        aggregate('orders', [
          { $match: { status: { $ne: 'Cancelled' } } },
          { $group: { _id: null, revenue: { $sum: { $ifNull: ['$total', '$totalAmount'] } } } },
        ]),
      ]);
      return {
        totalProducts: products,
        lowStockProducts: lowStock,
        totalOrders: orders,
        totalCustomers: customers,
        totalRevenue: Number(revRows?.[0]?.revenue || 0),
        timestamp: new Date().toISOString(),
      };
    }

    case 'update_product_stock': {
      requireExtraScope(ctx, 'catalog:write');
      const parsed = z
        .object({
          idOrSlug: z.string().min(1),
          stock: z.number().int().min(0),
          status: z.enum(['active', 'draft', 'archived']).optional(),
        })
        .parse(args || {});

      const existing =
        (await findOne('products', { _id: parsed.idOrSlug } as any)) ||
        (await findOne('products', { permalink: parsed.idOrSlug } as any));
      if (!existing) throw new Error(`Product "${parsed.idOrSlug}" not found.`);

      const updates: Record<string, any> = {
        stock: parsed.stock,
        updatedAt: new Date().toISOString(),
      };
      if (parsed.status) updates.status = parsed.status;
      await updateOne('products', { _id: existing._id } as any, updates);

      return { updated: true, id: existing._id, stock: parsed.stock, status: parsed.status || existing.status };
    }

    case 'update_order_status': {
      requireExtraScope(ctx, 'orders:write');
      const parsed = z
        .object({
          idOrOrderNumber: z.string().min(1),
          status: z.enum(['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled', 'Returned']).optional(),
          paymentStatus: z.enum(['Pending', 'Paid', 'Failed', 'Refunded']).optional(),
          trackingCode: z.string().max(120).optional(),
        })
        .parse(args || {});

      const existing =
        (await findOne('orders', { _id: parsed.idOrOrderNumber } as any)) ||
        (await findOne('orders', { orderNumber: parsed.idOrOrderNumber } as any));
      if (!existing) throw new Error(`Order "${parsed.idOrOrderNumber}" not found.`);

      const updates: Record<string, any> = { updatedAt: new Date().toISOString() };
      if (parsed.status) updates.status = parsed.status;
      if (parsed.paymentStatus) updates.paymentStatus = parsed.paymentStatus;
      if (parsed.trackingCode !== undefined) updates.trackingCode = parsed.trackingCode;

      await updateOne('orders', { _id: existing._id } as any, updates);
      return { updated: true, id: existing._id, ...updates };
    }

    case 'generate_store_copy': {
      requireExtraScope(ctx, 'ai:execute');
      const parsed = z
        .object({
          targetName: z.string().min(1).max(200),
          prompt: z.string().max(3000).optional(),
        })
        .parse(args || {});

      return runStoreAiCompletion({
        systemPrompt: 'You are an expert eCommerce copywriter for eMotionView.',
        userPrompt: parsed.prompt || `Write engaging storefront product copy for "${parsed.targetName}".`,
      });
    }

    default:
      throw new Error(`Unknown MCP tool: "${name}"`);
  }
}

export async function OPTIONS(req: NextRequest) {
  return handleApiOptions(req);
}

export async function GET(req: NextRequest) {
  const auth = await authenticateApiRequest(req, 'mcp:access', { channel: 'mcp' });
  if (!auth.ok) return auth.response;

  const { ctx } = auth;
  return apiJsonResponse(
    req,
    {
      name: 'eMotionView Store MCP Server',
      version: '1.0.0',
      protocolVersion: MCP_PROTOCOL_VERSION,
      transport: 'streamable-http',
      tools: MCP_TOOL_SCHEMAS.map((t) => ({ name: t.name, description: t.description })),
      resources: MCP_RESOURCES,
    },
    { headers: ctx.rateHeaders },
    ctx.config
  );
}

export async function POST(req: NextRequest) {
  const auth = await authenticateApiRequest(req, 'mcp:access', { channel: 'mcp' });
  if (!auth.ok) return auth.response;

  const { ctx } = auth;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return apiJsonResponse(
      req,
      rpcError(null, -32700, 'Parse error: Invalid JSON-RPC request body.'),
      { status: 400, headers: ctx.rateHeaders },
      ctx.config
    );
  }

  const { id, method, params } = body || {};
  if (!method || typeof method !== 'string') {
    return apiJsonResponse(
      req,
      rpcError(id, -32600, 'Invalid Request: "method" field is required.'),
      { status: 400, headers: ctx.rateHeaders },
      ctx.config
    );
  }

  try {
    if (method === 'initialize') {
      return apiJsonResponse(
        req,
        rpcResult(id, {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: {
            tools: { listChanged: false },
            resources: { subscribe: false, listChanged: false },
          },
          serverInfo: {
            name: 'eMotionView Store MCP Server',
            version: '1.0.0',
          },
        }),
        { headers: ctx.rateHeaders },
        ctx.config
      );
    }

    if (method === 'notifications/initialized' || method === 'initialized' || method === 'ping') {
      return apiJsonResponse(req, rpcResult(id, {}), { headers: ctx.rateHeaders }, ctx.config);
    }

    if (method === 'tools/list') {
      return apiJsonResponse(
        req,
        rpcResult(id, { tools: MCP_TOOL_SCHEMAS }),
        { headers: ctx.rateHeaders },
        ctx.config
      );
    }

    if (method === 'tools/call') {
      const toolName = String(params?.name || '');
      const toolArgs = (params?.arguments && typeof params.arguments === 'object') ? params.arguments : {};
      try {
        const resultData = await executeMcpTool(toolName, toolArgs, ctx);
        return apiJsonResponse(
          req,
          rpcResult(id, {
            content: [{ type: 'text', text: JSON.stringify(resultData, null, 2) }],
            isError: false,
          }),
          { headers: ctx.rateHeaders },
          ctx.config
        );
      } catch (toolErr: any) {
        return apiJsonResponse(
          req,
          rpcResult(id, {
            content: [{ type: 'text', text: toolErr?.message || 'Tool execution error.' }],
            isError: true,
          }),
          { headers: ctx.rateHeaders },
          ctx.config
        );
      }
    }

    if (method === 'resources/list') {
      return apiJsonResponse(
        req,
        rpcResult(id, { resources: MCP_RESOURCES }),
        { headers: ctx.rateHeaders },
        ctx.config
      );
    }

    if (method === 'resources/read') {
      const uri = String(params?.uri || '');
      if (uri === 'emotionview://store/overview') {
        const overview = await executeMcpTool('get_store_analytics', {}, ctx);
        return apiJsonResponse(
          req,
          rpcResult(id, {
            contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(overview, null, 2) }],
          }),
          { headers: ctx.rateHeaders },
          ctx.config
        );
      }
      if (uri === 'emotionview://catalog/categories') {
        const cats = await executeMcpTool('list_categories', {}, ctx);
        return apiJsonResponse(
          req,
          rpcResult(id, {
            contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(cats, null, 2) }],
          }),
          { headers: ctx.rateHeaders },
          ctx.config
        );
      }
      return apiJsonResponse(
        req,
        rpcError(id, -32602, `Resource not found: "${uri}"`),
        { status: 404, headers: ctx.rateHeaders },
        ctx.config
      );
    }

    return apiJsonResponse(
      req,
      rpcError(id, -32601, `Method not found: "${method}"`),
      { status: 404, headers: ctx.rateHeaders },
      ctx.config
    );
  } catch (err: any) {
    return apiJsonResponse(
      req,
      rpcError(id, -32603, err?.message || 'Internal MCP server error.'),
      { status: 500, headers: ctx.rateHeaders },
      ctx.config
    );
  }
}
