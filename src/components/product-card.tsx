

"use client"

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Product, ProductCardStyle } from '@/lib/placeholder-data';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Star, ShoppingCart, CheckCircle, Plus, Minus, Heart, Eye, Check } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useCart } from '@/hooks/use-cart';
import { useToast } from '@/hooks/use-toast';
import { useState } from 'react';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { useWishlist } from '@/hooks/use-wishlist';
import { useCurrency } from '@/hooks/use-currency';
import { cn } from '@/lib/utils';
import { trackViewContent } from '@/lib/tracking';

interface ProductCardProps {
  product: Product;
  cardHeight?: number;
  cardStyle?: ProductCardStyle;
}

export function ProductCard({ product, cardHeight, cardStyle = 'current' }: ProductCardProps) {
  const router = useRouter();
  const { addToCart } = useCart();
  const { addToWishlist, removeFromWishlist, isInWishlist } = useWishlist();
  const { formatPrice } = useCurrency();
  const { toast } = useToast();
  const productUrl = `/products/${product.permalink || product.id}`;
  const primaryImage = product.images?.[0] || 'https://placehold.co/600x600.png';
  const [dialogQuantity, setDialogQuantity] = useState(1);
  const [selectedImage, setSelectedImage] = useState(primaryImage);
  const [selectedAttributes, setSelectedAttributes] = useState<Record<string, string>>({});
  const [justAdded, setJustAdded] = useState(false);
  const firstAttr = product.productAttributes?.[0];
  const variantOptions: string[] = (firstAttr?.values || []).slice(0, 4);
  const [selectedVariant, setSelectedVariant] = useState<string>(variantOptions[0] || '');
  const isStockManaged = product.manageStock ?? true;
  const canPurchase = !isStockManaged || product.stock > 0;
  const isWished = isInWishlist(product.id);
  const validWarranty = Boolean(
    product.warranty &&
    product.warranty.trim() &&
    !/^(not specified|none|n\/a)$/i.test(product.warranty.trim())
  );
  const quickViewSavings =
    product.originalPrice && product.originalPrice > product.price
      ? product.originalPrice - product.price
      : 0;

  const handleQuickAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!canPurchase) {
      toast({
        variant: "destructive",
        title: "Out of Stock",
        description: `Sorry, ${product.name} is currently unavailable.`,
      });
      return;
    }
    addToCart(product, 1);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1100);
    toast({
      title: "Added to Cart",
      description: `1 x ${product.name} has been added to your cart.`,
    });
  };

  const handleOrderNow = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!canPurchase) {
      toast({
        variant: "destructive",
        title: "Out of Stock",
        description: `Sorry, ${product.name} is currently unavailable.`,
      });
      return;
    }
    addToCart(product, 1);
    router.push('/checkout');
  };

  const handleDialogAddToCart = () => {
    addToCart(product, dialogQuantity);
    toast({
      title: "Added to Cart",
      description: `${dialogQuantity} x ${product.name} has been added to your cart.`,
    });
  };

  const handleWishlistClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isWished) {
      removeFromWishlist(product.id);
    } else {
      addToWishlist(product);
    }
  };

  const handleAttributeSelect = (attributeName: string, value: string) => {
    setSelectedAttributes(prev => ({
      ...prev,
      [attributeName]: value,
    }));
  };

  const colorMap: Record<string, string> = {
    black: '#000000',
    white: '#FFFFFF',
    silver: '#C0C0C0',
    blue: '#3b82f6',
    red: '#ef4444',
    green: '#22c55e',
  };

  return (
    <Dialog onOpenChange={(open) => {
      if (open) {
        setDialogQuantity(1);
        setSelectedImage(primaryImage);
        setSelectedAttributes({});
        trackViewContent(product);
      }
    }}>
      {cardStyle === 'style1' ? (
        <Card
          className="group overflow-hidden rounded-2xl border border-border/80 shadow-xs hover:shadow-xl hover:border-primary/30 transition-all duration-300 flex flex-col h-full bg-card"
          style={cardHeight ? { height: `${cardHeight}px` } : undefined}
        >
          <CardHeader className="p-0 border-b border-border/50 bg-card">
            <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-1.5">
              <div className="min-h-[22px] flex items-center gap-1">
                {Boolean(product.discountPercentage && product.discountPercentage > 0) && (
                  <Badge className="rounded-full bg-indigo-600 hover:bg-indigo-700 text-white border-none text-[11px] font-semibold px-2.5 py-0.5 shadow-2xs">
                    -{product.discountPercentage}%
                  </Badge>
                )}
                {!canPurchase && (
                  <Badge variant="secondary" className="text-[10px] font-medium px-1.5 py-0.5 text-muted-foreground">
                    Sold Out
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  size="icon"
                  variant="ghost"
                  className={cn(
                    "h-7 w-7 rounded-full border transition-all duration-200",
                    isWished
                      ? "border-destructive/50 bg-destructive/10 text-destructive"
                      : "border-border/80 bg-secondary/40 text-muted-foreground hover:border-destructive/50 hover:text-destructive"
                  )}
                  onClick={handleWishlistClick}
                  aria-label={isWished ? 'Remove from wishlist' : 'Add to wishlist'}
                >
                  <Heart className={cn("h-3.5 w-3.5", isWished && "fill-destructive text-destructive")} />
                </Button>
                <DialogTrigger asChild>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 rounded-full border border-border/80 bg-secondary/40 text-muted-foreground hover:border-primary/50 hover:text-primary transition-all duration-200"
                    aria-label="Quick view"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </Button>
                </DialogTrigger>
              </div>
            </div>
            <DialogTrigger asChild>
              <button
                type="button"
                className="block w-full px-3 pb-3 text-left cursor-pointer focus:outline-none"
                aria-label={`Quick view ${product.name}`}
              >
                <div
                  className={cn("relative rounded-xl bg-secondary/30 overflow-hidden", !cardHeight && "aspect-square")}
                  style={cardHeight ? { height: `${Math.max(100, cardHeight - 175)}px` } : undefined}
                >
                  <Image
                    src={primaryImage}
                    alt={product.name}
                    width={300}
                    height={300}
                    unoptimized
                    className="w-full h-full object-contain p-3 group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
              </button>
            </DialogTrigger>
          </CardHeader>
          <CardContent className="p-3.5 flex-grow flex flex-col min-h-0">
            <h3 className="text-sm font-semibold h-10 line-clamp-2 leading-snug text-foreground">
              <Link href={productUrl} className="hover:text-primary transition-colors">
                {product.name}
              </Link>
            </h3>
            <div className="mt-auto pt-2 space-y-1">
              <p className="text-lg font-extrabold text-primary leading-none">{formatPrice(product.price)}</p>
              {Boolean(product.originalPrice && product.originalPrice > product.price) && (
                <p className="text-xs text-muted-foreground line-through">{formatPrice(product.originalPrice!)}</p>
              )}
              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-1">
                  <div className="flex items-center">
                    {[...Array(5)].map((_, i) => (
                      <Star
                        key={i}
                        className={`h-3.5 w-3.5 ${i < Math.round(product.rating || 5) ? 'text-yellow-400' : 'text-gray-300 dark:text-gray-600'}`}
                        fill={i < Math.round(product.rating || 5) ? 'currentColor' : 'transparent'}
                      />
                    ))}
                  </div>
                  <span className="text-xs text-muted-foreground">({product.reviewCount || 0})</span>
                </div>
                <Button
                  size="icon"
                  className={cn(
                    "h-8 w-8 rounded-full shadow-xs shrink-0 transition-all active:scale-90",
                    justAdded ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "bg-primary text-primary-foreground hover:bg-primary/90"
                  )}
                  onClick={handleQuickAddToCart}
                  disabled={!canPurchase}
                  aria-label="Add to cart"
                >
                  {justAdded ? <Check className="h-4 w-4" /> : <ShoppingCart className="h-4 w-4" />}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : cardStyle === 'style2' ? (
        <Card
          className="group overflow-hidden rounded-md border border-border/70 shadow-none hover:shadow-md transition-all duration-200 flex flex-col h-full bg-card"
          style={cardHeight ? { height: `${cardHeight}px` } : undefined}
        >
          <DialogTrigger asChild>
            <button
              type="button"
              className="block w-full text-left cursor-pointer focus:outline-none overflow-hidden bg-secondary/20"
              aria-label={`Quick view ${product.name}`}
            >
              <div
                className={cn("relative w-full overflow-hidden", !cardHeight && "aspect-square")}
                style={cardHeight ? { height: `${Math.max(100, cardHeight - 145)}px` } : undefined}
              >
                <Image
                  src={primaryImage}
                  alt={product.name}
                  width={360}
                  height={360}
                  unoptimized
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                {!canPurchase && (
                  <Badge variant="secondary" className="absolute top-2 left-2 text-[10px] font-semibold">
                    Sold Out
                  </Badge>
                )}
              </div>
            </button>
          </DialogTrigger>
          <CardContent className="p-2.5 sm:p-3 flex-grow flex flex-col justify-between gap-2 min-h-0">
            <div className="space-y-1">
              <h3 className="text-xs sm:text-sm font-bold uppercase tracking-tight truncate text-foreground">
                <Link href={productUrl} className="hover:text-primary transition-colors">
                  {product.name}
                </Link>
              </h3>
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-sm sm:text-base font-extrabold text-foreground">{formatPrice(product.price)}</span>
                {Boolean(product.originalPrice && product.originalPrice > product.price) && (
                  <span className="text-xs text-muted-foreground line-through">{formatPrice(product.originalPrice!)}</span>
                )}
              </div>
            </div>

            {variantOptions.length > 0 && (
              <div className="grid grid-cols-4 gap-1">
                {variantOptions.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setSelectedVariant(opt)}
                    className={cn(
                      "h-7 rounded border text-[11px] font-medium truncate px-1 transition-colors",
                      selectedVariant === opt
                        ? "border-emerald-900 bg-emerald-900/10 text-emerald-900 dark:border-emerald-500 dark:text-emerald-300 font-bold"
                        : "border-border bg-background text-foreground hover:border-foreground/40"
                    )}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            )}

            <Button
              type="button"
              onClick={handleOrderNow}
              disabled={!canPurchase}
              className="w-full h-8 sm:h-9 rounded bg-emerald-900 hover:bg-emerald-950 text-white text-xs font-bold tracking-wide"
            >
              {canPurchase ? 'Order Now' : 'Out of Stock'}
            </Button>
          </CardContent>
        </Card>
      ) : cardStyle === 'style3' ? (
        <Card
          className="group overflow-hidden rounded-lg border border-border shadow-none hover:shadow-md transition-all duration-200 flex flex-col h-full bg-card"
          style={cardHeight ? { height: `${cardHeight}px` } : undefined}
        >
          <div className="relative p-2.5 pb-1">
            {Boolean(product.discountPercentage && product.discountPercentage > 0) ? (
              <Badge className="absolute top-3 right-3 z-10 rounded-md bg-emerald-500 hover:bg-emerald-600 text-white border-none text-[11px] font-semibold px-2 py-0.5">
                Save {product.discountPercentage}%
              </Badge>
            ) : (
              <Badge className="absolute top-3 left-3 z-10 rounded-md bg-orange-500 hover:bg-orange-600 text-white border-none text-[11px] font-semibold px-2 py-0.5">
                New Arrival
              </Badge>
            )}
            <DialogTrigger asChild>
              <button
                type="button"
                className="block w-full text-left cursor-pointer focus:outline-none"
                aria-label={`Quick view ${product.name}`}
              >
                <div
                  className={cn("relative rounded-md bg-white overflow-hidden", !cardHeight && "aspect-square")}
                  style={cardHeight ? { height: `${Math.max(100, cardHeight - 165)}px` } : undefined}
                >
                  <Image
                    src={primaryImage}
                    alt={product.name}
                    width={300}
                    height={300}
                    unoptimized
                    className="w-full h-full object-contain p-3 group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
              </button>
            </DialogTrigger>
          </div>
          <CardContent className="p-3 pt-1 flex-grow flex flex-col justify-between gap-2 min-h-0">
            <h3 className="text-sm font-medium h-10 line-clamp-2 leading-snug text-foreground">
              <Link href={productUrl} className="hover:text-orange-600 transition-colors">
                {product.name}
              </Link>
            </h3>
            <div className="space-y-2.5 mt-auto">
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-base font-extrabold text-orange-500">{formatPrice(product.price)}</span>
                {Boolean(product.originalPrice && product.originalPrice > product.price) && (
                  <span className="text-xs text-muted-foreground line-through">{formatPrice(product.originalPrice!)}</span>
                )}
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={handleQuickAddToCart}
                disabled={!canPurchase}
                className={cn(
                  "w-full h-9 rounded-md font-semibold text-xs gap-1.5 transition-colors",
                  justAdded
                    ? "border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700"
                    : "border-orange-500 text-orange-600 hover:bg-orange-500 hover:text-white dark:text-orange-400"
                )}
              >
                {justAdded ? <Check className="h-3.5 w-3.5" /> : <ShoppingCart className="h-3.5 w-3.5" />}
                {justAdded ? 'Added!' : canPurchase ? 'Add To Cart' : 'Out of Stock'}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : cardStyle === 'style4' ? (
        <Card
          className="group overflow-hidden rounded-2xl border border-border/70 shadow-sm hover:shadow-xl hover:border-primary/35 transition-all duration-300 flex flex-col h-full bg-card"
          style={cardHeight ? { height: `${cardHeight}px` } : undefined}
        >
          <div className="relative p-2.5 pb-0">
            <div className="absolute top-4 left-4 z-10 flex flex-col gap-1">
              {Boolean(product.discountPercentage && product.discountPercentage > 0) && (
                <Badge className="rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white border-none text-[10px] font-bold px-2 py-0.5 shadow-xs">
                  -{product.discountPercentage}% OFF
                </Badge>
              )}
              {!canPurchase && (
                <Badge variant="secondary" className="text-[10px] font-medium">
                  Sold Out
                </Badge>
              )}
            </div>
            <div className="absolute top-4 right-4 z-10 flex flex-col gap-1.5">
              <Button
                size="icon"
                variant="ghost"
                className={cn(
                  "h-7 w-7 rounded-full border bg-background/90 backdrop-blur-xs shadow-xs",
                  isWished ? "border-destructive/50 text-destructive" : "border-border/80 text-muted-foreground hover:text-destructive"
                )}
                onClick={handleWishlistClick}
                aria-label={isWished ? 'Remove from wishlist' : 'Add to wishlist'}
              >
                <Heart className={cn("h-3.5 w-3.5", isWished && "fill-destructive text-destructive")} />
              </Button>
              <DialogTrigger asChild>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 rounded-full border border-border/80 bg-background/90 backdrop-blur-xs text-muted-foreground hover:text-primary shadow-xs"
                  aria-label="Quick view"
                >
                  <Eye className="h-3.5 w-3.5" />
                </Button>
              </DialogTrigger>
            </div>
            <DialogTrigger asChild>
              <button
                type="button"
                className="block w-full text-left cursor-pointer focus:outline-none"
                aria-label={`Quick view ${product.name}`}
              >
                <div
                  className={cn("relative rounded-xl bg-gradient-to-b from-secondary/30 to-secondary/10 overflow-hidden", !cardHeight && "aspect-square")}
                  style={cardHeight ? { height: `${Math.max(100, cardHeight - 175)}px` } : undefined}
                >
                  <Image
                    src={primaryImage}
                    alt={product.name}
                    width={300}
                    height={300}
                    unoptimized
                    className="w-full h-full object-contain p-3.5 group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
              </button>
            </DialogTrigger>
          </div>
          <CardContent className="p-3 flex-grow flex flex-col justify-between gap-2 min-h-0">
            <div className="space-y-1">
              {(product.brand || product.categories?.[0]) && (
                <p className="text-[10px] font-bold uppercase tracking-wider text-primary/80 truncate">
                  {product.brand || product.categories?.[0]}
                </p>
              )}
              <h3 className="text-sm font-semibold h-10 line-clamp-2 leading-snug text-foreground">
                <Link href={productUrl} className="hover:text-primary transition-colors">
                  {product.name}
                </Link>
              </h3>
            </div>
            <div className="space-y-2 mt-auto">
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-base font-extrabold text-foreground">{formatPrice(product.price)}</span>
                {Boolean(product.originalPrice && product.originalPrice > product.price) && (
                  <span className="text-xs text-muted-foreground line-through">{formatPrice(product.originalPrice!)}</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleQuickAddToCart}
                  disabled={!canPurchase}
                  className="h-8 rounded-lg text-[11px] font-semibold px-2"
                >
                  {justAdded ? 'Added' : 'Add Cart'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleOrderNow}
                  disabled={!canPurchase}
                  className="h-8 rounded-lg text-[11px] font-bold px-2 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white hover:opacity-95 border-0"
                >
                  Buy Now
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
      <Card
        className="group overflow-hidden rounded-xl border border-border/80 shadow-xs hover:shadow-xl hover:border-primary/30 hover:-translate-y-1 transition-all duration-300 flex flex-col h-full bg-card"
        style={cardHeight ? { height: `${cardHeight}px` } : undefined}
      >
        <CardHeader className="p-0 border-b border-border/60 bg-card/80">
          <div className="flex items-center justify-between gap-2 px-2.5 pt-2.5 pb-1">
            <div className="min-h-[22px] flex items-center gap-1">
              {Boolean(product.discountPercentage && product.discountPercentage > 0) && (
                <Badge className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white border-none text-[11px] font-semibold px-2 py-0.5 shadow-2xs">
                  -{product.discountPercentage}%
                </Badge>
              )}
              {!canPurchase && (
                <Badge variant="secondary" className="text-[10px] font-medium px-1.5 py-0.5 text-muted-foreground">
                  Sold Out
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                size="icon"
                variant="ghost"
                className={cn(
                  "h-7 w-7 rounded-full border transition-all duration-200 shadow-xs",
                  isWished
                    ? "border-destructive/50 bg-destructive/10 text-destructive hover:bg-destructive/20 hover:border-destructive"
                    : "border-border/90 bg-background/90 text-muted-foreground hover:border-destructive/50 hover:bg-destructive/10 hover:text-destructive"
                )}
                onClick={handleWishlistClick}
                aria-label={isWished ? 'Remove from wishlist' : 'Add to wishlist'}
              >
                <Heart className={cn("h-3.5 w-3.5 transition-transform active:scale-90", isWished && "fill-destructive text-destructive")} />
              </Button>
              <DialogTrigger asChild>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7 rounded-full border border-border/90 bg-background/90 text-muted-foreground hover:border-primary/50 hover:bg-primary/10 hover:text-primary transition-all duration-200 shadow-xs active:scale-95"
                  aria-label="Quick view"
                >
                  <Eye className="h-3.5 w-3.5" />
                </Button>
              </DialogTrigger>
            </div>
          </div>
          <DialogTrigger asChild>
            <button
              type="button"
              className="block w-full px-2.5 pb-2.5 text-left cursor-pointer focus:outline-none group/img"
              aria-label={`Quick view ${product.name}`}
            >
              <div
                className={cn(
                  "relative rounded-lg bg-secondary/25 overflow-hidden",
                  !cardHeight && "aspect-square"
                )}
                style={cardHeight ? { height: `${Math.max(100, cardHeight - 165)}px` } : undefined}
              >
                <Image
                  src={primaryImage}
                  alt={product.name}
                  width={300}
                  height={300}
                  unoptimized
                  className="w-full h-full object-contain p-3 group-hover:scale-105 transition-transform duration-300"
                  data-ai-hint={`${(product.categories || []).join(' ')} product`}
                />
                <span className="pointer-events-none absolute inset-x-0 bottom-2 mx-auto w-fit rounded-full bg-background/90 backdrop-blur-xs border border-border/70 px-2.5 py-0.5 text-[11px] font-medium text-foreground shadow-xs opacity-0 translate-y-1 transition-all duration-200 group-hover/img:opacity-100 group-hover/img:translate-y-0">
                  Quick View
                </span>
              </div>
            </button>
          </DialogTrigger>
        </CardHeader>
        <CardContent className={cn("p-3.5 flex-grow flex flex-col min-h-0", cardHeight && "p-3")}>
          <h3 className="text-sm font-medium h-10 line-clamp-2 leading-snug">
            <Link href={productUrl} className="hover:text-primary transition-colors">
              {product.name}
            </Link>
          </h3>

          <div className="mt-auto">
            <div className="flex items-baseline gap-2 mt-2 flex-wrap">
              <p className="text-base sm:text-lg font-bold text-primary">{formatPrice(product.price)}</p>
              {Boolean(product.originalPrice && product.originalPrice > product.price) && (
                <p className="text-xs sm:text-sm text-muted-foreground line-through">{formatPrice(product.originalPrice!)}</p>
              )}
            </div>
            <div className="flex items-center justify-between mt-1.5">
              <div className="flex items-center gap-1">
                <div className="flex items-center">
                  {[...Array(5)].map((_, i) => (
                    <Star key={i} className={`h-3.5 w-3.5 ${i < Math.round(product.rating || 0) ? 'text-yellow-400' : 'text-gray-300 dark:text-gray-600'}`} fill={i < Math.round(product.rating || 0) ? 'currentColor' : 'transparent'} />
                  ))}
                </div>
                <span className="text-xs text-muted-foreground">({product.reviewCount || 0})</span>
              </div>
              <Button
                size="icon"
                className={cn(
                  "h-8 w-8 rounded-full shadow-sm shrink-0 transition-all duration-200 active:scale-90",
                  justAdded
                    ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                    : "bg-primary text-primary-foreground hover:bg-primary/90"
                )}
                onClick={handleQuickAddToCart}
                disabled={!canPurchase}
                aria-label="Add to cart"
              >
                {justAdded ? <Check className="h-4 w-4" /> : <ShoppingCart className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
      )}

      <DialogContent className="w-[calc(100%-1.5rem)] max-w-4xl rounded-2xl p-0 overflow-hidden max-h-[88vh] flex flex-col gap-0 border border-border/80 shadow-2xl">
        {/* Sticky Modal Header (keeps close X visible on mobile) */}
        <DialogHeader className="px-4 py-3.5 sm:px-6 sm:py-4 border-b border-border/70 bg-card/95 backdrop-blur-xs shrink-0 pr-12 text-left">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            {product.brand && (
              <Badge variant="secondary" className="text-[10px] sm:text-xs font-semibold bg-primary/10 text-primary border-none">
                {product.brand}
              </Badge>
            )}
            {product.sku && (
              <span className="text-[11px] text-muted-foreground font-medium">
                SKU: <strong className="text-foreground">{product.sku}</strong>
              </span>
            )}
          </div>
          <DialogTitle className="text-base sm:text-xl font-bold font-headline leading-snug tracking-tight line-clamp-2 text-left">
            {product.name}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Quick preview and purchase options for {product.name}
          </DialogDescription>
        </DialogHeader>

        {/* Scrollable Body */}
        <div className="overflow-y-auto modal-scrollbar p-4 sm:p-6 flex-1 min-h-0">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-7 items-start">
            {/* Image & Thumbnails */}
            <div className="flex flex-col items-center">
              <div className="w-full max-w-[300px] sm:max-w-md aspect-square relative rounded-xl border border-border/70 bg-secondary/15 overflow-hidden p-3">
                <Image
                  src={selectedImage}
                  alt={product.name}
                  fill
                  unoptimized
                  className="object-contain p-3"
                  data-ai-hint={`${(product.categories || []).join(' ')} product`}
                />
                {Boolean(product.discountPercentage && product.discountPercentage > 0) && (
                  <Badge variant="destructive" className="absolute top-2.5 left-2.5 font-bold text-xs shadow-xs">
                    -{product.discountPercentage}% OFF
                  </Badge>
                )}
              </div>
              {(product.images || []).length > 1 && (
                <div className="flex flex-wrap justify-center gap-2 mt-3">
                  {(product.images || []).map((img, index) => (
                    <button
                      key={index}
                      type="button"
                      onClick={() => setSelectedImage(img)}
                      className={cn(
                        "w-14 h-14 sm:w-16 sm:h-16 rounded-lg border-2 p-1 bg-secondary/15 transition-all cursor-pointer",
                        selectedImage === img
                          ? "border-primary ring-2 ring-primary/20 shadow-xs"
                          : "border-border/70 opacity-80 hover:opacity-100"
                      )}
                    >
                      <Image
                        src={img}
                        alt={`${product.name} thumbnail ${index + 1}`}
                        width={60}
                        height={60}
                        unoptimized
                        className="w-full h-full object-contain"
                        data-ai-hint={`${(product.categories || []).join(' ')} product`}
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Product Details */}
            <div className="flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-1">
                  {[...Array(5)].map((_, i) => (
                    <Star
                      key={i}
                      className={`h-4 w-4 ${i < Math.round(product.rating || 0) ? 'text-yellow-400' : 'text-gray-300 dark:text-gray-600'}`}
                      fill={i < Math.round(product.rating || 0) ? 'currentColor' : 'transparent'}
                    />
                  ))}
                  <Link
                    href={`/products/${product.permalink || product.id}#reviews`}
                    className="ml-1.5 text-xs sm:text-sm text-muted-foreground hover:text-primary transition-colors"
                  >
                    ({product.reviewCount || 0} reviews)
                  </Link>
                </div>

                <Badge
                  variant={canPurchase ? "outline" : "destructive"}
                  className={cn(
                    "text-[11px] font-medium",
                    canPurchase ? "border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10" : ""
                  )}
                >
                  {isStockManaged
                    ? (product.stock > 0 ? `In Stock (${product.stock})` : "Out of Stock")
                    : "In Stock"}
                </Badge>
              </div>

              {/* Price Box */}
              <div className="rounded-xl bg-primary/5 dark:bg-primary/10 border border-primary/20 p-3 mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-baseline gap-2 flex-wrap">
                  <p className="text-2xl sm:text-3xl font-extrabold text-primary tracking-tight">
                    {formatPrice(product.price)}
                  </p>
                  {Boolean(product.originalPrice && product.originalPrice > product.price) && (
                    <p className="text-sm text-muted-foreground line-through font-medium">
                      {formatPrice(product.originalPrice!)}
                    </p>
                  )}
                </div>
                {quickViewSavings > 0 && (
                  <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md">
                    Save {formatPrice(quickViewSavings)}
                  </span>
                )}
              </div>

              {/* Key Features */}
              {((product.features || []).length > 0 || validWarranty) && (
                <ul className="space-y-1.5 text-xs sm:text-sm text-foreground/90 mb-4">
                  {(product.features || []).slice(0, 4).map((feature, index) => (
                    <li key={index} className="flex items-start gap-2">
                      <CheckCircle className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                      <span className="leading-snug">{feature}</span>
                    </li>
                  ))}
                  {validWarranty && (
                    <li className="flex items-start gap-2">
                      <CheckCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span className="leading-snug font-medium text-emerald-700 dark:text-emerald-400">{product.warranty}</span>
                    </li>
                  )}
                </ul>
              )}

              {product.productAttributes && product.productAttributes.length > 0 && (
                <div className="space-y-3 mb-4 pt-3 border-t border-border/60">
                  {product.productAttributes.map((attr) => {
                    const isColorAttr = attr.name.toLowerCase() === 'color' || attr.name.toLowerCase() === 'colour';
                    return (
                      <div key={attr.name}>
                        <Label className="text-xs font-medium text-muted-foreground mb-1.5 block">{attr.name}:</Label>
                        <div className="flex flex-wrap gap-2">
                          {attr.values.map((value) => {
                            const isSelected = selectedAttributes[attr.name] === value;
                            if (isColorAttr) {
                              const bgColor = colorMap[value.toLowerCase()] || '#CCCCCC';
                              return (
                                <button
                                  key={value}
                                  type="button"
                                  title={value}
                                  onClick={() => handleAttributeSelect(attr.name, value)}
                                  className={cn(
                                    "h-7 w-7 rounded-full border-2 p-0.5 flex items-center justify-center cursor-pointer",
                                    isSelected ? 'border-primary ring-2 ring-primary/30 ring-offset-1' : 'border-border'
                                  )}
                                >
                                  <span
                                    className="h-full w-full rounded-full block"
                                    style={{ backgroundColor: bgColor }}
                                  />
                                </button>
                              );
                            }
                            return (
                              <Button
                                key={value}
                                type="button"
                                variant={isSelected ? 'default' : 'outline'}
                                onClick={() => handleAttributeSelect(attr.name, value)}
                                size="sm"
                                className="h-8 text-xs"
                              >
                                {value}
                              </Button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center justify-start gap-4 pt-2">
                <Label className="text-sm sm:text-base font-bold text-foreground">Quantity:</Label>
                <div className="flex items-center gap-1.5 bg-gradient-to-r from-violet-500/10 via-primary/10 to-fuchsia-500/10 rounded-xl p-1 border border-primary/30 shadow-xs">
                  <Button
                    type="button"
                    size="icon"
                    className="h-8 w-8 rounded-lg bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white hover:opacity-95 border-0 shadow-xs"
                    onClick={() => setDialogQuantity(q => Math.max(1, q - 1))}
                    disabled={!canPurchase || dialogQuantity <= 1}
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </Button>
                  <Input
                    type="number"
                    aria-label="Quick view quantity"
                    className="w-12 h-8 text-center border-0 bg-transparent font-bold text-base text-foreground p-0 focus-visible:ring-0"
                    value={dialogQuantity}
                    onChange={(e) => setDialogQuantity(parseInt(e.target.value, 10) || 1)}
                    readOnly
                  />
                  <Button
                    type="button"
                    size="icon"
                    className="h-8 w-8 rounded-lg bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white hover:opacity-95 border-0 shadow-xs"
                    onClick={() => setDialogQuantity(q => Math.min(product.stock || 99, q + 1))}
                    disabled={!canPurchase || (isStockManaged && dialogQuantity >= product.stock)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Modal Action Footer */}
        <div className="px-4 py-3 sm:px-6 sm:py-4 border-t border-border/70 bg-card/95 backdrop-blur-xs shrink-0 flex flex-row gap-2.5 sm:gap-3">
          <Button
            size="lg"
            className="flex-1 h-10 sm:h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs sm:text-sm shadow-sm gap-1.5"
            onClick={handleDialogAddToCart}
            disabled={!canPurchase}
          >
            <ShoppingCart className="h-4 w-4 shrink-0" />
            <span>Add to Cart</span>
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="flex-1 h-10 sm:h-11 rounded-xl font-semibold text-xs sm:text-sm border-primary/40 hover:border-primary hover:bg-primary/5"
            asChild
          >
            <Link href={productUrl}>View Full Details</Link>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
