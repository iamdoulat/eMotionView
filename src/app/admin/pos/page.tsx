"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Banknote,
  Barcode,
  Bell,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Crown,
  ExternalLink,
  History,
  Loader2,
  Mail,
  Maximize2,
  MessageSquare,
  Minimize2,
  Minus,
  Package,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Store,
  Tag,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  AlertTriangle,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useCurrency } from "@/hooks/use-currency";
import { getAuthHeaders } from "@/lib/client-auth";
import { generateTransactionId, getOrderTransactionId } from "@/lib/trx-id";
import { normalizeScannedCode } from "@/lib/barcode";
import { printBarcodeSheet } from "@/lib/barcode-print";
import {
  computeTax,
  computeTaxedTotal,
  defaultTaxSettings,
  normalizeTaxSettings,
  taxLineLabel,
  type TaxSettings,
} from "@/lib/tax";
import { cn } from "@/lib/utils";
import type { PaymentMethod } from "@/lib/placeholder-data";

interface PosProduct {
  id: string;
  name: string;
  sku: string;
  barcode?: string;
  barcodeSymbology?: string;
  price: number;
  originalPrice?: number;
  discountPercentage?: number;
  stock: number;
  manageStock: boolean;
  images: string[];
  categories: string[];
  brand?: string;
  productType?: string;
  permalink?: string;
}

interface PosCategory {
  id: string;
  name: string;
  slug: string;
}

interface PosCoupon {
  id: string;
  code: string;
  discountType: "percentage" | "fixed";
  discountAmount: number;
  minOrderAmount: number;
  maxDiscount?: number;
}

interface PosGateway {
  id: PaymentMethod;
  label: string;
  subtitle: string;
  enabled: boolean;
  isConfigured: boolean;
}

interface PosCustomer {
  id: string;
  name: string;
  email: string;
  mobileNumber: string;
  country: string;
  points: number;
  walletBalance?: number;
}

interface PosCartItem {
  product: PosProduct;
  quantity: number;
}

interface RecentPosOrder {
  id: string;
  orderNumber: string;
  trxId?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  total: number;
  couponDiscount?: number;
  manualDiscount?: number;
  walletAmountUsed?: number;
  paymentMethod: string;
  paymentStatus: string;
  paymentDetails?: {
    trxID?: string;
    transactionId?: string;
    cashTendered?: number;
    changeDue?: number;
    walletAmountUsed?: number;
  };
  shippingAddress?: {
    phone?: string;
  };
  items?: Array<{
    name: string;
    quantity: number;
    price: number;
  }>;
  status: string;
  date: string;
  itemsCount: number;
}

interface PosStats {
  todaySales: number;
  todayOrdersCount: number;
  cashSalesToday: number;
  digitalSalesToday: number;
  lowStockCount: number;
}

interface CompletedPosResult {
  order: any;
  invoiceUrl: string;
  changeDue: number;
  walletAmountUsed?: number;
  payableDue?: number;
  pointsEarned: number;
  lowStockTriggered: string[];
  notificationResult: any;
}

