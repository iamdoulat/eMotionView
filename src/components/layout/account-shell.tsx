"use client";

import { AccountSidebar } from "@/components/layout/account-sidebar";
import { useAuth } from "@/hooks/use-auth";
import { useRouter, usePathname } from "next/navigation";
import { useEffect } from "react";
import { Loader2 } from "lucide-react";

const isCustomerRole = (role?: string) => !role || role.toLowerCase() === 'customer';

export function AccountShell({ children }: { children: React.ReactNode }) {
  const { user, role, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname() || '';

  const isStaff = Boolean(role && !isCustomerRole(role));
  const isOrderDetailPage = pathname.startsWith('/account/orders/') && pathname !== '/account/orders';

  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        router.replace('/sign-in?redirect=/account');
      } else if (isStaff && !isOrderDetailPage) {
        router.replace('/admin');
      }
    }
  }, [user, isStaff, isOrderDetailPage, isLoading, router]);

  if (isLoading || !user) {
    return (
      <div className="flex h-[calc(100vh-8rem)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (!isOrderDetailPage && isStaff) {
    return (
      <div className="flex h-[calc(100vh-8rem)] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
        <aside className="md:col-span-1">
          <AccountSidebar />
        </aside>
        <div className="md:col-span-3 min-w-0">
          {children}
        </div>
      </div>
    </div>
  );
}
