"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { SeedButton } from "@/components/admin/seed-button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { collection, docToJSON, getDocs } from "@/lib/db";
import { db } from "@/lib/db";
import { useCurrency } from "@/hooks/use-currency";
import { cn } from "@/lib/utils";
import type { Order, Product } from "@/lib/placeholder-data";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  DollarSign,
  Eye,
  LayoutDashboard,
  Package,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  Truck,
  Users,
} from "lucide-react";

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

type OrderStatusKey = Order["status"];

const STATUS_META: Record<
  OrderStatusKey,
  { label: string; color: string; badgeClass: string }
> = {
  Pending: {
    label: "Pending",
    color: "#f59e0b",
    badgeClass:
      "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30",
  },
  Processing: {
    label: "Processing",
    color: "#3b82f6",
    badgeClass:
      "bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30",
  },
  Shipped: {
    label: "Shipped",
    color: "#8b5cf6",
    badgeClass:
      "bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-500/30",
  },
  Delivered: {
    label: "Delivered",
    color: "#10b981",
    badgeClass:
      "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
  },
  Cancelled: {
    label: "Cancelled",
    color: "#ef4444",
    badgeClass:
      "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30",
  },
};

function getOrderTimestamp(order: Order): number {
  const raw = order.date || (order as any).createdAt;
  if (!raw) return 0;
  const ts = new Date(raw).getTime();
  return Number.isNaN(ts) ? 0 : ts;
}

function formatPaymentMethodLabel(method?: string): string {
  switch (method) {
    case "bkash":
      return "bKash";
    case "sslcommerz":
      return "SSLCommerz";
    case "cod":
      return "COD";
    case "stripe":
      return "Stripe";
    case "paypal":
      return "PayPal";
    default:
      return method ? method.toUpperCase() : "Standard";
  }
}

