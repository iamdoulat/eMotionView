"use client";

import { useState, useEffect, useCallback } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import type { Product } from '@/lib/placeholder-data';
import { getAuthHeaders } from '@/lib/client-auth';
import { useToast } from './use-toast';
import { trackAddToWishlist } from '@/lib/tracking';

interface SharedWishlistState {
  uid: string | null;
  productIds: string[];
  items: Product[];
  isInitialized: boolean;
  isLoading: boolean;
}

let sharedState: SharedWishlistState = {
  uid: null,
  productIds: [],
  items: [],
  isInitialized: false,
  isLoading: true,
};

const listeners = new Set<(state: SharedWishlistState) => void>();
let authListenerAttached = false;
let currentAuthUser: User | null = null;
let inflightLoadPromise: Promise<void> | null = null;

function publishState(patch: Partial<SharedWishlistState>) {
  sharedState = { ...sharedState, ...patch };
  listeners.forEach((cb) => cb(sharedState));
}

async function fetchWishlistProductsByIds(ids: string[]): Promise<Product[]> {
  if (ids.length === 0) return [];
  const uniqueIds = Array.from(new Set(ids.filter(Boolean))).slice(0, 50);
  if (uniqueIds.length === 0) return [];

  const byIdMap = new Map<string, Product>();

  const queryByField = async (field: '_id' | 'id', values: string[]) => {
    const filters = encodeURIComponent(JSON.stringify([{ field, op: 'in', value: values }]));
    const res = await fetch(`/api/data/products?filters=${filters}&limit=${values.length}`);
    if (!res.ok) return [] as Array<Product & { _id?: string }>;
    const rows = await res.json();
    return Array.isArray(rows) ? rows : [];
  };

  const primaryMatches = await queryByField('_id', uniqueIds);
  for (const p of primaryMatches) {
    const normalizedId = String(p.id || p._id || '');
    if (normalizedId) {
      byIdMap.set(normalizedId, { ...p, id: normalizedId });
    }
  }

  // Fallback for products whose custom string `id` differs from Mongo `_id`
  const missingIds = uniqueIds.filter((id) => !byIdMap.has(id));
  if (missingIds.length > 0) {
    const fallbackMatches = await queryByField('id', missingIds);
    for (const p of fallbackMatches) {
      const normalizedId = String(p.id || p._id || '');
      if (normalizedId) {
        byIdMap.set(normalizedId, { ...p, id: normalizedId });
      }
    }
  }

  return uniqueIds
    .map((id) => byIdMap.get(id))
    .filter((item): item is Product => Boolean(item));
}

