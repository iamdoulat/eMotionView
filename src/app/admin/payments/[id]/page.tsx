"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { doc, getDoc, setDoc, docToJSON } from "@/lib/db";
import { db } from "@/lib/db";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ArrowLeft,
  Banknote,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Loader2,
  MapPin,
  Package,
  Printer,
  Receipt,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Truck,
  User,
  XCircle,
} from "lucide-react";
import type { Currency, Order, PaymentStatus } from "@/lib/placeholder-data";
import { formatPrice as formatCurrencyAmount } from "@/lib/currency";
import { useCurrency } from "@/hooks/use-currency";
import { useToast } from "@/hooks/use-toast";
import { getOrderTransactionId } from "@/lib/trx-id";
import { cn } from "@/lib/utils";

const PAYMENT_STATUS_OPTIONS: {
  value: PaymentStatus;
  label: string;
  Icon: typeof CheckCircle2;
  activeClass: string;
}[] = [
  {
    value: "completed",
    label: "Completed",
    Icon: CheckCircle2,
    activeClass: "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600",
  },
  {
    value: "pending",
    label: "Pending",
    Icon: Clock,
    activeClass: "bg-amber-500 hover:bg-amber-600 text-amber-950 border-amber-500",
  },
  {
    value: "refunded",
    label: "Refunded",
    Icon: RotateCcw,
    activeClass: "bg-purple-600 hover:bg-purple-700 text-white border-purple-600",
  },
  {
    value: "failed",
    label: "Failed",
    Icon: XCircle,
    activeClass: "bg-destructive hover:bg-destructive/90 text-destructive-foreground border-destructive",
  },
];

function CopyFieldBox({
  label,
  value,
  copyKey,
  copiedKey,
  onCopy,
}: {
  label: string;
  value: string;
  copyKey: string;
  copiedKey: string | null;
  onCopy: (text: string, key: string) => void;
}) {
  const isCopied = copiedKey === copyKey;
  return (
    <div className="p-3 rounded-lg border bg-muted/20 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <span className="text-[10px] text-muted-foreground uppercase block font-sans tracking-wider">
          {label}
        </span>
        <span className="text-xs font-bold text-foreground font-mono truncate block mt-0.5">
          {value}
        </span>
      </div>
      {value && value !== "N/A" && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => onCopy(value, copyKey)}
          aria-label={`Copy ${label}`}
          className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
        >
          {isCopied ? (
            <Check className="h-3.5 w-3.5 text-emerald-600" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </Button>
      )}
    </div>
  );
}

function renderStatusBadge(status?: string) {
  switch (status?.toLowerCase()) {
    case "completed":
      return (
        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 text-xs gap-1 font-semibold">
          <CheckCircle2 className="h-3.5 w-3.5" /> Completed
        </Badge>
      );
    case "pending":
      return (
        <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30 text-xs gap-1 font-semibold">
          <Clock className="h-3.5 w-3.5" /> Pending
        </Badge>
      );
    case "failed":
      return (
        <Badge variant="destructive" className="text-xs gap-1 font-semibold">
          <XCircle className="h-3.5 w-3.5" /> Failed
        </Badge>
      );
    case "refunded":
      return (
        <Badge className="bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-500/30 text-xs gap-1 font-semibold">
          <RotateCcw className="h-3.5 w-3.5" /> Refunded
        </Badge>
      );
    default:
      return (
        <Badge variant="outline" className="text-xs">
          {status || "Unknown"}
        </Badge>
      );
  }
}

function renderGatewayBadge(method?: string) {
  switch (method?.toLowerCase()) {
    case "bkash":
      return (
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold bg-pink-500/10 text-pink-600 dark:text-pink-400 border border-pink-500/20">
          <Smartphone className="h-3.5 w-3.5" /> bKash Mobile
        </div>
      );
    case "sslcommerz":
      return (
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
          <CreditCard className="h-3.5 w-3.5" /> SSLCommerz
        </div>
      );
    case "cod":
      return (
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
          <Banknote className="h-3.5 w-3.5" /> Cash on Delivery
        </div>
      );
    default:
      return (
        <Badge variant="outline" className="text-xs">
          {method?.toUpperCase() || "Standard"}
        </Badge>
      );
  }
}

