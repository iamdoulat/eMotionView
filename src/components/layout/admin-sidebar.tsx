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
  ChevronsUpDown,
  Tag,
  Palette,
  Fingerprint,
  Building,
  FileDown,
  FileUp,
  UserCog,
  Settings,
  SlidersHorizontal,
  Image,
  GalleryVertical,
  Footprints,
  FileText,
  Activity,
  LogOut,
  Truck,
  Database,
  HardDrive,
  Menu,
  PanelTop,
  TicketPercent,
  Bell,
  Sparkles,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useState, useMemo } from "react";
import { auth } from "@/lib/firebase";
import { signOut } from "firebase/auth";
import { canAccessAdminPath } from "@/lib/staff-permissions";
import { Badge } from "@/components/ui/badge";

const topNavItems = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/analytics", label: "Analytics", icon: LineChart },
  { href: "/admin/orders", label: "Orders", icon: ShoppingCart },
  { href: "/admin/ccart", label: "Abandoned Carts", icon: ShoppingBag },
];

const productNavItems = [
  { href: "/admin/products", label: "All Products", icon: Package },
  { href: "/admin/products/coupons", label: "Promo & Vouchers", icon: TicketPercent },
  { href: "/admin/products/digital", label: "Digital Products", icon: Fingerprint },
  { href: "/admin/products/categories", label: "Categories", icon: Boxes },
  { href: "/admin/products/brands", label: "Brands", icon: Tag },
  { href: "/admin/products/attributes", label: "Attributes", icon: Palette },
  { href: "/admin/products/suppliers", label: "Suppliers", icon: Building },
  { href: "/admin/products/reviews", label: "Reviews", icon: MessageSquare },
  { href: "/admin/products/questions", label: "Q & A", icon: HelpCircle },
  { href: "/admin/products/import", label: "Bulk Import", icon: FileUp },
  { href: "/admin/products/export", label: "Bulk Export", icon: FileDown },
];

const mainNavItems = [
  { href: "/admin/inventory", label: "Inventory", icon: Boxes },
  { href: "/admin/payments", label: "Payments", icon: Tag },
  { href: "/admin/customers", label: "Customers", icon: Users },
  { href: "/admin/staffs", label: "Staffs", icon: UserCog },
  { href: "/admin/club-points", label: "Club Points", icon: Award },
];

const settingsNavItems = [
  { href: "/admin/settings/general", label: "General Settings", icon: SlidersHorizontal },
  { href: "/admin/settings/ai-integration", label: "AI Integration", icon: Sparkles },
  { href: "/admin/settings/invoice", label: "Invoice Templates", icon: FileText },
  { href: "/admin/settings/notifications", label: "Notifications & Alerts", icon: Bell },
  { href: "/admin/settings/payment", label: "Payment Gateway", icon: Tag },
  { href: "/admin/settings/shipping", label: "Shipping Methods", icon: Truck },
  { href: "/admin/settings/tracking", label: "Tracking & Analytics", icon: Activity },
  { href: "/admin/settings/pages", label: "Menu and Pages", icon: Menu },
  { href: "/admin/settings/homepage-layout", label: "Homepage Layout", icon: GalleryVertical },
  { href: "/admin/settings/homepage-hero", label: "Homepage Hero", icon: Image },
  { href: "/admin/settings/topbar", label: "Topbar Settings", icon: PanelTop },
  { href: "/admin/settings/footer", label: "Footer Settings", icon: Footprints },
  { href: "/admin/settings/database", label: "Database", icon: Database },
  { href: "/admin/settings/storage", label: "Storage", icon: HardDrive },
];

