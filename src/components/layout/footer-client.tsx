"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Facebook,
  Instagram,
  Youtube,
  Linkedin,
  Phone,
  Mail,
  MapPin,
  Users,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import type { FooterSettings } from "@/lib/placeholder-data";
import { buildWhatsappHref } from "@/lib/whatsapp-utils";
import { WhatsappIcon } from "@/components/icons/whatsapp-icon";

function getMembershipBadgeImage(member: { id: string; image?: string; name?: string }): string | null {
  if (member.image && !member.image.includes("placehold.co")) {
    return member.image;
  }
  const idOrName = (member.id + " " + (member.name || "")).toLowerCase();
  if (idOrName.includes("basis")) {
    return "/images/badges/basis.svg";
  }
  if (idOrName.includes("ecab") || idOrName.includes("e-cab")) {
    return "/images/badges/ecab.svg";
  }
  return null;
}

function getSecurityBadgeImage(badge: { id: string; image?: string; name?: string }): string | null {
  if (badge.image && !badge.image.includes("placehold.co")) {
    return badge.image;
  }
  const idOrName = (badge.id + " " + (badge.name || "")).toLowerCase();
  if (idOrName.includes("ssl")) {
    return "/images/badges/ssl-secure.svg";
  }
  if (idOrName.includes("dmca")) {
    return "/images/badges/dmca-protected.svg";
  }
  return null;
}

interface FooterClientProps {
  initialFooterSettings: FooterSettings | null;
  initialSecondaryMenu: any[] | null;
}

