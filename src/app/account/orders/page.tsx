"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { type Order } from "@/lib/placeholder-data";
import { useAuth } from "@/hooks/use-auth";
import { useCurrency } from "@/hooks/use-currency";
import { collection, query, where, getDocs, docToJSON, db } from "@/lib/db";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  Package,
  Search,
  ShoppingBag,
  Sparkles,
  Wallet,
  X,
} from "lucide-react";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { cn } from "@/lib/utils";

const STATUS_FILTERS: Array<"All" | Order["status"]> = [
  "All",
  "Pending",
  "Processing",
  "Shipped",
  "Delivered",
  "Cancelled",
];

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const { user, isLoading: isAuthLoading } = useAuth();
  const { formatPrice } = useCurrency();
  const [isOrdersLoading, setIsOrdersLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"All" | Order["status"]>("All");
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    if (isAuthLoading) return;

    if (!user) {
      setOrders([]);
      setIsOrdersLoading(false);
      return;
    }

    let active = true;
    const fetchOrders = async () => {
      setIsOrdersLoading(true);
      try {
        const ordersQuery = query(collection(db, "orders"), where("userId", "==", user.uid));
        const querySnapshot = await getDocs(ordersQuery);
        if (!active) return;

        const userOrders = querySnapshot.docs.map((d) => docToJSON(d) as Order);
        userOrders.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        setOrders(userOrders);
      } catch (error) {
        console.error("Failed to fetch orders:", error);
        if (active) setOrders([]);
      } finally {
        if (active) setIsOrdersLoading(false);
      }
    };

    fetchOrders();
    return () => {
      active = false;
    };
  }, [user, isAuthLoading]);

  const filteredOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== "All" && order.status !== statusFilter) return false;
      if (!q) return true;
      const numMatch = order.orderNumber?.toLowerCase().includes(q);
      const itemMatch = Array.isArray(order.items)
        ? order.items.some((item) => item.name?.toLowerCase().includes(q))
        : false;
      return Boolean(numMatch || itemMatch);
    });
  }, [orders, statusFilter, searchTerm]);

  const getStatusBadgeClass = (status: Order["status"]) => {
    switch (status) {
      case "Delivered":
        return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30";
      case "Processing":
      case "Shipped":
        return "bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30";
      case "Pending":
        return "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30";
      case "Cancelled":
        return "bg-destructive/15 text-destructive border-destructive/30";
      default:
        return "";
    }
  };

  const isLoading = isAuthLoading || isOrdersLoading;

  const orderStats = useMemo(() => {
    const delivered = orders.filter((o) => o.status === "Delivered").length;
    const inProgress = orders.filter((o) =>
      ["Pending", "Processing", "Shipped"].includes(o.status)
    ).length;
    const totalSpent = orders
      .filter((o) => o.status !== "Cancelled")
      .reduce((sum, o) => sum + Number(o.total || 0), 0);
    return { total: orders.length, delivered, inProgress, totalSpent };
  }, [orders]);

  return (
    <div className="space-y-4">
      {/* Top Header Card */}
      <div className="rounded-2xl border border-border/80 bg-card px-4 py-3.5 sm:px-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="h-10 w-10 rounded-xl bg-gradient-to-br from-violet-600 via-primary to-fuchsia-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <ShoppingBag className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h1 className="font-headline text-lg sm:text-xl font-bold tracking-tight text-foreground truncate">
              My Orders
            </h1>
            <p className="text-[11px] sm:text-xs text-muted-foreground truncate">
              Track shipments, download invoices, and access purchased digital items.
            </p>
          </div>
        </div>

        <div className="relative w-full sm:w-64 shrink-0">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search order # or product..."
            style={{ paddingLeft: "2.25rem", paddingRight: searchTerm ? "2rem" : undefined }}
            className="h-9 rounded-xl bg-muted/30 text-xs"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Compact Gradient Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-violet-300/70 dark:border-violet-800/50 bg-gradient-to-br from-violet-50 via-purple-50/80 to-fuchsia-100/70 dark:from-violet-950/50 dark:via-purple-950/40 dark:to-fuchsia-950/40 px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-xs">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300 truncate">
              Total Orders
            </p>
            <p className="text-base sm:text-lg font-black text-violet-900 dark:text-violet-100 mt-0.5">
              {orderStats.total}
            </p>
          </div>
          <span className="h-8 w-8 rounded-lg bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Package className="h-4 w-4" />
          </span>
        </div>

        <div className="rounded-xl border border-emerald-300/70 dark:border-emerald-800/50 bg-gradient-to-br from-emerald-50 via-teal-50/80 to-green-100/70 dark:from-emerald-950/50 dark:via-teal-950/40 dark:to-green-950/40 px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-xs">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 truncate">
              Delivered
            </p>
            <p className="text-base sm:text-lg font-black text-emerald-800 dark:text-emerald-200 mt-0.5">
              {orderStats.delivered}
            </p>
          </div>
          <span className="h-8 w-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <CheckCircle2 className="h-4 w-4" />
          </span>
        </div>

        <div className="rounded-xl border border-sky-300/70 dark:border-sky-800/50 bg-gradient-to-br from-sky-50 via-blue-50/80 to-indigo-100/70 dark:from-sky-950/50 dark:via-blue-950/40 dark:to-indigo-950/40 px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-xs">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300 truncate">
              In Progress
            </p>
            <p className="text-base sm:text-lg font-black text-sky-800 dark:text-sky-200 mt-0.5">
              {orderStats.inProgress}
            </p>
          </div>
          <span className="h-8 w-8 rounded-lg bg-gradient-to-br from-sky-500 to-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Clock className="h-4 w-4" />
          </span>
        </div>

        <div className="rounded-xl border border-amber-300/70 dark:border-amber-800/50 bg-gradient-to-br from-amber-50 via-orange-50/80 to-yellow-100/70 dark:from-amber-950/50 dark:via-orange-950/40 dark:to-yellow-950/40 px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-xs">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 truncate">
              Total Spent
            </p>
            <p className="text-base sm:text-lg font-black text-amber-800 dark:text-amber-200 mt-0.5 truncate">
              {formatPrice(orderStats.totalSpent)}
            </p>
          </div>
          <span className="h-8 w-8 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Wallet className="h-4 w-4" />
          </span>
        </div>
      </div>

      {/* Status Filter Pills */}
      {orders.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {STATUS_FILTERS.map((status) => {
            const count =
              status === "All" ? orders.length : orders.filter((o) => o.status === status).length;
            const active = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={cn(
                  "px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all whitespace-nowrap cursor-pointer",
                  active
                    ? "bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white border-transparent shadow-xs"
                    : "bg-card text-muted-foreground border-border hover:border-primary/40 hover:text-foreground"
                )}
              >
                {status} ({count})
              </button>
            );
          })}
        </div>
      )}

      <Card className="rounded-2xl border border-border/80 bg-card shadow-xs overflow-hidden">
        <CardHeader className="p-4 sm:p-5 bg-muted/35 border-b border-border/80">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base sm:text-lg font-bold text-foreground flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                Order History
              </CardTitle>
              <CardDescription className="text-xs">View your recent and past orders.</CardDescription>
            </div>
            <Badge className="rounded-full bg-gradient-to-r from-indigo-600 to-blue-600 text-white border-0 font-bold text-xs px-3 py-0.5 shadow-2xs">
              {filteredOrders.length} {filteredOrders.length === 1 ? "order" : "orders"}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-0 sm:p-2">
          {isLoading ? (
            <div className="py-14 flex justify-center">
              <LoadingSpinner size="md" label="Loading your orders..." />
            </div>
          ) : filteredOrders.length > 0 ? (
            <>
              {/* Mobile Order Cards */}
              <div className="md:hidden divide-y divide-border/70 px-4">
                {filteredOrders.map((order) => {
                  const itemsCount = Array.isArray(order.items)
                    ? order.items.reduce((s, it) => s + (it.quantity || 1), 0)
                    : 0;
                  const hasDigital = Array.isArray(order.items)
                    ? order.items.some((it) => it.productType === "Digital")
                    : false;

                  return (
                    <div key={order.id} className="py-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <Link
                          href={`/account/orders/${order.id}`}
                          className="font-bold text-sm text-foreground hover:text-primary"
                        >
                          #{order.orderNumber}
                        </Link>
                        <Badge
                          variant="outline"
                          className={cn("text-[11px] font-bold", getStatusBadgeClass(order.status))}
                        >
                          {order.status}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>
                          {new Date(order.date).toLocaleDateString()} • {itemsCount}{" "}
                          {itemsCount === 1 ? "item" : "items"}
                        </span>
                        <span className="font-bold text-sm text-foreground">
                          {formatPrice(order.total)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <Button asChild size="sm" variant="outline" className="flex-1 rounded-xl h-8 text-xs">
                          <Link href={`/account/orders/${order.id}`}>View Details</Link>
                        </Button>
                        {hasDigital && (
                          <Button asChild size="sm" variant="secondary" className="rounded-xl h-8 text-xs">
                            <Link href="/account/downloads">
                              <Download className="mr-1.5 h-3.5 w-3.5" />
                              Downloads
                            </Link>
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Order</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Items</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Payment</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredOrders.map((order) => {
                      const itemsCount = Array.isArray(order.items)
                        ? order.items.reduce((s, it) => s + (it.quantity || 1), 0)
                        : 0;
                      const hasDigital = Array.isArray(order.items)
                        ? order.items.some((it) => it.productType === "Digital")
                        : false;

                      return (
                        <TableRow key={order.id}>
                          <TableCell className="font-semibold text-foreground">
                            <Link href={`/account/orders/${order.id}`} className="hover:text-primary">
                              #{order.orderNumber}
                            </Link>
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {new Date(order.date).toLocaleDateString()}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            <div className="flex items-center gap-2">
                              <span>
                                {itemsCount} {itemsCount === 1 ? "item" : "items"}
                              </span>
                              {hasDigital && (
                                <Link
                                  href="/account/downloads"
                                  className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[10px] font-semibold hover:bg-primary/20"
                                >
                                  <Download className="h-2.5 w-2.5" />
                                  Digital
                                </Link>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="outline"
                              className={cn("font-semibold", getStatusBadgeClass(order.status))}
                            >
                              {order.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs uppercase font-medium text-muted-foreground">
                            {order.paymentMethod || "COD"}
                          </TableCell>
                          <TableCell className="text-right font-bold text-foreground">
                            {formatPrice(order.total)}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              asChild
                              size="sm"
                              className="h-8 px-3 rounded-xl text-xs font-semibold gap-1 bg-gradient-to-r from-violet-600 to-indigo-600 text-white hover:opacity-95 border-0 shadow-xs"
                            >
                              <Link href={`/account/orders/${order.id}`}>
                                View
                                <ArrowRight className="h-3.5 w-3.5" />
                              </Link>
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </>
          ) : (
            <div className="text-center py-12 px-4">
              <span className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-primary/10 text-primary">
                <Package className="h-6 w-6" />
              </span>
              <h3 className="mt-3 text-base font-semibold text-foreground">
                {searchTerm || statusFilter !== "All"
                  ? "No matching orders found"
                  : "You have not placed any orders yet"}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {searchTerm || statusFilter !== "All"
                  ? "Try clearing your search or selecting another status filter."
                  : "Browse our catalog and place your first order."}
              </p>
              <Button asChild size="sm" className="mt-5 rounded-xl">
                <Link href="/products">Start Shopping</Link>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
