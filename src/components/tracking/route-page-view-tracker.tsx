"use client";

import { Suspense, useEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { trackPageView } from '@/lib/tracking';

function RoutePageViewInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isFirstRender = useRef(true);

  useEffect(() => {
    // Initial page load is handled natively by GTM / GA4 / FB / TikTok scripts.
    // Subsequent client-side SPA route transitions fire trackPageView.
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const qs = searchParams?.toString();
    const url = qs ? `${pathname}?${qs}` : pathname;
    trackPageView(url);
  }, [pathname, searchParams]);

  return null;
}

export function RoutePageViewTracker() {
  return (
    <Suspense fallback={null}>
      <RoutePageViewInner />
    </Suspense>
  );
}
