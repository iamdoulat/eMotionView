export type StaffRole = 'Admin' | 'Manager' | 'Staff';

export interface PermissionItem {
  id: string;
  label: string;
  description: string;
  routes: string[];
  sensitive?: boolean;
}

export interface PermissionGroup {
  id: string;
  group: string;
  subtitle: string;
  items: PermissionItem[];
}

export const PERMISSION_GROUPS: PermissionGroup[] = [
  {
    id: 'overview',
    group: 'Dashboard & Insights',
    subtitle: 'Store KPIs, sales analytics, and reporting',
    items: [
      {
        id: 'view_dashboard',
        label: 'Dashboard Overview',
        description: 'View main admin dashboard metrics and operational widgets',
        routes: ['/admin'],
      },
      {
        id: 'view_analytics',
        label: 'Sales Analytics',
        description: 'Inspect conversion funnels, revenue trends, and order charts',
        routes: ['/admin/analytics'],
      },
      {
        id: 'view_reports',
        label: 'Financial & Export Reports',
        description: 'Access revenue summaries and data export insights',
        routes: ['/admin/reports'],
      },
    ],
  },
  {
    id: 'orders_support',
    group: 'Orders, Carts & Support',
    subtitle: 'Order fulfillment, abandoned cart recovery, and buyer messaging',
    items: [
      {
        id: 'manage_orders',
        label: 'Manage Orders & POS',
        description: 'View orders, operate POS terminal, update fulfillment statuses, and print invoices',
        routes: ['/admin/orders', '/admin/pos'],
      },
      {
        id: 'manage_abandoned_carts',
        label: 'Abandoned Carts & Triggers',
        description: 'View user carts, cart items, and trigger recovery notifications',
        routes: ['/admin/ccart'],
      },
      {
        id: 'manage_chat',
        label: 'Live Support Chat',
        description: 'Respond to shopper chat sessions and support inquiries',
        routes: ['/admin/chat'],
      },
      {
        id: 'manage_reviews',
        label: 'Product Reviews',
        description: 'Moderate, approve, and manage customer product reviews',
        routes: ['/admin/products/reviews'],
      },
    ],
  },
  {
    id: 'catalog',
    group: 'Catalog & Inventory',
    subtitle: 'Products, stock levels, taxonomy, suppliers, and bulk data',
    items: [
      {
        id: 'manage_products',
        label: 'Products & Digital Goods',
        description: 'Create, edit pricing, variants, attributes, and digital assets',
        routes: ['/admin/products', '/admin/products/digital', '/admin/products/attributes'],
      },
      {
        id: 'manage_inventory',
        label: 'Inventory & Stock Control',
        description: 'Monitor stock counts, warehouse thresholds, and stock adjustments',
        routes: ['/admin/inventory'],
      },
      {
        id: 'manage_categories',
        label: 'Categories',
        description: 'Create and organize storefront categories and hierarchy',
        routes: ['/admin/products/categories'],
      },
      {
        id: 'manage_brands',
        label: 'Brands',
        description: 'Manage product brands, logos, and brand pages',
        routes: ['/admin/products/brands'],
      },
      {
        id: 'manage_suppliers',
        label: 'Suppliers',
        description: 'Manage supplier directory, sourcing contacts, and linkages',
        routes: ['/admin/products/suppliers'],
      },
      {
        id: 'manage_import_export',
        label: 'Bulk Import & Export',
        description: 'Run bulk CSV/JSON catalog imports and product exports',
        routes: ['/admin/products/import', '/admin/products/export'],
      },
    ],
  },
  {
    id: 'customers_finance',
    group: 'Customers, Loyalty & Finance',
    subtitle: 'Shopper profiles, Club Points, transactions, and promo codes',
    items: [
      {
        id: 'manage_customers',
        label: 'Customers Directory',
        description: 'View registered customers, suspend/activate accounts, and manage notes',
        routes: ['/admin/customers'],
      },
      {
        id: 'manage_wallets',
        label: 'Customer Wallets & Vouchers',
        description: 'Add, refund, return wallet balances and manage redeemable wallet voucher codes',
        routes: ['/admin/wallets'],
      },
      {
        id: 'manage_club_points',
        label: 'Club Points & Rewards',
        description: 'Configure loyalty points and adjust customer point balances',
        routes: ['/admin/club-points'],
      },
      {
        id: 'manage_transactions',
        label: 'Payments & Transactions',
        description: 'Verify bKash, SSLCommerz, COD ledgers, and payment logs',
        routes: ['/admin/payments'],
      },
      {
        id: 'manage_coupons',
        label: 'Promo & Vouchers',
        description: 'Create and manage discount coupons and promotional campaigns',
        routes: ['/admin/products/coupons'],
      },
    ],
  },
  {
    id: 'storefront_marketing',
    group: 'Storefront, CMS & Automation',
    subtitle: 'Homepage design, CMS pages, marketing notifications, and tracking',
    items: [
      {
        id: 'manage_storefront',
        label: 'Storefront Layout, Banners & Pages',
        description: 'Edit homepage hero, layout, promo banners, topbar, footer, and CMS pages',
        routes: [
          '/admin/settings/pages',
          '/admin/settings/homepage-layout',
          '/admin/settings/homepage-hero',
          '/admin/settings/topbar',
          '/admin/settings/footer',
          '/admin/settings/promo-banners',
        ],
      },
      {
        id: 'manage_notifications',
        label: 'Notifications, SMS/WhatsApp & Flows',
        description: 'Configure email/SMS/WhatsApp templates and automation flow builder',
        routes: ['/admin/settings/notifications', '/admin/settings/live-chat'],
      },
      {
        id: 'manage_seo',
        label: 'Tracking & Analytics Pixels',
        description: 'Configure GTM, Meta Pixel, GA4, and SEO tracking parameters',
        routes: ['/admin/settings/tracking'],
      },
    ],
  },
  {
    id: 'system_governance',
    group: 'System & Governance',
    subtitle: 'Sensitive administrative controls, credentials, and team access',
    items: [
      {
        id: 'manage_staffs',
        label: 'Staffs & Access Control',
        description: 'Add, edit, suspend, or remove internal Admin, Manager, and Staff accounts',
        routes: ['/admin/staffs', '/admin/users'],
        sensitive: true,
      },
      {
        id: 'manage_settings',
        label: 'Core System, Gateways, AI & Storage',
        description: 'General settings, payment gateways, shipping, AI keys, database & R2 storage',
        routes: [
          '/admin/settings',
          '/admin/settings/general',
          '/admin/settings/ai-integration',
          '/admin/settings/invoice',
          '/admin/settings/taxes',
          '/admin/settings/payment',
          '/admin/settings/shipping',
          '/admin/settings/database',
          '/admin/settings/storage',
        ],
        sensitive: true,
      },
    ],
  },
];

