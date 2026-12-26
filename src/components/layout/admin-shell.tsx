"use client";

import Link from "next/link";
import { AdminSidebar } from "@/components/layout/admin-sidebar";
import { useAuth } from "@/hooks/use-auth";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ShieldAlert, ArrowRight } from "lucide-react";
import { StoreLoadingSpinner } from "@/components/store-loading-spinner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { canAccessAdminPath, getFirstAccessibleAdminPath } from "@/lib/staff-permissions";

const ADMIN_ROLES = ['admin', 'manager', 'staff'];

export function AdminShell({
  children,
  initialRole,
  initialPermissions,
}: {
  children: React.ReactNode;
  initialRole?: string;
  initialPermissions?: string[];
}) {
  const { user, role, permissions, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem("admin_sidebar_collapsed") === "true") {
        setSidebarCollapsed(true);
      }
    } catch {}
  }, []);

  const toggleSidebarCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("admin_sidebar_collapsed", String(next));
      } catch {}
      return next;
    });
  };

  const effectiveRole = role || initialRole;
  const effectivePermissions = permissions ?? initialPermissions;
  const isAuthorized = Boolean(effectiveRole && ADMIN_ROLES.includes(effectiveRole.toLowerCase()));

  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        router.replace('/sign-in?redirect=/admin');
      } else if (!isAuthorized) {
        router.replace('/account');
      }
    }
  }, [user, isAuthorized, isLoading, router]);

  if (isLoading || !user || !isAuthorized) {
    return <StoreLoadingSpinner fullScreen size="lg" />;
  }

  const hasRouteAccess = canAccessAdminPath(effectiveRole, effectivePermissions, pathname);
  const fallbackAdminHref = getFirstAccessibleAdminPath(effectiveRole, effectivePermissions);

  return (
    <div className="container mx-auto px-3 sm:px-4 lg:px-6 py-4 sm:py-6 lg:py-8">
      <div className="flex flex-col lg:flex-row lg:items-start gap-5 lg:gap-6 xl:gap-8">
        <div
          className={`w-full shrink-0 lg:sticky lg:top-20 transition-[width] duration-200 ease-in-out ${
            sidebarCollapsed ? "lg:w-[68px]" : "lg:w-[248px] xl:w-[268px]"
          }`}
        >
          <AdminSidebar
            role={effectiveRole}
            permissions={effectivePermissions}
            collapsed={sidebarCollapsed}
            onToggleCollapse={toggleSidebarCollapse}
          />
        </div>
        <div className="flex-1 min-w-0 w-full">
          {hasRouteAccess ? (
            children
          ) : (
            <Card className="rounded-2xl border border-amber-500/30 bg-card shadow-sm max-w-xl mx-auto mt-10">
              <CardHeader className="text-center pb-3">
                <div className="mx-auto mb-3 h-12 w-12 rounded-2xl bg-amber-500/15 text-amber-600 flex items-center justify-center">
                  <ShieldAlert className="h-6 w-6" />
                </div>
                <CardTitle className="text-xl">Permission Required</CardTitle>
                <CardDescription className="text-sm">
                  Your current role (<span className="font-semibold text-foreground">{effectiveRole}</span>) does not have permission to open this module.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col items-center gap-4 pt-2 pb-6">
                <p className="text-xs text-muted-foreground text-center max-w-md">
                  An Administrator can grant access to this section under <span className="font-medium text-foreground">Staffs &amp; Access Control</span>.
                </p>
                <Button asChild className="gap-2">
                  <Link href={fallbackAdminHref}>
                    <span>Open Allowed Workspace</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
