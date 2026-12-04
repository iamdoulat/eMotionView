"use client";

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useCurrency } from '@/hooks/use-currency';
import { cn } from '@/lib/utils';
import { Search, X, Loader2, ArrowRight, Package } from 'lucide-react';
import { triggerNavigationLoader } from '@/components/navigation-loader';

export interface SearchProductResult {
  id: string;
  _id?: string;
  name: string;
  permalink: string;
  price: number;
  originalPrice?: number;
  discountPercentage?: number;
  brand?: string;
  categories?: string[];
  sku?: string;
  stock?: number;
  manageStock?: boolean;
  images?: string[];
  rating?: number;
  reviewCount?: number;
}

interface LiveSearchProps {
  isMobile?: boolean;
  className?: string;
  placeholder?: string;
  suggestedKeywords?: string[];
  onNavigate?: () => void;
}

const DEFAULT_ANIMATED_SEARCH_TAGS = [
  'Search here',
  'Anker Power Bank',
  'Smart Watches',
  'Wireless Earbuds',
  'Fast Charger',
  'Bluetooth Speaker',
  'Headphones',
  'USB-C Cable',
  'Smart Home',
];

let cachedSuggestPromise: Promise<string[]> | null = null;
let cachedSuggestKeywords: string[] | null = null;

async function loadCatalogSearchTags(): Promise<string[]> {
  if (cachedSuggestKeywords) return cachedSuggestKeywords;
  if (!cachedSuggestPromise) {
    cachedSuggestPromise = fetch('/api/products/search?suggest=1')
      .then((res) => (res.ok ? res.json() : { suggestions: [] }))
      .then((data) => {
        const list = Array.isArray(data?.suggestions)
          ? data.suggestions.filter((s: unknown): s is string => typeof s === 'string' && s.trim().length >= 3)
          : [];
        cachedSuggestKeywords = list;
        return list;
      })
      .catch(() => []);
  }
  return cachedSuggestPromise;
}

