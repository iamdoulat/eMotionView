
"use client"

import React, { useState, useEffect, useRef, useMemo } from "react"
import Link from "next/link"
import Image from "next/image"
import { useRouter, usePathname } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Search, ShoppingCart, Menu, Phone, User, Heart, LayoutGrid, LogOut, MapPin, X, ChevronRight, ChevronDown, ShieldCheck, Check, Loader2 } from "lucide-react"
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
import { signInWithCustomToken, signOut } from "firebase/auth"
import { useCurrency } from "@/hooks/use-currency"
import { currencies, currencyFlags, currencyNames } from "@/lib/currency"
import { doc, getDoc } from "@/lib/db"
import { type TopbarSettings, type TopbarAnnouncementItem } from "@/lib/placeholder-data"
import { LiveSearch } from "./live-search"
import { DesktopCartDrawer } from "@/components/cart/desktop-cart-drawer"
import { dispatchOpenCartDrawer } from "@/lib/cart-utils"
import { CategoryMegaDropdown } from "@/components/category-mega-panel"
import { buildCategoryMenuTree, type CategoryMenuItem } from "@/lib/category-hierarchy"
import { buildWhatsappHref } from "@/lib/whatsapp-utils"
import { WhatsappIcon } from "@/components/icons/whatsapp-icon"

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
      className="relative h-6 overflow-hidden flex items-center flex-1 min-w-0 mr-4"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {activeItems.map((item, idx) => {
        const isCurrent = idx === currentIndex;
        const isPrev = idx === (currentIndex - 1 + activeItems.length) % activeItems.length;

        return (
          <div
            key={item.id || idx}
            title={item.text}
            className={cn(
              "absolute inset-0 flex items-center transition-all duration-500 ease-in-out font-bold text-sm select-none whitespace-nowrap",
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
                className="hover:underline flex items-center gap-1.5 transition-colors hover:text-primary truncate max-w-full"
              >
                <span className="truncate">{item.text}</span>
              </Link>
            ) : (
              <span className="truncate max-w-full">{item.text}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

interface HeaderProps {
  logoUrl?: string;
  logoWidth?: number;
  logoHeight?: number;
  companyName?: string;
  initialTopbarSettings?: Partial<TopbarSettings> | null;
  initialCategories?: CategoryMenuItem[];
}

export function Header({
  logoUrl,
  logoWidth = 180,
  logoHeight = 54,
  companyName = "",
  initialTopbarSettings,
  initialCategories,
}: HeaderProps) {
  const initialCleanLogo =
    logoUrl && !logoUrl.includes('placehold.co') && logoUrl !== '/logo.png' ? logoUrl : '';
  const [liveLogoUrl, setLiveLogoUrl] = useState<string>(initialCleanLogo);
  const [liveStoreName, setLiveStoreName] = useState<string>(companyName);
  const [isLogoLoading, setIsLogoLoading] = useState<boolean>(!initialCleanLogo);
  useEffect(() => {
    if (initialCleanLogo) {
      setLiveLogoUrl(initialCleanLogo);
      setIsLogoLoading(false);
    } else {
      let active = true;
      setIsLogoLoading(true);
      fetch('/api/data/settings?id=general', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active) return;
          const fresh = typeof data?.logo === 'string' ? data.logo.trim() : '';
          if (fresh && !fresh.includes('placehold.co') && fresh !== '/logo.png') {
            setLiveLogoUrl(fresh);
          }
          const freshName =
            (typeof data?.storeName === 'string' && data.storeName.trim()) ||
            (typeof data?.companyName === 'string' && data.companyName.trim()) ||
            '';
          if (freshName) setLiveStoreName(freshName);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setIsLogoLoading(false);
        });
      return () => {
        active = false;
      };
    }
  }, [initialCleanLogo]);
  const pathname = usePathname();
  const displayLogo = liveLogoUrl;
  const resolvedStoreName = liveStoreName || companyName;
  const resolvedLogoWidth = Math.min(360, Math.max(60, Number(logoWidth) || 180));
  const resolvedLogoHeight = Math.min(80, Math.max(24, Number(logoHeight) || 54));
  const [isScrolled, setIsScrolled] = useState(false);
  const [topbarSettings, setTopbarSettings] = useState<TopbarSettings | null>(() =>
    initialTopbarSettings
      ? {
          enabled: initialTopbarSettings.enabled !== false,
          announcements: initialTopbarSettings.announcements || [],
          animationSpeed: initialTopbarSettings.animationSpeed || 20,
          isAnimationEnabled: initialTopbarSettings.isAnimationEnabled !== false,
          showPhone: initialTopbarSettings.showPhone !== false,
          phoneNumber: initialTopbarSettings.phoneNumber || '',
          phoneLabel: initialTopbarSettings.phoneLabel || '',
          showWhatsapp: Boolean(initialTopbarSettings.showWhatsapp),
          whatsappUrl: initialTopbarSettings.whatsappUrl || '',
          whatsappLabel: initialTopbarSettings.whatsappLabel || 'WhatsApp',
          showAccount: initialTopbarSettings.showAccount !== false,
          showOrderTrack: initialTopbarSettings.showOrderTrack !== false,
          orderTrackLabel: initialTopbarSettings.orderTrackLabel || 'Order Track',
          orderTrackHref: initialTopbarSettings.orderTrackHref || '/track-order',
          showCurrency: initialTopbarSettings.showCurrency !== false,
          showThemeToggle: initialTopbarSettings.showThemeToggle !== false,
          customLinks: initialTopbarSettings.customLinks || [],
        }
      : null
  );
  const [isTopbarLoading, setIsTopbarLoading] = useState<boolean>(!initialTopbarSettings);
  const { user, role, isLoading: isAuthLoading } = useAuth();
  const isAdmin = Boolean(role && ['admin', 'manager', 'staff'].includes(role.toLowerCase()));
  const [impersonation, setImpersonation] = useState<{
    active: boolean;
    adminEmail: string;
    targetName: string;
  }>({ active: false, adminEmail: '', targetName: '' });
  const [isExitingImpersonation, setIsExitingImpersonation] = useState(false);
  const router = useRouter();
  const { cartCount, isInitialized: isCartInitialized } = useCart();

  useEffect(() => {
    let active = true;
    const checkImpersonation = async () => {
      if (isAuthLoading || !user || isAdmin) {
        if (active) setImpersonation({ active: false, adminEmail: '', targetName: '' });
        return;
      }
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/admin/customers/exit-impersonate', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (!res.ok || !active) return;
        const data = await res.json();
        if (active && data?.active) {
          setImpersonation({
            active: true,
            adminEmail: String(data.adminEmail || ''),
            targetName: String(data.targetName || ''),
          });
        } else if (active) {
          setImpersonation({ active: false, adminEmail: '', targetName: '' });
        }
      } catch {
        if (active) setImpersonation({ active: false, adminEmail: '', targetName: '' });
      }
    };
    void checkImpersonation();
    return () => {
      active = false;
    };
  }, [user, isAdmin, isAuthLoading]);

  const handleExitImpersonation = async () => {
    setIsExitingImpersonation(true);
    try {
      const res = await fetch('/api/admin/customers/exit-impersonate', {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok || !data?.customToken) {
        throw new Error(data?.error || 'Could not restore admin session');
      }
      const cred = await signInWithCustomToken(auth, data.customToken);
      const idToken = await cred.user.getIdToken(true);
      await fetch('/api/auth/sign-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      window.location.assign('/admin/customers');
    } catch (err) {
      console.error('Exit impersonation error:', err);
      setIsExitingImpersonation(false);
    }
  };

  // Header state
  const searchWrapperRef = useRef<HTMLElement>(null);

  const [categories, setCategories] = useState<CategoryMenuItem[]>(() =>
    initialCategories && initialCategories.length > 0 ? initialCategories : []
  );
  const [isCategoriesLoading, setIsCategoriesLoading] = useState<boolean>(
    !(initialCategories && initialCategories.length > 0)
  );
  const [expandedMobileCatId, setExpandedMobileCatId] = useState<string | null>(null);

  useEffect(() => {
    // Skip redundant client fetches when SSR layout already injected hydrated categories/topbar settings
    if (!initialCategories || initialCategories.length === 0) {
      const activeCats = true;
      setIsCategoriesLoading(true);
      fetch('/api/data/categories')
        .then(res => res.ok ? res.json() : [])
        .then((data: any[]) => {
          if (!activeCats) return;
          if (Array.isArray(data) && data.length > 0) {
            const dynamicTree = buildCategoryMenuTree(data);
            setCategories(dynamicTree);
          }
        })
        .catch(() => { })
        .finally(() => {
          if (activeCats) setIsCategoriesLoading(false);
        });
    }

    if (initialTopbarSettings) {
      setIsTopbarLoading(false);
      return;
    }

    let isMounted = true;
    setIsTopbarLoading(true);
    const fetchTopbarSettings = async () => {
      try {
        const docRef = doc({} as any, 'settings', 'topbar');
        const docSnap = await getDoc(docRef);
        if (docSnap.exists() && isMounted) {
          const data = docSnap.data() as Partial<TopbarSettings>;
          setTopbarSettings({
            enabled: data.enabled !== false,
            announcements: data.announcements || [],
            animationSpeed: data.animationSpeed || 20,
            isAnimationEnabled: data.isAnimationEnabled !== false,
            showPhone: data.showPhone !== false,
            phoneNumber: data.phoneNumber || '',
            phoneLabel: data.phoneLabel || '',
            showWhatsapp: Boolean(data.showWhatsapp),
            whatsappUrl: data.whatsappUrl || '',
            whatsappLabel: data.whatsappLabel || 'WhatsApp',
            showAccount: data.showAccount !== false,
            showOrderTrack: data.showOrderTrack !== false,
            orderTrackLabel: data.orderTrackLabel || 'Order Track',
            orderTrackHref: data.orderTrackHref || '/track-order',
            showCurrency: data.showCurrency !== false,
            showThemeToggle: data.showThemeToggle !== false,
            customLinks: data.customLinks || [],
          });
        }
      } catch (err) {
        console.warn('Could not load topbar settings:', err);
      } finally {
        if (isMounted) setIsTopbarLoading(false);
      }
    };
    fetchTopbarSettings();
    return () => {
      isMounted = false;
    };
  }, [initialCategories, initialTopbarSettings]);

  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          setIsScrolled(window.scrollY > 40);
          ticking = false;
        });
        ticking = true;
      }
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);


  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Error signing out client:", error);
    }
    try {
      await fetch('/api/auth/sign-out', { method: 'POST' });
    } catch { }
    router.push('/');
    router.refresh();
  };

  const CurrencySwitcher = ({ isMobile = false }: { isMobile?: boolean }) => {
    const { currency, setCurrency } = useCurrency();
    return (
      <DropdownMenu modal={false}>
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
        <Link
          href="/cart"
          aria-label="Shopping Cart"
          onClick={(e) => {
            if (typeof window !== 'undefined' && window.innerWidth >= 768) {
              e.preventDefault();
              dispatchOpenCartDrawer();
            }
          }}
        >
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
          <DropdownMenu modal={false}>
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
            <DropdownMenuContent align="end" sideOffset={8} className="w-48 z-[60]">
              {isAdmin && (
                <DropdownMenuItem asChild>
                  <Link href="/admin" className="font-semibold text-primary flex items-center cursor-pointer">
                    <ShieldCheck className="mr-2 h-4 w-4" /> Admin Panel
                  </Link>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem asChild>
                <Link href="/account" className="cursor-pointer">My Account</Link>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleLogout} className="cursor-pointer">
                Logout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        );
      }

      return (
        <div className="flex items-center gap-1 text-sm">
          <DropdownMenu modal={false}>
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
            <DropdownMenuContent align="end" sideOffset={8} className="w-48 z-[60]">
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

  if (pathname?.startsWith("/invoice")) {
    return null;
  }

  return (
    <>
      <ClientOnly>
        <DesktopCartDrawer />
      </ClientOnly>
      {/* Top Bar (Desktop only) - scrolls away naturally with the page, zero layout shift */}
      {isTopbarLoading ? (
        <div className="hidden md:block bg-secondary/50 border-b border-border">
          <div className="container mx-auto flex h-10 items-center justify-between px-4">
            <Skeleton className="h-4 w-56" />
            <div className="flex items-center gap-3">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-4 w-16" />
            </div>
          </div>
        </div>
      ) : topbarSettings?.enabled ? (
        <div className="hidden md:block bg-secondary/50 border-b border-border">
          <div className="container mx-auto flex h-10 items-center justify-between px-4 text-sm">
            {/* Animated Announcements / Slogans */}
            <TopbarAnnouncements
              announcements={topbarSettings.announcements}
              speed={topbarSettings.animationSpeed}
              isAnimated={topbarSettings.isAnimationEnabled}
            />

            {impersonation.active && (
              <button
                type="button"
                disabled={isExitingImpersonation}
                onClick={() => void handleExitImpersonation()}
                title={
                  impersonation.adminEmail
                    ? `Return to Admin (${impersonation.adminEmail})`
                    : "Exit customer impersonation and return to Admin"
                }
                className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-xs font-bold bg-gradient-to-r from-rose-500 via-red-500 to-orange-500 text-white shadow-xs hover:opacity-95 transition-opacity shrink-0 cursor-pointer disabled:opacity-60 mx-2"
              >
                {isExitingImpersonation ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LogOut className="h-3.5 w-3.5" />
                )}
                <span>Exit Impersonate</span>
              </button>
            )}

            {/* Right Controls */}
            <div className="flex items-center gap-4 text-sm shrink-0">
              {topbarSettings.showWhatsapp && buildWhatsappHref(topbarSettings.whatsappUrl) && (
                <a
                  href={buildWhatsappHref(topbarSettings.whatsappUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="WhatsApp Support"
                  className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 font-medium transition-colors"
                >
                  <WhatsappIcon className="h-4 w-4 shrink-0" />
                  <span>{topbarSettings.whatsappLabel?.trim() || "WhatsApp"}</span>
                </a>
              )}

              {topbarSettings.showWhatsapp && buildWhatsappHref(topbarSettings.whatsappUrl) && topbarSettings.showPhone && topbarSettings.phoneNumber && (
                <span className="text-muted-foreground">|</span>
              )}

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
      ) : null}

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
        <div className="container mx-auto flex h-16 md:h-20 items-center justify-between gap-3 md:gap-6 px-4">
          {/* --- Left Group --- */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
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
                      {isLogoLoading ? (
                        <>
                          <Skeleton className="h-7 w-7 rounded shrink-0 bg-white/25" />
                          <Skeleton className="h-4 w-24 rounded bg-white/25" />
                        </>
                      ) : (
                        <>
                          {displayLogo && (
                            <Image src={displayLogo} alt={`${resolvedStoreName || 'Store'} Logo`} width={28} height={28} className="rounded bg-white p-0.5 object-contain shrink-0" data-ai-hint="logo initial" />
                          )}
                          <span className="font-bold text-sm text-primary-foreground truncate">{resolvedStoreName}</span>
                        </>
                      )}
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
                  <div className="px-2 py-2.5">
                    <div className="flex items-center justify-between px-2.5 pb-2 mb-1.5 border-b border-border/70">
                      <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-foreground">
                        <LayoutGrid className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span>All Categories</span>
                      </h3>
                      <span className="text-[11px] font-semibold text-muted-foreground">
                        {categories.length}
                      </span>
                    </div>
                    <div className="space-y-0.5">
                      {isCategoriesLoading && categories.length === 0 ? (
                        <div className="space-y-2 px-3 py-1">
                          {[1, 2, 3, 4].map((i) => (
                            <Skeleton key={i} className="h-7 w-full rounded-md" />
                          ))}
                        </div>
                      ) : categories.map((link) => {
                        const hasChildren = link.children && link.children.length > 0;
                        const isExpanded = expandedMobileCatId === link.id;
                        return (
                          <div key={link.id || link.name} className="space-y-0.5">
                            <div className="flex items-center gap-1">
                              <SheetClose asChild>
                                <Link
                                  href={link.href}
                                  className="relative flex-1 min-w-0 flex items-center justify-between rounded-md px-3 py-1.5 text-sm font-medium text-foreground hover:text-primary transition-colors overflow-hidden group"
                                >
                                  <span
                                    aria-hidden="true"
                                    className="absolute inset-0 rounded-md opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                                    style={{ background: 'linear-gradient(to right, hsl(var(--primary)/0.12) 0%, transparent 100%)' }}
                                  />
                                  <span
                                    aria-hidden="true"
                                    className="absolute inset-0 rounded-md"
                                    style={{ background: 'linear-gradient(to right, hsl(var(--primary)/0.07) 0%, transparent 70%)' }}
                                  />
                                  <span className="relative truncate">{link.name}</span>
                                </Link>
                              </SheetClose>
                              {hasChildren && (
                                <button
                                  type="button"
                                  aria-expanded={isExpanded}
                                  aria-label={`Toggle ${link.name} sub-categories`}
                                  onClick={() => setExpandedMobileCatId(isExpanded ? null : link.id)}
                                  className="h-8 w-8 rounded-md flex items-center justify-center text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors shrink-0"
                                >
                                  <ChevronDown className={cn("h-4 w-4 transition-transform duration-150", isExpanded && "rotate-180")} />
                                </button>
                              )}
                            </div>

                            {hasChildren && isExpanded && (
                              <div className="ml-3 pl-2.5 border-l border-primary/20 space-y-0.5 py-0.5">
                                {link.children.map((sub) => (
                                  <SheetClose asChild key={sub.id}>
                                    <Link
                                      href={sub.href}
                                      className="flex items-center justify-between rounded-md px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-primary hover:bg-primary/8 transition-colors"
                                    >
                                      <span className="truncate">{sub.name}</span>
                                      {sub.children.length > 0 && (
                                        <ChevronRight className="h-3 w-3 opacity-60 shrink-0" />
                                      )}
                                    </Link>
                                  </SheetClose>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </ScrollArea>

                <div className="shrink-0 border-t bg-secondary/40 px-3 py-2.5">
                  {impersonation.active && (
                    <button
                      type="button"
                      disabled={isExitingImpersonation}
                      onClick={() => void handleExitImpersonation()}
                      className="mb-2 w-full inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-xl text-xs font-bold bg-gradient-to-r from-rose-500 via-red-500 to-orange-500 text-white shadow-xs hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-60"
                    >
                      {isExitingImpersonation ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <LogOut className="h-3.5 w-3.5" />
                      )}
                      <span>Exit Impersonate</span>
                    </button>
                  )}
                  <h3 className="px-1 pb-1.5 text-xs font-bold uppercase tracking-wider text-foreground">
                    Account
                  </h3>
                  <ClientOnly>
                    <AccountLinks isMobile={true} />
                  </ClientOnly>
                </div>
              </SheetContent>
            </Sheet>

            {/* Desktop Logo */}
            <Link href="/" className="hidden items-center gap-2 md:flex shrink-0 dark:bg-white/95 dark:px-2.5 dark:py-1 dark:rounded-lg transition-colors">
              {isLogoLoading ? (
                <Skeleton className="h-9 w-36 rounded-md" />
              ) : displayLogo ? (
                <div
                  className="relative shrink-0"
                  style={{ width: `${resolvedLogoWidth}px`, height: `${resolvedLogoHeight}px` }}
                >
                  <Image
                    src={displayLogo}
                    alt={`${resolvedStoreName || 'Store'} Logo`}
                    fill
                    sizes={`${resolvedLogoWidth}px`}
                    priority
                    className="object-contain object-left"
                    data-ai-hint="logo globe"
                  />
                </div>
              ) : (
                <span className="font-bold font-headline text-xl md:text-2xl text-foreground">
                  {resolvedStoreName}
                </span>
              )}
            </Link>

            {/* Desktop Category Dropdown (hidden normally at top, appears when scrolled down into sticky header) */}
            <div
              className={cn(
                "hidden lg:flex items-center shrink-0 transition-all duration-300 ease-in-out",
                isScrolled
                  ? "opacity-100 max-w-[240px] ml-2 lg:ml-4 pointer-events-auto"
                  : "opacity-0 max-w-0 ml-0 pointer-events-none overflow-hidden"
              )}
            >
              <CategoryMegaDropdown
                categories={categories}
                accent="purple"
                headerLabel="Browse All Categories"
                headerBgClassName="bg-purple-700 text-white"
                buttonClassName="h-9 px-3.5 text-sm bg-purple-700 hover:bg-purple-800 dark:bg-purple-600 dark:hover:bg-purple-500 active:scale-[0.98]"
              />
            </div>
          </div>

          {/* --- Center / Search Group --- */}
          <div className="flex flex-1 justify-center xl:pr-10 items-center px-1 sm:px-3 min-w-0">
            {/* Mobile Logo */}
            <Link href="/" className="flex items-center justify-center md:hidden min-w-0 py-1 dark:bg-white/95 dark:px-2 dark:rounded-lg">
              {displayLogo ? (
                <Image
                  src={displayLogo}
                  alt={`${companyName} Logo`}
                  width={140}
                  height={36}
                  priority
                  className="h-8 w-auto max-w-[130px] sm:max-w-[150px] object-contain"
                  data-ai-hint="mobile logo"
                />
              ) : (
                <span className="font-bold text-base sm:text-lg text-foreground truncate max-w-[150px]">
                  {companyName}
                </span>
              )}
            </Link>

            {/* Desktop Live Search - centered/left-balanced across app */}
            <div className="w-full max-w-lg lg:max-w-xl xl:max-w-2xl hidden md:block mx-auto">
              <LiveSearch
                isMobile={false}
                placeholder="Search here"
                suggestedKeywords={categories.map((c) => c.name)}
              />
            </div>
          </div>

          {/* --- Right Group --- */}
          <div className="flex shrink-0 items-center justify-end gap-2.5 md:gap-3 pl-1 sm:pl-2">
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

        {/* Mobile Live Search Bar */}
        <div className="container mx-auto px-4 py-3 border-t relative md:hidden">
          <LiveSearch
            isMobile={true}
            placeholder="Search here"
            suggestedKeywords={categories.map((c) => c.name)}
          />
        </div>
      </header>
    </>
  );
}
