"use client";

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Heart, ShoppingBag, ShoppingCart, X } from 'lucide-react';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import Image from 'next/image';
import Link from 'next/link';
import type { Product } from '@/lib/placeholder-data';
import { useWishlist } from '@/hooks/use-wishlist';
import { useCart } from '@/hooks/use-cart';
import { useCurrency } from '@/hooks/use-currency';

interface WishlistViewProps {
  inAccountShell?: boolean;
}

export function WishlistView({ inAccountShell = false }: WishlistViewProps) {
  const { wishlistItems, removeFromWishlist, isInitialized, isLoading } = useWishlist();
  const { addToCart } = useCart();
  const { formatPrice } = useCurrency();

  const handleMoveToCart = (product: Product) => {
    addToCart(product, 1);
    removeFromWishlist(product.id);
  };

  if (!isInitialized || isLoading) {
    return (
      <div className="flex justify-center items-center min-h-[260px] py-10">
        <LoadingSpinner size="lg" label="Loading your wishlist..." />
      </div>
    );
  }

  return (
    <div className={inAccountShell ? 'space-y-4' : 'container mx-auto px-4 py-6 md:py-8 space-y-5'}>
      {/* Top Header Card */}
      <header className="rounded-2xl border border-border/80 bg-card px-4 py-3.5 sm:px-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="h-10 w-10 rounded-xl bg-gradient-to-br from-rose-500 via-pink-500 to-fuchsia-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <Heart className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-headline text-lg sm:text-xl font-bold tracking-tight text-foreground truncate">
                My Wishlist
              </h1>
              <Badge className="rounded-full bg-gradient-to-r from-indigo-600 to-blue-600 text-white border-0 font-bold text-[11px] px-2.5 py-0.5 shadow-2xs">
                {wishlistItems.length} saved
              </Badge>
            </div>
            <p className="text-[11px] sm:text-xs text-muted-foreground truncate">
              Save favorite products to track stock and move to cart anytime.
            </p>
          </div>
        </div>

        <Button
          asChild
          size="sm"
          className="h-9 rounded-xl px-4 text-xs font-semibold gap-1.5 shrink-0 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white border-0 shadow-xs hover:opacity-95"
        >
          <Link href="/products">
            <ShoppingBag className="h-3.5 w-3.5" />
            Browse Store
          </Link>
        </Button>
      </header>

      {wishlistItems.length > 0 ? (
        <div
          className={
            inAccountShell
              ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
              : 'grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-x-4 md:grid-cols-3 lg:grid-cols-4'
          }
        >
          {wishlistItems.map((product) => (
            <Card
              key={product.id}
              className="group overflow-hidden rounded-2xl border border-border/80 shadow-xs hover:shadow-md hover:border-primary/40 transition-all duration-200 flex flex-col h-full bg-card"
            >
              <CardHeader className="p-3 pb-0">
                <div className="relative aspect-square rounded-xl bg-white dark:bg-secondary/25 border border-border/50 overflow-hidden">
                  <Link href={`/products/${product.permalink || product.id}`} className="block w-full h-full">
                    <Image
                      src={product.images?.[0] || 'https://placehold.co/600x600.png'}
                      alt={product.name}
                      width={300}
                      height={300}
                      unoptimized
                      className="w-full h-full object-contain p-3 group-hover:scale-105 transition-transform duration-300"
                    />
                  </Link>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute top-2 right-2 h-7 w-7 rounded-full border border-destructive/25 bg-white/90 dark:bg-background/90 text-destructive hover:bg-destructive hover:text-destructive-foreground shadow-xs"
                    onClick={() => removeFromWishlist(product.id)}
                  >
                    <X className="h-3.5 w-3.5" />
                    <span className="sr-only">Remove from wishlist</span>
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="p-3.5 flex-grow flex flex-col">
                <h3 className="text-sm font-semibold h-10 line-clamp-2 text-foreground">
                  <Link href={`/products/${product.permalink || product.id}`} className="hover:text-primary transition-colors">
                    {product.name}
                  </Link>
                </h3>
                <p className="text-base sm:text-lg font-extrabold text-primary mt-2">{formatPrice(product.price)}</p>
              </CardContent>
              <CardFooter className="p-3.5 pt-0">
                <Button
                  size="sm"
                  className="w-full h-9 rounded-xl font-semibold bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white border-0 shadow-xs hover:opacity-95"
                  onClick={() => handleMoveToCart(product)}
                >
                  <ShoppingCart className="mr-2 h-4 w-4" />
                  Move to Cart
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      ) : (
        <div className="text-center py-14 md:py-16 border border-border/80 rounded-2xl px-4 bg-card shadow-xs">
          <span className="mx-auto flex items-center justify-center h-12 w-12 rounded-2xl bg-gradient-to-br from-rose-500/15 to-fuchsia-500/15 border border-rose-500/20 text-rose-600">
            <Heart className="h-6 w-6" />
          </span>
          <h2 className="mt-3 text-base sm:text-lg font-bold text-foreground">Your wishlist is empty</h2>
          <p className="mt-1 text-xs sm:text-sm text-muted-foreground">Looks like you haven&apos;t added anything yet.</p>
          <Button
            asChild
            size="sm"
            className="mt-5 h-9 px-4 rounded-xl font-semibold gap-1.5 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white border-0 shadow-sm hover:opacity-95"
          >
            <Link href="/products">
              <ShoppingBag className="h-3.5 w-3.5" />
              Start Shopping
            </Link>
          </Button>
        </div>
      )}
    </div>
  );
}