export function LiveSearch({
  isMobile = false,
  className,
  placeholder = "Search here",
  suggestedKeywords,
  onNavigate,
}: LiveSearchProps) {
  const router = useRouter();
  const { formatPrice } = useCurrency();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchProductResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const [catalogTags, setCatalogTags] = useState<string[]>([]);
  const [typedPlaceholder, setTypedPlaceholder] = useState<string>(placeholder);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Load dynamic catalog tags/names/brands once per browser session for animated hints
  useEffect(() => {
    let active = true;
    loadCatalogSearchTags().then((tags) => {
      if (active && tags.length > 0) {
        setCatalogTags(tags);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Build deduplicated pool of search hint tags
  const keywordPool = React.useMemo(() => {
    const merged = [
      'Search here',
      ...(suggestedKeywords || []),
      ...catalogTags,
      ...DEFAULT_ANIMATED_SEARCH_TAGS,
    ];
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const raw of merged) {
      const clean = raw.replace(/\s+/g, ' ').trim();
      const norm = clean.toLowerCase();
      if (clean.length >= 3 && clean.length <= 32 && !seen.has(norm)) {
        seen.add(norm);
        unique.push(clean);
      }
    }
    return unique.length > 0 ? unique : DEFAULT_ANIMATED_SEARCH_TAGS;
  }, [suggestedKeywords, catalogTags]);

  const keywordPoolRef = useRef<string[]>(keywordPool);
  useEffect(() => {
    keywordPoolRef.current = keywordPool;
  }, [keywordPool]);

  // Continuous random-order typewriter animation for the header search placeholder
  useEffect(() => {
    if (query.trim().length > 0) return;

    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let cursorIntervalId: ReturnType<typeof setInterval> | null = null;

    let currentPhrase = 'Search here';
    let charIndex = 0;
    let phase: 'typing' | 'pausing' | 'deleting' = 'typing';
    let showCursor = true;
    let lastPhrase = '';

    const pickRandomPhrase = (): string => {
      const pool = keywordPoolRef.current;
      if (pool.length <= 1) return pool[0] || 'Search here';
      let next = pool[Math.floor(Math.random() * pool.length)];
      let guard = 0;
      while (next === lastPhrase && guard < 8) {
        next = pool[Math.floor(Math.random() * pool.length)];
        guard += 1;
      }
      return next;
    };

    const renderFrame = () => {
      const text = currentPhrase.slice(0, charIndex);
      setTypedPlaceholder(`${text}${showCursor ? '|' : ''}`);
    };

    cursorIntervalId = setInterval(() => {
      if (cancelled) return;
      showCursor = !showCursor;
      renderFrame();
    }, 480);

    const step = () => {
      if (cancelled) return;

      if (phase === 'typing') {
        if (charIndex < currentPhrase.length) {
          charIndex += 1;
          showCursor = true;
          renderFrame();
          timeoutId = setTimeout(step, 70);
        } else {
          phase = 'pausing';
          timeoutId = setTimeout(step, 1500);
        }
      } else if (phase === 'pausing') {
        phase = 'deleting';
        timeoutId = setTimeout(step, 40);
      } else {
        if (charIndex > 0) {
          charIndex -= 1;
          showCursor = true;
          renderFrame();
          timeoutId = setTimeout(step, 35);
        } else {
          lastPhrase = currentPhrase;
          currentPhrase = pickRandomPhrase();
          phase = 'typing';
          timeoutId = setTimeout(step, 260);
        }
      }
    };

    timeoutId = setTimeout(step, 180);

    return () => {
      cancelled = true;
      if (timeoutId) clearTimeout(timeoutId);
      if (cursorIntervalId) clearInterval(cursorIntervalId);
    };
  }, [query]);

  // Debounced search fetcher
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setIsLoading(false);
      setIsOpen(false);
      setSelectedIndex(-1);
      return;
    }

    setIsLoading(true);
    setSelectedIndex(-1);

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/products/search?q=${encodeURIComponent(trimmed)}&limit=7`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.products)) {
            setResults(data.products);
            setIsOpen(true);
          }
        }
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          console.warn('Search query error:', err);
        }
      } finally {
        setIsLoading(false);
      }
    }, 200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  // Handle outside click to close dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleSelectProduct = useCallback((product: SearchProductResult) => {
    setIsOpen(false);
    onNavigate?.();
    triggerNavigationLoader();
    router.push(`/products/${product.permalink || product.id}`);
  }, [router, onNavigate]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;

    if (selectedIndex >= 0 && selectedIndex < results.length) {
      handleSelectProduct(results[selectedIndex]);
      return;
    }

    setIsOpen(false);
    onNavigate?.();
    triggerNavigationLoader();
    router.push(`/products?q=${encodeURIComponent(trimmed)}`);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || results.length === 0) {
      if (e.key === 'Enter') {
        handleSubmit();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1 < results.length ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : results.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
    }
  };

  const handleClear = () => {
    setQuery('');
    setResults([]);
    setIsOpen(false);
    inputRef.current?.focus();
  };

  return (
    <div ref={containerRef} className={cn("relative w-full", className)}>
      <form onSubmit={handleSubmit} className="relative w-full">
        <Input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => {
            if (query.trim().length > 0) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={typedPlaceholder}
          aria-label="Search products"
          autoComplete="off"
          className={cn(
            "rounded-full transition-all duration-200",
            "border border-[#ff00ff] dark:border-[#ff33ff]",
            "focus-visible:border-[#ff00ff] dark:focus-visible:border-[#ff33ff]",
            "focus-visible:ring-1 focus-visible:ring-[#ff00ff] dark:focus-visible:ring-[#ff33ff] focus-visible:ring-offset-0",
            isMobile
              ? "h-10 pr-20 text-sm pl-4"
              : "h-11 md:h-12 pr-24 text-sm md:text-base pl-5"
          )}
        />

        {/* Clear & Search Action Buttons */}
        <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {isLoading ? (
            <div className="p-1.5 text-primary animate-spin">
              <Loader2 className={cn(isMobile ? "h-4 w-4" : "h-4 w-4 md:h-5 md:w-5")} />
            </div>
          ) : query ? (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear search"
              className="p-1 rounded-full text-muted-foreground hover:text-foreground hover:bg-secondary/80 transition-colors cursor-pointer"
            >
              <X className={cn(isMobile ? "h-4 w-4" : "h-4 w-4 md:h-4.5 md:w-4.5")} />
            </button>
          ) : null}

          <Button
            type="submit"
            size="icon"
            className={cn(
              "rounded-full bg-primary text-primary-foreground hover:bg-primary/90 transition-transform active:scale-95 shadow-xs cursor-pointer",
              isMobile ? "h-7 w-7" : "h-8 w-8 md:h-9 md:w-9"
            )}
            aria-label="Submit search"
          >
            <Search className={cn(isMobile ? "h-3.5 w-3.5" : "h-4 w-4")} />
          </Button>
        </div>
      </form>

      {/* Live Search Results Dropdown */}
      {isOpen && query.trim().length > 0 && (
        <div
          className={cn(
            "absolute left-0 right-0 top-full mt-2 z-[100]",
            "bg-popover text-popover-foreground border border-border shadow-2xl rounded-2xl overflow-hidden",
            "animate-in fade-in-0 zoom-in-95 duration-150 origin-top"
          )}
        >
          {/* Header Strip */}
          <div className="px-4 py-2.5 bg-secondary/30 border-b border-border/70 flex items-center justify-between text-xs text-muted-foreground">
            <span className="font-semibold text-foreground flex items-center gap-1.5">
              <Search className="h-3.5 w-3.5 text-primary" />
              <span>Products Matching</span>
              <Badge variant="secondary" className="px-1.5 py-0 h-4 text-[10px] font-bold">
                {results.length}
              </Badge>
            </span>
            <span className="text-[11px] opacity-75 hidden sm:inline">Press Enter to search</span>
          </div>

          {/* Results List */}
          {results.length > 0 ? (
            <div className="max-h-[60vh] sm:max-h-[420px] overflow-y-auto divide-y divide-border/50">
              {results.map((product, index) => {
                const isSelected = index === selectedIndex;
                const imageSrc = product.images?.[0] || '/placeholder.png';
                const hasDiscount = Boolean(product.discountPercentage && product.discountPercentage > 0);
                const isOutOfStock = Boolean(product.manageStock && (product.stock ?? 0) <= 0);

                return (
                  <Link
                    key={product.id || product.permalink || index}
                    href={`/products/${product.permalink || product.id}`}
                    onClick={() => {
                      setIsOpen(false);
                      onNavigate?.();
                    }}
                    onMouseEnter={() => setSelectedIndex(index)}
                    className={cn(
                      "flex items-center gap-3 p-3 transition-colors group cursor-pointer",
                      isSelected
                        ? "bg-primary/10 dark:bg-primary/20"
                        : "hover:bg-secondary/40"
                    )}
                  >
                    {/* Thumbnail */}
                    <div className="relative h-12 w-12 sm:h-14 sm:w-14 rounded-xl overflow-hidden border border-border/80 bg-secondary/20 shrink-0 p-1">
                      <Image
                        src={imageSrc}
                        alt={product.name}
                        fill
                        unoptimized
                        className="object-contain transition-transform duration-200 group-hover:scale-105"
                      />
                    </div>

                    {/* Product Details */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        {product.brand && (
                          <span className="text-[10px] font-semibold text-primary uppercase tracking-wider truncate">
                            {product.brand}
                          </span>
                        )}
                        {product.categories?.[0] && (
                          <span className="text-[10px] text-muted-foreground truncate">
                            • {product.categories[0]}
                          </span>
                        )}
                      </div>

                      <h4 className="font-semibold text-xs sm:text-sm text-foreground truncate group-hover:text-primary transition-colors">
                        {product.name}
                      </h4>

                      {/* Price & Stock Row */}
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="font-bold text-xs sm:text-sm text-primary">
                          {formatPrice(product.price)}
                        </span>
                        {hasDiscount && product.originalPrice && product.originalPrice > product.price && (
                          <span className="text-[11px] text-muted-foreground line-through">
                            {formatPrice(product.originalPrice)}
                          </span>
                        )}
                        {hasDiscount && (
                          <Badge variant="destructive" className="h-4 px-1 text-[9px] font-bold">
                            {product.discountPercentage}% OFF
                          </Badge>
                        )}
                        {isOutOfStock ? (
                          <span className="text-[10px] font-semibold text-destructive ml-auto">
                            Out of Stock
                          </span>
                        ) : (
                          <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400 ml-auto flex items-center gap-1">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 inline-block" />
                            In Stock
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : !isLoading ? (
            <div className="p-8 text-center space-y-2">
              <div className="h-12 w-12 rounded-full bg-secondary/60 flex items-center justify-center mx-auto text-muted-foreground">
                <Package className="h-6 w-6" />
              </div>
              <p className="text-sm font-semibold text-foreground">
                No products found for &ldquo;{query}&rdquo;
              </p>
              <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                Try searching with another keyword, model name, or official brand.
              </p>
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span>Searching live catalog...</span>
            </div>
          )}

          {/* Footer View All Results Link */}
          {results.length > 0 && (
            <div className="p-2.5 bg-secondary/20 border-t border-border/70 text-center">
              <button
                type="button"
                onClick={() => handleSubmit()}
                className="w-full py-1.5 px-3 rounded-lg text-xs font-semibold text-primary hover:bg-primary/10 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>View all results for &ldquo;{query}&rdquo;</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
