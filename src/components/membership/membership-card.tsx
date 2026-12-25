"use client";

import { Crown, Phone, Calendar, Sparkles, CheckCircle2, XCircle } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { getCardThemeGradient, type MembershipCardTheme, type MembershipTierType } from "@/lib/membership";

export interface MembershipCardData {
  customerName: string;
  mobileNumber: string;
  email?: string;
  avatar?: string;
  planName: string;
  tierType: MembershipTierType;
  discountPercent: number;
  cardNumber: string;
  theme?: MembershipCardTheme;
  status?: string;
  active?: boolean;
  expiresAt?: string;
  totalSavings?: number;
}

export function MembershipCard({
  member,
  storeName = "Online Store",
  className,
}: {
  member: MembershipCardData;
  storeName?: string;
  className?: string;
}) {
  const isActive = member.active !== undefined ? member.active : member.status === "active";
  const initials = (member.customerName || "M")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl p-5 sm:p-6 text-white shadow-xl bg-gradient-to-br",
        getCardThemeGradient(member.theme),
        className
      )}
    >
      {/* Decorative sheen */}
      <div className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-white/15 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-16 -left-16 h-44 w-44 rounded-full bg-black/15 blur-2xl" />

      <div className="relative flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm border border-white/30">
            <Crown className="h-5 w-5 text-white" />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-white/80 truncate">
              {storeName}
            </p>
            <p className="text-sm sm:text-base font-bold tracking-tight truncate">
              {member.planName}
            </p>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <Badge className="bg-white/25 hover:bg-white/25 text-white border border-white/30 text-[10px] font-bold uppercase tracking-wider">
            {member.tierType === "paid" ? "Paid Member" : "Free Member"}
          </Badge>
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-white/90">
            {isActive ? (
              <>
                <CheckCircle2 className="h-3 w-3 text-emerald-200" /> Active
              </>
            ) : (
              <>
                <XCircle className="h-3 w-3 text-rose-200" /> {member.status || "Inactive"}
              </>
            )}
          </span>
        </div>
      </div>

      {/* Discount Highlight */}
      <div className="relative mt-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar className="h-12 w-12 border-2 border-white/60 shadow-md shrink-0">
            <AvatarImage src={member.avatar || ""} alt={member.customerName} />
            <AvatarFallback className="bg-white/20 text-white font-bold text-sm">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="text-base sm:text-lg font-bold tracking-tight truncate">
              {member.customerName}
            </p>
            <p className="text-xs text-white/85 flex items-center gap-1 truncate">
              <Phone className="h-3 w-3 shrink-0" />
              {member.mobileNumber}
            </p>
          </div>
        </div>

        <div className="text-right shrink-0 rounded-xl bg-black/20 backdrop-blur-sm border border-white/20 px-3 py-1.5">
          <p className="text-[9px] font-semibold uppercase tracking-wider text-white/80 flex items-center justify-end gap-0.5">
            <Sparkles className="h-2.5 w-2.5" /> Extra Off
          </p>
          <p className="text-xl sm:text-2xl font-extrabold leading-none">
            {member.discountPercent}%
          </p>
        </div>
      </div>

      {/* Card Number & Expiry */}
      <div className="relative mt-5 pt-3.5 border-t border-white/20 flex items-center justify-between gap-3 text-[11px]">
        <div>
          <p className="text-[9px] uppercase tracking-wider text-white/70">Card Number</p>
          <p className="font-mono font-bold tracking-widest text-white text-xs sm:text-sm">
            {member.cardNumber}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[9px] uppercase tracking-wider text-white/70 flex items-center justify-end gap-1">
            <Calendar className="h-2.5 w-2.5" /> Valid Thru
          </p>
          <p className="font-semibold text-white">
            {member.expiresAt
              ? new Date(member.expiresAt).toLocaleDateString("en-GB", {
                  month: "short",
                  year: "numeric",
                })
              : "Lifetime"}
          </p>
        </div>
      </div>
    </div>
  );
}
