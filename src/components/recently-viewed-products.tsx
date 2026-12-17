"use client";

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronRight, Clock, Eye } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useCurrency } from '@/hooks/use-currency';

const STORAGE_KEY = 'emotionview_recently_viewed_products';
const MAX_STORED_ITEMS = 10;
const MAX_VISIBLE_ITEMS = 4;

export interface RecentlyViewedItem {
  id: string;
  permalink: string;
  name: string;
  price: number;
  originalPrice?: number;
  discountPercentage?: number;
  image: string;
}

interface RecentlyViewedProductsProps {
  currentProduct: RecentlyViewedItem;
}

export function RecentlyViewedProducts({ currentProduct }: RecentlyViewedProductsProps) {
  const { formatPrice } = useCurrency();
  const [recentItems, setRecentItems] = useState<RecentlyViewedItem[]>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const parsed: RecentlyViewedItem[] = raw ? JSON.parse(raw) : [];
      const validExisting = Array.isArray(parsed)
        ? parsed.filter((item) => item && item.id && item.name)
        : [];

      // Exclude current product from display list so visitor sees the last 4 products they viewed
      const displayList = validExisting
        .filter((item) => item.id !== currentProduct.id)
        .slice(0, MAX_VISIBLE_ITEMS);
      setRecentItems(displayList);

      // Move / prepend currentProduct to the top of persisted history
      const updated = [
        currentProduct,
        ...validExisting.filter((item) => item.id !== currentProduct.id),
      ].slice(0, MAX_STORED_ITEMS);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      setRecentItems([]);
    }
  }, [currentProduct]);

  return (
    <aside aria-label="Recently viewed products">
      <div className="rounded-2xl border border-border/80 bg-card shadow-xs overflow-hidden">
        {/* Styled Header Banner */}
        <div className="flex items-center justify-between gap-2 px-4 py-3.5 border-b border-border/70 bg-gradient-to-r from-violet-500/10 via-primary/5 to-fuchsia-500/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-7 w-7 rounded-lg bg-gradient-to-br from-violet-600 via-primary to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Clock className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <h3 className="font-bold text-sm text-foreground leading-tight truncate">
                Recent View
              </h3>
              <p className="text-[10px] text-muted-foreground leading-tight mt-0.5">
                Your browsing history
              </p>
            </div>
          </div>
          {mounted && recentItems.length > 0 && (
            <Badge
              variant="secondary"
              className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 shrink-0"
            >
              Last {recentItems.length}
            </Badge>
          )}
        </div>

        {/* Body */}
        <div className="p-3.5">
          {!mounted ? (
            <div className="space-y-2.5">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-3 rounded-xl border border-border/50 p-2.5 animate-pulse"
                >
                  <div className="h-[72px] w-[72px] rounded-lg bg-muted shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-4/5 rounded bg-muted" />
                    <div className="h-3 w-2/5 rounded bg-muted" />
                  </div>
                </div>
              ))}
            </div>
          ) : recentItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border/80 bg-muted/20 p-5 text-center space-y-1.5">
              <Eye className="h-5 w-5 text-muted-foreground/60 mx-auto" />
              <p className="text-xs font-semibold text-foreground">No recent products yet</p>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Products you view will appear here (up to the last 4 items).
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
              {recentItems.map((item) => {
                const href = `/products/${item.permalink || item.id}`;
                return (
                  <Link
                    key={item.id}
                    href={href}
                    className="group flex flex-row sm:flex-col lg:flex-row items-center sm:items-stretch lg:items-center gap-3 rounded-xl border border-border/75 bg-background hover:bg-card hover:border-primary/40 hover:shadow-md hover:-translate-y-0.5 p-2.5 transition-all duration-200"
                  >
                    <div className="relative h-[72px] w-[72px] sm:h-28 sm:w-full lg:h-[72px] lg:w-[72px] rounded-lg bg-white dark:bg-secondary/30 border border-border/60 overflow-hidden shrink-0 flex items-center justify-center p-1.5 shadow-2xs">
                      <Image
                        src={item.image || 'https://placehold.co/200x200.png'}
                        alt={item.name}
                        width={96}
                        height={96}
                        unoptimized
                        className="h-full w-full object-contain group-hover:scale-105 transition-transform duration-200"
                      />
                      {Boolean(item.discountPercentage && item.discountPercentage > 0) && (
                        <span className="absolute top-1 left-1 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 px-1.5 py-0.5 text-[9px] font-bold text-white leading-none shadow-2xs">
                          -{item.discountPercentage}%
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <h4 className="text-xs font-semibold text-foreground line-clamp-2 leading-snug group-hover:text-primary transition-colors">
                        {item.name}
                      </h4>
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-baseline gap-1.5 flex-wrap">
                          <span className="text-xs sm:text-sm font-extrabold text-primary">
                            {formatPrice(item.price)}
                          </span>
                          {Boolean(item.originalPrice && item.originalPrice > item.price) && (
                            <span className="text-[11px] text-muted-foreground line-through">
                              {formatPrice(item.originalPrice!)}
                            </span>
                          )}
                        </div>
                        <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50 group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0" />
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
