"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Minus, Plus, ShoppingCart, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useCart } from '@/hooks/use-cart';
import { useCurrency } from '@/hooks/use-currency';
import {
  OPEN_CART_DRAWER_EVENT,
  calculateCartSummary,
  normalizeCartImage,
} from '@/lib/cart-utils';

export function DesktopCartDrawer() {
  const [open, setOpen] = useState(false);
  const { cart, updateQuantity, removeFromCart, isInitialized } = useCart();
  const { formatPrice } = useCurrency();

  useEffect(() => {
    const handleOpen = () => {
      if (typeof window !== 'undefined' && window.innerWidth >= 768) {
        setOpen(true);
      }
    };
    const handleResize = () => {
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setOpen(false);
      }
    };

    window.addEventListener(OPEN_CART_DRAWER_EVENT, handleOpen);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener(OPEN_CART_DRAWER_EVENT, handleOpen);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const tawk = (window as any).Tawk_API;
    try {
      if (open) {
        tawk?.hideWidget?.();
      } else {
        tawk?.showWidget?.();
      }
    } catch {}
    return () => {
      try {
        (window as any).Tawk_API?.showWidget?.();
      } catch {}
    };
  }, [open]);

  const { totalItemsCount, grossSubtotal, discountTotal, netSubtotal } = calculateCartSummary(cart);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent
        side="right"
        hideCloseButton
        overlayClassName="hidden md:block z-[2147483000] bg-black/40"
        className="hidden md:flex flex-col p-0 gap-0 z-[2147483647] w-full sm:max-w-[420px] border-l border-border/80 bg-background shadow-2xl"
      >
        <SheetHeader className="sr-only">
          <SheetTitle>Shopping Cart</SheetTitle>
          <SheetDescription>Review cart items, adjust quantities, and proceed to checkout.</SheetDescription>
        </SheetHeader>

        {/* Purple Drawer Header */}
        <div className="bg-[#7E22CE] text-white px-5 py-3.5 flex items-center justify-between shrink-0 shadow-sm selection:bg-white selection:text-[#7E22CE]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-full bg-[#490080] text-white ring-1 ring-white/25 flex items-center justify-center shrink-0 shadow-sm">
              <ShoppingCart className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-headline text-base font-bold leading-tight tracking-tight text-white">
                Shopping Cart
              </h2>
              <p className="text-xs text-white/85">
                {totalItemsCount} {totalItemsCount === 1 ? 'item' : 'items'}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close shopping cart"
            onClick={() => setOpen(false)}
            className="h-8 w-8 rounded-full flex items-center justify-center text-white/90 hover:text-white hover:bg-white/15 transition-colors cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Cart Items List */}
        <div className="flex-1 min-h-0 overflow-y-auto modal-scrollbar px-5 py-3">
          {!isInitialized ? null : cart.length === 0 ? (
            <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center py-10 space-y-4">
              <div className="h-16 w-16 rounded-full bg-primary/10 text-primary flex items-center justify-center">
                <ShoppingCart className="h-8 w-8" />
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-base text-foreground">Your Shopping Cart is Empty</p>
                <p className="text-xs text-muted-foreground max-w-[260px]">
                  Add gadgets or accessories to your cart and review them right here.
                </p>
              </div>
              <Button asChild onClick={() => setOpen(false)} className="bg-[#7E22CE] hover:bg-purple-800 text-white">
                <Link href="/products">Explore Products</Link>
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {cart.map((item) => {
                const thumb = normalizeCartImage(item.images?.[0]);
                const unitDisplay =
                  item.originalPrice && item.originalPrice > item.price ? item.originalPrice : item.price;

                return (
                  <div key={item.id} className="py-4 first:pt-2 flex items-start gap-3.5">
                    <Link
                      href={`/products/${item.permalink || item.id}`}
                      onClick={() => setOpen(false)}
                      className="h-16 w-16 rounded-lg border border-border/70 bg-white p-1 shrink-0 overflow-hidden flex items-center justify-center"
                    >
                      <Image
                        src={thumb}
                        alt={item.name}
                        width={64}
                        height={64}
                        className="h-full w-full object-contain"
                      />
                    </Link>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/products/${item.permalink || item.id}`}
                          onClick={() => setOpen(false)}
                          className="text-sm font-medium text-foreground hover:text-primary line-clamp-2 leading-snug"
                        >
                          {item.name}
                        </Link>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.id)}
                          aria-label={`Remove ${item.name}`}
                          className="h-7 w-7 rounded-full border border-destructive/35 flex items-center justify-center text-destructive/80 hover:text-destructive hover:border-destructive/70 hover:bg-destructive/10 transition-colors shrink-0 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <p className="text-xs text-muted-foreground mt-1">
                        {formatPrice(unitDisplay)} &times; {item.quantity}
                      </p>

                      <div className="flex items-center justify-between gap-2 mt-2.5">
                        <span className="text-sm font-bold text-[#7E22CE] dark:text-purple-400">
                          {formatPrice(item.price * item.quantity)}
                        </span>

                        <div className="inline-flex items-center rounded-full border border-border/80 bg-background px-1 py-0.5 shadow-sm">
                          <button
                            type="button"
                            aria-label={`Decrease quantity for ${item.name}`}
                            onClick={() => updateQuantity(item.id, item.quantity - 1)}
                            className="h-6 w-6 rounded-full flex items-center justify-center text-[#7E22CE] dark:text-purple-400 hover:bg-muted transition-colors cursor-pointer"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-7 text-center text-xs font-semibold tabular-nums text-foreground">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase quantity for ${item.name}`}
                            onClick={() => updateQuantity(item.id, item.quantity + 1)}
                            className="h-6 w-6 rounded-full flex items-center justify-center text-[#7E22CE] dark:text-purple-400 hover:bg-muted transition-colors cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Sticky Bottom Summary + Checkout */}
        {cart.length > 0 && (
          <div className="shrink-0 border-t border-border/70 bg-card">
            <div className="px-5 py-4 space-y-2 text-sm">
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Sub Total</span>
                <span className="font-medium text-foreground">{formatPrice(grossSubtotal)}</span>
              </div>
              {discountTotal > 0 && (
                <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
                  <span>Discount</span>
                  <span className="font-medium">- {formatPrice(discountTotal)}</span>
                </div>
              )}
              <div className="border-t border-border/60 pt-2.5 mt-2 flex items-center justify-between">
                <span className="font-semibold text-base text-foreground">Total</span>
                <span className="font-bold text-xl text-foreground">{formatPrice(netSubtotal)}</span>
              </div>
            </div>

            <Link
              href="/checkout"
              onClick={() => setOpen(false)}
              className="w-full h-12 bg-[#7E22CE] hover:bg-purple-800 text-white font-bold text-base flex items-center justify-center transition-colors"
            >
              Checkout
            </Link>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
