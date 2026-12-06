"use client";

import { useState, useEffect, useMemo } from "react";
import { 
  TicketPercent, 
  PlusCircle, 
  Search, 
  Copy, 
  Check, 
  Edit, 
  Trash2, 
  Sparkles, 
  Calendar, 
  Percent, 
  Banknote, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  Filter, 
  RefreshCw,
  MoreVertical,
  ExternalLink,
  Users
} from "lucide-react";
import { type Coupon, type CouponDiscountType } from "@/lib/placeholder-data";
import { db, collection, getDocs, doc, setDoc, deleteDoc, updateDoc } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { 
  Card, 
  CardContent, 
  CardDescription, 
  CardHeader, 
  CardTitle 
} from "@/components/ui/card";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { 
  Dialog, 
  DialogContent, 
  DialogDescription, 
  DialogFooter, 
  DialogHeader, 
  DialogTitle 
} from "@/components/ui/dialog";
import { 
  AlertDialog, 
  AlertDialogAction, 
  AlertDialogCancel, 
  AlertDialogContent, 
  AlertDialogDescription, 
  AlertDialogFooter, 
  AlertDialogHeader, 
  AlertDialogTitle 
} from "@/components/ui/alert-dialog";
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuLabel, 
  DropdownMenuSeparator, 
  DropdownMenuTrigger 
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarUI } from "@/components/ui/calendar";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { useCurrency } from "@/hooks/use-currency";

