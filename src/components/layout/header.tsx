
"use client"

import React, { useState, useEffect, useRef, useMemo } from "react"
import Link from "next/link"
import Image from "next/image"
import { useRouter, usePathname } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Search, ShoppingCart, Menu, Phone, User, Heart, LayoutGrid, LogOut, MapPin, X, ChevronRight, ShieldCheck, Check } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Separator } from "@/components/ui/separator"
import { ScrollArea } from "../ui/scroll-area"
import { useCart } from "@/hooks/use-cart"
import { useAuth } from "@/hooks/use-auth"
import { Skeleton } from "../ui/skeleton"
import { ClientOnly } from "../client-only"
import { ThemeToggle } from "../theme-toggle"
import { auth } from "@/lib/firebase"
import { signOut } from "firebase/auth"
import { useCurrency } from "@/hooks/use-currency"
import { currencies, currencyFlags, currencyNames } from "@/lib/currency"
import { doc, getDoc } from "@/lib/db"
import { defaultTopbarSettings, type TopbarSettings, type TopbarAnnouncementItem } from "@/lib/placeholder-data"

const categoryLinks = [
  { name: 'Smart Watches', href: '/products?category=Wearables' },
  { name: 'Smart Phones', href: '/products?category=Smartphones' },
  { name: 'Headphones', href: '/products?category=Audio' },
  { name: 'Smart TV & Accessories', href: '/products?category=Smart+Home' },
  { name: 'Computer & Accessories', href: '/products?category=Laptops' },
  { name: 'Wireless Speakers', href: '/products?category=Audio' },
  { name: 'Security Cameras', href: '/products?category=Smart+Home' },
  { name: 'Smart Home Appliances', href: '/products?category=Smart+Home' },
  { name: 'Charger & Cables', href: '/products?category=Accessories' },
  { name: 'Powerbanks', href: '/products?category=Accessories' },
  { name: 'Network Components', href: '/products?category=Accessories' },
]