async function loadSharedWishlist(user: User, force = false): Promise<void> {
  if (!force && inflightLoadPromise && sharedState.uid === user.uid) {
    return inflightLoadPromise;
  }

  const run = (async () => {
    publishState({ uid: user.uid, isLoading: true });
    try {
      let headers = await getAuthHeaders();
      let res = await fetch(`/api/data/wishlists/${encodeURIComponent(user.uid)}`, { headers });

      // Handle transient unready ID token immediately after login
      if (res.status === 401) {
        try {
          const freshToken = await user.getIdToken(true);
          headers = {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${freshToken}`,
          };
          res = await fetch(`/api/data/wishlists/${encodeURIComponent(user.uid)}`, { headers });
        } catch {}
      }

      let productIds: string[] = [];
      if (res.ok) {
        const data = await res.json();
        productIds = Array.isArray(data?.productIds)
          ? data.productIds.filter((id: unknown): id is string => typeof id === 'string' && id.trim().length > 0)
          : [];
      } else if (res.status === 404) {
        await fetch('/api/data/wishlists', {
          method: 'POST',
          headers,
          body: JSON.stringify({ _id: user.uid, productIds: [] }),
        }).catch(() => undefined);
        productIds = [];
      } else {
        throw new Error(`Wishlist request returned ${res.status}`);
      }

      const items = await fetchWishlistProductsByIds(productIds);
      if (currentAuthUser?.uid === user.uid) {
        publishState({
          uid: user.uid,
          productIds,
          items,
          isLoading: false,
          isInitialized: true,
        });
      }
    } catch (error) {
      console.warn('Wishlist sync warning:', error);
      if (currentAuthUser?.uid === user.uid) {
        publishState({
          uid: user.uid,
          isLoading: false,
          isInitialized: true,
        });
      }
    } finally {
      inflightLoadPromise = null;
    }
  })();

  inflightLoadPromise = run;
  return run;
}

function ensureAuthSubscription() {
  if (authListenerAttached || typeof window === 'undefined') return;
  authListenerAttached = true;

  onAuthStateChanged(auth, (currentUser) => {
    currentAuthUser = currentUser;
    if (!currentUser) {
      inflightLoadPromise = null;
      publishState({
        uid: null,
        productIds: [],
        items: [],
        isLoading: false,
        isInitialized: true,
      });
      return;
    }

    if (sharedState.uid !== currentUser.uid || !sharedState.isInitialized) {
      void loadSharedWishlist(currentUser);
    }
  });
}

export function useWishlist() {
  const [state, setState] = useState<SharedWishlistState>(sharedState);
  const { toast } = useToast();

  useEffect(() => {
    ensureAuthSubscription();
    listeners.add(setState);
    setState(sharedState);
    return () => {
      listeners.delete(setState);
    };
  }, []);

  const addToWishlist = useCallback(
    async (product: Product) => {
      const user = currentAuthUser;
      if (!user) {
        toast({
          variant: 'destructive',
          title: 'Not Logged In',
          description: 'You need to be logged in to add items to your wishlist.',
        });
        return;
      }

      const productId = String(product.id || '');
      if (!productId || sharedState.productIds.includes(productId)) return;

      const newIds = [...sharedState.productIds, productId];
      const nextItems = sharedState.items.some((i) => i.id === productId)
        ? sharedState.items
        : [...sharedState.items, product];

      try {
        const headers = await getAuthHeaders();
        const res = await fetch(`/api/data/wishlists/${encodeURIComponent(user.uid)}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({ productIds: newIds }),
        });
        if (!res.ok) throw new Error('Failed to update wishlist');

        publishState({ productIds: newIds, items: nextItems });
        trackAddToWishlist(product);
        toast({
          title: 'Added to Wishlist',
          description: product.name,
        });
      } catch (error) {
        console.error('Error adding to wishlist:', error);
        toast({
          variant: 'destructive',
          title: 'Error',
          description: 'Could not add item to wishlist.',
        });
      }
    },
    [toast]
  );

  const removeFromWishlist = useCallback(
    async (productId: string) => {
      const user = currentAuthUser;
      if (!user) {
        toast({
          variant: 'destructive',
          title: 'Not Logged In',
          description: 'You need to be logged in to modify your wishlist.',
        });
        return;
      }

      const removedProduct = sharedState.items.find((item) => item.id === productId);
      const newIds = sharedState.productIds.filter((id) => id !== productId);
      const nextItems = sharedState.items.filter((item) => item.id !== productId);

      try {
        const headers = await getAuthHeaders();
        const res = await fetch(`/api/data/wishlists/${encodeURIComponent(user.uid)}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({ productIds: newIds }),
        });
        if (!res.ok) throw new Error('Failed to update wishlist');

        publishState({ productIds: newIds, items: nextItems });
        if (removedProduct) {
          toast({
            title: 'Removed from Wishlist',
            description: removedProduct.name,
          });
        }
      } catch (error) {
        console.error('Error removing from wishlist:', error);
        toast({
          variant: 'destructive',
          title: 'Error',
          description: 'Could not remove item from wishlist.',
        });
      }
    },
    [toast]
  );

  const isInWishlist = useCallback(
    (productId: string) => state.productIds.includes(productId),
    [state.productIds]
  );

  return {
    wishlistItems: state.items,
    addToWishlist,
    removeFromWishlist,
    isInWishlist,
    isInitialized: state.isInitialized,
    isLoading: state.isLoading,
  };
}
