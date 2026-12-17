"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { useCurrency } from "@/hooks/use-currency";
import { useAuth } from "@/hooks/use-auth";
import { normalizeCartImage } from "@/lib/cart-utils";
import { collection, db, docToJSON, getDocs, query, where } from "@/lib/db";
import type { Order } from "@/lib/placeholder-data";
import { cn } from "@/lib/utils";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  Package,
  PackageSearch,
  ShoppingBag,
  Truck,
  XCircle,
} from "lucide-react";

const formSchema = z.object({
  orderNumber: z.string().trim().min(1, { message: "Order number is required." }),
  email: z.string().trim().email({ message: "Please enter a valid email address." }),
});

const TRACKING_STEPS: Array<{
  status: Exclude<Order["status"], "Cancelled">;
  label: string;
  sublabel: string;
  icon: typeof Clock;
}> = [
  { status: "Pending", label: "Order Placed", sublabel: "Order received", icon: Clock },
  { status: "Processing", label: "Processing", sublabel: "Packing items", icon: Package },
  { status: "Shipped", label: "Shipped", sublabel: "Out for delivery", icon: Truck },
  { status: "Delivered", label: "Delivered", sublabel: "Completed", icon: CheckCircle2 },
];

interface TrackOrderViewProps {
  inAccountShell?: boolean;
}

