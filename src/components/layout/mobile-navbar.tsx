"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Home, LayoutGrid, ShoppingCart, Heart, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCart } from "@/hooks/use-cart";
import { Badge } from "@/components/ui/badge";
import { ClientOnly } from "@/components/client-only";

const navItems = [
  { href: "/", label: "Home", icon: Home },
  { href: "/products", label: "Products", icon: LayoutGrid },
  { href: "/cart", label: "Cart", icon: ShoppingCart },
  { href: "/wishlist", label: "Wishlist", icon: Heart },
  { href: "/account", label: "Account", icon: User },
];

const BAR_HEIGHT = 64;
const BAR_PADDING_X = 18;
const CORNER_R = 16;
const ORB_CY = 1; // Vertical center of the 44px orb (-21px top + 22px radius = +1px)
const CUP_R = 26; // Concentric cradle radius (22px orb radius + 4px uniform air gap)
const FILLET_R = 9; // Smooth rounded shoulder fillet radius

// Exact G1-tangent geometry between y=0 fillet circle and concentric orb cup
const FILLET_DX = Math.sqrt((CUP_R + FILLET_R) ** 2 - (FILLET_R - ORB_CY) ** 2);
const CUP_TANGENT_X = FILLET_DX * (CUP_R / (CUP_R + FILLET_R));
const CUP_TANGENT_Y = ORB_CY + (FILLET_R - ORB_CY) * (CUP_R / (CUP_R + FILLET_R));

/**
 * Generates a rounded capsule SVG path with a concentric circular meniscus cradle
 * and tangent fillets centered horizontally at `cx`.
 */
function buildMeniscusPath(cx: number, width: number, height: number): string {
  const r = Math.min(CORNER_R, height / 2);
  const clampedCx = Math.max(r + FILLET_DX, Math.min(width - r - FILLET_DX, cx));

  const nL = (clampedCx - FILLET_DX).toFixed(2);
  const nR = (clampedCx + FILLET_DX).toFixed(2);
  const txL = (clampedCx - CUP_TANGENT_X).toFixed(2);
  const txR = (clampedCx + CUP_TANGENT_X).toFixed(2);
  const ty = CUP_TANGENT_Y.toFixed(2);

  return [
    `M ${r} 0`,
    `L ${nL} 0`,
    `A ${FILLET_R} ${FILLET_R} 0 0 1 ${txL} ${ty}`,
    `A ${CUP_R} ${CUP_R} 0 0 0 ${txR} ${ty}`,
    `A ${FILLET_R} ${FILLET_R} 0 0 1 ${nR} 0`,
    `L ${width - r} 0`,
    `A ${r} ${r} 0 0 1 ${width} ${r}`,
    `L ${width} ${height - r}`,
    `A ${r} ${r} 0 0 1 ${width - r} ${height}`,
    `L ${r} ${height}`,
    `A ${r} ${r} 0 0 1 0 ${height - r}`,
    `L 0 ${r}`,
    `A ${r} ${r} 0 0 1 ${r} 0`,
    `Z`,
  ].join(" ");
}

