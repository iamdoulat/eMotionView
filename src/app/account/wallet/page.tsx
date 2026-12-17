"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Loader2,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  TicketPercent,
  Wallet,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/use-auth";
import { useCurrency } from "@/hooks/use-currency";
import { useToast } from "@/hooks/use-toast";
import { getAuthHeaders } from "@/lib/client-auth";
import { cn } from "@/lib/utils";

interface WalletTx {
  id: string;
  type: "credit" | "debit" | "refund" | "voucher";
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  description: string;
  referenceId?: string;
  voucherCode?: string;
  createdAt: string;
}

export default function CustomerWalletPage() {
  const { user, isLoading: authLoading } = useAuth();
  const { formatPrice } = useCurrency();
  const { toast } = useToast();

  const [walletBalance, setWalletBalance] = useState(0);
  const [transactions, setTransactions] = useState<WalletTx[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [voucherCode, setVoucherCode] = useState("");
  const [isRedeeming, setIsRedeeming] = useState(false);

  const loadWallet = useCallback(
    async (manual = false) => {
      if (!user) return;
      if (manual) setIsRefreshing(true);
      else setIsLoading(true);
      try {
        const headers = await getAuthHeaders();
        const res = await fetch("/api/account/wallet", { headers, cache: "no-store" });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Failed to load wallet");
        setWalletBalance(Number(data.walletBalance || 0));
        setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
      } catch (err: any) {
        toast({
          variant: "destructive",
          title: "Error Loading Wallet",
          description: err?.message || "Could not load your wallet details.",
        });
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [user, toast]
  );

  useEffect(() => {
    if (!authLoading && user) {
      void loadWallet(false);
    }
  }, [authLoading, user, loadWallet]);

  const handleRedeemVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = voucherCode.trim().toUpperCase();
    if (!clean) return;

    setIsRedeeming(true);
    try {
      const headers = {
        ...(await getAuthHeaders()),
        "Content-Type": "application/json",
      };
      const res = await fetch("/api/account/wallet", {
        method: "POST",
        headers,
        body: JSON.stringify({ code: clean }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Invalid or expired voucher code");

      toast({
        title: "Wallet Credited!",
        description: `Voucher ${clean} added ${formatPrice(Number(data.amount || 0))} to your wallet.`,
      });
      setVoucherCode("");
      await loadWallet(true);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Redemption Failed",
        description: err?.message || "Could not redeem voucher.",
      });
    } finally {
      setIsRedeeming(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Wallet Balance & Voucher Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <Card className="lg:col-span-3 rounded-2xl border border-emerald-500/25 bg-gradient-to-br from-emerald-500/15 via-teal-500/8 to-card shadow-sm overflow-hidden">
          <CardHeader className="pb-3 flex flex-row items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="h-11 w-11 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-md shrink-0">
                <Wallet className="h-5 w-5" />
              </span>
              <div>
                <CardDescription className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  Available Wallet Balance
                </CardDescription>
                <CardTitle className="text-3xl sm:text-4xl font-black text-foreground mt-0.5">
                  {isLoading ? <Skeleton className="h-9 w-36" /> : formatPrice(walletBalance)}
                </CardTitle>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isRefreshing || isLoading}
              onClick={() => void loadWallet(true)}
              className="h-8 rounded-xl text-xs gap-1"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")} />
              Refresh
            </Button>
          </CardHeader>
          <CardContent className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              Use your wallet balance directly at online checkout or in-store POS counter to adjust your purchase total.
            </p>
            <Button
              asChild
              size="sm"
              className="h-9 rounded-xl px-4 text-xs font-bold shrink-0 bg-gradient-to-r from-emerald-500 to-teal-600 text-white border-0 gap-1.5"
            >
              <Link href="/products">
                <ShoppingBag className="h-3.5 w-3.5" />
                Shop Now
              </Link>
            </Button>
          </CardContent>
        </Card>

        {/* Voucher Code Redeem Card */}
        <Card className="lg:col-span-2 rounded-2xl border border-violet-500/25 bg-gradient-to-br from-violet-500/12 via-purple-500/5 to-card shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <TicketPercent className="h-4.5 w-4.5 text-primary" />
              Redeem Wallet Voucher
            </CardTitle>
            <CardDescription className="text-xs">
              Enter a store wallet voucher code to top up your balance instantly.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRedeemVoucher} className="space-y-2.5">
              <Input
                value={voucherCode}
                onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                placeholder="Enter voucher code (e.g. GIFT500)"
                disabled={isRedeeming}
                className="h-10 rounded-xl font-mono uppercase text-xs font-bold bg-background"
              />
              <Button
                type="submit"
                disabled={isRedeeming || !voucherCode.trim()}
                className="w-full h-10 rounded-xl font-bold text-xs gap-1.5 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white border-0 shadow-sm hover:opacity-95"
              >
                {isRedeeming ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                Redeem to Wallet
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Wallet Transactions Ledger */}
      <Card className="rounded-2xl border border-border/80 shadow-xs overflow-hidden">
        <CardHeader className="bg-muted/35 border-b border-border/80 pb-3">
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            Wallet Activity History
          </CardTitle>
          <CardDescription className="text-xs">
            All wallet credits, return refunds, redeemed vouchers, and order payments.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {isLoading ? (
            <div className="p-4 space-y-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-xl" />
              ))}
            </div>
          ) : transactions.length === 0 ? (
            <div className="text-center py-12 px-4 space-y-2">
              <Wallet className="h-8 w-8 text-muted-foreground/50 mx-auto" />
              <p className="text-sm font-semibold text-foreground">No wallet activity yet</p>
              <p className="text-xs text-muted-foreground">
                Redeem a wallet voucher code above or receive refunds from the store to see transactions here.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Type</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                  <TableHead className="text-right">Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transactions.map((tx) => {
                  const isDebit = tx.type === "debit";
                  return (
                    <TableRow key={tx.id}>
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
                      <TableCell className="text-xs">
                        <p className="font-medium text-foreground">{tx.description}</p>
                        {tx.voucherCode && (
                          <p className="text-[10px] font-mono text-primary">
                            Voucher: {tx.voucherCode}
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
    </div>
  );
}
