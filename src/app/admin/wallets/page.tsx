"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  TicketPercent,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useCurrency } from "@/hooks/use-currency";
import { getAuthHeaders } from "@/lib/client-auth";
import { cn } from "@/lib/utils";

interface WalletCustomer {
  id: string;
  uid: string;
  name: string;
  email: string;
  mobileNumber: string;
  walletBalance: number;
  points: number;
  status: "Active" | "Inactive";
}

interface WalletTransaction {
  id: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  type: "credit" | "debit" | "refund" | "voucher";
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  description: string;
  referenceId?: string;
  voucherCode?: string;
  createdBy?: string;
  createdAt: string;
}

interface WalletVoucher {
  id: string;
  code: string;
  amount: number;
  description?: string;
  maxUses: number | null;
  usedCount: number;
  expiresAt: string | null;
  isActive: boolean;
  createdBy: string;
  createdAt: string;
}

interface WalletStats {
  totalBalance: number;
  activeWallets: number;
  totalCredited: number;
  totalDebited: number;
  activeVouchers: number;
}

type AdjustmentMode = "add" | "refund" | "deduct" | "apply_voucher";

export default function AdminWalletsPage() {
  const { formatPrice } = useCurrency();
  const { toast } = useToast();

  const [customers, setCustomers] = useState<WalletCustomer[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [vouchers, setVouchers] = useState<WalletVoucher[]>([]);
  const [stats, setStats] = useState<WalletStats>({
    totalBalance: 0,
    activeWallets: 0,
    totalCredited: 0,
    totalDebited: 0,
    activeVouchers: 0,
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [customerSearch, setCustomerSearch] = useState("");
  const [txSearch, setTxSearch] = useState("");
  const [txTypeFilter, setTxTypeFilter] = useState<string>("all");

  // Adjust Customer Wallet Modal State
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustMode, setAdjustMode] = useState<AdjustmentMode>("add");
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [adjustAmount, setAdjustAmount] = useState("");
  const [adjustNote, setAdjustNote] = useState("");
  const [adjustRef, setAdjustRef] = useState("");
  const [applyVoucherCode, setApplyVoucherCode] = useState("");

  // Create Voucher Modal State
  const [voucherOpen, setVoucherOpen] = useState(false);
  const [newVoucherCode, setNewVoucherCode] = useState("");
  const [newVoucherAmount, setNewVoucherAmount] = useState("");
  const [newVoucherMaxUses, setNewVoucherMaxUses] = useState("");
  const [newVoucherExpiry, setNewVoucherExpiry] = useState("");
  const [newVoucherDesc, setNewVoucherDesc] = useState("");

  const loadWallets = useCallback(
    async (manual = false) => {
      if (manual) setIsRefreshing(true);
      else setIsLoading(true);
      try {
        const headers = await getAuthHeaders();
        const res = await fetch("/api/admin/wallets", { headers, cache: "no-store" });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Failed to load wallets");
        setCustomers(Array.isArray(data.customers) ? data.customers : []);
        setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
        setVouchers(Array.isArray(data.vouchers) ? data.vouchers : []);
        if (data.stats) setStats(data.stats);
      } catch (err: any) {
        toast({
          variant: "destructive",
          title: "Wallet Load Error",
          description: err?.message || "Could not load customer wallets.",
        });
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    void loadWallets(false);
  }, [loadWallets]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.mobileNumber.toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return transactions.filter((t) => {
      if (txTypeFilter !== "all" && t.type !== txTypeFilter) return false;
      if (!q) return true;
      return (
        t.customerName.toLowerCase().includes(q) ||
        t.customerEmail.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        (t.voucherCode || "").toLowerCase().includes(q) ||
        (t.referenceId || "").toLowerCase().includes(q)
      );
    });
  }, [transactions, txSearch, txTypeFilter]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );

  const openAdjustmentDialog = (mode: AdjustmentMode, customerId?: string) => {
    setAdjustMode(mode);
    setSelectedCustomerId(customerId || customers[0]?.id || "");
    setAdjustAmount("");
    setAdjustNote("");
    setAdjustRef("");
    setApplyVoucherCode("");
    setAdjustOpen(true);
  };

  const handleSubmitAdjustment = async () => {
    if (!selectedCustomerId) {
      toast({ variant: "destructive", title: "Select Customer", description: "Choose a customer first." });
      return;
    }

    setIsSubmitting(true);
    try {
      const headers = {
        ...(await getAuthHeaders()),
        "Content-Type": "application/json",
      };
      const cust = selectedCustomer;
      const payload =
        adjustMode === "apply_voucher"
          ? {
              action: "apply_voucher",
              customerId: selectedCustomerId,
              customerEmail: cust?.email || "",
              customerName: cust?.name || "",
              voucherCode: applyVoucherCode.trim().toUpperCase(),
            }
          : {
              action: adjustMode,
              customerId: selectedCustomerId,
              customerEmail: cust?.email || "",
              customerName: cust?.name || "",
              amount: Number(adjustAmount),
              description: adjustNote.trim(),
              referenceId: adjustRef.trim(),
            };

      const res = await fetch("/api/admin/wallets", {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Wallet adjustment failed");

      toast({
        title: "Wallet Updated",
        description: `${cust?.name || "Customer"} new balance: ${formatPrice(Number(data.balanceAfter || 0))}`,
      });
      setAdjustOpen(false);
      await loadWallets(true);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Operation Failed",
        description: err?.message || "Could not update wallet balance.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateVoucher = async () => {
    setIsSubmitting(true);
    try {
      const headers = {
        ...(await getAuthHeaders()),
        "Content-Type": "application/json",
      };
      const res = await fetch("/api/admin/wallets/vouchers", {
        method: "POST",
        headers,
        body: JSON.stringify({
          code: newVoucherCode.trim().toUpperCase(),
          amount: Number(newVoucherAmount),
          maxUses: newVoucherMaxUses.trim() ? Number(newVoucherMaxUses) : null,
          expiresAt: newVoucherExpiry.trim() || null,
          description: newVoucherDesc.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Failed to create voucher");

      toast({
        title: "Wallet Voucher Created",
        description: `Code ${data.voucher?.code} (${formatPrice(Number(data.voucher?.amount || 0))}) is now active.`,
      });
      setVoucherOpen(false);
      setNewVoucherCode("");
      setNewVoucherAmount("");
      setNewVoucherMaxUses("");
      setNewVoucherExpiry("");
      setNewVoucherDesc("");
      await loadWallets(true);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: err?.message || "Could not create voucher code.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleVoucher = async (voucher: WalletVoucher) => {
    try {
      const headers = {
        ...(await getAuthHeaders()),
        "Content-Type": "application/json",
      };
      const res = await fetch("/api/admin/wallets/vouchers", {
        method: "PATCH",
        headers,
        body: JSON.stringify({ id: voucher.id, isActive: !voucher.isActive }),
      });
      if (!res.ok) throw new Error("Failed to update voucher");
      await loadWallets(true);
    } catch (err: any) {
      toast({ variant: "destructive", title: "Update Failed", description: err?.message });
    }
  };

  const handleDeleteVoucher = async (id: string) => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/admin/wallets/vouchers?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers,
      });
      if (!res.ok) throw new Error("Failed to delete voucher");
      toast({ title: "Voucher Deleted" });
      await loadWallets(true);
    } catch (err: any) {
      toast({ variant: "destructive", title: "Delete Failed", description: err?.message });
    }
  };

  return (
    <div className="space-y-4 pb-10">
      {/* Compact Header */}
      <div className="rounded-2xl border border-border/80 bg-card px-4 py-3 sm:px-5 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="h-9 w-9 rounded-xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <Wallet className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0">
            <h1 className="font-headline text-lg sm:text-xl font-bold tracking-tight text-foreground truncate">
              Customer Wallets &amp; Vouchers
            </h1>
            <p className="text-[11px] sm:text-xs text-muted-foreground truncate">
              Manage wallet balances, order return refunds, and redeemable voucher codes.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            onClick={() => openAdjustmentDialog("add")}
            className="h-8 rounded-xl text-xs font-semibold gap-1.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white border-0 shadow-xs hover:opacity-95"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Balance
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => openAdjustmentDialog("refund")}
            className="h-8 rounded-xl text-xs font-semibold gap-1.5 bg-gradient-to-r from-amber-500 to-orange-600 text-white border-0 shadow-xs hover:opacity-95"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Return / Refund
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => setVoucherOpen(true)}
            className="h-8 rounded-xl text-xs font-semibold gap-1.5 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white border-0 shadow-xs hover:opacity-95"
          >
            <TicketPercent className="h-3.5 w-3.5" />
            New Voucher
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={isRefreshing || isLoading}
            onClick={() => void loadWallets(true)}
            className="h-8 rounded-xl text-xs font-semibold gap-1.5 bg-gradient-to-r from-sky-500 to-blue-600 text-white border-0 shadow-xs hover:opacity-95"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Compact Gradient KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-emerald-300/70 dark:border-emerald-800/50 bg-gradient-to-br from-emerald-50 via-teal-50/80 to-green-100/70 dark:from-emerald-950/50 dark:via-teal-950/40 dark:to-green-950/40 px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-xs">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 truncate">
              Total Wallet Balance
            </p>
            <p className="text-base sm:text-lg font-black text-emerald-800 dark:text-emerald-200 mt-0.5 truncate">
              {formatPrice(stats.totalBalance)}
            </p>
            <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 truncate">
              {stats.activeWallets} active wallet(s)
            </p>
          </div>
          <span className="h-8 w-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Wallet className="h-4 w-4" />
          </span>
        </div>

        <div className="rounded-xl border border-sky-300/70 dark:border-sky-800/50 bg-gradient-to-br from-sky-50 via-blue-50/80 to-indigo-100/70 dark:from-sky-950/50 dark:via-blue-950/40 dark:to-indigo-950/40 px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-xs">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300 truncate">
              Total Credited
            </p>
            <p className="text-base sm:text-lg font-black text-sky-800 dark:text-sky-200 mt-0.5 truncate">
              {formatPrice(stats.totalCredited)}
            </p>
            <p className="text-[11px] text-sky-700/80 dark:text-sky-300/80 truncate">
              Top-ups, returns &amp; vouchers
            </p>
          </div>
          <span className="h-8 w-8 rounded-lg bg-gradient-to-br from-blue-600 to-cyan-500 text-white flex items-center justify-center shrink-0 shadow-xs">
            <ArrowDownLeft className="h-4 w-4" />
          </span>
        </div>

        <div className="rounded-xl border border-amber-300/70 dark:border-amber-800/50 bg-gradient-to-br from-amber-50 via-orange-50/80 to-rose-100/60 dark:from-amber-950/50 dark:via-orange-950/40 dark:to-rose-950/40 px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-xs">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 truncate">
              Purchases &amp; Returns
            </p>
            <p className="text-base sm:text-lg font-black text-amber-800 dark:text-amber-200 mt-0.5 truncate">
              {formatPrice(stats.totalDebited)}
            </p>
            <p className="text-[11px] text-amber-700/80 dark:text-amber-300/80 truncate">
              Checkout, POS &amp; withdrawals
            </p>
          </div>
          <span className="h-8 w-8 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <ArrowUpRight className="h-4 w-4" />
          </span>
        </div>

        <div className="rounded-xl border border-violet-300/70 dark:border-violet-800/50 bg-gradient-to-br from-violet-50 via-purple-50/80 to-fuchsia-100/70 dark:from-violet-950/50 dark:via-purple-950/40 dark:to-fuchsia-950/40 px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-xs">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300 truncate">
              Active Vouchers
            </p>
            <p className="text-base sm:text-lg font-black text-violet-800 dark:text-violet-200 mt-0.5 truncate">
              {stats.activeVouchers}
            </p>
            <p className="text-[11px] text-violet-700/80 dark:text-violet-300/80 truncate">
              Redeemable balance codes
            </p>
          </div>
          <span className="h-8 w-8 rounded-lg bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <TicketPercent className="h-4 w-4" />
          </span>
        </div>
      </div>

      {/* Main Workspace Tabs */}
      <Tabs defaultValue="wallets" className="space-y-4">
        <TabsList className="h-auto w-fit flex-wrap justify-start gap-2 rounded-2xl border border-border/80 bg-card p-1.5 shadow-2xs">
          <TabsTrigger
            value="wallets"
            className="h-9 rounded-xl px-4 gap-1.5 text-xs font-bold border border-emerald-200/70 dark:border-emerald-800/40 bg-gradient-to-r from-emerald-50/90 to-teal-50/80 dark:from-emerald-950/40 dark:to-teal-950/40 text-emerald-800 dark:text-emerald-200 hover:border-emerald-400/70 data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-500 data-[state=active]:to-teal-600 data-[state=active]:text-white data-[state=active]:border-transparent data-[state=active]:shadow-sm transition-all"
          >
            <Users className="h-3.5 w-3.5" /> Customer Wallets ({customers.length})
          </TabsTrigger>
          <TabsTrigger
            value="vouchers"
            className="h-9 rounded-xl px-4 gap-1.5 text-xs font-bold border border-violet-200/70 dark:border-violet-800/40 bg-gradient-to-r from-violet-50/90 to-fuchsia-50/80 dark:from-violet-950/40 dark:to-fuchsia-950/40 text-violet-800 dark:text-violet-200 hover:border-violet-400/70 data-[state=active]:bg-gradient-to-r data-[state=active]:from-violet-600 data-[state=active]:via-primary data-[state=active]:to-fuchsia-600 data-[state=active]:text-white data-[state=active]:border-transparent data-[state=active]:shadow-sm transition-all"
          >
            <TicketPercent className="h-3.5 w-3.5" /> Wallet Vouchers ({vouchers.length})
          </TabsTrigger>
          <TabsTrigger
            value="ledger"
            className="h-9 rounded-xl px-4 gap-1.5 text-xs font-bold border border-sky-200/70 dark:border-sky-800/40 bg-gradient-to-r from-sky-50/90 to-indigo-50/80 dark:from-sky-950/40 dark:to-indigo-950/40 text-sky-800 dark:text-sky-200 hover:border-sky-400/70 data-[state=active]:bg-gradient-to-r data-[state=active]:from-sky-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:border-transparent data-[state=active]:shadow-sm transition-all"
          >
            <Sparkles className="h-3.5 w-3.5" /> Transactions ({transactions.length})
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Customer Wallets */}
        <TabsContent value="wallets" className="space-y-4">
          <Card className="rounded-2xl border border-border/80">
            <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base font-bold">Customer Wallet Directory</CardTitle>
                <CardDescription>
                  Select any customer to add balance, issue return refund, withdraw/return balance, or apply a voucher.
                </CardDescription>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Search name, phone, email..."
                  style={{ paddingLeft: "2.25rem" }}
                  className="h-9 rounded-xl text-xs"
                />
              </div>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {isLoading ? (
                <div className="p-4 space-y-2.5">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-12 w-full rounded-xl" />
                  ))}
                </div>
              ) : filteredCustomers.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-10">
                  No customers match your search.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Customer</TableHead>
                      <TableHead>Mobile</TableHead>
                      <TableHead className="text-right">Wallet Balance</TableHead>
                      <TableHead className="text-right">Club Points</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCustomers.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell>
                          <div className="font-semibold text-sm text-foreground">{c.name}</div>
                          <div className="text-xs text-muted-foreground">{c.email || "No email"}</div>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{c.mobileNumber || "N/A"}</TableCell>
                        <TableCell className="text-right">
                          <Badge
                            className={cn(
                              "font-mono font-bold text-xs border-0",
                              c.walletBalance > 0
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : "bg-muted text-muted-foreground"
                            )}
                          >
                            {formatPrice(c.walletBalance)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          {c.points.toLocaleString()} pts
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => openAdjustmentDialog("add", c.id)}
                              className="h-7 px-2.5 rounded-lg text-[11px] font-semibold bg-gradient-to-r from-emerald-500 to-teal-600 text-white border-0"
                            >
                              + Add
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => openAdjustmentDialog("refund", c.id)}
                              className="h-7 px-2.5 rounded-lg text-[11px] font-semibold bg-gradient-to-r from-amber-500 to-orange-600 text-white border-0"
                            >
                              Refund
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              disabled={c.walletBalance <= 0}
                              onClick={() => openAdjustmentDialog("deduct", c.id)}
                              className="h-7 px-2.5 rounded-lg text-[11px] font-semibold bg-gradient-to-r from-rose-500 to-red-600 text-white border-0 disabled:opacity-40"
                            >
                              Return/Deduct
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => openAdjustmentDialog("apply_voucher", c.id)}
                              className="h-7 px-2.5 rounded-lg text-[11px] font-semibold bg-gradient-to-r from-violet-600 to-indigo-600 text-white border-0"
                            >
                              Voucher
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 2: Vouchers */}
        <TabsContent value="vouchers" className="space-y-4">
          <Card className="rounded-2xl border border-border/80">
            <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base font-bold">Redeemable Wallet Voucher Codes</CardTitle>
                <CardDescription>
                  Share these voucher codes with customers so they can top up their Wallet from My Account.
                </CardDescription>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => setVoucherOpen(true)}
                className="h-9 rounded-xl text-xs font-semibold gap-1.5 bg-gradient-to-r from-violet-600 to-indigo-600 text-white border-0"
              >
                <Plus className="h-3.5 w-3.5" /> Create Voucher
              </Button>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {vouchers.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-10">
                  No wallet vouchers created yet. Click &quot;New Voucher Code&quot; to issue one.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Voucher Code</TableHead>
                      <TableHead>Balance Value</TableHead>
                      <TableHead>Usage</TableHead>
                      <TableHead>Expiry</TableHead>
                      <TableHead>Active</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {vouchers.map((v) => (
                      <TableRow key={v.id}>
                        <TableCell>
                          <div className="font-mono font-bold text-sm text-primary">{v.code}</div>
                          {v.description && (
                            <div className="text-xs text-muted-foreground">{v.description}</div>
                          )}
                        </TableCell>
                        <TableCell className="font-bold text-emerald-600">
                          {formatPrice(v.amount)}
                        </TableCell>
                        <TableCell className="text-xs font-mono">
                          {v.usedCount} / {v.maxUses ?? "∞"}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {v.expiresAt ? new Date(v.expiresAt).toLocaleDateString() : "No expiry"}
                        </TableCell>
                        <TableCell>
                          <Switch
                            checked={v.isActive}
                            onCheckedChange={() => void handleToggleVoucher(v)}
                          />
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() => void handleDeleteVoucher(v.id)}
                            className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Transactions Ledger */}
        <TabsContent value="ledger" className="space-y-4">
          <Card className="rounded-2xl border border-border/80">
            <CardHeader className="pb-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base font-bold">Wallet Transaction Ledger</CardTitle>
                <CardDescription>
                  Complete audit trail of credits, refunds, voucher top-ups, and purchase deductions.
                </CardDescription>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative w-full sm:w-64">
                  <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    value={txSearch}
                    onChange={(e) => setTxSearch(e.target.value)}
                    placeholder="Search customer, voucher, ref..."
                    style={{ paddingLeft: "2rem" }}
                    className="h-9 rounded-xl text-xs"
                  />
                </div>
                <Select value={txTypeFilter} onValueChange={setTxTypeFilter}>
                  <SelectTrigger className="h-9 w-full sm:w-[150px] rounded-xl text-xs">
                    <SelectValue placeholder="All Types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="credit">Admin Credit</SelectItem>
                    <SelectItem value="refund">Return Refund</SelectItem>
                    <SelectItem value="voucher">Voucher Top-up</SelectItem>
                    <SelectItem value="debit">Purchase / Return</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {filteredTransactions.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-10">
                  No wallet transactions recorded yet.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Customer</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Details</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="text-right">Balance</TableHead>
                      <TableHead className="text-right">Date</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredTransactions.map((tx) => {
                      const isDebit = tx.type === "debit";
                      return (
                        <TableRow key={tx.id}>
                          <TableCell>
                            <div className="font-semibold text-xs text-foreground">{tx.customerName}</div>
                            <div className="text-[11px] text-muted-foreground">{tx.customerEmail}</div>
                          </TableCell>
                          <TableCell>
                            <Badge
                              className={cn(
                                "text-[10px] uppercase border-0 gap-1",
                                isDebit
                                  ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                  : tx.type === "voucher"
                                    ? "bg-violet-500/15 text-violet-700 dark:text-violet-300"
                                    : tx.type === "refund"
                                      ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                      : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              )}
                            >
                              {isDebit ? (
                                <ArrowUpRight className="h-3 w-3" />
                              ) : (
                                <ArrowDownLeft className="h-3 w-3" />
                              )}
                              {tx.type}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs max-w-[260px]">
                            <p className="truncate font-medium text-foreground">{tx.description}</p>
                            {(tx.voucherCode || tx.referenceId) && (
                              <p className="text-[10px] font-mono text-muted-foreground">
                                {tx.voucherCode ? `Voucher: ${tx.voucherCode}` : `Ref: ${tx.referenceId}`}
                              </p>
                            )}
                          </TableCell>
                          <TableCell
                            className={cn(
                              "text-right font-mono font-bold text-xs",
                              isDebit ? "text-rose-600" : "text-emerald-600"
                            )}
                          >
                            {isDebit ? "-" : "+"}
                            {formatPrice(tx.amount)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-xs text-muted-foreground">
                            {formatPrice(tx.balanceBefore)} →{" "}
                            <strong className="text-foreground">{formatPrice(tx.balanceAfter)}</strong>
                          </TableCell>
                          <TableCell className="text-right text-[11px] text-muted-foreground whitespace-nowrap">
                            {tx.createdAt ? new Date(tx.createdAt).toLocaleString() : ""}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Adjust Customer Wallet Modal */}
      <Dialog open={adjustOpen} onOpenChange={setAdjustOpen}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Wallet className="h-4.5 w-4.5 text-primary" />
              {adjustMode === "add"
                ? "Add Wallet Balance"
                : adjustMode === "refund"
                  ? "Return Refund to Wallet"
                  : adjustMode === "deduct"
                    ? "Return / Deduct Wallet Balance"
                    : "Apply Wallet Voucher"}
            </DialogTitle>
            <DialogDescription>
              Updates the customer&apos;s live wallet balance and logs an entry in the wallet ledger.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Action Type</Label>
              <Select
                value={adjustMode}
                onValueChange={(v) => setAdjustMode(v as AdjustmentMode)}
              >
                <SelectTrigger className="h-9 rounded-xl text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="add">+ Add Balance (Credit)</SelectItem>
                  <SelectItem value="refund">Return Refund to Wallet</SelectItem>
                  <SelectItem value="deduct">- Return / Deduct Balance</SelectItem>
                  <SelectItem value="apply_voucher">Redeem Voucher Code for Customer</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Customer</Label>
              <Select value={selectedCustomerId} onValueChange={setSelectedCustomerId}>
                <SelectTrigger className="h-9 rounded-xl text-xs">
                  <SelectValue placeholder="Choose customer..." />
                </SelectTrigger>
                <SelectContent>
                  {customers.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} ({formatPrice(c.walletBalance)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedCustomer && (
                <p className="text-[11px] text-muted-foreground">
                  Current Balance:{" "}
                  <strong className="text-emerald-600 font-bold">
                    {formatPrice(selectedCustomer.walletBalance)}
                  </strong>
                </p>
              )}
            </div>

            {adjustMode === "apply_voucher" ? (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Voucher Code</Label>
                <Input
                  value={applyVoucherCode}
                  onChange={(e) => setApplyVoucherCode(e.target.value.toUpperCase())}
                  placeholder="e.g. WALLET500"
                  className="h-9 rounded-xl font-mono uppercase text-xs"
                />
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Amount</Label>
                  <Input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={adjustAmount}
                    onChange={(e) => setAdjustAmount(e.target.value)}
                    placeholder="Enter amount..."
                    className="h-9 rounded-xl font-semibold text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Order / Return Reference (optional)</Label>
                  <Input
                    value={adjustRef}
                    onChange={(e) => setAdjustRef(e.target.value)}
                    placeholder="e.g. ORD-123456 or POS-987654"
                    className="h-9 rounded-xl text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Note / Reason</Label>
                  <Input
                    value={adjustNote}
                    onChange={(e) => setAdjustNote(e.target.value)}
                    placeholder="Reason for wallet adjustment..."
                    className="h-9 rounded-xl text-xs"
                  />
                </div>
              </>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setAdjustOpen(false)} className="rounded-xl">
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleSubmitAdjustment()}
              className="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white border-0 gap-1.5"
            >
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create Voucher Modal */}
      <Dialog open={voucherOpen} onOpenChange={setVoucherOpen}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <TicketPercent className="h-4.5 w-4.5 text-primary" />
              Create Wallet Voucher Code
            </DialogTitle>
            <DialogDescription>
              Customers can redeem this code in their dashboard to instantly credit their wallet.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Voucher Code</Label>
              <div className="flex gap-2">
                <Input
                  value={newVoucherCode}
                  onChange={(e) => setNewVoucherCode(e.target.value.toUpperCase())}
                  placeholder="e.g. GIFT500"
                  className="h-9 rounded-xl font-mono uppercase text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setNewVoucherCode(`WAL${Math.random().toString(36).substring(2, 8).toUpperCase()}`)
                  }
                  className="h-9 rounded-xl text-xs shrink-0"
                >
                  Generate
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Wallet Amount</Label>
                <Input
                  type="number"
                  min="1"
                  step="0.01"
                  value={newVoucherAmount}
                  onChange={(e) => setNewVoucherAmount(e.target.value)}
                  placeholder="500"
                  className="h-9 rounded-xl text-xs font-semibold"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Max Uses (blank = ∞)</Label>
                <Input
                  type="number"
                  min="1"
                  value={newVoucherMaxUses}
                  onChange={(e) => setNewVoucherMaxUses(e.target.value)}
                  placeholder="e.g. 50"
                  className="h-9 rounded-xl text-xs"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Expiry Date (optional)</Label>
              <Input
                type="date"
                value={newVoucherExpiry}
                onChange={(e) => setNewVoucherExpiry(e.target.value)}
                className="h-9 rounded-xl text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Description (optional)</Label>
              <Input
                value={newVoucherDesc}
                onChange={(e) => setNewVoucherDesc(e.target.value)}
                placeholder="e.g. Eid gift balance voucher"
                className="h-9 rounded-xl text-xs"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setVoucherOpen(false)} className="rounded-xl">
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleCreateVoucher()}
              className="rounded-xl bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white border-0 gap-1.5"
            >
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Create Voucher
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
