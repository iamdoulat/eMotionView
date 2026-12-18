"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  Barcode as BarcodeIcon,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  Download,
  Filter,
  Layers,
  Loader2,
  Package,
  Printer,
  RefreshCw,
  ScanLine,
  Search,
  Settings2,
  Sparkles,
  Store,
  Tag,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Barcode } from "@/components/admin/barcode";
import { useToast } from "@/hooks/use-toast";
import { useCurrency } from "@/hooks/use-currency";
import { getAuthHeaders } from "@/lib/client-auth";
import { cn } from "@/lib/utils";
import {
  BARCODE_SYMBOLOGIES,
  LABEL_SHEET_PRESETS,
  checkBarcodeFit,
  getLabelPreset,
  labelsPerSheet,
  sheetCount,
  type BarcodeGenerationMode,
  type BarcodeSymbology,
} from "@/lib/barcode";
import { printBarcodeSheet } from "@/lib/barcode-print";

interface BarcodeProduct {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  barcodeSymbology: BarcodeSymbology;
  barcodeSource?: string;
  barcodeGeneratedAt?: string;
  price: number;
  stock: number;
  manageStock: boolean;
  images: string[];
  categories: string[];
  brand: string;
  supplier: string;
  productType: string;
  permalink: string;
}

interface BarcodeSettings {
  symbology: BarcodeSymbology;
  mode: BarcodeGenerationMode;
  prefix: string;
  padding: number;
  randomLength: number;
  autoGenerateOnCreate: boolean;
  labelPreset: string;
  copies: number;
  showName: boolean;
  showPrice: boolean;
  showCodeText: boolean;
  barHeight: number;
}

interface BarcodeStats {
  total: number;
  withBarcode: number;
  missing: number;
  duplicates: number;
  physical: number;
}

type BarcodeFilter = "all" | "missing" | "assigned" | "duplicates";

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

