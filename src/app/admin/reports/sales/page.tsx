"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { LineChart, Package, Receipt, TrendingUp, ShoppingBag } from "lucide-react";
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
  getPeriodLabel,
  getRecordDate,
  isOrderCancelled,
  isRecordInPeriod,
  safeNumber,
} from "@/lib/reports";

export default function AdminSalesReportPage() {
  const { formatPrice } = useCurrency();
  const [period, setPeriod] = useReportPeriod();
  const [orders, setOrders] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadData = useCallback(async (manual = false) => {
    if (manual) setIsRefreshing(true);
    else setIsLoading(true);
    try {
      const [ordersData, productsData] = await Promise.all([
        fetchCollection("orders"),
        fetchCollection("products"),
      ]);
      setOrders(ordersData);
      setProducts(productsData);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const productById = useMemo(() => {
    const map = new Map<string, any>();
    for (const p of products) {
      const id = String(p.id || p._id || "");
      if (id) map.set(id, p);
    }
    return map;
  }, [products]);

  const periodOrders = useMemo(
    () => orders.filter((o) => isRecordInPeriod(o, period) && !isOrderCancelled(o)),
    [orders, period]
  );

  const { revenue, units, topProducts, categoryRows } = useMemo(() => {
    let totalRevenue = 0;
    let totalUnits = 0;
    const productMap: Record<string, { name: string; sku: string; quantity: number; revenue: number; orders: number }> = {};
    const categoryMap: Record<string, { quantity: number; revenue: number }> = {};

    for (const order of periodOrders) {
      totalRevenue += safeNumber(order.total);
      for (const item of order.items || []) {
        const qty = safeNumber(item.quantity || 1);
        const lineRevenue = safeNumber(item.price) * qty;
        totalUnits += qty;

        const key = String(item.productId || item.name || "unknown");
        if (!productMap[key]) {
          const prod = productById.get(String(item.productId || ""));
          productMap[key] = {
            name: String(item.name || prod?.name || "Unknown Product"),
            sku: String(item.sku || prod?.sku || "—"),
            quantity: 0,
            revenue: 0,
            orders: 0,
          };
        }
        productMap[key].quantity += qty;
        productMap[key].revenue += lineRevenue;
        productMap[key].orders += 1;

        const prod = productById.get(String(item.productId || ""));
        const cat = String(item.categories?.[0] || prod?.categories?.[0] || "Other");
        if (!categoryMap[cat]) categoryMap[cat] = { quantity: 0, revenue: 0 };
        categoryMap[cat].quantity += qty;
        categoryMap[cat].revenue += lineRevenue;
      }
    }

    const top = Object.values(productMap).sort((a, b) => b.revenue - a.revenue || b.quantity - a.quantity);
    const cats = Object.entries(categoryMap)
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.revenue - a.revenue);

    return { revenue: totalRevenue, units: totalUnits, topProducts: top, categoryRows: cats };
  }, [periodOrders, productById]);

  // Period rows: days for monthly, months for yearly
  const breakdownRows = useMemo(() => {
    if (period.type === "yearly") {
      const rows = MONTH_SHORT.map((label) => ({ label, orders: 0, units: 0, revenue: 0 }));
      for (const order of periodOrders) {
        const d = getRecordDate(order);
        if (!d || d.getFullYear() !== period.year) continue;
        const row = rows[d.getMonth()];
        row.orders += 1;
        row.revenue += safeNumber(order.total);
        row.units += (order.items || []).reduce((s: number, it: any) => s + safeNumber(it.quantity || 1), 0);
      }
      return rows;
    }
    const daysInMonth = new Date(period.year, period.month + 1, 0).getDate();
    const rows = Array.from({ length: daysInMonth }, (_, i) => ({
      label: `${period.month + 1}/${i + 1}`,
      orders: 0,
      units: 0,
      revenue: 0,
    }));
    for (const order of periodOrders) {
      const d = getRecordDate(order);
      if (!d || d.getFullYear() !== period.year || d.getMonth() !== period.month) continue;
      const idx = d.getDate() - 1;
      if (!rows[idx]) continue;
      rows[idx].orders += 1;
      rows[idx].revenue += safeNumber(order.total);
      rows[idx].units += (order.items || []).reduce((s: number, it: any) => s + safeNumber(it.quantity || 1), 0);
    }
    return rows;
  }, [periodOrders, period]);

  const avgOrderValue = periodOrders.length > 0 ? revenue / periodOrders.length : 0;

  const handleExport = () => {
    const rows: Array<Array<unknown>> = [
      ["Sales Report", getPeriodLabel(period)],
      ["Gross Revenue", revenue],
      ["Orders", periodOrders.length],
      ["Units Sold", units],
      ["Average Order Value", avgOrderValue.toFixed(2)],
      [],
      ["Top Products", "SKU", "Units", "Revenue"],
      ...topProducts.map((p) => [p.name, p.sku, p.quantity, p.revenue]),
      [],
      ["Category", "Units", "Revenue"],
      ...categoryRows.map((c) => [c.name, c.quantity, c.revenue]),
      [],
      [period.type === "yearly" ? "Month" : "Day", "Orders", "Units", "Revenue"],
      ...breakdownRows.filter((r) => r.orders > 0 || r.revenue > 0).map((r) => [r.label, r.orders, r.units, r.revenue]),
    ];
    downloadCsv(`sales-report-${period.type}-${period.year}${period.type === "monthly" ? `-${period.month + 1}` : ""}.csv`, ["Field", "Value"], rows);
  };

  return (
    <div className="space-y-4 pb-10">
      <ReportsPageHeader
        title="Sales Report"
        description="Monthly and yearly revenue, units sold and product performance."
        icon={<LineChart className="h-4.5 w-4.5" />}
        period={period}
        onPeriodChange={setPeriod}
        onExport={handleExport}
        onRefresh={() => void loadData(true)}
        refreshing={isRefreshing}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <ReportStatCard
          title="Gross Revenue"
          value={formatPrice(revenue)}
          sub={getPeriodLabel(period)}
          icon={<TrendingUp className="h-4 w-4" />}
          tone="emerald"
          loading={isLoading}
        />
        <ReportStatCard
          title="Orders"
          value={periodOrders.length}
          sub="Non-cancelled orders"
          icon={<Receipt className="h-4 w-4" />}
          tone="violet"
          loading={isLoading}
        />
        <ReportStatCard
          title="Units Sold"
          value={units}
          sub={`${topProducts.length} distinct product(s)`}
          icon={<Package className="h-4 w-4" />}
          tone="sky"
          loading={isLoading}
        />
        <ReportStatCard
          title="Average Order Value"
          value={formatPrice(avgOrderValue)}
          sub="Revenue ÷ orders"
          icon={<ShoppingBag className="h-4 w-4" />}
          tone="amber"
          loading={isLoading}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden min-w-0">
          <CardHeader className="py-3 px-4 sm:px-5 bg-muted/30 border-b border-border/70 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm sm:text-base font-bold">Top Selling Products</CardTitle>
              <CardDescription className="text-xs">Ranked by revenue in the selected period.</CardDescription>
            </div>
            <Badge variant="outline" className="font-mono text-xs">{topProducts.length}</Badge>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto max-h-[420px] overflow-y-auto">
            {isLoading ? (
              <div className="p-6 text-center text-xs text-muted-foreground">Loading sales…</div>
            ) : topProducts.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">No sales recorded for this period.</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/20">
                    <TableHead className="w-10 text-center">#</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead className="text-right">Units</TableHead>
                    <TableHead className="text-right">Revenue</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {topProducts.map((p, idx) => (
                    <TableRow key={`${p.name}-${idx}`} className="hover:bg-muted/25">
                      <TableCell className="text-center text-xs font-mono text-muted-foreground">{idx + 1}</TableCell>
                      <TableCell>
                        <p className="text-xs font-semibold text-foreground line-clamp-1">{p.name}</p>
                        <p className="text-[10px] font-mono text-muted-foreground">{p.sku}</p>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">{p.quantity}</TableCell>
                      <TableCell className="text-right font-mono text-xs font-bold text-primary">
                        {formatPrice(p.revenue)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden min-w-0">
          <CardHeader className="py-3 px-4 sm:px-5 bg-muted/30 border-b border-border/70 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm sm:text-base font-bold">Sales by Category</CardTitle>
              <CardDescription className="text-xs">Revenue and units grouped by product category.</CardDescription>
            </div>
            <Badge variant="outline" className="font-mono text-xs">{categoryRows.length}</Badge>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto max-h-[420px] overflow-y-auto">
            {isLoading ? (
              <div className="p-6 text-center text-xs text-muted-foreground">Loading categories…</div>
            ) : categoryRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">No category sales for this period.</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/20">
                    <TableHead>Category</TableHead>
                    <TableHead className="text-right">Units</TableHead>
                    <TableHead className="text-right">Revenue</TableHead>
                    <TableHead className="text-right">Share</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {categoryRows.map((c) => (
                    <TableRow key={c.name} className="hover:bg-muted/25">
                      <TableCell className="text-xs font-semibold text-foreground">{c.name}</TableCell>
                      <TableCell className="text-right font-mono text-xs">{c.quantity}</TableCell>
                      <TableCell className="text-right font-mono text-xs font-bold">{formatPrice(c.revenue)}</TableCell>
                      <TableCell className="text-right font-mono text-xs text-muted-foreground">
                        {revenue > 0 ? `${((c.revenue / revenue) * 100).toFixed(1)}%` : "0%"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden">
        <CardHeader className="py-3 px-4 sm:px-5 bg-muted/30 border-b border-border/70">
          <CardTitle className="text-sm sm:text-base font-bold">
            {period.type === "yearly" ? `Monthly Sales Breakdown — ${period.year}` : `Daily Sales Breakdown — ${getPeriodLabel(period)}`}
          </CardTitle>
          <CardDescription className="text-xs">
            {period.type === "yearly"
              ? "Switch period to Monthly to drill down into a single month."
              : "Day-by-day performance for the selected month."}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto max-h-[420px] overflow-y-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/20">
                <TableHead>{period.type === "yearly" ? "Month" : "Day"}</TableHead>
                <TableHead className="text-right">Orders</TableHead>
                <TableHead className="text-right">Units</TableHead>
                <TableHead className="text-right">Revenue</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {breakdownRows.map((row) => (
                <TableRow key={row.label} className={row.orders === 0 ? "opacity-60" : "hover:bg-muted/25"}>
                  <TableCell className="text-xs font-semibold">{row.label}</TableCell>
                  <TableCell className="text-right font-mono text-xs">{row.orders}</TableCell>
                  <TableCell className="text-right font-mono text-xs">{row.units}</TableCell>
                  <TableCell className="text-right font-mono text-xs font-bold text-primary">{formatPrice(row.revenue)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
