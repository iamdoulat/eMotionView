"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useCurrency } from "@/hooks/use-currency";
import { useToast } from "@/hooks/use-toast";
import { getAuthHeaders } from "@/lib/db";
import { normalizeCartImage } from "@/lib/cart-utils";
import {
  BellRing,
  CheckCircle2,
  Clock,
  ExternalLink,
  Heart,
  Loader2,
  Mail,
  Phone,
  RefreshCw,
  Search,
  Send,
  ShoppingBag,
  Trash2,
  UserCheck,
  Users,
  AlertTriangle,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";

const FIVE_MINUTES_SECONDS = 5 * 60;

interface AdminCartItem {
  productId: string;
  name: string;
  image: string;
  price: number;
  quantity: number;
  permalink?: string;
  addedAt: string;
  updatedAt: string;
  lineTotal: number;
  ageMinutes: number;
  isAbandoned: boolean;
}

interface UserAutomationSummary {
  status: "pending" | "sending" | "sent" | "failed" | "cancelled" | "idle";
  pendingCount: number;
  sentCount: number;
  failedCount: number;
  cancelledCount: number;
  lastChannel?: "email" | "whatsapp" | "sms";
  lastRunAt?: string;
  nextRunAt?: string;
  lastCouponCode?: string;
  lastError?: string;
}

interface AdminUserCart {
  userId: string;
  userName: string;
  userEmail: string;
  userPhone?: string;
  items: AdminCartItem[];
  subtotal: number;
  totalQuantity: number;
  firstAddedAt: string;
  updatedAt: string;
  lastVerifiedAt: string;
  oldestAgeMinutes: number;
  isAbandoned: boolean;
  abandonedItemsCount: number;
  abandonedValue: number;
  automation?: UserAutomationSummary;
}

interface CartStats {
  totalUsers: number;
  abandonedUsers: number;
  activeUsers: number;
  abandonedItemsCount: number;
  abandonedTotalValue: number;
  removedCount: number;
  lastVerifiedAt: string;
}

interface AdminWishlistItem {
  productId: string;
  name: string;
  image: string;
  price: number;
  stock?: number;
  manageStock?: boolean;
  permalink?: string;
}

interface AdminUserWishlist {
  userId: string;
  userName: string;
  userEmail: string;
  userPhone?: string;
  items: AdminWishlistItem[];
  totalValue: number;
  updatedAt?: string;
  automation?: UserAutomationSummary;
}

interface WishlistStats {
  totalWishlistUsers: number;
  totalWishlistItems: number;
  totalWishlistValue: number;
}

function formatAgeDuration(minutes: number): string {
  if (minutes < 60) return `${Math.max(1, minutes)}m`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours < 24) return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
}

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function AutomationStatusBadge({
  automation,
}: {
  automation?: UserAutomationSummary;
}) {
  const s = automation?.status || "idle";

  if (s === "sending") {
    return (
      <Badge
        variant="outline"
        className="text-[11px] font-bold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30 gap-1"
      >
        <Loader2 className="h-3 w-3 animate-spin" />
        Sending...
      </Badge>
    );
  }

  if (s === "pending") {
    const nextLabel = automation?.nextRunAt
      ? `Next: ${new Date(automation.nextRunAt).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })}`
      : "Queued";
    return (
      <Badge
        variant="outline"
        title={nextLabel}
        className="text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 gap-1"
      >
        <Clock className="h-3 w-3" />
        Pending ({automation?.pendingCount || 1}) • {nextLabel}
      </Badge>
    );
  }

  if (s === "sent") {
    const chan = automation?.lastChannel ? automation.lastChannel.toUpperCase() : "";
    return (
      <Badge
        variant="outline"
        title={
          automation?.lastCouponCode
            ? `Coupon sent: ${automation.lastCouponCode}`
            : undefined
        }
        className="text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 gap-1"
      >
        <CheckCircle2 className="h-3 w-3" />
        Sent ({automation?.sentCount || 1})
        {chan ? ` • ${chan}` : ""}
      </Badge>
    );
  }

  if (s === "failed") {
    return (
      <Badge
        variant="outline"
        title={automation?.lastError || "Dispatch failed"}
        className="text-[11px] font-bold bg-destructive/10 text-destructive border-destructive/30 gap-1"
      >
        <XCircle className="h-3 w-3" />
        Failed
      </Badge>
    );
  }

  if (s === "cancelled") {
    return (
      <Badge
        variant="outline"
        title={automation?.lastError || "Cancelled / Blocked"}
        className="text-[11px] font-semibold bg-muted text-muted-foreground border-border gap-1"
      >
        Cancelled
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      className="text-[11px] font-medium bg-background text-muted-foreground border-border"
    >
      Not Sent
    </Badge>
  );
}

export default function AdminAbandonedCartsPage() {
  const { formatPrice } = useCurrency();
  const { toast } = useToast();

  const [carts, setCarts] = useState<AdminUserCart[]>([]);
  const [stats, setStats] = useState<CartStats | null>(null);
  const [wishlists, setWishlists] = useState<AdminUserWishlist[]>([]);
  const [wishlistStats, setWishlistStats] = useState<WishlistStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isVerifying, setIsVerifying] = useState(false);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [deletingWishlistKey, setDeletingWishlistKey] = useState<string | null>(null);
  const [tab, setTab] = useState<"abandoned" | "all">("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [wishlistSearch, setWishlistSearch] = useState("");
  const [nextVerifyInSec, setNextVerifyInSec] = useState(FIVE_MINUTES_SECONDS);

  // Manual Yes/No Run Notification Dialog State
  const [runConfirmTarget, setRunConfirmTarget] = useState<{
    trigger: "abandoned_cart" | "wishlist_added";
    userId: string;
    userName: string;
    userEmail: string;
    userPhone?: string;
    itemsCount: number;
  } | null>(null);
  const [isRunningAutomation, setIsRunningAutomation] = useState(false);

  const applyCcartResponse = useCallback((data: any) => {
    setCarts(Array.isArray(data.carts) ? data.carts : []);
    setStats(data.stats || null);
    setWishlists(Array.isArray(data.wishlists) ? data.wishlists : []);
    setWishlistStats(data.wishlistStats || null);
  }, []);

  const fetchAndVerifyCarts = useCallback(
    async (manual = false) => {
      if (manual) {
        setIsVerifying(true);
      }
      try {
        const headers = await getAuthHeaders();
        const res = await fetch("/api/admin/ccart", {
          method: manual ? "POST" : "GET",
          headers,
          cache: "no-store",
        });
        if (!res.ok) {
          throw new Error("Failed to load abandoned cart data");
        }
        const data = await res.json();
        applyCcartResponse(data);
        setNextVerifyInSec(FIVE_MINUTES_SECONDS);

        if (manual) {
          const removed = Number(data?.stats?.removedCount || 0);
          toast({
            title: "Abandoned Carts Verified",
            description:
              removed > 0
                ? `Cleaned ${removed} purchased or unavailable cart item(s).`
                : "All registered user carts & wishlists verified against orders and inventory.",
          });
        }
      } catch (error: any) {
        console.error("Failed to fetch / verify admin ccart:", error);
        if (manual) {
          toast({
            variant: "destructive",
            title: "Verification Failed",
            description: error?.message || "Could not verify user carts.",
          });
        }
      } finally {
        setIsLoading(false);
        setIsVerifying(false);
      }
    },
    [applyCcartResponse, toast]
  );

  // Initial load + automatic 5-minute verification schedule
  useEffect(() => {
    fetchAndVerifyCarts(false);

    const verifyTimer = setInterval(() => {
      fetchAndVerifyCarts(false);
    }, FIVE_MINUTES_SECONDS * 1000);

    const countdownTimer = setInterval(() => {
      setNextVerifyInSec((prev) => (prev <= 1 ? FIVE_MINUTES_SECONDS : prev - 1));
    }, 1000);

    return () => {
      clearInterval(verifyTimer);
      clearInterval(countdownTimer);
    };
  }, [fetchAndVerifyCarts]);

  const handleDelete = async (userId: string, productId?: string) => {
    const key = productId ? `${userId}:${productId}` : userId;
    setDeletingKey(key);
    try {
      const headers = await getAuthHeaders();
      const params = new URLSearchParams({ userId, target: "cart" });
      if (productId) params.set("productId", productId);
      const res = await fetch(`/api/admin/ccart?${params.toString()}`, {
        method: "DELETE",
        headers,
      });
      if (!res.ok) throw new Error("Delete failed");
      const data = await res.json();
      applyCcartResponse(data);
      toast({
        title: productId ? "Item Removed" : "User Cart Cleared",
        description: productId
          ? "Removed item from user's cart list."
          : "Cleared all cart entries for this customer.",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Action Failed",
        description: error?.message || "Could not update cart entry.",
      });
    } finally {
      setDeletingKey(null);
    }
  };

  const handleDeleteWishlist = async (userId: string, productId?: string) => {
    const key = productId ? `wl:${userId}:${productId}` : `wl:${userId}`;
    setDeletingWishlistKey(key);
    try {
      const headers = await getAuthHeaders();
      const params = new URLSearchParams({ userId, target: "wishlist" });
      if (productId) params.set("productId", productId);
      const res = await fetch(`/api/admin/ccart?${params.toString()}`, {
        method: "DELETE",
        headers,
      });
      if (!res.ok) throw new Error("Delete failed");
      const data = await res.json();
      applyCcartResponse(data);
      toast({
        title: productId ? "Wishlist Item Removed" : "User Wishlist Cleared",
        description: productId
          ? "Removed product from user's wishlist."
          : "Cleared all wishlist items for this customer.",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Action Failed",
        description: error?.message || "Could not update wishlist entry.",
      });
    } finally {
      setDeletingWishlistKey(null);
    }
  };

  const handleConfirmRunAutomation = async () => {
    if (!runConfirmTarget) return;
    setIsRunningAutomation(true);
    try {
      const headers = {
        ...(await getAuthHeaders()),
        "Content-Type": "application/json",
      };
      const res = await fetch("/api/admin/ccart", {
        method: "POST",
        headers,
        body: JSON.stringify({
          action: "run_user_automation",
          trigger: runConfirmTarget.trigger,
          userId: runConfirmTarget.userId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to run notification automation");
      }
      applyCcartResponse(data);
      const r = data.runResult || {
        sentCount: 0,
        cancelledCount: 0,
        failedCount: 0,
        details: [],
      };
      toast({
        title:
          r.sentCount > 0
            ? `Notification Sent (${r.sentCount})`
            : "Notification Run Completed",
        description:
          Array.isArray(r.details) && r.details.length > 0
            ? r.details.join(" • ")
            : `Sent: ${r.sentCount}, Cancelled: ${r.cancelledCount}, Failed: ${r.failedCount}`,
        variant: r.sentCount === 0 && r.failedCount > 0 ? "destructive" : "default",
      });
      setRunConfirmTarget(null);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Run Failed",
        description: error?.message || "Could not run notification workflow.",
      });
    } finally {
      setIsRunningAutomation(false);
    }
  };

  const visibleCarts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return carts
      .map((cart) => {
        const scopedItems =
          tab === "abandoned" ? cart.items.filter((item) => item.isAbandoned) : cart.items;
        return { ...cart, items: scopedItems };
      })
      .filter((cart) => {
        if (cart.items.length === 0) return false;
        if (!q) return true;
        const userMatch =
          cart.userName.toLowerCase().includes(q) ||
          cart.userEmail.toLowerCase().includes(q) ||
          (cart.userPhone || "").toLowerCase().includes(q);
        const productMatch = cart.items.some((item) => item.name.toLowerCase().includes(q));
        return userMatch || productMatch;
      });
  }, [carts, tab, searchTerm]);

  const visibleWishlists = useMemo(() => {
    const q = wishlistSearch.trim().toLowerCase();
    return wishlists.filter((wl) => {
      if (wl.items.length === 0) return false;
      if (!q) return true;
      const userMatch =
        wl.userName.toLowerCase().includes(q) ||
        wl.userEmail.toLowerCase().includes(q) ||
        (wl.userPhone || "").toLowerCase().includes(q);
      const productMatch = wl.items.some((item) => item.name.toLowerCase().includes(q));
      return userMatch || productMatch;
    });
  }, [wishlists, wishlistSearch]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex items-center justify-center w-10 h-10 rounded-full bg-gradient-to-br from-violet-600 via-primary to-fuchsia-600 text-white shadow-md shadow-primary/25 shrink-0">
            <ShoppingBag className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-headline text-2xl md:text-3xl font-bold text-foreground">
              Abandoned &amp; User Carts
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Registered customer carts older than 1 hour are flagged as abandoned; auto-verified every 5 minutes against completed orders.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Badge variant="outline" className="h-9 px-3 rounded-xl gap-1.5 font-mono text-xs bg-card">
            <Clock className="h-3.5 w-3.5 text-primary" />
            Next verify: {formatCountdown(nextVerifyInSec)}
          </Badge>
          <Button
            size="sm"
            onClick={() => fetchAndVerifyCarts(true)}
            disabled={isVerifying || isLoading}
            className="h-9 rounded-xl font-semibold"
          >
            {isVerifying ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-2 h-4 w-4" />
            )}
            Verify Now
          </Button>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl border border-border bg-card">
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold">
              <span>Abandoned Users (&gt;1h)</span>
              <AlertTriangle className="h-4 w-4 text-amber-500" />
            </CardDescription>
            <CardTitle className="text-2xl font-black text-foreground">
              {stats?.abandonedUsers ?? 0}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {stats?.abandonedItemsCount ?? 0} abandoned product(s)
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-border bg-card">
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold">
              <span>Abandoned Cart Value</span>
              <ShoppingBag className="h-4 w-4 text-primary" />
            </CardDescription>
            <CardTitle className="text-2xl font-black text-primary">
              {formatPrice(stats?.abandonedTotalValue ?? 0)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Potential recoverable revenue
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-border bg-card">
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold">
              <span>Active Carts (&lt;1h)</span>
              <UserCheck className="h-4 w-4 text-emerald-500" />
            </CardDescription>
            <CardTitle className="text-2xl font-black text-foreground">
              {stats?.activeUsers ?? 0}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Currently browsing / checking out
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-border bg-card">
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold">
              <span>Total Registered Carts</span>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardDescription>
            <CardTitle className="text-2xl font-black text-foreground">
              {stats?.totalUsers ?? 0}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {stats?.lastVerifiedAt
              ? `Verified: ${new Date(stats.lastVerifiedAt).toLocaleTimeString()}`
              : "Syncing..."}
          </CardContent>
        </Card>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("abandoned")}
            className={cn(
              "px-4 py-2 rounded-full text-xs font-semibold border transition-colors cursor-pointer",
              tab === "abandoned"
                ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                : "bg-card text-muted-foreground border-border hover:text-foreground"
            )}
          >
            Abandoned (&gt; 1 hr) ({stats?.abandonedUsers ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setTab("all")}
            className={cn(
              "px-4 py-2 rounded-full text-xs font-semibold border transition-colors cursor-pointer",
              tab === "all"
                ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                : "bg-card text-muted-foreground border-border hover:text-foreground"
            )}
          >
            All Customer Carts ({stats?.totalUsers ?? 0})
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search customer, email, or product..."
            className="pl-9 h-9 rounded-xl bg-card"
          />
        </div>
      </div>

      {/* User-wise Carts Table */}
      <Card className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
        <CardHeader className="p-4 sm:p-5 bg-muted/40 border-b border-border">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base sm:text-lg font-bold text-foreground">
                Customer-Wise Cart Products
              </CardTitle>
              <CardDescription>
                Shows product image, name, quantity, price, time elapsed, and recovery/removal actions.
              </CardDescription>
            </div>
            <Badge
              variant="outline"
              className="rounded-full bg-primary/10 text-primary border-primary/25 font-bold text-xs px-2.5"
            >
              {visibleCarts.length} {visibleCarts.length === 1 ? "customer" : "customers"}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="py-16 flex justify-center">
              <LoadingSpinner size="md" label="Verifying registered user carts..." />
            </div>
          ) : visibleCarts.length > 0 ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-[210px]">Customer</TableHead>
                    <TableHead className="min-w-[260px]">Product</TableHead>
                    <TableHead className="text-center">Qty</TableHead>
                    <TableHead className="text-right">Price</TableHead>
                    <TableHead className="text-right">Line Total</TableHead>
                    <TableHead className="text-center">Idle Time / Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleCarts.map((cart) => (
                    <React.Fragment key={cart.userId}>
                      {/* User Group Header Row */}
                      <TableRow className="bg-muted/35 hover:bg-muted/45 border-t-2 border-border">
                        <TableCell colSpan={4} className="py-2.5">
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                            <span className="font-bold text-sm text-foreground">
                              {cart.userName}
                            </span>
                            {cart.userEmail && (
                              <span className="text-xs text-muted-foreground flex items-center gap-1">
                                <Mail className="h-3 w-3" />
                                {cart.userEmail}
                              </span>
                            )}
                            {cart.userPhone && (
                              <span className="text-xs text-muted-foreground flex items-center gap-1">
                                <Phone className="h-3 w-3" />
                                {cart.userPhone}
                              </span>
                            )}
                            <AutomationStatusBadge automation={cart.automation} />
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-bold text-xs text-primary py-2.5">
                          {formatPrice(cart.items.reduce((s, it) => s + it.lineTotal, 0))}
                        </TableCell>
                        <TableCell className="text-center py-2.5">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[11px] font-bold",
                              cart.isAbandoned
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30"
                                : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                            )}
                          >
                            {cart.isAbandoned ? "Abandoned (>1h)" : "Active"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right py-2.5">
                          <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                            <Button
                              type="button"
                              size="sm"
                              onClick={() =>
                                setRunConfirmTarget({
                                  trigger: "abandoned_cart",
                                  userId: cart.userId,
                                  userName: cart.userName,
                                  userEmail: cart.userEmail,
                                  userPhone: cart.userPhone,
                                  itemsCount: cart.items.length,
                                })
                              }
                              className="h-7 px-2.5 rounded-lg text-xs font-semibold gap-1 bg-primary text-primary-foreground hover:bg-primary/90"
                              title="Run Abandoned Cart Notification Workflow (Yes/No)"
                            >
                              <BellRing className="h-3 w-3" />
                              Run Notify
                            </Button>
                            {cart.userEmail && (
                              <Button
                                asChild
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 rounded-lg text-xs"
                                title="Send reminder email"
                              >
                                <a
                                  href={`mailto:${cart.userEmail}?subject=${encodeURIComponent(
                                    "Items waiting in your cart"
                                  )}`}
                                >
                                  <Mail className="mr-1 h-3 w-3" />
                                  Email
                                </a>
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={deletingKey === cart.userId}
                              onClick={() => handleDelete(cart.userId)}
                              className="h-7 px-2 rounded-lg text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                              title="Clear entire user cart"
                            >
                              {deletingKey === cart.userId ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                "Clear Cart"
                              )}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>

                      {/* User's Product Rows */}
                      {cart.items.map((item) => {
                        const rowKey = `${cart.userId}:${item.productId}`;
                        const imgSrc = normalizeCartImage(item.image);
                        return (
                          <TableRow key={rowKey}>
                            <TableCell className="text-xs text-muted-foreground pl-6">
                              Added {new Date(item.addedAt).toLocaleString()}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-3">
                                <div className="h-11 w-11 rounded-lg border border-border bg-white p-0.5 shrink-0 overflow-hidden flex items-center justify-center">
                                  <Image
                                    src={imgSrc}
                                    alt={item.name}
                                    width={44}
                                    height={44}
                                    className="h-full w-full object-contain"
                                  />
                                </div>
                                <Link
                                  href={`/products/${item.permalink || item.productId}`}
                                  target="_blank"
                                  className="text-sm font-medium text-foreground hover:text-primary line-clamp-2"
                                >
                                  {item.name}
                                </Link>
                              </div>
                            </TableCell>
                            <TableCell className="text-center font-semibold tabular-nums">
                              {item.quantity}
                            </TableCell>
                            <TableCell className="text-right text-sm">
                              {formatPrice(item.price)}
                            </TableCell>
                            <TableCell className="text-right font-bold text-primary">
                              {formatPrice(item.lineTotal)}
                            </TableCell>
                            <TableCell className="text-center">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                                  item.isAbandoned
                                    ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                                    : "bg-muted text-muted-foreground"
                                )}
                              >
                                <Clock className="h-3 w-3" />
                                {formatAgeDuration(item.ageMinutes)}
                              </span>
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  asChild
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8 rounded-full bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground"
                                  title="View Product"
                                >
                                  <Link
                                    href={`/products/${item.permalink || item.productId}`}
                                    target="_blank"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" />
                                  </Link>
                                </Button>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  disabled={deletingKey === rowKey}
                                  onClick={() => handleDelete(cart.userId, item.productId)}
                                  className="h-8 w-8 rounded-full bg-destructive/10 text-destructive border border-destructive/25 hover:bg-destructive hover:text-destructive-foreground"
                                  title="Remove product from cart"
                                >
                                  {deletingKey === rowKey ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="h-3.5 w-3.5" />
                                  )}
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </React.Fragment>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="py-14 text-center px-4">
              <span className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-primary/10 text-primary">
                <ShoppingBag className="h-6 w-6" />
              </span>
              <h3 className="mt-3 text-base font-semibold text-foreground">
                {tab === "abandoned"
                  ? "No abandoned carts (> 1 hour) right now"
                  : "No registered user carts found"}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground max-w-md mx-auto">
                {tab === "abandoned"
                  ? "Products left unpurchased in a registered customer's cart for over 1 hour will appear here automatically."
                  : "When logged-in shoppers add products to their cart, they are tracked here and cleared once purchased or removed."}
              </p>
              {tab === "abandoned" && (stats?.totalUsers ?? 0) > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setTab("all")}
                  className="mt-4 rounded-xl text-xs"
                >
                  View {stats?.totalUsers} Active Registered Cart(s)
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Registered User Wishlists Section */}
      <Card className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
        <CardHeader className="border-b border-border/60 pb-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3">
              <span className="flex items-center justify-center w-10 h-10 rounded-full bg-gradient-to-br from-rose-500 via-pink-500 to-fuchsia-600 text-white shadow-md shadow-rose-500/25 shrink-0">
                <Heart className="h-5 w-5" />
              </span>
              <div>
                <CardTitle className="font-headline text-xl font-bold text-foreground">
                  Registered Customer Wishlists
                </CardTitle>
                <CardDescription className="text-sm text-muted-foreground mt-0.5">
                  Customer-wise wishlist products saved by registered shoppers (Staff &amp; Admin excluded) for follow-up &amp; demand insights.
                </CardDescription>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="rounded-xl px-2.5 py-1 text-xs font-semibold bg-background">
                Users: {wishlistStats?.totalWishlistUsers ?? wishlists.length}
              </Badge>
              <Badge variant="outline" className="rounded-xl px-2.5 py-1 text-xs font-semibold bg-background">
                Saved Items: {wishlistStats?.totalWishlistItems ?? 0}
              </Badge>
              <Badge variant="outline" className="rounded-xl px-2.5 py-1 text-xs font-semibold text-primary bg-primary/5 border-primary/20">
                Value: {formatPrice(wishlistStats?.totalWishlistValue ?? 0)}
              </Badge>
            </div>
          </div>

          <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={wishlistSearch}
                onChange={(e) => setWishlistSearch(e.target.value)}
                placeholder="Search wishlist user, email, or product..."
                className="pl-9 h-9 rounded-xl bg-background"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex w-full items-center justify-center py-16">
              <LoadingSpinner size="md" label="Loading user wishlists..." />
            </div>
          ) : visibleWishlists.length > 0 ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30">
                    <TableHead className="min-w-[200px]">Customer</TableHead>
                    <TableHead className="min-w-[260px]">Wishlist Product</TableHead>
                    <TableHead className="text-right w-[120px]">Price</TableHead>
                    <TableHead className="text-center w-[150px]">Stock Status</TableHead>
                    <TableHead className="text-right w-[130px]">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleWishlists.map((wl) => (
                    <React.Fragment key={wl.userId}>
                      {/* User Group Header Row */}
                      <TableRow className="bg-muted/45 hover:bg-muted/55 border-t-2 border-border/80">
                        <TableCell colSpan={2} className="py-2.5">
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                            <div className="flex items-center gap-2 font-semibold text-foreground">
                              <UserCheck className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
                              <span>{wl.userName}</span>
                              <Badge variant="secondary" className="text-[11px] font-semibold">
                                {wl.items.length} item{wl.items.length === 1 ? "" : "s"}
                              </Badge>
                            </div>
                            {wl.userEmail && (
                              <span className="text-xs text-muted-foreground flex items-center gap-1">
                                <Mail className="h-3 w-3" />
                                {wl.userEmail}
                              </span>
                            )}
                            {wl.userPhone && (
                              <span className="text-xs text-muted-foreground flex items-center gap-1">
                                <Phone className="h-3 w-3" />
                                {wl.userPhone}
                              </span>
                            )}
                            <AutomationStatusBadge automation={wl.automation} />
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-bold text-xs text-primary py-2.5">
                          {formatPrice(wl.totalValue)}
                        </TableCell>
                        <TableCell className="text-center py-2.5">
                          <Badge
                            variant="outline"
                            className="text-[11px] font-bold bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25"
                          >
                            Wishlist Saved
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right py-2.5">
                          <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                            <Button
                              type="button"
                              size="sm"
                              onClick={() =>
                                setRunConfirmTarget({
                                  trigger: "wishlist_added",
                                  userId: wl.userId,
                                  userName: wl.userName,
                                  userEmail: wl.userEmail,
                                  userPhone: wl.userPhone,
                                  itemsCount: wl.items.length,
                                })
                              }
                              className="h-7 px-2.5 rounded-lg text-xs font-semibold gap-1 bg-rose-600 hover:bg-rose-700 text-white"
                              title="Run Wishlist Notification Workflow (Yes/No)"
                            >
                              <BellRing className="h-3 w-3" />
                              Run Notify
                            </Button>
                            {wl.userEmail && (
                              <Button
                                asChild
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 rounded-lg text-xs"
                                title="Send wishlist offer email"
                              >
                                <a
                                  href={`mailto:${wl.userEmail}?subject=${encodeURIComponent(
                                    "Your saved wishlist items at eMotionView"
                                  )}`}
                                >
                                  <Mail className="mr-1 h-3 w-3" />
                                  Email
                                </a>
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={deletingWishlistKey === `wl:${wl.userId}`}
                              onClick={() => handleDeleteWishlist(wl.userId)}
                              className="h-7 px-2 rounded-lg text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                              title="Clear entire user wishlist"
                            >
                              {deletingWishlistKey === `wl:${wl.userId}` ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                "Clear List"
                              )}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>

                      {/* User Wishlist Product Rows */}
                      {wl.items.map((item) => {
                        const rowKey = `wl:${wl.userId}:${item.productId}`;
                        const imgSrc = normalizeCartImage(item.image);
                        const isOutOfStock =
                          item.manageStock && typeof item.stock === "number" && item.stock <= 0;
                        return (
                          <TableRow key={rowKey}>
                            <TableCell className="text-xs text-muted-foreground pl-6">
                              {wl.updatedAt
                                ? `Updated ${new Date(wl.updatedAt).toLocaleDateString()}`
                                : "Saved in wishlist"}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-3">
                                <div className="h-11 w-11 rounded-lg border border-border bg-white p-0.5 shrink-0 overflow-hidden flex items-center justify-center">
                                  <Image
                                    src={imgSrc}
                                    alt={item.name}
                                    width={44}
                                    height={44}
                                    className="h-full w-full object-contain"
                                  />
                                </div>
                                <Link
                                  href={`/products/${item.permalink || item.productId}`}
                                  target="_blank"
                                  className="text-sm font-medium text-foreground hover:text-primary line-clamp-2"
                                >
                                  {item.name}
                                </Link>
                              </div>
                            </TableCell>
                            <TableCell className="text-right font-bold text-primary">
                              {formatPrice(item.price)}
                            </TableCell>
                            <TableCell className="text-center">
                              <Badge
                                variant="outline"
                                className={cn(
                                  "text-[11px] font-semibold",
                                  isOutOfStock
                                    ? "bg-destructive/10 text-destructive border-destructive/25"
                                    : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                                )}
                              >
                                {isOutOfStock
                                  ? "Out of Stock"
                                  : typeof item.stock === "number"
                                    ? `In Stock (${item.stock})`
                                    : "In Stock"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <Button
                                  asChild
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8 rounded-full bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground"
                                  title="View Product"
                                >
                                  <Link
                                    href={`/products/${item.permalink || item.productId}`}
                                    target="_blank"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5" />
                                  </Link>
                                </Button>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  disabled={deletingWishlistKey === rowKey}
                                  onClick={() => handleDeleteWishlist(wl.userId, item.productId)}
                                  className="h-8 w-8 rounded-full bg-destructive/10 text-destructive border border-destructive/25 hover:bg-destructive hover:text-destructive-foreground"
                                  title="Remove product from wishlist"
                                >
                                  {deletingWishlistKey === rowKey ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="h-3.5 w-3.5" />
                                  )}
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </React.Fragment>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="py-12 text-center px-4">
              <span className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400">
                <Heart className="h-6 w-6" />
              </span>
              <h3 className="mt-3 text-base font-semibold text-foreground">
                No registered user wishlists found
              </h3>
              <p className="mt-1 text-sm text-muted-foreground max-w-md mx-auto">
                When registered customers save items to their wishlist, their user-wise products will be listed here.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Confirmation Dialog (Yes / No) to Run Automation Notification for Customer */}
      <AlertDialog
        open={Boolean(runConfirmTarget)}
        onOpenChange={(open) => {
          if (!open && !isRunningAutomation) setRunConfirmTarget(null);
        }}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Send className="h-5 w-5 text-primary" />
              {runConfirmTarget?.trigger === "wishlist_added"
                ? "Run Wishlist Notification?"
                : "Run Abandoned Cart Notification?"}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 pt-1 text-sm text-muted-foreground">
                <p>
                  Do you want to run the configured{" "}
                  <strong className="text-foreground">
                    {runConfirmTarget?.trigger === "wishlist_added"
                      ? "Wishlist Reminder"
                      : "Abandoned Cart Recovery"}
                  </strong>{" "}
                  workflow (Email, WhatsApp &amp; SMS) immediately for this customer?
                </p>

                {runConfirmTarget && (
                  <div className="rounded-xl border border-border bg-muted/40 p-3 space-y-1 text-xs">
                    <div>
                      <span className="text-muted-foreground">Customer:</span>{" "}
                      <strong className="text-foreground">{runConfirmTarget.userName}</strong>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Email:</span>{" "}
                      <span className="text-foreground">
                        {runConfirmTarget.userEmail || "Not available"}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Mobile:</span>{" "}
                      <span className="text-foreground font-mono">
                        {runConfirmTarget.userPhone || "Not available (WhatsApp/SMS locked if Number Verification is enabled)"}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Products:</span>{" "}
                      <strong className="text-foreground">{runConfirmTarget.itemsCount} item(s)</strong>
                    </div>
                  </div>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={isRunningAutomation}
              onClick={() => setRunConfirmTarget(null)}
              className="rounded-xl"
            >
              No
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isRunningAutomation}
              onClick={(e) => {
                e.preventDefault();
                handleConfirmRunAutomation();
              }}
              className="rounded-xl bg-primary text-primary-foreground font-semibold gap-1.5"
            >
              {isRunningAutomation ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {isRunningAutomation ? "Sending..." : "Yes, Run Notification"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
