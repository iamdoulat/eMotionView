"use client";

import type { Order, Product } from '@/lib/placeholder-data';

declare global {
  interface Window {
    gtag?: (...args: any[]) => void;
    ttq?: {
      track: (event: string, data?: Record<string, any>) => void;
      page: () => void;
      load?: (id: string) => void;
    };
    __eMV_googleAdsTarget?: string;
    __eMV_gaId?: string;
  }
}

export function trackPageView(url: string) {
  if (typeof window === 'undefined') return;

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: 'page_view',
    page_path: url,
    page_location: window.location.href,
    page_title: document.title,
  });

  if (typeof window.gtag === 'function' && window.__eMV_gaId) {
    window.gtag('config', window.__eMV_gaId, { page_path: url });
  }

  if (typeof window.fbq === 'function') {
    window.fbq('track', 'PageView');
  }

  if (window.ttq && typeof window.ttq.page === 'function') {
    window.ttq.page();
  }
}

export function trackSearch(searchTerm: string) {
  if (typeof window === 'undefined' || !searchTerm.trim()) return;
  const term = searchTerm.trim();

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: 'search',
    search_term: term,
  });

  if (typeof window.gtag === 'function') {
    window.gtag('event', 'search', { search_term: term });
  }

  if (typeof window.fbq === 'function') {
    window.fbq('track', 'Search', { search_string: term });
  }

  if (window.ttq && typeof window.ttq.track === 'function') {
    window.ttq.track('Search', { query: term });
  }
}

export function trackViewItemList(items: Product[], listName = 'Catalog', currency = 'BDT') {
  if (typeof window === 'undefined' || !Array.isArray(items) || items.length === 0) return;
  const topItems = items.slice(0, 12);

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ ecommerce: null });
  window.dataLayer.push({
    event: 'view_item_list',
    ecommerce: {
      item_list_name: listName,
      currency,
      items: topItems.map((p, index) => ({
        item_id: p.sku || p.id,
        item_name: p.name,
        item_brand: p.brand,
        item_category: p.categories?.[0] || listName,
        price: Number(p.price || 0),
        index,
      })),
    },
  });

  if (typeof window.gtag === 'function') {
    window.gtag('event', 'view_item_list', {
      item_list_name: listName,
      items: topItems.map((p, index) => ({
        item_id: p.sku || p.id,
        item_name: p.name,
        price: Number(p.price || 0),
        index,
      })),
    });
  }

  if (typeof window.fbq === 'function') {
    window.fbq('trackCustom', 'ViewCategory', {
      content_category: listName,
      content_ids: topItems.map((p) => p.id),
    });
  }
}

export function trackViewContent(product: Product, currency = 'BDT') {
  if (typeof window === 'undefined' || !product) return;

  const value = Number(product.price || 0);
  const category = product.categories?.[0] || 'Products';

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ ecommerce: null });
  window.dataLayer.push({
    event: 'view_item',
    ecommerce: {
      currency,
      value,
      items: [
        {
          item_id: product.sku || product.id,
          item_name: product.name,
          item_brand: product.brand,
          item_category: category,
          price: value,
          quantity: 1,
        },
      ],
    },
  });

  if (typeof window.gtag === 'function') {
    window.gtag('event', 'view_item', {
      currency,
      value,
      items: [{ item_id: product.sku || product.id, item_name: product.name, price: value, quantity: 1 }],
    });
  }

  if (typeof window.fbq === 'function') {
    window.fbq('track', 'ViewContent', {
      content_ids: [product.id],
      content_name: product.name,
      content_type: 'product',
      value,
      currency,
    });
  }

  if (window.ttq && typeof window.ttq.track === 'function') {
    window.ttq.track('ViewContent', {
      content_id: product.id,
      content_name: product.name,
      content_type: 'product',
      value,
      currency,
    });
  }
}

export function trackAddToWishlist(product: Product, currency = 'BDT') {
  if (typeof window === 'undefined' || !product) return;
  const value = Number(product.price || 0);

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ ecommerce: null });
  window.dataLayer.push({
    event: 'add_to_wishlist',
    ecommerce: {
      currency,
      value,
      items: [
        {
          item_id: product.sku || product.id,
          item_name: product.name,
          item_brand: product.brand,
          price: value,
          quantity: 1,
        },
      ],
    },
  });

  if (typeof window.gtag === 'function') {
    window.gtag('event', 'add_to_wishlist', {
      currency,
      value,
      items: [{ item_id: product.sku || product.id, item_name: product.name, price: value, quantity: 1 }],
    });
  }

  if (typeof window.fbq === 'function') {
    window.fbq('track', 'AddToWishlist', {
      content_ids: [product.id],
      content_name: product.name,
      value,
      currency,
    });
  }

  if (window.ttq && typeof window.ttq.track === 'function') {
    window.ttq.track('AddToWishlist', {
      content_id: product.id,
      content_name: product.name,
      value,
      currency,
    });
  }
}