function TrackOrderInner({ inAccountShell = false }: TrackOrderViewProps) {
  const searchParams = useSearchParams();
  const initialOrderNum = searchParams.get("orderNumber") || "";
  const { formatPrice } = useCurrency();
  const { user } = useAuth();

  const [mounted, setMounted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [foundOrder, setFoundOrder] = useState<Order | null>(null);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      orderNumber: initialOrderNum,
      email: "",
    },
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (initialOrderNum && !form.getValues("orderNumber")) {
      form.setValue("orderNumber", initialOrderNum);
    }
  }, [initialOrderNum, form]);

  // Inside /account/track-order, prefill user email and load quick-pick recent orders
  useEffect(() => {
    if (!inAccountShell || !user) return;
    if (user.email && !form.getValues("email")) {
      form.setValue("email", user.email);
    }

    let active = true;
    const loadRecent = async () => {
      try {
        const snap = await getDocs(query(collection(db, "orders"), where("userId", "==", user.uid)));
        if (!active) return;
        const list = snap.docs
          .map((d) => docToJSON(d) as Order)
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
          .slice(0, 5);
        setRecentOrders(list);
      } catch {
        if (active) setRecentOrders([]);
      }
    };
    loadRecent();
    return () => {
      active = false;
    };
  }, [inAccountShell, user, form]);

  async function submitLookup(orderNumber: string, email: string) {
    setIsLoading(true);
    setError(null);
    setFoundOrder(null);

    try {
      const response = await fetch("/api/orders/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber, email }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data?.error || "No order found with that order number and email.");
        return;
      }
      setFoundOrder(data as Order);
    } catch {
      setError("Could not search orders right now. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  function onSubmit(values: z.infer<typeof formSchema>) {
    void submitLookup(values.orderNumber, values.email);
  }

  const handleQuickSelectOrder = (order: Order) => {
    const emailToUse = order.customerEmail || user?.email || "";
    form.setValue("orderNumber", order.orderNumber);
    if (emailToUse) {
      form.setValue("email", emailToUse);
      void submitLookup(order.orderNumber, emailToUse);
    }
  };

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

  const activeStepIndex = foundOrder
    ? TRACKING_STEPS.findIndex((s) => s.status === foundOrder.status)
    : -1;

  return (
    <div className={inAccountShell ? "space-y-4" : "container mx-auto px-4 py-8 md:py-12 max-w-4xl space-y-8"}>
      {inAccountShell && (
        <div className="rounded-2xl border border-border/80 bg-card px-4 py-3.5 sm:px-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="h-10 w-10 rounded-xl bg-gradient-to-br from-violet-600 via-primary to-fuchsia-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <PackageSearch className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="font-headline text-lg sm:text-xl font-bold tracking-tight text-foreground truncate">
                Track Order
              </h1>
              <p className="text-[11px] sm:text-xs text-muted-foreground truncate">
                Select a recent order or look up any order number in real time.
              </p>
            </div>
          </div>

          <Button
            asChild
            size="sm"
            className="h-9 rounded-xl px-4 text-xs font-semibold gap-1.5 shrink-0 bg-gradient-to-r from-sky-500 to-blue-600 text-white border-0 shadow-xs hover:opacity-95"
          >
            <Link href="/account/orders">
              <ShoppingBag className="h-3.5 w-3.5" />
              All Orders
            </Link>
          </Button>
        </div>
      )}

      {/* Quick Recent Orders inside Account */}
      {inAccountShell && recentOrders.length > 0 && (
        <div className="rounded-2xl border border-border/80 bg-card p-4 space-y-2.5 shadow-2xs">
          <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
            Quick Track Recent Orders
          </p>
          <div className="flex flex-wrap gap-2">
            {recentOrders.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => handleQuickSelectOrder(o)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                  foundOrder?.orderNumber === o.orderNumber
                    ? "border-transparent bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white shadow-xs"
                    : "border-border bg-background text-foreground hover:border-primary/50 hover:bg-primary/5"
                )}
              >
                <span>#{o.orderNumber}</span>
                <span className="opacity-75">• {o.status}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Lookup Card */}
      <Card className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
        {!inAccountShell && (
          <CardHeader className="text-center bg-muted/40 border-b border-border px-6 py-7">
            <div className="mx-auto bg-primary text-primary-foreground rounded-full h-14 w-14 flex items-center justify-center mb-3 shadow-xs ring-4 ring-primary/15">
              <PackageSearch className="h-7 w-7" />
            </div>
            <CardTitle className="font-headline text-2xl sm:text-3xl font-bold text-foreground">
              Track Your Order
            </CardTitle>
            <CardDescription className="text-sm text-muted-foreground max-w-md mx-auto">
              Enter your order number and checkout email address to check real-time shipment progress. No login required.
            </CardDescription>
          </CardHeader>
        )}

        <CardContent className="p-5 sm:p-7">
          {mounted ? (
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="orderNumber"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-bold">Order Number</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="e.g., ORD-123456"
                            autoComplete="off"
                            data-lpignore="true"
                            className="h-10 rounded-xl bg-background"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-bold">Email Address</FormLabel>
                        <FormControl>
                          <Input
                            type="email"
                            placeholder="you@example.com"
                            data-lpignore="true"
                            className="h-10 rounded-xl bg-background"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <p className="text-xs text-muted-foreground">
                    {inAccountShell ? (
                      <>
                        Need full invoice history?{" "}
                        <Link href="/account/orders" className="text-primary font-semibold hover:underline">
                          Go to Orders
                        </Link>
                      </>
                    ) : (
                      <>
                        Have an account?{" "}
                        <Link href="/account/orders" className="text-primary font-semibold hover:underline">
                          View all your orders
                        </Link>
                      </>
                    )}
                  </p>
                  <Button
                    type="submit"
                    className="h-10 px-6 rounded-xl font-semibold sm:w-auto w-full bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white border-0 shadow-sm hover:opacity-95"
                    disabled={isLoading}
                  >
                    {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Track Order
                  </Button>
                </div>
              </form>
            </Form>
          ) : (
            <div className="h-[136px] flex items-center justify-center">
              <LoadingSpinner size="md" label="Loading order tracker..." />
            </div>
          )}

          {error && (
            <div className="mt-5 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive flex items-center gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Tracking Results Card */}
      {foundOrder && (
        <Card className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
          <CardHeader className="p-5 sm:p-6 bg-muted/40 border-b border-border">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex items-center justify-center w-9 h-9 rounded-full bg-primary text-primary-foreground shrink-0">
                  <Truck className="h-4 w-4" />
                </span>
                <div>
                  <CardTitle className="text-lg sm:text-xl font-bold text-foreground">
                    Order #{foundOrder.orderNumber}
                  </CardTitle>
                  <CardDescription>
                    Placed on {new Date(foundOrder.date).toLocaleDateString()}
                  </CardDescription>
                </div>
              </div>

              <Badge
                variant="outline"
                className={cn("text-xs font-bold px-3 py-1 self-start sm:self-auto", getStatusBadgeClass(foundOrder.status))}
              >
                {foundOrder.status}
              </Badge>
            </div>
          </CardHeader>

          <CardContent className="p-5 sm:p-6 space-y-6">
            <div>
              <h3 className="text-sm font-bold text-foreground mb-4">Shipment Timeline</h3>
              {foundOrder.status === "Cancelled" ? (
                <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 flex items-center gap-3 text-destructive">
                  <XCircle className="h-5 w-5 shrink-0" />
                  <div>
                    <p className="font-bold text-sm">Order Cancelled</p>
                    <p className="text-xs opacity-90">
                      This order has been cancelled. Contact our helpline if you need assistance.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {TRACKING_STEPS.map((step, idx) => {
                    const isCompleted = activeStepIndex >= idx;
                    const isCurrent = activeStepIndex === idx;
                    const StepIcon = step.icon;
                    return (
                      <div
                        key={step.status}
                        className={cn(
                          "rounded-xl border p-3.5 transition-all",
                          isCurrent
                            ? "border-primary bg-primary/10 ring-2 ring-primary/20"
                            : isCompleted
                            ? "border-emerald-500/35 bg-emerald-500/10"
                            : "border-border bg-muted/20 opacity-65"
                        )}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={cn(
                              "h-8 w-8 rounded-full flex items-center justify-center shrink-0",
                              isCurrent
                                ? "bg-primary text-primary-foreground"
                                : isCompleted
                                ? "bg-emerald-600 text-white"
                                : "bg-muted text-muted-foreground"
                            )}
                          >
                            <StepIcon className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-foreground truncate">{step.label}</p>
                            <p className="text-[11px] text-muted-foreground truncate">{step.sublabel}</p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <Separator />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
              <div className="rounded-xl border border-border bg-muted/25 p-3.5 space-y-1">
                <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <CreditCard className="h-3.5 w-3.5 text-primary" /> Payment
                </p>
                <p className="font-bold text-foreground uppercase text-xs">
                  {foundOrder.paymentMethod || "COD"}
                  {foundOrder.paymentStatus ? ` • ${foundOrder.paymentStatus}` : ""}
                </p>
              </div>

              <div className="rounded-xl border border-border bg-muted/25 p-3.5 space-y-1">
                <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <Truck className="h-3.5 w-3.5 text-primary" /> Delivery Method
                </p>
                <p className="font-bold text-foreground text-xs truncate">
                  {foundOrder.shippingMethod?.title || "Standard Delivery"}
                </p>
              </div>

              <div className="rounded-xl border border-border bg-muted/25 p-3.5 space-y-1">
                <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                  <ShoppingBag className="h-3.5 w-3.5 text-primary" /> Order Total
                </p>
                <p className="font-black text-primary text-base">
                  {formatPrice(foundOrder.total)}
                </p>
              </div>
            </div>

            {Array.isArray(foundOrder.items) && foundOrder.items.length > 0 && (
              <>
                <Separator />
                <div>
                  <h3 className="text-sm font-bold text-foreground mb-3">
                    Items in Order ({foundOrder.items.reduce((s, it) => s + (it.quantity || 1), 0)})
                  </h3>
                  <div className="divide-y divide-border/70 rounded-xl border border-border px-4">
                    {foundOrder.items.map((item, idx) => (
                      <div key={`${item.productId}-${idx}`} className="py-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-12 w-12 rounded-lg border border-border bg-white p-1 shrink-0 overflow-hidden flex items-center justify-center">
                            <Image
                              src={normalizeCartImage(item.image)}
                              alt={item.name}
                              width={48}
                              height={48}
                              className="h-full w-full object-contain"
                            />
                          </div>
                          <div className="min-w-0">
                            {item.permalink ? (
                              <Link
                                href={`/products/${item.permalink}`}
                                className="text-sm font-semibold text-foreground hover:text-primary line-clamp-1"
                              >
                                {item.name}
                              </Link>
                            ) : (
                              <p className="text-sm font-semibold text-foreground line-clamp-1">{item.name}</p>
                            )}
                            <p className="text-xs text-muted-foreground">
                              Qty: {item.quantity} × {formatPrice(item.price)}
                            </p>
                          </div>
                        </div>
                        <span className="text-sm font-bold text-foreground shrink-0">
                          {formatPrice(item.price * item.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export function TrackOrderView({ inAccountShell = false }: TrackOrderViewProps) {
  return (
    <Suspense
      fallback={
        <div className="py-12 flex justify-center">
          <LoadingSpinner size="lg" label="Loading order tracker..." />
        </div>
      }
    >
      <TrackOrderInner inAccountShell={inAccountShell} />
    </Suspense>
  );
}
