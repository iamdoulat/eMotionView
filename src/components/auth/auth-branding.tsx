"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";

interface AuthBrandingValue {
  logoUrl: string;
  storeName: string;
}

const AuthBrandingContext = createContext<AuthBrandingValue>({
  logoUrl: "",
  storeName: "Online Store",
});

function sanitizeStoreLogoUrl(raw?: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.includes("placehold.co")) return "";
  if (trimmed === "/logo.png" || trimmed.endsWith("/_next/image?url=%2Flogo.png")) {
    return "";
  }
  return trimmed;
}

export function AuthBrandingProvider({
  initialLogo,
  initialStoreName,
  children,
}: {
  initialLogo?: string;
  initialStoreName?: string;
  children: React.ReactNode;
}) {
  const [logoUrl, setLogoUrl] = useState<string>(() => sanitizeStoreLogoUrl(initialLogo));
  const [storeName, setStoreName] = useState<string>(
    () => initialStoreName?.trim() || "Online Store"
  );

  useEffect(() => {
    setLogoUrl((prev) => sanitizeStoreLogoUrl(initialLogo) || prev);
    if (initialStoreName?.trim()) {
      setStoreName(initialStoreName.trim());
    }
  }, [initialLogo, initialStoreName]);

  useEffect(() => {
    let active = true;
    fetch("/api/data/settings?id=general", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data || typeof data !== "object") return;
        const freshLogo = sanitizeStoreLogoUrl(data.logo || data.pwaLogo);
        if (freshLogo) {
          setLogoUrl(freshLogo);
        }
        const freshName =
          (typeof data.storeName === "string" && data.storeName.trim()) ||
          (typeof data.companyName === "string" && data.companyName.trim()) ||
          "";
        if (freshName) {
          setStoreName(freshName);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  return (
    <AuthBrandingContext.Provider value={{ logoUrl, storeName }}>
      {children}
    </AuthBrandingContext.Provider>
  );
}

export function useAuthBranding() {
  return useContext(AuthBrandingContext);
}

export function AuthStoreLogo() {
  const { logoUrl, storeName } = useAuthBranding();
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [logoUrl]);

  return (
    <Link
      href="/"
      className="mx-auto mb-3 inline-flex items-center justify-center rounded-xl px-2 py-1 dark:bg-white/95 dark:px-3 dark:py-1.5 transition-opacity hover:opacity-90"
      aria-label={`${storeName} Home`}
    >
      {logoUrl && !imgFailed ? (
        <img
          src={logoUrl}
          alt={`${storeName} Logo`}
          onError={() => setImgFailed(true)}
          className="h-11 sm:h-12 w-auto max-w-[210px] object-contain"
        />
      ) : (
        <span className="inline-flex h-11 items-center rounded-xl bg-primary/10 px-4 text-base font-bold tracking-tight text-primary">
          {storeName}
        </span>
      )}
    </Link>
  );
}