export default function AdminPosPage() {
  const { formatPrice } = useCurrency();
  const { toast } = useToast();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Membership lookup & automatic extra discount
  const [membershipMobileInput, setMembershipMobileInput] = useState("");
  const [activeMembership, setActiveMembership] = useState<{
    id: string;
    planName: string;
    tierType: "free" | "paid";
    discountPercent: number;
    cardNumber: string;
    customerName: string;
    mobileNumber: string;
  } | null>(null);
  const [isCheckingMembership, setIsCheckingMembership] = useState(false);

  // Connected data from MongoDB
  const [products, setProducts] = useState<PosProduct[]>([]);
  const [categories, setCategories] = useState<PosCategory[]>([]);
  const [coupons, setCoupons] = useState<PosCoupon[]>([]);
  const [gateways, setGateways] = useState<PosGateway[]>([]);
  const [customers, setCustomers] = useState<PosCustomer[]>([]);
  const [recentOrders, setRecentOrders] = useState<RecentPosOrder[]>([]);
  const [stats, setStats] = useState<PosStats>({
    todaySales: 0,
    todayOrdersCount: 0,
    cashSalesToday: 0,
    digitalSalesToday: 0,
    lowStockCount: 0,
  });
  const [notifChannels, setNotifChannels] = useState({
    smtpEnabled: false,
    whatsappEnabled: false,
    smsEnabled: false,
  });
  const [storeInfo, setStoreInfo] = useState({
    storeName: "Online Store",
    phone: "",
    email: "",
  });
  const [taxSettings, setTaxSettings] = useState<TaxSettings>(defaultTaxSettings);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Catalog Filters & 2-Row Pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogCols, setCatalogCols] = useState(4);

  // Register Cart & Checkout State
  const [cart, setCart] = useState<PosCartItem[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("walk-in");
  const [customerSearch, setCustomerSearch] = useState("");
  const [isNewCustomerMode, setIsNewCustomerMode] = useState(false);
  const [newCustomer, setNewCustomer] = useState({
    name: "",
    phone: "",
    email: "",
  });

  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<PosCoupon | null>(null);
  const [manualDiscount, setManualDiscount] = useState<string>("");
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<PaymentMethod>("cod");
  const [paymentStatus, setPaymentStatus] = useState<"completed" | "pending">("completed");
  const [cashTendered, setCashTendered] = useState<string>("");
  const [gatewayReference, setGatewayReference] = useState("");
  const [usePosWallet, setUsePosWallet] = useState(false);
  const [posWalletInput, setPosWalletInput] = useState<string>("");
  const [fulfillmentStatus, setFulfillmentStatus] = useState<"Delivered" | "Processing">("Delivered");
  const [sendNotifications, setSendNotifications] = useState(true);
  const [selectedNotifChannels, setSelectedNotifChannels] = useState({
    email: true,
    whatsapp: true,
    sms: true,
  });
  const [orderNotes, setOrderNotes] = useState("");

  // Mobile sheet + Modals
  const [mobileRegisterOpen, setMobileRegisterOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const [historySearch, setHistorySearch] = useState("");
  const [historyMethodFilter, setHistoryMethodFilter] = useState<string>("all");
  const [historyStatusFilter, setHistoryStatusFilter] = useState<string>("all");
  const historyScrollRef = useRef<HTMLDivElement | null>(null);
  const [completedSale, setCompletedSale] = useState<CompletedPosResult | null>(null);

  const scrollTimersRef = useRef<Map<HTMLElement, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    const timers = scrollTimersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const handleAutoHideScroll = useCallback((e: React.UIEvent<HTMLElement>) => {
    const el = e.currentTarget;
    el.setAttribute("data-scrolling", "true");
    const existing = scrollTimersRef.current.get(el);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      el.removeAttribute("data-scrolling");
      scrollTimersRef.current.delete(el);
    }, 5000);
    scrollTimersRef.current.set(el, timer);
  }, []);

  const loadPosWorkspace = useCallback(
    async (manual = false, attempt = 0) => {
      if (manual) setIsRefreshing(true);
      else if (attempt === 0) setIsLoading(true);
      try {
        const headers = await getAuthHeaders();
        const [posRes, custRes] = await Promise.all([
          fetch("/api/admin/pos", { headers, cache: "no-store", credentials: "same-origin" }),
          fetch("/api/admin/customers", { headers, cache: "no-store", credentials: "same-origin" }),
        ]);

        if (!posRes.ok) {
          let errMsg = `Failed to load POS catalog & settings (${posRes.status})`;
          try {
            const errJson = await posRes.json();
            if (errJson?.error) errMsg = errJson.error;
          } catch {}

          // Automatically retry transient initial-load failures (e.g. cold start / auth hydration)
          if (!manual && attempt < 2) {
            await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
            return loadPosWorkspace(false, attempt + 1);
          }
          throw new Error(errMsg);
        }
        const posData = await posRes.json();
        setProducts(Array.isArray(posData.products) ? posData.products : []);
        setCategories(Array.isArray(posData.categories) ? posData.categories : []);
        setCoupons(Array.isArray(posData.coupons) ? posData.coupons : []);
        setGateways(Array.isArray(posData.gateways) ? posData.gateways : []);
        setRecentOrders(Array.isArray(posData.recentPosOrders) ? posData.recentPosOrders : []);
        if (posData.stats) setStats(posData.stats);
        if (posData.notifications) {
          setNotifChannels(posData.notifications);
          setSelectedNotifChannels({
            email: Boolean(posData.notifications.smtpEnabled),
            whatsapp: Boolean(posData.notifications.whatsappEnabled),
            sms: Boolean(posData.notifications.smsEnabled),
          });
        }
        if (posData.store) {
          setStoreInfo({
            storeName: posData.store.storeName || "Online Store",
            phone: posData.store.phone || "",
            email: posData.store.email || "",
          });
        }
        if (posData.tax) setTaxSettings(normalizeTaxSettings(posData.tax));

        if (custRes.ok) {
          const custData = await custRes.json();
          setCustomers(Array.isArray(custData.customers) ? custData.customers : []);
        }
      } catch (err: any) {
        if (!manual && attempt < 2) {
          await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
          return loadPosWorkspace(false, attempt + 1);
        }
        toast({
          variant: "destructive",
          title: "POS Load Error",
          description: err?.message || "Could not load POS workspace.",
        });
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    void loadPosWorkspace(false);
  }, [loadPosWorkspace]);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
      }
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  const toggleFullscreen = async () => {
    const next = !isFullscreen;
    setIsFullscreen(next);
    try {
      if (next && !document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      } else if (!next && document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // App full-screen overlay mode still works cleanly even if browser rejects Fullscreen API
    }
  };

  const escapeReceiptHtml = (val: unknown) =>
    String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const printPosThermalReceipt = (order: any, changeReturned = 0) => {
    if (!order || typeof window === "undefined") return;
    const printWin = window.open("", "_blank", "width=400,height=680");
    if (!printWin) {
      toast({
        variant: "destructive",
        title: "Popup Blocked",
        description: "Allow popups in your browser to print the 80mm POS receipt.",
      });
      return;
    }
    try { printWin.opener = null; } catch {}

    const itemsRows = (Array.isArray(order.items) ? order.items : [])
      .map(
        (it: any) => `
          <tr>
            <td style="padding: 4px 0; vertical-align: top;">
              <div style="font-weight: 600;">${escapeReceiptHtml(it.name)}</div>
              <div style="font-size: 10px; color: #555;">${escapeReceiptHtml(formatPrice(Number(it.price || 0)))} x ${Number(it.quantity || 1)}</div>
            </td>
            <td style="padding: 4px 0; text-align: right; vertical-align: top; font-weight: 700; white-space: nowrap;">
              ${escapeReceiptHtml(formatPrice(Number(it.price || 0) * Number(it.quantity || 1)))}
            </td>
          </tr>
        `
      )
      .join("");

    const itemsSub = (Array.isArray(order.items) ? order.items : []).reduce(
      (s: number, it: any) => s + Number(it.price || 0) * Number(it.quantity || 1),
      0
    );
    const discountAmt = Number(order.couponDiscount || 0);
    const taxAmt = Number(order.taxAmount || 0);
    const taxLabelText = order.taxLabel
      ? `${order.taxLabel}${order.taxRate ? ` (${Number(order.taxRate.toFixed(2))}%)` : ""}`
      : "Tax";
    const walletUsedVal = Number(order.walletAmountUsed || order.paymentDetails?.walletAmountUsed || 0);
    const payableDueVal = Math.max(0, Number(order.total || 0) - walletUsedVal);
    const cashTenderedVal = Number(order.paymentDetails?.cashTendered ?? payableDueVal ?? 0);
    const changeVal = Number(order.paymentDetails?.changeDue ?? changeReturned ?? 0);
    const receiptTrxId = getOrderTransactionId(order);
    const dateFormatted = order.date
      ? new Date(order.date).toLocaleString()
      : new Date().toLocaleString();

    printWin.document.write(`<!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>POS Receipt - ${escapeReceiptHtml(order.orderNumber || "")}</title>
          <style>
            @page { size: 80mm auto; margin: 4mm; }
            body {
              font-family: 'Courier New', Courier, monospace;
              width: 72mm;
              margin: 0 auto;
              padding: 6px;
              color: #000;
              font-size: 12px;
              line-height: 1.4;
            }
            .center { text-align: center; }
            .hr { border-top: 1px dashed #000; margin: 8px 0; }
            table { width: 100%; border-collapse: collapse; font-size: 11px; }
            .totals td { padding: 2px 0; }
            .grand { font-size: 14px; font-weight: 800; }
          </style>
        </head>
        <body>
          <div class="center">
            <div style="font-size: 15px; font-weight: 800;">${escapeReceiptHtml(storeInfo.storeName)}</div>
            ${storeInfo.phone ? `<div style="font-size: 11px;">Tel: ${escapeReceiptHtml(storeInfo.phone)}</div>` : ""}
            ${storeInfo.email ? `<div style="font-size: 10px;">${escapeReceiptHtml(storeInfo.email)}</div>` : ""}
            <div style="font-size: 11px; font-weight: 700; margin-top: 4px;">POS SALES RECEIPT</div>
          </div>
          <div class="hr"></div>
          <div style="font-size: 11px;">
            <div><strong>Receipt #:</strong> ${escapeReceiptHtml(order.orderNumber || order.id)}</div>
            ${receiptTrxId ? `<div><strong>Trx ID:</strong> ${escapeReceiptHtml(receiptTrxId)}</div>` : ""}
            <div><strong>Date:</strong> ${escapeReceiptHtml(dateFormatted)}</div>
            <div><strong>Customer:</strong> ${escapeReceiptHtml(order.customerName || "Walk-in Customer")}</div>
            ${order.shippingAddress?.phone && order.shippingAddress.phone !== "N/A" ? `<div><strong>Mobile:</strong> ${escapeReceiptHtml(order.shippingAddress.phone)}</div>` : ""}
            ${order.customerEmail ? `<div><strong>Email:</strong> ${escapeReceiptHtml(order.customerEmail)}</div>` : ""}
            <div><strong>Payment:</strong> ${escapeReceiptHtml(String(order.paymentMethod || "COD").toUpperCase())} (${escapeReceiptHtml(order.paymentStatus || "completed")})</div>
          </div>
          <div class="hr"></div>
          <table>
            <thead>
              <tr style="border-bottom: 1px solid #000;">
                <th style="text-align: left; padding-bottom: 3px;">Item</th>
                <th style="text-align: right; padding-bottom: 3px;">Total</th>
              </tr>
            </thead>
            <tbody>${itemsRows}</tbody>
          </table>
          <div class="hr"></div>
          <table class="totals">
            <tr>
              <td>Subtotal:</td>
              <td style="text-align: right;">${escapeReceiptHtml(formatPrice(itemsSub))}</td>
            </tr>
            ${discountAmt > 0 ? `<tr><td>Discount:</td><td style="text-align: right;">-${escapeReceiptHtml(formatPrice(discountAmt))}</td></tr>` : ""}
            ${taxAmt > 0 ? `<tr><td>${escapeReceiptHtml(taxLabelText)}${order.taxMode === "inclusive" ? " (incl.)" : ""}:</td><td style="text-align: right;">${escapeReceiptHtml(formatPrice(taxAmt))}</td></tr>` : ""}
            ${walletUsedVal > 0 ? `<tr><td>Wallet Adjusted:</td><td style="text-align: right;">-${escapeReceiptHtml(formatPrice(walletUsedVal))}</td></tr>` : ""}
            <tr class="grand">
              <td style="padding-top: 4px;">${walletUsedVal > 0 ? "REMAINING PAID:" : "NET TOTAL:"}</td>
              <td style="text-align: right; padding-top: 4px;">${escapeReceiptHtml(formatPrice(walletUsedVal > 0 ? payableDueVal : Number(order.total || 0)))}</td>
            </tr>
            ${order.paymentMethod === "cod" ? `
              <tr><td>Cash Tendered:</td><td style="text-align: right;">${escapeReceiptHtml(formatPrice(cashTenderedVal))}</td></tr>
              <tr><td>Change Returned:</td><td style="text-align: right;">${escapeReceiptHtml(formatPrice(changeVal))}</td></tr>
            ` : ""}
          </table>
          <div class="hr"></div>
          <div class="center" style="font-size: 10px;">
            <div>Thank you for shopping with ${escapeReceiptHtml(storeInfo.storeName)}!</div>
            <div>Please keep this receipt for warranty &amp; support.</div>
          </div>
          <script>
            window.onload = function() {
              setTimeout(function() { window.print(); }, 250);
            };
          </script>
        </body>
      </html>`);
    printWin.document.close();
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const manage = p.manageStock ?? true;
      if (inStockOnly && manage && p.stock <= 0) return false;
      if (selectedCategory !== "all") {
        const cats = (p.categories || []).map((c) => c.toLowerCase());
        if (!cats.includes(selectedCategory.toLowerCase())) return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || "").toLowerCase().includes(q) ||
        (p.brand || "").toLowerCase().includes(q)
      );
    });
  }, [products, searchQuery, selectedCategory, inStockOnly]);

  useEffect(() => {
    const updateCols = () => {
      const w = window.innerWidth;
      if (isFullscreen) {
        if (w >= 1536) setCatalogCols(6);
        else if (w >= 1280) setCatalogCols(5);
        else if (w >= 768) setCatalogCols(4);
        else if (w >= 640) setCatalogCols(3);
        else setCatalogCols(2);
      } else {
        if (w >= 1280) setCatalogCols(4);
        else if (w >= 640) setCatalogCols(3);
        else setCatalogCols(2);
      }
    };
    updateCols();
    window.addEventListener("resize", updateCols);
    return () => window.removeEventListener("resize", updateCols);
  }, [isFullscreen]);

  const pageSize = catalogCols * 2; // Strictly 2 rows per page
  const totalCatalogPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));

  useEffect(() => {
    setCatalogPage(1);
  }, [searchQuery, selectedCategory, inStockOnly]);

  useEffect(() => {
    if (catalogPage > totalCatalogPages) {
      setCatalogPage(totalCatalogPages);
    }
  }, [catalogPage, totalCatalogPages]);

  const paginatedProducts = useMemo(() => {
    const start = (catalogPage - 1) * pageSize;
    return filteredProducts.slice(start, start + pageSize);
  }, [filteredProducts, catalogPage, pageSize]);

  const HISTORY_PAGE_SIZE = 50;

  const filteredHistoryOrders = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return recentOrders.filter((ord) => {
      if (
        historyMethodFilter !== "all" &&
        ord.paymentMethod.toLowerCase() !== historyMethodFilter.toLowerCase()
      ) {
        return false;
      }
      if (
        historyStatusFilter !== "all" &&
        ord.paymentStatus.toLowerCase() !== historyStatusFilter.toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      const trx = (ord.trxId || "").toLowerCase();
      return (
        ord.orderNumber.toLowerCase().includes(q) ||
        ord.id.toLowerCase().includes(q) ||
        trx.includes(q) ||
        ord.customerName.toLowerCase().includes(q) ||
        ord.customerPhone.toLowerCase().includes(q) ||
        ord.customerEmail.toLowerCase().includes(q) ||
        ord.paymentMethod.toLowerCase().includes(q)
      );
    });
  }, [recentOrders, historySearch, historyMethodFilter, historyStatusFilter]);

  const totalHistoryPages = Math.max(1, Math.ceil(filteredHistoryOrders.length / HISTORY_PAGE_SIZE));

  useEffect(() => {
    setHistoryPage(1);
  }, [historySearch, historyMethodFilter, historyStatusFilter]);

  useEffect(() => {
    if (historyPage > totalHistoryPages) {
      setHistoryPage(totalHistoryPages);
    }
  }, [historyPage, totalHistoryPages]);

  const paginatedHistoryOrders = useMemo(() => {
    const start = (historyPage - 1) * HISTORY_PAGE_SIZE;
    return filteredHistoryOrders.slice(start, start + HISTORY_PAGE_SIZE);
  }, [filteredHistoryOrders, historyPage]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    const qDigits = q.replace(/[^0-9]/g, "");
    const qNorm = qDigits.startsWith("880") && qDigits.length >= 13 ? `0${qDigits.slice(3)}` : qDigits;
    if (!q) return customers.slice(0, 40);
    return customers
      .filter((c) => {
        const nameMatch = (c.name || "").toLowerCase().includes(q);
        const emailMatch = (c.email || "").toLowerCase().includes(q);
        const rawPhone = (c.mobileNumber || "").toLowerCase();
        const phoneDigits = rawPhone.replace(/[^0-9]/g, "");
        const phoneNorm =
          phoneDigits.startsWith("880") && phoneDigits.length >= 13
            ? `0${phoneDigits.slice(3)}`
            : phoneDigits;
        const phoneMatch =
          rawPhone.includes(q) ||
          (qDigits.length >= 3 && (phoneDigits.includes(qDigits) || phoneNorm.includes(qNorm)));
        return nameMatch || emailMatch || phoneMatch;
      })
      .slice(0, 40);
  }, [customers, customerSearch]);

  const activeCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );

  const isWalkInCustomer = isNewCustomerMode
    ? !newCustomer.email.trim() && !newCustomer.phone.trim()
    : selectedCustomerId === "walk-in" || !activeCustomer;

  const toggleNotificationChannel = (
    channel: "email" | "whatsapp" | "sms",
    gatewayEnabled: boolean,
    label: string
  ) => {
    if (isWalkInCustomer) {
      toast({
        title: "Not Applicable for Walk-in Customer",
        description: "Select or add a customer with phone/email to enable receipt notifications.",
      });
      return;
    }
    if (!gatewayEnabled) {
      toast({
        variant: "destructive",
        title: `${label} Disabled`,
        description: `Enable ${label} in Notification Settings first.`,
      });
      return;
    }
    if (!sendNotifications) {
      setSendNotifications(true);
      setSelectedNotifChannels((prev) => ({ ...prev, [channel]: true }));
    } else {
      setSelectedNotifChannels((prev) => ({ ...prev, [channel]: !prev[channel] }));
    }
  };

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    cart.forEach((item) => map.set(item.product.id, item.quantity));
    return map;
  }, [cart]);

  const subtotal = useMemo(
    () =>
      Math.round(
        cart.reduce((sum, item) => sum + Number(item.product.price || 0) * item.quantity, 0) * 100
      ) / 100,
    [cart]
  );

  const couponDiscount = useMemo(() => {
    if (!appliedCoupon || subtotal <= 0) return 0;
    if (appliedCoupon.minOrderAmount > 0 && subtotal < appliedCoupon.minOrderAmount) return 0;
    let d =
      appliedCoupon.discountType === "percentage"
        ? (subtotal * appliedCoupon.discountAmount) / 100
        : Math.min(appliedCoupon.discountAmount, subtotal);
    if (appliedCoupon.maxDiscount && appliedCoupon.maxDiscount > 0 && d > appliedCoupon.maxDiscount) {
      d = appliedCoupon.maxDiscount;
    }
    return Math.round(d * 100) / 100;
  }, [appliedCoupon, subtotal]);

  const parsedManualDiscount = useMemo(() => {
    const val = Math.max(0, Number(manualDiscount || 0) || 0);
    return Math.min(val, Math.max(0, subtotal - couponDiscount));
  }, [manualDiscount, subtotal, couponDiscount]);

  const membershipDiscount = useMemo(() => {
    if (!activeMembership || activeMembership.discountPercent <= 0 || subtotal <= 0) return 0;
    const raw = Math.round(((subtotal * activeMembership.discountPercent) / 100) * 100) / 100;
    return Math.min(raw, Math.max(0, subtotal - couponDiscount - parsedManualDiscount));
  }, [activeMembership, subtotal, couponDiscount, parsedManualDiscount]);

  // Automatic membership lookup by entered mobile number or selected customer's phone
  useEffect(() => {
    const phoneToLookup = (
      membershipMobileInput.trim() ||
      (isNewCustomerMode ? newCustomer.phone : activeCustomer?.mobileNumber || "")
    ).trim();
    const digits = phoneToLookup.replace(/[^0-9]/g, "");
    if (digits.length < 7) {
      setActiveMembership(null);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsCheckingMembership(true);
      try {
        const headers = await getAuthHeaders();
        const res = await fetch(`/api/admin/memberships/lookup?mobile=${encodeURIComponent(phoneToLookup)}`, {
          headers,
          cache: "no-store",
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled) {
          if (data?.found && data?.active && data?.membership) {
            setActiveMembership(data.membership);
          } else {
            setActiveMembership(null);
          }
        }
      } catch {
        if (!cancelled) setActiveMembership(null);
      } finally {
        if (!cancelled) setIsCheckingMembership(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [membershipMobileInput, isNewCustomerMode, newCustomer.phone, activeCustomer?.mobileNumber]);

  const netTotal = useMemo(
    () => Math.max(0, Math.round((subtotal - couponDiscount - parsedManualDiscount - membershipDiscount) * 100) / 100),
    [subtotal, couponDiscount, parsedManualDiscount, membershipDiscount]
  );

  // Tax mirrors the server calculation in /api/admin/pos so the bill matches the receipt.
  // Each line is taxed at its category rate; discounts are spread proportionally.
  const tax = useMemo(() => {
    const ratio = subtotal > 0 ? netTotal / subtotal : 1;
    return computeTax(
      taxSettings,
      netTotal,
      0,
      cart.map((item) => ({
        amount: Math.round(item.product.price * item.quantity * ratio * 100) / 100,
        categories: item.product.categories,
      }))
    );
  }, [taxSettings, netTotal, subtotal, cart]);
  const grandTotal = useMemo(() => computeTaxedTotal(netTotal, 0, tax), [netTotal, tax]);

  const activeWalletBalance =
    !isNewCustomerMode && activeCustomer ? Math.max(0, Number(activeCustomer.walletBalance || 0)) : 0;
  const maxUsablePosWallet = Math.max(0, Math.min(activeWalletBalance, grandTotal));
  const parsedPosWalletInput = Math.max(0, Number(posWalletInput || 0) || 0);
  const posWalletApplied =
    !isWalkInCustomer && activeWalletBalance > 0 && (usePosWallet || selectedPaymentMethod === "wallet")
      ? Math.round(
          Math.min(
            maxUsablePosWallet,
            posWalletInput.trim() === "" || selectedPaymentMethod === "wallet"
              ? maxUsablePosWallet
              : parsedPosWalletInput
          ) * 100
        ) / 100
      : 0;
  const payableAfterWallet = Math.max(0, Math.round((grandTotal - posWalletApplied) * 100) / 100);

  const totalUnits = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const numericCashTendered = Number(cashTendered || payableAfterWallet) || 0;
  const changeDue =
    selectedPaymentMethod === "cod" && paymentStatus === "completed" && payableAfterWallet > 0
      ? Math.max(0, Math.round((numericCashTendered - payableAfterWallet) * 100) / 100)
      : 0;

  const addProductToCart = (product: PosProduct) => {
    const manage = product.manageStock ?? true;
    const currentQty = cartQtyMap.get(product.id) || 0;
    if (manage && currentQty >= product.stock) {
      toast({
        variant: "destructive",
        title: "Stock Limit Reached",
        description:
          product.stock <= 0
            ? `${product.name} is currently out of stock.`
            : `Only ${product.stock} unit(s) available in inventory.`,
      });
      return;
    }
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          const manage = item.product.manageStock ?? true;
          if (manage && nextQty > item.product.stock) {
            toast({
              variant: "destructive",
              title: "Insufficient Stock",
              description: `Only ${item.product.stock} unit(s) available for ${item.product.name}.`,
            });
            return item;
          }
          return { ...item, quantity: nextQty };
        })
        .filter(Boolean) as PosCartItem[]
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((item) => item.product.id !== productId));
  };

  // Print a barcode label for a single catalog product straight from the POS grid
  const printProductLabel = (product: PosProduct) => {
    if (!product.barcode) {
      toast({
        variant: "destructive",
        title: "No Barcode",
        description: `"${product.name}" has no barcode yet. Generate one in Products → Barcode Studio.`,
      });
      return;
    }
    const ok = printBarcodeSheet({
      items: [
        {
          value: product.barcode,
          name: product.name,
          subtitle: product.sku,
          price: formatPrice(product.price),
          symbology: (product.barcodeSymbology as any) || "CODE128",
        },
      ],
      presetId: "thermal-50x25",
      copies: 1,
      showName: true,
      showPrice: true,
      showCodeText: true,
      barHeight: 9,
      storeName: storeInfo.storeName,
      title: `Label - ${product.name}`,
    });
    if (!ok) {
      toast({
        variant: "destructive",
        title: "Popup Blocked",
        description: "Allow popups in your browser to print barcode labels.",
      });
    }
  };

  const clearRegister = () => {
    setCart([]);
    setAppliedCoupon(null);
    setCouponInput("");
    setManualDiscount("");
    setCashTendered("");
    setGatewayReference("");
    setUsePosWallet(false);
    setPosWalletInput("");
    setSelectedPaymentMethod((prev) => (prev === "wallet" ? "cod" : prev));
    setOrderNotes("");
  };

  // Barcode / Exact SKU scan support on Enter key
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    const q = normalizeScannedCode(searchQuery);
    if (!q) return;
    const exactMatch = products.find(
      (p) =>
        (p.barcode || "").toUpperCase() === q ||
        p.sku.toUpperCase() === q ||
        p.id.toUpperCase() === q
    );
    if (exactMatch) {
      e.preventDefault();
      addProductToCart(exactMatch);
      setSearchQuery("");
      toast({
        title: "Scanned to Cart",
        description: `${exactMatch.name} added to register.`,
      });
    } else {
      e.preventDefault();
      toast({
        variant: "destructive",
        title: "Barcode Not Found",
        description: `No product matches "${q}". Check the label or search by product name.`,
      });
    }
  };

  const handleApplyCoupon = () => {
    const clean = couponInput.trim().toUpperCase();
    if (!clean) {
      setAppliedCoupon(null);
      return;
    }
    const found = coupons.find((c) => c.code.toUpperCase() === clean);
    if (!found) {
      toast({
        variant: "destructive",
        title: "Invalid Coupon",
        description: `No active coupon found with code "${clean}".`,
      });
      return;
    }
    if (found.minOrderAmount > 0 && subtotal < found.minOrderAmount) {
      toast({
        variant: "destructive",
        title: "Minimum Spend Required",
        description: `Subtotal must be at least ${formatPrice(found.minOrderAmount)} to use ${found.code}.`,
      });
      return;
    }
    setAppliedCoupon(found);
    toast({
      title: "Coupon Applied",
      description: `Promo ${found.code} is active on this POS bill.`,
    });
  };

  const handleCompleteSale = async (autoPrintPos = false) => {
    if (cart.length === 0) {
      toast({
        variant: "destructive",
        title: "Empty Register",
        description: "Add at least 1 product before completing checkout.",
      });
      return;
    }

    if (selectedPaymentMethod === "wallet" && isWalkInCustomer) {
      toast({
        variant: "destructive",
        title: "Customer Required for Wallet",
        description: "Select an existing customer to pay from Wallet Balance.",
      });
      return;
    }

    if (selectedPaymentMethod === "wallet" && activeWalletBalance < grandTotal) {
      toast({
        variant: "destructive",
        title: "Insufficient Wallet Balance",
        description: `Available wallet balance (${formatPrice(activeWalletBalance)}) is less than Total (${formatPrice(grandTotal)}). Keep Cash Counter/Card selected and toggle "Adjust from Wallet" for partial payment.`,
      });
      return;
    }

    if (
      selectedPaymentMethod === "cod" &&
      paymentStatus === "completed" &&
      payableAfterWallet > 0 &&
      cashTendered.trim() !== "" &&
      numericCashTendered < payableAfterWallet
    ) {
      toast({
        variant: "destructive",
        title: "Insufficient Cash Tendered",
        description: `Received cash (${formatPrice(numericCashTendered)}) is less than Remaining Payable (${formatPrice(payableAfterWallet)}).`,
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const customerPayload = isNewCustomerMode
        ? {
            name: newCustomer.name.trim() || "Walk-in Customer",
            phone: newCustomer.phone.trim(),
            email: newCustomer.email.trim(),
          }
        : activeCustomer
          ? {
              id: activeCustomer.id,
              name: activeCustomer.name,
              phone: activeCustomer.mobileNumber,
              email: activeCustomer.email,
              country: activeCustomer.country,
            }
          : {
              id: "walk-in",
              name: "Walk-in Customer",
              phone: "",
              email: "",
            };

      const headers = {
        ...(await getAuthHeaders()),
        "Content-Type": "application/json",
      };
      const res = await fetch("/api/admin/pos", {
        method: "POST",
        headers,
        body: JSON.stringify({
          items: cart.map((item) => ({
            productId: item.product.id,
            quantity: item.quantity,
          })),
          customer: customerPayload,
          paymentMethod:
            posWalletApplied > 0 && payableAfterWallet === 0 ? "wallet" : selectedPaymentMethod,
          paymentStatus:
            posWalletApplied > 0 && payableAfterWallet === 0 ? "completed" : paymentStatus,
          walletAmountUsed: posWalletApplied,
          cashTendered: cashTendered.trim() === "" ? payableAfterWallet : numericCashTendered,
          gatewayReference: gatewayReference.trim(),
          couponCode: appliedCoupon?.code || "",
          manualDiscount: parsedManualDiscount,
          membershipMobile: membershipMobileInput.trim() || (isNewCustomerMode ? newCustomer.phone : activeCustomer?.mobileNumber || ""),
          fulfillmentStatus,
          sendNotifications: isWalkInCustomer ? false : sendNotifications,
          notificationChannels: isWalkInCustomer
            ? { email: false, whatsapp: false, sms: false }
            : selectedNotifChannels,
          notes: orderNotes.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "POS checkout failed");
      }

      setCompletedSale({
        order: data.order,
        invoiceUrl: data.invoiceUrl,
        changeDue: Number(data.changeDue || 0),
        walletAmountUsed: Number(data.walletAmountUsed || 0),
        payableDue: Number(data.payableDue ?? data.order?.total ?? 0),
        pointsEarned: Number(data.pointsEarned || 0),
        lowStockTriggered: Array.isArray(data.lowStockTriggered) ? data.lowStockTriggered : [],
        notificationResult: data.notificationResult || null,
      });

      setMobileRegisterOpen(false);
      clearRegister();
      setIsNewCustomerMode(false);
      setNewCustomer({ name: "", phone: "", email: "" });
      await loadPosWorkspace(true);

      if (autoPrintPos && data.order) {
        printPosThermalReceipt(data.order, Number(data.changeDue || 0));
      }

      toast({
        title: `Sale Completed • ${data.order?.orderNumber}`,
        description: "Inventory, customer profile, and order ledger synced successfully.",
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Checkout Error",
        description: err?.message || "Could not process POS order.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderGatewayIcon = (id: PaymentMethod) => {
    switch (id) {
      case "cod":
        return <Banknote className="h-4 w-4 shrink-0" />;
      case "card":
      case "stripe":
        return <CreditCard className="h-4 w-4 shrink-0" />;
      case "bkash":
      case "sslcommerz":
        return <Smartphone className="h-4 w-4 shrink-0" />;
      default:
        return <Wallet className="h-4 w-4 shrink-0" />;
    }
  };

  const registerContent = (
    <div className="flex flex-col h-full min-h-0 flex-1 bg-card">
      {/* Register Header */}
      <div className="px-3.5 py-2.5 border-b border-border/70 bg-gradient-to-r from-violet-500/10 via-primary/5 to-fuchsia-500/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-7 w-7 rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex items-center justify-center shrink-0">
            <Receipt className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-foreground leading-tight truncate">POS Register</h2>
            <p className="text-[11px] text-muted-foreground">
              {totalUnits} item{totalUnits === 1 ? "" : "s"} in bill
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {cart.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={clearRegister}
              title="Clear Register"
              aria-label="Clear Register"
              className="h-8 w-8 rounded-lg text-destructive hover:text-destructive hover:bg-destructive/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button
            type="button"
            size="icon"
            onClick={() => setHistoryOpen(true)}
            title={`POS Receipts (${recentOrders.length})`}
            aria-label={`POS Receipts (${recentOrders.length})`}
            className="relative h-8 w-8 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white hover:opacity-90 border-0 shadow-xs"
          >
            <History className="h-3.5 w-3.5" />
            {recentOrders.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center shadow-xs">
                {recentOrders.length}
              </span>
            )}
          </Button>
          <Button
            type="button"
            size="icon"
            disabled={isRefreshing}
            onClick={() => void loadPosWorkspace(true)}
            title="Sync Inventory"
            aria-label="Sync Inventory"
            className="h-8 w-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white hover:opacity-90 border-0 shadow-xs"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")} />
          </Button>
          <Button
            type="button"
            size="icon"
            onClick={() => void toggleFullscreen()}
            title={isFullscreen ? "Restore Size" : "Full Screen"}
            aria-label={isFullscreen ? "Restore Size" : "Full Screen"}
            className="h-8 w-8 rounded-lg bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white hover:opacity-90 border-0 shadow-xs"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>
      </div>

      {/* Scrollable Checkout Form + Cart */}
      <div
        onScroll={handleAutoHideScroll}
        className="flex-1 min-h-0 overflow-y-auto pos-scrollbar p-3 space-y-3"
      >
        {/* 1. Compact Connected Customer Selector */}
        <div className="space-y-1.5 rounded-xl border border-border/80 bg-muted/20 p-2.5">
          {isNewCustomerMode ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold flex items-center gap-1 text-foreground">
                  <UserPlus className="h-3 w-3 text-primary" />
                  New POS Customer
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsNewCustomerMode(false)}
                  className="h-6 px-2 text-[10px] rounded-md gap-1"
                >
                  <Users className="h-3 w-3" /> Existing
                </Button>
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                <Input
                  value={newCustomer.name}
                  onChange={(e) => setNewCustomer((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Full name"
                  className="h-8 text-xs rounded-lg bg-background"
                />
                <Input
                  value={newCustomer.phone}
                  onChange={(e) => setNewCustomer((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="+8801..."
                  className="h-8 text-xs rounded-lg bg-background"
                />
                <Input
                  type="email"
                  value={newCustomer.email}
                  onChange={(e) => setNewCustomer((p) => ({ ...p, email: e.target.value }))}
                  placeholder="Email"
                  className="h-8 text-xs rounded-lg bg-background"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <div className="relative w-[42%] min-w-0">
                  <Search className="h-3.5 w-3.5 text-primary/70 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    name="pos_customer_filter"
                    type="search"
                    autoComplete="new-password"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Name / Mobile / Email"
                    style={{ paddingLeft: "1.9rem" }}
                    className="h-7 text-[11px] rounded-lg bg-background"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <Select
                    value={selectedCustomerId}
                    onValueChange={(val) => {
                      setSelectedCustomerId(val);
                      setUsePosWallet(false);
                      setPosWalletInput("");
                      if (val === "walk-in" && selectedPaymentMethod === "wallet") {
                        setSelectedPaymentMethod("cod");
                      }
                    }}
                  >
                    <SelectTrigger className="h-7 text-[11px] rounded-lg bg-background px-2">
                      <SelectValue placeholder="Walk-in Customer" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="walk-in">Walk-in Customer</SelectItem>
                      {filteredCustomers.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name} {c.mobileNumber ? `• ${c.mobileNumber}` : ""} • Wallet: {formatPrice(Number(c.walletBalance || 0))}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setIsNewCustomerMode(true);
                    setUsePosWallet(false);
                    setPosWalletInput("");
                    if (selectedPaymentMethod === "wallet") setSelectedPaymentMethod("cod");
                  }}
                  title="Add New Customer"
                  className="h-7 px-2.5 text-[10px] font-bold rounded-lg gap-1 shrink-0 bg-gradient-to-r from-indigo-600 to-violet-600 text-white hover:opacity-90 border-0 shadow-xs"
                >
                  <UserPlus className="h-3 w-3" />
                  New
                </Button>
              </div>

              {/* Live Customer Suggestions Dropdown */}
              {customerSearch.trim().length > 0 && (
                <div className="rounded-xl border border-primary/25 bg-background shadow-lg overflow-hidden divide-y divide-border/50 max-h-52 overflow-y-auto z-30 relative">
                  {filteredCustomers.length > 0 ? (
                    filteredCustomers.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSelectedCustomerId(c.id);
                          setCustomerSearch("");
                          setUsePosWallet(false);
                          setPosWalletInput("");
                          if (c.mobileNumber) {
                            setMembershipMobileInput(c.mobileNumber);
                          }
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-primary/8 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-foreground truncate">{c.name}</p>
                          <p className="text-[10px] text-muted-foreground truncate">
                            {[c.mobileNumber, c.email].filter(Boolean).join(" • ") || "Registered Customer"}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Badge className="text-[9px] px-1.5 py-0 border-0 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono">
                            {formatPrice(Number(c.walletBalance || 0))}
                          </Badge>
                          <Badge variant="secondary" className="text-[9px] px-1.5 py-0">
                            {Number(c.points || 0)} pts
                          </Badge>
                        </div>
                      </button>
                    ))
                  ) : (
                    <div className="px-3 py-2.5 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span>No matching customer found</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const q = customerSearch.trim();
                          setIsNewCustomerMode(true);
                          setNewCustomer((p) => ({
                            ...p,
                            ...(q.includes("@") ? { email: q } : /^\+?[\d\s-]+$/.test(q) ? { phone: q } : { name: q }),
                          }));
                          setCustomerSearch("");
                        }}
                        className="h-6 px-2 text-[10px] rounded-md gap-1 cursor-pointer"
                      >
                        <UserPlus className="h-3 w-3" /> Add New
                      </Button>
                    </div>
                  )}
                </div>
              )}
              {activeCustomer && (
                <div className="flex items-center justify-between gap-2 text-[10px] px-2 py-1.5 rounded-lg bg-primary/5 border border-primary/15 flex-wrap">
                  <span className="truncate font-medium text-foreground">
                    {activeCustomer.name} • {activeCustomer.mobileNumber || activeCustomer.email || "Registered"}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Badge className="text-[9px] px-1.5 py-0 border-0 bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-mono">
                      Wallet: {formatPrice(activeWalletBalance)}
                    </Badge>
                    <Badge variant="secondary" className="text-[9px] px-1.5 py-0">
                      {activeCustomer.points.toLocaleString()} Pts
                    </Badge>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Membership Mobile Lookup & Auto Discount Pill */}
          <div className="mt-1.5 space-y-1">
            <div className="relative">
              <Crown className="h-3 w-3 text-amber-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={membershipMobileInput}
                onChange={(e) => setMembershipMobileInput(e.target.value)}
                placeholder="Membership Mobile # (auto discount)"
                style={{ paddingLeft: "1.8rem" }}
                className="h-7 text-[11px] rounded-lg bg-background border-amber-500/30 focus-visible:ring-amber-500/30"
              />
              {isCheckingMembership && (
                <Loader2 className="h-3 w-3 animate-spin text-amber-500 absolute right-2.5 top-1/2 -translate-y-1/2" />
              )}
            </div>
            {activeMembership && (
              <div className="flex items-center justify-between gap-2 text-[10px] px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-amber-500/15 via-violet-500/10 to-fuchsia-500/15 border border-amber-500/40">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Crown className="h-3 w-3 text-amber-500 shrink-0" />
                  <span className="font-bold text-foreground truncate">
                    {activeMembership.planName}
                  </span>
                  <span className="text-[9px] font-mono text-muted-foreground hidden sm:inline">
                    {activeMembership.cardNumber}
                  </span>
                </div>
                <Badge className="text-[9px] px-1.5 py-0 border-0 bg-gradient-to-r from-amber-500 to-orange-500 text-white font-bold shrink-0">
                  {activeMembership.discountPercent}% AUTO OFF
                </Badge>
              </div>
            )}
          </div>
        </div>

        {/* 2. Cart Items List */}
        <div className="space-y-2">
          <Label className="text-xs font-bold flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <ShoppingCart className="h-3.5 w-3.5 text-primary" />
              Selected Products
            </span>
            <span className="text-muted-foreground font-normal">{cart.length} line(s)</span>
          </Label>

          {cart.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-6 text-center space-y-1.5 bg-muted/10">
              <ShoppingBag className="h-6 w-6 text-muted-foreground/60 mx-auto" />
              <p className="text-xs font-semibold text-foreground">Register is empty</p>
              <p className="text-[11px] text-muted-foreground">
                Tap any product card or scan a SKU to start billing.
              </p>
            </div>
          ) : (
            <div
              onScroll={handleAutoHideScroll}
              className="space-y-2 max-h-[260px] overflow-y-auto pos-scrollbar pr-0.5"
            >
              {cart.map(({ product, quantity }) => (
                <div
                  key={product.id}
                  className="flex items-center gap-2.5 rounded-xl border border-border/80 bg-background p-2"
                >
                  <div className="h-11 w-11 rounded-lg border bg-white dark:bg-secondary/30 p-1 shrink-0 flex items-center justify-center overflow-hidden">
                    <Image
                      src={product.images?.[0] || "https://placehold.co/120x120.png"}
                      alt={product.name}
                      width={48}
                      height={48}
                      unoptimized
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-foreground truncate">{product.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {formatPrice(product.price)} × {quantity} ={" "}
                      <strong className="text-primary">{formatPrice(product.price * quantity)}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      onClick={() => updateCartQty(product.id, -1)}
                      className="h-7 w-7 rounded-lg"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="h-3 w-3" />
                    </Button>
                    <span className="w-6 text-center text-xs font-bold tabular-nums">{quantity}</span>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      onClick={() => updateCartQty(product.id, 1)}
                      className="h-7 w-7 rounded-lg"
                      aria-label="Increase quantity"
                    >
                      <Plus className="h-3 w-3" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => removeFromCart(product.id)}
                      className="h-7 w-7 rounded-lg text-muted-foreground hover:text-destructive"
                      aria-label="Remove item"
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 3. Promo Coupon & Counter Discount (Compact) */}
        <div className="space-y-1.5 rounded-xl border border-border/80 bg-muted/20 p-2.5">
          <div className="flex items-center gap-1.5">
            <Tag className="h-3.5 w-3.5 text-primary shrink-0" />
            <Input
              name="pos_coupon_code"
              autoComplete="new-password"
              data-lpignore="true"
              data-1p-ignore="true"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
              placeholder="Promo code"
              className="h-7 text-[11px] font-mono rounded-lg bg-background flex-1 min-w-0"
            />
            <Button
              type="button"
              size="sm"
              onClick={handleApplyCoupon}
              className="h-7 px-2.5 text-[11px] font-bold rounded-lg shrink-0 bg-gradient-to-r from-amber-500 to-orange-600 text-white hover:opacity-90 border-0 shadow-xs"
            >
              Apply
            </Button>
          </div>

          {coupons.length > 0 && (
            <div
              onScroll={handleAutoHideScroll}
              className="flex items-center gap-1 overflow-x-auto pos-scrollbar pb-0.5"
            >
              {coupons.slice(0, 4).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setCouponInput(c.code);
                    setAppliedCoupon(c);
                  }}
                  className={cn(
                    "text-[10px] font-mono px-1.5 py-0.5 rounded-md border whitespace-nowrap transition-colors shrink-0",
                    appliedCoupon?.code === c.code
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background hover:border-primary/50"
                  )}
                >
                  {c.code} ({c.discountType === "percentage" ? `${c.discountAmount}%` : formatPrice(c.discountAmount)})
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <Input
              type="number"
              min={0}
              value={manualDiscount}
              onChange={(e) => setManualDiscount(e.target.value)}
              placeholder="Flat discount (৳)"
              aria-label="Counter Discount"
              className="h-7 text-[11px] rounded-lg bg-background"
            />
            <Input
              value={orderNotes}
              onChange={(e) => setOrderNotes(e.target.value)}
              placeholder="Order / Warranty note"
              aria-label="Order Note"
              className="h-7 text-[11px] rounded-lg bg-background"
            />
          </div>
        </div>

        {/* 4. Connected Payment Gateways */}
        <div className="space-y-2.5 rounded-xl border border-border/80 bg-muted/20 p-3">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-bold flex items-center gap-1.5">
              <CreditCard className="h-3.5 w-3.5 text-primary" />
              Payment Gateway
            </Label>
            <Select
              value={paymentStatus}
              onValueChange={(v) => setPaymentStatus(v as "completed" | "pending")}
            >
              <SelectTrigger className="h-6 w-[112px] text-[10px] rounded-md bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="completed">Paid Now</SelectItem>
                <SelectItem value="pending">Pay Later / Due</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {!isNewCustomerMode && activeCustomer && (
            <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="pos-adjust-wallet"
                  className={cn(
                    "flex items-center gap-1.5 text-[11px] font-bold text-foreground",
                    activeWalletBalance > 0 ? "cursor-pointer" : "opacity-60 cursor-not-allowed"
                  )}
                >
                  <Checkbox
                    id="pos-adjust-wallet"
                    disabled={activeWalletBalance <= 0}
                    checked={usePosWallet || selectedPaymentMethod === "wallet"}
                    onCheckedChange={(checked) => {
                      const on = Boolean(checked);
                      setUsePosWallet(on);
                      if (on) {
                        setSelectedPaymentMethod("wallet");
                        setPosWalletInput(maxUsablePosWallet > 0 ? String(maxUsablePosWallet) : "");
                        setGatewayReference((prev) =>
                          prev && prev.startsWith("WAL-") ? prev : generateTransactionId("wallet")
                        );
                      } else {
                        setPosWalletInput("");
                        setSelectedPaymentMethod((prev) => (prev === "wallet" ? "cod" : prev));
                        setGatewayReference((prev) => (prev.startsWith("WAL-") ? "" : prev));
                      }
                    }}
                  />
                  <Wallet className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  <span>Adjust Wallet Balance</span>
                </label>
                <span className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-300">
                  {formatPrice(activeWalletBalance)}
                </span>
              </div>
              {(usePosWallet || selectedPaymentMethod === "wallet") && activeWalletBalance > 0 && (
                <div className="flex items-center gap-1.5">
                  <Input
                    type="number"
                    min="0"
                    max={maxUsablePosWallet}
                    step="0.01"
                    disabled={selectedPaymentMethod === "wallet"}
                    value={selectedPaymentMethod === "wallet" ? String(maxUsablePosWallet) : posWalletInput}
                    onChange={(e) => setPosWalletInput(e.target.value)}
                    placeholder={`Max ${maxUsablePosWallet}`}
                    className="h-7 text-[11px] font-mono rounded-lg bg-background flex-1"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={selectedPaymentMethod === "wallet"}
                    onClick={() => setPosWalletInput(String(maxUsablePosWallet))}
                    className="h-7 px-2 text-[10px] font-bold rounded-lg shrink-0"
                  >
                    Max
                  </Button>
                </div>
              )}
            </div>
          )}

          <Select
            value={selectedPaymentMethod}
            onValueChange={(v) => {
              const nextMethod = v as PaymentMethod;
              setSelectedPaymentMethod(nextMethod);
              if (nextMethod === "wallet") {
                setUsePosWallet(true);
                setPosWalletInput(maxUsablePosWallet > 0 ? String(maxUsablePosWallet) : "");
                setGatewayReference((prev) =>
                  prev && prev.startsWith("WAL-") ? prev : generateTransactionId("wallet")
                );
              } else {
                setGatewayReference((prev) => (prev.startsWith("WAL-") ? "" : prev));
              }
            }}
          >
            <SelectTrigger className="h-9 text-xs rounded-lg bg-background">
              <SelectValue placeholder="Cash Counter" />
            </SelectTrigger>
            <SelectContent>
              {activeCustomer && activeWalletBalance > 0 && (
                <SelectItem value="wallet">
                  <span className="flex items-center gap-2">
                    <Wallet className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span className="font-semibold">Customer Wallet Balance</span>
                    <span className="text-[10px] text-emerald-600 font-semibold">
                      ({formatPrice(activeWalletBalance)})
                    </span>
                  </span>
                </SelectItem>
              )}
              {(gateways.length > 0
                ? gateways
                : ([
                    {
                      id: "cod",
                      label: "Cash Counter",
                      subtitle: "Instant Cash Settlement",
                      enabled: true,
                      isConfigured: true,
                    },
                    {
                      id: "card",
                      label: "POS Card / Bank",
                      subtitle: "Visa / Mastercard / Debit Terminal",
                      enabled: true,
                      isConfigured: true,
                    },
                  ] as PosGateway[])
              ).map((gw) => (
                <SelectItem key={gw.id} value={gw.id}>
                  <span className="flex items-center gap-2">
                    {renderGatewayIcon(gw.id)}
                    <span className="font-semibold">{gw.label}</span>
                    {gw.enabled && gw.id !== "cod" && gw.id !== "card" && (
                      <span className="text-[10px] text-emerald-600 font-semibold">(Active)</span>
                    )}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {payableAfterWallet === 0 && posWalletApplied > 0 && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 flex items-center justify-between">
              <span>Covered 100% by Customer Wallet</span>
              <span className="font-mono font-bold">-{formatPrice(posWalletApplied)}</span>
            </div>
          )}

          {selectedPaymentMethod === "cod" && payableAfterWallet > 0 ? (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-[11px] font-semibold">Cash Received</Label>
                {paymentStatus === "completed" && (
                  <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                    Change: {formatPrice(changeDue)}
                  </span>
                )}
              </div>
              <Input
                type="number"
                min={0}
                value={cashTendered}
                onChange={(e) => setCashTendered(e.target.value)}
                placeholder={payableAfterWallet > 0 ? String(payableAfterWallet) : "0"}
                className="h-8 text-xs font-mono rounded-lg bg-background"
              />
              {payableAfterWallet > 0 && (
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setCashTendered(String(payableAfterWallet))}
                    className="text-[10px] font-semibold px-2 py-0.5 rounded bg-background border hover:border-primary"
                  >
                    Exact
                  </button>
                  {[500, 1000, 2000, 5000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() =>
                        setCashTendered(String((Number(cashTendered || 0) || 0) + amt))
                      }
                      className="text-[10px] font-mono px-2 py-0.5 rounded bg-background border hover:border-primary"
                    >
                      +{amt}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : selectedPaymentMethod !== "cod" ? (
            <div className="space-y-1.5 pt-1">
              <Label className="text-[11px] font-semibold">
                {selectedPaymentMethod === "wallet"
                  ? "Wallet Transaction ID (Auto-Generated)"
                  : "Gateway Reference / TrxID / Card Auth"}
              </Label>
              <Input
                value={gatewayReference}
                onChange={(e) => setGatewayReference(e.target.value)}
                placeholder={
                  selectedPaymentMethod === "wallet"
                    ? "Auto-filled WAL-... Trx ID"
                    : "Optional TrxID or terminal approval code"
                }
                className="h-8 text-xs font-mono rounded-lg bg-background"
              />
              {selectedPaymentMethod === "wallet" && payableAfterWallet > 0 && grandTotal > 0 && (
                <p className="text-[10px] font-medium text-amber-700 dark:text-amber-300">
                  Remaining {formatPrice(payableAfterWallet)} due — switch Payment Gateway to Cash Counter or Card to split payment.
                </p>
              )}
            </div>
          ) : null}
        </div>
      </div>

      {/* Pinned Totals, Checkout & POS Print Footer */}
      <div className="border-t border-border/80 bg-muted/30 p-3.5 space-y-2.5 shrink-0">
        <div className="space-y-1 text-xs">
          <div className="flex justify-between text-muted-foreground">
            <span>Subtotal ({totalUnits} items)</span>
            <span className="font-medium text-foreground">{formatPrice(subtotal)}</span>
          </div>
          {(couponDiscount > 0 || parsedManualDiscount > 0) && (
            <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-medium">
              <span>Discount {appliedCoupon ? `(${appliedCoupon.code})` : ""}</span>
              <span>-{formatPrice(couponDiscount + parsedManualDiscount)}</span>
            </div>
          )}
          {membershipDiscount > 0 && activeMembership && (
            <div className="flex justify-between text-amber-600 dark:text-amber-400 font-semibold">
              <span>
                Member {activeMembership.planName} ({activeMembership.discountPercent}%)
              </span>
              <span>-{formatPrice(membershipDiscount)}</span>
            </div>
          )}
          {tax.applied && (
            <div className="flex justify-between text-muted-foreground">
              <span>
                {taxLineLabel(tax)}
                {tax.mode === "inclusive" && <span className="ml-1 text-[10px]">(included)</span>}
              </span>
              <span className="font-medium text-foreground">{formatPrice(tax.amount)}</span>
            </div>
          )}
          {posWalletApplied > 0 && (
            <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
              <span>Wallet Adjusted</span>
              <span>-{formatPrice(posWalletApplied)}</span>
            </div>
          )}
          <Separator className="my-1" />
          <div className="flex justify-between items-baseline">
            <span className="text-sm font-bold text-foreground">
              {posWalletApplied > 0 ? "Remaining Payable" : "Total Payable"}
            </span>
            <span className="text-xl font-black text-primary">{formatPrice(payableAfterWallet)}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            onClick={() => void handleCompleteSale(false)}
            disabled={cart.length === 0 || isSubmitting}
            className="h-10 rounded-xl font-bold text-xs sm:text-sm gap-1.5 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white hover:opacity-95 shadow-md border-0"
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span>Checkout</span>
          </Button>
          <Button
            type="button"
            onClick={() => void handleCompleteSale(true)}
            disabled={cart.length === 0 || isSubmitting}
            className="h-10 rounded-xl font-bold text-xs sm:text-sm gap-1.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white hover:opacity-95 shadow-md border-0"
          >
            <Printer className="h-4 w-4 shrink-0" />
            <span>POS Print</span>
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div
      onScroll={isFullscreen ? handleAutoHideScroll : undefined}
      className={cn(
        "select-none [&_input]:select-text [&_textarea]:select-text selection:bg-primary/20 selection:text-foreground [&_*]:selection:bg-primary/20 [&_*]:selection:text-foreground pb-24 lg:pb-6 transition-all",
        isFullscreen && "fixed inset-0 z-50 bg-background overflow-y-auto pos-scrollbar lg:overflow-hidden p-3 sm:p-4 pb-24 lg:pb-4"
      )}
    >
      {/* Main Split-Screen POS Workbench */}
      <div
        className={cn(
          "flex flex-col lg:flex-row lg:items-start gap-4 xl:gap-5",
          isFullscreen && "lg:h-full"
        )}
      >
        {/* Left Column: Top POS Header + Connected Stats + Catalog Grid */}
        <div
          onScroll={isFullscreen ? handleAutoHideScroll : undefined}
          className={cn(
            "flex-1 min-w-0 flex flex-col gap-4",
            isFullscreen
              ? "lg:h-full lg:overflow-y-auto pos-scrollbar lg:pr-1"
              : "lg:min-h-[calc(100vh-6rem)]"
          )}
        >
          {/* Top POS Command Header */}
          <div className="rounded-2xl border border-border/80 bg-card px-4 py-3 sm:px-5 shadow-xs">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-600 via-primary to-fuchsia-600 text-white flex items-center justify-center shadow-sm shrink-0">
                  <Store className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <h1 className="font-headline text-lg sm:text-xl font-bold tracking-tight text-foreground truncate">
                    Point of Sale (POS) Terminal
                  </h1>
                  <p className="text-[11px] sm:text-xs text-muted-foreground truncate">
                    Live synced with Inventory, Customers, Payment Gateways, Club Points &amp; Notifications.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between xl:justify-end gap-2 shrink-0">
                {/* Compact Auto Receipt Notification Icons & Fulfillment Toggle */}
                <div className="flex items-center gap-1.5 rounded-xl border border-border/80 bg-muted/30 px-2.5 h-9">
                  <button
                    type="button"
                    onClick={() => {
                      if (isWalkInCustomer) {
                        toast({
                          title: "Not Applicable for Walk-in Customer",
                          description: "Select or add a customer with phone/email to send receipt notifications.",
                        });
                        return;
                      }
                      setSendNotifications((v) => !v);
                    }}
                    title={
                      isWalkInCustomer
                        ? "Auto Receipt Notifications: N/A for Walk-in Customer"
                        : sendNotifications
                          ? "Auto Receipt Notifications: ON (click to turn OFF)"
                          : "Auto Receipt Notifications: OFF (click to turn ON)"
                    }
                    aria-label="Toggle auto receipt notifications"
                    aria-disabled={isWalkInCustomer}
                    className={cn(
                      "h-6 w-6 rounded-lg flex items-center justify-center transition-colors",
                      isWalkInCustomer
                        ? "bg-muted/60 text-muted-foreground/40 cursor-not-allowed"
                        : sendNotifications
                          ? "bg-primary text-primary-foreground shadow-2xs"
                          : "bg-muted text-muted-foreground"
                    )}
                  >
                    <Bell className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleNotificationChannel("email", notifChannels.smtpEnabled, "SMTP Email")}
                    title={
                      isWalkInCustomer
                        ? "Email Receipt: N/A for Walk-in Customer"
                        : !notifChannels.smtpEnabled
                          ? "Email Receipt (Disabled in Settings)"
                          : sendNotifications && selectedNotifChannels.email
                            ? "Email Receipt: SELECTED (click to deselect)"
                            : "Email Receipt: NOT SELECTED (click to select)"
                    }
                    aria-label="Toggle email receipt notification"
                    aria-disabled={isWalkInCustomer || !notifChannels.smtpEnabled}
                    className={cn(
                      "h-6 w-6 rounded-lg border flex items-center justify-center transition-all",
                      isWalkInCustomer || !notifChannels.smtpEnabled
                        ? "border-border/50 bg-muted/40 text-muted-foreground/40 cursor-not-allowed"
                        : sendNotifications && selectedNotifChannels.email
                          ? "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/30"
                          : "border-border/70 bg-background text-muted-foreground hover:border-primary/40"
                    )}
                  >
                    <Mail className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleNotificationChannel("whatsapp", notifChannels.whatsappEnabled, "WhatsApp Gateway")}
                    title={
                      isWalkInCustomer
                        ? "WhatsApp Receipt: N/A for Walk-in Customer"
                        : !notifChannels.whatsappEnabled
                          ? "WhatsApp Receipt (Disabled in Settings)"
                          : sendNotifications && selectedNotifChannels.whatsapp
                            ? "WhatsApp Receipt: SELECTED (click to deselect)"
                            : "WhatsApp Receipt: NOT SELECTED (click to select)"
                    }
                    aria-label="Toggle WhatsApp receipt notification"
                    aria-disabled={isWalkInCustomer || !notifChannels.whatsappEnabled}
                    className={cn(
                      "h-6 w-6 rounded-lg border flex items-center justify-center transition-all",
                      isWalkInCustomer || !notifChannels.whatsappEnabled
                        ? "border-border/50 bg-muted/40 text-muted-foreground/40 cursor-not-allowed"
                        : sendNotifications && selectedNotifChannels.whatsapp
                          ? "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/30"
                          : "border-border/70 bg-background text-muted-foreground hover:border-primary/40"
                    )}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleNotificationChannel("sms", notifChannels.smsEnabled, "SMS Gateway")}
                    title={
                      isWalkInCustomer
                        ? "SMS Receipt: N/A for Walk-in Customer"
                        : !notifChannels.smsEnabled
                          ? "SMS Receipt (Disabled in Settings)"
                          : sendNotifications && selectedNotifChannels.sms
                            ? "SMS Receipt: SELECTED (click to deselect)"
                            : "SMS Receipt: NOT SELECTED (click to select)"
                    }
                    aria-label="Toggle SMS receipt notification"
                    aria-disabled={isWalkInCustomer || !notifChannels.smsEnabled}
                    className={cn(
                      "h-6 w-6 rounded-lg border flex items-center justify-center transition-all",
                      isWalkInCustomer || !notifChannels.smsEnabled
                        ? "border-border/50 bg-muted/40 text-muted-foreground/40 cursor-not-allowed"
                        : sendNotifications && selectedNotifChannels.sms
                          ? "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/30"
                          : "border-border/70 bg-background text-muted-foreground hover:border-primary/40"
                    )}
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                  </button>
                  <div className="h-4 w-px bg-border mx-0.5 hidden sm:block" />
                  <Select
                    value={fulfillmentStatus}
                    onValueChange={(v) => setFulfillmentStatus(v as "Delivered" | "Processing")}
                  >
                    <SelectTrigger
                      title="Order status upon POS completion"
                      className="h-6 border-0 bg-transparent px-1.5 text-[11px] font-semibold focus:ring-0 w-[104px] hidden sm:flex"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Delivered">Delivered</SelectItem>
                      <SelectItem value="Processing">Processing</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Mobile quick action icons (< lg) since Register is a drawer on mobile */}
                <div className="flex lg:hidden items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => setHistoryOpen(true)}
                    title={`POS Receipts (${recentOrders.length})`}
                    aria-label={`POS Receipts (${recentOrders.length})`}
                    className="relative rounded-xl h-9 w-9"
                  >
                    <History className="h-4 w-4" />
                    {recentOrders.length > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-primary text-primary-foreground text-[9px] font-bold flex items-center justify-center">
                        {recentOrders.length}
                      </span>
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    disabled={isRefreshing}
                    onClick={() => void loadPosWorkspace(true)}
                    title="Sync Inventory"
                    aria-label="Sync Inventory"
                    className="rounded-xl h-9 w-9"
                  >
                    <RefreshCw className={cn("h-4 w-4", isRefreshing && "animate-spin")} />
                  </Button>
                  <Button
                    type="button"
                    variant={isFullscreen ? "default" : "outline"}
                    size="icon"
                    onClick={() => void toggleFullscreen()}
                    title={isFullscreen ? "Restore Size" : "Full Screen"}
                    aria-label={isFullscreen ? "Restore Size" : "Full Screen"}
                    className="rounded-xl h-9 w-9"
                  >
                    {isFullscreen ? (
                      <Minimize2 className="h-4 w-4" />
                    ) : (
                      <Maximize2 className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            <div className="rounded-xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/15 via-teal-500/10 to-emerald-500/5 p-3 shadow-xs flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                  Today&apos;s POS Sales
                </p>
                <p className="text-base sm:text-lg font-extrabold text-emerald-700 dark:text-emerald-300 mt-0.5 truncate">
                  {formatPrice(stats.todaySales)}
                </p>
                <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80">
                  {stats.todayOrdersCount} transaction{stats.todayOrdersCount === 1 ? "" : "s"}
                </p>
              </div>
              <span className="h-8 w-8 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Banknote className="h-4 w-4" />
              </span>
            </div>

            <div className="rounded-xl border border-blue-500/30 bg-gradient-to-br from-blue-500/15 via-indigo-500/10 to-sky-500/5 p-3 shadow-xs flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-blue-800 dark:text-blue-300">
                  Cash vs Digital
                </p>
                <p className="text-xs sm:text-sm font-extrabold text-blue-700 dark:text-blue-300 mt-0.5 truncate">
                  {formatPrice(stats.cashSalesToday)} / {formatPrice(stats.digitalSalesToday)}
                </p>
                <p className="text-[11px] text-blue-700/80 dark:text-blue-400/80">Counter split today</p>
              </div>
              <span className="h-8 w-8 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <CreditCard className="h-4 w-4" />
              </span>
            </div>

            <div className="rounded-xl border border-amber-500/30 bg-gradient-to-br from-amber-500/15 via-orange-500/10 to-rose-500/5 p-3 shadow-xs flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                  Catalog Inventory
                </p>
                <p className="text-base sm:text-lg font-extrabold text-amber-700 dark:text-amber-300 mt-0.5 truncate">
                  {products.length} SKUs
                </p>
                <p className="text-[11px] font-medium text-amber-700/85 dark:text-amber-400/90">
                  {stats.lowStockCount} low stock (&le;5)
                </p>
              </div>
              <span className="h-8 w-8 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Package className="h-4 w-4" />
              </span>
            </div>

            <div className="rounded-xl border border-violet-500/30 bg-gradient-to-br from-violet-500/15 via-primary/10 to-fuchsia-500/10 p-3 shadow-xs flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-violet-800 dark:text-violet-300">
                  Customers &amp; Loyalty
                </p>
                <p className="text-base sm:text-lg font-extrabold text-violet-700 dark:text-violet-300 mt-0.5 truncate">
                  {customers.length} Linked
                </p>
                <p className="text-[11px] text-violet-700/80 dark:text-violet-400/80 flex items-center gap-1">
                  <Sparkles className="h-3 w-3 shrink-0" /> Auto Club Points ON
                </p>
              </div>
              <span className="h-8 w-8 rounded-lg bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Users className="h-4 w-4" />
              </span>
            </div>
          </div>
          <Card
            className={cn(
              "sticky z-20 rounded-2xl border-border/80 bg-card/95 backdrop-blur-md shadow-sm",
              isFullscreen ? "top-0" : "top-20"
            )}
          >
            <CardContent className="p-3">
              {/* Search / Barcode Input + Category Dropdown + Stock Toggle */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <div className="relative flex-1 min-w-0">
                  <Barcode className="h-4 w-4 text-primary absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    ref={searchInputRef}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={handleSearchKeyDown}
                    placeholder="Scan barcode or search product name, brand, SKU…"
                    style={{ paddingLeft: "2.25rem" }}
                    className="h-10 rounded-xl"
                  />
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                    <SelectTrigger className="h-10 flex-1 sm:w-[205px] rounded-xl text-xs font-semibold bg-background/80">
                      <SelectValue placeholder={`All Products (${products.length})`} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Products ({products.length})</SelectItem>
                      {categories.map((cat) => (
                        <SelectItem key={cat.id} value={cat.name}>
                          {cat.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setInStockOnly((v) => !v)}
                    className={cn(
                      "h-10 rounded-xl px-4 text-xs font-bold shrink-0 border-0 shadow-xs text-white transition-opacity hover:opacity-90",
                      inStockOnly
                        ? "bg-gradient-to-r from-emerald-500 to-teal-600"
                        : "bg-gradient-to-r from-indigo-600 to-blue-600"
                    )}
                  >
                    {inStockOnly ? "In Stock Only ✓" : "All Stock"}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Products Grid */}
          {isLoading ? (
            <div
              className={cn(
                "grid gap-3",
                isFullscreen
                  ? "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6"
                  : "grid-cols-2 sm:grid-cols-3 xl:grid-cols-4"
              )}
            >
              {Array.from({ length: pageSize }).map((_, idx) => (
                <div key={idx} className="rounded-2xl border bg-card p-3 space-y-2.5">
                  <Skeleton className="h-28 w-full rounded-xl" />
                  <Skeleton className="h-4 w-4/5" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <Card className="rounded-2xl border-dashed p-10 text-center space-y-2">
              <Package className="h-8 w-8 text-muted-foreground/60 mx-auto" />
              <p className="text-sm font-semibold text-foreground">No matching catalog items</p>
              <p className="text-xs text-muted-foreground">
                Try clearing your search query or toggling In Stock filter.
              </p>
            </Card>
          ) : (
            <div className="flex-1 flex flex-col gap-4">
              <div
                className={cn(
                  "grid gap-3",
                  isFullscreen
                    ? "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6"
                    : "grid-cols-2 sm:grid-cols-3 xl:grid-cols-4"
                )}
              >
                {paginatedProducts.map((product) => {
                  const manage = product.manageStock ?? true;
                  const outOfStock = manage && product.stock <= 0;
                  const lowStock = manage && product.stock > 0 && product.stock <= 5;
                  const inCartQty = cartQtyMap.get(product.id) || 0;

                  return (
                    <button
                      key={product.id}
                      type="button"
                      disabled={outOfStock}
                      onClick={() => addProductToCart(product)}
                      className={cn(
                        "group text-left rounded-2xl border bg-card p-2.5 transition-colors duration-150 flex flex-col justify-between gap-2 shadow-2xs",
                        outOfStock
                          ? "opacity-55 cursor-not-allowed border-border"
                          : inCartQty > 0
                            ? "border-primary ring-2 ring-primary/20 shadow-sm"
                            : "border-border/80 hover:border-primary/40"
                      )}
                    >
                      <div className="space-y-2 w-full">
                        <div className="relative aspect-square rounded-xl bg-white dark:bg-secondary/25 border border-border/50 overflow-hidden p-2 flex items-center justify-center">
                          <Image
                            src={product.images?.[0] || "https://placehold.co/300x300.png"}
                            alt={product.name}
                            width={200}
                            height={200}
                            unoptimized
                            className="h-full w-full object-contain group-hover:scale-105 transition-transform duration-200"
                          />
                          {inCartQty > 0 && (
                            <span className="absolute top-1.5 right-1.5 h-6 min-w-6 px-1.5 rounded-full bg-primary text-primary-foreground text-[11px] font-extrabold flex items-center justify-center shadow-sm">
                              {inCartQty}
                            </span>
                          )}
                          <span
                            className={cn(
                              "absolute top-1.5 left-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold shadow-2xs",
                              outOfStock
                                ? "bg-destructive/90 text-white"
                                : lowStock
                                  ? "bg-amber-500 text-white"
                                  : "bg-emerald-600/90 text-white"
                            )}
                          >
                            {outOfStock
                              ? "Out of Stock"
                              : manage
                                ? `${product.stock} left`
                                : "Unlimited"}
                          </span>
                        </div>

                        <div className="space-y-0.5">
                          {product.sku && (
                            <p className="text-[10px] font-mono text-muted-foreground truncate">
                              {product.sku}
                            </p>
                          )}
                          <h3 className="text-xs sm:text-sm font-semibold text-foreground line-clamp-2 leading-snug">
                            {product.name}
                          </h3>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 w-full pt-1.5 border-t border-border/50">
                        <span className="text-xs sm:text-sm font-extrabold text-primary truncate min-w-0">
                          {formatPrice(product.price)}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <span
                            role="button"
                            tabIndex={0}
                            title={product.barcode ? `Print label (${product.barcode})` : "No barcode assigned"}
                            aria-label={`Print barcode label for ${product.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              printProductLabel(product);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.stopPropagation();
                                e.preventDefault();
                                printProductLabel(product);
                              }
                            }}
                            className={cn(
                              "h-6 w-6 rounded-full flex items-center justify-center border transition-colors",
                              product.barcode
                                ? "border-border bg-background text-foreground hover:border-primary hover:text-primary"
                                : "border-border/50 bg-muted/40 text-muted-foreground/50"
                            )}
                          >
                            <Barcode className="h-3 w-3" />
                          </span>
                          <span className="h-6 w-6 shrink-0 rounded-full bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex items-center justify-center shadow-2xs group-hover:scale-105 transition-transform duration-150">
                            <Plus className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* 2-Row Catalog Pagination */}
              {filteredProducts.length > 0 && (
                <div className="mt-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card px-4 py-2.5 shadow-2xs">
                  <p className="text-xs text-muted-foreground">
                    Showing{" "}
                    <strong className="text-foreground">
                      {(catalogPage - 1) * pageSize + 1}
                    </strong>
                    –
                    <strong className="text-foreground">
                      {Math.min(catalogPage * pageSize, filteredProducts.length)}
                    </strong>{" "}
                    of <strong className="text-foreground">{filteredProducts.length}</strong>{" "}
                    products (2 rows/page)
                  </p>

                  {totalCatalogPages > 1 && (
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={catalogPage <= 1}
                        onClick={() => setCatalogPage((p) => Math.max(1, p - 1))}
                        className="h-8 px-2.5 rounded-lg text-xs gap-1"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        Prev
                      </Button>

                      <div className="flex items-center gap-1">
                        {Array.from({ length: totalCatalogPages }, (_, i) => i + 1)
                          .filter(
                            (p) =>
                              p === 1 ||
                              p === totalCatalogPages ||
                              Math.abs(p - catalogPage) <= 1
                          )
                          .map((p, idx, arr) => (
                            <React.Fragment key={p}>
                              {idx > 0 && arr[idx - 1] !== p - 1 && (
                                <span className="px-1 text-xs text-muted-foreground">...</span>
                              )}
                              <Button
                                type="button"
                                size="sm"
                                variant={catalogPage === p ? "default" : "outline"}
                                onClick={() => setCatalogPage(p)}
                                className="h-8 w-8 p-0 rounded-lg text-xs font-semibold"
                              >
                                {p}
                              </Button>
                            </React.Fragment>
                          ))}
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={catalogPage >= totalCatalogPages}
                        onClick={() =>
                          setCatalogPage((p) => Math.min(totalCatalogPages, p + 1))
                        }
                        className="h-8 px-2.5 rounded-lg text-xs gap-1"
                      >
                        Next
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Sticky POS Register Panel (Desktop >= lg, aligned to very top) */}
        <div
          className={cn(
            "hidden lg:flex flex-col w-[370px] xl:w-[415px] shrink-0",
            isFullscreen ? "h-full" : "sticky top-20 h-[calc(100vh-6rem)]"
          )}
        >
          <div className="rounded-2xl border border-border/80 overflow-hidden shadow-sm flex flex-col h-full min-h-0">
            {registerContent}
          </div>
        </div>
      </div>

      {/* Mobile / Tablet Sticky Bottom Checkout Bar (< lg) */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-border bg-card/95 backdrop-blur-md px-4 py-3 shadow-lg">
        <div className="container mx-auto flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium text-muted-foreground">
              {totalUnits} item{totalUnits === 1 ? "" : "s"} in POS bill
            </p>
            <p className="text-lg font-black text-primary leading-tight">
              {formatPrice(payableAfterWallet)}
            </p>
          </div>
          <Button
            type="button"
            onClick={() => setMobileRegisterOpen(true)}
            className="h-10 px-5 rounded-xl font-bold text-xs gap-2 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white shadow-md"
          >
            <Receipt className="h-4 w-4" />
            Open Register ({totalUnits})
          </Button>
        </div>
      </div>

      {/* Mobile Register Drawer */}
      <Sheet open={mobileRegisterOpen} onOpenChange={setMobileRegisterOpen}>
        <SheetContent side="right" className="w-full sm:max-w-md p-0 flex flex-col">
          <SheetHeader className="sr-only">
            <SheetTitle>POS Counter Register</SheetTitle>
          </SheetHeader>
          {registerContent}
        </SheetContent>
      </Sheet>

      {/* Recent POS Receipts Modal */}
      <Dialog
        open={historyOpen}
        onOpenChange={(open) => {
          setHistoryOpen(open);
          if (open) {
            setHistoryPage(1);
            setHistorySearch("");
            setHistoryMethodFilter("all");
            setHistoryStatusFilter("all");
          }
        }}
      >
        <DialogContent className="w-[calc(100%-2rem)] max-w-5xl h-[88vh] max-h-[88vh] rounded-2xl flex flex-col overflow-hidden p-5 sm:p-6">
          <DialogHeader className="shrink-0 min-w-0 pr-7">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <DialogTitle className="flex items-center gap-2.5 flex-wrap">
                  <span className="h-8 w-8 rounded-xl bg-gradient-to-br from-violet-600 via-primary to-fuchsia-600 text-white flex items-center justify-center shadow-xs shrink-0">
                    <History className="h-4 w-4" />
                  </span>
                  <span>Recent POS Transactions</span>
                  <Badge className="text-[11px] font-bold border-0 bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-2xs px-2.5 py-0.5 rounded-full">
                    {filteredHistoryOrders.length === recentOrders.length
                      ? `${recentOrders.length} total`
                      : `${filteredHistoryOrders.length} / ${recentOrders.length}`}
                  </Badge>
                </DialogTitle>
                <DialogDescription>
                  Direct receipts synced with Orders, Payments, and Customer Directory (50 rows per page).
                </DialogDescription>
              </div>

              {/* Search & Filter Controls */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                <div className="relative w-full sm:w-[220px]">
                  <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="Name, mobile, email, Trx ID..."
                    style={{ paddingLeft: "1.9rem", paddingRight: historySearch ? "1.75rem" : undefined }}
                    className="h-9 rounded-xl text-xs bg-background"
                  />
                  {historySearch && (
                    <button
                      type="button"
                      onClick={() => setHistorySearch("")}
                      aria-label="Clear transaction search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Select value={historyMethodFilter} onValueChange={setHistoryMethodFilter}>
                    <SelectTrigger className="h-9 w-full sm:w-[130px] rounded-xl text-xs font-medium bg-background">
                      <SelectValue placeholder="All Methods" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Methods</SelectItem>
                      <SelectItem value="cod">COD / Cash</SelectItem>
                      <SelectItem value="card">Card / Bank</SelectItem>
                      <SelectItem value="bkash">bKash</SelectItem>
                      <SelectItem value="sslcommerz">SSLCommerz</SelectItem>
                      <SelectItem value="stripe">Stripe</SelectItem>
                      <SelectItem value="paypal">PayPal</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={historyStatusFilter} onValueChange={setHistoryStatusFilter}>
                    <SelectTrigger className="h-9 w-full sm:w-[118px] rounded-xl text-xs font-medium bg-background">
                      <SelectValue placeholder="All Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Status</SelectItem>
                      <SelectItem value="completed">Completed</SelectItem>
                      <SelectItem value="pending">Pending</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          </DialogHeader>
          <div
            ref={historyScrollRef}
            onScroll={handleAutoHideScroll}
            className="flex-1 min-h-0 overflow-y-auto pos-scrollbar space-y-2 py-2 pr-1"
          >
            {recentOrders.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-12">
                No POS transactions recorded yet.
              </p>
            ) : filteredHistoryOrders.length === 0 ? (
              <div className="text-center py-12 space-y-2.5">
                <p className="text-xs text-muted-foreground">
                  No POS transactions match your search or selected filters.
                </p>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setHistorySearch("");
                    setHistoryMethodFilter("all");
                    setHistoryStatusFilter("all");
                  }}
                  className="h-8 px-3 rounded-xl text-xs font-semibold bg-gradient-to-r from-sky-500 to-blue-600 text-white border-0 shadow-xs"
                >
                  Clear Filters
                </Button>
              </div>
            ) : (
              paginatedHistoryOrders.map((ord, idx) => {
                const rowNum = (historyPage - 1) * HISTORY_PAGE_SIZE + idx + 1;
                const parsedDate = ord.date ? new Date(ord.date) : null;
                const formattedDate =
                  parsedDate && !Number.isNaN(parsedDate.getTime())
                    ? parsedDate.toLocaleString(undefined, {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "";
                const displayPhone =
                  ord.customerPhone && ord.customerPhone !== "N/A" ? ord.customerPhone : "N/A";
                const displayEmail = ord.customerEmail?.trim() ? ord.customerEmail.trim() : "N/A";
                const displayTrxId = ord.trxId?.trim() || "";

                return (
                  <div
                    key={ord.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-border/80 px-3.5 py-2.5 bg-muted/20 hover:bg-muted/35 transition-colors"
                  >
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      <span className="h-6 min-w-7 px-1.5 rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0 shadow-2xs mt-0.5 sm:mt-0">
                        #{rowNum}
                      </span>
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-xs font-bold text-foreground">
                            {ord.orderNumber}
                          </span>
                          <Badge variant="outline" className="text-[10px] uppercase">
                            {ord.paymentMethod}
                          </Badge>
                          <Badge
                            variant={ord.paymentStatus === "completed" ? "default" : "secondary"}
                            className="text-[10px]"
                          >
                            {ord.paymentStatus}
                          </Badge>
                          {displayTrxId && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-violet-500/10 border border-violet-500/25 text-violet-700 dark:text-violet-300 font-mono text-[10px] font-semibold">
                              Trx: {displayTrxId}
                            </span>
                          )}
                          {formattedDate && (
                            <span className="text-[10px] text-muted-foreground">
                              {formattedDate}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-x-3 gap-y-0.5 flex-wrap text-xs text-muted-foreground">
                          <span className="font-medium text-foreground/90">{ord.customerName}</span>
                          <span>
                            Mobile:{" "}
                            <strong className="font-medium text-foreground">{displayPhone}</strong>
                          </span>
                          <span>
                            Email:{" "}
                            <strong className="font-medium text-foreground">{displayEmail}</strong>
                          </span>
                          <span>{ord.itemsCount} item(s)</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 pl-9 sm:pl-0 flex-wrap">
                      <span className="text-sm font-extrabold text-primary mr-1">
                        {formatPrice(ord.total)}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() =>
                          printPosThermalReceipt(ord, Number(ord.paymentDetails?.changeDue || 0))
                        }
                        className="h-8 px-3 rounded-xl text-xs font-semibold gap-1.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white hover:opacity-95 border-0 shadow-xs transition-opacity"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        POS Print
                      </Button>
                      <Button
                        asChild
                        size="sm"
                        className="h-8 px-3 rounded-xl text-xs font-semibold gap-1.5 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white hover:opacity-95 border-0 shadow-xs transition-opacity"
                      >
                        <Link href={`/invoice/${ord.id}`} target="_blank">
                          <Printer className="h-3.5 w-3.5" />
                          A4 Print
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
          <DialogFooter className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:space-x-0 pt-3 border-t border-border/70">
            <div className="flex items-center justify-between sm:justify-start gap-2 flex-wrap">
              <span className="text-xs text-muted-foreground">
                {filteredHistoryOrders.length === 0
                  ? "0 transactions"
                  : `Showing ${(historyPage - 1) * HISTORY_PAGE_SIZE + 1}–${Math.min(
                      historyPage * HISTORY_PAGE_SIZE,
                      filteredHistoryOrders.length
                    )} of ${filteredHistoryOrders.length} (50/page)`}
              </span>
              {filteredHistoryOrders.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    disabled={historyPage <= 1}
                    onClick={() => {
                      setHistoryPage((p) => Math.max(1, p - 1));
                      historyScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="h-8 px-3 rounded-lg text-xs font-semibold gap-1 bg-gradient-to-r from-sky-500 to-blue-600 text-white hover:opacity-95 disabled:opacity-40 border-0 shadow-xs transition-opacity"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </Button>
                  <span className="text-xs font-semibold px-2 text-foreground whitespace-nowrap">
                    Page {historyPage} / {totalHistoryPages}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    disabled={historyPage >= totalHistoryPages}
                    onClick={() => {
                      setHistoryPage((p) => Math.min(totalHistoryPages, p + 1));
                      historyScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="h-8 px-3 rounded-lg text-xs font-semibold gap-1 bg-gradient-to-r from-sky-500 to-blue-600 text-white hover:opacity-95 disabled:opacity-40 border-0 shadow-xs transition-opacity"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
            </div>
            <Button
              type="button"
              onClick={() => setHistoryOpen(false)}
              className="h-9 rounded-xl px-5 font-semibold bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white hover:opacity-95 border-0 shadow-sm transition-opacity"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Sale Completed / Print Receipt Modal */}
      <Dialog open={!!completedSale} onOpenChange={(open) => !open && setCompletedSale(null)}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-lg rounded-2xl p-5 sm:p-6 overflow-hidden">
          <DialogHeader className="min-w-0 sm:text-center">
            <div className="mx-auto h-12 w-12 rounded-2xl bg-gradient-to-br from-emerald-500/20 to-teal-500/15 border border-emerald-500/25 text-emerald-600 flex items-center justify-center mb-2 shadow-2xs">
              <Check className="h-6 w-6" />
            </div>
            <DialogTitle className="text-center text-lg font-bold">
              POS Sale Completed!
            </DialogTitle>
            <DialogDescription className="text-center break-words">
              Order <strong className="font-mono text-foreground">{completedSale?.order?.orderNumber}</strong> recorded in Orders, Payments &amp; Inventory.
            </DialogDescription>
          </DialogHeader>

          {completedSale && (
            <div className="space-y-3 py-1 text-xs min-w-0">
              <div className="rounded-xl border border-border/80 bg-muted/25 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-3 min-w-0">
                  <span className="text-muted-foreground shrink-0">Customer:</span>
                  <span className="font-semibold text-foreground truncate text-right">
                    {completedSale.order?.customerName}
                  </span>
                </div>
                {completedSale.order?.shippingAddress?.phone &&
                  completedSale.order.shippingAddress.phone !== "N/A" && (
                    <div className="flex items-center justify-between gap-3 min-w-0">
                      <span className="text-muted-foreground shrink-0">Mobile:</span>
                      <span className="font-medium text-foreground truncate text-right">
                        {completedSale.order.shippingAddress.phone}
                      </span>
                    </div>
                  )}
                {completedSale.order?.customerEmail && (
                  <div className="flex items-center justify-between gap-3 min-w-0">
                    <span className="text-muted-foreground shrink-0">Email:</span>
                    <span className="font-medium text-foreground truncate text-right">
                      {completedSale.order.customerEmail}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3 min-w-0">
                  <span className="text-muted-foreground shrink-0">Trx ID:</span>
                  <span className="font-mono font-bold text-foreground truncate text-right">
                    {getOrderTransactionId(completedSale.order)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 min-w-0">
                  <span className="text-muted-foreground shrink-0">Total Order Value:</span>
                  <span className="font-extrabold text-primary text-sm">
                    {formatPrice(completedSale.order?.total || 0)}
                  </span>
                </div>
                {(completedSale.walletAmountUsed || 0) > 0 && (
                  <div className="flex items-center justify-between gap-3 min-w-0">
                    <span className="text-muted-foreground shrink-0">Wallet Adjusted:</span>
                    <span className="font-bold text-emerald-600">
                      -{formatPrice(completedSale.walletAmountUsed || 0)}
                    </span>
                  </div>
                )}
                {completedSale.changeDue > 0 && (
                  <div className="flex items-center justify-between gap-3 min-w-0">
                    <span className="text-muted-foreground shrink-0">Change Returned:</span>
                    <span className="font-bold text-emerald-600">
                      {formatPrice(completedSale.changeDue)}
                    </span>
                  </div>
                )}
                {completedSale.pointsEarned > 0 && (
                  <div className="flex items-center justify-between gap-3 min-w-0">
                    <span className="text-muted-foreground shrink-0">Club Points Credited:</span>
                    <span className="font-bold text-violet-600">+{completedSale.pointsEarned} pts</span>
                  </div>
                )}
              </div>

              {completedSale.lowStockTriggered.length > 0 && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 flex items-start gap-2 text-amber-800 dark:text-amber-300 min-w-0">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="font-bold">Low Stock Alert Sent:</p>
                    <p className="text-[11px] break-words">{completedSale.lowStockTriggered.join(", ")}</p>
                  </div>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:space-x-0 w-full min-w-0 pt-1">
            <Button
              type="button"
              onClick={() => setCompletedSale(null)}
              className="h-10 rounded-xl w-full px-3 text-xs sm:text-sm font-bold gap-1.5 bg-gradient-to-r from-sky-500 to-blue-600 text-white hover:opacity-95 border-0 shadow-sm transition-opacity"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>New Sale</span>
            </Button>
            {completedSale?.order && (
              <Button
                type="button"
                onClick={() => printPosThermalReceipt(completedSale.order, completedSale.changeDue)}
                className="h-10 rounded-xl w-full px-3 text-xs sm:text-sm font-bold gap-1.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white hover:opacity-95 border-0 shadow-sm transition-opacity"
              >
                <Printer className="h-4 w-4 shrink-0" />
                <span>POS Print (80mm)</span>
              </Button>
            )}
            {completedSale?.invoiceUrl && (
              <Button
                asChild
                className="h-10 rounded-xl w-full px-3 text-xs sm:text-sm font-bold gap-1.5 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white hover:opacity-95 border-0 shadow-sm transition-opacity"
              >
                <Link href={completedSale.invoiceUrl} target="_blank">
                  <Printer className="h-4 w-4 shrink-0" />
                  <span>A4 Invoice</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </Link>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
