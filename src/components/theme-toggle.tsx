"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  THEME_CHANGE_EVENT,
  THEME_STORAGE_KEY,
  applyAppTheme,
  syncMobileStatusBarMeta,
  type AppTheme,
} from "@/lib/theme-client";

function readInitialTheme(): AppTheme {
  if (typeof document === "undefined") return "light";
  if (document.documentElement.classList.contains("dark")) return "dark";
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "dark" || stored === "light") return stored;
    const siteDefault = document.documentElement.dataset.defaultTheme;
    if (siteDefault === "dark") return "dark";
    if (siteDefault === "light") return "light";
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function ThemeToggle({ className }: { className?: string }) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [theme, setTheme] = useState<AppTheme>("light");

  useEffect(() => {
    setMounted(true);
    const initial = readInitialTheme();
    setTheme(initial);
    syncMobileStatusBarMeta(initial === "dark");

    const handleThemeEvent = (e: Event) => {
      const next = (e as CustomEvent<AppTheme>).detail;
      if (next === "light" || next === "dark") {
        setTheme(next);
        syncMobileStatusBarMeta(next === "dark");
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY && (e.newValue === "light" || e.newValue === "dark")) {
        applyAppTheme(e.newValue, { persist: false, clearCache: false });
        setTheme(e.newValue);
      }
    };

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleMediaChange = (e: MediaQueryListEvent) => {
      try {
        const stored = localStorage.getItem(THEME_STORAGE_KEY);
        const siteDefault = document.documentElement.dataset.defaultTheme;
        if (!stored && (!siteDefault || siteDefault === "system")) {
          const next: AppTheme = e.matches ? "dark" : "light";
          applyAppTheme(next, { persist: false, clearCache: false });
          setTheme(next);
        }
      } catch {}
    };

    window.addEventListener(THEME_CHANGE_EVENT, handleThemeEvent);
    window.addEventListener("storage", handleStorage);
    mediaQuery.addEventListener("change", handleMediaChange);

    return () => {
      window.removeEventListener(THEME_CHANGE_EVENT, handleThemeEvent);
      window.removeEventListener("storage", handleStorage);
      mediaQuery.removeEventListener("change", handleMediaChange);
    };
  }, []);

  const isDark = theme === "dark";

  const handleToggle = async () => {
    const next: AppTheme = isDark ? "light" : "dark";
    setTheme(next);
    await applyAppTheme(next, { persist: true, clearCache: true });
    router.refresh();
  };

  if (!mounted) {
    return (
      <div
        aria-hidden="true"
        className={cn("inline-flex h-6 w-12 items-center rounded-full border border-border bg-muted/60 p-0.5", className)}
      />
    );
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={handleToggle}
      className={cn(
        "relative inline-flex h-6 w-12 shrink-0 cursor-pointer items-center justify-between rounded-full border border-border bg-background/80 p-0.5 transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
    >
      <span
        className={cn(
          "flex h-[18px] w-5 items-center justify-center rounded-full transition-colors z-10",
          !isDark ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground"
        )}
      >
        <Sun className="h-3 w-3" />
      </span>
      <span
        className={cn(
          "flex h-[18px] w-5 items-center justify-center rounded-full transition-colors z-10",
          isDark ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground"
        )}
      >
        <Moon className="h-3 w-3" />
      </span>
    </button>
  );
}
