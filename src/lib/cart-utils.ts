import type { CartItem } from '@/hooks/use-cart';

export const OPEN_CART_DRAWER_EVENT = 'open-desktop-cart-drawer';

export function dispatchOpenCartDrawer() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OPEN_CART_DRAWER_EVENT));
  }
}

export function normalizeCartImage(src?: string): string {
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

export function calculateCartSummary(cart: CartItem[]) {
  const totalItemsCount = cart.reduce((count, item) => count + item.quantity, 0);
  const netSubtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const grossSubtotal = cart.reduce((sum, item) => {
    const unitOriginal =
      item.originalPrice && item.originalPrice > item.price ? item.originalPrice : item.price;
    return sum + unitOriginal * item.quantity;
  }, 0);
  const discountTotal = Math.max(0, grossSubtotal - netSubtotal);

  return {
    totalItemsCount,
    grossSubtotal,
    discountTotal,
    netSubtotal,
  };
}

export function formatRelativePurchaseTime(isoDate: string): string {
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} min${mins === 1 ? '' : 's'} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  return new Date(ts).toLocaleDateString();
}