function renderFulfillmentBadge(status?: string) {
  switch (status) {
    case "Delivered":
      return (
        <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 text-xs">
          Delivered
        </Badge>
      );
    case "Processing":
      return (
        <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30 text-xs">
          Processing
        </Badge>
      );
    case "Shipped":
      return (
        <Badge className="bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-500/30 text-xs">
          Shipped
        </Badge>
      );
    case "Cancelled":
      return (
        <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30 text-xs">
          Cancelled
        </Badge>
      );
    default:
      return (
        <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30 text-xs">
          {status || "Pending"}
        </Badge>
      );
  }
}

export default function PaymentDetailPage() {
  const params = useParams<{ id: string }>();
  const { toast } = useToast();
  const { currency: storeCurrency } = useCurrency();

  const [order, setOrder] = useState<Order | null | undefined>(undefined);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const fetchOrder = useCallback(async () => {
    if (!params?.id) {
      setOrder(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const orderRef = doc(db, "orders", params.id);
      const docSnap = await getDoc(orderRef);

      if (docSnap.exists()) {
        setOrder(docToJSON(docSnap) as Order);
      } else {
        setOrder(null);
      }
    } catch (error) {
      console.error("Error fetching payment order:", error);
      setOrder(null);
    } finally {
      setIsLoading(false);
    }
  }, [params?.id]);

  useEffect(() => {
    fetchOrder();
  }, [fetchOrder]);

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast({ title: "Copied to clipboard", description: text });
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      toast({ variant: "destructive", title: "Copy failed", description: "Clipboard access denied." });
    }
  };

  const handleUpdatePaymentStatus = async (newStatus: PaymentStatus) => {
    if (!order || isUpdatingStatus) return;
    const currentStatus = (order.paymentStatus || "pending").toLowerCase();
    if (currentStatus === newStatus) return;

    setIsUpdatingStatus(true);
    try {
      const targetId = order.id || (order as any)._id || params.id;
      const updatedDetails = {
        method: order.paymentDetails?.method || order.paymentMethod || "cod",
        ...order.paymentDetails,
        status: newStatus,
        paidAt:
          newStatus === "completed"
            ? order.paymentDetails?.paidAt || new Date().toISOString()
            : order.paymentDetails?.paidAt,
      };

      await setDoc(
        doc(db, "orders", targetId),
        {
          paymentStatus: newStatus,
          paymentDetails: updatedDetails,
        },
        { merge: true }
      );

      setOrder((prev) =>
        prev
          ? {
              ...prev,
              paymentStatus: newStatus,
              paymentDetails: updatedDetails,
            }
          : prev
      );

      toast({
        title: "Payment Status Updated",
        description: `Transaction marked as ${newStatus}.`,
      });
    } catch (error) {
      console.error("Error updating payment status:", error);
      toast({
        variant: "destructive",
        title: "Update Failed",
        description: "Could not update payment status.",
      });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-28 w-full rounded-xl" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <Skeleton className="h-52 w-full rounded-xl" />
            <Skeleton className="h-44 w-full rounded-xl" />
            <Skeleton className="h-64 w-full rounded-xl" />
          </div>
          <div className="space-y-6">
            <Skeleton className="h-48 w-full rounded-xl" />
            <Skeleton className="h-44 w-full rounded-xl" />
            <Skeleton className="h-36 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="space-y-6">
        <Card className="border border-border/80 shadow-xs">
          <CardHeader>
            <CardTitle>Payment Transaction Not Found</CardTitle>
            <CardDescription>
              The requested payment transaction could not be located in the database.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="outline">
              <Link href="/admin/payments">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Payment Transactions
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const orderId = order.id || (order as any)._id || params.id;
  const trxId = getOrderTransactionId(order);
  const effectiveCurrency = (order.currency || storeCurrency || "BDT") as Currency;
  const formatAmount = (val: number) => formatCurrencyAmount(Number(val) || 0, effectiveCurrency);

  const itemsSubtotal = (order.items || []).reduce(
    (sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 1),
    0
  );
  const shippingCost = Number(order.shippingMethod?.cost || 0);
  const couponDiscount = Number(order.couponDiscount || 0);
  const currentPaymentStatus = (order.paymentStatus || "pending").toLowerCase() as PaymentStatus;

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <Card className="border border-border/80 shadow-xs bg-card overflow-hidden">
        <CardContent className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="ghost" size="sm" asChild className="-ml-2 h-8 text-xs">
              <Link href="/admin/payments">
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                Back to Payments
              </Link>
            </Button>

            <div className="flex items-center gap-2 flex-wrap">
              <Button variant="outline" size="sm" asChild className="h-8 text-xs gap-1.5">
                <Link href="/admin/orders">
                  <Package className="h-3.5 w-3.5" />
                  All Orders
                </Link>
              </Button>
              <Button variant="outline" size="sm" asChild className="h-8 text-xs gap-1.5">
                <Link href={`/invoice/${orderId}`} target="_blank">
                  <Printer className="h-3.5 w-3.5" />
                  View Invoice
                  <ExternalLink className="h-3 w-3 opacity-60" />
                </Link>
              </Button>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5 min-w-0">
              <div className="h-11 w-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20 shadow-xs">
                <Receipt className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                    Payment Transaction
                  </h1>
                  <Badge variant="outline" className="font-mono text-xs">
                    #{order.orderNumber}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => handleCopy(trxId, "header-trx")}
                    className="inline-flex items-center gap-1 rounded-md border bg-muted/50 px-2 py-0.5 text-[11px] font-mono text-muted-foreground hover:text-foreground transition-colors"
                    title="Copy Transaction ID"
                  >
                    <span>{trxId}</span>
                    {copiedKey === "header-trx" ? (
                      <Check className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                  </button>
                </div>
                <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Processed on{" "}
                    {order.date ? new Date(order.date).toLocaleString("en-GB") : "N/A"}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              {renderStatusBadge(order.paymentStatus)}
              {renderGatewayBadge(order.paymentMethod)}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left Column: Settlement, Gateway Proof & Order Items */}
        <div className="lg:col-span-2 space-y-6">
          {/* Settlement Information Card */}
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="pb-3 border-b bg-muted/20">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  <CardTitle className="text-base font-bold">Settlement &amp; Breakdown</CardTitle>
                </div>
                <Badge variant="outline" className="font-mono text-[11px]">
                  {effectiveCurrency}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="pt-5 space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl border bg-muted/20">
                  <span className="text-muted-foreground block text-[11px] font-medium">
                    Total Amount
                  </span>
                  <div className="text-lg sm:text-xl font-bold text-foreground mt-1 tabular-nums">
                    {formatAmount(order.total)}
                  </div>
                </div>

                <div className="p-3 rounded-xl border bg-muted/20">
                  <span className="text-muted-foreground block text-[11px] font-medium">
                    Payment Status
                  </span>
                  <div className="mt-1.5">{renderStatusBadge(order.paymentStatus)}</div>
                </div>

                <div className="p-3 rounded-xl border bg-muted/20">
                  <span className="text-muted-foreground block text-[11px] font-medium">
                    Order Status
                  </span>
                  <div className="mt-1.5">{renderFulfillmentBadge(order.status)}</div>
                </div>

                <div className="p-3 rounded-xl border bg-muted/20">
                  <span className="text-muted-foreground block text-[11px] font-medium">
                    Paid Timestamp
                  </span>
                  <div className="mt-1.5 font-mono text-[11px] font-semibold text-foreground">
                    {order.paymentDetails?.paidAt
                      ? new Date(order.paymentDetails.paidAt).toLocaleDateString("en-GB")
                      : currentPaymentStatus === "completed"
                      ? "Settled"
                      : "Awaiting"}
                  </div>
                </div>
              </div>

              <Separator />

              {/* Financial Breakdown */}
              <div className="space-y-2 text-xs sm:text-sm">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>Items Subtotal ({order.items?.length || 0} line items)</span>
                  <span className="font-mono text-foreground">{formatAmount(itemsSubtotal)}</span>
                </div>
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>
                    Shipping ({order.shippingMethod?.title || "Standard Delivery"})
                  </span>
                  <span className="font-mono text-foreground">
                    {shippingCost > 0 ? formatAmount(shippingCost) : "Free"}
                  </span>
                </div>
                {couponDiscount > 0 && (
                  <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
                    <span>
                      Coupon Discount {order.couponCode ? `(${order.couponCode})` : ""}
                    </span>
                    <span className="font-mono">-{formatAmount(couponDiscount)}</span>
                  </div>
                )}
                <Separator className="my-2" />
                <div className="flex items-center justify-between font-bold text-sm sm:text-base text-foreground">
                  <span>Net Transaction Total</span>
                  <span className="font-mono tabular-nums">{formatAmount(order.total)}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* bKash Gateway Details */}
          {order.paymentMethod === "bkash" && order.paymentDetails?.bkash && (
            <Card className="border border-border/80 bg-card shadow-xs">
              <CardHeader className="pb-3 border-b bg-muted/20">
                <div className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-pink-600" />
                  <CardTitle className="text-base font-bold">bKash Gateway Transaction</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <CopyFieldBox
                    label="Payment ID"
                    value={order.paymentDetails.bkash.paymentID || "N/A"}
                    copyKey="bkash-pid"
                    copiedKey={copiedKey}
                    onCopy={handleCopy}
                  />
                  <CopyFieldBox
                    label="bKash TrxID"
                    value={
                      order.paymentDetails.bkash.trxID ||
                      order.paymentDetails.bkash.transactionID ||
                      "N/A"
                    }
                    copyKey="bkash-trx"
                    copiedKey={copiedKey}
                    onCopy={handleCopy}
                  />
                  <CopyFieldBox
                    label="Customer Mobile"
                    value={order.paymentDetails.bkash.customerMsisdn || "N/A"}
                    copyKey="bkash-msisdn"
                    copiedKey={copiedKey}
                    onCopy={handleCopy}
                  />
                  <CopyFieldBox
                    label="Merchant Invoice"
                    value={order.paymentDetails.bkash.merchantInvoiceNumber || order.orderNumber}
                    copyKey="bkash-inv"
                    copiedKey={copiedKey}
                    onCopy={handleCopy}
                  />
                </div>
              </CardContent>
            </Card>
          )}

          {/* SSLCommerz Gateway Details */}
          {order.paymentMethod === "sslcommerz" && order.paymentDetails?.sslcommerz && (
            <Card className="border border-border/80 bg-card shadow-xs">
              <CardHeader className="pb-3 border-b bg-muted/20">
                <div className="flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-blue-600" />
                  <CardTitle className="text-base font-bold">
                    SSLCommerz Transaction Verification
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <CopyFieldBox
                    label="Transaction ID (tran_id)"
                    value={order.paymentDetails.sslcommerz.tran_id || "N/A"}
                    copyKey="ssl-tran"
                    copiedKey={copiedKey}
                    onCopy={handleCopy}
                  />
                  <CopyFieldBox
                    label="Validation ID (val_id)"
                    value={order.paymentDetails.sslcommerz.val_id || "N/A"}
                    copyKey="ssl-val"
                    copiedKey={copiedKey}
                    onCopy={handleCopy}
                  />
                  <CopyFieldBox
                    label="Card Type & Issuer"
                    value={
                      [
                        order.paymentDetails.sslcommerz.card_type,
                        order.paymentDetails.sslcommerz.card_issuer,
                      ]
                        .filter(Boolean)
                        .join(" - ") || "Card"
                    }
                    copyKey="ssl-card"
                    copiedKey={copiedKey}
                    onCopy={handleCopy}
                  />
                  <CopyFieldBox
                    label="Bank Reference"
                    value={order.paymentDetails.sslcommerz.bank_tran_id || "N/A"}
                    copyKey="ssl-bank"
                    copiedKey={copiedKey}
                    onCopy={handleCopy}
                  />
                </div>
              </CardContent>
            </Card>
          )}

          {/* Cash on Delivery Settlement Details */}
          {order.paymentMethod === "cod" && (
            <Card className="border border-border/80 bg-card shadow-xs">
              <CardHeader className="pb-3 border-b bg-muted/20">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Banknote className="h-4 w-4 text-emerald-600" />
                    <CardTitle className="text-base font-bold">
                      Cash on Delivery Settlement
                    </CardTitle>
                  </div>
                  <Badge
                    variant="outline"
                    className="text-[11px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25"
                  >
                    {currentPaymentStatus === "completed" ? "Cash Collected" : "Pay on Delivery"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <CopyFieldBox
                    label="Payment Trx ID"
                    value={trxId}
                    copyKey="cod-trx"
                    copiedKey={copiedKey}
                    onCopy={handleCopy}
                  />
                  <div className="p-3 rounded-lg bg-muted/20 border">
                    <span className="text-[10px] text-muted-foreground uppercase block tracking-wider">
                      {currentPaymentStatus === "completed"
                        ? "Settled Amount"
                        : "Amount to Collect"}
                    </span>
                    <span className="text-sm font-bold text-foreground font-mono block mt-0.5 tabular-nums">
                      {formatAmount(order.total)} ({effectiveCurrency})
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Items Purchased Table */}
          <Card className="border border-border/80 shadow-xs overflow-hidden">
            <CardHeader className="pb-3 border-b bg-muted/20">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base font-bold">Order Items</CardTitle>
                <Badge variant="secondary" className="text-xs">
                  {order.items?.length || 0} {(order.items?.length || 0) === 1 ? "item" : "items"}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="w-full overflow-x-auto">
                <Table>
                  <TableHeader className="bg-muted/40">
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead className="w-16 text-center">Qty</TableHead>
                      <TableHead className="w-28 text-right">Unit Price</TableHead>
                      <TableHead className="w-28 text-right">Subtotal</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(order.items || []).map((item, idx) => (
                      <TableRow key={idx}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-lg border bg-secondary/40 overflow-hidden shrink-0 flex items-center justify-center">
                              {item.image ? (
                                <Image
                                  src={item.image}
                                  alt={item.name}
                                  width={40}
                                  height={40}
                                  className="h-full w-full object-cover"
                                  unoptimized
                                />
                              ) : (
                                <Package className="h-4 w-4 text-muted-foreground" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-xs text-foreground truncate max-w-[260px]">
                                {item.name}
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                {item.sku && (
                                  <span className="text-[10px] font-mono text-muted-foreground">
                                    SKU: {item.sku}
                                  </span>
                                )}
                                <Badge variant="outline" className="text-[9px] px-1.5 py-0">
                                  {item.productType || "Physical"}
                                </Badge>
                              </div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-center font-mono text-xs">
                          {item.quantity}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs whitespace-nowrap">
                          {formatAmount(item.price)}
                        </TableCell>
                        <TableCell className="text-right font-bold text-xs whitespace-nowrap font-mono">
                          {formatAmount(item.price * item.quantity)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Actions, Customer & Delivery */}
        <div className="space-y-6">
          {/* Update Payment Status Card */}
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="pb-3 border-b bg-muted/20">
              <CardTitle className="text-base font-bold">Manage Payment Status</CardTitle>
              <CardDescription className="text-xs">
                Update settlement verification status for this transaction
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {PAYMENT_STATUS_OPTIONS.map(({ value, label, Icon, activeClass }) => {
                  const isActive = currentPaymentStatus === value;
                  return (
                    <Button
                      key={value}
                      type="button"
                      size="sm"
                      variant={isActive ? "default" : "outline"}
                      disabled={isUpdatingStatus || isActive}
                      onClick={() => handleUpdatePaymentStatus(value)}
                      className={cn(
                        "h-9 text-xs font-semibold justify-start gap-1.5",
                        isActive && activeClass
                      )}
                    >
                      {isUpdatingStatus ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                      ) : (
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{label}</span>
                    </Button>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Customer Information Card */}
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="pb-3 border-b bg-muted/20">
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-primary" />
                <CardTitle className="text-base font-bold">Customer Details</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="pt-4 space-y-3.5 text-xs">
              <div className="flex items-center gap-3">
                <Avatar className="h-10 w-10 shrink-0 border">
                  <AvatarImage
                    src={order.customerAvatar}
                    alt={order.customerName}
                    data-ai-hint="person face"
                  />
                  <AvatarFallback>
                    {(order.customerName || "C").charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <strong className="text-foreground text-sm block truncate">
                    {order.customerName}
                  </strong>
                  <span className="text-[11px] font-mono text-muted-foreground truncate block">
                    Customer ID: {order.userId || "Guest"}
                  </span>
                </div>
              </div>

              <Separator />

              <div>
                <span className="text-muted-foreground block">Email Address</span>
                <a
                  href={`mailto:${order.customerEmail}`}
                  className="text-primary hover:underline font-medium break-all"
                >
                  {order.customerEmail}
                </a>
              </div>
              <div>
                <span className="text-muted-foreground block">Phone Number</span>
                <span className="font-mono text-foreground font-medium">
                  {order.shippingAddress?.phone || "N/A"}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Delivery & Shipping Card */}
          {order.shippingAddress && (
            <Card className="border border-border/80 shadow-xs">
              <CardHeader className="pb-3 border-b bg-muted/20">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-rose-500" />
                  <CardTitle className="text-base font-bold">Delivery &amp; Shipping</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="pt-4 space-y-3 text-xs">
                <div className="text-muted-foreground space-y-1 leading-relaxed">
                  <div className="text-foreground font-semibold">
                    {order.shippingAddress.street}
                  </div>
                  <div>
                    {[
                      order.shippingAddress.city,
                      order.shippingAddress.state,
                      order.shippingAddress.zipCode,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </div>
                  <div>{order.shippingAddress.country}</div>
                </div>

                {order.shippingMethod && (
                  <div className="pt-2 border-t flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                      <Truck className="h-3.5 w-3.5" />
                      <span>{order.shippingMethod.title}</span>
                    </span>
                    <Badge variant="outline" className="font-mono text-[11px]">
                      {shippingCost > 0 ? formatAmount(shippingCost) : "Free"}
                    </Badge>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
