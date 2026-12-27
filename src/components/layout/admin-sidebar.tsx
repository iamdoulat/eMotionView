"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  LayoutDashboard,
  ShoppingCart,
  ShoppingBag,
  Package,
  Users,
  LineChart,
  Home,
  Boxes,
  Award,
  MessageSquare,
  HelpCircle,
  Barcode,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Tag,
  Palette,
  Fingerprint,
  Building,
  FileDown,
  FileUp,
  UserCog,
  Settings,
  SlidersHorizontal,
  Image as ImageIcon,
  GalleryVertical,
  Footprints,
  FileText,
  Activity,
  LogOut,
  Truck,
  BadgePercent,
  Database,
  HardDrive,
  Menu,
  PanelTop,
  TicketPercent,
  Bell,
  Sparkles,
  CreditCard,
  ShieldCheck,
  ArrowLeft,
  Store,
  Wallet,
  Crown,
  BarChart3,
  AlertTriangle,
} from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useEffect, useMemo, useState } from "react";
import { auth } from "@/lib/firebase";
import { signOut } from "firebase/auth";
import { canAccessAdminPath } from "@/lib/staff-permissions";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
}

const overviewNavItems: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/analytics", label: "Analytics", icon: LineChart },
];

const reportsNavItems: NavItem[] = [
  { href: "/admin/reports", label: "Reports Overview", icon: BarChart3, exact: true },
  { href: "/admin/reports/sales", label: "Sales Report", icon: LineChart },
  { href: "/admin/reports/orders", label: "Orders Report", icon: ShoppingCart },
  { href: "/admin/reports/expenses", label: "Expense Report", icon: Wallet },
  { href: "/admin/reports/damages", label: "Damage Report", icon: AlertTriangle },
  { href: "/admin/reports/suppliers", label: "Supplier Report", icon: Building },
  { href: "/admin/reports/customers", label: "Customer Report", icon: Users },
];

const salesNavItems: NavItem[] = [
  { href: "/admin/pos", label: "POS Terminal", icon: Store },
  { href: "/admin/orders", label: "Orders", icon: ShoppingCart },
  { href: "/admin/ccart", label: "Abandoned Carts", icon: ShoppingBag },
  { href: "/admin/payments", label: "Payments", icon: CreditCard },
];

const productNavItems: NavItem[] = [
  { href: "/admin/products", label: "All Products", icon: Package, exact: true },
  { href: "/admin/products/categories", label: "Categories", icon: Boxes },
  { href: "/admin/products/brands", label: "Brands", icon: Tag },
  { href: "/admin/products/attributes", label: "Attributes", icon: Palette },
  { href: "/admin/products/suppliers", label: "Suppliers", icon: Building },
  { href: "/admin/products/digital", label: "Digital Products", icon: Fingerprint },
  { href: "/admin/products/coupons", label: "Promo & Vouchers", icon: TicketPercent },
  { href: "/admin/products/reviews", label: "Reviews", icon: MessageSquare },
  { href: "/admin/products/questions", label: "Q & A", icon: HelpCircle },
  { href: "/admin/products/barcodes", label: "Barcode Studio", icon: Barcode },
  { href: "/admin/products/import", label: "Bulk Import", icon: FileUp },
  { href: "/admin/products/export", label: "Bulk Export", icon: FileDown },
];

const inventoryNavItem: NavItem = {
  href: "/admin/inventory",
  label: "Inventory",
  icon: Boxes,
};

const outletsNavItem: NavItem = {
  href: "/admin/products/outlets",
  label: "Outlets",
  icon: Store,
};

const audienceNavItems: NavItem[] = [
  { href: "/admin/customers", label: "Customers", icon: Users },
  { href: "/admin/memberships", label: "Membership & Points", icon: Crown },
  { href: "/admin/wallets", label: "Customer Wallets", icon: Wallet },
  { href: "/admin/staffs", label: "Staffs & Access", icon: UserCog },
];