export function trackAddToCart(product: Product, quantity = 1, currency = 'BDT') {
  if (typeof window === 'undefined' || !product) return;

  const value = Number(product.price || 0) * quantity;
  const category = product.categories?.[0] || 'Products';

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ ecommerce: null });
  window.dataLayer.push({
    event: 'add_to_cart',
    ecommerce: {
      currency,
      value,
      items: [
        {
          item_id: product.sku || product.id,
          item_name: product.name,
          item_brand: product.brand,
          item_category: category,
          price: Number(product.price || 0),
          quantity,
        },
      ],
    },
  });

  if (typeof window.gtag === 'function') {
    window.gtag('event', 'add_to_cart', {
      currency,
      value,
      items: [{ item_id: product.sku || product.id, item_name: product.name, price: Number(product.price || 0), quantity }],
    });
  }

  if (typeof window.fbq === 'function') {
    window.fbq('track', 'AddToCart', {
      content_ids: [product.id],
      content_name: product.name,
      content_type: 'product',
      value,
      currency,
    });
  }

  if (window.ttq && typeof window.ttq.track === 'function') {
    window.ttq.track('AddToCart', {
      content_id: product.id,
      content_name: product.name,
      content_type: 'product',
      quantity,
      price: Number(product.price || 0),
      value,
      currency,
    });
  }
}

export function trackRemoveFromCart(product: Product, quantity = 1, currency = 'BDT') {
  if (typeof window === 'undefined' || !product) return;
  const value = Number(product.price || 0) * quantity;

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ ecommerce: null });
  window.dataLayer.push({
    event: 'remove_from_cart',
    ecommerce: {
      currency,
      value,
      items: [
        {
          item_id: product.sku || product.id,
          item_name: product.name,
          item_brand: product.brand,
          price: Number(product.price || 0),
          quantity,
        },
      ],
    },
  });

  if (typeof window.gtag === 'function') {
    window.gtag('event', 'remove_from_cart', {
      currency,
      value,
      items: [{ item_id: product.sku || product.id, item_name: product.name, price: Number(product.price || 0), quantity }],
    });
  }
}

export function trackViewCart(
  items: Array<{ id: string; sku?: string; name: string; price: number; quantity: number; brand?: string }>,
  value: number,
  currency = 'BDT'
) {
  if (typeof window === 'undefined' || !items || items.length === 0) return;

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ ecommerce: null });
  window.dataLayer.push({
    event: 'view_cart',
    ecommerce: {
      currency,
      value,
      items: items.map((item) => ({
        item_id: item.sku || item.id,
        item_name: item.name,
        item_brand: item.brand,
        price: item.price,
        quantity: item.quantity,
      })),
    },
  });

  if (typeof window.gtag === 'function') {
    window.gtag('event', 'view_cart', {
      currency,
      value,
      items: items.map((item) => ({
        item_id: item.sku || item.id,
        item_name: item.name,
        price: item.price,
        quantity: item.quantity,
      })),
    });
  }
}

export function trackInitiateCheckout(
  items: Array<{ id: string; sku?: string; name: string; price: number; quantity: number; brand?: string }>,
  value: number,
  currency = 'BDT'
) {
  if (typeof window === 'undefined' || !items || items.length === 0) return;

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ ecommerce: null });
  window.dataLayer.push({
    event: 'begin_checkout',
    ecommerce: {
      currency,
      value,
      items: items.map((item) => ({
        item_id: item.sku || item.id,
        item_name: item.name,
        item_brand: item.brand,
        price: item.price,
        quantity: item.quantity,
      })),
    },
  });

  if (typeof window.gtag === 'function') {
    window.gtag('event', 'begin_checkout', {
      currency,
      value,
      items: items.map((item) => ({
        item_id: item.sku || item.id,
        item_name: item.name,
        price: item.price,
        quantity: item.quantity,
      })),
    });
  }

  if (typeof window.fbq === 'function') {
    window.fbq('track', 'InitiateCheckout', {
      content_ids: items.map((i) => i.id),
      content_type: 'product',
      num_items: items.reduce((acc, i) => acc + i.quantity, 0),
      value,
      currency,
    });
  }

  if (window.ttq && typeof window.ttq.track === 'function') {
    window.ttq.track('InitiateCheckout', {
      contents: items.map((i) => ({
        content_id: i.id,
        content_name: i.name,
        quantity: i.quantity,
        price: i.price,
      })),
      value,
      currency,
    });
  }
}

