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
  Download,
  Package,
  Search,
  ShoppingBag,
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex items-center justify-center w-10 h-10 rounded-full bg-primary text-primary-foreground shadow-xs shrink-0">
            <ShoppingBag className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-headline text-2xl md:text-3xl font-bold text-foreground">
              My Orders
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Track shipments, download invoices, and access purchased digital items.
            </p>
          </div>
        </div>

        {orders.length > 0 && (
          <div className="relative w-full sm:w-64">
            <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search order # or product..."
              className="pl-9 h-9 rounded-xl bg-background"
            />
          </div>
        )}
      </div>

      {/* Status Filter Pills */}
      {orders.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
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
                  "px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer",
                  active
                    ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                    : "bg-card text-muted-foreground border-border hover:border-primary/40 hover:text-foreground"
                )}
              >
                {status} ({count})
              </button>
            );
          })}
        </div>
      )}

      <Card className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
        <CardHeader className="p-4 sm:p-5 bg-muted/40 border-b border-border">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base sm:text-lg font-bold text-foreground">
                Order History
              </CardTitle>
              <CardDescription>View your recent and past orders.</CardDescription>
            </div>
            <Badge
              variant="outline"
              className="rounded-full bg-primary/10 text-primary border-primary/25 font-bold text-xs px-2.5"
            >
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
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 rounded-full bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground"
                            >
                              <Link href={`/account/orders/${order.id}`}>
                                <ArrowRight className="h-4 w-4" />
                                <span className="sr-only">View Order</span>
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
