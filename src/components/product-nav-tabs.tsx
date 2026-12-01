"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export interface TabItem {
  id: string;
  label: string;
}

const DEFAULT_TABS: TabItem[] = [
  { id: "specification", label: "Specification" },
  { id: "description", label: "Description" },
  { id: "questions", label: "Questions" },
  { id: "video", label: "Video" },
  { id: "reviews", label: "Reviews" },
];

interface ProductNavTabsProps {
  tabs?: TabItem[];
}

export function ProductNavTabs({ tabs = DEFAULT_TABS }: ProductNavTabsProps) {
  const [activeTab, setActiveTab] = useState<string>("specification");

  useEffect(() => {
    // Sync with URL hash if present
    if (typeof window !== "undefined" && window.location.hash) {
      const hash = window.location.hash.replace("#", "");
      if (tabs.some((t) => t.id === hash)) {
        setActiveTab(hash);
      }
    }

    const observerCallback: IntersectionObserverCallback = (entries) => {
      // Find intersecting elements
      const visible = entries.filter((entry) => entry.isIntersecting);
      if (visible.length > 0) {
        // Pick the element closest to the top of the viewport
        visible.sort((a, b) => Math.abs(a.boundingClientRect.top) - Math.abs(b.boundingClientRect.top));
        setActiveTab(visible[0].target.id);
      }
    };

    const observer = new IntersectionObserver(observerCallback, {
      rootMargin: "-145px 0px -55% 0px",
      threshold: [0, 0.15, 0.4, 0.7],
    });

    tabs.forEach((tab) => {
      const el = document.getElementById(tab.id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [tabs]);

  const handleTabClick = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    setActiveTab(id);
    const element = document.getElementById(id);
    if (element) {
      // Smooth scroll accounting for desktop/mobile sticky header + tabs navbar
      const yOffset = typeof window !== "undefined" && window.innerWidth < 768 ? -190 : -142;
      const y = element.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: y, behavior: "smooth" });
      window.history.replaceState(null, "", `#${id}`);
    }
  };

  return (
    <div className="sticky top-[128px] md:top-20 z-30 w-full bg-background/95 backdrop-blur-md supports-[backdrop-filter]:bg-background/85 border-y border-border/80 shadow-xs transition-colors">
      <nav
        aria-label="Product Sections"
        className="flex items-center gap-1.5 sm:gap-2.5 overflow-x-auto py-2.5 px-1 no-scrollbar"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <a
              key={tab.id}
              href={`#${tab.id}`}
              onClick={(e) => handleTabClick(e, tab.id)}
              className={cn(
                "inline-flex items-center justify-center px-3.5 sm:px-4 py-1.5 rounded-full text-xs sm:text-sm transition-all duration-200 shrink-0 select-none cursor-pointer font-medium",
                isActive
                  ? "bg-purple-700 hover:bg-purple-800 dark:bg-purple-600 dark:hover:bg-purple-500 text-white font-semibold shadow-xs"
                  : "bg-secondary/50 text-muted-foreground hover:text-foreground hover:bg-secondary/80 border border-border/60"
              )}
            >
              {tab.label}
            </a>
          );
        })}
      </nav>
    </div>
  );
}
