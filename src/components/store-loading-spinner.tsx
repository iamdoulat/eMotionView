"use client";

import { useEffect, useState } from "react";
import { LoadingSpinner } from "@/components/ui/loading-spinner";

const STORE_NAME_STORAGE_KEY = "eMV_storeName";
let cachedStoreName = "";

function readSyncStoreName(initialStoreName?: string): string {
  const fromProp = initialStoreName?.trim() || "";
  if (fromProp) {
    cachedStoreName = fromProp;
    return fromProp;
  }
  if (typeof document !== "undefined") {
    const domName = document.documentElement.dataset.storeName?.trim() || "";
    if (domName) {
      cachedStoreName = domName;
      return domName;
    }
  }
  if (cachedStoreName) return cachedStoreName;
  if (typeof window !== "undefined") {
    try {
      const saved = window.localStorage.getItem(STORE_NAME_STORAGE_KEY)?.trim() || "";
      if (saved) {
        cachedStoreName = saved;
        return saved;
      }
    } catch {}
  }
  return "";
}

export function StoreLoadingSpinner({
  initialStoreName,
  size = "lg",
  fullScreen = false,
  className,
}: {
  initialStoreName?: string;
  size?: "sm" | "md" | "lg";
  fullScreen?: boolean;
  className?: string;
}) {
  const [storeName, setStoreName] = useState<string>(() =>
    initialStoreName?.trim() || ""
  );

  useEffect(() => {
    const resolved = readSyncStoreName(initialStoreName);
    if (resolved) {
      setStoreName(resolved);
    }

    const handleBrandingUpdate = (e: Event) => {
      const custom = e as CustomEvent<{ storeName?: string }>;
      const next = custom?.detail?.storeName?.trim() || readSyncStoreName();
      if (next) {
        cachedStoreName = next;
        setStoreName(next);
      }
    };

    window.addEventListener("store:branding-updated", handleBrandingUpdate);

    let active = true;
    if (!resolved) {
      fetch("/api/data/settings?id=general", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active || !data || typeof data !== "object") return;
          const fetchedName =
            (typeof data.storeName === "string" && data.storeName.trim()) ||
            (typeof data.companyName === "string" && data.companyName.trim()) ||
            "";
          if (fetchedName) {
            cachedStoreName = fetchedName;
            setStoreName(fetchedName);
            try {
              window.localStorage.setItem(STORE_NAME_STORAGE_KEY, fetchedName);
            } catch {}
          }
        })
        .catch(() => {});
    }

    return () => {
      active = false;
      window.removeEventListener("store:branding-updated", handleBrandingUpdate);
    };
  }, [initialStoreName]);

  const label = storeName ? `Loading ${storeName}...` : "Loading...";

  if (fullScreen) {
    return (
      <div
        aria-live="polite"
        className="fixed inset-0 z-[95] flex items-center justify-center pointer-events-none px-4"
      >
        <div className="rounded-2xl border border-primary/20 bg-card/95 backdrop-blur-md px-7 py-5 shadow-2xl shadow-primary/15 dark:shadow-black/60">
          <LoadingSpinner size={size} label={label} className={className} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex w-full min-h-[55vh] items-center justify-center px-4">
      <LoadingSpinner size={size} label={label} className={className} />
    </div>
  );
}