const settingsNavItems: NavItem[] = [
  { href: "/admin/settings/general", label: "General Settings", icon: SlidersHorizontal },
  { href: "/admin/settings/ai-integration", label: "AI Integration", icon: Sparkles },
  { href: "/admin/settings/invoice", label: "Invoice Templates", icon: FileText },
  { href: "/admin/settings/taxes", label: "Taxes", icon: BadgePercent },
  { href: "/admin/settings/notifications", label: "Notifications & Alerts", icon: Bell },
  { href: "/admin/settings/payment", label: "Payment Gateway", icon: CreditCard },
  { href: "/admin/settings/shipping", label: "Shipping Methods", icon: Truck },
  { href: "/admin/settings/tracking", label: "Tracking & Analytics", icon: Activity },
  { href: "/admin/settings/pages", label: "Menu and Pages", icon: Menu },
  { href: "/admin/settings/homepage-layout", label: "Homepage Layout", icon: GalleryVertical },
  { href: "/admin/settings/homepage-hero", label: "Homepage Hero", icon: ImageIcon },
  { href: "/admin/settings/topbar", label: "Topbar Settings", icon: PanelTop },
  { href: "/admin/settings/footer", label: "Footer Settings", icon: Footprints },
  { href: "/admin/settings/database", label: "Database", icon: Database },
  { href: "/admin/settings/storage", label: "Storage", icon: HardDrive },
];

