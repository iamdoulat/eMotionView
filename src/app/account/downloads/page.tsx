"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { type Order } from "@/lib/placeholder-data";
import { useAuth } from "@/hooks/use-auth";
import { useCurrency } from "@/hooks/use-currency";
import { useToast } from "@/hooks/use-toast";
import { db, collection, query, where, getDocs, docToJSON } from "@/lib/db";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Download,
  Search,
  Lock,
  ExternalLink,
  Copy,
  CheckCheck,
  FileDown,
  PackageCheck,
} from "lucide-react";
import { LoadingSpinner } from "@/components/ui/loading-spinner";

type DigitalPurchaseItem = {
  key: string;
  orderId: string;
  orderNumber: string;
  orderDate: string;
  orderStatus: Order["status"];
  paymentStatus?: Order["paymentStatus"];
  productId: string;
  permalink?: string;
  name: string;
  image: string;
  quantity: number;
  price: number;
  downloadUrl?: string;
  digitalProductNote?: string;
  isUnlocked: boolean;
  isUnavailable: boolean;
};

export default function AccountDownloadsPage() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const { formatPrice } = useCurrency();
  const { toast } = useToast();
  const [orders, setOrders] = useState<Order[]>([]);
  const [isOrdersLoading, setIsOrdersLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthLoading) return;
    if (!user) {
      setOrders([]);
      setIsOrdersLoading(false);
      return;
    }

    let active = true;
    const fetchDigitalOrders = async () => {
      setIsOrdersLoading(true);
      try {
        const ordersQuery = query(collection(db, "orders"), where("userId", "==", user.uid));
        const snapshot = await getDocs(ordersQuery);
        if (!active) return;
        const userOrders = snapshot.docs.map((d) => docToJSON(d) as Order);
        userOrders.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        setOrders(userOrders);
      } catch (error) {
        console.error("Failed to fetch digital downloads:", error);
        if (active) setOrders([]);
      } finally {
        if (active) setIsOrdersLoading(false);
      }
    };

    fetchDigitalOrders();
    return () => {
      active = false;
    };
  }, [user, isAuthLoading]);

  const digitalItems = useMemo<DigitalPurchaseItem[]>(() => {
    const list: DigitalPurchaseItem[] = [];
    for (const order of orders) {
      const items = Array.isArray(order.items) ? order.items : [];
      const isCancelledOrFailed =
        order.status === "Cancelled" ||
        order.paymentStatus === "failed" ||
        order.paymentStatus === "refunded";
      const isUnlocked =
        !isCancelledOrFailed &&
        (order.status === "Delivered" || order.paymentStatus === "completed");

      items.forEach((item, idx) => {
        if (item.productType === "Digital") {
          list.push({
            key: `${order.id}-${item.productId}-${idx}`,
            orderId: order.id,
            orderNumber: order.orderNumber,
            orderDate: order.date,
            orderStatus: order.status,
            paymentStatus: order.paymentStatus,
            productId: item.productId,
            permalink: item.permalink,
            name: item.name,
            image: item.image,
            quantity: item.quantity,
            price: item.price,
            downloadUrl: item.downloadUrl,
            digitalProductNote: item.digitalProductNote,
            isUnlocked,
            isUnavailable: isCancelledOrFailed,
          });
        }
      });
    }
    return list;
  }, [orders]);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return digitalItems;
    return digitalItems.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.orderNumber.toLowerCase().includes(q)
    );
  }, [digitalItems, searchTerm]);

  const handleCopyNote = async (key: string, note: string) => {
    try {
      await navigator.clipboard.writeText(note);
      setCopiedKey(key);
      toast({ title: "Copied", description: "Digital access note copied to clipboard." });
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      toast({ variant: "destructive", title: "Copy failed", description: "Unable to copy note." });
    }
  };

  const isLoading = isAuthLoading || isOrdersLoading;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex items-center justify-center w-10 h-10 rounded-full bg-primary text-primary-foreground shadow-xs shrink-0">
            <Download className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-headline text-2xl md:text-3xl font-bold text-foreground">
              Digital Downloads
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Access your purchased digital products, licenses, and downloadable files.
            </p>
          </div>
        </div>

        {digitalItems.length > 0 && (
          <div className="relative w-full sm:w-64">
            <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search downloads or order #"
              className="pl-9 h-9 rounded-xl bg-background"
            />
          </div>
        )}
      </div>

      <Card className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
        <CardHeader className="p-4 sm:p-5 bg-muted/40 border-b border-border">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base sm:text-lg font-bold text-foreground">
                Your Digital Library
              </CardTitle>
              <CardDescription>
                Files unlock automatically once payment is completed or the order is delivered.
              </CardDescription>
            </div>
            <Badge
              variant="outline"
              className="rounded-full bg-primary/10 text-primary border-primary/25 font-bold text-xs px-2.5"
            >
              {digitalItems.length} {digitalItems.length === 1 ? "file" : "files"}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-4 sm:p-5">
          {isLoading ? (
            <div className="py-14 flex justify-center">
              <LoadingSpinner size="md" label="Loading digital library..." />
            </div>
          ) : filteredItems.length > 0 ? (
            <div className="divide-y divide-border/70">
              {filteredItems.map((item) => {
                const hasUrl = Boolean(item.downloadUrl && item.downloadUrl !== "#");
                return (
                  <div
                    key={item.key}
                    className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="h-16 w-16 rounded-xl border border-border bg-white p-1 shrink-0 overflow-hidden flex items-center justify-center">
                        <Image
                          src={item.image || "https://placehold.co/80x80.png"}
                          alt={item.name}
                          width={64}
                          height={64}
                          className="h-full w-full object-contain"
                        />
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-bold text-sm sm:text-base text-foreground truncate">
                            {item.name}
                          </h3>
                          {item.isUnlocked ? (
                            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[10px] font-bold">
                              <PackageCheck className="mr-1 h-3 w-3" />
                              Ready
                            </Badge>
                          ) : item.isUnavailable ? (
                            <Badge variant="destructive" className="text-[10px] font-bold">
                              Unavailable
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="text-[10px] font-bold">
                              <Lock className="mr-1 h-3 w-3" />
                              Pending Delivery / Payment
                            </Badge>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <Link
                            href={`/account/orders/${item.orderId}`}
                            className="font-semibold text-primary hover:underline"
                          >
                            Order #{item.orderNumber}
                          </Link>
                          <span>•</span>
                          <span>{new Date(item.orderDate).toLocaleDateString()}</span>
                          <span>•</span>
                          <span>Qty: {item.quantity}</span>
                          <span>•</span>
                          <span className="font-semibold text-foreground">
                            {formatPrice(item.price * item.quantity)}
                          </span>
                        </div>

                        {item.isUnlocked && item.digitalProductNote && (
                          <div className="mt-2 flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-2.5 py-1.5 text-xs text-foreground">
                            <span className="font-mono break-all flex-1">{item.digitalProductNote}</span>
                            <button
                              type="button"
                              onClick={() => handleCopyNote(item.key, item.digitalProductNote!)}
                              className="p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-primary transition-colors shrink-0 cursor-pointer"
                              aria-label="Copy digital access note"
                            >
                              {copiedKey === item.key ? (
                                <CheckCheck className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 sm:self-center">
                      {item.isUnlocked && hasUrl ? (
                        <Button asChild size="sm" className="rounded-xl font-semibold">
                          <a href={item.downloadUrl} target="_blank" rel="noopener noreferrer" download>
                            <Download className="mr-2 h-4 w-4" />
                            Download
                            <ExternalLink className="ml-1.5 h-3 w-3 opacity-75" />
                          </a>
                        </Button>
                      ) : (
                        <Button asChild size="sm" variant="outline" className="rounded-xl">
                          <Link href={`/account/orders/${item.orderId}`}>
                            View Order
                          </Link>
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-12 px-4">
              <span className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-primary/10 text-primary">
                <FileDown className="h-6 w-6" />
              </span>
              <h3 className="mt-3 text-base font-semibold text-foreground">
                {searchTerm ? "No matching downloads found" : "No digital downloads yet"}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground max-w-md mx-auto">
                {searchTerm
                  ? "Try another product name or order number."
                  : "When you purchase digital products, licenses, or software downloads, they will appear right here."}
              </p>
              <Button asChild size="sm" className="mt-5 rounded-xl">
                <Link href="/products">Browse Products</Link>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
