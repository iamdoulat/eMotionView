export const API_SCOPE_DEFINITIONS = [
  {
    id: 'catalog:read',
    label: 'Catalog Read',
    description: 'Read products, categories, brands, and public reviews',
  },
  {
    id: 'catalog:write',
    label: 'Catalog Write',
    description: 'Create, update, and delete products, stock, and categories',
  },
  {
    id: 'orders:read',
    label: 'Orders Read',
    description: 'List and inspect customer orders and tracking numbers',
  },
  {
    id: 'orders:write',
    label: 'Orders Write',
    description: 'Update order fulfillment and payment statuses',
  },
  {
    id: 'customers:read',
    label: 'Customers Read',
    description: 'Read non-sensitive customer directory records',
  },
  {
    id: 'analytics:read',
    label: 'Analytics Read',
    description: 'Read revenue, order volume, and inventory metrics',
  },
  {
    id: 'ai:execute',
    label: 'AI Execute',
    description: 'Invoke configured AI generation and extraction flows',
  },
  {
    id: 'mcp:access',
    label: 'MCP Server Access',
    description: 'Connect external MCP clients to eMotionView tools & resources',
  },
] as const;

export type ApiScope = (typeof API_SCOPE_DEFINITIONS)[number]['id'];

export const ALL_API_SCOPES: ApiScope[] = API_SCOPE_DEFINITIONS.map((s) => s.id);

export type ApiGatewayConfig = {
  apiEnabled: boolean;
  mcpServerEnabled: boolean;
  globalRateLimitPerMin: number;
  allowedOrigins: string[];
  auditLoggingEnabled: boolean;
  updatedAt?: string;
};

export const DEFAULT_API_GATEWAY_CONFIG: ApiGatewayConfig = {
  apiEnabled: true,
  mcpServerEnabled: true,
  globalRateLimitPerMin: 120,
  allowedOrigins: [],
  auditLoggingEnabled: true,
};

export type ApiKeySummary = {
  id: string;
  name: string;
  prefix: string;
  last4: string;
  scopes: ApiScope[];
  enabled: boolean;
  rateLimitPerMin: number;
  allowedIps: string[];
  expiresAt: string | null;
  requestCount: number;
  lastUsedAt: string | null;
  createdAt: string;
  createdBy?: string;
};

export type McpAuthType = 'none' | 'bearer' | 'header';

export type McpDiscoveredTool = {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
};

export type McpConnectionSummary = {
  id: string;
  name: string;
  url: string;
  description: string;
  authType: McpAuthType;
  headerName: string;
  secretMask: string;
  hasSecret: boolean;
  enabled: boolean;
  status: 'connected' | 'error' | 'untested';
  latencyMs?: number;
  discoveredTools: McpDiscoveredTool[];
  lastTestedAt?: string | null;
  lastError?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ApiAuditLogEntry = {
  id: string;
  channel: 'api' | 'mcp' | 'mcp-outbound';
  method: string;
  target: string;
  status: number;
  keyPrefix?: string;
  keyName?: string;
  ip?: string;
  message?: string;
  createdAt: string;
};

export const APPLICATION_API_ENDPOINTS = [
  { method: 'GET', path: '/api/v1', scope: 'Any Valid Key', summary: 'Gateway health check & caller token capabilities' },
  { method: 'GET', path: '/api/v1/products', scope: 'catalog:read', summary: 'Search, filter & paginate store products' },
  { method: 'POST', path: '/api/v1/products', scope: 'catalog:write', summary: 'Create a new product in catalog' },
  { method: 'PATCH', path: '/api/v1/products/[id]', scope: 'catalog:write', summary: 'Update pricing, stock, status, or metadata' },
  { method: 'DELETE', path: '/api/v1/products/[id]', scope: 'catalog:write', summary: 'Delete a product by ID' },
  { method: 'GET', path: '/api/v1/categories', scope: 'catalog:read', summary: 'List store categories' },
  { method: 'POST', path: '/api/v1/categories', scope: 'catalog:write', summary: 'Create a store category' },
  { method: 'GET', path: '/api/v1/orders', scope: 'orders:read', summary: 'List orders with status filtering' },
  { method: 'PATCH', path: '/api/v1/orders/[id]', scope: 'orders:write', summary: 'Update order fulfillment, payment status, or tracking' },
  { method: 'GET', path: '/api/v1/customers', scope: 'customers:read', summary: 'List safe customer directory profiles' },
  { method: 'GET', path: '/api/v1/analytics', scope: 'analytics:read', summary: 'Fetch store revenue, orders, and stock metrics' },
  { method: 'POST', path: '/api/v1/ai/generate', scope: 'ai:execute', summary: 'Generate product/category copy via configured AI' },
] as const;

export const APPLICATION_MCP_TOOLS = [
  { name: 'search_products', scope: 'mcp:access', description: 'Search catalog products by keyword, category, or stock status' },
  { name: 'get_product', scope: 'mcp:access', description: 'Fetch full details for a product by ID or permalink' },
  { name: 'list_categories', scope: 'mcp:access', description: 'List storefront product categories and hierarchy' },
  { name: 'list_orders', scope: 'mcp:access', description: 'List recent store orders with optional status filter' },
  { name: 'get_order', scope: 'mcp:access', description: 'Inspect an order by ID or order number' },
  { name: 'get_store_analytics', scope: 'mcp:access', description: 'Retrieve store revenue, order, customer, and low-stock totals' },
  { name: 'update_product_stock', scope: 'mcp:access + catalog:write', description: 'Adjust stock quantity or availability status of a product' },
  { name: 'update_order_status', scope: 'mcp:access + orders:write', description: 'Update an order fulfillment status or payment status' },
  { name: 'generate_store_copy', scope: 'mcp:access + ai:execute', description: 'Generate AI copy using the configured store LLM provider' },
] as const;