export default function BarcodeStudioPage() {
  const { toast } = useToast();
  const { formatPrice } = useCurrency();

  const [products, setProducts] = useState<BarcodeProduct[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [settings, setSettings] = useState<BarcodeSettings>({
    symbology: "CODE128",
    mode: "sku",
    prefix: "",
    padding: 6,
    randomLength: 8,
    autoGenerateOnCreate: true,
    labelPreset: "a4-3x8",
    copies: 1,
    showName: true,
    showPrice: true,
    showCodeText: true,
    barHeight: 8,
  });
  const [stats, setStats] = useState<BarcodeStats>({
    total: 0,
    withBarcode: 0,
    missing: 0,
    duplicates: 0,
    physical: 0,
  });
  const [duplicateCodes, setDuplicateCodes] = useState<Array<{ barcode: string; count: number }>>([]);
  const [storeName, setStoreName] = useState("Online Store");

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [brandFilter, setBrandFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<BarcodeFilter>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Generation dialog
  const [isGenerateOpen, setIsGenerateOpen] = useState(false);
  const [genMode, setGenMode] = useState<BarcodeGenerationMode>("sku");
  const [genSymbology, setGenSymbology] = useState<BarcodeSymbology>("CODE128");
  const [genPrefix, setGenPrefix] = useState("");
  const [genPadding, setGenPadding] = useState("6");
  const [genRandomLength, setGenRandomLength] = useState("8");
  const [genStartAt, setGenStartAt] = useState("1");
  const [genOverwrite, setGenOverwrite] = useState(false);
  const [genScope, setGenScope] = useState<"selected" | "filtered" | "missing">("selected");

  // Manual barcode dialog
  const [manualProduct, setManualProduct] = useState<BarcodeProduct | null>(null);
  const [manualValue, setManualValue] = useState("");
  const [manualSymbology, setManualSymbology] = useState<BarcodeSymbology>("CODE128");
  const [isSavingManual, setIsSavingManual] = useState(false);

  // Print dialog
  const [isPrintOpen, setIsPrintOpen] = useState(false);
  const [printScope, setPrintScope] = useState<"selected" | "filtered">("selected");
  const [printPreset, setPrintPreset] = useState("a4-3x8");
  const [printCopies, setPrintCopies] = useState("1");
  const [printShowName, setPrintShowName] = useState(true);
  const [printShowPrice, setPrintShowPrice] = useState(true);
  const [printShowCode, setPrintShowCode] = useState(true);
  const [printBarHeight, setPrintBarHeight] = useState("8");

  // Clear confirmation
  const [isClearOpen, setIsClearOpen] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);

  /* ------------------------------------------------------------------ */
  /*  Data loading                                                      */
  /* ------------------------------------------------------------------ */
  const loadWorkspace = useCallback(
    async (manual = false) => {
      if (manual) setIsRefreshing(true);
      else setIsLoading(true);
      try {
        const headers = await getAuthHeaders();
        const res = await fetch("/api/admin/barcodes", { headers, cache: "no-store" });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Failed to load barcode workspace");

        setProducts(Array.isArray(data.products) ? data.products : []);
        setCategories(Array.isArray(data.categories) ? data.categories : []);
        setBrands(Array.isArray(data.brands) ? data.brands : []);
        setDuplicateCodes(Array.isArray(data.duplicates) ? data.duplicates : []);
        if (data.settings) {
          setSettings(data.settings);
          setPrintPreset(data.settings.labelPreset || "a4-3x8");
          setPrintCopies(String(data.settings.copies || 1));
          setPrintShowName(data.settings.showName !== false);
          setPrintShowPrice(data.settings.showPrice !== false);
          setPrintShowCode(data.settings.showCodeText !== false);
          setPrintBarHeight(String(data.settings.barHeight || 8));
        }
        if (data.stats) setStats(data.stats);
        if (data.store?.storeName) setStoreName(data.store.storeName);
      } catch (err: any) {
        toast({
          variant: "destructive",
          title: "Load Error",
          description: err?.message || "Could not load barcode data.",
        });
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    void loadWorkspace(false);
  }, [loadWorkspace]);

  /* ------------------------------------------------------------------ */
  /*  Derived data                                                      */
  /* ------------------------------------------------------------------ */
  const duplicateSet = useMemo(
    () => new Set(duplicateCodes.map((d) => d.barcode.toUpperCase())),
    [duplicateCodes]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== "all" && !p.categories.includes(categoryFilter)) return false;
      if (brandFilter !== "all" && p.brand !== brandFilter) return false;

      if (statusFilter === "missing" && p.barcode) return false;
      if (statusFilter === "assigned" && !p.barcode) return false;
      if (statusFilter === "duplicates" && !duplicateSet.has(p.barcode.toUpperCase())) return false;

      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q)
      );
    });
  }, [products, searchQuery, categoryFilter, brandFilter, statusFilter, duplicateSet]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = filteredProducts.length === 0 ? 0 : (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, filteredProducts.length);
  const paginatedProducts = useMemo(
    () => filteredProducts.slice(startIndex, endIndex),
    [filteredProducts, startIndex, endIndex]
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, categoryFilter, brandFilter, statusFilter, pageSize]);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  const selectedProducts = useMemo(
    () => products.filter((p) => selectedIds.has(p.id)),
    [products, selectedIds]
  );

  const pageAllSelected =
    paginatedProducts.length > 0 && paginatedProducts.every((p) => selectedIds.has(p.id));

  const toggleSelectAllOnPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (pageAllSelected) {
        paginatedProducts.forEach((p) => next.delete(p.id));
      } else {
        paginatedProducts.forEach((p) => next.add(p.id));
      }
      return next;
    });
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelectedIds(new Set(filteredProducts.map((p) => p.id)));
    toast({
      title: "Selection Updated",
      description: `${filteredProducts.length} product(s) selected from the current filter.`,
    });
  };

  /* ------------------------------------------------------------------ */
  /*  Actions                                                           */
  /* ------------------------------------------------------------------ */
  const openGenerateDialog = (scope: "selected" | "filtered" | "missing") => {
    setGenScope(scope);
    setGenMode(settings.mode);
    setGenSymbology(settings.symbology);
    setGenPrefix(settings.prefix || "");
    setGenPadding(String(settings.padding || 6));
    setGenRandomLength(String(settings.randomLength || 8));
    setGenStartAt("1");
    setGenOverwrite(false);
    setIsGenerateOpen(true);
  };

  const resolveScopeIds = (scope: "selected" | "filtered" | "missing"): string[] => {
    if (scope === "selected") return Array.from(selectedIds);
    if (scope === "missing") return products.filter((p) => !p.barcode).map((p) => p.id);
    return filteredProducts.map((p) => p.id);
  };

  const handleGenerate = async () => {
    const ids = resolveScopeIds(genScope);
    if (ids.length === 0) {
      toast({
        variant: "destructive",
        title: "Nothing to Generate",
        description:
          genScope === "selected"
            ? "Select at least one product from the table first."
            : "No products match the current scope.",
      });
      return;
    }

    setIsGenerating(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/admin/barcodes", {
        method: "POST",
        headers,
        body: JSON.stringify({
          action: "generate",
          productIds: ids,
          mode: genMode,
          symbology: genSymbology,
          prefix: genPrefix,
          padding: Number(genPadding) || 6,
          randomLength: Number(genRandomLength) || 8,
          startAt: Number(genStartAt) || 1,
          overwrite: genOverwrite,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Barcode generation failed");

      toast({
        title: `Generated ${data.generated} Barcode${data.generated === 1 ? "" : "s"}`,
        description:
          data.skipped > 0
            ? `${data.skipped} product(s) skipped because they already had a barcode.`
            : "All selected products now have scannable barcodes.",
      });

      setIsGenerateOpen(false);
      await loadWorkspace(true);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Generation Failed",
        description: err?.message || "Could not generate barcodes.",
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleManualSave = async () => {
    if (!manualProduct) return;
    const value = manualValue.trim();
    if (!value) {
      toast({ variant: "destructive", title: "Barcode Required", description: "Enter a barcode value." });
      return;
    }
    setIsSavingManual(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/admin/barcodes", {
        method: "POST",
        headers,
        body: JSON.stringify({
          action: "assign",
          productId: manualProduct.id,
          barcode: value,
          symbology: manualSymbology,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Could not save barcode");

      toast({
        title: "Barcode Saved",
        description: `${data.barcode} is now assigned to ${manualProduct.name}.`,
      });
      setManualProduct(null);
      setManualValue("");
      await loadWorkspace(true);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Save Failed",
        description: err?.message || "Could not save the barcode.",
      });
    } finally {
      setIsSavingManual(false);
    }
  };

  const handleClearBarcodes = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/admin/barcodes", {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "clear", productIds: ids }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Could not clear barcodes");
      toast({
        title: "Barcodes Cleared",
        description: `${data.cleared} product(s) no longer have a barcode.`,
      });
      setIsClearOpen(false);
      setSelectedIds(new Set());
      await loadWorkspace(true);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Clear Failed",
        description: err?.message || "Could not clear barcodes.",
      });
    }
  };

  const handleSaveSettings = async () => {
    setIsSavingSettings(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/admin/barcodes", {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "settings", settings }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Could not save settings");
      setSettings(data.settings);
      toast({ title: "Settings Saved", description: "Barcode defaults updated for the whole store." });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Save Failed",
        description: err?.message || "Could not save barcode settings.",
      });
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handlePrint = () => {
    const source = printScope === "selected" ? selectedProducts : filteredProducts;
    const printable = source.filter((p) => p.barcode);
    if (printable.length === 0) {
      toast({
        variant: "destructive",
        title: "Nothing to Print",
        description:
          source.length === 0
            ? "Select products or adjust the filter first."
            : "None of the selected products have a barcode yet. Generate barcodes first.",
      });
      return;
    }

    const preset = getLabelPreset(printPreset);
    const copies = Math.min(50, Math.max(1, Number(printCopies) || 1));
    const totalLabels = printable.length * copies;
    if (totalLabels > 2000) {
      toast({
        variant: "destructive",
        title: "Too Many Labels",
        description: `This would print ${totalLabels} labels. Reduce copies or narrow the selection (max 2000).`,
      });
      return;
    }

    const ok = printBarcodeSheet({
      items: printable.map((p) => ({
        value: p.barcode,
        name: p.name,
        subtitle: p.sku,
        price: formatPrice(p.price),
        symbology: p.barcodeSymbology || "CODE128",
      })),
      presetId: printPreset,
      copies,
      storeName,
      showHeader: true,
      showName: printShowName,
      showPrice: printShowPrice,
      showCodeText: printShowCode,
      barHeight: Number(printBarHeight) || 8,
      title: "Barcode Labels",
    });

    if (!ok) {
      toast({
        variant: "destructive",
        title: "Popup Blocked",
        description: "Allow popups for this site to open the label print sheet.",
      });
      return;
    }

    setIsPrintOpen(false);
    toast({
      title: "Print Sheet Ready",
      description: `${totalLabels} label(s) across ${sheetCount(totalLabels, preset)} sheet(s) (${labelsPerSheet(preset)} per sheet).`,
    });
  };

  const handleExportCsv = () => {
    const rows = (printScope === "selected" && selectedProducts.length > 0
      ? selectedProducts
      : filteredProducts
    ).filter((p) => p.barcode);
    if (rows.length === 0) {
      toast({
        variant: "destructive",
        title: "Nothing to Export",
        description: "No barcoded products in the current scope.",
      });
      return;
    }
    const escape = (v: unknown) => {
      const s = String(v ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [
      ["Product Name", "SKU", "Barcode", "Symbology", "Brand", "Category", "Price", "Stock"].join(","),
      ...rows.map((p) =>
        [
          escape(p.name),
          escape(p.sku),
          escape(p.barcode),
          escape(p.barcodeSymbology),
          escape(p.brand),
          escape(p.categories.join(" | ")),
          p.price,
          p.stock,
        ].join(",")
      ),
    ].join("\n");

    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `barcodes-${new Date().toISOString().split("T")[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast({ title: "Export Ready", description: `${rows.length} barcode(s) exported to CSV.` });
  };

  const copyToClipboard = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast({ title: "Copied", description: `${value} copied to clipboard.` });
    } catch {
      toast({ variant: "destructive", title: "Copy Failed", description: "Clipboard access was blocked." });
    }
  };

  const previewProduct = selectedProducts[0] || filteredProducts[0] || null;

  /* ------------------------------------------------------------------ */
  /*  Render                                                            */
  /* ------------------------------------------------------------------ */
  return (
    <div className="space-y-5">
      {/* Header */}
      <Card className="border border-border/80 shadow-sm">
        <CardHeader className="pb-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold shrink-0">
                  <BarcodeIcon className="h-4 w-4" />
                </div>
                <CardTitle className="text-xl font-bold tracking-tight">Barcode Studio</CardTitle>
                <Badge
                  variant="outline"
                  className="text-[10px] font-semibold px-2 py-0.5 bg-primary/5 text-primary border-primary/20"
                >
                  POS Ready
                </Badge>
              </div>
              <CardDescription className="text-xs sm:text-sm">
                Generate, assign, print and scan product barcodes. Bulk generate by category, brand or the whole catalog.
              </CardDescription>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void loadWorkspace(true)}
                disabled={isRefreshing}
                className="h-9 text-xs font-semibold gap-1.5 cursor-pointer rounded-xl border-border/80 hover:bg-muted/60"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")} />
                Sync
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setPrintScope(selectedIds.size > 0 ? "selected" : "filtered");
                  setIsPrintOpen(true);
                }}
                className="h-9 text-xs font-semibold gap-1.5 cursor-pointer rounded-xl border-border/80 hover:bg-muted/60"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Labels
              </Button>
              <Button
                size="sm"
                onClick={() => openGenerateDialog(selectedIds.size > 0 ? "selected" : "missing")}
                className="h-9 text-xs font-bold gap-1.5 cursor-pointer rounded-xl border-0 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white shadow-md shadow-primary/25 hover:opacity-95"
              >
                <Wand2 className="h-3.5 w-3.5" />
                Generate Barcodes
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-0">
          {/* Stat strip */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border bg-secondary/40 shadow-2xs">
              <span className="text-[11px] text-muted-foreground font-medium">Products</span>
              <strong className="text-foreground font-bold font-mono text-xs">{stats.total}</strong>
            </div>
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-emerald-500/30 bg-emerald-50/60 dark:bg-emerald-950/30 shadow-2xs">
              <span className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 inline-block" />
                Barcoded
              </span>
              <strong className="font-bold font-mono text-xs text-emerald-700 dark:text-emerald-300">
                {stats.withBarcode}
              </strong>
            </div>
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-amber-500/30 bg-amber-50/60 dark:bg-amber-950/30 shadow-2xs">
              <span className="text-[11px] font-medium text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500 inline-block" />
                Missing
              </span>
              <strong className="font-bold font-mono text-xs text-amber-700 dark:text-amber-300">
                {stats.missing}
              </strong>
            </div>
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-rose-500/30 bg-rose-50/60 dark:bg-rose-950/30 shadow-2xs">
              <span className="text-[11px] font-medium text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500 inline-block" />
                Duplicates
              </span>
              <strong className="font-bold font-mono text-xs text-rose-700 dark:text-rose-300">
                {stats.duplicates}
              </strong>
            </div>
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border bg-secondary/40 shadow-2xs col-span-2 lg:col-span-1">
              <span className="text-[11px] text-muted-foreground font-medium">Selected</span>
              <strong className="text-primary font-bold font-mono text-xs">{selectedIds.size}</strong>
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="catalog" className="space-y-4">
        <TabsList className="grid grid-cols-3 w-full max-w-md h-auto p-1.5 bg-muted/40 border border-border/60 rounded-2xl gap-1.5">
          <TabsTrigger
            value="catalog"
            className="py-2 text-xs font-semibold rounded-xl gap-1.5 cursor-pointer border border-border/80 bg-card text-foreground/80 transition-all hover:bg-muted/60 data-[state=active]:bg-gradient-to-r data-[state=active]:from-violet-600 data-[state=active]:via-primary data-[state=active]:to-fuchsia-600 data-[state=active]:text-white data-[state=active]:border-transparent data-[state=active]:shadow-md data-[state=active]:shadow-primary/25"
          >
            <Package className="h-3.5 w-3.5" /> Catalog
          </TabsTrigger>
          <TabsTrigger
            value="print"
            className="py-2 text-xs font-semibold rounded-xl gap-1.5 cursor-pointer border border-border/80 bg-card text-foreground/80 transition-all hover:bg-muted/60 data-[state=active]:bg-gradient-to-r data-[state=active]:from-violet-600 data-[state=active]:via-primary data-[state=active]:to-fuchsia-600 data-[state=active]:text-white data-[state=active]:border-transparent data-[state=active]:shadow-md data-[state=active]:shadow-primary/25"
          >
            <Printer className="h-3.5 w-3.5" /> Print &amp; Labels
          </TabsTrigger>
          <TabsTrigger
            value="settings"
            className="py-2 text-xs font-semibold rounded-xl gap-1.5 cursor-pointer border border-border/80 bg-card text-foreground/80 transition-all hover:bg-muted/60 data-[state=active]:bg-gradient-to-r data-[state=active]:from-violet-600 data-[state=active]:via-primary data-[state=active]:to-fuchsia-600 data-[state=active]:text-white data-[state=active]:border-transparent data-[state=active]:shadow-md data-[state=active]:shadow-primary/25"
          >
            <Settings2 className="h-3.5 w-3.5" /> Defaults
          </TabsTrigger>
        </TabsList>

        {/* ============================ CATALOG ============================ */}
        <TabsContent value="catalog" className="space-y-4 mt-0">
          <Card className="border border-border/80 shadow-sm">
            <CardContent className="p-3 space-y-3">
              {/* Filters */}
              <div className="flex flex-col xl:flex-row xl:items-center gap-2.5">
                <div className="relative flex-1 min-w-0">
                  <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    ref={searchRef}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by product name, SKU or barcode…"
                    style={{ paddingLeft: "2.25rem", paddingRight: searchQuery ? "2rem" : undefined }}
                    className="h-10 rounded-xl"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 shrink-0">
                  <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                    <SelectTrigger className="h-10 rounded-xl text-xs font-medium">
                      <SelectValue placeholder="All Categories" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Categories</SelectItem>
                      {categories.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={brandFilter} onValueChange={setBrandFilter}>
                    <SelectTrigger className="h-10 rounded-xl text-xs font-medium">
                      <SelectValue placeholder="All Brands" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Brands</SelectItem>
                      {brands.map((b) => (
                        <SelectItem key={b} value={b}>
                          {b}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as BarcodeFilter)}>
                    <SelectTrigger className="h-10 rounded-xl text-xs font-medium">
                      <SelectValue placeholder="All Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="missing">Missing Barcode</SelectItem>
                      <SelectItem value="assigned">Has Barcode</SelectItem>
                      <SelectItem value="duplicates">Duplicate Codes</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Bulk action bar */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-muted/30 px-3 py-2">
                <span className="text-[11px] font-semibold text-muted-foreground">
                  {filteredProducts.length} matching · {selectedIds.size} selected
                </span>
                <Separator orientation="vertical" className="h-4 hidden sm:block" />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={selectAllFiltered}
                  disabled={filteredProducts.length === 0}
                  className="h-7 px-2 text-[11px] font-semibold gap-1 cursor-pointer"
                >
                  <Check className="h-3 w-3" /> Select all filtered
                </Button>
                {selectedIds.size > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedIds(new Set())}
                    className="h-7 px-2 text-[11px] font-semibold gap-1 text-muted-foreground cursor-pointer"
                  >
                    <X className="h-3 w-3" /> Clear selection
                  </Button>
                )}
                <div className="flex-1" />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openGenerateDialog("missing")}
                  disabled={stats.missing === 0}
                  className="h-7 px-2.5 text-[11px] font-semibold gap-1 cursor-pointer rounded-lg border-violet-500/40 bg-violet-500/5 text-violet-700 dark:text-violet-300 hover:bg-violet-500/10 hover:text-violet-800 dark:hover:text-violet-200"
                >
                  <Sparkles className="h-3 w-3" />
                  Fill all missing ({stats.missing})
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openGenerateDialog("filtered")}
                  disabled={filteredProducts.length === 0}
                  className="h-7 px-2.5 text-[11px] font-semibold gap-1 cursor-pointer rounded-lg border-primary/40 bg-primary/5 text-primary hover:bg-primary/10"
                >
                  <Filter className="h-3 w-3" />
                  Generate for filter ({filteredProducts.length})
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setPrintScope(selectedIds.size > 0 ? "selected" : "filtered");
                    setIsPrintOpen(true);
                  }}
                  disabled={filteredProducts.length === 0}
                  className="h-7 px-2.5 text-[11px] font-semibold gap-1 cursor-pointer rounded-lg border-border/80 hover:bg-muted/60"
                >
                  <Printer className="h-3 w-3" />
                  Print
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleExportCsv}
                  disabled={filteredProducts.length === 0}
                  className="h-7 px-2.5 text-[11px] font-semibold gap-1 cursor-pointer rounded-lg border-border/80 hover:bg-muted/60"
                >
                  <Download className="h-3 w-3" />
                  CSV
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsClearOpen(true)}
                  disabled={selectedIds.size === 0}
                  className="h-7 px-2.5 text-[11px] font-semibold gap-1 cursor-pointer rounded-lg border-destructive/40 bg-destructive/5 text-destructive hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear
                </Button>
              </div>

              {/* Table */}
              <div className="rounded-xl border overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40">
                      <TableHead className="w-10">
                        <Checkbox
                          checked={pageAllSelected}
                          onCheckedChange={toggleSelectAllOnPage}
                          aria-label="Select all products on this page"
                        />
                      </TableHead>
                      <TableHead className="hidden sm:table-cell w-[64px]">
                        <span className="sr-only">Image</span>
                      </TableHead>
                      <TableHead>Product</TableHead>
                      <TableHead className="hidden md:table-cell">Brand / Category</TableHead>
                      <TableHead>Barcode</TableHead>
                      <TableHead className="hidden lg:table-cell">Price</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {isLoading ? (
                      Array.from({ length: 6 }).map((_, i) => (
                        <TableRow key={i}>
                          <TableCell colSpan={7}>
                            <Skeleton className="h-9 w-full" />
                          </TableCell>
                        </TableRow>
                      ))
                    ) : paginatedProducts.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="h-32 text-center">
                          <div className="flex flex-col items-center gap-2 text-muted-foreground">
                            <BarcodeIcon className="h-7 w-7 opacity-50" />
                            <p className="text-sm font-medium">No products match your filters</p>
                            <p className="text-xs">Try clearing the search or switching the status filter.</p>
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedProducts.map((product) => {
                        const isSelected = selectedIds.has(product.id);
                        const isDuplicate =
                          product.barcode && duplicateSet.has(product.barcode.toUpperCase());
                        return (
                          <TableRow
                            key={product.id}
                            data-state={isSelected ? "selected" : undefined}
                            className={cn(isSelected && "bg-primary/5")}
                          >
                            <TableCell>
                              <Checkbox
                                checked={isSelected}
                                onCheckedChange={() => toggleSelect(product.id)}
                                aria-label={`Select ${product.name}`}
                              />
                            </TableCell>
                            <TableCell className="hidden sm:table-cell">
                              <Image
                                alt={product.name}
                                src={product.images[0] || "https://placehold.co/64x64.png"}
                                width={40}
                                height={40}
                                unoptimized
                                className="h-10 w-10 rounded-md object-cover border"
                              />
                            </TableCell>
                            <TableCell className="min-w-[180px]">
                              <p className="text-sm font-semibold text-foreground line-clamp-1">{product.name}</p>
                              <p className="text-[11px] font-mono text-muted-foreground">
                                {product.sku || "No SKU"}
                              </p>
                            </TableCell>
                            <TableCell className="hidden md:table-cell">
                              <div className="flex flex-wrap gap-1 max-w-[220px]">
                                {product.brand && (
                                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                                    {product.brand}
                                  </Badge>
                                )}
                                {product.categories.slice(0, 2).map((c) => (
                                  <Badge key={c} variant="outline" className="text-[10px] px-1.5 py-0">
                                    {c}
                                  </Badge>
                                ))}
                                {product.categories.length > 2 && (
                                  <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                                    +{product.categories.length - 2}
                                  </Badge>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              {product.barcode ? (
                                <div className="space-y-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-mono text-xs font-semibold text-foreground">
                                      {product.barcode}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => void copyToClipboard(product.barcode)}
                                      title="Copy barcode"
                                      aria-label="Copy barcode"
                                      className="text-muted-foreground hover:text-primary"
                                    >
                                      <Copy className="h-3 w-3" />
                                    </button>
                                  </div>
                                  <div className="flex items-center gap-1 flex-wrap">
                                    <Badge
                                      variant="outline"
                                      className="text-[9px] px-1.5 py-0 font-mono uppercase"
                                    >
                                      {product.barcodeSymbology}
                                    </Badge>
                                    {isDuplicate && (
                                      <Badge
                                        variant="destructive"
                                        className="text-[9px] px-1.5 py-0 gap-0.5"
                                      >
                                        <AlertTriangle className="h-2.5 w-2.5" /> Duplicate
                                      </Badge>
                                    )}
                                  </div>
                                </div>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="text-[10px] border-amber-500/40 text-amber-700 dark:text-amber-400 bg-amber-50/60 dark:bg-amber-950/30"
                                >
                                  Missing
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell className="hidden lg:table-cell text-xs font-medium">
                              {formatPrice(product.price)}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  title="Set barcode manually"
                                  aria-label="Set barcode manually"
                                  onClick={() => {
                                    setManualProduct(product);
                                    setManualValue(product.barcode || "");
                                    setManualSymbology(product.barcodeSymbology || "CODE128");
                                  }}
                                  className="h-7 w-7 cursor-pointer"
                                >
                                  <ScanLine className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  title="Print label"
                                  aria-label="Print label"
                                  disabled={!product.barcode}
                                  onClick={() => {
                                    setSelectedIds(new Set([product.id]));
                                    setPrintScope("selected");
                                    setIsPrintOpen(true);
                                  }}
                                  className="h-7 w-7 cursor-pointer"
                                >
                                  <Printer className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Pagination */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  <span>
                    Showing <strong className="text-foreground">{filteredProducts.length === 0 ? 0 : startIndex + 1}</strong>
                    –<strong className="text-foreground">{endIndex}</strong> of{" "}
                    <strong className="text-foreground">{filteredProducts.length}</strong>
                  </span>
                  <div className="flex items-center gap-1.5 pl-3 border-l border-border/60">
                    <span className="text-[11px]">Rows:</span>
                    <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v) || 20)}>
                      <SelectTrigger className="h-7 w-[72px] text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent side="top">
                        {PAGE_SIZE_OPTIONS.map((n) => (
                          <SelectItem key={n} value={String(n)}>
                            {n}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8 rounded-lg cursor-pointer disabled:opacity-40"
                    onClick={() => setCurrentPage(1)}
                    disabled={safePage === 1}
                    title="First page"
                  >
                    <ChevronsLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 px-2.5 text-xs rounded-lg gap-1 cursor-pointer disabled:opacity-40"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={safePage === 1}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Prev
                  </Button>
                  <span className="px-2 text-xs font-semibold tabular-nums">
                    {safePage} / {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 px-2.5 text-xs rounded-lg gap-1 cursor-pointer disabled:opacity-40"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage === totalPages}
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8 rounded-lg cursor-pointer disabled:opacity-40"
                    onClick={() => setCurrentPage(totalPages)}
                    disabled={safePage === totalPages}
                    title="Last page"
                  >
                    <ChevronsRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ============================ PRINT ============================ */}
        <TabsContent value="print" className="mt-0">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="lg:col-span-2 border border-border/80 shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <Printer className="h-4 w-4 text-primary" /> Label Sheet Setup
                </CardTitle>
                <CardDescription className="text-xs">
                  Choose the sheet format, copies and what appears on each label.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="space-y-2">
                  <Label className="text-xs font-bold">1. Label Format</Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {LABEL_SHEET_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setPrintPreset(preset.id)}
                        className={cn(
                          "text-left p-3 rounded-xl border-2 transition-all cursor-pointer",
                          printPreset === preset.id
                            ? "border-transparent bg-gradient-to-br from-violet-600 via-primary to-fuchsia-600 text-white shadow-md shadow-primary/25"
                            : "border-border hover:border-primary/40 bg-card"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={cn(
                              "text-xs font-bold",
                              printPreset === preset.id ? "text-white" : "text-foreground"
                            )}
                          >
                            {preset.name}
                          </span>
                          {printPreset === preset.id && <Check className="h-3.5 w-3.5 text-white shrink-0" />}
                        </div>
                        <p
                          className={cn(
                            "text-[11px] mt-0.5",
                            printPreset === preset.id ? "text-white/80" : "text-muted-foreground"
                          )}
                        >
                          {preset.label.width} × {preset.label.height} mm · {labelsPerSheet(preset)} per sheet
                        </p>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Scope</Label>
                    <Select value={printScope} onValueChange={(v) => setPrintScope(v as "selected" | "filtered")}>
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="selected">Selected ({selectedIds.size})</SelectItem>
                        <SelectItem value="filtered">Filtered ({filteredProducts.length})</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Copies each</Label>
                    <Input
                      type="number"
                      min={1}
                      max={50}
                      value={printCopies}
                      onChange={(e) => setPrintCopies(e.target.value)}
                      className="h-9 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Bar height (mm)</Label>
                    <Input
                      type="number"
                      min={6}
                      max={20}
                      value={printBarHeight}
                      onChange={(e) => setPrintBarHeight(e.target.value)}
                      className="h-9 text-xs font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Labels</Label>
                    <div className="h-9 rounded-md border bg-muted/40 flex items-center px-2.5 text-xs font-mono font-bold text-foreground">
                      {(printScope === "selected" ? selectedProducts : filteredProducts).filter((p) => p.barcode).length *
                        Math.max(1, Number(printCopies) || 1)}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-bold">2. Label Content</Label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { key: "name", label: "Product name", value: printShowName, set: setPrintShowName },
                      { key: "price", label: "Price", value: printShowPrice, set: setPrintShowPrice },
                      { key: "code", label: "Barcode text", value: printShowCode, set: setPrintShowCode },
                    ].map((opt) => (
                      <label
                        key={opt.key}
                        className="flex items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 cursor-pointer"
                      >
                        <span className="text-xs font-medium">{opt.label}</span>
                        <Switch checked={opt.value} onCheckedChange={opt.set} />
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    onClick={handlePrint}
                    className="h-9 text-xs font-bold gap-1.5 cursor-pointer rounded-xl border-0 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white shadow-md shadow-primary/25 hover:opacity-95"
                  >
                    <Printer className="h-3.5 w-3.5" /> Open Print Sheet
                  </Button>
                  <Button
                    variant="outline"
                    onClick={handleExportCsv}
                    className="h-9 text-xs font-semibold gap-1.5 cursor-pointer rounded-xl border-border/80 hover:bg-muted/60"
                  >
                    <Download className="h-3.5 w-3.5" /> Export CSV
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSettings((prev) => ({
                        ...prev,
                        labelPreset: printPreset,
                        copies: Math.max(1, Number(printCopies) || 1),
                        showName: printShowName,
                        showPrice: printShowPrice,
                        showCodeText: printShowCode,
                        barHeight: Math.max(6, Number(printBarHeight) || 8),
                      }));
                      toast({
                        title: "Applied to Defaults",
                        description: "Press Save in the Defaults tab to persist these print settings.",
                      });
                    }}
                    className="h-9 text-xs font-semibold gap-1.5 cursor-pointer rounded-xl border-border/80 hover:bg-muted/60"
                  >
                    <Check className="h-3.5 w-3.5" /> Use as default
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Live label preview */}
            <Card className="border border-border/80 shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <Layers className="h-4 w-4 text-primary" /> Live Preview
                </CardTitle>
                <CardDescription className="text-xs">
                  {previewProduct ? previewProduct.name : "Select a product to preview"}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="rounded-xl border-2 border-dashed bg-muted/20 p-4 flex items-center justify-center min-h-[150px]">
                  {previewProduct?.barcode ? (
                    <div
                      className="bg-white rounded-lg border shadow-2xs px-3 py-2.5 w-full flex flex-col items-center gap-1"
                      style={{
                        maxWidth: `${Math.min(280, Math.max(150, getLabelPreset(printPreset).label.width * 3.2))}px`,
                        aspectRatio: `${getLabelPreset(printPreset).label.width} / ${getLabelPreset(printPreset).label.height}`,
                      }}
                    >
                      {printShowName && (
                        <p className="text-[10px] font-bold text-center leading-tight line-clamp-2 text-black">
                          {previewProduct.name}
                        </p>
                      )}
                      <Barcode
                        value={previewProduct.barcode}
                        symbology={previewProduct.barcodeSymbology || "CODE128"}
                        width={220}
                        height={Math.max(30, (Number(printBarHeight) || 8) * 4)}
                        showText={printShowCode}
                        textSize={9}
                        className="max-h-full"
                      />
                      <div className="flex items-center justify-between w-full text-[9px] text-black">
                        <span className="font-mono truncate">{previewProduct.sku}</span>
                        {printShowPrice && (
                          <span className="font-extrabold whitespace-nowrap">{formatPrice(previewProduct.price)}</span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="text-center space-y-1.5 text-muted-foreground">
                      <BarcodeIcon className="h-8 w-8 mx-auto opacity-40" />
                      <p className="text-xs font-medium">
                        {previewProduct ? "This product has no barcode yet" : "No product selected"}
                      </p>
                      <p className="text-[11px]">Generate a barcode to preview the printed label.</p>
                    </div>
                  )}
                </div>

                <div className="rounded-lg border bg-card p-3 space-y-1.5 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Format</span>
                    <span className="font-semibold">{getLabelPreset(printPreset).name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Per sheet</span>
                    <span className="font-semibold">{labelsPerSheet(getLabelPreset(printPreset))}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Sheets needed</span>
                    <span className="font-semibold">
                      {sheetCount(
                        (printScope === "selected" ? selectedProducts : filteredProducts).filter((p) => p.barcode)
                          .length * Math.max(1, Number(printCopies) || 1),
                        getLabelPreset(printPreset)
                      )}
                    </span>
                  </div>
                </div>

                {/* Scannability warning for long codes on narrow labels */}
                {(() => {
                  if (!previewProduct?.barcode) return null;
                  const preset = getLabelPreset(printPreset);
                  const available = Math.max(8, preset.label.width - 3);
                  const fit = checkBarcodeFit(
                    previewProduct.barcode,
                    previewProduct.barcodeSymbology || "CODE128",
                    available
                  );
                  if (fit.scannable || fit.totalModules === 0) return null;
                  return (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-50/60 dark:bg-amber-950/25 p-3 space-y-1">
                      <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> May not scan reliably
                      </p>
                      <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                        This code needs a label at least <strong>{fit.minWidthMm} mm</strong> wide (current label gives{" "}
                        {fit.moduleMm.toFixed(3)} mm per bar). Pick a wider format or shorten the barcode value.
                      </p>
                    </div>
                  );
                })()}

                <div className="rounded-lg border border-blue-500/25 bg-blue-50/50 dark:bg-blue-950/20 p-3 space-y-1">
                  <p className="text-[11px] font-bold text-blue-800 dark:text-blue-300 flex items-center gap-1.5">
                    <Store className="h-3.5 w-3.5" /> POS Terminal
                  </p>
                  <p className="text-[11px] text-blue-800/80 dark:text-blue-300/80">
                    Every generated barcode is instantly scannable at the POS terminal. Scan into the search box and press
                    Enter to add the product to the register.
                  </p>
                  <Button asChild variant="link" className="h-auto p-0 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                    <Link href="/admin/pos">Open POS Terminal →</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* ============================ SETTINGS ============================ */}
        <TabsContent value="settings" className="mt-0">
          <Card className="border border-border/80 shadow-sm max-w-4xl">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <Settings2 className="h-4 w-4 text-primary" /> Store Barcode Defaults
              </CardTitle>
              <CardDescription className="text-xs">
                These defaults are used when generating barcodes in bulk and when printing label sheets.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Default Symbology</Label>
                  <Select
                    value={settings.symbology}
                    onValueChange={(v) => setSettings((p) => ({ ...p, symbology: v as BarcodeSymbology }))}
                  >
                    <SelectTrigger className="h-10 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {BARCODE_SYMBOLOGIES.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          <div className="flex flex-col">
                            <span className="font-semibold">{s.label}</span>
                            <span className="text-[10px] text-muted-foreground">{s.description}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Default Generation Mode</Label>
                  <Select
                    value={settings.mode}
                    onValueChange={(v) => setSettings((p) => ({ ...p, mode: v as BarcodeGenerationMode }))}
                  >
                    <SelectTrigger className="h-10 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="sku">From SKU (readable)</SelectItem>
                      <SelectItem value="sequential">Sequential counter</SelectItem>
                      <SelectItem value="random">Random digits</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Prefix</Label>
                  <Input
                    value={settings.prefix}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, prefix: e.target.value.replace(/[^A-Za-z0-9-]/g, "").slice(0, 12) }))
                    }
                    placeholder="e.g. EMV"
                    className="h-10 text-xs font-mono uppercase"
                  />
                  <p className="text-[11px] text-muted-foreground">Prepended to sequential and random barcodes.</p>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Sequential Padding</Label>
                  <Input
                    type="number"
                    min={1}
                    max={10}
                    value={settings.padding}
                    onChange={(e) => setSettings((p) => ({ ...p, padding: Number(e.target.value) || 6 }))}
                    className="h-10 text-xs font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Random Digits</Label>
                  <Input
                    type="number"
                    min={4}
                    max={11}
                    value={settings.randomLength}
                    onChange={(e) => setSettings((p) => ({ ...p, randomLength: Number(e.target.value) || 8 }))}
                    className="h-10 text-xs font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Default Label Sheet</Label>
                  <Select
                    value={settings.labelPreset}
                    onValueChange={(v) => setSettings((p) => ({ ...p, labelPreset: v }))}
                  >
                    <SelectTrigger className="h-10 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LABEL_SHEET_PRESETS.map((preset) => (
                        <SelectItem key={preset.id} value={preset.id}>
                          {preset.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Separator />

              <div className="flex items-center justify-between gap-4 rounded-xl border bg-muted/30 p-3.5">
                <div className="space-y-0.5 min-w-0">
                  <Label className="text-sm font-semibold">Auto-generate on product create</Label>
                  <p className="text-xs text-muted-foreground">
                    New products without a barcode get one automatically from their SKU.
                  </p>
                </div>
                <Switch
                  checked={settings.autoGenerateOnCreate}
                  onCheckedChange={(v) => setSettings((p) => ({ ...p, autoGenerateOnCreate: v }))}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { label: "Print product name", value: settings.showName, key: "showName" as const },
                  { label: "Print price", value: settings.showPrice, key: "showPrice" as const },
                  { label: "Print barcode text", value: settings.showCodeText, key: "showCodeText" as const },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    className="flex items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 cursor-pointer"
                  >
                    <span className="text-xs font-medium">{opt.label}</span>
                    <Switch
                      checked={opt.value}
                      onCheckedChange={(v) => setSettings((p) => ({ ...p, [opt.key]: v }))}
                    />
                  </label>
                ))}
              </div>
            </CardContent>
            <CardFooter className="border-t pt-4 flex items-center justify-between gap-3">
              <p className="text-[11px] text-muted-foreground">
                Saved to <span className="font-mono">settings/barcode</span> and applied to every admin.
              </p>
              <Button
                onClick={() => void handleSaveSettings()}
                disabled={isSavingSettings}
                className="h-9 text-xs font-bold gap-1.5 cursor-pointer rounded-xl border-0 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white shadow-md shadow-primary/25 hover:opacity-95"
              >
                {isSavingSettings ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                Save Defaults
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ---------------------- Generate dialog ---------------------- */}
      <Dialog open={isGenerateOpen} onOpenChange={setIsGenerateOpen}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Wand2 className="h-4 w-4" />
              </span>
              Generate Barcodes
            </DialogTitle>
            <DialogDescription className="text-xs">
              Create unique, scannable barcodes for the products in scope. Existing barcodes are kept unless you overwrite them.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Scope</Label>
              <Select value={genScope} onValueChange={(v) => setGenScope(v as typeof genScope)}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="selected">Selected products ({selectedIds.size})</SelectItem>
                  <SelectItem value="filtered">Current filter ({filteredProducts.length})</SelectItem>
                  <SelectItem value="missing">All missing barcodes ({stats.missing})</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Mode</Label>
                <Select value={genMode} onValueChange={(v) => setGenMode(v as BarcodeGenerationMode)}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="sku">From SKU</SelectItem>
                    <SelectItem value="sequential">Sequential</SelectItem>
                    <SelectItem value="random">Random</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Symbology</Label>
                <Select value={genSymbology} onValueChange={(v) => setGenSymbology(v as BarcodeSymbology)}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BARCODE_SYMBOLOGIES.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {genMode !== "sku" && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Prefix</Label>
                  <Input
                    value={genPrefix}
                    onChange={(e) => setGenPrefix(e.target.value.replace(/[^A-Za-z0-9-]/g, "").slice(0, 12))}
                    placeholder="EMV"
                    className="h-9 text-xs font-mono uppercase"
                  />
                </div>
                {genMode === "sequential" ? (
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Start at</Label>
                    <Input
                      type="number"
                      min={0}
                      value={genStartAt}
                      onChange={(e) => setGenStartAt(e.target.value)}
                      className="h-9 text-xs font-mono"
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Random digits</Label>
                    <Input
                      type="number"
                      min={4}
                      max={11}
                      value={genRandomLength}
                      onChange={(e) => setGenRandomLength(e.target.value)}
                      className="h-9 text-xs font-mono"
                    />
                  </div>
                )}
              </div>
            )}

            {genMode === "sequential" && (
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Zero padding</Label>
                <Input
                  type="number"
                  min={1}
                  max={10}
                  value={genPadding}
                  onChange={(e) => setGenPadding(e.target.value)}
                  className="h-9 text-xs font-mono"
                />
              </div>
            )}

            <label className="flex items-center justify-between gap-3 rounded-lg border bg-muted/30 px-3 py-2.5 cursor-pointer">
              <div className="space-y-0.5">
                <span className="text-xs font-semibold">Overwrite existing barcodes</span>
                <p className="text-[11px] text-muted-foreground">
                  Off by default so printed labels stay valid.
                </p>
              </div>
              <Switch checked={genOverwrite} onCheckedChange={setGenOverwrite} />
            </label>

            <div className="rounded-lg border border-blue-500/25 bg-blue-50/50 dark:bg-blue-950/20 p-3">
              <p className="text-[11px] text-blue-800 dark:text-blue-300">
                <strong>{resolveScopeIds(genScope).length}</strong> product(s) will be processed. Values are guaranteed
                unique across the whole catalog.
              </p>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setIsGenerateOpen(false)} disabled={isGenerating} className="h-9 text-xs">
              Cancel
            </Button>
            <Button onClick={() => void handleGenerate()} disabled={isGenerating} className="h-9 text-xs font-bold gap-1.5 rounded-xl border-0 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white shadow-md shadow-primary/25 hover:opacity-95">
              {isGenerating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
              Generate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---------------------- Manual barcode dialog ---------------------- */}
      <Dialog
        open={!!manualProduct}
        onOpenChange={(open) => {
          if (!open) {
            setManualProduct(null);
            setManualValue("");
          }
        }}
      >
        <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <ScanLine className="h-4 w-4" />
              </span>
              Set Barcode
            </DialogTitle>
            <DialogDescription className="text-xs">
              {manualProduct?.name} · SKU {manualProduct?.sku || "—"}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Symbology</Label>
              <Select value={manualSymbology} onValueChange={(v) => setManualSymbology(v as BarcodeSymbology)}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BARCODE_SYMBOLOGIES.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Barcode Value</Label>
              <Input
                value={manualValue}
                onChange={(e) => setManualValue(e.target.value)}
                placeholder={manualSymbology === "CODE128" ? "HAY-SOL-RT3" : "Numeric value"}
                className="h-9 text-xs font-mono uppercase"
              />
            </div>
            <div className="rounded-lg border bg-muted/20 p-3 flex items-center justify-center">
              <Barcode
                value={manualValue}
                symbology={manualSymbology}
                width={220}
                height={50}
                emptyLabel="Enter a value to preview"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setManualProduct(null);
                setManualValue("");
              }}
              className="h-9 text-xs"
            >
              Cancel
            </Button>
            <Button onClick={() => void handleManualSave()} disabled={isSavingManual} className="h-9 text-xs font-bold gap-1.5 rounded-xl border-0 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white shadow-md shadow-primary/25 hover:opacity-95">
              {isSavingManual ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              Save Barcode
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---------------------- Print dialog ---------------------- */}
      <Dialog open={isPrintOpen} onOpenChange={setIsPrintOpen}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Printer className="h-4 w-4" />
              </span>
              Print Barcode Labels
            </DialogTitle>
            <DialogDescription className="text-xs">
              A print-ready sheet opens in a new tab. Choose your printer and paper size in the print dialog.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Scope</Label>
              <Select value={printScope} onValueChange={(v) => setPrintScope(v as "selected" | "filtered")}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="selected">Selected ({selectedIds.size})</SelectItem>
                  <SelectItem value="filtered">Filtered ({filteredProducts.length})</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Label Format</Label>
              <Select value={printPreset} onValueChange={setPrintPreset}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LABEL_SHEET_PRESETS.map((preset) => (
                    <SelectItem key={preset.id} value={preset.id}>
                      {preset.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Copies each</Label>
                <Input
                  type="number"
                  min={1}
                  max={50}
                  value={printCopies}
                  onChange={(e) => setPrintCopies(e.target.value)}
                  className="h-9 text-xs font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Bar height (mm)</Label>
                <Input
                  type="number"
                  min={6}
                  max={20}
                  value={printBarHeight}
                  onChange={(e) => setPrintBarHeight(e.target.value)}
                  className="h-9 text-xs font-mono"
                />
              </div>
            </div>
            <div className="rounded-lg border bg-muted/30 p-3 text-[11px] text-muted-foreground">
              {(() => {
                const count =
                  (printScope === "selected" ? selectedProducts : filteredProducts).filter((p) => p.barcode).length *
                  Math.max(1, Number(printCopies) || 1);
                const preset = getLabelPreset(printPreset);
                return (
                  <>
                    <strong className="text-foreground">{count}</strong> label(s) ·{" "}
                    <strong className="text-foreground">{sheetCount(count, preset)}</strong> sheet(s) of{" "}
                    {labelsPerSheet(preset)}.
                  </>
                );
              })()}
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setIsPrintOpen(false)} className="h-9 text-xs">
              Cancel
            </Button>
            <Button onClick={handlePrint} className="h-9 text-xs font-bold gap-1.5 rounded-xl border-0 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white shadow-md shadow-primary/25 hover:opacity-95">
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---------------------- Clear confirmation ---------------------- */}
      <AlertDialog open={isClearOpen} onOpenChange={setIsClearOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear {selectedIds.size} barcode(s)?</AlertDialogTitle>
            <AlertDialogDescription>
              The barcode values will be removed from the selected products. Printed labels for these products will stop
              scanning at the POS until new barcodes are generated.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleClearBarcodes()}
              className="bg-destructive hover:bg-destructive/90"
            >
              Clear Barcodes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
