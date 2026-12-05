"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CheckCircle2, X } from "lucide-react";
import { formatRelativePurchaseTime, normalizeCartImage } from "@/lib/cart-utils";
import { cn } from "@/lib/utils";

const DISPLAY_DURATION_MS = 5000; // 5 seconds display
const NEXT_INTERVAL_MS = 60_000; // 1 minute wait before showing next notification
const DISMISS_STORAGE_KEY = "emv_recent_purchase_dismissed";

interface PublicRecentPurchaseItem {
  id: string;
  orderId: string;
  headline: string;
  productId: string;
  productName: string;
  productImage: string;
  productPermalink?: string;
  location: string;
  footerText: string;
  timeTextOverride?: string;
  purchasedAt: string;
}

function shuffleIndices(length: number, avoidFirst?: number): number[] {
  const order = Array.from({ length }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = order[i];
    order[i] = order[j];
    order[j] = tmp;
  }
  if (length > 1 && avoidFirst !== undefined && order[0] === avoidFirst) {
    const swapIdx = 1 + Math.floor(Math.random() * (length - 1));
    const tmp = order[0];
    order[0] = order[swapIdx];
    order[swapIdx] = tmp;
  }
  return order;
}

export function RecentPurchaseNotification() {
  const pathname = usePathname() || "/";
  const isExcludedRoute =
    pathname.startsWith("/admin") || pathname.startsWith("/invoice");

  const [items, setItems] = useState<PublicRecentPurchaseItem[]>([]);
  const [isStoreLoaded, setIsStoreLoaded] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoveredRef = useRef(false);
  hoveredRef.current = isHovered;

  const clearScheduledTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  // Detect full store load (`window` load / document.readyState === 'complete') and session dismiss state
  useEffect(() => {
    if (isExcludedRoute) return;

    try {
      if (window.sessionStorage.getItem(DISMISS_STORAGE_KEY) === "1") {
        setIsDismissed(true);
        return;
      }
    } catch {}

    const markLoaded = () => setIsStoreLoaded(true);
    if (document.readyState === "complete") {
      markLoaded();
    } else {
      window.addEventListener("load", markLoaded, { once: true });
      return () => window.removeEventListener("load", markLoaded);
    }
  }, [isExcludedRoute]);

  // Load up to 10 most recent enabled purchases
  useEffect(() => {
    if (isExcludedRoute || isDismissed) return;
    let cancelled = false;

    fetch("/api/recent-purchases", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { notifications: [] }))
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data?.notifications)
          ? data.notifications.slice(0, 10)
          : [];
        setItems(list);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isExcludedRoute, isDismissed]);

  // Continuous random cycle:
  // Picks randomly from the list without immediate repeats:
  // 1st notification immediately once store is fully loaded -> visible 5s -> wait 60s -> next random -> visible 5s -> repeat
  useEffect(() => {
    clearScheduledTimer();
    if (isExcludedRoute || isDismissed || !isStoreLoaded || items.length === 0) {
      setIsVisible(false);
      return;
    }

    let cancelled = false;
    let queue = shuffleIndices(items.length);
    let cursor = 0;

    const showStep = () => {
      if (cancelled) return;
      const pickedIndex = queue[cursor];
      setActiveIndex(pickedIndex);
      setIsVisible(true);

      const scheduleHide = () => {
        clearScheduledTimer();
        timerRef.current = setTimeout(() => {
          if (cancelled) return;
          if (hoveredRef.current) {
            // Keep visible while visitor hovers to read or click; check again smoothly
            scheduleHide();
            return;
          }
          setIsVisible(false);
          clearScheduledTimer();
          timerRef.current = setTimeout(() => {
            if (cancelled) return;
            cursor += 1;
            if (cursor >= queue.length) {
              queue = shuffleIndices(items.length, pickedIndex);
              cursor = 0;
            }
            showStep();
          }, NEXT_INTERVAL_MS);
        }, DISPLAY_DURATION_MS);
      };

      scheduleHide();
    };

    showStep();

    return () => {
      cancelled = true;
      clearScheduledTimer();
    };
  }, [isExcludedRoute, isDismissed, isStoreLoaded, items]);

  const currentItem = items[activeIndex] || null;

  const pillNumbers = useMemo(() => {
    if (items.length === 0) return [];
    if (items.length <= 2) return items.map((_, i) => i + 1);
    const first = activeIndex + 1;
    const second = ((activeIndex + 1) % items.length) + 1;
    return [first, second];
  }, [items, activeIndex]);

  if (isExcludedRoute || isDismissed || !currentItem) {
    return null;
  }

  const productHref = `/products/${currentItem.productPermalink || currentItem.productId}`;
  const imgSrc = normalizeCartImage(currentItem.productImage);
  const timeLabel = currentItem.timeTextOverride?.trim()
    ? currentItem.timeTextOverride
    : formatRelativePurchaseTime(currentItem.purchasedAt);

  const handleDismiss = () => {
    clearScheduledTimer();
    setIsVisible(false);
    setIsDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_STORAGE_KEY, "1");
    } catch {}
  };

  return (
    <aside
      aria-live="polite"
      aria-label="Recent purchase notification"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={cn(
        "fixed left-3 sm:left-5 bottom-[104px] md:bottom-[84px] z-40 w-[min(355px,calc(100vw-1.5rem))] transition-all duration-300 ease-out",
        isVisible
          ? "translate-y-0 opacity-100 scale-100 pointer-events-auto"
          : "translate-y-4 opacity-0 scale-95 pointer-events-none"
      )}
    >
      <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-card/95 backdrop-blur-md text-card-foreground shadow-[0_16px_40px_-10px_rgba(15,23,42,0.22)] dark:shadow-[0_16px_40px_-10px_rgba(0,0,0,0.65)] p-3.5">
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Close recent purchase notification"
          className="absolute top-2.5 right-2.5 flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
        >
          <X className="h-3.5 w-3.5" />
        </button>

        <div className="flex items-start gap-3">
          <Link
            href={productHref}
            className="h-14 w-14 rounded-xl border border-border/80 bg-white p-1 shrink-0 overflow-hidden flex items-center justify-center shadow-2xs hover:border-primary/50 transition-colors"
          >
            <Image
              src={imgSrc}
              alt={currentItem.productName}
              width={56}
              height={56}
              className="h-full w-full object-contain"
            />
          </Link>

          <div className="min-w-0 flex-1 pr-5">
            <p className="text-xs font-bold text-foreground leading-tight">
              {currentItem.headline || "Someone recently bought"}
            </p>

            <Link
              href={productHref}
              className="mt-0.5 block truncate text-[13px] font-semibold text-primary hover:underline"
              title={currentItem.productName}
            >
              {currentItem.productName}
            </Link>

            <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted-foreground leading-tight flex-wrap">
              <span>{timeLabel}</span>
              <span aria-hidden="true">•</span>
              <span className="truncate">From {currentItem.location || "Bangladesh"}</span>
            </div>
          </div>
        </div>

        <div className="mt-2.5 pt-2 border-t border-border/60 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex items-center gap-1 shrink-0">
              {pillNumbers.map((num, idx) => (
                <span
                  key={`${num}-${idx}`}
                  className={cn(
                    "inline-flex items-center justify-center h-5 min-w-5 px-1 rounded-full text-[10px] font-bold tabular-nums",
                    idx === 0
                      ? "bg-primary text-primary-foreground shadow-2xs"
                      : "bg-primary/20 text-primary"
                  )}
                >
                  {num}
                </span>
              ))}
            </div>
            <span className="text-[11px] font-medium text-muted-foreground truncate">
              {currentItem.footerText || "Popular item right now"}
            </span>
          </div>

          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
        </div>
      </div>
    </aside>
  );
}
