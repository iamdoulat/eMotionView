"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  Building,
  Download,
  LineChart,
  RefreshCw,
  ShoppingCart,
  Users,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  MONTH_NAMES,
  defaultReportPeriod,
  getPeriodLabel,
  getPeriodSubLabel,
  type ReportPeriod,
  type ReportPeriodType,
} from "@/lib/reports";

const STORAGE_KEY = "emotionview-admin-report-period";

const REPORT_NAV_ITEMS = [
  { href: "/admin/reports", label: "Overview", icon: BarChart3, exact: true },
  { href: "/admin/reports/sales", label: "Sales", icon: LineChart },
  { href: "/admin/reports/orders", label: "Orders", icon: ShoppingCart },
  { href: "/admin/reports/expenses", label: "Expenses", icon: Wallet },
  { href: "/admin/reports/damages", label: "Damages", icon: AlertTriangle },
  { href: "/admin/reports/suppliers", label: "Suppliers", icon: Building },
  { href: "/admin/reports/customers", label: "Customers", icon: Users },
];

export function useReportPeriod(): [ReportPeriod, (next: Partial<ReportPeriod>) => void] {
  const [period, setPeriodState] = useState<ReportPeriod>(() => defaultReportPeriod());

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        (parsed.type === "monthly" || parsed.type === "yearly") &&
        Number.isFinite(Number(parsed.year))
      ) {
        const month = Number.isFinite(Number(parsed.month)) ? Number(parsed.month) : new Date().getMonth();
        setPeriodState({
          type: parsed.type,
          year: Math.max(2000, Math.min(2100, Number(parsed.year))),
          month: Math.max(0, Math.min(11, month)),
        });
      }
    } catch {
      // ignore malformed storage
    }
  }, []);

  const setPeriod = useCallback((next: Partial<ReportPeriod>) => {
    setPeriodState((prev) => {
      const merged: ReportPeriod = {
        type: next.type ?? prev.type,
        year: next.year ?? prev.year,
        month: next.month ?? prev.month,
      };
      merged.year = Math.max(2000, Math.min(2100, merged.year));
      merged.month = Math.max(0, Math.min(11, merged.month));
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // ignore storage errors
      }
      return merged;
    });
  }, []);

  return [period, setPeriod];
}

export function ReportsSubnav() {
  const pathname = usePathname();
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
      {REPORT_NAV_ITEMS.map((item) => {
        const active = item.exact
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors",
              active
                ? "border-transparent bg-gradient-to-r from-violet-600 via-primary to-indigo-600 text-white shadow-xs"
                : "border-border/80 bg-card text-muted-foreground hover:text-foreground hover:bg-muted/60"
            )}
          >
            <item.icon className={cn("h-3.5 w-3.5", active ? "text-white" : "text-muted-foreground")} />
            {item.label}
          </Link>
        );
      })}
    </div>
  );
}

