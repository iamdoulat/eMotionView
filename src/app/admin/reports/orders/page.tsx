"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ShoppingCart, PackageCheck, Clock, XCircle, DollarSign } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useCurrency } from "@/hooks/use-currency";
import {
  ReportsPageHeader,
  ReportStatCard,
  useReportPeriod,
} from "@/components/admin/reports/report-shell";
import {
  MONTH_SHORT,
  downloadCsv,
  fetchCollection,
  formatReportDate,
  getPeriodLabel,
  getRecordDate,
  isOrderCancelled,
  isRecordInPeriod,
  safeNumber,
} from "@/lib/reports";

const STATUSES = ["Pending", "Processing", "Shipped", "Delivered", "Cancelled"] as const;

function statusBadgeClass(status: string): string {
  const s = status.toLowerCase();
  if (s === "cancelled") return "bg-rose-500/15 text-rose-700 dark:text-rose-300";
  if (s === "delivered") return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
  if (s === "shipped") return "bg-sky-500/15 text-sky-700 dark:text-sky-300";
  if (s === "processing") return "bg-violet-500/15 text-violet-700 dark:text-violet-300";
  return "bg-amber-500/15 text-amber-700 dark:text-amber-300";
}

export default function AdminOrdersReportPage() {
  const { formatPrice } = useCurrency();
  const [period, setPeriod] = useReportPeriod();
  const [orders, setOrders] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadData = useCallback(async (manual = false) => {
    if (manual) setIsRefreshing(true);
    else setIsLoading(true);
    try {
      setOrders(await fetchCollection("orders"));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const periodOrders = useMemo(() => {
    return orders
      .filter((o) => isRecordInPeriod(o, period))
      .sort((a, b) => {
        const da = getRecordDate(a)?.getTime() ?? 0;
        const db = getRecordDate(b)?.getTime() ?? 0;
        return db - da;
      });
  }, [orders, period]);

  const statusSummary = useMemo(() => {
    const counts: Record<string, { count: number; total: number }> = {};
    for (const s of STATUSES) counts[s] = { count: 0, total: 0 };
    for (const o of periodOrders) {
      const key = String(o.status || "Pending");
      if (!counts[key]) counts[key] = { count: 0, total: 0 };
      counts[key].count += 1;
      counts[key].total += safeNumber(o.total);
    }
    return counts;
  }, [periodOrders]);

  const reportableOrders = periodOrders.filter((o) => !isOrderCancelled(o));
  const totalRevenue = reportableOrders.reduce((sum, o) => sum + safeNumber(o.total), 0);
  const cancelledCount = statusSummary["Cancelled"]?.count || 0;
  const deliveredCount = statusSummary["Delivered"]?.count || 0;
  const pendingCount = (statusSummary["Pending"]?.count || 0) + (statusSummary["Processing"]?.count || 0);

  const monthlyRows = useMemo(() => {
    const rows = MONTH_SHORT.map((label) => ({ label, orders: 0, delivered: 0, cancelled: 0, revenue: 0 }));
    for (const o of orders) {
      const d = getRecordDate(o);
      if (!d || d.getFullYear() !== period.year) continue;
      const row = rows[d.getMonth()];
      row.orders += 1;
      if (String(o.status) === "Delivered") row.delivered += 1;
      if (isOrderCancelled(o)) row.cancelled += 1;
      else row.revenue += safeNumber(o.total);
    }
    return rows;
  }, [orders, period.year]);

  const handleExport = () => {
    const rows: Array<Array<unknown>> = [
      ["Orders Report", getPeriodLabel(period)],
      ["Total Orders", periodOrders.length],
      ["Delivered", deliveredCount],
      ["Pending / Processing", pendingCount],
      ["Cancelled", cancelledCount],
      ["Net Revenue", totalRevenue],
      [],
      ["Order Number", "Date", "Customer", "Status", "Payment", "Total"],
      ...periodOrders.map((o) => [
        o.orderNumber || o.id || "—",
        formatReportDate(getRecordDate(o)),
        o.customerName || "Guest",
        o.status || "Pending",
        o.paymentStatus || o.paymentMethod || "—",
        safeNumber(o.total),
      ]),
    ];
    downloadCsv(
      `orders-report-${period.type}-${period.year}${period.type === "monthly" ? `-${period.month + 1}` : ""}.csv`,
      ["Field", "Value"],
      rows
    );
  };

  return (
    <div className="space-y-4 pb-10">
      <ReportsPageHeader
        title="Orders Report"
        description="Order volume, fulfillment pipeline and revenue for the selected month or year."
        icon={<ShoppingCart className="h-4.5 w-4.5" />}
        period={period}
        onPeriodChange={setPeriod}
        onExport={handleExport}
        onRefresh={() => void loadData(true)}
        refreshing={isRefreshing}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
        <ReportStatCard
          title="Total Orders"
          value={periodOrders.length}
          sub={getPeriodLabel(period)}
          icon={<ShoppingCart className="h-4 w-4" />}
          tone="violet"
          loading={isLoading}
        />
        <ReportStatCard
          title="Delivered"
          value={deliveredCount}
          sub={`${periodOrders.length > 0 ? ((deliveredCount / periodOrders.length) * 100).toFixed(0) : 0}% fulfillment`}
          icon={<PackageCheck className="h-4 w-4" />}
          tone="emerald"
          loading={isLoading}
        />
        <ReportStatCard
          title="Pending / Processing"
          value={pendingCount}
          sub="Awaiting completion"
          icon={<Clock className="h-4 w-4" />}
          tone="amber"
          loading={isLoading}
        />
        <ReportStatCard
          title="Cancelled"
          value={cancelledCount}
          sub="Excluded from revenue"
          icon={<XCircle className="h-4 w-4" />}
          tone="rose"
          loading={isLoading}
        />
        <ReportStatCard
          title="Net Revenue"
          value={formatPrice(totalRevenue)}
          sub="Delivered & in-progress orders"
          icon={<DollarSign className="h-4 w-4" />}
          tone="sky"
          loading={isLoading}
        />
      </div>

      <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden">
        <CardHeader className="py-3 px-4 sm:px-5 bg-muted/30 border-b border-border/70">
          <CardTitle className="text-sm sm:text-base font-bold">Status Summary</CardTitle>
          <CardDescription className="text-xs">Order counts and values grouped by fulfillment status.</CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/20">
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Orders</TableHead>
                <TableHead className="text-right">Total Value</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {STATUSES.map((status) => {
                const item = statusSummary[status] || { count: 0, total: 0 };
                return (
                  <TableRow key={status} className="hover:bg-muted/25">
                    <TableCell>
                      <Badge className={`text-[10px] font-bold border-0 ${statusBadgeClass(status)}`}>{status}</Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold">{item.count}</TableCell>
                    <TableCell className="text-right font-mono text-xs font-bold text-primary">
                      {formatPrice(item.total)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden">
        <CardHeader className="py-3 px-4 sm:px-5 bg-muted/30 border-b border-border/70 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm sm:text-base font-bold">Orders in {getPeriodLabel(period)}</CardTitle>
            <CardDescription className="text-xs">Newest orders first.</CardDescription>
          </div>
          <Badge variant="outline" className="font-mono text-xs">{periodOrders.length} order(s)</Badge>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto max-h-[520px] overflow-y-auto">
          {isLoading ? (
            <div className="p-6 text-center text-xs text-muted-foreground">Loading orders…</div>
          ) : periodOrders.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">No orders found for this period.</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/20">
                  <TableHead>Order</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead className="text-center">Items</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                  <TableHead className="text-center">Payment</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {periodOrders.map((o) => (
                  <TableRow key={o.id || o._id || o.orderNumber} className="hover:bg-muted/25">
                    <TableCell className="font-mono text-xs font-semibold text-foreground">
                      {o.orderNumber || String(o.id || o._id || "").slice(-8) || "—"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatReportDate(getRecordDate(o))}
                    </TableCell>
                    <TableCell>
                      <p className="text-xs font-semibold text-foreground line-clamp-1">{o.customerName || "Guest"}</p>
                      <p className="text-[10px] text-muted-foreground line-clamp-1">{o.customerEmail || "—"}</p>
                    </TableCell>
                    <TableCell className="text-center font-mono text-xs">
                      {(o.items || []).reduce((s: number, it: any) => s + safeNumber(it.quantity || 1), 0)}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge className={`text-[10px] font-bold border-0 ${statusBadgeClass(String(o.status || "Pending"))}`}>
                        {o.status || "Pending"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center text-[11px] text-muted-foreground">
                      {o.paymentStatus || o.paymentMethod || "—"}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-bold text-primary">
                      {formatPrice(safeNumber(o.total))}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden">
        <CardHeader className="py-3 px-4 sm:px-5 bg-muted/30 border-b border-border/70">
          <CardTitle className="text-sm sm:text-base font-bold">Monthly Orders — {period.year}</CardTitle>
          <CardDescription className="text-xs">Year overview of order counts and net revenue.</CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/20">
                <TableHead>Month</TableHead>
                <TableHead className="text-right">Orders</TableHead>
                <TableHead className="text-right">Delivered</TableHead>
                <TableHead className="text-right">Cancelled</TableHead>
                <TableHead className="text-right">Net Revenue</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {monthlyRows.map((r) => (
                <TableRow
                  key={r.label}
                  className={
                    period.type === "monthly" && r.label === MONTH_SHORT[period.month]
                      ? "bg-violet-500/10 hover:bg-violet-500/15"
                      : "hover:bg-muted/25"
                  }
                >
                  <TableCell className="text-xs font-semibold">{r.label}</TableCell>
                  <TableCell className="text-right font-mono text-xs">{r.orders}</TableCell>
                  <TableCell className="text-right font-mono text-xs text-emerald-600 dark:text-emerald-400">{r.delivered}</TableCell>
                  <TableCell className="text-right font-mono text-xs text-rose-600 dark:text-rose-400">{r.cancelled}</TableCell>
                  <TableCell className="text-right font-mono text-xs font-bold text-primary">{formatPrice(r.revenue)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
