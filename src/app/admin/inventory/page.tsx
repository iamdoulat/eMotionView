"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  AlertTriangle,
  Boxes,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  ExternalLink,
  Infinity as InfinityIcon,
  Loader2,
  Minus,
  Package,
  PackageX,
  Plus,
  RefreshCw,
  Search,
  Store,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCurrency } from "@/hooks/use-currency";
import { useToast } from "@/hooks/use-toast";
import { db, doc, updateDoc } from "@/lib/db";
import { cn } from "@/lib/utils";

const LOW_STOCK_THRESHOLD = 10;
const PAGE_SIZE = 25;

type StockStatus = "all" | "in-stock" | "low-stock" | "out-of-stock" | "unlimited";
type SortBy = "stock-asc" | "stock-desc" | "value-desc" | "name-asc";

interface InventoryProduct {
  id: string;
  name: string;
  sku: string;
  price: number;
  stock: number;
  manageStock: boolean;
  images: string[];
  categories: string[];
  brand: string;
  supplier: string;
  shelfNo: string;
}

function resolveStatus(product: InventoryProduct): {
  key: Exclude<StockStatus, "all">;
  label: string;
} {
  if (!product.manageStock) {
    return { key: "unlimited", label: "Unlimited" };
  }
  if (product.stock <= 0) {
    return { key: "out-of-stock", label: "Out of Stock" };
  }
  if (product.stock < LOW_STOCK_THRESHOLD) {
    return { key: "low-stock", label: "Low Stock" };
  }
  return { key: "in-stock", label: "In Stock" };
}

