"use client";

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { parseTawkChatUrl } from '@/lib/tawk';

declare global {
  interface Window {
    Tawk_API?: any;
    Tawk_LoadStart?: Date;
  }
}

interface TawkChatProps {
  enabled?: boolean;
  chatUrl?: string;
}

const SCRIPT_ATTR = 'data-tawk-embed-script';

export function TawkChat({ enabled = false, chatUrl = '' }: TawkChatProps) {
  const pathname = usePathname() || '/';
  const { user } = useAuth();
  const parsed = enabled ? parseTawkChatUrl(chatUrl) : null;
  const isAdminRoute = pathname.startsWith('/admin') || pathname.startsWith('/invoice');

  // Inject Tawk.to embed script and configure official JS API hooks
  useEffect(() => {
    if (!parsed || isAdminRoute) {
      return;
    }

    const { embedUrl } = parsed;
    const existingScript = document.querySelector<HTMLScriptElement>(`script[${SCRIPT_ATTR}]`);

    // If URL changed, remove old script so new widget loads
    if (existingScript && existingScript.src !== embedUrl) {
      existingScript.remove();
    }

    window.Tawk_LoadStart = window.Tawk_LoadStart || new Date();
    const api = (window.Tawk_API = window.Tawk_API || {});

    // Keep mobile launcher safely above the fixed bottom Liquid Meniscus MobileNavbar
    api.customStyle = {
      ...(api.customStyle || {}),
      visibility: {
        desktop: {
          position: 'br',
          xOffset: 20,
          yOffset: 20,
        },
        mobile: {
          position: 'br',
          xOffset: 14,
          yOffset: 88,
        },
      },
    };

    if (user?.email || user?.displayName) {
      api.visitor = {
        ...(user.displayName ? { name: user.displayName } : {}),
        ...(user.email ? { email: user.email } : {}),
      };
    }

    const syncVisitorAttributes = () => {
      if (user?.email || user?.displayName) {
        try {
          api.setAttributes?.(
            {
              ...(user.displayName ? { name: user.displayName } : {}),
              ...(user.email ? { email: user.email } : {}),
            },
            () => {}
          );
        } catch {}
      }
    };

    api.onLoad = function () {
      if (window.location.pathname.startsWith('/admin')) {
        api.hideWidget?.();
      } else {
        api.showWidget?.();
      }
      syncVisitorAttributes();
    };

    // If widget already loaded before user auth resolved, sync attributes immediately
    if (typeof api.setAttributes === 'function') {
      syncVisitorAttributes();
    }

    if (!document.querySelector(`script[${SCRIPT_ATTR}][src="${embedUrl}"]`)) {
      const s1 = document.createElement('script');
      s1.async = true;
      s1.src = embedUrl;
      s1.charset = 'UTF-8';
      s1.setAttribute('crossorigin', '*');
      s1.setAttribute(SCRIPT_ATTR, 'true');
      const firstScript = document.getElementsByTagName('script')[0];
      if (firstScript?.parentNode) {
        firstScript.parentNode.insertBefore(s1, firstScript);
      } else {
        document.head.appendChild(s1);
      }
    }
  }, [parsed, isAdminRoute, user?.displayName, user?.email]);

  // Show/hide widget smoothly when navigating between storefront and /admin
  useEffect(() => {
    const api = window.Tawk_API;
    if (!api) return;

    if (!parsed || isAdminRoute) {
      try {
        api.hideWidget?.();
      } catch {}
    } else {
      try {
        api.showWidget?.();
      } catch {}
    }
  }, [parsed, isAdminRoute]);

  return null;
}
