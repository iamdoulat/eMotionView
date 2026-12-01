
"use client";

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

type BreadcrumbItem = {
  label: string;
  href?: string;
};

type BreadcrumbProps = {
  items: BreadcrumbItem[];
  className?: string;
};

export function Breadcrumb({ items, className }: BreadcrumbProps) {
  return (
    <nav aria-label="Breadcrumb" className={cn("text-xs sm:text-sm text-muted-foreground", className)}>
      <ol className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <li key={item.label + index} className="inline-flex items-center gap-1.5 sm:gap-2 min-w-0">
              {index > 0 && <ChevronRight className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0 text-muted-foreground/60" />}
              {item.href && !isLast ? (
                <Link href={item.href} className="hover:text-primary transition-colors whitespace-nowrap">
                  {item.label}
                </Link>
              ) : (
                <span className="font-medium text-foreground truncate max-w-[230px] sm:max-w-md lg:max-w-xl" title={item.label}>
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