function DatePickerInput({
  id,
  value,
  onChange,
  placeholder = "dd/mm/yyyy",
}: {
  id: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);

  const selectedDate = useMemo(() => {
    if (!value) return undefined;
    const [y, m, d] = value.split("-").map(Number);
    if (!y || !m || !d) return undefined;
    return new Date(y, m - 1, d);
  }, [value]);

  const displayString = selectedDate ? format(selectedDate, "dd/MM/yyyy") : "";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          className={cn(
            "w-full h-9 px-3 flex items-center justify-between text-xs rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition-colors focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-600 text-left font-mono",
            !displayString && "text-slate-400 font-normal",
            displayString && "text-slate-900 font-bold"
          )}
        >
          <span>{displayString || placeholder}</span>
          <div className="flex items-center gap-1.5">
            {displayString && (
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  onChange("");
                }}
                className="text-slate-400 hover:text-red-600 p-0.5 rounded cursor-pointer text-xs"
                title="Clear date"
              >
                ✕
              </span>
            )}
            <Calendar className="h-3.5 w-3.5 text-purple-600 shrink-0" />
          </div>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0 rounded-2xl shadow-xl border border-slate-200 bg-white z-[9999]" align="start">
        <div className="p-2">
          <CalendarUI
            mode="single"
            selected={selectedDate}
            onSelect={(date) => {
              if (date) {
                onChange(format(date, "yyyy-MM-dd"));
              } else {
                onChange("");
              }
              setOpen(false);
            }}
            initialFocus
          />
          {selectedDate && (
            <div className="pt-2 px-1 border-t flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
                className="h-7 text-xs text-destructive hover:text-destructive font-semibold"
              >
                Clear Date
              </Button>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

const PRESET_COUPONS: Array<Partial<Coupon>> = [
  {
    code: "WELCOME10",
    title: "Welcome New Customers",
    description: "10% off for all first-time orders",
    discountType: "percentage",
    discountAmount: 10,
    minSpend: 500,
    maxDiscount: 300,
    isActive: true,
  },
  {
    code: "GADGET50",
    title: "Flat ৳50 Off Fast Delivery",
    description: "Flat ৳50 discount on accessories and gadgets",
    discountType: "fixed",
    discountAmount: 50,
    minSpend: 1000,
    isActive: true,
  },
  {
    code: "BIGSAVE15",
    title: "Super Saver 15%",
    description: "15% discount for orders over ৳2,000",
    discountType: "percentage",
    discountAmount: 15,
    minSpend: 2000,
    maxDiscount: 600,
    isActive: true,
  },
  {
    code: "MOTION200",
    title: "Premium Discount ৳200",
    description: "Flat ৳200 instant voucher on orders above ৳3,500",
    discountType: "fixed",
    discountAmount: 200,
    minSpend: 3500,
    isActive: true,
  }
];

export default function AdminCouponsPage() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive" | "expired">("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "percentage" | "fixed">("all");

  // Create / Edit modal state
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    code: "",
    title: "",
    description: "",
    discountType: "percentage" as CouponDiscountType,
    discountAmount: 10,
    minSpend: "",
    maxDiscount: "",
    startDate: "",
    endDate: "",
    usageLimit: "",
    isActive: true,
  });

  // Delete Alert state
  const [couponToDelete, setCouponToDelete] = useState<Coupon | null>(null);

  // Copy feedback state
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const { toast } = useToast();
  const { formatPrice } = useCurrency();

  // Load coupons from db
  const fetchCoupons = async () => {
    setIsLoading(true);
    try {
      const snap = await getDocs(collection(db, "coupons"));
      const list: Coupon[] = [];
      snap.forEach((d) => {
        const data = d.data();
        list.push({
          id: d.id,
          code: data.code || "",
          title: data.title || "",
          description: data.description || "",
          discountType: data.discountType || "percentage",
          discountAmount: Number(data.discountAmount) || 0,
          minSpend: data.minSpend !== undefined ? Number(data.minSpend) : undefined,
          maxDiscount: data.maxDiscount !== undefined ? Number(data.maxDiscount) : undefined,
          startDate: data.startDate || undefined,
          endDate: data.endDate || undefined,
          usageLimit: data.usageLimit !== undefined ? Number(data.usageLimit) : undefined,
          usedCount: Number(data.usedCount) || 0,
          isActive: data.isActive !== false,
          createdAt: data.createdAt || new Date().toISOString(),
          updatedAt: data.updatedAt,
        });
      });
      // Sort newest first
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setCoupons(list);
    } catch (error) {
      console.error("Error loading coupons:", error);
      toast({
        title: "Error loading coupons",
        description: "Failed to fetch coupons from database.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCoupons();
  }, []);

  // Quick Seed sample coupons
  const handleSeedDefaults = async () => {
    setIsLoading(true);
    try {
      for (const preset of PRESET_COUPONS) {
        const id = `coupon-${preset.code?.toLowerCase()}-${Date.now()}`;
        const newCoupon: Coupon = {
          id,
          code: preset.code || "",
          title: preset.title || "",
          description: preset.description || "",
          discountType: preset.discountType || "percentage",
          discountAmount: preset.discountAmount || 10,
          minSpend: preset.minSpend,
          maxDiscount: preset.maxDiscount,
          usageLimit: 100,
          usedCount: 0,
          isActive: true,
          createdAt: new Date().toISOString(),
        };
        await setDoc(doc(db, "coupons", id), newCoupon);
      }
      toast({
        title: "Presets created",
        description: "Sample vouchers (WELCOME10, GADGET50, etc.) have been added.",
      });
      await fetchCoupons();
    } catch (error) {
      console.error("Error seeding coupons:", error);
      toast({
        title: "Error",
        description: "Failed to seed sample coupons.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Open Create Dialog
  const handleOpenCreate = () => {
    setEditingCoupon(null);
    setFormData({
      code: "",
      title: "",
      description: "",
      discountType: "percentage",
      discountAmount: 10,
      minSpend: "",
      maxDiscount: "",
      startDate: "",
      endDate: "",
      usageLimit: "",
      isActive: true,
    });
    setIsDialogOpen(true);
  };

  // Open Edit Dialog
  const handleOpenEdit = (c: Coupon) => {
    setEditingCoupon(c);
    setFormData({
      code: c.code,
      title: c.title || "",
      description: c.description || "",
      discountType: c.discountType,
      discountAmount: c.discountAmount,
      minSpend: c.minSpend !== undefined ? String(c.minSpend) : "",
      maxDiscount: c.maxDiscount !== undefined ? String(c.maxDiscount) : "",
      startDate: c.startDate ? c.startDate.substring(0, 10) : "",
      endDate: c.endDate ? c.endDate.substring(0, 10) : "",
      usageLimit: c.usageLimit !== undefined ? String(c.usageLimit) : "",
      isActive: c.isActive,
    });
    setIsDialogOpen(true);
  };

  // Generate random code helper
  const handleGenerateCode = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let randomPart = "";
    for (let i = 0; i < 5; i++) {
      randomPart += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    const prefix = formData.discountType === "percentage" ? "SAVE" : "VOUCH";
    setFormData((prev) => ({ ...prev, code: `${prefix}${randomPart}` }));
  };

  // Apply preset to form
  const handleApplyPresetToForm = (preset: Partial<Coupon>) => {
    setFormData({
      code: preset.code || "",
      title: preset.title || "",
      description: preset.description || "",
      discountType: preset.discountType || "percentage",
      discountAmount: preset.discountAmount || 10,
      minSpend: preset.minSpend !== undefined ? String(preset.minSpend) : "",
      maxDiscount: preset.maxDiscount !== undefined ? String(preset.maxDiscount) : "",
      startDate: "",
      endDate: "",
      usageLimit: "100",
      isActive: true,
    });
  };

  // Save Coupon (Create or Update)
  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = formData.code.trim().toUpperCase();

    if (!cleanCode) {
      toast({
        title: "Validation error",
        description: "Coupon code is required.",
        variant: "destructive",
      });
      return;
    }

    if (formData.discountAmount <= 0) {
      toast({
        title: "Validation error",
        description: "Discount amount must be greater than zero.",
        variant: "destructive",
      });
      return;
    }

    // Check duplicate code (excluding current editing item)
    const duplicate = coupons.find(
      (c) => c.code.toUpperCase() === cleanCode && c.id !== editingCoupon?.id
    );
    if (duplicate) {
      toast({
        title: "Duplicate Code",
        description: `Promo code "${cleanCode}" already exists. Please choose a different code.`,
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const id = editingCoupon?.id || `coupon-${cleanCode.toLowerCase()}-${Date.now()}`;
      const payload: Coupon = {
        id,
        code: cleanCode,
        title: formData.title.trim() || undefined,
        description: formData.description.trim() || undefined,
        discountType: formData.discountType,
        discountAmount: Number(formData.discountAmount),
        minSpend: formData.minSpend ? Number(formData.minSpend) : undefined,
        maxDiscount: formData.maxDiscount ? Number(formData.maxDiscount) : undefined,
        startDate: formData.startDate ? new Date(formData.startDate).toISOString() : undefined,
        endDate: formData.endDate ? new Date(formData.endDate).toISOString() : undefined,
        usageLimit: formData.usageLimit ? Number(formData.usageLimit) : undefined,
        usedCount: editingCoupon?.usedCount || 0,
        isActive: formData.isActive,
        createdAt: editingCoupon?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await setDoc(doc(db, "coupons", id), payload);

      toast({
        title: editingCoupon ? "Coupon updated" : "Coupon created",
        description: `Promo code "${cleanCode}" has been saved successfully.`,
      });

      setIsDialogOpen(false);
      await fetchCoupons();
    } catch (error) {
      console.error("Error saving coupon:", error);
      toast({
        title: "Save failed",
        description: "Failed to save coupon to database.",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Fast Toggle Active / Inactive
  const handleToggleActive = async (coupon: Coupon) => {
    try {
      const nextState = !coupon.isActive;
      // Optimistic update
      setCoupons((prev) =>
        prev.map((c) => (c.id === coupon.id ? { ...c, isActive: nextState } : c))
      );

      await updateDoc(doc(db, "coupons", coupon.id), {
        isActive: nextState,
        updatedAt: new Date().toISOString(),
      });

      toast({
        title: nextState ? "Coupon activated" : "Coupon deactivated",
        description: `Promo code "${coupon.code}" is now ${nextState ? "Enabled" : "Disabled"}.`,
      });
    } catch (error) {
      console.error("Error toggling coupon status:", error);
      toast({
        title: "Update failed",
        description: "Could not update coupon status.",
        variant: "destructive",
      });
      fetchCoupons();
    }
  };

  // Delete Coupon
  const handleDeleteCoupon = async () => {
    if (!couponToDelete) return;
    try {
      await deleteDoc(doc(db, "coupons", couponToDelete.id));
      setCoupons((prev) => prev.filter((c) => c.id !== couponToDelete.id));
      toast({
        title: "Coupon deleted",
        description: `Promo code "${couponToDelete.code}" was removed.`,
      });
    } catch (error) {
      console.error("Error deleting coupon:", error);
      toast({
        title: "Delete failed",
        description: "Could not delete coupon from database.",
        variant: "destructive",
      });
    } finally {
      setCouponToDelete(null);
    }
  };

  // Copy code helper
  const handleCopyCode = (code: string, id: string) => {
    navigator.clipboard.writeText(code).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
      toast({
        title: "Copied to clipboard",
        description: `Code "${code}" copied.`,
      });
    });
  };

  // Compute metrics
  const metrics = useMemo(() => {
    const total = coupons.length;
    const now = new Date();
    const active = coupons.filter((c) => {
      if (!c.isActive) return false;
      if (c.endDate && new Date(c.endDate) < now) return false;
      return true;
    }).length;
    const redemptions = coupons.reduce((sum, c) => sum + (c.usedCount || 0), 0);
    const percentageCount = coupons.filter((c) => c.discountType === "percentage").length;
    const fixedCount = coupons.filter((c) => c.discountType === "fixed").length;

    return { total, active, redemptions, percentageCount, fixedCount };
  }, [coupons]);

  // Filtered coupons
  const filteredCoupons = useMemo(() => {
    const now = new Date();
    return coupons.filter((c) => {
      // Search
      const matchSearch =
        !searchQuery ||
        c.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.title && c.title.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (c.description && c.description.toLowerCase().includes(searchQuery.toLowerCase()));

      if (!matchSearch) return false;

      // Status
      const isExpired = c.endDate ? new Date(c.endDate) < now : false;
      if (statusFilter === "active" && (!c.isActive || isExpired)) return false;
      if (statusFilter === "inactive" && c.isActive) return false;
      if (statusFilter === "expired" && !isExpired) return false;

      // Type
      if (typeFilter === "percentage" && c.discountType !== "percentage") return false;
      if (typeFilter === "fixed" && c.discountType !== "fixed") return false;

      return true;
    });
  }, [coupons, searchQuery, statusFilter, typeFilter]);

  return (
    <div className="container mx-auto p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl">
      {/* Header Card */}
      <Card className="rounded-2xl border-border/80 shadow-xs bg-card overflow-hidden">
        <CardContent className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-violet-600 via-primary to-fuchsia-600 text-white flex items-center justify-center shadow-md shadow-primary/25 shrink-0">
              <TicketPercent className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground font-headline">
                Promo &amp; Voucher Codes
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                Create, configure, and track discounts and promotional vouchers for checkout.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={fetchCoupons}
              className="rounded-xl gap-1.5 h-9 text-xs font-semibold"
              disabled={isLoading}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
              Refresh
            </Button>

            {coupons.length === 0 && !isLoading && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSeedDefaults}
                className="rounded-xl gap-1.5 h-9 text-xs font-bold border-purple-200 text-purple-700 hover:bg-purple-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Add Sample Promos
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              onClick={handleOpenCreate}
              className="rounded-xl gap-2 h-9 px-4 text-xs font-bold bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 hover:opacity-95 text-white shadow-md shadow-primary/25 border-0"
            >
              <PlusCircle className="h-4 w-4" />
              Create Coupon
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl border-border/80 shadow-2xs">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Total Vouchers
            </CardTitle>
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-600 via-primary to-fuchsia-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-primary/25">
              <TicketPercent className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-black text-slate-900 dark:text-white">
              {metrics.total}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              Configured promo codes
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/80 shadow-2xs">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Active Promos
            </CardTitle>
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-emerald-500 via-teal-500 to-green-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-emerald-500/25">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
              {metrics.active}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              Currently valid for checkout
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/80 shadow-2xs">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Total Redemptions
            </CardTitle>
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-blue-500 via-indigo-500 to-cyan-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-500/25">
              <Users className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400">
              {metrics.redemptions}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              Times customers used promo codes
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/80 shadow-2xs">
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Discount Models
            </CardTitle>
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-amber-500/25">
              <Percent className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-sm font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <span className="text-xs px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 font-bold">
                {metrics.percentageCount} Percentage
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                {metrics.fixedCount} Fixed
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              Mixed campaign types
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Table Card */}
      <Card className="rounded-2xl border-slate-200/80 shadow-sm overflow-hidden">
        <CardHeader className="pb-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg font-bold text-slate-900 dark:text-white">
                All Coupons &amp; Vouchers
              </CardTitle>
              <CardDescription className="text-xs">
                Manage promo codes, usage criteria, expiry dates, and discounts.
              </CardDescription>
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <Input
                placeholder="Search by code or title..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 h-9 text-xs rounded-xl border-slate-200 focus-visible:ring-purple-500/20"
              />
            </div>
          </div>

          {/* Filters Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
            {/* Status Tabs */}
            <Tabs
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as any)}
              className="w-auto"
            >
              <TabsList className="h-8 rounded-lg bg-slate-100 p-0.5 text-xs">
                <TabsTrigger value="all" className="h-7 text-xs px-3 rounded-md">
                  All ({coupons.length})
                </TabsTrigger>
                <TabsTrigger value="active" className="h-7 text-xs px-3 rounded-md">
                  Active
                </TabsTrigger>
                <TabsTrigger value="inactive" className="h-7 text-xs px-3 rounded-md">
                  Disabled
                </TabsTrigger>
                <TabsTrigger value="expired" className="h-7 text-xs px-3 rounded-md">
                  Expired
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {/* Type Filter */}
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="font-semibold text-slate-600">Type:</span>
              <Button
                type="button"
                variant={typeFilter === "all" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setTypeFilter("all")}
                className="h-7 px-2.5 text-xs rounded-lg font-semibold"
              >
                All
              </Button>
              <Button
                type="button"
                variant={typeFilter === "percentage" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setTypeFilter("percentage")}
                className="h-7 px-2.5 text-xs rounded-lg font-semibold"
              >
                Percentage (%)
              </Button>
              <Button
                type="button"
                variant={typeFilter === "fixed" ? "secondary" : "ghost"}
                size="sm"
                onClick={() => setTypeFilter("fixed")}
                className="h-7 px-2.5 text-xs rounded-lg font-semibold"
              >
                Fixed Amount (৳)
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50/80">
                <TableRow className="text-xs uppercase tracking-wider text-slate-500 font-bold">
                  <TableHead className="w-56">Coupon Code</TableHead>
                  <TableHead className="w-44">Discount</TableHead>
                  <TableHead className="w-40">Min. Spend</TableHead>
                  <TableHead className="w-48">Validity &amp; Expiry</TableHead>
                  <TableHead className="w-32">Usage</TableHead>
                  <TableHead className="w-28 text-center">Status</TableHead>
                  <TableHead className="w-20 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-32 text-center text-xs text-muted-foreground">
                      <div className="flex items-center justify-center gap-2">
                        <RefreshCw className="h-4 w-4 animate-spin text-purple-600" />
                        <span>Loading vouchers...</span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : filteredCoupons.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-36 text-center">
                      <div className="flex flex-col items-center justify-center gap-2 text-muted-foreground">
                        <TicketPercent className="h-8 w-8 text-slate-300" />
                        <p className="text-sm font-bold text-slate-700">No promo codes found</p>
                        <p className="text-xs text-slate-500">
                          {searchQuery || statusFilter !== "all" || typeFilter !== "all"
                            ? "Try adjusting your search query or filters."
                            : "Get started by creating your first promotional coupon."}
                        </p>
                        {coupons.length === 0 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={handleSeedDefaults}
                            className="mt-2 text-xs rounded-xl"
                          >
                            <Sparkles className="mr-1.5 h-3.5 w-3.5 text-purple-600" /> Add Default Presets
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredCoupons.map((coupon) => {
                    const now = new Date();
                    const isExpired = coupon.endDate ? new Date(coupon.endDate) < now : false;

                    return (
                      <TableRow key={coupon.id} className="hover:bg-slate-50/60 transition-colors">
                        {/* Code Column */}
                        <TableCell>
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-xs sm:text-sm text-white bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 px-3 py-1 rounded-lg tracking-wider shadow-xs">
                                {coupon.code}
                              </span>
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                onClick={() => handleCopyCode(coupon.code, coupon.id)}
                                className="h-6 w-6 text-slate-400 hover:text-purple-700"
                                title="Copy promo code"
                              >
                                {copiedId === coupon.id ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </Button>
                            </div>
                            {coupon.title && (
                              <p className="font-semibold text-xs text-slate-800 dark:text-slate-200 line-clamp-1">
                                {coupon.title}
                              </p>
                            )}
                            {coupon.description && (
                              <p className="text-[11px] text-muted-foreground line-clamp-1">
                                {coupon.description}
                              </p>
                            )}
                          </div>
                        </TableCell>

                        {/* Discount Column */}
                        <TableCell>
                          <div className="space-y-0.5">
                            {coupon.discountType === "percentage" ? (
                              <Badge className="bg-purple-100 text-purple-800 hover:bg-purple-100 border-purple-200 font-bold text-xs gap-1">
                                <Percent className="h-3 w-3" />
                                {coupon.discountAmount}% OFF
                              </Badge>
                            ) : (
                              <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 border-emerald-200 font-bold text-xs gap-1">
                                <Banknote className="h-3 w-3" />
                                ৳{coupon.discountAmount} OFF
                              </Badge>
                            )}
                            {coupon.discountType === "percentage" && coupon.maxDiscount && (
                              <p className="text-[10px] text-muted-foreground font-medium">
                                Max cap: ৳{coupon.maxDiscount.toLocaleString()}
                              </p>
                            )}
                          </div>
                        </TableCell>

                        {/* Min Spend Column */}
                        <TableCell>
                          {coupon.minSpend ? (
                            <span className="text-xs font-semibold text-slate-800">
                              ৳{coupon.minSpend.toLocaleString()}
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground italic">
                              No minimum
                            </span>
                          )}
                        </TableCell>

                        {/* Validity & Expiry Column */}
                        <TableCell>
                          <div className="space-y-0.5 text-xs">
                            {isExpired ? (
                              <Badge variant="destructive" className="text-[10px] h-5 font-bold">
                                Expired
                              </Badge>
                            ) : coupon.endDate ? (
                              <span className="text-slate-700 font-medium flex items-center gap-1">
                                <Clock className="h-3 w-3 text-purple-600 shrink-0" />
                                Ends {format(new Date(coupon.endDate), "dd/MM/yyyy")}
                              </span>
                            ) : (
                              <span className="text-slate-500 font-medium flex items-center gap-1">
                                <Sparkles className="h-3 w-3 text-emerald-600 shrink-0" />
                                Lifetime / No Expiry
                              </span>
                            )}

                            {coupon.startDate && !isExpired && (
                              <p className="text-[10px] text-muted-foreground">
                                From {format(new Date(coupon.startDate), "dd/MM/yyyy")}
                              </p>
                            )}
                          </div>
                        </TableCell>

                        {/* Usage Column */}
                        <TableCell>
                          <div className="space-y-1">
                            <span className="text-xs font-semibold text-slate-800">
                              {coupon.usedCount || 0}
                              {coupon.usageLimit ? ` / ${coupon.usageLimit}` : " uses"}
                            </span>
                            {coupon.usageLimit && (
                              <div className="w-20 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                                <div
                                  className="bg-purple-600 h-full rounded-full transition-all"
                                  style={{
                                    width: `${Math.min(
                                      100,
                                      Math.round(((coupon.usedCount || 0) / coupon.usageLimit) * 100)
                                    )}%`,
                                  }}
                                />
                              </div>
                            )}
                          </div>
                        </TableCell>

                        {/* Status Column (Direct Switch) */}
                        <TableCell className="text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <Switch
                              checked={coupon.isActive && !isExpired}
                              disabled={isExpired}
                              onCheckedChange={() => handleToggleActive(coupon)}
                              className="scale-90"
                            />
                            <span
                              className={`text-[11px] font-bold ${
                                isExpired
                                  ? "text-red-500"
                                  : coupon.isActive
                                  ? "text-emerald-600"
                                  : "text-slate-400"
                              }`}
                            >
                              {isExpired ? "Expired" : coupon.isActive ? "Active" : "Off"}
                            </span>
                          </div>
                        </TableCell>

                        {/* Actions Column */}
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8">
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-40 rounded-xl">
                              <DropdownMenuLabel className="text-xs">Manage Code</DropdownMenuLabel>
                              <DropdownMenuItem
                                onClick={() => handleCopyCode(coupon.code, coupon.id)}
                                className="text-xs cursor-pointer gap-2"
                              >
                                <Copy className="h-3.5 w-3.5" /> Copy Code
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => handleOpenEdit(coupon)}
                                className="text-xs cursor-pointer gap-2"
                              >
                                <Edit className="h-3.5 w-3.5 text-purple-600" /> Edit Details
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => setCouponToDelete(coupon)}
                                className="text-xs cursor-pointer gap-2 text-destructive focus:text-destructive"
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Create / Edit Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl">
          <form onSubmit={handleSaveCoupon} className="space-y-5">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold flex items-center gap-2">
                <TicketPercent className="h-5 w-5 text-purple-600" />
                {editingCoupon ? "Edit Promo Code" : "Create New Promo Code"}
              </DialogTitle>
              <DialogDescription className="text-xs">
                Configure discount rules, spend limits, and validity period for this voucher.
              </DialogDescription>
            </DialogHeader>

            {/* Quick Presets (Only when creating) */}
            {!editingCoupon && (
              <div className="p-3 bg-muted/60 rounded-xl border space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-purple-600" /> Quick Campaign Presets:
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_COUPONS.map((preset) => (
                    <Button
                      key={preset.code}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleApplyPresetToForm(preset)}
                      className="h-7 text-[11px] rounded-lg font-bold border-purple-200 hover:bg-purple-50 hover:text-purple-800"
                    >
                      {preset.code} ({preset.discountType === "percentage" ? `${preset.discountAmount}%` : `৳${preset.discountAmount}`})
                    </Button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-4">
              {/* Code + Generate button */}
              <div className="space-y-1.5">
                <Label htmlFor="coupon-code" className="text-xs font-bold flex items-center justify-between">
                  <span>Coupon Code <span className="text-red-500">*</span></span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleGenerateCode}
                    className="h-6 text-[11px] text-purple-700 hover:text-purple-800 hover:bg-purple-50 p-0 font-bold"
                  >
                    Generate Random
                  </Button>
                </Label>
                <div className="relative">
                  <Input
                    id="coupon-code"
                    placeholder="e.g. SUMMER15"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                    className="font-mono uppercase font-black tracking-wider text-base h-11 border-slate-300 focus:border-purple-600 rounded-xl"
                    required
                  />
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Customers will enter this code at checkout (case-insensitive).
                </p>
              </div>

              {/* Title & Description */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="coupon-title" className="text-xs font-bold">
                    Campaign Title
                  </Label>
                  <Input
                    id="coupon-title"
                    placeholder="e.g. Monsoon Sale"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    className="h-9 text-xs rounded-xl"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="coupon-desc" className="text-xs font-bold">
                    Description / Note
                  </Label>
                  <Input
                    id="coupon-desc"
                    placeholder="e.g. 15% off for gadget lovers"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="h-9 text-xs rounded-xl"
                  />
                </div>
              </div>

              {/* Discount Type & Amount */}
              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 space-y-3">
                <Label className="text-xs font-bold text-slate-800">
                  Discount Model &amp; Amount <span className="text-red-500">*</span>
                </Label>

                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant={formData.discountType === "percentage" ? "default" : "outline"}
                    onClick={() => setFormData({ ...formData, discountType: "percentage" })}
                    className={`h-10 text-xs font-bold rounded-xl gap-2 ${
                      formData.discountType === "percentage"
                        ? "bg-purple-600 hover:bg-purple-700 text-white"
                        : "border-slate-300"
                    }`}
                  >
                    <Percent className="h-4 w-4" /> Percentage (%)
                  </Button>

                  <Button
                    type="button"
                    variant={formData.discountType === "fixed" ? "default" : "outline"}
                    onClick={() => setFormData({ ...formData, discountType: "fixed" })}
                    className={`h-10 text-xs font-bold rounded-xl gap-2 ${
                      formData.discountType === "fixed"
                        ? "bg-purple-600 hover:bg-purple-700 text-white"
                        : "border-slate-300"
                    }`}
                  >
                    <Banknote className="h-4 w-4" /> Fixed Amount (৳)
                  </Button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1.5">
                    <Label htmlFor="discount-amount" className="text-xs font-medium">
                      {formData.discountType === "percentage" ? "Percentage Off (%)" : "Flat Discount (৳)"}
                    </Label>
                    <Input
                      id="discount-amount"
                      type="number"
                      min="1"
                      max={formData.discountType === "percentage" ? "100" : undefined}
                      value={formData.discountAmount}
                      onChange={(e) => setFormData({ ...formData, discountAmount: Number(e.target.value) })}
                      className="h-10 text-sm font-bold rounded-xl"
                      required
                    />
                  </div>

                  {formData.discountType === "percentage" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="max-discount" className="text-xs font-medium">
                        Maximum Discount Cap (৳)
                      </Label>
                      <Input
                        id="max-discount"
                        type="number"
                        placeholder="Optional e.g. 500"
                        value={formData.maxDiscount}
                        onChange={(e) => setFormData({ ...formData, maxDiscount: e.target.value })}
                        className="h-10 text-sm rounded-xl"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Spend Requirements & Usage Limit */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="min-spend" className="text-xs font-bold">
                    Minimum Order Spend (৳)
                  </Label>
                  <Input
                    id="min-spend"
                    type="number"
                    placeholder="0 = No minimum"
                    value={formData.minSpend}
                    onChange={(e) => setFormData({ ...formData, minSpend: e.target.value })}
                    className="h-9 text-xs rounded-xl"
                  />
                  <p className="text-[10px] text-muted-foreground">Order subtotal required to apply code</p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="usage-limit" className="text-xs font-bold">
                    Overall Usage Limit
                  </Label>
                  <Input
                    id="usage-limit"
                    type="number"
                    placeholder="Empty = Unlimited"
                    value={formData.usageLimit}
                    onChange={(e) => setFormData({ ...formData, usageLimit: e.target.value })}
                    className="h-9 text-xs rounded-xl"
                  />
                  <p className="text-[10px] text-muted-foreground">Total times this voucher can be used</p>
                </div>
              </div>

              {/* Date Validity */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="start-date" className="text-xs font-bold flex items-center gap-1">
                    <Calendar className="h-3 w-3 text-purple-600" /> Start Date
                  </Label>
                  <DatePickerInput
                    id="start-date"
                    value={formData.startDate}
                    onChange={(val) => setFormData({ ...formData, startDate: val })}
                    placeholder="dd/mm/yyyy"
                  />
                  <p className="text-[10px] text-muted-foreground">Format: dd/mm/yyyy</p>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="end-date" className="text-xs font-bold flex items-center gap-1">
                    <Clock className="h-3 w-3 text-purple-600" /> Expiry Date
                  </Label>
                  <DatePickerInput
                    id="end-date"
                    value={formData.endDate}
                    onChange={(val) => setFormData({ ...formData, endDate: val })}
                    placeholder="dd/mm/yyyy"
                  />
                  <p className="text-[10px] text-muted-foreground">Format: dd/mm/yyyy</p>
                </div>
              </div>

              {/* Active Toggle */}
              <div className="flex items-center justify-between p-3 rounded-xl border bg-slate-50">
                <div className="space-y-0.5">
                  <Label htmlFor="is-active" className="text-xs font-bold cursor-pointer">
                    Enable Coupon
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    When active, customers can redeem this code during checkout.
                  </p>
                </div>
                <Switch
                  id="is-active"
                  checked={formData.isActive}
                  onCheckedChange={(checked) => setFormData({ ...formData, isActive: checked })}
                />
              </div>
            </div>

            <DialogFooter className="pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsDialogOpen(false)}
                className="rounded-xl text-xs"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting}
                className="rounded-xl text-xs font-bold bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white"
              >
                {isSubmitting ? "Saving..." : editingCoupon ? "Save Changes" : "Create Coupon"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Alert */}
      <AlertDialog open={!!couponToDelete} onOpenChange={(open) => !open && setCouponToDelete(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg font-bold flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-destructive" />
              Delete Promo Code
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs">
              Are you sure you want to permanently delete the promo code{" "}
              <strong>&quot;{couponToDelete?.code}&quot;</strong>? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl text-xs">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteCoupon}
              className="rounded-xl text-xs font-bold bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete Coupon
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
