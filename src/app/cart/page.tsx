"use client";

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { 
  X, 
  Plus, 
  Minus, 
  ShoppingCart, 
  Loader2, 
  Heart, 
  Trash2, 
  ArrowLeft, 
  ArrowRight, 
  Truck, 
  ShieldCheck, 
  RotateCcw, 
  CreditCard, 
  CheckCircle2 
} from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { useCart } from '@/hooks/use-cart';
import { useCurrency } from '@/hooks/use-currency';
import { useShipping } from '@/hooks/use-shipping';
import { useWishlist } from '@/hooks/use-wishlist';
import { useToast } from '@/hooks/use-toast';
import { trackViewCart } from '@/lib/tracking';

function normalizeCartImage(src?: string): string {
  if (!src) return 'https://placehold.co/80x80.png';
  if (src.includes('.r2.cloudflarestorage.com')) {
    try {
      const urlObj = new URL(src);
      const parts = urlObj.pathname.split('/').filter(Boolean);
      if (urlObj.hostname.split('.').length <= 4) parts.shift();
      return `/api/r2/proxy?key=${encodeURIComponent(decodeURIComponent(parts.join('/')))}`;
    } catch {
      return src;
    }
  }
  return src;
}

export default function CartPage() {
  const { cart, updateQuantity, removeFromCart, clearCart, subtotal, isInitialized } = useCart();
  const { formatPrice, currency } = useCurrency();
  const { methods, shippingCost } = useShipping(subtotal);
  const { addToWishlist } = useWishlist();
  const { toast } = useToast();
  const hasTrackedCartRef = useRef(false);

  useEffect(() => {
    if (isInitialized && cart.length > 0 && !hasTrackedCartRef.current) {
      hasTrackedCartRef.current = true;
      trackViewCart(cart, subtotal, currency || 'BDT');
    }
  }, [isInitialized, cart, subtotal, currency]);

  const shipping = cart.length > 0 ? shippingCost : 0;
  const total = subtotal + shipping;
  const totalItemsCount = cart.reduce((count, item) => count + item.quantity, 0);

  // Free shipping threshold (use configured or default to 2500)
  const freeShippingMethod = methods.find(m => m.type === 'free_shipping');
  const freeShippingThreshold = freeShippingMethod?.minOrderAmount || 2500;
  const isFreeShippingUnlocked = subtotal >= freeShippingThreshold;
  const progressPercent = Math.min(100, Math.round((subtotal / freeShippingThreshold) * 100));

  const handleMoveToWishlist = (item: any) => {
    addToWishlist(item);
    removeFromCart(item.id);
    toast({
      title: "Moved to Wishlist",
      description: `${item.name} has been moved to your wishlist.`,
    });
  };

  if (!isInitialized) {
    return (
      <div className="container mx-auto px-4 py-16 flex justify-center items-center min-h-[calc(100vh-16rem)]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="container mx-auto px-4 py-16 text-center min-h-[calc(100vh-16rem)] flex flex-col justify-center items-center max-w-md">
        <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center mb-5 text-primary shadow-xs">
          <ShoppingCart className="h-10 w-10" />
        </div>
        <h1 className="font-headline text-2xl md:text-3xl font-bold text-foreground">Your Shopping Cart is Empty</h1>
        <p className="text-muted-foreground text-sm mt-2 mb-6 leading-relaxed">
          Looks like you haven&apos;t added any gadgets or accessories yet. Explore our latest collection and find what you love!
        </p>
        <Button asChild size="lg" className="w-full font-semibold shadow-xs">
          <Link href="/products">Explore Products</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-6 md:py-10 max-w-7xl">
      {/* 3-Step Checkout Progress Header */}
      <div className="mb-8 md:mb-10">
        <div className="flex items-center justify-center max-w-xl mx-auto px-2">
          {/* Step 1: Cart */}
          <div className="flex items-center gap-2 text-primary font-bold text-xs sm:text-sm">
            <span className="flex items-center justify-center w-7 h-7 rounded-full bg-primary text-primary-foreground text-xs font-bold shadow-xs">
              1
            </span>
            <span>Shopping Cart</span>
          </div>

          <div className="flex-1 mx-3 sm:mx-4 h-0.5 bg-primary/40" />

          {/* Step 2: Checkout */}
          <div className="flex items-center gap-2 text-muted-foreground text-xs sm:text-sm">
            <span className="flex items-center justify-center w-7 h-7 rounded-full bg-muted border border-border text-muted-foreground text-xs font-semibold">
              2
            </span>
            <span className="hidden sm:inline">Checkout &amp; Details</span>
            <span className="sm:hidden">Checkout</span>
          </div>

          <div className="flex-1 mx-3 sm:mx-4 h-0.5 bg-border" />

          {/* Step 3: Complete */}
          <div className="flex items-center gap-2 text-muted-foreground text-xs sm:text-sm">
            <span className="flex items-center justify-center w-7 h-7 rounded-full bg-muted border border-border text-muted-foreground text-xs font-semibold">
              3
            </span>
            <span className="hidden sm:inline">Order Complete</span>
            <span className="sm:hidden">Done</span>
          </div>
        </div>
      </div>

      <header className="mb-6 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-border/60 pb-4">
        <div>
          <h1 className="font-headline text-2xl md:text-3xl font-bold text-foreground">Shopping Cart</h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            You have <strong className="text-foreground">{totalItemsCount}</strong> {totalItemsCount === 1 ? 'item' : 'items'} in your cart
          </p>
        </div>
        <Link 
          href="/products" 
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-primary hover:underline group"
        >
          <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
          Continue Shopping
        </Link>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 md:gap-8 items-start">
        {/* Left Column: Cart Items */}
        <div className="lg:col-span-2 space-y-4">
          {/* Mobile Card Layout */}
          <div className="space-y-3 md:hidden">
            {cart.map((item) => {
              const thumb = normalizeCartImage(item.images?.[0]);
              return (
                <Card key={item.id} className="border border-border/80 shadow-xs">
                  <CardContent className="p-4 flex gap-3 items-start">
                    <Link href={`/products/${item.permalink || item.id}`} className="shrink-0">
                      <Image
                        src={thumb}
                        alt={item.name}
                        width={72}
                        height={72}
                        className="rounded-lg object-contain bg-muted/40 p-1 border border-border/50 shrink-0 aspect-square"
                      />
                    </Link>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <Link href={`/products/${item.permalink || item.id}`} className="font-semibold text-sm hover:text-primary line-clamp-2 leading-snug">
                          {item.name}
                        </Link>
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0" 
                          onClick={() => removeFromCart(item.id)}
                          title="Remove item"
                        >
                          <X className="h-4 w-4" />
                          <span className="sr-only">Remove item</span>
                        </Button>
                      </div>

                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-xs text-muted-foreground">{item.brand}</span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-3 w-3" /> In Stock
                        </span>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-border/40">
                        <div className="flex items-center">
                          <Button 
                            variant="outline" 
                            size="icon" 
                            className="h-7 w-7 rounded-r-none" 
                            onClick={() => updateQuantity(item.id, item.quantity - 1)}
                            disabled={item.quantity <= 1}
                          >
                            <Minus className="h-3 w-3" />
                          </Button>
                          <Input 
                            type="number" 
                            value={item.quantity} 
                            className="w-10 h-7 text-center rounded-none border-x-0 px-1 text-xs font-semibold" 
                            readOnly 
                          />
                          <Button 
                            variant="outline" 
                            size="icon" 
                            className="h-7 w-7 rounded-l-none" 
                            onClick={() => updateQuantity(item.id, item.quantity + 1)}
                          >
                            <Plus className="h-3 w-3" />
                          </Button>
                        </div>

                        <div className="flex items-center gap-3 ml-auto">
                          <Button 
                            variant="ghost" 
                            size="icon" 
                            className="h-7 w-7 text-muted-foreground hover:text-red-500"
                            onClick={() => handleMoveToWishlist(item)}
                            title="Move to Wishlist"
                          >
                            <Heart className="h-3.5 w-3.5" />
                          </Button>
                          <div className="text-right">
                            <span className="font-bold text-sm text-foreground block">{formatPrice(item.price * item.quantity)}</span>
                            {item.quantity > 1 && (
                              <span className="text-[10px] text-muted-foreground block">
                                {formatPrice(item.price)} each
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Desktop Table Layout */}
          <Card className="hidden md:block border border-border/80 shadow-xs overflow-hidden">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="w-[88px] pl-5">Product</TableHead>
                    <TableHead>Details</TableHead>
                    <TableHead className="text-center">Unit Price</TableHead>
                    <TableHead className="text-center">Quantity</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right pr-5 w-[110px]">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cart.map((item) => {
                    const thumb = normalizeCartImage(item.images?.[0]);
                    return (
                      <TableRow key={item.id} className="hover:bg-muted/20">
                        <TableCell className="pl-5 py-4">
                          <Link href={`/products/${item.permalink || item.id}`} className="block">
                            <Image
                              src={thumb}
                              alt={item.name}
                              width={76}
                              height={76}
                              className="rounded-lg object-contain bg-muted/40 p-1 border border-border/50 aspect-square"
                              data-ai-hint={`${item.categories?.[0] ?? ""} product`}
                            />
                          </Link>
                        </TableCell>
                        <TableCell className="font-medium py-4">
                          <Link 
                            href={`/products/${item.permalink || item.id}`} 
                            className="font-semibold text-sm hover:text-primary transition-colors line-clamp-2"
                          >
                            {item.name}
                          </Link>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-xs text-muted-foreground">{item.brand}</span>
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="h-3 w-3" /> In Stock
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="text-center py-4">
                          <span className="font-semibold text-sm whitespace-nowrap text-foreground">
                            {formatPrice(item.price)}
                          </span>
                        </TableCell>
                        <TableCell className="text-center py-4">
                          <div className="inline-flex items-center justify-center">
                            <Button 
                              variant="outline" 
                              size="icon" 
                              className="h-8 w-8 rounded-r-none border-border" 
                              onClick={() => updateQuantity(item.id, item.quantity - 1)}
                              disabled={item.quantity <= 1}
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </Button>
                            <Input 
                              type="number" 
                              value={item.quantity} 
                              className="w-12 h-8 text-center rounded-none border-x-0 px-1 font-semibold text-xs" 
                              readOnly 
                            />
                            <Button 
                              variant="outline" 
                              size="icon" 
                              className="h-8 w-8 rounded-l-none border-border" 
                              onClick={() => updateQuantity(item.id, item.quantity + 1)}
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                        <TableCell className="text-right py-4 font-bold text-sm whitespace-nowrap text-foreground">
                          {formatPrice(item.price * item.quantity)}
                        </TableCell>
                        <TableCell className="text-right pr-5 py-4">
                          <div className="flex items-center justify-end gap-1">
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              className="h-8 w-8 text-muted-foreground hover:text-red-500 hover:bg-red-500/10 cursor-pointer"
                              onClick={() => handleMoveToWishlist(item)}
                              title="Move to Wishlist"
                            >
                              <Heart className="h-4 w-4" />
                              <span className="sr-only">Move to Wishlist</span>
                            </Button>
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                              onClick={() => removeFromCart(item.id)}
                              title="Remove item"
                            >
                              <Trash2 className="h-4 w-4" />
                              <span className="sr-only">Remove item</span>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Action Row below items */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
            <Button variant="outline" asChild size="sm" className="gap-2 w-full sm:w-auto font-medium">
              <Link href="/products">
                <ArrowLeft className="h-4 w-4" /> Continue Shopping
              </Link>
            </Button>
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={clearCart} 
              className="text-xs text-muted-foreground hover:text-destructive gap-1.5 w-full sm:w-auto cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" /> Clear Cart
            </Button>
          </div>
        </div>

        {/* Right Column: Order Summary & Trust Badges */}
        <div className="lg:col-span-1 space-y-4">
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="pb-3 border-b border-border/50">
              <CardTitle className="font-headline text-lg font-bold">Order Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              {/* Dynamic Free Shipping Progress Bar */}
              <div className="p-3.5 rounded-xl bg-primary/5 border border-primary/20 space-y-2">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span className="flex items-center gap-1.5 text-foreground">
                    <Truck className="h-3.5 w-3.5 text-primary" />
                    {isFreeShippingUnlocked ? (
                      <strong className="text-emerald-600 dark:text-emerald-400">FREE Home Delivery Unlocked!</strong>
                    ) : (
                      <span>Add <strong>{formatPrice(freeShippingThreshold - subtotal)}</strong> for <strong>Free Delivery</strong></span>
                    )}
                  </span>
                  <span className="text-primary font-bold">{progressPercent}%</span>
                </div>
                <div className="w-full bg-muted rounded-full h-1.5 overflow-hidden">
                  <div 
                    className="bg-primary h-1.5 rounded-full transition-all duration-500 ease-out" 
                    style={{ width: `${progressPercent}%` }} 
                  />
                </div>
              </div>

              {/* Price Breakdown */}
              <div className="space-y-2.5 text-sm pt-1">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal ({totalItemsCount} {totalItemsCount === 1 ? 'item' : 'items'})</span>
                  <span className="font-semibold text-foreground">{formatPrice(subtotal)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    Shipping
                    {shipping === 0 && subtotal > 0 && (
                      <span className="text-[10px] font-bold text-emerald-600 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                        FREE
                      </span>
                    )}
                  </span>
                  <span className="font-semibold text-foreground">
                    {shipping === 0 ? "FREE" : formatPrice(shipping)}
                  </span>
                </div>
              </div>

              <Separator />

              <div className="flex justify-between items-baseline pt-1">
                <div>
                  <span className="font-bold text-base text-foreground">Estimated Total</span>
                  <p className="text-[11px] text-muted-foreground">VAT included where applicable</p>
                </div>
                <span className="font-bold text-xl text-primary">{formatPrice(total)}</span>
              </div>
            </CardContent>

            <CardFooter className="flex-col gap-4 pt-1">
              <Button asChild size="lg" className="w-full font-bold gap-2 shadow-xs group cursor-pointer text-base">
                <Link href="/checkout">
                  Proceed to Checkout
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </Link>
              </Button>

              {/* Trust & Guarantee Badges */}
              <div className="w-full pt-3 border-t border-border/60 space-y-2.5 text-xs text-muted-foreground">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span>100% Authentic with Official Warranty</span>
                </div>
                <div className="flex items-center gap-2">
                  <RotateCcw className="h-4 w-4 text-blue-500 shrink-0" />
                  <span>7-Day Easy Replacement Policy</span>
                </div>
                <div className="flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-purple-500 shrink-0" />
                  <span>bKash, Cards, &amp; Cash on Delivery</span>
                </div>
              </div>
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
  );
}