export function MobileNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { cartCount, isInitialized } = useCart();

  const routeActiveIndex = Math.max(
    0,
    navItems.findIndex((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
    )
  );

  const [barWidth, setBarWidth] = useState(360);
  const [visualIndex, setVisualIndex] = useState(routeActiveIndex);

  const barRef = useRef<HTMLDivElement>(null);
  const outlinePathRef = useRef<SVGPathElement>(null);
  const strokePathRef = useRef<SVGPathElement>(null);
  const glassPathRef = useRef<SVGPathElement>(null);
  const rimGradRef = useRef<SVGRadialGradientElement>(null);
  const glassGradRef = useRef<SVGRadialGradientElement>(null);
  const orbRef = useRef<HTMLDivElement>(null);

  const posRef = useRef<number>(routeActiveIndex);
  const velRef = useRef<number>(0);
  const targetRef = useRef<number>(routeActiveIndex);
  const draggingRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    moved: boolean;
  }>({ active: false, pointerId: null, startX: 0, moved: false });
  const rafRef = useRef<number | null>(null);
  const widthRef = useRef<number>(360);

  const indexToX = useCallback((pos: number, width: number) => {
    const innerW = Math.max(100, width - BAR_PADDING_X * 2);
    const clampedPos = Math.max(0, Math.min(navItems.length - 1, pos));
    return BAR_PADDING_X + ((clampedPos + 0.5) / navItems.length) * innerW;
  }, []);

  const paintPosition = useCallback(
    (pos: number, width = widthRef.current) => {
      const x = indexToX(pos, width);
      const d = buildMeniscusPath(x, width, BAR_HEIGHT);

      outlinePathRef.current?.setAttribute("d", d);
      strokePathRef.current?.setAttribute("d", d);
      glassPathRef.current?.setAttribute("d", d);
      rimGradRef.current?.setAttribute("cx", `${x}`);
      glassGradRef.current?.setAttribute("cx", `${x}`);

      if (orbRef.current) {
        orbRef.current.style.transform = `translate3d(${x}px, 0, 0) translateX(-50%)`;
      }

      const nearest = Math.max(0, Math.min(navItems.length - 1, Math.round(pos)));
      setVisualIndex((prev) => (prev === nearest ? prev : nearest));
    },
    [indexToX]
  );

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const startSpringTo = useCallback(
    (nextTarget: number) => {
      targetRef.current = Math.max(0, Math.min(navItems.length - 1, nextTarget));

      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

      if (prefersReduced) {
        stopLoop();
        posRef.current = targetRef.current;
        velRef.current = 0;
        paintPosition(posRef.current);
        return;
      }

      if (rafRef.current !== null) return;

      let lastTime = performance.now();
      const stiffness = 260;
      const damping = 22;

      const step = (now: number) => {
        const dt = Math.min(0.032, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const displacement = targetRef.current - posRef.current;
        const accel = stiffness * displacement - damping * velRef.current;
        velRef.current += accel * dt;
        posRef.current += velRef.current * dt;

        paintPosition(posRef.current);

        if (
          Math.abs(targetRef.current - posRef.current) < 0.002 &&
          Math.abs(velRef.current) < 0.005
        ) {
          posRef.current = targetRef.current;
          velRef.current = 0;
          paintPosition(posRef.current);
          rafRef.current = null;
          return;
        }

        rafRef.current = requestAnimationFrame(step);
      };

      rafRef.current = requestAnimationFrame(step);
    },
    [paintPosition, stopLoop]
  );

  // Measure bar width responsively
  useEffect(() => {
    const el = barRef.current;
    if (!el) return;

    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) {
        widthRef.current = w;
        setBarWidth(w);
        paintPosition(posRef.current, w);
      }
    };

    updateWidth();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(updateWidth);
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, [paintPosition]);

  // Sync spring target with route changes
  useEffect(() => {
    startSpringTo(routeActiveIndex);
  }, [routeActiveIndex, startSpringTo]);

  useEffect(() => {
    return () => stopLoop();
  }, [stopLoop]);

  const xToContinuousPos = useCallback((clientX: number) => {
    const el = barRef.current;
    if (!el) return targetRef.current;
    const rect = el.getBoundingClientRect();
    const innerW = Math.max(100, rect.width - BAR_PADDING_X * 2);
    const relX = clientX - rect.left - BAR_PADDING_X;
    const rawPos = (relX / innerW) * navItems.length - 0.5;
    return Math.max(0, Math.min(navItems.length - 1, rawPos));
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    draggingRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingRef.current;
    if (!drag.active) return;

    if (!drag.moved && Math.abs(e.clientX - drag.startX) > 7) {
      drag.moved = true;
      stopLoop();
      try {
        barRef.current?.setPointerCapture(e.pointerId);
      } catch {}
    }

    if (drag.moved) {
      const nextPos = xToContinuousPos(e.clientX);
      velRef.current = 0;
      posRef.current = nextPos;
      paintPosition(nextPos);
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = draggingRef.current;
    if (!drag.active) return;
    const wasMoved = drag.moved;
    draggingRef.current = { active: false, pointerId: null, startX: 0, moved: false };

    if (wasMoved) {
      try {
        if (drag.pointerId !== null) {
          barRef.current?.releasePointerCapture(drag.pointerId);
        }
      } catch {}
      const snappedIndex = Math.max(
        0,
        Math.min(navItems.length - 1, Math.round(posRef.current))
      );
      startSpringTo(snappedIndex);
      const targetHref = navItems[snappedIndex]?.href;
      if (targetHref && targetHref !== pathname) {
        router.push(targetHref);
      }
    }
  };

  const activeItem = navItems[visualIndex] || navItems[0];
  const ActiveIcon = activeItem.icon;
  const initialX = indexToX(visualIndex, barWidth);

  if (pathname?.startsWith("/invoice")) {
    return null;
  }

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="md:hidden fixed bottom-3 inset-x-3 mx-auto max-w-md z-50 select-none touch-pan-y"
    >
      <div
        ref={barRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        className="relative h-16 w-full drop-shadow-[0_10px_24px_rgba(15,23,42,0.22)] dark:drop-shadow-[0_12px_28px_rgba(0,0,0,0.65)]"
      >
        {/* SVG Liquid Meniscus Capsule & Rim Lighting */}
        <svg
          width={barWidth}
          height={BAR_HEIGHT}
          viewBox={`0 0 ${barWidth} ${BAR_HEIGHT}`}
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <radialGradient
              ref={glassGradRef}
              id="meniscus-glass-light"
              gradientUnits="userSpaceOnUse"
              cx={initialX}
              cy={0}
              r={95}
            >
              <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.22" />
              <stop offset="55%" stopColor="hsl(var(--primary))" stopOpacity="0.06" />
              <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity="0" />
            </radialGradient>

            <radialGradient
              ref={rimGradRef}
              id="meniscus-rim-light"
              gradientUnits="userSpaceOnUse"
              cx={initialX}
              cy={0}
              r={88}
            >
              <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity="0.98" />
              <stop offset="55%" stopColor="hsl(var(--primary))" stopOpacity="0.45" />
              <stop offset="100%" stopColor="hsl(var(--border))" stopOpacity="0.7" />
            </radialGradient>
          </defs>

          {/* Frosted Capsule Base */}
          <path
            ref={outlinePathRef}
            d={buildMeniscusPath(initialX, barWidth, BAR_HEIGHT)}
            className="fill-background/95 dark:fill-zinc-900/95"
          />

          {/* Liquid Meniscus Radial Glass Glow */}
          <path
            ref={glassPathRef}
            d={buildMeniscusPath(initialX, barWidth, BAR_HEIGHT)}
            fill="url(#meniscus-glass-light)"
          />

          {/* Rim Light Border */}
          <path
            ref={strokePathRef}
            d={buildMeniscusPath(initialX, barWidth, BAR_HEIGHT)}
            fill="none"
            stroke="url(#meniscus-rim-light)"
            strokeWidth={1.6}
          />
        </svg>

        {/* Floating Active Bead / Orb */}
        <div
          ref={orbRef}
          aria-hidden="true"
          style={{
            transform: `translate3d(${initialX}px, 0, 0) translateX(-50%)`,
          }}
          className="pointer-events-none absolute -top-[21px] left-0 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-gradient-to-br from-purple-600 via-primary to-indigo-600 dark:from-purple-500 dark:via-purple-600 dark:to-indigo-500 text-white shadow-[0_6px_22px_hsl(var(--primary)/0.65)]"
        >
          <div className="relative flex items-center justify-center">
            <ActiveIcon className="h-5 w-5 transition-transform duration-200 scale-105" />
            {activeItem.label === "Cart" && (
              <ClientOnly>
                {isInitialized && cartCount > 0 && (
                  <Badge
                    variant="destructive"
                    className="absolute -top-2.5 -right-3 h-4 min-w-4 px-1 justify-center rounded-full text-[10px] leading-none ring-2 ring-background"
                  >
                    {cartCount}
                  </Badge>
                )}
              </ClientOnly>
            )}
          </div>
        </div>

        {/* Navigation Tab Targets */}
        <div
          className="relative z-10 grid h-full grid-cols-5 items-center"
          style={{ paddingLeft: BAR_PADDING_X, paddingRight: BAR_PADDING_X }}
        >
          {navItems.map((item, idx) => {
            const isActive = visualIndex === idx;
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={(e) => {
                  if (draggingRef.current.moved) {
                    e.preventDefault();
                    return;
                  }
                  startSpringTo(idx);
                }}
                aria-current={routeActiveIndex === idx ? "page" : undefined}
                className={cn(
                  "relative flex h-full flex-col items-center justify-center rounded-xl transition-colors duration-200 focus:outline-none",
                  isActive
                    ? "text-primary dark:text-purple-400"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {/* Icon (hidden seamlessly when active because it rises into the floating orb) */}
                <div
                  className={cn(
                    "relative flex items-center justify-center transition-all duration-200 ease-out",
                    isActive
                      ? "opacity-0 -translate-y-4 scale-75 pointer-events-none"
                      : "opacity-100 translate-y-0 scale-100"
                  )}
                >
                  <Icon className="h-5 w-5" />
                  {item.label === "Cart" && (
                    <ClientOnly>
                      {isInitialized && cartCount > 0 && (
                        <Badge
                          variant="destructive"
                          className="absolute -top-2 -right-2.5 h-4 min-w-4 px-1 justify-center rounded-full text-[10px] leading-none ring-2 ring-background"
                        >
                          {cartCount}
                        </Badge>
                      )}
                    </ClientOnly>
                  )}
                </div>

                {/* Active Label anchored underneath the meniscus notch */}
                <span
                  className={cn(
                    "absolute bottom-2 text-[11px] font-semibold tracking-tight transition-all duration-200",
                    isActive
                      ? "opacity-100 translate-y-0"
                      : "opacity-0 translate-y-1 pointer-events-none"
                  )}
                >
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
