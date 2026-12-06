"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import { getAuthHeaders } from "@/lib/db";
import { formatRelativePurchaseTime, normalizeCartImage } from "@/lib/cart-utils";
import {
  BellRing,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  MapPin,
  MoreHorizontal,
  Pencil,
  Power,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 20;

export interface AdminRecentPurchaseItem {
  id: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  headline: string;
  productId: string;
  productName: string;
  productImage: string;
  productPermalink?: string;
  location: string;
  footerText: string;
  timeTextOverride?: string;
  purchasedAt: string;
  enabled: boolean;
}

interface NotificationStats {
  total: number;
  active: number;
  disabled: number;
  liveQueueCount: number;
}

type StatusFilter = "all" | "active" | "disabled";
type SortOrder = "newest" | "active_first" | "disabled_first";

export function RecentPurchaseNotificationsSection() {
  const { toast } = useToast();

  const [notifications, setNotifications] = useState<AdminRecentPurchaseItem[]>([]);
  const [stats, setStats] = useState<NotificationStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortBy, setSortBy] = useState<SortOrder>("newest");
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const [editingItem, setEditingItem] = useState<AdminRecentPurchaseItem | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const applyPayload = useCallback((data: any) => {
    setNotifications(Array.isArray(data?.notifications) ? data.notifications : []);
    setStats(data?.stats || null);
  }, []);

  const fetchNotifications = useCallback(
    async (syncManually = false) => {
      if (syncManually) setIsSyncing(true);
      try {
        const headers = await getAuthHeaders();
        const res = await fetch("/api/admin/recent-purchases", {
          method: syncManually ? "POST" : "GET",
          headers,
          cache: "no-store",
        });
        if (!res.ok) throw new Error("Failed to load recent purchase notifications");
        const data = await res.json();
        applyPayload(data);
        if (syncManually) {
          const inserted = Number(data?.insertedCount || 0);
          toast({
            title: "Purchase Feed Synced",
            description:
              inserted > 0
                ? `Added ${inserted} new purchase order(s) to the notification list.`
                : "All recent purchase orders are already up to date.",
          });
        }
      } catch (error: any) {
        console.error("Failed to fetch recent purchase notifications:", error);
        if (syncManually) {
          toast({
            variant: "destructive",
            title: "Sync Failed",
            description: error?.message || "Could not sync recent orders.",
          });
        }
      } finally {
        setIsLoading(false);
        setIsSyncing(false);
      }
    },
    [applyPayload, toast]
  );

  useEffect(() => {
    fetchNotifications(false);
  }, [fetchNotifications]);

  // Identify the exact top-10 enabled notifications shown live on the storefront
  const liveQueueRankMap = useMemo(() => {
    const map = new Map<string, number>();
    let rank = 1;
    for (const item of notifications) {
      if (item.enabled) {
        map.set(item.id, rank++);
        if (rank > 10) break;
      }
    }
    return map;
  }, [notifications]);

  const filteredAndSorted = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = notifications.filter((item) => {
      if (statusFilter === "active" && !item.enabled) return false;
      if (statusFilter === "disabled" && item.enabled) return false;
      if (!q) return true;
      return (
        item.orderNumber.toLowerCase().includes(q) ||
        item.customerName.toLowerCase().includes(q) ||
        item.productName.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.headline.toLowerCase().includes(q)
      );
    });

    if (sortBy === "active_first") {
      return [...list].sort((a, b) => {
        if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
        return new Date(b.purchasedAt).getTime() - new Date(a.purchasedAt).getTime();
      });
    }
    if (sortBy === "disabled_first") {
      return [...list].sort((a, b) => {
        if (a.enabled !== b.enabled) return a.enabled ? 1 : -1;
        return new Date(b.purchasedAt).getTime() - new Date(a.purchasedAt).getTime();
      });
    }
    return list;
  }, [notifications, statusFilter, sortBy, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredAndSorted.slice(start, start + PAGE_SIZE);
  }, [filteredAndSorted, currentPage]);

  const handleToggleEnabled = async (item: AdminRecentPurchaseItem) => {
    setBusyKey(`toggle:${item.id}`);
    try {
      const headers = {
        ...(await getAuthHeaders()),
        "Content-Type": "application/json",
      };
      const res = await fetch("/api/admin/recent-purchases", {
        method: "PATCH",
        headers,
        body: JSON.stringify({ id: item.id, enabled: !item.enabled }),
      });
      if (!res.ok) throw new Error("Failed to update status");
      const data = await res.json();
      applyPayload(data);
      toast({
        title: !item.enabled ? "Notification Activated" : "Notification Disabled",
        description: `${item.productName} is now ${!item.enabled ? "active" : "disabled"} in the social proof queue.`,
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Update Failed",
        description: error?.message || "Could not update notification status.",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleBulkToggle = async (enableAll: boolean) => {
    setBusyKey("bulk");
    try {
      const headers = {
        ...(await getAuthHeaders()),
        "Content-Type": "application/json",
      };
      const res = await fetch("/api/admin/recent-purchases", {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          bulkAction: enableAll ? "enable_all" : "disable_all",
        }),
      });
      if (!res.ok) throw new Error("Bulk update failed");
      const data = await res.json();
      applyPayload(data);
      toast({
        title: enableAll ? "All Notifications Enabled" : "All Notifications Disabled",
        description: enableAll
          ? "Storefront recent purchase popups are now active."
          : "All recent purchase notifications have been paused.",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Bulk Action Failed",
        description: error?.message || "Could not update notifications.",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDelete = async (item: AdminRecentPurchaseItem) => {
    setBusyKey(`delete:${item.id}`);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(
        `/api/admin/recent-purchases?id=${encodeURIComponent(item.id)}`,
        {
          method: "DELETE",
          headers,
        }
      );
      if (!res.ok) throw new Error("Delete failed");
      const data = await res.json();
      applyPayload(data);
      toast({
        title: "Notification Deleted",
        description: `Removed purchase notification for Order ${item.orderNumber}.`,
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Delete Failed",
        description: error?.message || "Could not remove notification.",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingItem) return;
    setIsSavingEdit(true);
    try {
      const headers = {
        ...(await getAuthHeaders()),
        "Content-Type": "application/json",
      };
      const res = await fetch("/api/admin/recent-purchases", {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          id: editingItem.id,
          headline: editingItem.headline,
          customerName: editingItem.customerName,
          productName: editingItem.productName,
          productImage: editingItem.productImage,
          location: editingItem.location,
          footerText: editingItem.footerText,
          timeTextOverride: editingItem.timeTextOverride || "",
          enabled: editingItem.enabled,
        }),
      });
      if (!res.ok) throw new Error("Failed to save changes");
      const data = await res.json();
      applyPayload(data);
      toast({
        title: "Notification Updated",
        description: "Social proof notification changes saved to database.",
      });
      setEditingItem(null);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Save Failed",
        description: error?.message || "Could not save notification edits.",
      });
    } finally {
      setIsSavingEdit(false);
    }
  };

  return (
    <>
      <Card className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
        <CardHeader className="border-b border-border/60 pb-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3">
              <span className="flex items-center justify-center w-10 h-10 rounded-full bg-gradient-to-br from-violet-600 via-primary to-fuchsia-600 text-white shadow-md shadow-primary/25 shrink-0">
                <BellRing className="h-5 w-5" />
              </span>
              <div>
                <CardTitle className="font-headline text-xl font-bold text-foreground">
                  Recent Purchase Notification
                </CardTitle>
                <CardDescription className="text-sm text-muted-foreground mt-0.5">
                  Auto-collects recent orders. Top 10 active purchases are randomly chosen and cycled on the storefront (first popup immediately for 5s, next 1 min later for 5s).
                </CardDescription>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="rounded-xl px-2.5 py-1 text-xs font-semibold bg-background">
                Total: {stats?.total ?? notifications.length}
              </Badge>
              <Badge variant="outline" className="rounded-xl px-2.5 py-1 text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25">
                Active: {stats?.active ?? 0}
              </Badge>
              <Badge variant="outline" className="rounded-xl px-2.5 py-1 text-xs font-semibold bg-muted text-muted-foreground">
                Disabled: {stats?.disabled ?? 0}
              </Badge>
              <Badge variant="outline" className="rounded-xl px-2.5 py-1 text-xs font-semibold bg-primary/10 text-primary border-primary/25 gap-1">
                <Sparkles className="h-3 w-3" />
                Live Queue: {stats?.liveQueueCount ?? 0}/10
              </Badge>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isSyncing}
                onClick={() => fetchNotifications(true)}
                className="h-8 rounded-xl gap-1.5 text-xs"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", isSyncing && "animate-spin")} />
                {isSyncing ? "Syncing..." : "Sync Orders"}
              </Button>
            </div>
          </div>

          <div className="mt-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <Tabs
                value={statusFilter}
                onValueChange={(val) => {
                  setStatusFilter(val as StatusFilter);
                  setCurrentPage(1);
                }}
              >
                <TabsList className="h-9 rounded-xl">
                  <TabsTrigger value="all" className="text-xs rounded-lg">
                    All ({stats?.total ?? notifications.length})
                  </TabsTrigger>
                  <TabsTrigger value="active" className="text-xs rounded-lg">
                    Active ({stats?.active ?? 0})
                  </TabsTrigger>
                  <TabsTrigger value="disabled" className="text-xs rounded-lg">
                    Disabled ({stats?.disabled ?? 0})
                  </TabsTrigger>
                </TabsList>
              </Tabs>

              <Select
                value={sortBy}
                onValueChange={(val) => {
                  setSortBy(val as SortOrder);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="h-9 w-[170px] rounded-xl text-xs bg-background">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Sort: Newest Orders</SelectItem>
                  <SelectItem value="active_first">Sort: Active First</SelectItem>
                  <SelectItem value="disabled_first">Sort: Disabled First</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="relative w-full lg:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search order #, product, or location..."
                className="pl-9 h-9 rounded-xl bg-background"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex w-full items-center justify-center py-16">
              <LoadingSpinner size="md" label="Loading recent purchase notifications..." />
            </div>
          ) : paginatedItems.length > 0 ? (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/30">
                      <TableHead className="w-14 text-center">SL</TableHead>
                      <TableHead className="min-w-[270px]">Order &amp; Product</TableHead>
                      <TableHead className="min-w-[180px]">Location &amp; Customer</TableHead>
                      <TableHead className="min-w-[210px]">Notification Copy</TableHead>
                      <TableHead className="text-center w-[120px]">Status</TableHead>
                      <TableHead className="text-right w-[170px]">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <span>Actions</span>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                disabled={busyKey === "bulk"}
                                className="h-6 w-6 rounded-md text-muted-foreground hover:text-foreground"
                                title="Bulk Enable / Disable from Actions header"
                              >
                                {busyKey === "bulk" ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <MoreHorizontal className="h-3.5 w-3.5" />
                                )}
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuLabel className="text-xs">Bulk Actions</DropdownMenuLabel>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem onClick={() => handleBulkToggle(true)}>
                                <Eye className="mr-2 h-3.5 w-3.5 text-emerald-600" />
                                Enable All Notifications
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleBulkToggle(false)}>
                                <EyeOff className="mr-2 h-3.5 w-3.5 text-amber-600" />
                                Disable All Notifications
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedItems.map((item, idx) => {
                      const serialNo = (currentPage - 1) * PAGE_SIZE + idx + 1;
                      const liveRank = liveQueueRankMap.get(item.id);
                      const imgSrc = normalizeCartImage(item.productImage);
                      const displayTime = item.timeTextOverride?.trim()
                        ? item.timeTextOverride
                        : formatRelativePurchaseTime(item.purchasedAt);

                      return (
                        <TableRow
                          key={item.id}
                          className={cn(
                            "transition-colors",
                            !item.enabled && "opacity-65 bg-muted/20"
                          )}
                        >
                          <TableCell className="text-center font-medium">
                            <span className="inline-flex items-center justify-center min-w-7 h-7 px-1.5 rounded-full text-xs font-bold tabular-nums border bg-muted/60 text-muted-foreground border-border/80">
                              {serialNo}
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <div className="h-11 w-11 rounded-lg border border-border bg-white p-0.5 shrink-0 overflow-hidden flex items-center justify-center">
                                <Image
                                  src={imgSrc}
                                  alt={item.productName}
                                  width={44}
                                  height={44}
                                  className="h-full w-full object-contain"
                                />
                              </div>
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-mono text-[11px] font-bold text-primary">
                                    #{item.orderNumber}
                                  </span>
                                  {liveRank && (
                                    <Badge
                                      variant="outline"
                                      className="h-4 px-1.5 text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25"
                                    >
                                      Live #{liveRank}
                                    </Badge>
                                  )}
                                </div>
                                <Link
                                  href={`/products/${item.productPermalink || item.productId}`}
                                  target="_blank"
                                  className="text-sm font-medium text-foreground hover:text-primary line-clamp-1 inline-flex items-center gap-1"
                                >
                                  <span className="truncate max-w-[240px]">{item.productName}</span>
                                  <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
                                </Link>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="space-y-0.5">
                              <p className="text-xs font-medium text-foreground">
                                {item.customerName}
                              </p>
                              <p className="text-xs text-muted-foreground inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3 shrink-0 text-primary/70" />
                                From {item.location}
                              </p>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="space-y-0.5 text-xs">
                              <p className="font-semibold text-foreground line-clamp-1">
                                {item.headline}
                              </p>
                              <p className="text-muted-foreground inline-flex items-center gap-1">
                                <Clock className="h-3 w-3 shrink-0" />
                                {displayTime} • {item.footerText}
                              </p>
                            </div>
                          </TableCell>
                          <TableCell className="text-center">
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[11px] font-bold",
                                item.enabled
                                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                                  : "bg-muted text-muted-foreground border-border"
                              )}
                            >
                              {item.enabled ? "Active" : "Disabled"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                disabled={busyKey === `toggle:${item.id}`}
                                onClick={() => handleToggleEnabled(item)}
                                className={cn(
                                  "h-8 w-8 rounded-full border",
                                  item.enabled
                                    ? "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25 hover:bg-amber-500 hover:text-white"
                                    : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25 hover:bg-emerald-500 hover:text-white"
                                )}
                                title={item.enabled ? "Disable notification" : "Enable notification"}
                              >
                                {busyKey === `toggle:${item.id}` ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Power className="h-3.5 w-3.5" />
                                )}
                              </Button>

                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                onClick={() => setEditingItem({ ...item })}
                                className="h-8 w-8 rounded-full bg-primary/10 text-primary border border-primary/20 hover:bg-primary hover:text-primary-foreground"
                                title="Edit notification"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>

                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                disabled={busyKey === `delete:${item.id}`}
                                onClick={() => handleDelete(item)}
                                className="h-8 w-8 rounded-full bg-destructive/10 text-destructive border border-destructive/25 hover:bg-destructive hover:text-destructive-foreground"
                                title="Delete notification"
                              >
                                {busyKey === `delete:${item.id}` ? (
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
                  </TableBody>
                </Table>
              </div>

              {/* 20 per page pagination */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-6 py-3.5 border-t bg-muted/10 text-xs">
                <div className="text-muted-foreground">
                  Showing{" "}
                  <span className="font-medium text-foreground">
                    {(currentPage - 1) * PAGE_SIZE + 1}
                  </span>{" "}
                  to{" "}
                  <span className="font-medium text-foreground">
                    {Math.min(currentPage * PAGE_SIZE, filteredAndSorted.length)}
                  </span>{" "}
                  of{" "}
                  <span className="font-medium text-foreground">
                    {filteredAndSorted.length}
                  </span>{" "}
                  purchase notifications (20 per page)
                </div>

                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-8 w-8 rounded-lg"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage <= 1}
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="px-2.5 font-medium text-foreground">
                    Page {currentPage} of {totalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-8 w-8 rounded-lg"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage >= totalPages}
                    aria-label="Next page"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <div className="py-12 text-center px-4">
              <span className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-primary/10 text-primary">
                <BellRing className="h-6 w-6" />
              </span>
              <h3 className="mt-3 text-base font-semibold text-foreground">
                No recent purchase notifications found
              </h3>
              <p className="mt-1 text-sm text-muted-foreground max-w-md mx-auto">
                New customer orders are automatically added here. Click Sync Orders to import any existing orders.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit Notification Dialog */}
      <Dialog open={!!editingItem} onOpenChange={(open) => !open && setEditingItem(null)}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Edit Recent Purchase Notification</DialogTitle>
            <DialogDescription>
              Customize the storefront popup copy and status for Order #{editingItem?.orderNumber}.
            </DialogDescription>
          </DialogHeader>

          {editingItem && (
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="sp-headline">Headline</Label>
                  <Input
                    id="sp-headline"
                    value={editingItem.headline}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, headline: e.target.value })
                    }
                    placeholder="Someone recently bought"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sp-customer">Customer Name</Label>
                  <Input
                    id="sp-customer"
                    value={editingItem.customerName}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, customerName: e.target.value })
                    }
                    placeholder="Customer"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sp-product-name">Product Display Title</Label>
                <Input
                  id="sp-product-name"
                  value={editingItem.productName}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, productName: e.target.value })
                  }
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="sp-location">Location (&quot;From ...&quot;)</Label>
                  <Input
                    id="sp-location"
                    value={editingItem.location}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, location: e.target.value })
                    }
                    placeholder="Bandarban, Bangladesh"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sp-time-override">Custom Time Label (optional)</Label>
                  <Input
                    id="sp-time-override"
                    value={editingItem.timeTextOverride || ""}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, timeTextOverride: e.target.value })
                    }
                    placeholder="Auto (e.g. 2 hours ago)"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="sp-footer">Footer Badge Text</Label>
                  <Input
                    id="sp-footer"
                    value={editingItem.footerText}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, footerText: e.target.value })
                    }
                    placeholder="Popular item right now"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sp-image">Product Image URL</Label>
                  <Input
                    id="sp-image"
                    value={editingItem.productImage}
                    onChange={(e) =>
                      setEditingItem({ ...editingItem, productImage: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-border bg-muted/30 px-3.5 py-2.5">
                <div>
                  <Label htmlFor="sp-enabled" className="text-sm font-medium">
                    Show on Storefront
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Active notifications appear in the top 10 live rotation.
                  </p>
                </div>
                <Switch
                  id="sp-enabled"
                  checked={editingItem.enabled}
                  onCheckedChange={(checked) =>
                    setEditingItem({ ...editingItem, enabled: checked })
                  }
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setEditingItem(null)}>
              Cancel
            </Button>
            <Button type="button" disabled={isSavingEdit} onClick={handleSaveEdit}>
              {isSavingEdit && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
