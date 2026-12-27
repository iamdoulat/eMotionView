"use client";

import { useState, useEffect, useMemo } from "react";
import { CartesianGrid, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DollarSign, Users, CreditCard, Eye, ChevronLeft, ChevronRight, Package, ShoppingBag, TrendingUp } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCurrency } from "@/hooks/use-currency";
import { cn } from "@/lib/utils";
import type { Order, Product } from "@/lib/placeholder-data";

const COLORS = ["#0088FE", "#00C49F", "#FFBB28", "#FF8042", "#8884d8"];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type TimeRangeFilter = '30d' | '6m' | '12m' | 'lifetime';

export default function AdminAnalyticsPage() {
  const { formatPrice, symbol } = useCurrency();
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customersCount, setCustomersCount] = useState(0);
  const [totalVisitors, setTotalVisitors] = useState(0);

  // Top Selling Products Section States
  const [timeRange, setTimeRange] = useState<TimeRangeFilter>('30d');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10); // 10 by default

  useEffect(() => {
    Promise.all([
      fetch('/api/data/orders').then(r => (r.ok ? r.json() : [])),
      fetch('/api/data/products').then(r => (r.ok ? r.json() : [])),
      fetch('/api/data/customers').then(r => (r.ok ? r.json() : [])),
      fetch('/api/data/analytics').then(r => (r.ok ? r.json() : [])),
    ])
      .then(([ordersData, productsData, customersData, analyticsData]) => {
        if (Array.isArray(ordersData)) setOrders(ordersData);
        if (Array.isArray(productsData)) setProducts(productsData);
        if (Array.isArray(customersData)) setCustomersCount(customersData.length);
        if (Array.isArray(analyticsData)) {
          const sumVisits = analyticsData.reduce((sum: number, d: any) => sum + (Number(d.count) || 0), 0);
          setTotalVisitors(sumVisits);
        }
      })
      .catch(() => { });
  }, []);

  const validOrders = useMemo(() => orders.filter(o => o.status !== 'Cancelled'), [orders]);
  const totalRevenue = useMemo(() => validOrders.reduce((s, o) => s + (Number(o.total) || 0), 0), [validOrders]);
  const conversionRate = totalVisitors > 0 ? ((validOrders.length / totalVisitors) * 100).toFixed(1) : '0.0';

  const salesData = useMemo(() => {
    const monthly = MONTH_NAMES.map(name => ({ name, sales: 0, revenue: 0 }));
    for (const order of validOrders) {
      const m = new Date(order.date).getMonth();
      if (!Number.isNaN(m) && monthly[m]) {
        monthly[m].sales += 1;
        monthly[m].revenue += Number(order.total) || 0;
      }
    }
    return monthly;
  }, [validOrders]);

  const categoryData = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const order of validOrders) {
      for (const item of order.items || []) {
        const prod = products.find(p => p.id === item.productId || (p as any)._id === item.productId);
        const cat = prod?.categories?.[0] || 'Other';
        counts[cat] = (counts[cat] || 0) + (item.quantity || 1);
      }
    }
    const entries = Object.entries(counts).map(([name, value]) => ({ name, value }));
    if (entries.length > 0) return entries;

    const prodCounts: Record<string, number> = {};
    for (const p of products) {
      const cat = p.categories?.[0] || 'Other';
      prodCounts[cat] = (prodCounts[cat] || 0) + 1;
    }
    return Object.entries(prodCounts).map(([name, value]) => ({ name, value }));
  }, [validOrders, products]);

  // Filtered orders for Top Selling Products based on timeRange (30d, 6m, 12m, lifetime)
  const filteredOrders = useMemo(() => {
    if (timeRange === 'lifetime') return validOrders;
    const now = Date.now();
    const cutoff =
      timeRange === '30d'
        ? now - 30 * 24 * 60 * 60 * 1000
        : timeRange === '6m'
          ? now - 180 * 24 * 60 * 60 * 1000
          : now - 365 * 24 * 60 * 60 * 1000;

    return validOrders.filter(o => {
      const d = o.date || (o as any).createdAt;
      if (!d) return true;
      const t = new Date(d).getTime();
      return !Number.isNaN(t) && t >= cutoff;
    });
  }, [validOrders, timeRange]);

  // Summary Metrics for the selected time period: Total Sales, Sales Qty, Total Revenue
  const periodSummary = useMemo(() => {
    let salesCount = 0;
    let salesQty = 0;
    let totalRev = 0;

    for (const order of filteredOrders) {
      let orderHasItems = false;
      for (const item of order.items || []) {
        orderHasItems = true;
        salesQty += item.quantity || 1;
        totalRev += (item.price || 0) * (item.quantity || 1);
      }
      if (orderHasItems) salesCount += 1;
    }

    return {
      totalSales: salesCount,
      salesQty,
      totalRevenue: totalRev,
    };
  }, [filteredOrders]);

  // Ranked Products list for the selected time period
  const rankedProducts = useMemo(() => {
    const salesMap: Record<string, { sales: number; revenue: number }> = {};
    for (const order of filteredOrders) {
      for (const item of order.items || []) {
        const key = item.productId;
        if (!salesMap[key]) salesMap[key] = { sales: 0, revenue: 0 };
        salesMap[key].sales += item.quantity || 1;
        salesMap[key].revenue += (item.price || 0) * (item.quantity || 1);
      }
    }

    return products
      .map(p => {
        const id = p.id || (p as any)._id;
        const stats = salesMap[id] || { sales: 0, revenue: 0 };
        return { ...p, id, sales: stats.sales, revenue: stats.revenue };
      })
      .sort((a, b) => b.revenue - a.revenue || b.sales - a.sales);
  }, [filteredOrders, products]);

  // Pagination calculation
  const totalPages = Math.ceil(rankedProducts.length / pageSize) || 1;
  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return rankedProducts.slice(start, start + pageSize);
  }, [rankedProducts, currentPage, pageSize]);

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">Analytics Dashboard</h1>

      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-emerald-500 via-teal-500 to-green-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-emerald-500/25">
              <DollarSign className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatPrice(totalRevenue)}</div>
            <p className="text-xs text-muted-foreground">From {validOrders.length} non-cancelled orders</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Orders</CardTitle>
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-violet-600 via-purple-600 to-fuchsia-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-purple-500/25">
              <CreditCard className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{validOrders.length}</div>
            <p className="text-xs text-muted-foreground">{orders.length} total orders recorded</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Customers</CardTitle>
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-blue-500 via-indigo-500 to-cyan-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-500/25">
              <Users className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{customersCount}</div>
            <p className="text-xs text-muted-foreground">Registered customer accounts</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Conversion Rate</CardTitle>
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-amber-500/25">
              <Eye className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{conversionRate}%</div>
            <p className="text-xs text-muted-foreground">{totalVisitors} tracked site visits</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-7">
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Sales &amp; Revenue Overview</CardTitle>
            <CardDescription>Monthly performance computed from orders</CardDescription>
          </CardHeader>
          <CardContent className="pl-2">
            <ResponsiveContainer width="100%" height={350}>
              <LineChart data={salesData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" stroke="#888888" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis yAxisId="left" stroke="#888888" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(value) => `${symbol}${value}`} />
                <YAxis yAxisId="right" orientation="right" stroke="#888888" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip />
                <Legend />
                <Line yAxisId="left" type="monotone" dataKey="revenue" stroke="hsl(var(--primary))" activeDot={{ r: 8 }} />
                <Line yAxisId="right" type="monotone" dataKey="sales" stroke="hsl(var(--accent))" />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-3 min-w-0 overflow-hidden">
          <CardHeader>
            <CardTitle>Category Breakdown</CardTitle>
            <CardDescription>{validOrders.length > 0 ? 'Units sold by category' : 'Catalog distribution by category'}</CardDescription>
          </CardHeader>
          <CardContent className="min-w-0 overflow-hidden">
            {categoryData.length === 0 ? (
              <div className="h-[280px] flex items-center justify-center text-sm text-muted-foreground">
                No category data available
              </div>
            ) : (
              <>
                <div className="w-full min-w-0">
                  <ResponsiveContainer width="100%" height={220}>
                    <PieChart>
                      <Pie
                        data={categoryData}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        outerRadius={85}
                        innerRadius={45}
                        paddingAngle={2}
                        fill="#8884d8"
                        dataKey="value"
                      >
                        {categoryData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value: number, name: string) => [value, name]}
                        contentStyle={{ borderRadius: 12, fontSize: 12 }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                {(() => {
                  const total = categoryData.reduce((sum, item) => sum + item.value, 0) || 1;
                  return (
                    <div className="mt-2 max-h-[110px] overflow-y-auto space-y-1.5 pr-1">
                      {categoryData.map((entry, index) => {
                        const pct = (entry.value / total) * 100;
                        return (
                          <div
                            key={`${entry.name}-${index}`}
                            className="flex items-center justify-between gap-2 text-xs min-w-0"
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: COLORS[index % COLORS.length] }}
                              />
                              <span className="truncate text-muted-foreground" title={entry.name}>
                                {entry.name}
                              </span>
                            </div>
                            <span className="font-mono font-semibold text-foreground whitespace-nowrap shrink-0">
                              {entry.value} ({pct.toFixed(0)}%)
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Top Selling Products Card with Time Range Filters, 3 Summary Stat Pills, and 10-Item Pagination */}
      <Card>
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between pb-4 border-b">
          <div>
            <CardTitle className="text-xl font-bold flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-primary" />
              Top Selling Products
            </CardTitle>
            <CardDescription className="mt-1">
              Ranked by actual order revenue for the selected timeframe.
            </CardDescription>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            {/* Timeframe Filter (30 days, 6 month, 12 months, lifetime) */}
            <div className="inline-flex items-center rounded-lg border border-border/80 bg-muted/40 p-1 text-xs shadow-2xs">
              {([
                { id: '30d', label: '30 Days' },
                { id: '6m', label: '6 Months' },
                { id: '12m', label: '12 Months' },
                { id: 'lifetime', label: 'Lifetime' },
              ] as const).map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setTimeRange(tab.id);
                    setCurrentPage(1);
                  }}
                  className={cn(
                    "px-3 py-1 text-xs rounded-md font-medium transition-all",
                    timeRange === tab.id
                      ? "bg-primary text-primary-foreground shadow-xs font-semibold"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* 3 Summary Metric Badges: Total Sales, Sales Qty, Total Revenue */}
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 rounded-lg border border-border/80 bg-card px-3 py-1.5 text-xs shadow-2xs">
                <ShoppingBag className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-muted-foreground">Total Sales:</span>
                <span className="font-bold text-foreground">
                  {periodSummary.totalSales} {periodSummary.totalSales === 1 ? 'Order' : 'Orders'}
                </span>
              </div>

              <div className="flex items-center gap-1.5 rounded-lg border border-border/80 bg-card px-3 py-1.5 text-xs shadow-2xs">
                <Package className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-muted-foreground">Sales Qty:</span>
                <span className="font-bold text-foreground">
                  {periodSummary.salesQty} {periodSummary.salesQty === 1 ? 'Unit' : 'Units'}
                </span>
              </div>

              <div className="flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/5 px-3 py-1.5 text-xs shadow-2xs">
                <DollarSign className="h-3.5 w-3.5 text-primary" />
                <span className="text-muted-foreground">Total Revenue:</span>
                <span className="font-bold text-primary">
                  {formatPrice(periodSummary.totalRevenue)}
                </span>
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30">
                <TableHead className="w-16 text-center">SL</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Category</TableHead>
                <TableHead className="text-right">Sales Qty</TableHead>
                <TableHead className="text-right">Total Revenue</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedProducts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="h-32 text-center text-muted-foreground">
                    No products found for this timeframe.
                  </TableCell>
                </TableRow>
              ) : (
                paginatedProducts.map((product, idx) => {
                  const globalRank = (currentPage - 1) * pageSize + idx + 1;
                  return (
                    <TableRow key={product.id} className="hover:bg-muted/40 transition-colors">
                      <TableCell className="text-center font-medium">
                        <span
                          className={cn(
                            "inline-flex items-center justify-center min-w-7 h-7 px-1.5 rounded-full text-xs font-bold tabular-nums border",
                            globalRank === 1 && "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-300",
                            globalRank === 2 && "bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200 border-slate-300",
                            globalRank === 3 && "bg-amber-700/20 text-amber-900 dark:bg-amber-950/30 dark:text-amber-400 border-amber-600/30",
                            globalRank > 3 && "bg-muted/60 text-muted-foreground border-border/80"
                          )}
                        >
                          {globalRank}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="h-10 w-10 rounded-md border border-border/60 bg-muted/40">
                            <AvatarImage src={product.images?.[0]} alt={product.name} className="object-contain" />
                            <AvatarFallback>{product.name.charAt(0)}</AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <span className="font-medium text-foreground block truncate max-w-[260px] sm:max-w-[360px] md:max-w-[440px]">
                              {product.name}
                            </span>
                            {product.sku && (
                              <span className="text-[11px] text-muted-foreground block font-mono">
                                SKU: {product.sku}
                              </span>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="font-normal text-xs">
                          {product.categories?.[0] || 'Uncategorized'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {product.sales > 0 ? (
                          <span className="text-foreground font-semibold">{product.sales} units</span>
                        ) : (
                          <span className="text-muted-foreground">0</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-bold">
                        {product.revenue > 0 ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            {formatPrice(product.revenue)}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">0.00৳</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>

        {/* Pagination bar with 10 order default, page numbers, and size selector */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-6 py-3.5 border-t bg-muted/10 text-xs">
          <div className="text-muted-foreground">
            Showing <span className="font-medium text-foreground">{rankedProducts.length > 0 ? (currentPage - 1) * pageSize + 1 : 0}</span> to{" "}
            <span className="font-medium text-foreground">{Math.min(currentPage * pageSize, rankedProducts.length)}</span> of{" "}
            <span className="font-medium text-foreground">{rankedProducts.length}</span> products
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground">Rows per page:</span>
              <Select
                value={String(pageSize)}
                onValueChange={(val) => {
                  setPageSize(Number(val));
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="h-8 w-16 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10</SelectItem>
                  <SelectItem value="25">25</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>

              <span className="px-2 font-medium">
                Page {currentPage} of {totalPages}
              </span>

              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
