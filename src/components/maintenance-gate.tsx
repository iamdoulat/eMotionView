"use client";

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Wrench } from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { MaintenancePage } from '@/components/maintenance-page';

interface MaintenanceGateProps {
  maintenanceEnabled: boolean;
  title?: string;
  message?: string;
  estimatedTime?: string;
  allowAdminAccess?: boolean;
  storeName: string;
  logoUrl?: string;
  phone?: string;
  email?: string;
  children: React.ReactNode;
}

export function MaintenanceGate({
  maintenanceEnabled,
  title,
  message,
  estimatedTime,
  allowAdminAccess = true,
  storeName,
  logoUrl,
  phone,
  email,
  children,
}: MaintenanceGateProps) {
  const pathname = usePathname() || '/';
  const { role } = useAuth();

  // Never block admin console or sign-in routes
  const isExemptRoute =
    pathname.startsWith('/admin') || pathname.startsWith('/sign-in');

  if (!maintenanceEnabled || isExemptRoute) {
    return <>{children}</>;
  }

  const isAdminOrStaff = role === 'Admin' || role === 'Manager' || role === 'Staff';

  if (allowAdminAccess && isAdminOrStaff) {
    return (
      <>
        <div className="sticky top-0 z-[60] w-full bg-amber-500 text-amber-950 px-4 py-1.5 text-xs font-semibold flex items-center justify-center gap-3 shadow-sm">
          <span className="inline-flex items-center gap-1.5">
            <Wrench className="h-3.5 w-3.5 shrink-0" />
            Maintenance Mode is ACTIVE — Visitors currently see the Under Construction page.
          </span>
          <Link
            href="/admin/settings/general"
            className="underline font-bold hover:opacity-80 shrink-0"
          >
            Manage Settings
          </Link>
        </div>
        {children}
      </>
    );
  }

  return (
    <MaintenancePage
      storeName={storeName}
      logoUrl={logoUrl}
      title={title}
      message={message}
      estimatedTime={estimatedTime}
      phone={phone}
      email={email}
    />
  );
}