export function trackAddPaymentInfo(
  items: Array<{ id: string; sku?: string; name: string; price: number; quantity: number; brand?: string }>,
  value: number,
  paymentType: string,
  currency = 'BDT'
) {
  if (typeof window === 'undefined' || !items || items.length === 0) return;

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ ecommerce: null });
  window.dataLayer.push({
    event: 'add_payment_info',
    ecommerce: {
      currency,
      value,
      payment_type: paymentType,
      items: items.map((item) => ({
        item_id: item.sku || item.id,
        item_name: item.name,
        item_brand: item.brand,
        price: item.price,
        quantity: item.quantity,
      })),
    },
  });

  if (typeof window.gtag === 'function') {
    window.gtag('event', 'add_payment_info', {
      currency,
      value,
      payment_type: paymentType,
      items: items.map((item) => ({
        item_id: item.sku || item.id,
        item_name: item.name,
        price: item.price,
        quantity: item.quantity,
      })),
    });
  }

  if (typeof window.fbq === 'function') {
    window.fbq('track', 'AddPaymentInfo', {
      content_ids: items.map((i) => i.id),
      value,
      currency,
    });
  }

  if (window.ttq && typeof window.ttq.track === 'function') {
    window.ttq.track('AddPaymentInfo', {
      contents: items.map((i) => ({
        content_id: i.id,
        content_name: i.name,
        quantity: i.quantity,
        price: i.price,
      })),
      value,
      currency,
    });
  }
}

export function trackPurchase(order: Order) {
  if (typeof window === 'undefined' || !order) return;

  // Deduplicate purchase tracking across thank-you page refreshes
  const dedupKey = `eMV_tracked_purchase_${order.id}`;
  try {
    if (sessionStorage.getItem(dedupKey)) return;
    sessionStorage.setItem(dedupKey, '1');
  } catch {}

  const currency = order.currency || 'BDT';
  const value = Number(order.total || 0);
  const transactionId = order.orderNumber || order.id;

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ ecommerce: null });
  window.dataLayer.push({
    event: 'purchase',
    ecommerce: {
      transaction_id: transactionId,
      value,
      currency,
      shipping: Number(order.shippingMethod?.cost || 0),
      coupon: order.couponCode,
      items: (order.items || []).map((item) => ({
        item_id: item.productId,
        item_name: item.name,
        price: item.price,
        quantity: item.quantity,
      })),
    },
  });

  if (typeof window.gtag === 'function') {
    window.gtag('event', 'purchase', {
      transaction_id: transactionId,
      value,
      currency,
      shipping: Number(order.shippingMethod?.cost || 0),
    });

    if (window.__eMV_googleAdsTarget) {
      window.gtag('event', 'conversion', {
        send_to: window.__eMV_googleAdsTarget,
        value,
        currency,
        transaction_id: transactionId,
      });
    }
  }

  if (typeof window.fbq === 'function') {
    window.fbq('track', 'Purchase', {
      content_ids: (order.items || []).map((i) => i.productId),
      content_type: 'product',
      num_items: (order.items || []).reduce((sum, i) => sum + i.quantity, 0),
      value,
      currency,
    });
  }

  if (window.ttq && typeof window.ttq.track === 'function') {
    window.ttq.track('CompletePayment', {
      contents: (order.items || []).map((i) => ({
        content_id: i.productId,
        content_name: i.name,
        quantity: i.quantity,
        price: i.price,
      })),
      value,
      currency,
    });
  }
}

export function trackThankYouPage(order?: Order | null) {
  if (typeof window === 'undefined') return;

  const dedupKey = `eMV_tracked_thank_you_${order?.id || 'generic'}`;
  try {
    if (sessionStorage.getItem(dedupKey)) return;
    sessionStorage.setItem(dedupKey, '1');
  } catch {}

  const currency = order?.currency || 'BDT';
  const value = Number(order?.total || 0);
  const transactionId =
    order?.paymentDetails?.trxID ||
    order?.paymentDetails?.transactionId ||
    order?.orderNumber ||
    order?.id ||
    '';

  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: 'thank_you_page_view',
    order_id: order?.id || '',
    order_number: order?.orderNumber || '',
    trx_id: transactionId,
    payment_method: order?.paymentMethod || '',
    payment_status: order?.paymentStatus || '',
    value,
    currency,
    shipping: Number(order?.shippingMethod?.cost || 0),
    coupon: order?.couponCode || '',
    items_count: (order?.items || []).reduce((sum, i) => sum + i.quantity, 0),
    items: (order?.items || []).map((item) => ({
      item_id: item.productId,
      item_name: item.name,
      price: item.price,
      quantity: item.quantity,
    })),
  });

  if (typeof window.gtag === 'function') {
    window.gtag('event', 'thank_you_page_view', {
      transaction_id: transactionId,
      value,
      currency,
      payment_method: order?.paymentMethod || '',
    });
  }

  if (typeof window.fbq === 'function') {
    window.fbq('trackCustom', 'ThankYouPage', {
      order_id: order?.orderNumber || order?.id || '',
      trx_id: transactionId,
      value,
      currency,
      content_ids: (order?.items || []).map((i) => i.productId),
    });
  }

  if (window.ttq && typeof window.ttq.track === 'function') {
    window.ttq.track('PlaceAnOrder', {
      contents: (order?.items || []).map((i) => ({
        content_id: i.productId,
        content_name: i.name,
        quantity: i.quantity,
        price: i.price,
      })),
      value,
      currency,
    });
  }
}
