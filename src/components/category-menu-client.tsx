"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ChevronRight, LayoutGrid } from "lucide-react";
import { Card } from "@/components/ui/card";
import { CategoryMegaPanel, computeFlyoutTop } from "@/components/category-mega-panel";
import type { CategoryMenuItem } from "@/lib/category-hierarchy";
import { cn } from "@/lib/utils";

interface CategoryMenuClientProps {
  categories: CategoryMenuItem[];
  className?: string;
}

export function CategoryMenuClient({ categories, className }: CategoryMenuClientProps) {
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [flyoutTop, setFlyoutTop] = useState(0);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelClose = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const scheduleClose = () => {
    cancelClose();
    closeTimerRef.current = setTimeout(() => {
      setActiveCategoryId(null);
    }, 120);
  };

  const handleCategoryEnter = (cat: CategoryMenuItem, itemEl: HTMLElement | null) => {
    cancelClose();
    if (cat.children.length > 0) {
      setFlyoutTop(computeFlyoutTop(wrapperRef.current, itemEl, cat.children.length));
      setActiveCategoryId(cat.id);
    } else {
      setActiveCategoryId(null);
    }
  };

  const activeCategory =
    categories.find((cat) => cat.id === activeCategoryId && cat.children.length > 0) || null;

  return (
    <div
      ref={wrapperRef}
      className={cn("relative h-full z-30 overflow-visible", className)}
      onMouseLeave={scheduleClose}
    >
      <Card className="rounded-xl border border-border/70 shadow-xs overflow-hidden flex flex-col h-full bg-card">
        <div className="p-2 border-b bg-primary/5 shrink-0">
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-primary text-primary-foreground font-semibold text-sm sm:text-base shadow-xs">
            <LayoutGrid className="h-4 w-4 shrink-0" />
            <span>All Categories</span>
          </div>
        </div>
        <nav className="p-2 flex-1 min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-muted-foreground/20 [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-muted-foreground/40">
          <ul className="space-y-0.5">
            {categories.map((cat) => {
              const isActive = activeCategory?.id === cat.id;

              return (
                <li
                  key={cat.id}
                  onMouseEnter={(e) => handleCategoryEnter(cat, e.currentTarget)}
                  onFocus={(e) => handleCategoryEnter(cat, e.currentTarget)}
                >
                  <Link
                    href={cat.href}
                    onClick={() => setActiveCategoryId(null)}
                    className={cn(
                      "flex items-center justify-between px-3 py-2 text-sm font-medium rounded-lg transition-all duration-150 group",
                      isActive
                        ? "bg-primary/10 text-primary translate-x-0.5"
                        : "text-foreground/90 hover:bg-primary/8 hover:text-primary hover:translate-x-0.5"
                    )}
                  >
                    <span className="truncate">{cat.name}</span>
                    {cat.children.length > 0 && (
                      <ChevronRight
                        className={cn(
                          "h-4 w-4 transition-transform shrink-0",
                          isActive
                            ? "text-primary translate-x-0.5"
                            : "text-muted-foreground/50 group-hover:translate-x-0.5 group-hover:text-primary"
                        )}
                      />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </Card>

      {/* Hover Mega-Menu Flyout Panel Aligned Beside Hovered Row */}
      {activeCategory && (
        <div
          onMouseEnter={cancelClose}
          style={{ top: `${flyoutTop}px` }}
          className="hidden lg:block absolute left-full pl-2 z-50 w-60 sm:w-64 animate-in fade-in-0 slide-in-from-left-2 duration-150"
        >
          <CategoryMegaPanel
            category={activeCategory}
            onNavigate={() => setActiveCategoryId(null)}
            className="max-h-[420px] overflow-y-auto"
          />
        </div>
      )}
    </div>
  );
}
