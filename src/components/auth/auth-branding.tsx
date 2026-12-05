"use client";

import React, { createContext, useContext } from "react";
import Image from "next/image";
import Link from "next/link";

interface AuthBrandingValue {
  logoUrl: string;
  storeName: string;
}

const AuthBrandingContext = createContext<AuthBrandingValue>({
  logoUrl: "/logo.png",
  storeName: "eMotionView",
});

export function AuthBrandingProvider({
  initialLogo,
  initialStoreName,
  children,
}: {
  initialLogo?: string;
  initialStoreName?: string;
  children: React.ReactNode;
}) {
  const displayLogo =
    initialLogo && !initialLogo.includes("placehold.co")
      ? initialLogo
      : "/logo.png";
  const storeName = initialStoreName?.trim() || "eMotionView";

  return (
    <AuthBrandingContext.Provider value={{ logoUrl: displayLogo, storeName }}>
      {children}
    </AuthBrandingContext.Provider>
  );
}

export function useAuthBranding() {
  return useContext(AuthBrandingContext);
}

export function AuthStoreLogo() {
  const { logoUrl, storeName } = useAuthBranding();

  return (
    <Link
      href="/"
      className="mx-auto mb-3 inline-flex items-center justify-center rounded-xl px-2 py-1 dark:bg-white/95 dark:px-3 dark:py-1.5 transition-opacity hover:opacity-90"
      aria-label={`${storeName} Home`}
    >
      <Image
        src={logoUrl}
        alt={`${storeName} Logo`}
        width={180}
        height={54}
        priority
        className="h-11 sm:h-12 w-auto max-w-[200px] object-contain"
      />
    </Link>
  );
}