export const ALL_PERMISSION_IDS: string[] = PERMISSION_GROUPS.flatMap((g) =>
  g.items.map((item) => item.id)
);

export const MANAGER_PRESET_IDS: string[] = [
  'view_dashboard',
  'view_analytics',
  'view_reports',
  'manage_orders',
  'manage_abandoned_carts',
  'manage_chat',
  'manage_reviews',
  'manage_products',
  'manage_inventory',
  'manage_categories',
  'manage_brands',
  'manage_suppliers',
  'manage_import_export',
  'manage_customers',
  'manage_club_points',
  'manage_transactions',
  'manage_coupons',
  'manage_storefront',
  'manage_notifications',
  'manage_seo',
];

export const STAFF_PRESET_IDS: string[] = [
  'view_dashboard',
  'manage_orders',
  'manage_abandoned_carts',
  'manage_chat',
  'manage_customers',
  'manage_club_points',
  'manage_reviews',
];

export const ROLE_DESCRIPTIONS: Record<
  StaffRole,
  { title: string; subtitle: string; summary: string }
> = {
  Admin: {
    title: 'Administrator',
    subtitle: 'Full Root Authority',
    summary:
      'Unrestricted access across all storefront operations, payment gateways, AI/DB settings, and staff permissions.',
  },
  Manager: {
    title: 'Manager',
    subtitle: 'Operations & Store Supervisor',
    summary:
      'Manages orders, catalog, inventory, customers, coupons, notifications, and storefront without system governance credentials.',
  },
  Staff: {
    title: 'Support Staff',
    subtitle: 'Fulfillment & Customer Care',
    summary:
      'Handles daily order updates, abandoned cart follow-ups, customer inquiries, club points, and review moderation.',
  },
};

const LEGACY_PERMISSION_MAP: Record<string, string> = {
  manage_users: 'manage_staffs',
  manage_banners: 'manage_storefront',
  export_data: 'view_reports',
};

export function normalizePermissionIds(permissions?: unknown): string[] {
  if (!Array.isArray(permissions)) return [];
  const validSet = new Set(ALL_PERMISSION_IDS);
  const out = new Set<string>();
  for (const raw of permissions) {
    const id = String(raw || '').trim();
    if (!id) continue;
    const mapped = LEGACY_PERMISSION_MAP[id] || id;
    if (validSet.has(mapped)) {
      out.add(mapped);
    }
  }
  return Array.from(out);
}

export function normalizeStaffRole(role?: unknown): StaffRole | null {
  const val = String(role || '').trim().toLowerCase();
  if (val === 'admin') return 'Admin';
  if (val === 'manager') return 'Manager';
  if (val === 'staff') return 'Staff';
  return null;
}

export function getDefaultPermissionsForRole(role?: unknown): string[] {
  const normalized = normalizeStaffRole(role);
  if (normalized === 'Admin') return ALL_PERMISSION_IDS;
  if (normalized === 'Manager') return MANAGER_PRESET_IDS;
  if (normalized === 'Staff') return STAFF_PRESET_IDS;
  return [];
}