export function AdminSidebar({
  role,
  permissions,
  collapsed = false,
  onToggleCollapse,
}: {
  role?: string;
  permissions?: string[];
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [isProductsOpen, setIsProductsOpen] = useState(() => pathname.startsWith("/admin/products"));
  const [isSettingsOpen, setIsSettingsOpen] = useState(() => pathname.startsWith("/admin/settings"));
  const [isReportsOpen, setIsReportsOpen] = useState(() => pathname.startsWith("/admin/reports"));
  const [mobileOpen, setMobileOpen] = useState(false);

  // Sync collapsible expansion when route changes across sections
  useEffect(() => {
    if (pathname.startsWith("/admin/products")) {
      setIsProductsOpen(true);
    } else if (pathname.startsWith("/admin/settings")) {
      setIsSettingsOpen(true);
    }
    if (pathname.startsWith("/admin/reports")) {
      setIsReportsOpen(true);
    }
  }, [pathname]);

  const filterAllowed = (items: NavItem[]) =>
    role ? items.filter((item) => canAccessAdminPath(role, permissions, item.href)) : items;

  const visibleOverviewItems = useMemo(
    () => filterAllowed(overviewNavItems),
    [role, permissions]
  );
  const visibleReportsItems = useMemo(
    () => filterAllowed(reportsNavItems),
    [role, permissions]
  );
  const visibleSalesItems = useMemo(
    () => filterAllowed(salesNavItems),
    [role, permissions]
  );
  const visibleProductItems = useMemo(
    () => filterAllowed(productNavItems),
    [role, permissions]
  );
  const canViewInventory = useMemo(
    () => (role ? canAccessAdminPath(role, permissions, inventoryNavItem.href) : true),
    [role, permissions]
  );
  const canViewOutlets = useMemo(
    () => (role ? canAccessAdminPath(role, permissions, outletsNavItem.href) : true),
    [role, permissions]
  );
  const visibleAudienceItems = useMemo(
    () => filterAllowed(audienceNavItems),
    [role, permissions]
  );
  const visibleSettingsItems = useMemo(
    () => filterAllowed(settingsNavItems),
    [role, permissions]
  );

  const isActivePath = (item: NavItem) => {
    if (item.exact) return pathname === item.href;
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  const handleSignOut = async (closeMobile?: () => void) => {
    closeMobile?.();
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Error signing out client:", error);
    }
    try {
      await fetch("/api/auth/sign-out", { method: "POST" });
    } catch {}
    router.push("/");
    router.refresh();
  };

  const withTooltip = (node: React.ReactElement, label: string, enabled: boolean) => {
    if (!enabled) return node;
    return (
      <Tooltip>
        <TooltipTrigger asChild>{node}</TooltipTrigger>
        <TooltipContent side="right" sideOffset={10} className="font-semibold text-xs">
          {label}
        </TooltipContent>
      </Tooltip>
    );
  };

  const renderNavLink = (
    item: NavItem,
    onNavigate?: () => void,
    compact = false,
    isCollapsed = false
  ) => {
    const active = isActivePath(item);
    const linkEl = (
      <Link
        key={item.href}
        href={item.href}
        onClick={onNavigate}
        aria-label={isCollapsed ? item.label : undefined}
        className={cn(
          "group flex items-center rounded-xl text-sm font-medium transition-all duration-150 min-w-0",
          isCollapsed
            ? "h-9 w-9 mx-auto justify-center px-0"
            : compact
              ? "gap-2.5 px-2.5 py-2 text-xs"
              : "gap-2.5 px-3 py-2",
          active
            ? compact && !isCollapsed
              ? "bg-primary/12 text-primary font-semibold border border-primary/20 shadow-2xs"
              : "bg-gradient-to-r from-violet-600 via-primary to-indigo-600 !text-white hover:!text-white font-semibold shadow-sm"
            : "text-foreground/80 hover:text-foreground hover:bg-muted/70"
        )}
      >
        <item.icon
          className={cn(
            "shrink-0 transition-colors",
            compact && !isCollapsed ? "h-3.5 w-3.5" : "h-4 w-4",
            active
              ? compact && !isCollapsed
                ? "text-primary"
                : "!text-white"
              : "text-muted-foreground group-hover:text-foreground"
          )}
        />
        {!isCollapsed && (
          <span className={cn("truncate", active && !compact && "!text-white")}>{item.label}</span>
        )}
      </Link>
    );
    return isCollapsed ? (
      <div key={item.href} className="flex justify-center">
        {withTooltip(linkEl, item.label, true)}
      </div>
    ) : (
      linkEl
    );
  };

  const renderNavSections = (onNavigate?: () => void, isCollapsed = false) => (
    <nav aria-label="Admin Navigation" className={cn(isCollapsed ? "space-y-3" : "space-y-4")}>
      {/* Storefront quick return */}
      {withTooltip(
        <Link
          href="/"
          onClick={onNavigate}
          aria-label={isCollapsed ? "Back to Storefront" : undefined}
          className={cn(
            "flex items-center rounded-xl border border-border/80 bg-muted/40 hover:bg-muted text-xs font-semibold text-foreground transition-colors",
            isCollapsed ? "h-9 w-9 mx-auto justify-center px-0" : "justify-between gap-2 px-3 py-2"
          )}
        >
          <span className="flex items-center gap-2 truncate">
            <Home className="h-3.5 w-3.5 text-primary shrink-0" />
            {!isCollapsed && <span className="truncate">Back to Storefront</span>}
          </span>
          {!isCollapsed && <ArrowLeft className="h-3.5 w-3.5 text-muted-foreground shrink-0" />}
        </Link>,
        "Back to Storefront",
        isCollapsed
      )}

      {/* Category 1: Overview */}
      {visibleOverviewItems.length > 0 && (
        <div className="space-y-1">
          {isCollapsed ? (
            <div className="mx-2 border-t border-border/60 mb-1.5" />
          ) : (
            <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80">
              Overview
            </p>
          )}
          <div className="space-y-0.5">
            {visibleOverviewItems.map((item) => renderNavLink(item, onNavigate, false, isCollapsed))}
          </div>
        </div>
      )}

      {/* Category 1b: Reports */}
      {visibleReportsItems.length > 0 && (
        <div className="space-y-1">
          {isCollapsed ? (
            <div className="mx-2 border-t border-border/60 mb-1.5" />
          ) : (
            <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80">
              Reports
            </p>
          )}
          {isCollapsed ? (
            <div className="flex justify-center">
              {withTooltip(
                <button
                  type="button"
                  aria-label="Reports"
                  onClick={() => {
                    setIsReportsOpen(true);
                    onToggleCollapse?.();
                  }}
                  className={cn(
                    "h-9 w-9 mx-auto flex items-center justify-center rounded-xl transition-all duration-150 cursor-pointer",
                    pathname.startsWith("/admin/reports")
                      ? "bg-gradient-to-r from-violet-600 via-primary to-indigo-600 text-white shadow-sm"
                      : "text-foreground/80 hover:text-foreground hover:bg-muted/70"
                  )}
                >
                  <BarChart3
                    className={cn(
                      "h-4 w-4 shrink-0",
                      pathname.startsWith("/admin/reports") ? "text-white" : "text-muted-foreground"
                    )}
                  />
                </button>,
                "Reports",
                true
              )}
            </div>
          ) : (
            <Collapsible open={isReportsOpen} onOpenChange={setIsReportsOpen} className="w-full">
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    "w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-150",
                    pathname.startsWith("/admin/reports")
                      ? "bg-gradient-to-r from-violet-600 via-primary to-indigo-600 text-white font-semibold shadow-sm"
                      : "text-foreground/80 hover:text-foreground hover:bg-muted/70"
                  )}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <BarChart3
                      className={cn(
                        "h-4 w-4 shrink-0",
                        pathname.startsWith("/admin/reports") ? "text-white" : "text-muted-foreground"
                      )}
                    />
                    <span className="truncate">Reports</span>
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 shrink-0 transition-transform duration-200",
                      isReportsOpen && "rotate-180"
                    )}
                  />
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent className="pt-1 pl-3 ml-3 border-l border-border/70 space-y-0.5">
                {visibleReportsItems.map((item) => renderNavLink(item, onNavigate, true, false))}
              </CollapsibleContent>
            </Collapsible>
          )}
        </div>
      )}

      {/* Category 2: Sales & Fulfillment */}
      {visibleSalesItems.length > 0 && (
        <div className="space-y-1">
          {isCollapsed ? (
            <div className="mx-2 border-t border-border/60 mb-1.5" />
          ) : (
            <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80">
              Sales &amp; Orders
            </p>
          )}
          <div className="space-y-0.5">
            {visibleSalesItems.map((item) => renderNavLink(item, onNavigate, false, isCollapsed))}
          </div>
        </div>
      )}

      {/* Category 3: Catalog & Inventory */}
      {(visibleProductItems.length > 0 || canViewInventory) && (
        <div className="space-y-1">
          {isCollapsed ? (
            <div className="mx-2 border-t border-border/60 mb-1.5" />
          ) : (
            <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80">
              Catalog &amp; Stock
            </p>
          )}
          <div className="space-y-1">
            {visibleProductItems.length > 0 &&
              (isCollapsed ? (
                <div className="flex justify-center">
                  {withTooltip(
                    <button
                      type="button"
                      aria-label="Products"
                      onClick={() => {
                        setIsProductsOpen(true);
                        onToggleCollapse?.();
                      }}
                      className={cn(
                        "h-9 w-9 mx-auto flex items-center justify-center rounded-xl transition-all duration-150 cursor-pointer",
                        pathname.startsWith("/admin/products")
                          ? "bg-gradient-to-r from-violet-600 via-primary to-indigo-600 text-white shadow-sm"
                          : "text-foreground/80 hover:text-foreground hover:bg-muted/70"
                      )}
                    >
                      <Package
                        className={cn(
                          "h-4 w-4 shrink-0",
                          pathname.startsWith("/admin/products") ? "text-white" : "text-muted-foreground"
                        )}
                      />
                    </button>,
                    "Products",
                    true
                  )}
                </div>
              ) : (
                <Collapsible open={isProductsOpen} onOpenChange={setIsProductsOpen} className="w-full">
                  <CollapsibleTrigger asChild>
                    <button
                      type="button"
                      className={cn(
                        "w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-150",
                        pathname.startsWith("/admin/products")
                          ? "bg-gradient-to-r from-violet-600 via-primary to-indigo-600 text-white font-semibold shadow-sm"
                          : "text-foreground/80 hover:text-foreground hover:bg-muted/70"
                      )}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Package
                          className={cn(
                            "h-4 w-4 shrink-0",
                            pathname.startsWith("/admin/products") ? "text-white" : "text-muted-foreground"
                          )}
                        />
                        <span className="truncate">Products</span>
                      </span>
                      <ChevronDown
                        className={cn(
                          "h-4 w-4 shrink-0 transition-transform duration-200",
                          isProductsOpen && "rotate-180"
                        )}
                      />
                    </button>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="pt-1 pl-3 ml-3 border-l border-border/70 space-y-0.5">
                    {visibleProductItems.map((item) => renderNavLink(item, onNavigate, true, false))}
                  </CollapsibleContent>
                </Collapsible>
              ))}

            {canViewInventory && renderNavLink(inventoryNavItem, onNavigate, false, isCollapsed)}
            {canViewOutlets && renderNavLink(outletsNavItem, onNavigate, false, isCollapsed)}
          </div>
        </div>
      )}

      {/* Category 4: Customers & Team */}
      {visibleAudienceItems.length > 0 && (
        <div className="space-y-1">
          {isCollapsed ? (
            <div className="mx-2 border-t border-border/60 mb-1.5" />
          ) : (
            <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80">
              Customers &amp; Team
            </p>
          )}
          <div className="space-y-0.5">
            {visibleAudienceItems.map((item) => renderNavLink(item, onNavigate, false, isCollapsed))}
          </div>
        </div>
      )}

      {/* Category 5: Storefront & Settings */}
      {visibleSettingsItems.length > 0 && (
        <div className="space-y-1">
          {isCollapsed ? (
            <div className="mx-2 border-t border-border/60 mb-1.5" />
          ) : (
            <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80">
              Configuration
            </p>
          )}
          {isCollapsed ? (
            <div className="flex justify-center">
              {withTooltip(
                <button
                  type="button"
                  aria-label="Settings"
                  onClick={() => {
                    setIsSettingsOpen(true);
                    onToggleCollapse?.();
                  }}
                  className={cn(
                    "h-9 w-9 mx-auto flex items-center justify-center rounded-xl transition-all duration-150 cursor-pointer",
                    pathname.startsWith("/admin/settings")
                      ? "bg-gradient-to-r from-violet-600 via-primary to-indigo-600 text-white shadow-sm"
                      : "text-foreground/80 hover:text-foreground hover:bg-muted/70"
                  )}
                >
                  <Settings
                    className={cn(
                      "h-4 w-4 shrink-0",
                      pathname.startsWith("/admin/settings") ? "text-white" : "text-muted-foreground"
                    )}
                  />
                </button>,
                "Settings",
                true
              )}
            </div>
          ) : (
            <Collapsible open={isSettingsOpen} onOpenChange={setIsSettingsOpen} className="w-full">
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    "w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-150",
                    pathname.startsWith("/admin/settings")
                      ? "bg-gradient-to-r from-violet-600 via-primary to-indigo-600 text-white font-semibold shadow-sm"
                      : "text-foreground/80 hover:text-foreground hover:bg-muted/70"
                  )}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Settings
                      className={cn(
                        "h-4 w-4 shrink-0",
                        pathname.startsWith("/admin/settings") ? "text-white" : "text-muted-foreground"
                      )}
                    />
                    <span className="truncate">Settings</span>
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 shrink-0 transition-transform duration-200",
                      isSettingsOpen && "rotate-180"
                    )}
                  />
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent className="pt-1 pl-3 ml-3 border-l border-border/70 space-y-0.5">
                {visibleSettingsItems.map((item) => renderNavLink(item, onNavigate, true, false))}
              </CollapsibleContent>
            </Collapsible>
          )}
        </div>
      )}
    </nav>
  );

  return (
    <>
      {/* Mobile / Tablet Compact Header Bar (< lg) */}
      <div className="lg:hidden flex items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card px-3.5 py-2.5 shadow-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="h-8 w-8 rounded-xl bg-gradient-to-br from-violet-600 via-primary to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-headline font-bold text-sm sm:text-base text-foreground truncate">
              Admin Panel
            </span>
            {role && (
              <Badge className="h-5 px-2 text-[10px] font-bold uppercase tracking-wider bg-gradient-to-r from-primary to-fuchsia-600 text-white border-0 shrink-0">
                {role}
              </Badge>
            )}
          </div>
        </div>
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="sm" className="rounded-xl h-8 px-3 text-xs font-semibold gap-1.5 shrink-0">
              <Menu className="h-3.5 w-3.5" />
              <span>Menu</span>
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-[290px] sm:w-[310px] p-0 flex flex-col">
            <SheetHeader className="px-4 py-3.5 border-b bg-gradient-to-r from-violet-500/10 via-primary/5 to-fuchsia-500/10 text-left shrink-0">
              <div className="flex items-center gap-2 pr-6">
                <span className="h-7 w-7 rounded-lg bg-gradient-to-br from-violet-600 via-primary to-indigo-600 text-white flex items-center justify-center shrink-0">
                  <ShieldCheck className="h-3.5 w-3.5" />
                </span>
                <SheetTitle className="font-headline font-bold text-base">Admin Panel</SheetTitle>
                {role && (
                  <Badge className="h-5 px-2 text-[10px] font-bold uppercase tracking-wider bg-gradient-to-r from-primary to-fuchsia-600 text-white border-0">
                    {role}
                  </Badge>
                )}
              </div>
            </SheetHeader>

            <div className="flex-1 overflow-y-auto px-3.5 py-4">
              {renderNavSections(() => setMobileOpen(false))}
            </div>

            <div className="border-t p-3 shrink-0 bg-muted/20">
              <Button
                type="button"
                onClick={() => void handleSignOut(() => setMobileOpen(false))}
                variant="ghost"
                className="w-full justify-start rounded-xl text-destructive hover:text-destructive hover:bg-destructive/10 dark:hover:bg-destructive/20 font-medium text-sm"
              >
                <LogOut className="mr-2.5 h-4 w-4 shrink-0" />
                <span>Sign Out</span>
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      </div>

      {/* Desktop Sticky Categorized Sidebar (>= lg) */}
      <aside className="hidden lg:block sticky top-20">
        <TooltipProvider delayDuration={100}>
          <div className="rounded-2xl border border-border/80 bg-card shadow-xs overflow-hidden flex flex-col h-[calc(100vh-6rem)]">
            {/* Pinned Header */}
            <div
              className={cn(
                "flex items-center border-b border-border/70 bg-gradient-to-r from-violet-500/10 via-primary/5 to-fuchsia-500/10 shrink-0",
                collapsed ? "justify-center px-2 py-3.5" : "justify-between gap-2 px-4 py-3.5"
              )}
            >
              {collapsed ? (
                withTooltip(
                  <span className="h-7 w-7 rounded-lg bg-gradient-to-br from-violet-600 via-primary to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <ShieldCheck className="h-3.5 w-3.5" />
                  </span>,
                  `Admin Panel${role ? ` (${role.toUpperCase()})` : ""}`,
                  true
                )
              ) : (
                <>
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="h-7 w-7 rounded-lg bg-gradient-to-br from-violet-600 via-primary to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <ShieldCheck className="h-3.5 w-3.5" />
                    </span>
                    <span className="font-headline text-base font-bold tracking-tight text-foreground truncate">
                      Admin Panel
                    </span>
                  </div>
                  {role && (
                    <Badge className="h-5 px-2 text-[10px] font-bold uppercase tracking-wider bg-gradient-to-r from-primary to-fuchsia-600 text-white border-0 shadow-xs shrink-0">
                      {role}
                    </Badge>
                  )}
                </>
              )}
            </div>

            {/* Independently Scrollable Navigation Body */}
            <div className={cn("flex-1 overflow-y-auto py-3.5", collapsed ? "px-1.5" : "px-3")}>
              {renderNavSections(undefined, collapsed)}
            </div>

            {/* Pinned Sign Out & Collapse Toggle Footer */}
            <div
              className={cn(
                "sticky bottom-0 z-10 border-t border-border/70 bg-card/95 backdrop-blur-sm shrink-0",
                collapsed ? "p-2 flex flex-col items-center gap-1.5" : "p-2.5 flex items-center gap-1.5"
              )}
            >
              {withTooltip(
                <Button
                  type="button"
                  onClick={() => void handleSignOut()}
                  variant="ghost"
                  aria-label="Sign Out"
                  className={cn(
                    "rounded-xl text-destructive hover:text-destructive hover:bg-destructive/10 dark:hover:bg-destructive/20 transition-colors font-medium text-sm h-9",
                    collapsed ? "w-9 px-0 justify-center" : "flex-1 justify-start"
                  )}
                >
                  <LogOut className={cn("h-4 w-4 shrink-0", !collapsed && "mr-2.5")} />
                  {!collapsed && <span>Sign Out</span>}
                </Button>,
                "Sign Out",
                collapsed
              )}

              {onToggleCollapse &&
                withTooltip(
                  <Button
                    type="button"
                    onClick={onToggleCollapse}
                    variant="outline"
                    size="icon"
                    aria-label={collapsed ? "Expand sidebar" : "Minimize sidebar"}
                    className="h-9 w-9 shrink-0 rounded-xl border-border/80 bg-muted/40 hover:bg-primary/10 hover:text-primary hover:border-primary/30 transition-colors"
                  >
                    {collapsed ? (
                      <ChevronRight className="h-4 w-4" />
                    ) : (
                      <ChevronLeft className="h-4 w-4" />
                    )}
                  </Button>,
                  collapsed ? "Expand Sidebar" : "Minimize Sidebar",
                  true
                )}
            </div>
          </div>
        </TooltipProvider>
      </aside>
    </>
  );
}
