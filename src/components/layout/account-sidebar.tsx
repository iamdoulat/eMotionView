"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { User, ShoppingBag, Download, Heart, LogOut, ShieldCheck, Award, MapPin, Wallet, Crown } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { auth } from "@/lib/firebase";
import { signOut } from "firebase/auth";
import { useAuth } from "@/hooks/use-auth";
import { useCurrency } from "@/hooks/use-currency";
import { useWishlist } from "@/hooks/use-wishlist";
import { db, doc, getDoc, getAuthHeaders } from "@/lib/db";

const navItems = [
  { href: "/account/orders", label: "Orders", icon: ShoppingBag },
  { href: "/account/membership", label: "My Membership", icon: Crown },
  { href: "/account/wallet", label: "My Wallet", icon: Wallet },
  { href: "/account/downloads", label: "Downloads", icon: Download },
  { href: "/account/wishlist", label: "Wishlist", icon: Heart },
  { href: "/account/track-order", label: "Track Order", icon: MapPin },
  { href: "/account/profile", label: "Profile", icon: User },
];

export function AccountSidebar() {
  const pathname = usePathname() || "";
  const router = useRouter();
  const { user, role } = useAuth();
  const { formatPrice } = useCurrency();
  const { wishlistItems } = useWishlist();
  const [customerName, setCustomerName] = useState<string>("");
  const [clubPoints, setClubPoints] = useState<number>(0);
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [membership, setMembership] = useState<{
    planName: string;
    tierType: "free" | "paid";
    discountPercent: number;
    active?: boolean;
  } | null>(null);

  const isAdmin = Boolean(role && ["admin", "manager", "staff"].includes(role.toLowerCase()));

  useEffect(() => {
    let active = true;
    const loadCustomerSummary = async () => {
      if (!user) return;
      try {
        const snap = await getDoc(doc(db, "customers", user.uid));
        if (!active) return;
        if (snap.exists()) {
          const data = snap.data();
          setCustomerName(String(data.name || user.displayName || ""));
          setClubPoints(Number(data.points || 0));
          setWalletBalance(Number(data.walletBalance || 0));
        } else {
          setCustomerName(user.displayName || user.email?.split("@")[0] || "Customer");
          setClubPoints(0);
          setWalletBalance(0);
        }
        try {
          const headers = await getAuthHeaders();
          const [wRes, mRes] = await Promise.all([
            fetch("/api/account/wallet", { headers, cache: "no-store" }),
            fetch("/api/account/membership", { headers, cache: "no-store" }),
          ]);
          if (wRes.ok && active) {
            const wData = await wRes.json();
            if (typeof wData.walletBalance === "number") {
              setWalletBalance(wData.walletBalance);
            }
          }
          if (mRes.ok && active) {
            const mData = await mRes.json();
            if (mData?.membership && mData.membership.active !== false) {
              setMembership(mData.membership);
            } else {
              setMembership(null);
            }
          }
        } catch {}
      } catch {
        if (!active) return;
        setCustomerName(user.displayName || user.email?.split("@")[0] || "Customer");
      }
    };
    loadCustomerSummary();
    return () => {
      active = false;
    };
  }, [user]);

  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Error signing out client:", error);
    }
    try {
      await fetch("/api/auth/sign-out", { method: "POST" });
    } catch {}
    router.push("/");
    router.refresh();
  };

  const displayName = customerName || user?.displayName || user?.email?.split("@")[0] || "My Account";
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "U";

  return (
    <Card className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
      <CardHeader className="p-4 sm:p-5 bg-muted/40 border-b border-border space-y-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0">
            <Avatar className="h-11 w-11 border border-primary/25">
              <AvatarImage src={user?.photoURL || ""} alt={displayName} />
              <AvatarFallback className="bg-primary text-primary-foreground font-bold text-sm">
                {initials}
              </AvatarFallback>
            </Avatar>
            {membership && (
              <TooltipProvider delayDuration={100}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Link
                      href="/account/membership"
                      className="absolute -top-1.5 -left-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white dark:bg-card border border-amber-400 shadow-sm text-amber-500 hover:scale-110 transition-transform"
                      aria-label={membership.planName}
                    >
                      <Crown className="h-3 w-3" />
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent side="top" className="text-xs font-semibold">
                    {membership.planName} ({membership.discountPercent}% OFF)
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-headline font-bold text-sm text-foreground truncate">{displayName}</p>
            {user?.email && (
              <p className="text-xs text-muted-foreground truncate">{user.email}</p>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <Link
            href="/account/wallet"
            className="flex items-center justify-between rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 hover:bg-emerald-500/15 transition-colors"
          >
            <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Wallet className="h-4 w-4 text-emerald-600 shrink-0" />
              Wallet Balance
            </span>
            <Badge className="rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 text-white border-0 font-bold text-xs px-2.5">
              {formatPrice(walletBalance)}
            </Badge>
          </Link>

          <div className="flex items-center justify-between rounded-xl border border-primary/20 bg-primary/5 dark:bg-primary/10 px-3 py-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Award className="h-4 w-4 text-primary shrink-0" />
              Club Points
            </span>
            <Badge variant="outline" className="rounded-full bg-background text-primary border-primary/30 font-bold text-xs px-2.5">
              {clubPoints} pts
            </Badge>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-3 flex flex-col gap-1.5">
        {isAdmin && (
          <Button
            asChild
            variant="outline"
            className="justify-start rounded-xl border-blue-600/40 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 font-semibold mb-1"
          >
            <Link href="/admin">
              <ShieldCheck className="mr-2.5 h-4 w-4 shrink-0" />
              Admin Panel
            </Link>
          </Button>
        )}

        <nav className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-1 gap-1.5" aria-label="Account navigation">
          {navItems.map((item) => {
            const isActive =
              item.href === "/account/orders"
                ? pathname === "/account" || pathname.startsWith("/account/orders")
                : pathname.startsWith(item.href);

            return (
              <Button
                key={item.href}
                asChild
                variant={isActive ? "default" : "ghost"}
                className={cn(
                  "justify-between rounded-xl transition-colors h-10 px-3",
                  isActive
                    ? "bg-primary text-primary-foreground hover:bg-primary/90 font-semibold shadow-2xs"
                    : "text-foreground/85 hover:bg-muted hover:text-foreground"
                )}
              >
                <Link href={item.href}>
                  <span className="flex items-center min-w-0">
                    <item.icon className="mr-2.5 h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.href === "/account/wishlist" && wishlistItems.length > 0 && (
                    <span
                      className={cn(
                        "ml-2 text-[11px] font-bold px-2 py-0.5 rounded-full tabular-nums",
                        isActive
                          ? "bg-primary-foreground/20 text-primary-foreground"
                          : "bg-primary/10 text-primary"
                      )}
                    >
                      {wishlistItems.length}
                    </span>
                  )}
                </Link>
              </Button>
            );
          })}
        </nav>

        <Separator className="my-1.5" />

        <Button
          onClick={handleSignOut}
          variant="ghost"
          className="justify-start rounded-xl text-destructive hover:text-destructive hover:bg-destructive/10 dark:hover:bg-destructive/20 border border-transparent hover:border-destructive/25 transition-colors font-medium h-10 px-3"
        >
          <LogOut className="mr-2.5 h-4 w-4 shrink-0" />
          Sign Out
        </Button>
      </CardContent>
    </Card>
  );
}
