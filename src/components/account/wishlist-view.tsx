"use client";

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Heart, ShoppingCart, X } from 'lucide-react';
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
    <div className={inAccountShell ? 'space-y-6' : 'container mx-auto px-4 py-6 md:py-8'}>
      <header className="flex items-center gap-3">
        <span className="flex items-center justify-center w-10 h-10 rounded-full bg-primary text-primary-foreground shadow-xs shrink-0">
          <Heart className="h-5 w-5" />
        </span>
        <div>
          <h1 className="font-headline text-2xl md:text-3xl font-bold text-foreground">
            My Wishlist
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Products you saved for later ({wishlistItems.length}).
          </p>
        </div>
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
              className="group overflow-hidden rounded-2xl border border-border shadow-xs hover:shadow-md transition-shadow duration-200 flex flex-col h-full bg-card"
            >
              <CardHeader className="p-0 border-b border-border/70 bg-background/60">
                <div className="flex items-center justify-end px-3 pt-2.5 pb-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 rounded-full border border-destructive/25 bg-destructive/10 text-destructive hover:bg-destructive hover:text-destructive-foreground"
                    onClick={() => removeFromWishlist(product.id)}
                  >
                    <X className="h-3.5 w-3.5" />
                    <span className="sr-only">Remove from wishlist</span>
                  </Button>
                </div>
                <Link href={`/products/${product.permalink || product.id}`} className="block px-3 pb-3">
                  <div className="aspect-square rounded-xl bg-white border border-border/50 overflow-hidden">
                    <Image
                      src={product.images?.[0] || 'https://placehold.co/600x600.png'}
                      alt={product.name}
                      width={300}
                      height={300}
                      className="w-full h-full object-contain p-3 group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                </Link>
              </CardHeader>
              <CardContent className="p-3.5 flex-grow flex flex-col">
                <h3 className="text-sm font-semibold h-10 line-clamp-2 text-foreground">
                  <Link href={`/products/${product.permalink || product.id}`} className="hover:text-primary transition-colors">
                    {product.name}
                  </Link>
                </h3>
                <p className="text-base sm:text-lg font-bold text-primary mt-2">{formatPrice(product.price)}</p>
              </CardContent>
              <CardFooter className="p-3.5 pt-0">
                <Button size="sm" className="w-full rounded-xl font-semibold" onClick={() => handleMoveToCart(product)}>
                  <ShoppingCart className="mr-2 h-4 w-4" />
                  Move to Cart
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      ) : (
        <div className="text-center py-14 md:py-16 border-2 border-dashed border-border rounded-2xl px-4 bg-card">
          <span className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-primary/10 text-primary">
            <Heart className="h-6 w-6" />
          </span>
          <h2 className="mt-3 text-lg md:text-xl font-semibold text-foreground">Your wishlist is empty</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">Looks like you haven&apos;t added anything yet.</p>
          <Button asChild size="sm" className="mt-5 rounded-xl">
            <Link href="/products">Start Shopping</Link>
          </Button>
        </div>
      )}
    </div>
  );
}