export default function AdminInventoryPage() {
  const { formatPrice } = useCurrency();
  const { toast } = useToast();

  const [products, setProducts] = useState<InventoryProduct[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<StockStatus>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortBy>("stock-asc");
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  // Exact Stock Edit Dialog
  const [editingProduct, setEditingProduct] = useState<InventoryProduct | null>(null);
  const [editStockInput, setEditStockInput] = useState("");
  const [editManageStock, setEditManageStock] = useState(true);
  const [editShelfNo, setEditShelfNo] = useState("");

  const loadInventory = useCallback(
    async (manual = false) => {
      if (manual) setIsRefreshing(true);
      else setIsLoading(true);
      try {
        const res = await fetch("/api/data/products", { cache: "no-store" });
        const raw = await res.json();
        if (!res.ok) throw new Error(raw?.error || "Failed to load inventory");
        const list = Array.isArray(raw) ? raw : [];
        const normalized: InventoryProduct[] = list.map((p: any) => ({
          id: String(p.id || p._id || ""),
          name: String(p.name || "Untitled Product"),
          sku: String(p.sku || ""),
          price: Math.max(0, Number(p.price || 0)),
          stock: Math.max(0, Math.floor(Number(p.stock ?? 0))),
          manageStock: p.manageStock ?? true,
          images: Array.isArray(p.images) ? p.images : p.image ? [String(p.image)] : [],
          categories: Array.isArray(p.categories) ? p.categories.map((c: any) => String(c)) : [],
          brand: String(p.brand || ""),
          supplier: String(p.supplier || ""),
          shelfNo: String(p.shelfNo || p.shelf || ""),
        }));
        setProducts(normalized);
      } catch (err: any) {
        toast({
          variant: "destructive",
          title: "Inventory Load Error",
          description: err?.message || "Could not load catalog inventory.",
        });
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    void loadInventory(false);
  }, [loadInventory]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      p.categories.forEach((c) => {
        if (c.trim()) set.add(c.trim());
      });
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [products]);

  const stats = useMemo(() => {
    const totalSkus = products.length;
    const totalUnits = products.reduce((sum, p) => sum + (p.manageStock ? p.stock : 0), 0);
    const totalValue = products.reduce(
      (sum, p) => sum + (p.manageStock ? p.stock * p.price : 0),
      0
    );
    const outOfStock = products.filter((p) => p.manageStock && p.stock <= 0).length;
    const lowStock = products.filter(
      (p) => p.manageStock && p.stock > 0 && p.stock < LOW_STOCK_THRESHOLD
    ).length;
    const inStock = products.filter((p) => p.manageStock && p.stock >= LOW_STOCK_THRESHOLD).length;
    const unlimited = products.filter((p) => !p.manageStock).length;

    return { totalSkus, totalUnits, totalValue, outOfStock, lowStock, inStock, unlimited };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const filtered = products.filter((p) => {
      const st = resolveStatus(p).key;
      if (statusFilter !== "all" && st !== statusFilter) return false;
      if (
        categoryFilter !== "all" &&
        !p.categories.some((c) => c.toLowerCase() === categoryFilter.toLowerCase())
      ) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.supplier.toLowerCase().includes(q) ||
        p.shelfNo.toLowerCase().includes(q)
      );
    });

    filtered.sort((a, b) => {
      switch (sortBy) {
        case "stock-asc":
          if (a.manageStock !== b.manageStock) return a.manageStock ? -1 : 1;
          return a.stock - b.stock || a.name.localeCompare(b.name);
        case "stock-desc":
          if (a.manageStock !== b.manageStock) return a.manageStock ? -1 : 1;
          return b.stock - a.stock || a.name.localeCompare(b.name);
        case "value-desc":
          return b.stock * b.price - a.stock * a.price;
        default:
          return a.name.localeCompare(b.name);
      }
    });

    return filtered;
  }, [products, statusFilter, categoryFilter, sortBy, searchTerm]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));

  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, categoryFilter, sortBy, searchTerm]);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredProducts.slice(start, start + PAGE_SIZE);
  }, [filteredProducts, currentPage]);

  const handleSaveStock = async (
    product: InventoryProduct,
    nextStock: number,
    nextManageStock = product.manageStock,
    nextShelfNo = product.shelfNo
  ) => {
    const cleanStock = Math.max(0, Math.floor(Number(nextStock) || 0));
    const cleanShelfNo = String(nextShelfNo || "").trim();
    setSavingId(product.id);
    try {
      await updateDoc(doc(db, "products", product.id), {
        stock: cleanStock,
        manageStock: nextManageStock,
        shelfNo: cleanShelfNo,
        updatedAt: new Date().toISOString(),
      });
      setProducts((prev) =>
        prev.map((p) =>
          p.id === product.id
            ? { ...p, stock: cleanStock, manageStock: nextManageStock, shelfNo: cleanShelfNo }
            : p
        )
      );
      toast({
        title: "Stock Updated",
        description: `${product.name}: ${nextManageStock ? `${cleanStock} unit(s)` : "Unlimited stock"}${cleanShelfNo ? ` • Shelf ${cleanShelfNo}` : ""}`,
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Stock Update Failed",
        description: err?.message || "Could not update product stock.",
      });
    } finally {
      setSavingId(null);
    }
  };

  const openEditDialog = (product: InventoryProduct) => {
    setEditingProduct(product);
    setEditStockInput(String(product.stock));
    setEditManageStock(product.manageStock);
    setEditShelfNo(product.shelfNo || "");
  };

  const submitEditDialog = async () => {
    if (!editingProduct) return;
    await handleSaveStock(
      editingProduct,
      Number(editStockInput || 0),
      editManageStock,
      editShelfNo
    );
    setEditingProduct(null);
  };

  return (
    <div className="space-y-4 pb-10">
      {/* Compact Command Header */}
      <div className="rounded-2xl border border-border/80 bg-card px-4 py-3 sm:px-5 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-600 via-primary to-fuchsia-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <Boxes className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0">
            <h1 className="font-headline text-lg sm:text-xl font-bold tracking-tight text-foreground truncate">
              Inventory &amp; Stock Control
            </h1>
            <p className="text-[11px] sm:text-xs text-muted-foreground truncate">
              Live synced with Storefront Catalog, POS Terminal &amp; Wishlist Restock Alerts.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            asChild
            size="sm"
            className="h-8 rounded-xl text-xs font-semibold gap-1.5 bg-gradient-to-r from-violet-600 to-indigo-600 text-white border-0 shadow-xs hover:opacity-95"
          >
            <Link href="/admin/pos">
              <Store className="h-3.5 w-3.5" />
              POS Terminal
            </Link>
          </Button>
          <Button
            asChild
            size="sm"
            className="h-8 rounded-xl text-xs font-semibold gap-1.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white border-0 shadow-xs hover:opacity-95"
          >
            <Link href="/admin/products">
              <Package className="h-3.5 w-3.5" />
              Manage Products
              <ExternalLink className="h-3 w-3" />
            </Link>
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={isRefreshing || isLoading}
            onClick={() => void loadInventory(true)}
            className="h-8 rounded-xl text-xs font-semibold gap-1.5 bg-gradient-to-r from-sky-500 to-blue-600 text-white border-0 shadow-xs hover:opacity-95"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Compact Gradient KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-violet-300/70 dark:border-violet-800/50 bg-gradient-to-br from-violet-50 via-purple-50/80 to-fuchsia-100/70 dark:from-violet-950/50 dark:via-purple-950/40 dark:to-fuchsia-950/40 px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-xs">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-violet-700 dark:text-violet-300 truncate">
              Total SKUs &amp; Units
            </p>
            {isLoading ? (
              <Skeleton className="h-6 w-24 mt-1" />
            ) : (
              <>
                <p className="text-base sm:text-lg font-black text-violet-900 dark:text-violet-100 mt-0.5 truncate">
                  {stats.totalSkus} SKUs • {stats.totalUnits.toLocaleString()}
                </p>
                <p className="text-[11px] text-violet-700/80 dark:text-violet-300/80 truncate">
                  Value: {formatPrice(stats.totalValue)}
                </p>
              </>
            )}
          </div>
          <span className="h-8 w-8 rounded-lg bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Boxes className="h-4 w-4" />
          </span>
        </div>

        <div className="rounded-xl border border-emerald-300/70 dark:border-emerald-800/50 bg-gradient-to-br from-emerald-50 via-teal-50/80 to-green-100/70 dark:from-emerald-950/50 dark:via-teal-950/40 dark:to-green-950/40 px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-xs">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 truncate">
              In Stock Healthy
            </p>
            {isLoading ? (
              <Skeleton className="h-6 w-20 mt-1" />
            ) : (
              <>
                <p className="text-base sm:text-lg font-black text-emerald-800 dark:text-emerald-200 mt-0.5 truncate">
                  {stats.inStock + stats.unlimited} SKUs
                </p>
                <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 truncate">
                  {stats.unlimited} unlimited stock item(s)
                </p>
              </>
            )}
          </div>
          <span className="h-8 w-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <CheckCircle2 className="h-4 w-4" />
          </span>
        </div>

        <div className="rounded-xl border border-amber-300/70 dark:border-amber-800/50 bg-gradient-to-br from-amber-50 via-orange-50/80 to-yellow-100/70 dark:from-amber-950/50 dark:via-orange-950/40 dark:to-yellow-950/40 px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-xs">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300 truncate">
              Low Stock Alerts
            </p>
            {isLoading ? (
              <Skeleton className="h-6 w-16 mt-1" />
            ) : (
              <>
                <p className="text-base sm:text-lg font-black text-amber-800 dark:text-amber-200 mt-0.5 truncate">
                  {stats.lowStock} SKUs
                </p>
                <p className="text-[11px] text-amber-700/80 dark:text-amber-300/80 truncate">
                  Below {LOW_STOCK_THRESHOLD} units threshold
                </p>
              </>
            )}
          </div>
          <span className="h-8 w-8 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <AlertTriangle className="h-4 w-4" />
          </span>
        </div>

        <div className="rounded-xl border border-rose-300/70 dark:border-rose-800/50 bg-gradient-to-br from-rose-50 via-red-50/80 to-pink-100/70 dark:from-rose-950/50 dark:via-red-950/40 dark:to-pink-950/40 px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-xs">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300 truncate">
              Out of Stock
            </p>
            {isLoading ? (
              <Skeleton className="h-6 w-16 mt-1" />
            ) : (
              <>
                <p className="text-base sm:text-lg font-black text-rose-800 dark:text-rose-200 mt-0.5 truncate">
                  {stats.outOfStock} SKUs
                </p>
                <p className="text-[11px] text-rose-700/80 dark:text-rose-300/80 truncate">
                  Restock required immediately
                </p>
              </>
            )}
          </div>
          <span className="h-8 w-8 rounded-lg bg-gradient-to-br from-rose-500 to-red-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <PackageX className="h-4 w-4" />
          </span>
        </div>
      </div>

      {/* Filter Tabs + Search & Dropdown Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <Tabs value={statusFilter} onValueChange={(v) => setStatusFilter(v as StockStatus)}>
          <TabsList className="h-auto w-fit flex-wrap justify-start gap-1.5 rounded-2xl border border-border/80 bg-card p-1.5 shadow-2xs">
            <TabsTrigger
              value="all"
              className="h-8 rounded-xl px-3 text-xs font-bold border border-violet-200/70 dark:border-violet-800/40 bg-gradient-to-r from-violet-50/90 to-indigo-50/80 dark:from-violet-950/40 dark:to-indigo-950/40 text-violet-800 dark:text-violet-200 data-[state=active]:bg-gradient-to-r data-[state=active]:from-violet-600 data-[state=active]:to-indigo-600 data-[state=active]:text-white data-[state=active]:border-transparent data-[state=active]:shadow-xs"
            >
              All ({stats.totalSkus})
            </TabsTrigger>
            <TabsTrigger
              value="in-stock"
              className="h-8 rounded-xl px-3 text-xs font-bold border border-emerald-200/70 dark:border-emerald-800/40 bg-gradient-to-r from-emerald-50/90 to-teal-50/80 dark:from-emerald-950/40 dark:to-teal-950/40 text-emerald-800 dark:text-emerald-200 data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-500 data-[state=active]:to-teal-600 data-[state=active]:text-white data-[state=active]:border-transparent data-[state=active]:shadow-xs"
            >
              In Stock ({stats.inStock})
            </TabsTrigger>
            <TabsTrigger
              value="low-stock"
              className="h-8 rounded-xl px-3 text-xs font-bold border border-amber-200/70 dark:border-amber-800/40 bg-gradient-to-r from-amber-50/90 to-orange-50/80 dark:from-amber-950/40 dark:to-orange-950/40 text-amber-800 dark:text-amber-200 data-[state=active]:bg-gradient-to-r data-[state=active]:from-amber-500 data-[state=active]:to-orange-600 data-[state=active]:text-white data-[state=active]:border-transparent data-[state=active]:shadow-xs"
            >
              Low Stock ({stats.lowStock})
            </TabsTrigger>
            <TabsTrigger
              value="out-of-stock"
              className="h-8 rounded-xl px-3 text-xs font-bold border border-rose-200/70 dark:border-rose-800/40 bg-gradient-to-r from-rose-50/90 to-red-50/80 dark:from-rose-950/40 dark:to-red-950/40 text-rose-800 dark:text-rose-200 data-[state=active]:bg-gradient-to-r data-[state=active]:from-rose-500 data-[state=active]:to-red-600 data-[state=active]:text-white data-[state=active]:border-transparent data-[state=active]:shadow-xs"
            >
              Out of Stock ({stats.outOfStock})
            </TabsTrigger>
            {stats.unlimited > 0 && (
              <TabsTrigger
                value="unlimited"
                className="h-8 rounded-xl px-3 text-xs font-bold border border-sky-200/70 dark:border-sky-800/40 bg-gradient-to-r from-sky-50/90 to-blue-50/80 dark:from-sky-950/40 dark:to-blue-950/40 text-sky-800 dark:text-sky-200 data-[state=active]:bg-gradient-to-r data-[state=active]:from-sky-500 data-[state=active]:to-blue-600 data-[state=active]:text-white data-[state=active]:border-transparent data-[state=active]:shadow-xs"
              >
                Unlimited ({stats.unlimited})
              </TabsTrigger>
            )}
          </TabsList>
        </Tabs>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative w-full sm:w-60">
            <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search name, SKU, brand, shelf..."
              style={{ paddingLeft: "2.25rem" }}
              className="h-9 rounded-xl text-xs bg-card"
            />
          </div>
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="h-9 w-full sm:w-[165px] rounded-xl text-xs bg-card">
              <SelectValue placeholder="All Categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {categories.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortBy)}>
            <SelectTrigger className="h-9 w-full sm:w-[160px] rounded-xl text-xs bg-card">
              <SelectValue placeholder="Sort Order" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="stock-asc">Lowest Stock First</SelectItem>
              <SelectItem value="stock-desc">Highest Stock First</SelectItem>
              <SelectItem value="value-desc">Highest Value</SelectItem>
              <SelectItem value="name-asc">Product Name A–Z</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Inventory Table Card */}
      <Card className="rounded-2xl border border-border/80 shadow-xs overflow-hidden">
        <CardHeader className="py-3 px-4 sm:px-5 bg-muted/30 border-b border-border/70 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm sm:text-base font-bold">
              Warehouse &amp; Catalog Stock Ledger
            </CardTitle>
            <CardDescription className="text-xs">
              Adjust quantities inline (-1 / +1) or click Edit for exact stock overrides.
            </CardDescription>
          </div>
          <Badge variant="outline" className="font-mono text-xs">
            {filteredProducts.length} matching SKU(s)
          </Badge>
        </CardHeader>

        <CardContent className="p-0 overflow-x-auto">
          {isLoading ? (
            <div className="p-4 space-y-2.5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <Skeleton key={idx} className="h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : paginatedProducts.length === 0 ? (
            <div className="text-center py-14 px-4 space-y-2">
              <Package className="h-9 w-9 text-muted-foreground/50 mx-auto" />
              <p className="text-sm font-semibold text-foreground">No matching inventory items</p>
              <p className="text-xs text-muted-foreground">
                Try clearing your search filter or switching to the All tab.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/20">
                  <TableHead className="w-12 text-center">#</TableHead>
                  <TableHead className="min-w-[240px]">Product</TableHead>
                  <TableHead>SKU &amp; Supplier</TableHead>
                  <TableHead className="text-center whitespace-nowrap">Shelf No</TableHead>
                  <TableHead className="text-right">Price / Value</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                  <TableHead className="text-center min-w-[210px]">Quick Stock Adjust</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedProducts.map((product, idx) => {
                  const sl = (currentPage - 1) * PAGE_SIZE + idx + 1;
                  const status = resolveStatus(product);
                  const isBusy = savingId === product.id;

                  return (
                    <TableRow key={product.id} className="hover:bg-muted/25 transition-colors">
                      <TableCell className="text-center">
                        <span className="inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-md bg-muted text-muted-foreground font-mono text-[11px] font-bold">
                          {sl}
                        </span>
                      </TableCell>

                      <TableCell>
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-11 w-11 rounded-xl border border-border/70 bg-white dark:bg-secondary/30 p-1 shrink-0 flex items-center justify-center overflow-hidden">
                            <Image
                              src={product.images?.[0] || "https://placehold.co/120x120.png"}
                              alt={product.name}
                              width={44}
                              height={44}
                              unoptimized
                              className="h-full w-full object-contain"
                            />
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <p className="font-semibold text-xs sm:text-sm text-foreground line-clamp-1">
                              {product.name}
                            </p>
                            <div className="flex items-center gap-1.5 flex-wrap text-[10px] text-muted-foreground">
                              {product.brand && (
                                <span className="font-semibold text-primary">{product.brand}</span>
                              )}
                              {product.categories[0] && (
                                <span>
                                  {product.brand ? "• " : ""}
                                  {product.categories[0]}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="space-y-0.5">
                          <span className="inline-block font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-muted text-foreground">
                            {product.sku || "NO-SKU"}
                          </span>
                          <p className="text-[11px] text-muted-foreground truncate max-w-[150px]">
                            {product.supplier || "Direct Inventory"}
                          </p>
                        </div>
                      </TableCell>

                      <TableCell className="text-center">
                        <button
                          type="button"
                          onClick={() => openEditDialog(product)}
                          title={product.shelfNo ? `Shelf ${product.shelfNo} (click to edit)` : "Click to assign shelf location"}
                          className={cn(
                            "inline-flex items-center justify-center min-w-[54px] px-2 py-0.5 rounded-md font-mono text-[11px] font-bold transition-colors cursor-pointer",
                            product.shelfNo
                              ? "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25 hover:bg-indigo-500/20"
                              : "bg-muted/60 text-muted-foreground/70 border border-dashed border-border hover:text-foreground hover:border-primary/40"
                          )}
                        >
                          {product.shelfNo || "—"}
                        </button>
                      </TableCell>

                      <TableCell className="text-right">
                        <div className="font-bold text-xs text-primary">
                          {formatPrice(product.price)}
                        </div>
                        <div className="text-[10px] font-mono text-muted-foreground">
                          {product.manageStock
                            ? `Val: ${formatPrice(product.price * product.stock)}`
                            : "Unlimited"}
                        </div>
                      </TableCell>

                      <TableCell className="text-center">
                        <Badge
                          className={cn(
                            "text-[10px] font-bold border-0",
                            status.key === "out-of-stock"
                              ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                              : status.key === "low-stock"
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                : status.key === "unlimited"
                                  ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                                  : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          )}
                        >
                          {status.label}
                        </Badge>
                      </TableCell>

                      <TableCell>
                        <div className="flex items-center justify-center gap-1">
                          {product.manageStock ? (
                            <>
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                disabled={isBusy || product.stock <= 0}
                                onClick={() => void handleSaveStock(product, product.stock - 1)}
                                title="Decrease 1"
                                className="h-7 w-7 rounded-lg"
                              >
                                <Minus className="h-3 w-3" />
                              </Button>
                              <span
                                className={cn(
                                  "min-w-10 text-center font-mono text-xs font-extrabold",
                                  status.key === "out-of-stock"
                                    ? "text-rose-600"
                                    : status.key === "low-stock"
                                      ? "text-amber-600"
                                      : "text-foreground"
                                )}
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin mx-auto" />
                                ) : (
                                  product.stock
                                )}
                              </span>
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                disabled={isBusy}
                                onClick={() => void handleSaveStock(product, product.stock + 1)}
                                title="Add +1"
                                className="h-7 w-7 rounded-lg"
                              >
                                <Plus className="h-3 w-3" />
                              </Button>
                            </>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-sky-600 px-2">
                              <InfinityIcon className="h-4 w-4" /> Unlimited
                            </span>
                          )}
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => openEditDialog(product)}
                            title="Set exact stock quantity"
                            className="h-7 w-7 rounded-lg text-muted-foreground hover:text-primary"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>

        {/* Pagination Footer */}
        {!isLoading && filteredProducts.length > 0 && (
          <div className="px-4 py-3 border-t border-border/70 bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <span className="text-xs text-muted-foreground">
              Showing{" "}
              <strong className="text-foreground">
                {(currentPage - 1) * PAGE_SIZE + 1}
              </strong>
              –
              <strong className="text-foreground">
                {Math.min(currentPage * PAGE_SIZE, filteredProducts.length)}
              </strong>{" "}
              of <strong className="text-foreground">{filteredProducts.length}</strong> SKUs (
              {PAGE_SIZE}/page)
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="h-8 px-3 rounded-lg text-xs font-semibold gap-1 bg-gradient-to-r from-sky-500 to-blue-600 text-white border-0 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </Button>
              <span className="text-xs font-semibold px-2 text-foreground whitespace-nowrap">
                Page {currentPage} / {totalPages}
              </span>
              <Button
                type="button"
                size="sm"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="h-8 px-3 rounded-lg text-xs font-semibold gap-1 bg-gradient-to-r from-sky-500 to-blue-600 text-white border-0 disabled:opacity-40"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Edit Exact Stock Modal */}
      <Dialog open={!!editingProduct} onOpenChange={(open) => !open && setEditingProduct(null)}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Boxes className="h-4.5 w-4.5 text-primary" />
              Update Product Stock
            </DialogTitle>
            <DialogDescription className="truncate">
              {editingProduct?.name}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <div className="flex items-center justify-between rounded-xl border border-border/80 bg-muted/25 p-3">
              <div>
                <Label className="text-xs font-bold">Track Stock Quantity</Label>
                <p className="text-[11px] text-muted-foreground">
                  Turn off for unlimited / digital inventory
                </p>
              </div>
              <Switch checked={editManageStock} onCheckedChange={setEditManageStock} />
            </div>

            {editManageStock && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Available Stock Quantity</Label>
                <Input
                  type="number"
                  min={0}
                  step={1}
                  value={editStockInput}
                  onChange={(e) => setEditStockInput(e.target.value)}
                  className="h-10 rounded-xl font-mono font-bold text-sm"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[0, 10, 25, 50, 100].map((preset) => (
                    <Button
                      key={preset}
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setEditStockInput(String(preset))}
                      className="h-7 px-2.5 rounded-lg text-[11px] font-mono"
                    >
                      Set {preset}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Shelf No / Stock Location</Label>
              <Input
                value={editShelfNo}
                onChange={(e) => setEditShelfNo(e.target.value)}
                placeholder="e.g. A-01, Rack 2-B, Counter"
                className="h-10 rounded-xl font-mono text-sm"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditingProduct(null)}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={savingId === editingProduct?.id}
              onClick={() => void submitEditDialog()}
              className="rounded-xl bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white border-0 gap-1.5"
            >
              {savingId === editingProduct?.id ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              Save Stock
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