export function FooterClient({
  initialFooterSettings,
  initialSecondaryMenu,
}: FooterClientProps) {
  const pathname = usePathname();
  const isStandaloneInvoice = Boolean(pathname?.startsWith("/invoice"));
  const [footerSettings, setFooterSettings] = useState<FooterSettings | null>(
    initialFooterSettings
  );
  const [secondaryMenu, setSecondaryMenu] = useState<any[] | null>(
    initialSecondaryMenu
  );
  const [isLoading, setIsLoading] = useState<boolean>(!initialFooterSettings);

  useEffect(() => {
    if (initialFooterSettings) {
      setFooterSettings(initialFooterSettings);
      setSecondaryMenu(initialSecondaryMenu);
      setIsLoading(false);
      return;
    }

    let active = true;
    setIsLoading(true);
    fetch("/api/data/public_content?id=homepage", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.footer) {
          setFooterSettings(data.footer as FooterSettings);
        }
        if (Array.isArray(data?.secondaryMenu)) {
          setSecondaryMenu(data.secondaryMenu);
        } else if (Array.isArray(data?.footer?.secondaryMenu)) {
          setSecondaryMenu(data.footer.secondaryMenu);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [initialFooterSettings, initialSecondaryMenu]);

  if (isStandaloneInvoice) {
    return null;
  }

  if (isLoading) {
    return (
      <footer className="border-t border-gray-800 selection:bg-amber-400 selection:text-slate-950">
        <div className="bg-[#1e2128] text-gray-300">
          <div className="footer-inner container mx-auto px-4 pt-12 md:pt-14 pb-[104px] md:pb-6">
            <div className="grid grid-cols-2 lg:grid-cols-12 gap-x-4 gap-y-8 sm:gap-8 lg:gap-10 mb-10">
              <div className="space-y-4 col-span-2 md:col-span-1 lg:col-span-4">
                <div className="flex items-center gap-2.5">
                  <Skeleton className="h-10 w-10 rounded-md bg-white/10" />
                  <Skeleton className="h-7 w-36 rounded bg-white/10" />
                </div>
                <Skeleton className="h-4 w-full max-w-sm bg-white/10" />
                <Skeleton className="h-4 w-5/6 max-w-sm bg-white/10" />
                <div className="flex gap-3 pt-2">
                  <Skeleton className="h-10 w-[135px] rounded bg-white/10" />
                  <Skeleton className="h-10 w-[135px] rounded bg-white/10" />
                </div>
              </div>
              <div className="space-y-3 col-span-1 lg:col-span-2">
                <Skeleton className="h-4 w-20 bg-white/10" />
                {[1, 2, 3, 4, 5].map((i) => (
                  <Skeleton key={i} className="h-3.5 w-28 bg-white/10" />
                ))}
              </div>
              <div className="space-y-3 col-span-1 lg:col-span-2">
                <Skeleton className="h-4 w-20 bg-white/10" />
                {[1, 2, 3, 4, 5].map((i) => (
                  <Skeleton key={i} className="h-3.5 w-28 bg-white/10" />
                ))}
              </div>
              <div className="space-y-3 col-span-2 md:col-span-1 lg:col-span-4">
                <Skeleton className="h-4 w-24 bg-white/10" />
                <Skeleton className="h-10 w-full bg-white/10" />
                <Skeleton className="h-10 w-full bg-white/10" />
                <Skeleton className="h-4 w-48 bg-white/10" />
              </div>
            </div>
            <div className="border-t border-gray-700/80 pt-6 flex justify-between items-center">
              <Skeleton className="h-4 w-64 bg-white/10" />
              <Skeleton className="h-6 w-32 bg-white/10" />
            </div>
          </div>
        </div>
      </footer>
    );
  }

  if (!footerSettings) {
    return null;
  }

  const storeName = footerSettings.storeName || "";
  const showStoreName = footerSettings.showStoreName !== false && Boolean(storeName);
  const currentYear = new Date().getFullYear();

  let displayCopyright = (footerSettings.copyrightText || "")
    .replace(/\{year\}/gi, String(currentYear))
    .replace(/\{storeName\}/gi, storeName || "Store")
    .replace(/All Rights Reserved by .*$/i, "All Rights Reserved.")
    .trim();

  if (displayCopyright) {
    displayCopyright = displayCopyright.replace(/[\s.]+$/, "") + ".";
  }

  const companyLinks: Array<{ label: string; href: string; target?: string; id?: string }> =
    Array.isArray(footerSettings.companyLinks)
      ? footerSettings.companyLinks
      : secondaryMenu && Array.isArray(secondaryMenu) && secondaryMenu.length > 0
      ? secondaryMenu.filter((m: any) => m.isEnabled !== false)
      : [];

  const supportLinks: Array<{ label: string; href: string; target?: string; id?: string }> =
    (footerSettings as any).supportLinks &&
    Array.isArray((footerSettings as any).supportLinks) &&
    (footerSettings as any).supportLinks.length > 0
      ? (footerSettings as any).supportLinks
      : [];

  const headOfficeAddress = footerSettings.contact?.address?.trim() || "";
  const serviceCenterAddress = footerSettings.contact?.serviceCenter?.trim() || "";
  const contactPhone = footerSettings.contact?.phone?.trim() || "";
  const contactPhoneLabel = footerSettings.contact?.phoneLabel?.trim() || contactPhone;
  const contactEmail = footerSettings.contact?.email?.trim() || "";
  const contactWhatsapp = footerSettings.contact?.whatsapp?.trim() || "";
  const contactWhatsappLabel = footerSettings.contact?.whatsappLabel?.trim() || "WhatsApp Support";
  const contactWhatsappHref = buildWhatsappHref(contactWhatsapp);

  return (
    <footer className="border-t border-gray-800 selection:bg-amber-400 selection:text-slate-950">
      <div className="bg-[#1e2128] text-gray-300">
        <div className="footer-inner container mx-auto px-4 pt-12 md:pt-14 pb-[104px] md:pb-6">
          <div className="grid grid-cols-2 lg:grid-cols-12 gap-x-4 gap-y-8 sm:gap-8 lg:gap-10 mb-10">
            {/* Column 1: Store Bio, Apps, Social Icons, and Member Of */}
            <div className="space-y-4 col-span-2 md:col-span-1 lg:col-span-4">
              {(footerSettings.logo || showStoreName) && (
                <Link href="/" className="flex items-center gap-2 mb-4 group">
                  {footerSettings.logo && (
                    <Image
                      src={footerSettings.logo}
                      alt={`${storeName || "Store"} Logo`}
                      width={40}
                      height={40}
                      style={{ width: "auto", height: "40px" }}
                      className="bg-white rounded-md p-1 shrink-0 object-contain"
                      data-ai-hint="logo globe white"
                    />
                  )}
                  {showStoreName && (
                    <span className="font-bold font-headline text-2xl text-white group-hover:text-amber-500 transition-colors">
                      {storeName}
                    </span>
                  )}
                </Link>
              )}

              {footerSettings.description && (
                <p className="text-sm max-w-sm text-gray-300/90 leading-relaxed">
                  {footerSettings.description}
                </p>
              )}

              {/* App store download buttons */}
              {((footerSettings.appStore?.enabled !== false && footerSettings.appStore?.image) ||
                (footerSettings.googlePlay?.enabled !== false && footerSettings.googlePlay?.image)) && (
                <div className="flex flex-wrap gap-3 pt-2">
                  {footerSettings.appStore?.enabled !== false && footerSettings.appStore?.image && (
                    <Link
                      href={footerSettings.appStore.link || "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block"
                    >
                      <div className="relative h-10 w-[135px]">
                        <Image
                          src={footerSettings.appStore.image}
                          alt="Download on the App Store"
                          fill
                          sizes="135px"
                          className="object-contain object-left"
                          data-ai-hint="app store badge"
                        />
                      </div>
                    </Link>
                  )}
                  {footerSettings.googlePlay?.enabled !== false && footerSettings.googlePlay?.image && (
                    <Link
                      href={footerSettings.googlePlay.link || "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block"
                    >
                      <div className="relative h-10 w-[135px]">
                        <Image
                          src={footerSettings.googlePlay.image}
                          alt="Get it on Google Play"
                          fill
                          sizes="135px"
                          className="object-contain object-left"
                          data-ai-hint="google play badge"
                        />
                      </div>
                    </Link>
                  )}
                </div>
              )}

              {/* Social Media Icons */}
              <div className="flex flex-wrap items-center gap-2.5 pt-3">
                {footerSettings.socialLinks?.facebook && (
                  <Link
                    href={footerSettings.socialLinks.facebook}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Facebook"
                    className="w-9 h-9 rounded-full border border-gray-600/80 bg-neutral-900/40 hover:border-amber-500 hover:text-amber-500 hover:bg-amber-500/10 flex items-center justify-center text-gray-300 transition-all shadow-xs"
                  >
                    <Facebook className="h-4 w-4" />
                  </Link>
                )}

                {footerSettings.socialLinks?.twitter && (
                  <Link
                    href={footerSettings.socialLinks.twitter}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="X (Twitter)"
                    className="w-9 h-9 rounded-full border border-gray-600/80 bg-neutral-900/40 hover:border-amber-500 hover:text-amber-500 hover:bg-amber-500/10 flex items-center justify-center text-gray-300 transition-all shadow-xs"
                  >
                    <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24">
                      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                    </svg>
                  </Link>
                )}

                {footerSettings.socialLinks?.instagram && (
                  <Link
                    href={footerSettings.socialLinks.instagram}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Instagram"
                    className="w-9 h-9 rounded-full border border-gray-600/80 bg-neutral-900/40 hover:border-amber-500 hover:text-amber-500 hover:bg-amber-500/10 flex items-center justify-center text-gray-300 transition-all shadow-xs"
                  >
                    <Instagram className="h-4 w-4" />
                  </Link>
                )}

                {footerSettings.socialLinks?.linkedin && (
                  <Link
                    href={footerSettings.socialLinks.linkedin}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="LinkedIn"
                    className="w-9 h-9 rounded-full border border-gray-600/80 bg-neutral-900/40 hover:border-amber-500 hover:text-amber-500 hover:bg-amber-500/10 flex items-center justify-center text-gray-300 transition-all shadow-xs"
                  >
                    <Linkedin className="h-4 w-4" />
                  </Link>
                )}

                {footerSettings.socialLinks?.tiktok && (
                  <Link
                    href={footerSettings.socialLinks.tiktok}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="TikTok"
                    className="w-9 h-9 rounded-full border border-gray-600/80 bg-neutral-900/40 hover:border-amber-500 hover:text-amber-500 hover:bg-amber-500/10 flex items-center justify-center text-gray-300 transition-all shadow-xs"
                  >
                    <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24">
                      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298-.002.595.042.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66a6.34 6.34 0 0 0 10.81 4.47V13a8.27 8.27 0 0 0 5.78 2.29V11.8a4.83 4.83 0 0 1-3.77-4.25V6.69z" />
                    </svg>
                  </Link>
                )}

                {footerSettings.socialLinks?.youtube && (
                  <Link
                    href={footerSettings.socialLinks.youtube}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="YouTube"
                    className="w-9 h-9 rounded-full border border-gray-600/80 bg-neutral-900/40 hover:border-amber-500 hover:text-amber-500 hover:bg-amber-500/10 flex items-center justify-center text-gray-300 transition-all shadow-xs"
                  >
                    <Youtube className="h-4 w-4" />
                  </Link>
                )}
              </div>

              {/* Member Of */}
              {footerSettings.membershipsEnabled &&
                footerSettings.memberships &&
                footerSettings.memberships.length > 0 && (
                  <div className="pt-4 space-y-2.5">
                    <h5 className="font-headline font-bold text-xs text-white tracking-widest uppercase">
                      MEMBER OF
                    </h5>
                    <div className="flex flex-wrap gap-2.5 items-center">
                      {footerSettings.memberships
                        .map((member) => ({
                          ...member,
                          resolvedImage: getMembershipBadgeImage(member),
                        }))
                        .filter((m) => m.resolvedImage)
                        .map((member) => (
                          <Link
                            key={member.id}
                            href={member.link && member.link !== "#" ? member.link : "#"}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:opacity-90 transition-opacity"
                          >
                            <Image
                              src={member.resolvedImage!}
                              alt={member.name}
                              width={100}
                              height={36}
                              className="h-8 w-auto object-contain rounded border border-gray-700/60 bg-neutral-900/50 p-1"
                              data-ai-hint="membership badge"
                            />
                          </Link>
                        ))}
                    </div>
                  </div>
                )}
            </div>

            {/* Column 2: COMPANY */}
            {companyLinks.length > 0 && (
              <div className="space-y-4 col-span-1 lg:col-span-2">
                <h4 className="font-headline font-bold text-sm tracking-wider uppercase text-amber-500">
                  COMPANY
                </h4>
                <ul className="space-y-2 text-sm">
                  {companyLinks.map((link) => (
                    <li key={link.id || link.label}>
                      <Link
                        href={link.href}
                        target={link.target || "_self"}
                        className="text-gray-400 hover:text-white transition-colors"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Column 3: SUPPORT */}
            {supportLinks.length > 0 && (
              <div className="space-y-4 col-span-1 lg:col-span-2">
                <h4 className="font-headline font-bold text-sm tracking-wider uppercase text-amber-500">
                  SUPPORT
                </h4>
                <ul className="space-y-2 text-sm">
                  {supportLinks.map((link: any, idx: number) => (
                    <li key={link.id || link.label || idx}>
                      <Link
                        href={link.href}
                        target={link.target || "_self"}
                        className="text-gray-400 hover:text-white transition-colors"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Column 4: REACH US */}
            {(headOfficeAddress || serviceCenterAddress || contactPhone || contactEmail || contactWhatsappHref) && (
              <div className="space-y-4 col-span-2 md:col-span-1 lg:col-span-4">
                <h4 className="font-headline font-bold text-sm tracking-wider uppercase text-amber-500">
                  REACH US
                </h4>
                <ul className="space-y-4 text-sm">
                  {headOfficeAddress && (
                    <li className="flex gap-3 items-start">
                      <MapPin className="h-5 w-5 text-amber-500 mt-0.5 shrink-0" />
                      <div className="space-y-0.5">
                        <span className="font-bold text-white text-xs block">Head Office</span>
                        <span className="text-gray-400 text-xs leading-relaxed block">
                          {headOfficeAddress}
                        </span>
                      </div>
                    </li>
                  )}

                  {serviceCenterAddress && (
                    <li className="flex gap-3 items-start">
                      <Users className="h-5 w-5 text-amber-500 mt-0.5 shrink-0" />
                      <div className="space-y-0.5">
                        <span className="font-bold text-white text-xs block">Service Center</span>
                        <span className="text-gray-400 text-xs leading-relaxed block">
                          {serviceCenterAddress}
                        </span>
                      </div>
                    </li>
                  )}

                  {(contactPhone || contactWhatsappHref) && (
                    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
                      {contactPhone && (
                        <div className="flex items-center gap-2">
                          <Phone className="h-4 w-4 text-amber-500 shrink-0" />
                          <a
                            href={`tel:${contactPhone}`}
                            className="text-gray-300 hover:text-white text-xs font-semibold transition-colors"
                          >
                            {contactPhoneLabel}
                          </a>
                        </div>
                      )}
                      {contactWhatsappHref && (
                        <div className="flex items-center gap-2">
                          <WhatsappIcon className="h-4 w-4 text-emerald-400 shrink-0" />
                          <a
                            href={contactWhatsappHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-emerald-300 hover:text-emerald-200 text-xs font-semibold transition-colors"
                          >
                            {contactWhatsappLabel}
                          </a>
                        </div>
                      )}
                    </li>
                  )}

                  {contactEmail && (
                    <li className="flex items-center gap-2">
                      <Mail className="h-4 w-4 text-amber-500 shrink-0" />
                      <a
                        href={`mailto:${contactEmail}`}
                        className="text-gray-300 hover:text-white text-xs truncate max-w-[240px] transition-colors"
                      >
                        {contactEmail}
                      </a>
                    </li>
                  )}
                </ul>
              </div>
            )}
          </div>

          {/* Payment Methods Banner */}
          {footerSettings.paymentMethodsImage && (
            <div className="border-t border-gray-700/80 pt-6">
              <div className="w-full flex justify-center">
                <div className="w-full max-w-5xl">
                  <Image
                    src={footerSettings.paymentMethodsImage}
                    alt="Payment Methods"
                    width={1180}
                    height={139}
                    className="w-full h-auto object-contain"
                    data-ai-hint="payment methods"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Copyright & Security Badges */}
          {(displayCopyright || (footerSettings.securityBadges && footerSettings.securityBadges.length > 0)) && (
            <div className="border-t border-gray-700/80 mt-6 pt-6 flex flex-col md:flex-row items-center justify-between gap-4 text-center">
              {displayCopyright && <p className="text-sm text-gray-400">{displayCopyright}</p>}
              <div className="flex gap-3 items-center flex-wrap justify-center">
                {footerSettings.securityBadges
                  ?.map((badge) => ({ ...badge, resolvedImage: getSecurityBadgeImage(badge) }))
                  .filter((b) => b.resolvedImage)
                  .map((badge) => (
                    <Image
                      key={badge.id}
                      src={badge.resolvedImage!}
                      alt={badge.name}
                      width={121}
                      height={24}
                      className="h-6 w-auto object-contain rounded"
                      data-ai-hint="security badge"
                    />
                  ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </footer>
  );
}
