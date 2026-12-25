"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Crown, Loader2, ShoppingBag, Sparkles, Phone, Mail, CheckCircle2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getAuthHeaders } from "@/lib/client-auth";
import { MembershipCard, type MembershipCardData } from "@/components/membership/membership-card";

export default function AccountMembershipPage() {
  const [membership, setMembership] = useState<(MembershipCardData & { totalSavings?: number; usageCount?: number }) | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const headers = await getAuthHeaders();
        const res = await fetch("/api/account/membership", { headers, cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (active) setMembership(data.membership || null);
      } catch {}
      finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (isLoading) {
    return (
      <Card className="rounded-2xl border p-12 flex items-center justify-center gap-2 text-muted-foreground text-sm">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading your membership...
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="rounded-2xl border border-border/80 bg-gradient-to-r from-violet-500/10 via-card to-amber-500/10 shadow-xs">
        <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-primary to-amber-500 text-white shadow-sm">
              <Crown className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-bold tracking-tight">My Membership</h1>
              <p className="text-xs text-muted-foreground">
                Show your mobile number or digital card at our POS counter to unlock instant extra discounts.
              </p>
            </div>
          </div>
          <Button asChild variant="outline" size="sm" className="rounded-xl gap-1.5">
            <Link href="/account/orders">
              <ShoppingBag className="h-3.5 w-3.5" /> View All Invoices
            </Link>
          </Button>
        </CardContent>
      </Card>

      {membership ? (
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          <div className="lg:col-span-7">
            <MembershipCard member={membership} />
          </div>
          <Card className="lg:col-span-5 rounded-2xl border-border/80 shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" /> Membership Summary
              </CardTitle>
              <CardDescription className="text-xs">
                Linked to your registered mobile number.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between py-1.5 border-b border-border/60">
                <span className="text-xs text-muted-foreground">Tier</span>
                <Badge variant="outline" className="uppercase text-[10px] font-bold">
                  {membership.tierType}
                </Badge>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-border/60">
                <span className="text-xs text-muted-foreground">Extra Discount</span>
                <span className="font-bold text-primary">{membership.discountPercent}% OFF every order</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-border/60">
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <Phone className="h-3 w-3" /> Mobile
                </span>
                <span className="font-medium text-xs">{membership.mobileNumber}</span>
              </div>
              {membership.email && (
                <div className="flex items-center justify-between py-1.5 border-b border-border/60">
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <Mail className="h-3 w-3" /> Email
                  </span>
                  <span className="font-medium text-xs truncate max-w-[200px]">{membership.email}</span>
                </div>
              )}
              <div className="flex items-center justify-between py-1.5">
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Total Saved
                </span>
                <span className="font-bold text-emerald-600">৳{Number(membership.totalSavings || 0).toFixed(2)}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card className="rounded-2xl border-dashed p-10 text-center space-y-2">
          <Crown className="h-10 w-10 mx-auto text-muted-foreground/40" />
          <p className="text-sm font-semibold">No active membership card yet</p>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            Ask our store counter or support team to enroll your mobile number in our Free or Paid Membership Program to unlock instant extra discounts!
          </p>
        </Card>
      )}
    </div>
  );
}
