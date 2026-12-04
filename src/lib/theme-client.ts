"use client";

export type AppTheme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'theme';
export const THEME_CHANGE_EVENT = 'theme-change';

const LIGHT_STATUS_BAR_COLOR = '#ffffff';
const DARK_STATUS_BAR_COLOR = '#000000';

function upsertManagedMeta(id: string, name: string, content: string) {
  if (typeof document === 'undefined' || !document.head) return;

  const byId = document.getElementById(id) as HTMLMetaElement | null;
  if (byId) {
    byId.removeAttribute('media');
    byId.setAttribute('content', content);
    return;
  }

  const existing = document.head.querySelector(`meta[name="${name}"]`) as HTMLMetaElement | null;
  if (existing) {
    existing.id = id;
    existing.removeAttribute('media');
    existing.setAttribute('content', content);
    return;
  }

  const meta = document.createElement('meta');
  meta.id = id;
  meta.setAttribute('name', name);
  meta.setAttribute('content', content);
  document.head.appendChild(meta);
}

/**
 * Keeps mobile browser / PWA top status bar colors synced with active Light/Dark theme:
 * - Light mode: white background (#ffffff) with dark system icons/text
 * - Dark mode: black background (#000000) with white system icons/text
 */
export function syncMobileStatusBarMeta(isDark: boolean): void {
  if (typeof document === 'undefined') return;

  const statusColor = isDark ? DARK_STATUS_BAR_COLOR : LIGHT_STATUS_BAR_COLOR;
  const appleBarStyle = isDark ? 'black' : 'default';

  document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
  upsertManagedMeta('emv-theme-color', 'theme-color', statusColor);
  upsertManagedMeta('emv-apple-status-bar', 'apple-mobile-web-app-status-bar-style', appleBarStyle);
  upsertManagedMeta('emv-ms-navbutton-color', 'msapplication-navbutton-color', statusColor);
}

/**
 * Clears browser Cache Storage (PWA/runtime caches) and refreshes Service Worker registrations
 * when toggling theme on mobile/desktop so stale cached styles/shells do not persist.
 */
export async function clearClientThemeCaches(): Promise<void> {
  if (typeof window === 'undefined') return;

  const tasks: Promise<unknown>[] = [];

  if ('caches' in window && typeof window.caches?.keys === 'function') {
    tasks.push(
      window.caches
        .keys()
        .then((cacheNames) => Promise.all(cacheNames.map((name) => window.caches.delete(name))))
        .catch(() => undefined)
    );
  }

  if ('serviceWorker' in navigator && typeof navigator.serviceWorker?.getRegistrations === 'function') {
    tasks.push(
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((reg) => reg.update().catch(() => undefined))))
        .catch(() => undefined)
    );
  }

  // Revalidate browser HTTP cache entry for the active route immediately on theme switch
  if (typeof fetch === 'function' && window.location?.href) {
    tasks.push(
      fetch(window.location.href, {
        cache: 'reload',
        credentials: 'same-origin',
      }).catch(() => undefined)
    );
  }

  await Promise.allSettled(tasks);
}

export async function applyAppTheme(
  theme: AppTheme,
  options: { persist?: boolean; clearCache?: boolean } = {}
): Promise<void> {
  if (typeof document === 'undefined') return;
  const isDark = theme === 'dark';

  document.documentElement.classList.toggle('dark', isDark);
  syncMobileStatusBarMeta(isDark);

  if (options.persist !== false) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {}
  }

  window.dispatchEvent(new CustomEvent(THEME_CHANGE_EVENT, { detail: theme }));

  if (options.clearCache) {
    await clearClientThemeCaches();
  }
}
