"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import type { HomepageProductGridSettings, Product, ProductCardStyle } from '@/lib/placeholder-data';
import { defaultHomepageProductGridSettings } from '@/lib/placeholder-data';
import { ProductCard } from '@/components/product-card';

interface HomepageProductGridProps {
  products: Product[];
  gridSettings?: Partial<HomepageProductGridSettings> | null;
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

export function HomepageProductGrid({ products, gridSettings }: HomepageProductGridProps) {
  const settings: HomepageProductGridSettings = useMemo(() => {
    const mode = gridSettings?.sizingMode === 'manual' ? 'manual' : 'auto';
    const validStyles: ProductCardStyle[] = ['current', 'style1', 'style2', 'style3', 'style4'];
    const rawStyle = gridSettings?.cardStyle as ProductCardStyle;
    const cardStyle: ProductCardStyle = validStyles.includes(rawStyle)
      ? rawStyle
      : defaultHomepageProductGridSettings.cardStyle || 'current';
    return {
      sizingMode: mode,
      cardsPerRow: clamp(Number(gridSettings?.cardsPerRow || defaultHomepageProductGridSettings.cardsPerRow), 2, 8),
      rows: clamp(Number(gridSettings?.rows || defaultHomepageProductGridSettings.rows), 1, 6),
      cardWidth: clamp(Number(gridSettings?.cardWidth || defaultHomepageProductGridSettings.cardWidth), 140, 440),
      cardHeight: clamp(Number(gridSettings?.cardHeight || defaultHomepageProductGridSettings.cardHeight), 240, 600),
      cardStyle,
    };
  }, [gridSettings]);

  const containerRef = useRef<HTMLDivElement>(null);
  const [manualCols, setManualCols] = useState<number | null>(null);

  useEffect(() => {
    if (settings.sizingMode !== 'manual') {
      setManualCols(null);
      return;
    }

    const el = containerRef.current;
    if (!el) return;

    const calculateCols = () => {
      const width = el.clientWidth;
      if (!width) return;
      const gap = width >= 1280 ? 20 : width >= 640 ? 16 : 12;
      const cols = Math.max(1, Math.floor((width + gap) / (settings.cardWidth + gap)));
      setManualCols(cols);
    };

    calculateCols();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => calculateCols());
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', calculateCols);
    return () => window.removeEventListener('resize', calculateCols);
  }, [settings.sizingMode, settings.cardWidth]);

  if (settings.sizingMode === 'manual') {
    const fallbackCols = Math.max(2, Math.floor(1280 / (settings.cardWidth + 16)));
    const activeCols = manualCols ?? fallbackCols;
    const maxItems = activeCols * settings.rows;
    const visibleProducts = products.slice(0, maxItems);

    return (
      <div
        ref={containerRef}
        className="grid gap-x-3 gap-y-5 sm:gap-x-4 xl:gap-x-5"
        style={{
          gridTemplateColumns: manualCols
            ? `repeat(${manualCols}, minmax(0, ${settings.cardWidth}px))`
            : `repeat(auto-fill, minmax(min(100%, ${settings.cardWidth}px), 1fr))`,
          justifyContent: manualCols && manualCols > 1 ? 'space-between' : 'center',
        }}
      >
        {visibleProducts.map((product) => (
          <div key={product.id} className="w-full">
            <ProductCard product={product} cardHeight={settings.cardHeight} cardStyle={settings.cardStyle} />
          </div>
        ))}
      </div>
    );
  }

  // Auto mode: cardsPerRow drives desktop column count & responsive card sizing
  const totalDesktopItems = settings.cardsPerRow * settings.rows;
  const visibleProducts = products.slice(0, totalDesktopItems);
  const mdCols = Math.min(settings.cardsPerRow, 4);

  return (
    <div
      className="hp-auto-grid gap-x-3 gap-y-5 sm:gap-x-4 xl:gap-x-5"
      style={
        {
          '--hp-cols-md': mdCols,
          '--hp-cols-lg': settings.cardsPerRow,
        } as React.CSSProperties
      }
    >
      {visibleProducts.map((product, index) => (
        <div
          key={product.id}
          className={
            settings.rows === 1 && settings.cardsPerRow > 4 && index >= 4
              ? 'hidden lg:block'
              : ''
          }
        >
          <ProductCard product={product} cardStyle={settings.cardStyle} />
        </div>
      ))}
    </div>
  );
}