export function ReportsPageHeader({
  title,
  description,
  icon,
  period,
  onPeriodChange,
  onExport,
  onRefresh,
  refreshing,
  extra,
}: {
  title: string;
  description: string;
  icon?: React.ReactNode;
  period: ReportPeriod;
  onPeriodChange: (next: Partial<ReportPeriod>) => void;
  onExport?: () => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  extra?: React.ReactNode;
}) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const yearOptions: number[] = [];
  for (let y = currentYear + 1; y >= currentYear - 5; y -= 1) yearOptions.push(y);

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-border/80 bg-card px-4 py-3 sm:px-5 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-600 via-primary to-fuchsia-600 text-white flex items-center justify-center shadow-sm shrink-0">
            {icon ?? <BarChart3 className="h-4.5 w-4.5" />}
          </span>
          <div className="min-w-0">
            <h1 className="font-headline text-lg sm:text-xl font-bold tracking-tight text-foreground truncate">
              {title}
            </h1>
            <p className="text-[11px] sm:text-xs text-muted-foreground">{description}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {extra}
          {onExport && (
            <Button
              type="button"
              size="sm"
              onClick={onExport}
              className="h-8 rounded-xl text-xs font-semibold gap-1.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white border-0 shadow-xs hover:opacity-95"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
          )}
          {onRefresh && (
            <Button
              type="button"
              size="sm"
              disabled={refreshing}
              onClick={onRefresh}
              className="h-8 rounded-xl text-xs font-semibold gap-1.5 bg-gradient-to-r from-sky-500 to-blue-600 text-white border-0 shadow-xs hover:opacity-95"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
              Refresh
            </Button>
          )}
        </div>
      </div>

      <ReportsSubnav />

      <div className="rounded-2xl border border-border/80 bg-card px-4 py-3 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Report Period
          </span>
          <div className="inline-flex items-center rounded-xl border border-border/80 bg-muted/40 p-1">
            {(["monthly", "yearly"] as ReportPeriodType[]).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => onPeriodChange({ type })}
                className={cn(
                  "px-3 py-1 rounded-lg text-xs font-semibold capitalize transition-all",
                  period.type === type
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {type}
              </button>
            ))}
          </div>

          {period.type === "monthly" && (
            <Select
              value={String(period.month)}
              onValueChange={(v) => onPeriodChange({ month: Number(v) })}
            >
              <SelectTrigger className="h-8 w-[130px] rounded-xl text-xs bg-card">
                <SelectValue placeholder="Month" />
              </SelectTrigger>
              <SelectContent>
                {MONTH_NAMES.map((name, idx) => (
                  <SelectItem key={name} value={String(idx)}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Select value={String(period.year)} onValueChange={(v) => onPeriodChange({ year: Number(v) })}>
            <SelectTrigger className="h-8 w-[100px] rounded-xl text-xs bg-card">
              <SelectValue placeholder="Year" />
            </SelectTrigger>
            <SelectContent>
              {yearOptions.map((year) => (
                <SelectItem key={year} value={String(year)}>
                  {year}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="inline-flex items-center rounded-lg border border-violet-500/20 bg-violet-500/10 px-2.5 py-1 font-bold text-violet-700 dark:text-violet-300">
            {getPeriodLabel(period)}
          </span>
          <span>{getPeriodSubLabel(period)}</span>
        </div>
      </div>
    </div>
  );
}

const TONE_CLASSES: Record<string, { card: string; label: string; value: string; sub: string; icon: string }> = {
  violet: {
    card: "border-violet-300/70 dark:border-violet-800/50 bg-gradient-to-br from-violet-50 via-purple-50/80 to-fuchsia-100/70 dark:from-violet-950/50 dark:via-purple-950/40 dark:to-fuchsia-950/40",
    label: "text-violet-700 dark:text-violet-300",
    value: "text-violet-900 dark:text-violet-100",
    sub: "text-violet-700/80 dark:text-violet-300/80",
    icon: "from-violet-600 to-fuchsia-600",
  },
  emerald: {
    card: "border-emerald-300/70 dark:border-emerald-800/50 bg-gradient-to-br from-emerald-50 via-teal-50/80 to-green-100/70 dark:from-emerald-950/50 dark:via-teal-950/40 dark:to-green-950/40",
    label: "text-emerald-700 dark:text-emerald-300",
    value: "text-emerald-800 dark:text-emerald-200",
    sub: "text-emerald-700/80 dark:text-emerald-300/80",
    icon: "from-emerald-500 to-teal-600",
  },
  amber: {
    card: "border-amber-300/70 dark:border-amber-800/50 bg-gradient-to-br from-amber-50 via-orange-50/80 to-yellow-100/70 dark:from-amber-950/50 dark:via-orange-950/40 dark:to-yellow-950/40",
    label: "text-amber-700 dark:text-amber-300",
    value: "text-amber-800 dark:text-amber-200",
    sub: "text-amber-700/80 dark:text-amber-300/80",
    icon: "from-amber-500 to-orange-600",
  },
  rose: {
    card: "border-rose-300/70 dark:border-rose-800/50 bg-gradient-to-br from-rose-50 via-red-50/80 to-pink-100/70 dark:from-rose-950/50 dark:via-red-950/40 dark:to-pink-950/40",
    label: "text-rose-700 dark:text-rose-300",
    value: "text-rose-800 dark:text-rose-200",
    sub: "text-rose-700/80 dark:text-rose-300/80",
    icon: "from-rose-500 to-red-600",
  },
  sky: {
    card: "border-sky-300/70 dark:border-sky-800/50 bg-gradient-to-br from-sky-50 via-blue-50/80 to-indigo-100/70 dark:from-sky-950/50 dark:via-blue-950/40 dark:to-indigo-950/40",
    label: "text-sky-700 dark:text-sky-300",
    value: "text-sky-900 dark:text-sky-100",
    sub: "text-sky-700/80 dark:text-sky-300/80",
    icon: "from-sky-500 to-blue-600",
  },
};

export function ReportStatCard({
  title,
  value,
  sub,
  icon,
  tone = "violet",
  loading,
}: {
  title: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon: React.ReactNode;
  tone?: keyof typeof TONE_CLASSES;
  loading?: boolean;
}) {
  const styles = TONE_CLASSES[tone] || TONE_CLASSES.violet;
  return (
    <div className={cn("rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-xs min-w-0", styles.card)}>
      <div className="min-w-0">
        <p className={cn("text-[10px] font-bold uppercase tracking-wider truncate", styles.label)}>{title}</p>
        {loading ? (
          <Skeleton className="h-6 w-24 mt-1" />
        ) : (
          <>
            <p className={cn("text-base sm:text-lg font-black mt-0.5 truncate", styles.value)}>{value}</p>
            {sub ? <p className={cn("text-[11px] truncate", styles.sub)}>{sub}</p> : null}
          </>
        )}
      </div>
      <span className={cn("h-8 w-8 rounded-lg bg-gradient-to-br text-white flex items-center justify-center shrink-0 shadow-xs", styles.icon)}>
        {icon}
      </span>
    </div>
  );
}