export function getDefaultDepartmentForRole(role?: unknown): string {
  const normalized = normalizeStaffRole(role);
  if (normalized === 'Admin') return 'System Administration';
  if (normalized === 'Manager') return 'Inventory & Operations';
  return 'Customer Support & Dispatch';
}

/**
 * Longest-prefix rules mapping every /admin/* route to its required permission ID.
 */
const ROUTE_PERMISSION_RULES: Array<{ prefix: string; exact?: boolean; permission: string }> = [
  { prefix: '/admin/products/coupons', permission: 'manage_coupons' },
  { prefix: '/admin/products/categories', permission: 'manage_categories' },
  { prefix: '/admin/products/brands', permission: 'manage_brands' },
  { prefix: '/admin/products/suppliers', permission: 'manage_suppliers' },
  { prefix: '/admin/products/reviews', permission: 'manage_reviews' },
  { prefix: '/admin/products/barcodes', permission: 'manage_products' },
  { prefix: '/admin/products/import', permission: 'manage_import_export' },
  { prefix: '/admin/products/export', permission: 'manage_import_export' },
  { prefix: '/admin/products', permission: 'manage_products' },
  { prefix: '/admin/inventory', permission: 'manage_inventory' },
  { prefix: '/admin/reports', permission: 'view_reports' },
  { prefix: '/admin/orders', permission: 'manage_orders' },
  { prefix: '/admin/ccart', permission: 'manage_abandoned_carts' },
  { prefix: '/admin/chat', permission: 'manage_chat' },
  { prefix: '/admin/customers', permission: 'manage_customers' },
  { prefix: '/admin/club-points', permission: 'manage_club_points' },
  { prefix: '/admin/payments', permission: 'manage_transactions' },
  { prefix: '/admin/analytics', permission: 'view_analytics' },
  { prefix: '/admin/staffs', permission: 'manage_staffs' },
  { prefix: '/admin/users', permission: 'manage_staffs' },
  { prefix: '/admin/settings/notifications', permission: 'manage_notifications' },
  { prefix: '/admin/settings/live-chat', permission: 'manage_notifications' },
  { prefix: '/admin/settings/tracking', permission: 'manage_seo' },
  { prefix: '/admin/settings/pages', permission: 'manage_storefront' },
  { prefix: '/admin/settings/homepage-layout', permission: 'manage_storefront' },
  { prefix: '/admin/settings/homepage-hero', permission: 'manage_storefront' },
  { prefix: '/admin/settings/topbar', permission: 'manage_storefront' },
  { prefix: '/admin/settings/footer', permission: 'manage_storefront' },
  { prefix: '/admin/settings/promo-banners', permission: 'manage_storefront' },
  { prefix: '/admin/settings', permission: 'manage_settings' },
  { prefix: '/admin', exact: true, permission: 'view_dashboard' },
];

export function getRequiredPermissionForPath(pathname?: string | null): string | null {
  if (!pathname) return null;
  const clean = pathname.split('?')[0].replace(/\/+$/, '') || '/';
  for (const rule of ROUTE_PERMISSION_RULES) {
    if (rule.exact) {
      if (clean === rule.prefix) return rule.permission;
    } else if (clean === rule.prefix || clean.startsWith(`${rule.prefix}/`)) {
      return rule.permission;
    }
  }
  return null;
}

export function hasStaffPermission(
  role?: string | null,
  permissions?: unknown,
  requiredPermission?: string | null
): boolean {
  const normalizedRole = normalizeStaffRole(role);
  if (!normalizedRole) return false;
  if (normalizedRole === 'Admin') return true;
  if (!requiredPermission) return true;

  const normalizedPerms =
    Array.isArray(permissions) && permissions.length > 0
      ? normalizePermissionIds(permissions)
      : getDefaultPermissionsForRole(normalizedRole);

  return normalizedPerms.includes(requiredPermission);
}

export function canAccessAdminPath(
  role?: string | null,
  permissions?: unknown,
  pathname?: string | null
): boolean {
  const required = getRequiredPermissionForPath(pathname);
  return hasStaffPermission(role, permissions, required);
}

export function getFirstAccessibleAdminPath(
  role?: string | null,
  permissions?: unknown
): string {
  const candidates = [
    '/admin',
    '/admin/orders',
    '/admin/ccart',
    '/admin/customers',
    '/admin/products',
    '/admin/inventory',
    '/admin/payments',
    '/admin/club-points',
    '/admin/analytics',
    '/admin/reports',
    '/admin/chat',
    '/admin/staffs',
    '/admin/settings/general',
  ];
  for (const path of candidates) {
    if (canAccessAdminPath(role, permissions, path)) {
      return path;
    }
  }
  return '/';
}