export default function AdminDashboardPage() {
  const { formatPrice, symbol } = useCurrency();

  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customersCount, setCustomersCount] = useState(0);
  const [dailyVisitors, setDailyVisitors] = useState(0);
  const [totalVisitors, setTotalVisitors] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const fetchDashboardData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setIsRefreshing(true);
    } else {
      setLoading(true);
    }
    setFetchError(null);

    try {
      const [ordersRes, customersRes, productsRes, analyticsRes] =
        await Promise.allSettled([
          getDocs(collection(db, "orders")),
          getDocs(collection(db, "customers")),
          getDocs(collection(db, "products")),
          getDocs(collection(db, "analytics")),
        ]);

      if (ordersRes.status === "fulfilled") {
        setOrders(ordersRes.value.docs.map((d) => docToJSON(d) as Order));
      } else {
        throw ordersRes.reason;
      }

      if (customersRes.status === "fulfilled") {
        setCustomersCount(customersRes.value.size);
      }

      if (productsRes.status === "fulfilled") {
        setProducts(productsRes.value.docs.map((d) => docToJSON(d) as Product));
      }

      if (analyticsRes.status === "fulfilled") {
        const today = new Date().toISOString().split("T")[0];
        const todayDocId = `daily_visits_${today}`;
        let todayCount = 0;
        let allVisits = 0;

        for (const snap of analyticsRes.value.docs) {
          const data = snap.data() as { count?: number; id?: string; _id?: string };
          const count = Number(data?.count) || 0;
          allVisits += count;
          if (snap.id === todayDocId || data?.id === todayDocId || data?._id === todayDocId) {
            todayCount = count;
          }
        }
        setDailyVisitors(todayCount);
        setTotalVisitors(allVisits);
      }

      setLastUpdated(new Date());
    } catch (error) {
      console.error("Failed to fetch dashboard data:", error);
      setFetchError("Could not load latest store telemetry. Please try refreshing.");
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData(false);
  }, [fetchDashboardData]);

  // Derived real-time metrics
  const metrics = useMemo(() => {
    const nonCancelled = orders.filter((o) => o.status !== "Cancelled");
    const delivered = orders.filter((o) => o.status === "Delivered");
    const pending = orders.filter((o) => o.status === "Pending");
    const inTransit = orders.filter(
      (o) => o.status === "Processing" || o.status === "Shipped"
    );

    const grossRevenue = nonCancelled.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const deliveredRevenue = delivered.reduce((sum, o) => sum + (Number(o.total) || 0), 0);
    const avgOrderValue = nonCancelled.length > 0 ? grossRevenue / nonCancelled.length : 0;

    // Monthly series across all 12 months
    const monthlyChart = MONTH_NAMES.map((name) => ({
      name,
      grossRevenue: 0,
      deliveredRevenue: 0,
      orders: 0,
    }));

    for (const order of nonCancelled) {
      const ts = getOrderTimestamp(order);
      if (!ts) continue;
      const monthIdx = new Date(ts).getMonth();
      if (monthlyChart[monthIdx]) {
        const total = Number(order.total) || 0;
        monthlyChart[monthIdx].grossRevenue += total;
        monthlyChart[monthIdx].orders += 1;
        if (order.status === "Delivered") {
          monthlyChart[monthIdx].deliveredRevenue += total;
        }
      }
    }

    // Recent orders sorted newest first
    const recentOrders = [...orders]
      .sort((a, b) => getOrderTimestamp(b) - getOrderTimestamp(a))
      .slice(0, 7);

    // Order Status Distribution for Donut Chart
    const statusCounts: Record<OrderStatusKey, number> = {
      Pending: 0,
      Processing: 0,
      Shipped: 0,
      Delivered: 0,
      Cancelled: 0,
    };
    for (const o of orders) {
      if (o.status && statusCounts[o.status] !== undefined) {
        statusCounts[o.status] += 1;
      }
    }
    const statusDistribution = (Object.keys(STATUS_META) as OrderStatusKey[]).map((key) => ({
      key,
      name: STATUS_META[key].label,
      value: statusCounts[key],
      color: STATUS_META[key].color,
      pct: orders.length > 0 ? Math.round((statusCounts[key] / orders.length) * 100) : 0,
    }));

    // Aggregated Top Customers from non-cancelled orders
    const customerMap = new Map<
      string,
      {
        key: string;
        name: string;
        email: string;
        avatar: string;
        ordersCount: number;
        totalSpent: number;
      }
    >();

    for (const order of nonCancelled) {
      const emailKey = (order.customerEmail || "").trim().toLowerCase();
      const key = emailKey || order.userId || order.customerName || order.id;
      const existing = customerMap.get(key);
      const amount = Number(order.total) || 0;
      if (existing) {
        existing.ordersCount += 1;
        existing.totalSpent += amount;
        if (!existing.avatar && order.customerAvatar) {
          existing.avatar = order.customerAvatar;
        }
      } else {
        customerMap.set(key, {
          key,
          name: order.customerName || "Customer",
          email: order.customerEmail || "No email provided",
          avatar: order.customerAvatar || "",
          ordersCount: 1,
          totalSpent: amount,
        });
      }
    }

    const topCustomers = Array.from(customerMap.values())
      .sort((a, b) => b.totalSpent - a.totalSpent)
      .slice(0, 6);

    const repeatBuyers = Array.from(customerMap.values()).filter(
      (c) => c.ordersCount > 1
    ).length;

    const lowStockProducts = products.filter(
      (p) => p.manageStock !== false && Number(p.stock ?? 0) <= 5
    );

    const conversionRate =
      totalVisitors > 0 ? ((nonCancelled.length / totalVisitors) * 100).toFixed(1) : "0.0";

    return {
      grossRevenue,
      deliveredRevenue,
      avgOrderValue,
      totalOrders: nonCancelled.length,
      allOrdersCount: orders.length,
      pendingCount: pending.length,
      inTransitCount: inTransit.length,
      deliveredCount: delivered.length,
      monthlyChart,
      recentOrders,
      statusDistribution,
      topCustomers,
      activeBuyersCount: customerMap.size,
      repeatBuyers,
      lowStockCount: lowStockProducts.length,
      conversionRate,
    };
  }, [orders, products, totalVisitors]);

  const activeStatusSlices = metrics.statusDistribution.filter((s) => s.value > 0);

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <Card className="border-border/80 shadow-xs bg-card overflow-hidden">
        <CardContent className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-violet-600 via-primary to-fuchsia-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-primary/25">
              <LayoutDashboard className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                  Store Dashboard
                </h1>
                {!loading && (
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[11px] font-medium",
                      metrics.pendingCount > 0
                        ? "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30"
                        : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                    )}
                  >
                    {metrics.pendingCount > 0
                      ? `${metrics.pendingCount} Pending ${metrics.pendingCount === 1 ? "Order" : "Orders"}`
                      : "All Orders Caught Up"}
                  </Badge>
                )}
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                Real-time store revenue, order fulfillment pipeline, customer activity, and catalog inventory health.
                {lastUpdated && (
                  <span className="ml-2 text-[11px] opacity-80">
                    · Synced {lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fetchDashboardData(true)}
              disabled={isRefreshing || loading}
              className="h-9 gap-1.5"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")} />
              <span>{isRefreshing ? "Refreshing..." : "Refresh"}</span>
            </Button>
            <SeedButton />
          </div>
        </CardContent>
      </Card>

      {fetchError && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Dashboard Telemetry Error</AlertTitle>
          <AlertDescription className="flex items-center justify-between gap-4 flex-wrap">
            <span>{fetchError}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fetchDashboardData(true)}
              className="bg-background text-foreground h-8"
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Primary KPI Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Gross Revenue */}
        <Card className="border-border/80 shadow-xs bg-card">
          <CardContent className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Gross Revenue
                </p>
                {loading ? (
                  <Skeleton className="h-8 w-32 mt-1" />
                ) : (
                  <div className="text-2xl font-bold tracking-tight tabular-nums truncate">
                    {formatPrice(metrics.grossRevenue)}
                  </div>
                )}
              </div>
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-emerald-500 via-teal-500 to-green-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-emerald-500/25">
                <DollarSign className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-border/60 flex items-center justify-between gap-2 text-xs text-muted-foreground">
              {loading ? (
                <Skeleton className="h-4 w-full" />
              ) : (
                <>
                  <span className="truncate">
                    Delivered: <strong className="text-foreground">{formatPrice(metrics.deliveredRevenue)}</strong>
                  </span>
                  <span className="shrink-0">
                    Avg {formatPrice(metrics.avgOrderValue)}
                  </span>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Active Orders */}
        <Card className="border-border/80 shadow-xs bg-card">
          <CardContent className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Total Orders
                </p>
                {loading ? (
                  <Skeleton className="h-8 w-20 mt-1" />
                ) : (
                  <div className="text-2xl font-bold tracking-tight tabular-nums">
                    {metrics.totalOrders.toLocaleString()}
                  </div>
                )}
              </div>
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-violet-600 via-purple-600 to-fuchsia-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-purple-500/25">
                <ShoppingBag className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-border/60 flex items-center justify-between gap-2 text-xs text-muted-foreground">
              {loading ? (
                <Skeleton className="h-4 w-full" />
              ) : (
                <>
                  <span>
                    <strong className="text-foreground">{metrics.deliveredCount}</strong> delivered ·{" "}
                    <strong className="text-amber-600 dark:text-amber-400">{metrics.pendingCount}</strong> pending
                  </span>
                  <Link href="/admin/orders" className="text-primary hover:underline font-medium shrink-0">
                    Orders →
                  </Link>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Registered Customers */}
        <Card className="border-border/80 shadow-xs bg-card">
          <CardContent className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Customers
                </p>
                {loading ? (
                  <Skeleton className="h-8 w-20 mt-1" />
                ) : (
                  <div className="text-2xl font-bold tracking-tight tabular-nums">
                    {customersCount.toLocaleString()}
                  </div>
                )}
              </div>
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-blue-500 via-indigo-500 to-cyan-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-500/25">
                <Users className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-border/60 flex items-center justify-between gap-2 text-xs text-muted-foreground">
              {loading ? (
                <Skeleton className="h-4 w-full" />
              ) : (
                <>
                  <span>
                    <strong className="text-foreground">{metrics.activeBuyersCount}</strong> buyers ·{" "}
                    <strong className="text-foreground">{metrics.repeatBuyers}</strong> repeat
                  </span>
                  <Link href="/admin/customers" className="text-primary hover:underline font-medium shrink-0">
                    Directory →
                  </Link>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Traffic & Conversion */}
        <Card className="border-border/80 shadow-xs bg-card">
          <CardContent className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Daily Visitors
                </p>
                {loading ? (
                  <Skeleton className="h-8 w-20 mt-1" />
                ) : (
                  <div className="text-2xl font-bold tracking-tight tabular-nums">
                    {dailyVisitors.toLocaleString()}
                  </div>
                )}
              </div>
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-amber-500/25">
                <Eye className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-3 pt-2.5 border-t border-border/60 flex items-center justify-between gap-2 text-xs text-muted-foreground">
              {loading ? (
                <Skeleton className="h-4 w-full" />
              ) : (
                <>
                  <span>
                    Total: <strong className="text-foreground">{totalVisitors.toLocaleString()}</strong>
                  </span>
                  <span>
                    Conv: <strong className="text-foreground">{metrics.conversionRate}%</strong>
                  </span>
                </>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Store Operations Status Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Link
          href="/admin/orders"
          className="group rounded-xl border border-border/80 bg-card p-3.5 flex items-center justify-between gap-2 hover:border-amber-500/40 transition-colors shadow-2xs"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Pending Queue
            </p>
            <p className="text-lg font-bold mt-0.5 tabular-nums">
              {loading ? "—" : metrics.pendingCount}
            </p>
          </div>
          <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-amber-400 to-orange-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-amber-500/25">
            <Clock className="h-4 w-4" />
          </div>
        </Link>

        <Link
          href="/admin/orders"
          className="group rounded-xl border border-border/80 bg-card p-3.5 flex items-center justify-between gap-2 hover:border-blue-500/40 transition-colors shadow-2xs"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              In Fulfillment
            </p>
            <p className="text-lg font-bold mt-0.5 tabular-nums">
              {loading ? "—" : metrics.inTransitCount}
            </p>
          </div>
          <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-sky-500 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-sky-500/25">
            <Truck className="h-4 w-4" />
          </div>
        </Link>

        <Link
          href="/admin/products"
          className="group rounded-xl border border-border/80 bg-card p-3.5 flex items-center justify-between gap-2 hover:border-primary/40 transition-colors shadow-2xs"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Catalog Products
            </p>
            <p className="text-lg font-bold mt-0.5 tabular-nums">
              {loading ? "—" : products.length}
            </p>
          </div>
          <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-purple-600 to-fuchsia-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-purple-500/25">
            <Package className="h-4 w-4" />
          </div>
        </Link>

        <Link
          href="/admin/inventory"
          className="group rounded-xl border border-border/80 bg-card p-3.5 flex items-center justify-between gap-2 hover:border-rose-500/40 transition-colors shadow-2xs"
        >
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Low Stock (≤5)
            </p>
            <p
              className={cn(
                "text-lg font-bold mt-0.5 tabular-nums",
                !loading && metrics.lowStockCount > 0 && "text-rose-600 dark:text-rose-400"
              )}
            >
              {loading ? "—" : metrics.lowStockCount}
            </p>
          </div>
          <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-rose-500 to-red-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-rose-500/25">
            <AlertTriangle className="h-4 w-4" />
          </div>
        </Link>
      </div>

      {/* Revenue Chart + Recent Orders */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-7">
        <Card className="lg:col-span-4 min-w-0 border-border/80 shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base sm:text-lg font-bold flex items-center gap-2">
                  <TrendingUp className="h-4 w-4 text-primary" />
                  <span>Monthly Revenue Overview</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Gross non-cancelled vs. delivered order revenue by month
                </CardDescription>
              </div>
              <Badge variant="outline" className="text-[11px] w-fit">
                {symbol} Currency
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="pl-1 sm:pl-2">
            {loading ? (
              <Skeleton className="w-full h-[330px]" />
            ) : (
              <ResponsiveContainer width="100%" height={330}>
                <BarChart data={metrics.monthlyChart}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="name"
                    stroke="#888888"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    stroke="#888888"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(value) => `${symbol}${value}`}
                  />
                  <Tooltip
                    cursor={{ fill: "hsl(var(--primary) / 0.08)" }}
                    formatter={(value: number, name: string) => [
                      formatPrice(Number(value) || 0),
                      name,
                    ]}
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "0.75rem",
                      boxShadow: "0 10px 25px -5px rgb(0 0 0 / 0.1)",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar
                    dataKey="grossRevenue"
                    name="Gross Revenue"
                    fill="hsl(var(--primary))"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="deliveredRevenue"
                    name="Delivered Revenue"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3 min-w-0 border-border/80 shadow-xs flex flex-col">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base sm:text-lg font-bold">Recent Orders</CardTitle>
                <CardDescription className="text-xs">
                  Latest customer orders and live fulfillment status
                </CardDescription>
              </div>
              <Link
                href="/admin/orders"
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline shrink-0"
              >
                <span>View All</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </CardHeader>
          <CardContent className="flex-1">
            {loading ? (
              <div className="space-y-5">
                {[...Array(6)].map((_, i) => (
                  <div className="flex items-center gap-3" key={i}>
                    <Skeleton className="h-9 w-9 rounded-full shrink-0" />
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-3 w-44" />
                    </div>
                    <Skeleton className="h-4 w-16 shrink-0" />
                  </div>
                ))}
              </div>
            ) : metrics.recentOrders.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-64 text-center text-muted-foreground">
                <ShoppingBag className="h-8 w-8 mb-2 opacity-40" />
                <p className="text-sm font-medium">No orders recorded yet</p>
                <p className="text-xs mt-0.5">New customer orders will appear here automatically.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {metrics.recentOrders.map((order) => {
                  const statusCfg = STATUS_META[order.status] || STATUS_META.Pending;
                  return (
                    <div
                      key={order.id}
                      className="flex items-center gap-3 pb-3 last:pb-0 border-b last:border-b-0 border-border/50"
                    >
                      <Avatar className="h-9 w-9 shrink-0">
                        <AvatarImage
                          src={order.customerAvatar}
                          alt={order.customerName}
                          data-ai-hint="person face"
                        />
                        <AvatarFallback>
                          {(order.customerName || "C").charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <p className="text-sm font-semibold leading-none truncate">
                            {order.customerName || "Customer"}
                          </p>
                          <Badge
                            variant="outline"
                            className={cn("text-[10px] px-1.5 py-0 shrink-0", statusCfg.badgeClass)}
                          >
                            {statusCfg.label}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground truncate">
                          #{order.orderNumber} · {formatPaymentMethodLabel(order.paymentMethod)}
                        </p>
                      </div>
                      <div className="ml-auto font-semibold text-sm shrink-0 tabular-nums">
                        {formatPrice(Number(order.total) || 0)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Trends + Order Status Distribution */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-7">
        <Card className="lg:col-span-4 min-w-0 border-border/80 shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-base sm:text-lg font-bold">
              Sales &amp; Order Volume Trends
            </CardTitle>
            <CardDescription className="text-xs">
              Monthly gross sales trajectory across the year
            </CardDescription>
          </CardHeader>
          <CardContent className="pl-1 sm:pl-2">
            {loading ? (
              <Skeleton className="h-[320px] w-full" />
            ) : (
              <ResponsiveContainer width="100%" height={320}>
                <LineChart data={metrics.monthlyChart}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="name"
                    stroke="#888888"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    yAxisId="revenue"
                    stroke="#888888"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(value) => `${symbol}${value}`}
                  />
                  <YAxis
                    yAxisId="orders"
                    orientation="right"
                    stroke="#10b981"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    formatter={(value: number, name: string) => [
                      name === "Orders" ? value : formatPrice(Number(value) || 0),
                      name,
                    ]}
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "0.75rem",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Line
                    yAxisId="revenue"
                    type="monotone"
                    dataKey="grossRevenue"
                    stroke="hsl(var(--primary))"
                    strokeWidth={2.5}
                    activeDot={{ r: 6 }}
                    name="Gross Revenue"
                  />
                  <Line
                    yAxisId="orders"
                    type="monotone"
                    dataKey="orders"
                    stroke="#10b981"
                    strokeWidth={2}
                    name="Orders"
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3 min-w-0 border-border/80 shadow-xs flex flex-col">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base sm:text-lg font-bold">
                  Order Status Distribution
                </CardTitle>
                <CardDescription className="text-xs">
                  Breakdown across all {metrics.allOrdersCount} recorded orders
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col justify-between gap-4">
            {loading ? (
              <Skeleton className="h-[300px] w-full" />
            ) : activeStatusSlices.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-[300px] text-center text-muted-foreground">
                <Package className="h-8 w-8 mb-2 opacity-40" />
                <p className="text-sm font-medium">No order status data yet</p>
                <p className="text-xs mt-0.5">Order status breakdown will render once orders exist.</p>
              </div>
            ) : (
              <>
                <div className="h-[210px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={activeStatusSlices}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={3}
                      >
                        {activeStatusSlices.map((entry) => (
                          <Cell key={entry.key} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value: number, name: string) => [
                          `${value} orders`,
                          name,
                        ]}
                        contentStyle={{
                          backgroundColor: "hsl(var(--card))",
                          border: "1px solid hsl(var(--border))",
                          borderRadius: "0.75rem",
                          fontSize: "12px",
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="space-y-2 pt-2 border-t border-border/60">
                  {metrics.statusDistribution.map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="font-medium truncate">{item.name}</span>
                      </span>
                      <span className="text-muted-foreground tabular-nums shrink-0">
                        <strong className="text-foreground">{item.value}</strong> ({item.pct}%)
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Top Customers by Revenue */}
      <Card className="border-border/80 shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base sm:text-lg font-bold">
                Top Customers by Revenue
              </CardTitle>
              <CardDescription className="text-xs">
                Ranked by cumulative non-cancelled order spend
              </CardDescription>
            </div>
            <Link
              href="/admin/customers"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline shrink-0"
            >
              <span>All Customers</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-4">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="flex items-center space-x-4">
                  <Skeleton className="h-10 w-10 rounded-full" />
                  <div className="space-y-2 flex-1">
                    <Skeleton className="h-4 w-1/3" />
                    <Skeleton className="h-3 w-1/4" />
                  </div>
                  <Skeleton className="h-4 w-20" />
                </div>
              ))}
            </div>
          ) : metrics.topCustomers.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              No customer order revenue recorded yet.
            </div>
          ) : (
            <div className="w-full overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Customer</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead className="text-right">Orders</TableHead>
                    <TableHead className="text-right">Total Spent</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {metrics.topCustomers.map((customer) => (
                    <TableRow key={customer.key}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8 shrink-0">
                            <AvatarImage
                              src={customer.avatar}
                              alt={customer.name}
                              data-ai-hint="person face"
                            />
                            <AvatarFallback>
                              {customer.name.charAt(0).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <span className="font-medium whitespace-nowrap">
                            {customer.name}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {customer.email}
                      </TableCell>
                      <TableCell className="text-right tabular-nums font-medium">
                        {customer.ordersCount}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap font-semibold tabular-nums">
                        {formatPrice(customer.totalSpent)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