function TopbarAnnouncements({
  announcements,
  speed = 3.5,
  isAnimated = true,
}: {
  announcements?: TopbarAnnouncementItem[];
  speed?: number;
  isAnimated?: boolean;
}) {
  const activeItems = useMemo(() => {
    const list = (announcements || []).filter((a) => a.enabled !== false && a.text && a.text.trim());
    return list.length > 0
      ? list
      : [{ id: 'default', text: 'Biggest Smart Gadget & SmartPhone Collection', link: '' }];
  }, [announcements]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);

  useEffect(() => {
    if (!isAnimated || activeItems.length <= 1 || isHovered) return;
    const intervalMs = Math.max(1500, Math.round((speed || 3.5) * 1000));
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % activeItems.length);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [isAnimated, activeItems.length, speed, isHovered]);

  return (
    <div
      className="relative h-6 overflow-hidden flex items-center min-w-[280px] max-w-lg"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {activeItems.map((item, idx) => {
        const isCurrent = idx === currentIndex;
        const isPrev = idx === (currentIndex - 1 + activeItems.length) % activeItems.length;

        return (
          <div
            key={item.id || idx}
            className={cn(
              "absolute inset-0 flex items-center transition-all duration-500 ease-in-out font-bold text-sm select-none",
              isCurrent
                ? "translate-y-0 opacity-100 pointer-events-auto"
                : isPrev
                ? "-translate-y-full opacity-0 pointer-events-none"
                : "translate-y-full opacity-0 pointer-events-none"
            )}
          >
            {item.link ? (
              <Link
                href={item.link}
                className="hover:underline flex items-center gap-1.5 transition-colors hover:text-primary truncate"
              >
                <span className="truncate">{item.text}</span>
              </Link>
            ) : (
              <span className="truncate">{item.text}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

interface HeaderProps {
  logoUrl?: string;
  companyName?: string;
}

export function Header({ logoUrl, companyName = "eMotionView" }: HeaderProps) {
  const [isScrolled, setIsScrolled] = useState(false);
  const [topbarSettings, setTopbarSettings] = useState<TopbarSettings>(defaultTopbarSettings);
  const { user, role, isLoading: isAuthLoading } = useAuth();
  const isAdmin = Boolean(role && ['admin', 'manager', 'staff'].includes(role.toLowerCase()));
  const router = useRouter();
  const { cartCount, isInitialized: isCartInitialized } = useCart();

  // Search state
  const [searchTerm, setSearchTerm] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchWrapperRef = useRef<HTMLElement>(null);

  const [categories, setCategories] = useState<{ name: string; href: string }[]>(categoryLinks);

  useEffect(() => {
    fetch('/api/data/categories')
      .then(res => res.ok ? res.json() : [])
      .then((data: any[]) => {
        if (Array.isArray(data) && data.length > 0) {
          const dynamicLinks = data
            .filter((c: any) => c.showInMenu !== false)
            .sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0))
            .map((c: any) => ({
              name: c.name,
              href: `/category/${c.permalink}`,
            }));
          if (dynamicLinks.length > 0) {
            setCategories(dynamicLinks);
          }
        }
      })
      .catch(() => {});

    // Fetch topbar settings
    let isMounted = true;
    const fetchTopbarSettings = async () => {
      try {
        const docRef = doc({} as any, 'settings', 'topbar');
        const docSnap = await getDoc(docRef);
        if (docSnap.exists() && isMounted) {
          const data = docSnap.data() as Partial<TopbarSettings>;
          setTopbarSettings({
            ...defaultTopbarSettings,
            ...data,
            announcements: data.announcements || defaultTopbarSettings.announcements,
            customLinks: data.customLinks || defaultTopbarSettings.customLinks,
          });
        }
      } catch (err) {
        console.warn('Could not load topbar settings, using default:', err);
      }
    };
    fetchTopbarSettings();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          setIsScrolled(window.scrollY > 10);
          ticking = false;
        });
        ticking = true;
      }
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);


  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(event.target as Node)) {
        setIsSearchFocused(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Error signing out client:", error);
    }
    await router.push('/api/auth/sign-out');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchTerm.trim()) {
      router.push(`/products?q=${encodeURIComponent(searchTerm.trim())}`);
      setIsSearchFocused(false);
    }
  }

  const searchInput = (
    <Input
      type="search"
      placeholder="Search products, brands..."
      className={cn(
        "rounded-full h-10 pr-11 md:h-12 md:pr-14 border border-[#ff00ff] dark:border-[#ff33ff] focus-visible:border-[#ff00ff] dark:focus-visible:border-[#ff33ff] focus-visible:ring-1 focus-visible:ring-[#ff00ff] dark:focus-visible:ring-[#ff33ff] focus-visible:ring-offset-0"
      )}
      value={searchTerm}
      onChange={(e) => setSearchTerm(e.target.value)}
      onFocus={() => setIsSearchFocused(true)}
      onBlur={() => setIsSearchFocused(false)}
    />
  );

  const searchButton = (
    <Button type="submit" size="icon" className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 h-8 w-8 md:h-10 md:w-10">
      <span className="flex items-center gap-2"><Search className={cn("h-5 w-5 transition-transform duration-500", isSearchFocused && "rotate-[360deg]")} /></span>
    </Button>
  );

  const CurrencySwitcher = ({ isMobile = false }: { isMobile?: boolean }) => {
    const { currency, setCurrency } = useCurrency();
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Select currency"
            className={cn(
              "flex items-center gap-1 font-medium transition-colors focus:outline-none rounded-md cursor-pointer",
              isMobile
                ? "px-2 py-1 text-xs bg-white/20 text-white hover:bg-white/30"
                : "text-xs text-foreground hover:text-blue-600 dark:hover:text-blue-400"
            )}
          >
            <span>{currencyFlags[currency] || '🌐'}</span>
            <span className="font-semibold">{currency}</span>
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44 z-50">
          {currencies.map((c) => (
            <DropdownMenuItem
              key={c}
              onClick={() => setCurrency(c)}
              className={cn("flex items-center justify-between cursor-pointer text-xs py-1.5", currency === c && "font-semibold text-primary bg-primary/5")}
            >
              <span className="flex items-center gap-2">
                <span className="text-sm">{currencyFlags[c]}</span>
                <span>{c} - {currencyNames[c]}</span>
              </span>
              {currency === c && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  const headerActionButtonClass = "h-10 w-10 rounded-full border-2 border-blue-600 dark:border-blue-500 bg-background hover:bg-blue-50/70 dark:hover:bg-blue-950/40 text-foreground hover:text-blue-600 dark:hover:text-blue-400 transition-all duration-200 shadow-sm flex items-center justify-center";

  const CartButton = ({ className }: { className?: string }) => (
    <ClientOnly fallback={
      <div className={cn("relative flex items-center justify-center", headerActionButtonClass, className)}>
        <ShoppingCart className="h-5 w-5" />
      </div>
    }>
      <Button
        variant="ghost"
        size="icon"
        asChild
        className={cn("relative", headerActionButtonClass, className)}
      >
        <Link href="/cart" aria-label="Shopping Cart">
          <ShoppingCart className="h-5 w-5" />
          {isCartInitialized && (
            <Badge className="absolute -top-1 -right-1 h-5 w-5 justify-center rounded-full p-0 text-xs bg-blue-600 text-primary-foreground hover:bg-blue-700 border-2 border-background">
              {cartCount > 0 ? cartCount : 0}
            </Badge>
          )}
        </Link>
      </Button>
    </ClientOnly>
  );

  const AccountLinks = ({ isMobile = false, inHeader = false }: { isMobile?: boolean; inHeader?: boolean }) => {
    if (isAuthLoading) {
      return isMobile ? null : inHeader ? (
        <Button
          variant="ghost"
          size="icon"
          disabled
          aria-label="Account"
          className={cn(headerActionButtonClass, "opacity-75 cursor-default")}
        >
          <User className="h-5 w-5" />
        </Button>
      ) : (
        <Skeleton className="h-6 w-24" />
      );
    }

    if (user) {
      if (isMobile) {
        return (
          <div className="space-y-1">
            {isAdmin && (
              <SheetClose asChild>
                <Button variant="outline" size="sm" asChild className="w-full justify-start h-8 px-2 border-primary/50 text-primary font-medium">
                  <Link href="/admin"><ShieldCheck className="mr-2 h-4 w-4" /> Admin Panel</Link>
                </Button>
              </SheetClose>
            )}
            <SheetClose asChild>
              <Button variant="ghost" size="sm" asChild className="w-full justify-start h-8 px-2">
                <Link href="/account"><User className="mr-2 h-4 w-4" /> My Account</Link>
              </Button>
            </SheetClose>
            <SheetClose asChild>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleLogout}
                className="w-full justify-start h-8 px-2 text-destructive hover:text-destructive hover:bg-destructive/10 dark:hover:bg-destructive/20 transition-colors"
              >
                <LogOut className="mr-2 h-4 w-4" /> Logout
              </Button>
            </SheetClose>
          </div>
        );
      }

      if (inHeader) {
        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Account"
                className={headerActionButtonClass}
              >
                <User className="h-5 w-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {isAdmin && (
                <DropdownMenuItem asChild>
                  <Link href="/admin" className="font-semibold text-primary flex items-center">
                    <ShieldCheck className="mr-2 h-4 w-4" /> Admin Panel
                  </Link>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem asChild>
                <Link href="/account">My Account</Link>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleLogout}>
                Logout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        );
      }

      return (
        <div className="flex items-center gap-1 text-sm">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                aria-label="Account"
                className="h-auto p-0 font-normal text-foreground hover:bg-transparent hover:text-blue-600 dark:hover:text-blue-400 data-[state=open]:text-blue-600 dark:data-[state=open]:text-blue-400 transition-colors"
              >
                <User className="h-4 w-4 mr-1" /> My Account
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {isAdmin && (
                <DropdownMenuItem asChild>
                  <Link href="/admin" className="font-semibold text-primary flex items-center">
                    <ShieldCheck className="mr-2 h-4 w-4" /> Admin Panel
                  </Link>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem asChild>
                <Link href="/account">My Account</Link>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleLogout}>
                Logout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      );
    }

    if (isMobile) {
      return (
        <SheetClose asChild>
          <Button variant="ghost" size="sm" asChild className="w-full justify-start h-8 px-2">
            <Link href="/sign-in"><User className="mr-2 h-4 w-4" /> Login / Sign Up</Link>
          </Button>
        </SheetClose>
      );
    }

    if (inHeader) {
      return (
        <Button
          variant="ghost"
          size="icon"
          asChild
          aria-label="Account"
          className={headerActionButtonClass}
        >
          <Link href="/sign-in">
            <User className="h-5 w-5" />
            <span className="sr-only">Login / Sign In</span>
          </Link>
        </Button>
      );
    }

    return (
      <Link href="/sign-in" className="flex items-center gap-1 text-foreground hover:text-blue-600 dark:hover:text-blue-400 text-sm transition-colors">
        <User className="h-4 w-4" />
        Login
      </Link>
    );
  }

  return (
    <>
      {/* Top Bar (Desktop only) - scrolls away naturally with the page, zero layout shift */}
      {topbarSettings.enabled && (
        <div className="hidden md:block bg-secondary/50 border-b border-border">
          <div className="container mx-auto flex h-10 items-center justify-between px-4 text-sm">
            {/* Animated Announcements / Slogans */}
            <TopbarAnnouncements
              announcements={topbarSettings.announcements}
              speed={topbarSettings.animationSpeed}
              isAnimated={topbarSettings.isAnimationEnabled}
            />

            {/* Right Controls */}
            <div className="flex items-center gap-4 text-sm">
              {topbarSettings.showPhone && topbarSettings.phoneNumber && (
                <a
                  href={`tel:${topbarSettings.phoneNumber}`}
                  className="flex items-center gap-1 text-foreground hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                >
                  <Phone className="h-4 w-4" />
                  <span>{topbarSettings.phoneLabel || topbarSettings.phoneNumber}</span>
                </a>
              )}

              {topbarSettings.showAccount && (
                <>
                  <span className="text-muted-foreground">|</span>
                  <ClientOnly fallback={<Skeleton className="h-4 w-12" />}>
                    <AccountLinks />
                  </ClientOnly>
                </>
              )}

              {topbarSettings.showOrderTrack && (
                <>
                  <span className="text-muted-foreground">|</span>
                  <Link
                    href={topbarSettings.orderTrackHref || "/track-order"}
                    className="flex items-center gap-1 text-foreground hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                  >
                    <MapPin className="h-4 w-4" />
                    <span>{topbarSettings.orderTrackLabel || "Order Track"}</span>
                  </Link>
                </>
              )}

              {topbarSettings.showCurrency && (
                <>
                  <span className="text-muted-foreground">|</span>
                  <ClientOnly fallback={<div className="w-12 h-4" />}>
                    <CurrencySwitcher />
                  </ClientOnly>
                </>
              )}

              {topbarSettings.showThemeToggle && (
                <>
                  <span className="text-muted-foreground">|</span>
                  <ThemeToggle />
                </>
              )}

              {topbarSettings.customLinks?.filter((l) => l.enabled !== false).map((l) => (
                <React.Fragment key={l.id}>
                  <span className="text-muted-foreground">|</span>
                  <Link href={l.href} className="text-foreground hover:text-primary transition-colors">
                    {l.label}
                  </Link>
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Main Sticky Header - sticks to top:0 for the entire page */}
      <header
        ref={searchWrapperRef}
        className={cn(
          "sticky top-0 z-50 w-full bg-background/95 backdrop-blur-md transition-shadow duration-200",
          isScrolled
            ? "shadow-md border-b border-border"
            : "shadow-sm border-b border-border/60"
        )}
      >
        {/* Main Bar */}
        <div className="container mx-auto flex h-16 md:h-20 items-center justify-between gap-4 px-4">
          {/* --- Left Group --- */}
          <div className="flex flex-shrink-0 items-center gap-2">
            {/* Mobile Menu Trigger */}
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="md:hidden">
                  <Menu className="h-6 w-6" />
                  <span className="sr-only">Toggle Menu</span>
                </Button>
              </SheetTrigger>
              <SheetContent
                side="left"
                hideCloseButton
                className="w-[300px] p-0 flex flex-col"
              >
                <SheetHeader className="sr-only">
                  <SheetTitle>Navigation Menu</SheetTitle>
                </SheetHeader>
                <div className="bg-primary px-3 py-2.5 flex items-center justify-between gap-2 shrink-0">
                  <SheetClose asChild>
                    <Link href="/" className="flex items-center gap-2 min-w-0">
                      <Image src={logoUrl || "/icon.png"} alt={`${companyName} Logo`} width={28} height={28} className="rounded bg-white p-0.5 object-contain shrink-0" data-ai-hint="logo initial" />
                      <span className="font-bold text-sm text-primary-foreground truncate">{companyName}</span>
                    </Link>
                  </SheetClose>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <ClientOnly>
                      <CurrencySwitcher isMobile={true} />
                    </ClientOnly>
                    <ThemeToggle />
                    <SheetClose asChild>
                      <button
                        type="button"
                        aria-label="Close menu"
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-primary hover:bg-white/90 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white shadow-sm"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span className="sr-only">Close</span>
                      </button>
                    </SheetClose>
                  </div>
                </div>

                <ScrollArea className="flex-1 min-h-0">
                  <div className="px-2 py-2">
                    <h3 className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      All Categories
                    </h3>
                    <div className="space-y-0.5">
                      {categories.map(link => (
                        <SheetClose asChild key={link.name}>
                          <Link
                            href={link.href}
                            className="relative flex items-center justify-between rounded-md px-3 py-1.5 text-sm font-medium text-foreground hover:text-primary transition-colors overflow-hidden group"
                          >
                            {/* Gradient background: primary/70 on left → transparent on right */}
                            <span
                              aria-hidden="true"
                              className="absolute inset-0 rounded-md opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                              style={{ background: 'linear-gradient(to right, hsl(var(--primary)/0.12) 0%, transparent 100%)' }}
                            />
                            {/* Always-visible subtle left accent */}
                            <span
                              aria-hidden="true"
                              className="absolute inset-0 rounded-md"
                              style={{ background: 'linear-gradient(to right, hsl(var(--primary)/0.07) 0%, transparent 70%)' }}
                            />
                            <span className="relative truncate">{link.name}</span>
                            <ChevronRight className="relative h-3.5 w-3.5 text-muted-foreground shrink-0" />
                          </Link>
                        </SheetClose>
                      ))}
                    </div>
                  </div>
                </ScrollArea>

                <div className="shrink-0 border-t bg-secondary/40 px-3 py-2.5">
                  <h3 className="px-1 pb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Account
                  </h3>
                  <ClientOnly>
                    <AccountLinks isMobile={true} />
                  </ClientOnly>
                </div>
              </SheetContent>
            </Sheet>

            {/* Desktop Logo */}
            <Link href="/" className="hidden items-center gap-2 md:flex shrink-0">
              {logoUrl ? (
                <Image
                  src={logoUrl}
                  alt={`${companyName} Logo`}
                  width={145}
                  height={38}
                  priority
                  className="h-auto w-[130px] md:w-[145px] object-contain"
                  data-ai-hint="logo globe"
                />
              ) : (
                <span className="font-bold font-headline text-xl md:text-2xl text-foreground">
                  {companyName}
                </span>
              )}
            </Link>

            {/* Desktop Category Dropdown - always visible with gap */}
            <div className="hidden lg:flex items-center ml-5 lg:ml-7 shrink-0">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button className="gap-2 font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs">
                    <LayoutGrid className="mr-1.5 h-4 w-4" />
                    All Categories
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-64 max-h-96 overflow-y-auto">
                  {categories.map((link) => (
                    <DropdownMenuItem key={link.name} asChild>
                      <Link href={link.href}>{link.name}</Link>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* --- Center Group --- */}
          <div className="flex flex-1 justify-center items-center md:px-4">
            {/* Mobile Logo */}
            <Link href="/" className="flex items-center gap-2 md:hidden">
              <span className="font-bold font-headline text-xl text-foreground">{companyName}</span>
            </Link>

            {/* Desktop Search */}
            <div className="w-full max-w-2xl hidden md:block">
              <form className="relative" onSubmit={handleSearchSubmit}>
                {searchInput}
                {searchButton}
              </form>
            </div>
          </div>

          {/* --- Right Group --- */}
          <div className="flex flex-shrink-0 items-center justify-end gap-2.5 md:gap-3">
            <ClientOnly fallback={
              <div className={cn("hidden md:inline-flex items-center justify-center", headerActionButtonClass)}>
                <Heart className="h-5 w-5" />
              </div>
            }>
              <Button
                variant="ghost"
                size="icon"
                asChild
                className={cn("hidden md:inline-flex", headerActionButtonClass)}
              >
                <Link href="/wishlist" aria-label="Wishlist">
                  <Heart className="h-5 w-5" />
                  <span className="sr-only">Wishlist</span>
                </Link>
              </Button>
            </ClientOnly>

            <CartButton />

            <ClientOnly fallback={
              <div className={cn("hidden md:inline-flex items-center justify-center", headerActionButtonClass)}>
                <User className="h-5 w-5" />
              </div>
            }>
              <div className="hidden md:inline-flex items-center">
                <AccountLinks inHeader={true} />
              </div>
            </ClientOnly>
          </div>
        </div>

        {/* Mobile Search Bar */}
        <div className="container mx-auto px-4 py-3 border-t relative md:hidden">
          <form className="relative" onSubmit={handleSearchSubmit}>
            {searchInput}
            {searchButton}
          </form>
        </div>
      </header>
    </>
  );
}
