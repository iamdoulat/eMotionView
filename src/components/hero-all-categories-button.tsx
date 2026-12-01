"use client";

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronRight, LayoutGrid } from 'lucide-react';
import { cn } from '@/lib/utils';

interface HeroCategoryItem {
  id: string;
  name: string;
  permalink: string;
}

interface HeroAllCategoriesButtonProps {
  categories: HeroCategoryItem[];
}

export function HeroAllCategoriesButton({ categories }: HeroAllCategoriesButtonProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative z-40 shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={cn(
          "inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg font-semibold text-xs sm:text-sm text-white shadow-sm transition-all duration-200 cursor-pointer select-none",
          "bg-blue-600 hover:bg-blue-700 active:scale-[0.98]",
          open && "bg-blue-700 ring-2 ring-blue-500/30"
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

      {/* Smooth Dropdown Category Panel */}
      <div
        role="menu"
        aria-hidden={!open}
        className={cn(
          "absolute left-0 top-full mt-2 w-72 rounded-xl border border-border/80 bg-card/95 backdrop-blur-md shadow-xl overflow-hidden origin-top-left transition-all duration-200 ease-out",
          open
            ? "opacity-100 translate-y-0 scale-100 pointer-events-auto"
            : "opacity-0 -translate-y-1.5 scale-95 pointer-events-none"
        )}
      >
        <div className="p-2 border-b bg-blue-600/5">
          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-blue-600 text-white font-semibold text-xs">
            <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
            <span>Browse All Categories</span>
          </div>
        </div>
        <div className="p-2 max-h-[360px] overflow-y-auto overscroll-contain [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:bg-muted-foreground/25 [&::-webkit-scrollbar-thumb]:rounded-full">
          <ul className="space-y-0.5">
            {categories.map((cat) => (
              <li key={cat.id}>
                <Link
                  href={`/category/${cat.permalink}`}
                  onClick={() => setOpen(false)}
                  className="flex items-center justify-between px-3 py-2 text-sm font-medium text-foreground/90 rounded-lg transition-all duration-150 hover:bg-blue-500/10 hover:text-blue-600 dark:hover:text-blue-400 hover:translate-x-0.5 group"
                >
                  <span className="truncate">{cat.name}</span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600 dark:group-hover:text-blue-400 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
