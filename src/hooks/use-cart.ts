"use client";

import { useState, useEffect, useCallback, useRef } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { getAuthHeaders } from '@/lib/db';
import type { Product } from '@/lib/placeholder-data';
import { trackAddToCart, trackRemoveFromCart } from '@/lib/tracking';

export interface CartItem extends Product {
  quantity: number;
}

const getCartFromStorage = (): CartItem[] => {
  if (typeof window === 'undefined') {
    return [];
  }
  try {
    const cartJson = localStorage.getItem('cart');
    return cartJson ? JSON.parse(cartJson) : [];
  } catch (error) {
    console.error("Failed to parse cart from localStorage", error);
    return [];
  }
};

const saveCartToStorage = (cart: CartItem[]) => {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    localStorage.setItem('cart', JSON.stringify(cart));
    window.dispatchEvent(new Event('storage'));
  } catch (error) {
    console.error("Failed to save cart to localStorage", error);
  }
};

async function pushCartToServer(items: CartItem[]): Promise<void> {
  try {
    if (!auth.currentUser) return;
    const headers = await getAuthHeaders();
    const payload = items.map((item) => ({
      productId: item.id || (item as any)._id || '',
      name: item.name,
      image: Array.isArray(item.images) && item.images[0] ? item.images[0] : '',
      price: item.price,
      quantity: item.quantity,
      permalink: item.permalink,
    }));

    await fetch('/api/cart', {
      method: payload.length === 0 ? 'DELETE' : 'POST',
      headers: {
        ...headers,
        ...(payload.length > 0 ? { 'Content-Type': 'application/json' } : {}),
      },
      body: payload.length === 0 ? undefined : JSON.stringify({ items: payload }),
    });
  } catch {
    // Silent fallback — localStorage cart stays authoritative on the client
  }
}

export function useCart() {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isInitialized, setIsInitialized] = useState(false);
  const authUserRef = useRef<User | null>(null);
  const isStaffOrAdminRef = useRef<boolean>(false);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleServerSync = useCallback((items: CartItem[], immediate = false) => {
    if (!authUserRef.current || isStaffOrAdminRef.current) return;
    if (syncTimerRef.current) {
      clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    if (immediate) {
      void pushCartToServer(items);
      return;
    }
    syncTimerRef.current = setTimeout(() => {
      void pushCartToServer(items);
    }, 350);
  }, []);

  useEffect(() => {
    const initialCart = getCartFromStorage();
    setCart(initialCart);
    setIsInitialized(true);

    const onStorageChange = () => {
      setCart(getCartFromStorage());
    };

    const unsubAuth = onAuthStateChanged(auth, async (currentUser) => {
      const prevUid = authUserRef.current?.uid;
      authUserRef.current = currentUser;
      if (!currentUser) {
        isStaffOrAdminRef.current = false;
        return;
      }
      if (currentUser.uid !== prevUid) {
        try {
          const token = await currentUser.getIdToken();
          const meRes = await fetch('/api/auth/me', {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (meRes.ok) {
            const meData = await meRes.json();
            const roleLower = String(meData?.role || '').toLowerCase();
            isStaffOrAdminRef.current = ['admin', 'manager', 'staff'].includes(roleLower);
          } else {
            isStaffOrAdminRef.current = false;
          }
        } catch {
          isStaffOrAdminRef.current = false;
        }
        if (isStaffOrAdminRef.current) return;
        const latest = getCartFromStorage();
        if (latest.length > 0) {
          scheduleServerSync(latest, true);
        }
      }
    });

    window.addEventListener('storage', onStorageChange);
    return () => {
      window.removeEventListener('storage', onStorageChange);
      unsubAuth();
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, [scheduleServerSync]);

  const addToCart = (product: Product, quantity: number = 1) => {
    const currentCart = getCartFromStorage();
    if (!product) return;

    const existingItemIndex = currentCart.findIndex((item) => item.id === product.id);
    let updatedCart: CartItem[];

    if (existingItemIndex > -1) {
      updatedCart = [...currentCart];
      updatedCart[existingItemIndex].quantity += quantity;
    } else {
      updatedCart = [...currentCart, { ...product, quantity }];
    }
    setCart(updatedCart);
    saveCartToStorage(updatedCart);
    scheduleServerSync(updatedCart, true);
    trackAddToCart(product, quantity);
  };

  const removeFromCart = (productId: string) => {
    const currentCart = getCartFromStorage();
    const removed = currentCart.find((item) => item.id === productId);
    const updatedCart = currentCart.filter((item) => item.id !== productId);
    setCart(updatedCart);
    saveCartToStorage(updatedCart);
    scheduleServerSync(updatedCart, true);
    if (removed) {
      trackRemoveFromCart(removed, removed.quantity || 1);
    }
  };

  const updateQuantity = (productId: string, newQuantity: number) => {
    if (newQuantity <= 0) {
      removeFromCart(productId);
      return;
    }
    const currentCart = getCartFromStorage();
    const updatedCart = currentCart.map((item) =>
      item.id === productId ? { ...item, quantity: newQuantity } : item
    );
    setCart(updatedCart);
    saveCartToStorage(updatedCart);
    scheduleServerSync(updatedCart);
  };

  const clearCart = () => {
    setCart([]);
    saveCartToStorage([]);
    scheduleServerSync([], true);
  };

  const cartCount = cart.reduce((count, item) => count + item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  return {
    cart,
    addToCart,
    removeFromCart,
    updateQuantity,
    clearCart,
    cartCount,
    subtotal,
    isInitialized,
  };
}
