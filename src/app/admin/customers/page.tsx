"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useCurrency } from "@/hooks/use-currency";
import { useToast } from "@/hooks/use-toast";
import { getAuthHeaders } from "@/lib/db";
import { auth } from "@/lib/firebase";
import { signInWithCustomToken } from "firebase/auth";
import {
  Award,
  ChevronLeft,
  ChevronRight,
  Crown,
  Edit,
  Eye,
  Heart,
  Loader2,
  LogIn,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 20;

interface AdminCustomerRow {
  id: string;
  uid: string;
  name: string;
  email: string;
  avatar: string;
  role: "Customer";
  status: "Active" | "Inactive";
  mobileNumber: string;
  country: string;
  city: string;
  points: number;
  walletBalance?: number;
  membership?: {
    planName: string;
    tierType: "free" | "paid";
    discountPercent: number;
    cardNumber: string;
  } | null;
  ordersCount: number;
  totalSpent: number;
  wishlistCount: number;
  cartItemsCount: number;
  registeredDate: string;
  lastLogin: string;
}

interface CustomerStats {
  totalCustomers: number;
  activeCustomers: number;
  inactiveCustomers: number;
  buyingCustomers: number;
  totalSpent: number;
  totalPoints: number;
}

type StatusFilter = "all" | "active" | "inactive" | "buyers";
type SortOption = "newest" | "spent" | "orders" | "points";

function formatSafeDate(raw?: string, includeTime = false): string {
  if (!raw) return "N/A";
  const ts = Date.parse(raw);
  if (!Number.isFinite(ts)) return "N/A";
  const d = new Date(ts);
  return includeTime
    ? d.toLocaleString([], { dateStyle: "medium", timeStyle: "short" })
    : d.toLocaleDateString([], { dateStyle: "medium" });
}

function getInitials(name: string): string {
  const parts = String(name || "C").trim().split(/\s+/);
  return (parts[0]?.[0] || "C").toUpperCase() + (parts[1]?.[0]?.toUpperCase() || "");
}

export default function AdminCustomersPage() {
  const { formatPrice } = useCurrency();
  const { toast } = useToast();

  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);
  const [stats, setStats] = useState<CustomerStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const [customerToView, setCustomerToView] = useState<AdminCustomerRow | null>(null);
  const [customerToEdit, setCustomerToEdit] = useState<AdminCustomerRow | null>(null);
  const [customerToDelete, setCustomerToDelete] = useState<AdminCustomerRow | null>(null);
  const [customerToImpersonate, setCustomerToImpersonate] = useState<AdminCustomerRow | null>(null);
  const [isImpersonating, setIsImpersonating] = useState(false);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);
  const countryInputRef = useRef<HTMLInputElement | null>(null);

  const fetchCustomers = useCallback(
    async (manual = false) => {
      if (manual) setIsRefreshing(true);
      else setIsLoading(true);
      try {
        const headers = await getAuthHeaders();
        const res = await fetch("/api/admin/customers", {
          headers,
          cache: "no-store",
        });
        if (!res.ok) throw new Error("Failed to fetch customers");
        const data = await res.json();
        setCustomers(Array.isArray(data.customers) ? data.customers : []);
        setStats(data.stats || null);
      } catch (error: any) {
        console.error("Failed to fetch customers:", error);
        toast({
          variant: "destructive",
          title: "Error Fetching Customers",
          description: error?.message || "Could not load customer directory.",
        });
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    fetchCustomers(false);
  }, [fetchCustomers]);

  const filteredAndSorted = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = customers.filter((c) => {
      if (statusFilter === "active" && c.status !== "Active") return false;
      if (statusFilter === "inactive" && c.status !== "Inactive") return false;
      if (statusFilter === "buyers" && c.ordersCount <= 0) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.mobileNumber.toLowerCase().includes(q) ||
        c.country.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    if (sortBy === "spent") {
      sorted.sort((a, b) => b.totalSpent - a.totalSpent || b.ordersCount - a.ordersCount);
    } else if (sortBy === "orders") {
      sorted.sort((a, b) => b.ordersCount - a.ordersCount || b.totalSpent - a.totalSpent);
    } else if (sortBy === "points") {
      sorted.sort((a, b) => b.points - a.points);
    } else {
      sorted.sort(
        (a, b) => Date.parse(b.registeredDate) - Date.parse(a.registeredDate)
      );
    }
    return sorted;
  }, [customers, statusFilter, sortBy, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / PAGE_SIZE));

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  const paginatedCustomers = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredAndSorted.slice(start, start + PAGE_SIZE);
  }, [filteredAndSorted, currentPage]);

  const handleSaveChanges = async () => {
    if (!customerToEdit) return;
    setIsSaving(true);
    const effectiveMobile = (mobileInputRef.current?.value ?? customerToEdit.mobileNumber).trim();
    const effectiveCountry = (countryInputRef.current?.value ?? customerToEdit.country).trim();

    try {
      const headers = {
        ...(await getAuthHeaders()),
        "Content-Type": "application/json",
      };
      const res = await fetch("/api/admin/customers", {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          id: customerToEdit.id,
          name: customerToEdit.name,
          email: customerToEdit.email,
          mobileNumber: effectiveMobile,
          country: effectiveCountry,
          points: Number(customerToEdit.points) || 0,
          status: customerToEdit.status,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Update failed");

      setCustomers((prev) =>
        prev.map((c) =>
          c.id === customerToEdit.id
            ? {
                ...c,
                name: customerToEdit.name,
                email: customerToEdit.email,
                mobileNumber: effectiveMobile,
                country: effectiveCountry || c.country,
                points: Number(customerToEdit.points) || 0,
                status: customerToEdit.status,
              }
            : c
        )
      );
      toast({
        title: "Customer Updated",
        description: `${customerToEdit.name}'s profile was updated successfully.`,
      });
      setCustomerToEdit(null);
      await fetchCustomers(true);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Update Failed",
        description: error?.message || "Could not update customer.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteCustomer = async () => {
    if (!customerToDelete) return;
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(
        `/api/admin/customers?id=${encodeURIComponent(customerToDelete.id)}`,
        { method: "DELETE", headers }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Delete failed");
      toast({
        title: "Customer Deleted",
        description: `${customerToDelete.name} has been removed from Customers.`,
      });
      setCustomerToDelete(null);
      await fetchCustomers(true);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Delete Failed",
        description: error?.message || "Could not delete customer.",
      });
    }
  };

  const handleImpersonateCustomer = async () => {
    if (!customerToImpersonate) return;
    setIsImpersonating(true);
    try {
      const headers = {
        ...(await getAuthHeaders()),
        "Content-Type": "application/json",
      };
      const res = await fetch("/api/admin/customers/impersonate", {
        method: "POST",
        headers,
        body: JSON.stringify({
          customerId: customerToImpersonate.id,
          uid: customerToImpersonate.uid,
          email: customerToImpersonate.email,
          name: customerToImpersonate.name,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.customToken) {
        throw new Error(data?.error || "Failed to generate customer login session.");
      }

      const cred = await signInWithCustomToken(auth, data.customToken);
      const idToken = await cred.user.getIdToken(true);
      const sessionRes = await fetch("/api/auth/sign-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });
      if (!sessionRes.ok) {
        const sErr = await sessionRes.json().catch(() => ({}));
        throw new Error(sErr?.error || "Could not create customer session cookie.");
      }

      toast({
        title: `Impersonating ${customerToImpersonate.name}`,
        description: "Signed in as customer without password. Redirecting to customer dashboard...",
      });
      setCustomerToImpersonate(null);
      window.location.assign("/account/orders");
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Impersonation Failed",
        description: error?.message || "Could not sign in as customer.",
      });
      setIsImpersonating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex items-center justify-center w-10 h-10 rounded-full bg-gradient-to-br from-violet-600 via-primary to-fuchsia-600 text-white shadow-md shadow-primary/25 shrink-0">
            <Users className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-headline text-2xl md:text-3xl font-bold text-foreground">
              Customers
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              All registered shoppers are treated as Customers. Staff and Admin accounts are managed strictly under Administration.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            asChild
            size="sm"
            className="h-9 rounded-xl text-xs font-semibold gap-1.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:opacity-95 text-white shadow-md border-0"
          >
            <Link href="/admin/wallets">
              <Wallet className="h-3.5 w-3.5" />
              Customer Wallets
            </Link>
          </Button>
          <Button
            asChild
            size="sm"
            className="h-9 rounded-xl text-xs font-semibold gap-1.5 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 hover:opacity-95 text-white shadow-md shadow-primary/25 border-0"
          >
            <Link href="/admin/staffs">
              <ShieldCheck className="h-3.5 w-3.5" />
              Staffs &amp; Admin Team
            </Link>
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={isRefreshing || isLoading}
            onClick={() => fetchCustomers(true)}
            className="h-9 rounded-xl text-xs font-semibold gap-1.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 hover:opacity-95 text-white shadow-md shadow-blue-500/20 border-0"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")} />
            Refresh
          </Button>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl border border-border bg-card shadow-2xs">
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold">
              <span>Total Customers</span>
              <span className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-600 via-primary to-fuchsia-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-primary/25">
                <Users className="h-4 w-4" />
              </span>
            </CardDescription>
            <CardTitle className="text-2xl font-black text-foreground">
              {stats?.totalCustomers ?? customers.length}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {stats?.activeCustomers ?? 0} Active • {stats?.inactiveCustomers ?? 0} Inactive
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-border bg-card shadow-2xs">
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold">
              <span>Buying Customers</span>
              <span className="h-9 w-9 rounded-xl bg-gradient-to-br from-emerald-500 via-teal-500 to-green-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-emerald-500/25">
                <ShoppingBag className="h-4 w-4" />
              </span>
            </CardDescription>
            <CardTitle className="text-2xl font-black text-foreground">
              {stats?.buyingCustomers ?? 0}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Customers with completed orders
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-border bg-card shadow-2xs">
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold">
              <span>Customer Lifetime Value</span>
              <span className="h-9 w-9 rounded-xl bg-gradient-to-br from-blue-500 via-indigo-500 to-cyan-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-500/25">
                <Wallet className="h-4 w-4" />
              </span>
            </CardDescription>
            <CardTitle className="text-2xl font-black text-primary">
              {formatPrice(stats?.totalSpent ?? 0)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Cumulative non-cancelled order value
          </CardContent>
        </Card>

        <Card className="rounded-2xl border border-border bg-card shadow-2xs">
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold">
              <span>Club Loyalty Points</span>
              <span className="h-9 w-9 rounded-xl bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-amber-500/25">
                <Award className="h-4 w-4" />
              </span>
            </CardDescription>
            <CardTitle className="text-2xl font-black text-foreground">
              {(stats?.totalPoints ?? 0).toLocaleString()}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Active customer reward balances
          </CardContent>
        </Card>
      </div>

      {/* Main Directory Card */}
      <Card className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
        <CardHeader className="border-b border-border/70 bg-muted/30 p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base sm:text-lg font-bold text-foreground">
                Registered Customer Directory
              </CardTitle>
              <CardDescription className="text-xs">
                Showing verified shopper accounts only (excludes Admin, Manager, and Staff roles).
              </CardDescription>
            </div>
            <Badge
              variant="outline"
              className="rounded-full bg-primary/10 text-primary border-primary/25 font-bold text-xs px-2.5 w-fit"
            >
              {filteredAndSorted.length} {filteredAndSorted.length === 1 ? "customer" : "customers"}
            </Badge>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <Tabs
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v as StatusFilter);
                  setCurrentPage(1);
                }}
              >
                <TabsList className="h-9 rounded-xl">
                  <TabsTrigger value="all" className="text-xs rounded-lg">
                    All ({stats?.totalCustomers ?? customers.length})
                  </TabsTrigger>
                  <TabsTrigger value="active" className="text-xs rounded-lg">
                    Active ({stats?.activeCustomers ?? 0})
                  </TabsTrigger>
                  <TabsTrigger value="inactive" className="text-xs rounded-lg">
                    Inactive ({stats?.inactiveCustomers ?? 0})
                  </TabsTrigger>
                  <TabsTrigger value="buyers" className="text-xs rounded-lg">
                    Buyers ({stats?.buyingCustomers ?? 0})
                  </TabsTrigger>
                </TabsList>
              </Tabs>

              <Select
                value={sortBy}
                onValueChange={(v) => {
                  setSortBy(v as SortOption);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger className="h-9 w-[170px] rounded-xl text-xs bg-background">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Sort: Newest Joined</SelectItem>
                  <SelectItem value="spent">Sort: Highest Spend</SelectItem>
                  <SelectItem value="orders">Sort: Most Orders</SelectItem>
                  <SelectItem value="points">Sort: Most Points</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="relative w-full lg:w-80">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search name, email, mobile, or country..."
                className="pl-9 h-9 rounded-xl bg-background"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isLoading ? (
            <div className="flex w-full items-center justify-center py-20">
              <LoadingSpinner size="md" label="Loading customer directory..." />
            </div>
          ) : paginatedCustomers.length > 0 ? (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/30">
                      <TableHead className="w-14 text-center">SL</TableHead>
                      <TableHead className="min-w-[230px]">Customer</TableHead>
                      <TableHead className="min-w-[140px]">Mobile Number</TableHead>
                      <TableHead className="min-w-[140px]">Country</TableHead>
                      <TableHead className="min-w-[140px]">Orders &amp; Spend</TableHead>
                      <TableHead className="text-center">Points &amp; Wallet</TableHead>
                      <TableHead className="text-center">Status</TableHead>
                      <TableHead className="hidden xl:table-cell">Joined / Last Active</TableHead>
                      <TableHead className="text-right w-[135px]">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedCustomers.map((cust, idx) => {
                      const sl = (currentPage - 1) * PAGE_SIZE + idx + 1;
                      return (
                        <TableRow key={cust.id} className="hover:bg-muted/30 transition-colors">
                          <TableCell className="text-center font-medium">
                            <span className="inline-flex items-center justify-center min-w-7 h-7 px-1.5 rounded-full text-xs font-bold tabular-nums border bg-muted/60 text-muted-foreground border-border/80">
                              {sl}
                            </span>
                          </TableCell>

                          <TableCell>
                            <div className="flex items-center gap-3">
                              <div className="relative shrink-0">
                                <Avatar className="h-10 w-10 border border-border">
                                  <AvatarImage src={cust.avatar} alt={cust.name} />
                                  <AvatarFallback className="bg-primary/10 text-primary font-bold text-xs">
                                    {getInitials(cust.name)}
                                  </AvatarFallback>
                                </Avatar>
                                {cust.membership && (
                                  <TooltipProvider delayDuration={100}>
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <span
                                          className="absolute -top-1.5 -left-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white dark:bg-card border border-amber-400 shadow-sm text-amber-500 cursor-pointer"
                                          aria-label={cust.membership.planName}
                                        >
                                          <Crown className="h-3 w-3" />
                                        </span>
                                      </TooltipTrigger>
                                      <TooltipContent side="top" className="text-xs font-semibold">
                                        {cust.membership.planName} ({cust.membership.discountPercent}% OFF)
                                      </TooltipContent>
                                    </Tooltip>
                                  </TooltipProvider>
                                )}
                              </div>
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="text-sm font-semibold text-foreground truncate max-w-[190px]">
                                    {cust.name}
                                  </p>
                                  <Badge variant="secondary" className="text-[10px] font-semibold px-1.5 py-0">
                                    Customer
                                  </Badge>
                                </div>
                                <p className="text-xs text-muted-foreground flex items-center gap-1 truncate max-w-[230px]">
                                  <Mail className="h-3 w-3 shrink-0" />
                                  {cust.email || "No email"}
                                </p>
                              </div>
                            </div>
                          </TableCell>

                          <TableCell>
                            <p className="font-mono text-xs font-medium text-foreground flex items-center gap-1.5">
                              <Phone className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                              {cust.mobileNumber || "N/A"}
                            </p>
                          </TableCell>

                          <TableCell>
                            <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-primary/70" />
                              {[cust.city, cust.country].filter(Boolean).join(", ") || "Bangladesh"}
                            </p>
                          </TableCell>

                          <TableCell>
                            <div className="space-y-0.5 text-xs">
                              <p className="font-bold text-primary">
                                {formatPrice(cust.totalSpent)}
                              </p>
                              <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                                <span>{cust.ordersCount} order{cust.ordersCount === 1 ? "" : "s"}</span>
                                {cust.cartItemsCount > 0 && (
                                  <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400">
                                    <ShoppingCart className="h-3 w-3" /> {cust.cartItemsCount}
                                  </span>
                                )}
                                {cust.wishlistCount > 0 && (
                                  <span className="inline-flex items-center gap-0.5 text-rose-600 dark:text-rose-400">
                                    <Heart className="h-3 w-3" /> {cust.wishlistCount}
                                  </span>
                                )}
                              </div>
                            </div>
                          </TableCell>

                          <TableCell className="text-center font-semibold tabular-nums text-xs space-y-1">
                            <div>
                              <Badge variant="outline" className="font-mono text-[11px]">
                                {cust.points.toLocaleString()} pts
                              </Badge>
                            </div>
                            <div>
                              <Link href="/admin/wallets">
                                <Badge className="font-mono text-[11px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25">
                                  Wallet: {formatPrice(Number(cust.walletBalance || 0))}
                                </Badge>
                              </Link>
                            </div>
                          </TableCell>

                          <TableCell className="text-center">
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[11px] font-bold",
                                cust.status === "Active"
                                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                                  : "bg-muted text-muted-foreground border-border"
                              )}
                            >
                              {cust.status}
                            </Badge>
                          </TableCell>

                          <TableCell className="hidden xl:table-cell text-xs text-muted-foreground">
                            <div className="space-y-0.5">
                              <p>Joined: {formatSafeDate(cust.registeredDate)}</p>
                              <p className="text-[11px]">Seen: {formatSafeDate(cust.lastLogin, true)}</p>
                            </div>
                          </TableCell>

                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                onClick={() => setCustomerToView(cust)}
                                className="h-8 w-8 rounded-full bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground"
                                title="View Customer Details"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                onClick={() => setCustomerToImpersonate(cust)}
                                className="h-8 w-8 rounded-full bg-gradient-to-br from-indigo-500/15 to-violet-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 hover:from-indigo-600 hover:to-violet-600 hover:text-white"
                                title="Impersonate Customer (Login without password)"
                              >
                                <LogIn className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                onClick={() => setCustomerToEdit({ ...cust })}
                                className="h-8 w-8 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/25 hover:bg-amber-500 hover:text-white"
                                title="Edit Customer"
                              >
                                <Edit className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                onClick={() => setCustomerToDelete(cust)}
                                className="h-8 w-8 rounded-full bg-destructive/10 text-destructive border border-destructive/25 hover:bg-destructive hover:text-destructive-foreground"
                                title="Delete Customer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 border-t border-border/70 bg-muted/15 text-xs">
                <div className="text-muted-foreground">
                  Showing{" "}
                  <span className="font-semibold text-foreground">
                    {(currentPage - 1) * PAGE_SIZE + 1}
                  </span>{" "}
                  to{" "}
                  <span className="font-semibold text-foreground">
                    {Math.min(currentPage * PAGE_SIZE, filteredAndSorted.length)}
                  </span>{" "}
                  of{" "}
                  <span className="font-semibold text-foreground">
                    {filteredAndSorted.length}
                  </span>{" "}
                  customers
                </div>
                <div className="flex items-center gap-1 self-end sm:self-auto">
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-8 w-8 rounded-lg"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    aria-label="Previous customers page"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="px-2.5 font-medium text-foreground">
                    Page {currentPage} of {totalPages}
                  </span>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-8 w-8 rounded-lg"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Next customers page"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <div className="py-14 text-center px-4">
              <span className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-primary/10 text-primary">
                <UserCheck className="h-6 w-6" />
              </span>
              <h3 className="mt-3 text-base font-semibold text-foreground">
                No customers match this filter
              </h3>
              <p className="mt-1 text-sm text-muted-foreground max-w-md mx-auto">
                Registered store shoppers appear here automatically. Staff and Admin roles remain separate under Administration.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* View Customer Modal */}
      <Dialog open={!!customerToView} onOpenChange={(open) => !open && setCustomerToView(null)}>
        <DialogContent className="sm:max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle>Customer Profile</DialogTitle>
            <DialogDescription>
              Registered shopper profile &amp; activity overview
            </DialogDescription>
          </DialogHeader>
          {customerToView && (
            <div className="grid gap-4 py-2">
              <div className="flex items-center gap-4 rounded-xl border border-border bg-muted/30 p-3.5">
                <div className="relative shrink-0">
                  <Avatar className="h-14 w-14 border border-border">
                    <AvatarImage src={customerToView.avatar} alt={customerToView.name} />
                    <AvatarFallback className="bg-primary/15 text-primary font-bold">
                      {getInitials(customerToView.name)}
                    </AvatarFallback>
                  </Avatar>
                  {customerToView.membership && (
                    <TooltipProvider delayDuration={100}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span
                            className="absolute -top-1.5 -left-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-white dark:bg-card border border-amber-400 shadow-sm text-amber-500 cursor-pointer"
                            aria-label={customerToView.membership.planName}
                          >
                            <Crown className="h-3.5 w-3.5" />
                          </span>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="text-xs font-semibold">
                          {customerToView.membership.planName} ({customerToView.membership.discountPercent}% OFF)
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold text-base text-foreground truncate">
                    {customerToView.name}
                  </h3>
                  <p className="text-xs text-muted-foreground truncate">
                    {customerToView.email}
                  </p>
                  <div className="flex items-center gap-1.5 mt-1.5">
                    <Badge variant="secondary" className="text-[10px]">
                      Customer
                    </Badge>
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-[10px] font-bold",
                        customerToView.status === "Active"
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {customerToView.status}
                    </Badge>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl border border-border p-3">
                  <Label className="text-[11px] text-muted-foreground">Mobile Number</Label>
                  <p className="font-mono font-semibold text-foreground mt-0.5">
                    {customerToView.mobileNumber || "N/A"}
                  </p>
                </div>
                <div className="rounded-xl border border-border p-3">
                  <Label className="text-[11px] text-muted-foreground">Country / City</Label>
                  <p className="font-semibold text-foreground mt-0.5">
                    {[customerToView.city, customerToView.country].filter(Boolean).join(", ") || "Bangladesh"}
                  </p>
                </div>
                <div className="rounded-xl border border-border p-3">
                  <Label className="text-[11px] text-muted-foreground">Orders &amp; Lifetime Spend</Label>
                  <p className="font-bold text-primary mt-0.5">
                    {customerToView.ordersCount} order(s) • {formatPrice(customerToView.totalSpent)}
                  </p>
                </div>
                <div className="rounded-xl border border-border p-3">
                  <Label className="text-[11px] text-muted-foreground">Club Points</Label>
                  <p className="font-semibold text-foreground mt-0.5">
                    {customerToView.points.toLocaleString()} pts
                  </p>
                </div>
                <div className="rounded-xl border border-border p-3">
                  <Label className="text-[11px] text-muted-foreground">Registered</Label>
                  <p className="font-medium text-foreground mt-0.5">
                    {formatSafeDate(customerToView.registeredDate)}
                  </p>
                </div>
                <div className="rounded-xl border border-border p-3">
                  <Label className="text-[11px] text-muted-foreground">Last Login</Label>
                  <p className="font-medium text-foreground mt-0.5">
                    {formatSafeDate(customerToView.lastLogin, true)}
                  </p>
                </div>
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            {customerToView && (
              <Button
                type="button"
                onClick={() => {
                  const target = customerToView;
                  setCustomerToView(null);
                  setCustomerToImpersonate(target);
                }}
                className="rounded-xl gap-1.5 bg-gradient-to-r from-indigo-600 to-violet-600 text-white border-0"
              >
                <LogIn className="h-4 w-4" />
                Impersonate Login
              </Button>
            )}
            <Button type="button" onClick={() => setCustomerToView(null)} className="rounded-xl">
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Customer Modal */}
      <Dialog open={!!customerToEdit} onOpenChange={(open) => !open && setCustomerToEdit(null)}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Edit Customer</DialogTitle>
            <DialogDescription>
              Update shopper contact information, club points, and account status.
            </DialogDescription>
          </DialogHeader>
          {customerToEdit && (
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="cust-name">Full Name</Label>
                  <Input
                    id="cust-name"
                    value={customerToEdit.name}
                    onChange={(e) =>
                      setCustomerToEdit({ ...customerToEdit, name: e.target.value })
                    }
                    disabled={isSaving}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cust-email">Email</Label>
                  <Input
                    id="cust-email"
                    type="email"
                    value={customerToEdit.email}
                    onChange={(e) =>
                      setCustomerToEdit({ ...customerToEdit, email: e.target.value })
                    }
                    disabled={isSaving}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="cust-mobile">Mobile Number</Label>
                  <Input
                    ref={mobileInputRef}
                    id="cust-mobile"
                    name="customer_mobile_number"
                    type="tel"
                    autoComplete="new-password"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={customerToEdit.mobileNumber}
                    onChange={(e) =>
                      setCustomerToEdit({ ...customerToEdit, mobileNumber: e.target.value })
                    }
                    placeholder="+880 1XXXXXXXXX"
                    disabled={isSaving}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cust-country">Country</Label>
                  <Input
                    ref={countryInputRef}
                    id="cust-country"
                    name="customer_country"
                    autoComplete="new-password"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={customerToEdit.country}
                    onChange={(e) =>
                      setCustomerToEdit({ ...customerToEdit, country: e.target.value })
                    }
                    placeholder="Bangladesh"
                    disabled={isSaving}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="cust-status">Account Status</Label>
                  <Select
                    value={customerToEdit.status}
                    onValueChange={(value: "Active" | "Inactive") =>
                      setCustomerToEdit({ ...customerToEdit, status: value })
                    }
                    disabled={isSaving}
                  >
                    <SelectTrigger id="cust-status">
                      <SelectValue placeholder="Select status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Active">Active</SelectItem>
                      <SelectItem value="Inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cust-points">Club Points</Label>
                  <Input
                    id="cust-points"
                    type="number"
                    min={0}
                    value={customerToEdit.points}
                    onChange={(e) =>
                      setCustomerToEdit({
                        ...customerToEdit,
                        points: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    disabled={isSaving}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground flex items-center justify-between">
                <span>Account Classification</span>
                <Badge variant="secondary" className="font-semibold">
                  Customer (Shopping Role)
                </Badge>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setCustomerToEdit(null)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSaveChanges}
              disabled={isSaving}
              className="rounded-xl"
            >
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Customer Dialog */}
      <AlertDialog
        open={!!customerToDelete}
        onOpenChange={(open) => !open && setCustomerToDelete(null)}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Customer Account?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove{" "}
              <strong className="text-foreground">{customerToDelete?.name}</strong> from your Customers directory along with any tracked cart/wishlist records.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteCustomer}
              className="rounded-xl bg-destructive hover:bg-destructive/90"
            >
              Delete Customer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Customer Impersonate Confirmation Dialog */}
      <AlertDialog
        open={!!customerToImpersonate}
        onOpenChange={(open) => {
          if (!open && !isImpersonating) setCustomerToImpersonate(null);
        }}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <span className="h-8 w-8 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0">
                <LogIn className="h-4 w-4" />
              </span>
              Impersonate Customer Account?
            </AlertDialogTitle>
            <AlertDialogDescription>
              You will be signed in directly as{" "}
              <strong className="text-foreground">{customerToImpersonate?.name}</strong> (
              {customerToImpersonate?.email || customerToImpersonate?.mobileNumber || customerToImpersonate?.id})
              without needing a password. To return to the Admin panel afterwards, sign out from My Account and log back in as Admin.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isImpersonating} className="rounded-xl">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isImpersonating}
              onClick={(e) => {
                e.preventDefault();
                void handleImpersonateCustomer();
              }}
              className="rounded-xl gap-1.5 bg-gradient-to-r from-indigo-600 via-primary to-violet-600 text-white border-0"
            >
              {isImpersonating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              Login as Customer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
