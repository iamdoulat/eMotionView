"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { LoadingSpinner } from "@/components/ui/loading-spinner";

export function triggerNavigationLoader() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("app:navigation-start"));
  }
}

function NavigationLoaderInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isNavigating, setIsNavigating] = useState(false);
  const [showFloatingSpinner, setShowFloatingSpinner] = useState(false);
  const [storeName, setStoreName] = useState("");
  const delayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failSafeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const syncName = () => {
      const domName = document.documentElement.dataset.storeName?.trim() || "";
      if (domName) {
        setStoreName(domName);
        return;
      }
      try {
        const cached = localStorage.getItem("eMV_storeName")?.trim() || "";
        if (cached) {
          setStoreName(cached);
          return;
        }
      } catch {}
      fetch("/api/data/settings?id=general", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          const resolved =
            (typeof data?.storeName === "string" && data.storeName.trim()) ||
            (typeof data?.companyName === "string" && data.companyName.trim()) ||
            "";
          if (resolved) setStoreName(resolved);
        })
        .catch(() => {});
    };

    syncName();
    const handleUpdate = (e: Event) => {
      const custom = e as CustomEvent<{ storeName?: string }>;
      const next = custom?.detail?.storeName?.trim() || "";
      if (next) setStoreName(next);
    };
    window.addEventListener("store:branding-updated", handleUpdate);
    return () => window.removeEventListener("store:branding-updated", handleUpdate);
  }, []);

  const stopLoading = useCallback(() => {
    if (delayTimerRef.current) clearTimeout(delayTimerRef.current);
    if (failSafeTimerRef.current) clearTimeout(failSafeTimerRef.current);
    setIsNavigating(false);
    setShowFloatingSpinner(false);
  }, []);

  const startLoading = useCallback(() => {
    if (delayTimerRef.current) clearTimeout(delayTimerRef.current);
    if (failSafeTimerRef.current) clearTimeout(failSafeTimerRef.current);

    setIsNavigating(true);

    // Show the floating center-top spinning badge after 110ms so instant cached hits feel snappy
    delayTimerRef.current = setTimeout(() => {
      setShowFloatingSpinner(true);
    }, 110);

    // Failsafe cleanup in case navigation is cancelled or intercepted
    failSafeTimerRef.current = setTimeout(() => {
      stopLoading();
    }, 12000);
  }, [stopLoading]);

  // Stop spinner whenever route changes
  useEffect(() => {
    stopLoading();
  }, [pathname, searchParams, stopLoading]);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }

      const target = e.target as HTMLElement | null;
      const anchor = target?.closest("a") as HTMLAnchorElement | null;
      if (!anchor) return;

      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) {
        return;
      }
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      try {
        const dest = new URL(anchor.href, window.location.href);
        if (dest.origin !== window.location.origin) return;
        const current = new URL(window.location.href);
        // Same page or pure hash change
        if (dest.pathname === current.pathname && dest.search === current.search) {
          return;
        }
        startLoading();
      } catch {
        // Ignore malformed URLs
      }
    };

    const handleCustomStart = () => startLoading();
    const handlePopState = () => startLoading();

    document.addEventListener("click", handleClick, true);
    window.addEventListener("app:navigation-start", handleCustomStart);
    window.addEventListener("popstate", handlePopState);

    return () => {
      document.removeEventListener("click", handleClick, true);
      window.removeEventListener("app:navigation-start", handleCustomStart);
      window.removeEventListener("popstate", handlePopState);
      if (delayTimerRef.current) clearTimeout(delayTimerRef.current);
      if (failSafeTimerRef.current) clearTimeout(failSafeTimerRef.current);
    };
  }, [startLoading]);

  if (!isNavigating) return null;

  return (
    <>
      {/* Sleek Top Indeterminate Progress Bar */}
      <div
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 z-[100] h-[3.5px] bg-primary/15 overflow-hidden pointer-events-none"
      >
        <div className="h-full w-1/2 bg-gradient-to-r from-[#7E22CE] via-[#ff00ff] to-indigo-500 rounded-full animate-nav-progress shadow-[0_0_10px_hsl(var(--primary)/0.7)]" />
      </div>

      {/* Floating Centered Spinner Pill during delayed transitions */}
      {showFloatingSpinner && (
        <div
          aria-live="polite"
          className="fixed inset-0 z-[95] flex items-center justify-center pointer-events-none px-4 animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="rounded-2xl border border-primary/25 bg-card/95 backdrop-blur-md px-6 py-4 shadow-2xl shadow-primary/15 dark:shadow-black/60">
            <LoadingSpinner
              size="md"
              label={storeName ? `Loading ${storeName}...` : "Loading..."}
            />
          </div>
        </div>
      )}
    </>
  );
}

export function NavigationLoader() {
  return (
    <Suspense fallback={null}>
      <NavigationLoaderInner />
    </Suspense>
  );
}