export function AdminSidebar({
  role,
  permissions,
}: {
  role?: string;
  permissions?: string[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [isProductsOpen, setIsProductsOpen] = useState(() => pathname.startsWith('/admin/products'));
  const [isSettingsOpen, setIsSettingsOpen] = useState(() => pathname.startsWith('/admin/settings'));
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleTopNavItems = useMemo(
    () => (role ? topNavItems.filter((item) => canAccessAdminPath(role, permissions, item.href)) : topNavItems),
    [role, permissions]
  );
  const visibleProductNavItems = useMemo(
    () => (role ? productNavItems.filter((item) => canAccessAdminPath(role, permissions, item.href)) : productNavItems),
    [role, permissions]
  );
  const visibleMainNavItems = useMemo(
    () => (role ? mainNavItems.filter((item) => canAccessAdminPath(role, permissions, item.href)) : mainNavItems),
    [role, permissions]
  );
  const visibleSettingsNavItems = useMemo(
    () => (role ? settingsNavItems.filter((item) => canAccessAdminPath(role, permissions, item.href)) : settingsNavItems),
    [role, permissions]
  );

  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Error signing out client:", error);
    }
    try {
      await fetch('/api/auth/sign-out', { method: 'POST' });
    } catch {}
    router.push('/');
    router.refresh();
  };

  const navContent = (onNavigate?: () => void) => (
    <div className="flex flex-col gap-2">
      <Button asChild variant="outline" className="justify-start" onClick={onNavigate}>
        <Link href="/">
          <Home className="mr-2 h-4 w-4" />
          Back to Store
        </Link>
      </Button>
      {visibleTopNavItems.map((item) => (
        <Button
          key={item.href}
          asChild
          variant={pathname.startsWith(item.href) && (item.href !== "/admin" || pathname === "/admin") ? "default" : "ghost"}
          className="justify-start"
          onClick={onNavigate}
        >
          <Link href={item.href}>
            <item.icon className="mr-2 h-4 w-4" />
            {item.label}
          </Link>
        </Button>
      ))}

      {visibleProductNavItems.length > 0 && (
        <Collapsible open={isProductsOpen} onOpenChange={setIsProductsOpen} className="w-full space-y-1">
          <CollapsibleTrigger asChild>
            <Button variant={pathname.startsWith('/admin/products') ? "default" : "ghost"} className="justify-between w-full">
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4" />
                Products
              </div>
              <ChevronsUpDown className="h-4 w-4" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="pt-1 space-y-1">
            {visibleProductNavItems.map((item) => (
              <Button
                key={item.href}
                asChild
                variant={pathname === item.href ? "secondary" : "ghost"}
                className="justify-start w-full"
                size="sm"
                onClick={onNavigate}
              >
                <Link href={item.href}>
                  <item.icon className="mr-2 h-4 w-4" />
                  {item.label}
                </Link>
              </Button>
            ))}
          </CollapsibleContent>
        </Collapsible>
      )}

      {visibleMainNavItems.map((item) => (
        <Button
          key={item.href}
          asChild
          variant={pathname.startsWith(item.href) ? "default" : "ghost"}
          className="justify-start"
          onClick={onNavigate}
        >
          <Link href={item.href}>
            <item.icon className="mr-2 h-4 w-4" />
            {item.label}
          </Link>
        </Button>
      ))}

      {visibleSettingsNavItems.length > 0 && (
        <Collapsible open={isSettingsOpen} onOpenChange={setIsSettingsOpen} className="w-full space-y-1">
          <CollapsibleTrigger asChild>
            <Button variant={pathname.startsWith('/admin/settings') ? "default" : "ghost"} className="justify-between w-full">
              <div className="flex items-center gap-2">
                <Settings className="h-4 w-4" />
                Settings
              </div>
              <ChevronsUpDown className="h-4 w-4" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="pt-1 space-y-1">
            {visibleSettingsNavItems.map((item) => (
              <Button
                key={item.href}
                asChild
                variant={pathname.startsWith(item.href) ? "secondary" : "ghost"}
                className="justify-start w-full"
                size="sm"
                onClick={onNavigate}
              >
                <Link href={item.href}>
                  <item.icon className="mr-2 h-4 w-4" />
                  {item.label}
                </Link>
              </Button>
            ))}
          </CollapsibleContent>
        </Collapsible>
      )}

      <div className="flex-grow" />

      <Button
        onClick={handleSignOut}
        variant="ghost"
        className="justify-start text-destructive hover:text-destructive hover:bg-destructive/10 dark:hover:bg-destructive/20 transition-colors"
      >
        <LogOut className="mr-2 h-4 w-4" />
        Sign Out
      </Button>
    </div>
  );

  return (
    <>
      <div className="lg:hidden mb-2 flex items-center justify-between border rounded-lg p-3 bg-card">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-headline font-semibold text-base whitespace-nowrap">Admin Panel</span>
          {role && (
            <Badge className="h-5 px-2 text-[10px] font-bold uppercase tracking-wider bg-gradient-to-r from-primary to-fuchsia-600 text-white border-0">
              {role}
            </Badge>
          )}
        </div>
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <Button variant="outline" size="sm">
              <Menu className="mr-2 h-4 w-4" />
              Menu
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-[280px] p-0">
            <SheetHeader className="p-4 border-b text-left">
              <SheetTitle className="font-headline font-bold">Admin Navigation</SheetTitle>
            </SheetHeader>
            <ScrollArea className="h-[calc(100vh-4rem)] p-4">
              {navContent(() => setMobileOpen(false))}
            </ScrollArea>
          </SheetContent>
        </Sheet>
      </div>

      <aside className="hidden lg:block sticky top-24">
        <Card className="overflow-hidden">
          <CardHeader className="relative pt-5 pb-3 px-4 border-b border-border/50">
            {role && (
              <Badge className="absolute top-2.5 right-3 h-5 px-2 text-[10px] font-bold uppercase tracking-wider bg-gradient-to-r from-primary to-fuchsia-600 text-white border-0 shadow-xs">
                {role}
              </Badge>
            )}
            <CardTitle className="font-headline text-xl font-bold tracking-tight whitespace-nowrap pr-14">
              Admin Panel
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 p-4 min-h-[calc(100vh-8rem)]">
            {navContent()}
          </CardContent>
        </Card>
      </aside>
    </>
  );
}
