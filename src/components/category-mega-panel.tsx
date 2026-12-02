"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, LayoutGrid } from "lucide-react";
import type { CategoryMenuItem } from "@/lib/category-hierarchy";
import { cn } from "@/lib/utils";

interface CategoryMegaPanelProps {
  category: CategoryMenuItem;
  onNavigate?: () => void;
  accent?: "primary" | "blue" | "purple";
  className?: string;
}

const ACCENT_STYLES = {
  primary: {
    linkHover: "hover:text-primary hover:bg-primary/8",
  },
  blue: {
    linkHover: "hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-500/10",
  },
  purple: {
    linkHover: "hover:text-purple-700 dark:hover:text-purple-400 hover:bg-purple-500/10",
  },
} as const;

/**
 * Computes the flyout top offset relative to the menu container so the sub-category
 * list opens directly beside the hovered menu item while staying within container bounds.
 */
export function computeFlyoutTop(
  wrapperEl: HTMLElement | null,
  itemEl: HTMLElement | null,
  childCount: number
): number {
  if (!wrapperEl || !itemEl) return 0;
  const wrapperRect = wrapperEl.getBoundingClientRect();
  const itemRect = itemEl.getBoundingClientRect();
  const rawTop = itemRect.top - wrapperRect.top;
  const estimatedPanelHeight = Math.min(360, 16 + Math.max(1, childCount) * 38);
  const maxTop = Math.max(0, wrapperRect.height - estimatedPanelHeight);
  return Math.max(0, Math.min(rawTop, maxTop));
}

export function CategoryMegaPanel({
  category,
  onNavigate,
  accent = "primary",
  className,
}: CategoryMegaPanelProps) {
  const styles = ACCENT_STYLES[accent];
  const subCategories = category.children || [];

  return (
    <div
      className={cn(
        "rounded-xl border border-border bg-card shadow-xl p-2",
        className
      )}
    >
      <ul className="space-y-0.5">
        {subCategories.map((sub) => (
          <li key={sub.id} className="space-y-0.5">
            <Link
              href={sub.href}
              onClick={onNavigate}
              className={cn(
                "group flex items-center justify-between px-3 py-2 text-sm font-medium rounded-lg text-foreground/90 transition-all duration-150 hover:translate-x-0.5",
                styles.linkHover
              )}
            >
              <span className="truncate">{sub.name}</span>
              {sub.children.length > 0 && (
                <ChevronRight className="h-4 w-4 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-current shrink-0" />
              )}
            </Link>

            {sub.children.length > 0 && (
              <ul className="pl-3 space-y-0.5">
                {sub.children.map((nested) => (
                  <li key={nested.id}>
                    <Link
                      href={nested.href}
                      onClick={onNavigate}
                      className={cn(
                        "group flex items-center justify-between px-3 py-1.5 text-xs font-medium rounded-md text-muted-foreground transition-colors",
                        styles.linkHover
                      )}
                    >
                      <span className="truncate">{nested.name}</span>
                      {nested.children.length > 0 && (
                        <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50 shrink-0" />
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

interface CategoryMegaDropdownProps {
  categories: CategoryMenuItem[];
  accent?: "primary" | "blue" | "purple";
  buttonClassName?: string;
  headerLabel?: string;
  headerBgClassName?: string;
}

/**
 * Shared dropdown button + main category list + hover mega-menu flyout panel,
 * reused across both the Hero V2 button and the sticky Header button.
 */
export function CategoryMegaDropdown({
  categories,
  accent = "blue",
  buttonClassName,
  headerLabel = "Browse All Categories",
  headerBgClassName = "bg-blue-600 text-white",
}: CategoryMegaDropdownProps) {
  const [open, setOpen] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [flyoutTop, setFlyoutTop] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuPanelRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelHoverClose = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const scheduleHoverClose = () => {
    cancelHoverClose();
    closeTimerRef.current = setTimeout(() => {
      setHoveredId(null);
    }, 120);
  };

  useEffect(() => {
    if (!open) {
      setHoveredId(null);
      return;
    }

    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const activeHovered =
    categories.find((cat) => cat.id === hoveredId && cat.children.length > 0) || null;
  const styles = ACCENT_STYLES[accent];

  return (
    <div ref={containerRef} className="relative z-40 shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={cn(
          "inline-flex items-center gap-2 rounded-lg font-semibold text-white shadow-sm transition-all duration-200 cursor-pointer select-none whitespace-nowrap",
          buttonClassName
        )}
      >
        <LayoutGrid className="h-4 w-4 shrink-0" />
        <span>All Categories</span>
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 shrink-0 transition-transform duration-200 ease-out",
            open && "rotate-180"
          )}
        />
      </button>

      {/* Dropdown + Side Mega-Menu Flyout Container */}
      <div
        role="menu"
        aria-hidden={!open}
        onMouseLeave={scheduleHoverClose}
        className={cn(
          "absolute left-0 top-full mt-2 origin-top-left transition-all duration-200 ease-out",
          open
            ? "opacity-100 translate-y-0 scale-100 pointer-events-auto"
            : "opacity-0 -translate-y-1.5 scale-95 pointer-events-none"
        )}
      >
        <div ref={menuPanelRef} className="relative flex items-start">
          <div className="w-72 rounded-xl border border-border bg-card shadow-xl overflow-hidden">
            <div className="p-2 border-b bg-muted/40">
              <div
                className={cn(
                  "flex items-center gap-2 px-2.5 py-1.5 rounded-lg font-semibold text-xs",
                  headerBgClassName
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
                <span>{headerLabel}</span>
              </div>
            </div>
            <div className="p-2 max-h-[380px] overflow-y-auto overscroll-contain [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-muted-foreground/25 [&::-webkit-scrollbar-thumb]:rounded-full">
              <ul className="space-y-0.5">
                {categories.map((cat) => {
                  const hasSubMenu = cat.children.length > 0;
                  const isActive = activeHovered?.id === cat.id;

                  return (
                    <li
                      key={cat.id}
                      onMouseEnter={(e) => {
                        cancelHoverClose();
                        if (hasSubMenu) {
                          setFlyoutTop(
                            computeFlyoutTop(menuPanelRef.current, e.currentTarget, cat.children.length)
                          );
                          setHoveredId(cat.id);
                        } else {
                          setHoveredId(null);
                        }
                      }}
                    >
                      <Link
                        href={cat.href}
                        onClick={() => setOpen(false)}
                        className={cn(
                          "flex items-center justify-between px-3 py-2 text-sm font-medium rounded-lg transition-all duration-150 group",
                          isActive
                            ? cn("bg-primary/10 text-primary translate-x-0.5", styles.linkHover)
                            : cn("text-foreground/90 hover:translate-x-0.5 hover:bg-muted/70", styles.linkHover)
                        )}
                      >
                        <span className="truncate">{cat.name}</span>
                        {hasSubMenu && (
                          <ChevronRight className="h-4 w-4 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-current shrink-0" />
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          {/* Right Mega-Menu Flyout Panel Aligned Beside Hovered Item */}
          {open && activeHovered && (
            <div
              onMouseEnter={cancelHoverClose}
              style={{ top: `${flyoutTop}px` }}
              className="hidden md:block absolute left-full pl-2 z-50 w-60 sm:w-64 animate-in fade-in-0 slide-in-from-left-1 duration-150"
            >
              <CategoryMegaPanel
                category={activeHovered}
                accent={accent}
                onNavigate={() => {
                  setOpen(false);
                  setHoveredId(null);
                }}
                className="max-h-[420px] overflow-y-auto"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
