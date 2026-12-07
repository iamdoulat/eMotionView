"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { getAuthHeaders } from "@/lib/client-auth";

export function useProductPurchaseStatus(productId: string) {
  const { user, isLoading: isAuthLoading } = useAuth();
  const [hasPurchased, setHasPurchased] = useState(false);
  const [isCheckingPurchase, setIsCheckingPurchase] = useState(false);

  useEffect(() => {
    let active = true;

    if (isAuthLoading) return;
    if (!user || !productId) {
      setHasPurchased(false);
      setIsCheckingPurchase(false);
      return;
    }

    const checkPurchase = async () => {
      setIsCheckingPurchase(true);
      try {
        const headers = await getAuthHeaders();
        const res = await fetch(
          `/api/products/purchase-status?productId=${encodeURIComponent(productId)}`,
          { headers, cache: "no-store" }
        );
        if (!res.ok) {
          if (active) setHasPurchased(false);
          return;
        }
        const data = await res.json();
        if (active) {
          setHasPurchased(Boolean(data?.hasPurchased));
        }
      } catch {
        if (active) setHasPurchased(false);
      } finally {
        if (active) setIsCheckingPurchase(false);
      }
    };

    checkPurchase();
    return () => {
      active = false;
    };
  }, [user, isAuthLoading, productId]);

  return {
    user,
    isAuthLoading,
    hasPurchased,
    isCheckingPurchase,
  };
}
