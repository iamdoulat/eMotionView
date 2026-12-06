import Link from "next/link";
import Image from "next/image";
import {
  Facebook,
  Instagram,
  Youtube,
  Linkedin,
  Phone,
  Mail,
  MapPin,
  Users
} from "lucide-react";
import { getCachedHomepageContent } from '@/lib/public-data';
import { defaultFooterSettings, type FooterSettings } from '@/lib/placeholder-data';

function getMembershipBadgeImage(member: { id: string; image?: string; name?: string }): string | null {
  if (member.image && !member.image.includes('placehold.co')) {
    return member.image;
  }
  const idOrName = (member.id + ' ' + (member.name || '')).toLowerCase();
  if (idOrName.includes('basis')) {
    return '/images/badges/basis.svg';
  }
  if (idOrName.includes('ecab') || idOrName.includes('e-cab')) {
    return '/images/badges/ecab.svg';
  }
  return null;
}

function getSecurityBadgeImage(badge: { id: string; image?: string; name?: string }): string | null {
  if (badge.image && !badge.image.includes('placehold.co')) {
    return badge.image;
  }
  const idOrName = (badge.id + ' ' + (badge.name || '')).toLowerCase();
  if (idOrName.includes('ssl')) {
    return '/images/badges/ssl-secure.svg';
  }
  if (idOrName.includes('dmca')) {
    return '/images/badges/dmca-protected.svg';
  }
  return null;
}

const defaultSupportLinks = [
  { label: "About Us", href: "/about" },
  { label: "Corporate Sales", href: "/contact" },
  { label: "Career", href: "#" },
  { label: "Affiliate Programme", href: "#" },
  { label: "Contact Us", href: "/contact" },
  { label: "Blog", href: "#" },
  { label: "Press Releases", href: "#" },
];

export async function Footer() {
  let footerSettings: FooterSettings;
  try {
    const data = await getCachedHomepageContent();
    if (data?.footer) {
      footerSettings = {
        ...defaultFooterSettings,
        ...data.footer,
        secondaryMenu: data.secondaryMenu || data.footer.secondaryMenu
      };
    } else {
      footerSettings = {
        ...defaultFooterSettings,
        secondaryMenu: data?.secondaryMenu
      };
    }
  } catch (error) {
    console.warn("Could not load footer settings, falling back to default.", error);
    footerSettings = defaultFooterSettings;
  }

  const storeName = footerSettings.storeName || defaultFooterSettings.storeName || "eMotionView";
  const showStoreName = footerSettings.showStoreName !== false;

  const currentYear = new Date().getFullYear();
  let displayCopyright = (footerSettings.copyrightText || `© {year} {storeName}. All Rights Reserved.`)
    .replace(/\{year\}/gi, String(currentYear))
    .replace(/\{storeName\}/gi, storeName)
    .replace(/All Rights Reserved by .*$/i, 'All Rights Reserved.')
    .trim();

  // Clean up any trailing space or multiple dots so it ends cleanly with a single '.'
  displayCopyright = displayCopyright.replace(/[\s.]+$/, '') + '.';

  // Secondary Menu (Footer Company Column)
  const secondaryMenu = (footerSettings as any).secondaryMenu;
  const companyLinks: Array<{ label: string; href: string; target?: string; id?: string }> =
    (secondaryMenu && Array.isArray(secondaryMenu) && secondaryMenu.length > 0)
      ? secondaryMenu.filter((m: any) => m.isEnabled !== false)
      : (footerSettings.companyLinks || defaultFooterSettings.companyLinks);

  const supportLinks = (footerSettings as any).supportLinks && Array.isArray((footerSettings as any).supportLinks) && (footerSettings as any).supportLinks.length > 0
    ? (footerSettings as any).supportLinks
    : defaultSupportLinks;

  const serviceCenterAddress =
    footerSettings.contact?.serviceCenter !== undefined
      ? footerSettings.contact.serviceCenter
      : defaultFooterSettings.contact.serviceCenter;

  return (
    <footer className="border-t border-gray-800 selection:bg-amber-400 selection:text-slate-950">
      <div className="bg-[#1e2128] text-gray-300">
        <div className="footer-inner container mx-auto px-4 pt-12 md:pt-14 pb-[104px] md:pb-6">

          {/* Main 4-Column Footer Grid matching target design */}
          <div className="grid grid-cols-2 lg:grid-cols-12 gap-x-4 gap-y-8 sm:gap-8 lg:gap-10 mb-10">

            {/* Column 1: Store Bio, Apps, Social Icons with round border, and Member Of */}
            <div className="space-y-4 col-span-2 md:col-span-1 lg:col-span-4">
              <Link href="/" className="flex items-center gap-2 mb-4 group">
                <Image
                  src={footerSettings.logo || defaultFooterSettings.logo}
                  alt={`${storeName} Logo`}
                  width={40}
                  height={40}
                  style={{ width: 'auto', height: '40px' }}
                  className="bg-white rounded-md p-1 shrink-0 object-contain"
                  data-ai-hint="logo globe white"
                />
                {showStoreName && (
                  <span className="font-bold font-headline text-2xl text-white group-hover:text-amber-500 transition-colors">
                    {storeName}
                  </span>
                )}
              </Link>
              <p className="text-sm max-w-sm text-gray-300/90 leading-relaxed">
                {footerSettings.description}
              </p>

              {/* App store download buttons */}
              {(footerSettings.appStore?.enabled !== false || footerSettings.googlePlay?.enabled !== false) && (
                <div className="flex flex-wrap gap-3 pt-2">
                  {footerSettings.appStore?.enabled !== false && footerSettings.appStore?.image && (
                    <Link href={footerSettings.appStore.link || '#'} target="_blank" rel="noopener noreferrer" className="inline-block">
                      <div className="relative h-10 w-[135px]">
                        <Image
                          src={footerSettings.appStore.image || defaultFooterSettings.appStore.image}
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
                    <Link href={footerSettings.googlePlay.link || '#'} target="_blank" rel="noopener noreferrer" className="inline-block">
                      <div className="relative h-10 w-[135px]">
                        <Image
                          src={footerSettings.googlePlay.image || defaultFooterSettings.googlePlay.image}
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

              {/* Social Media Icons with Round Border */}
              <div className="flex flex-wrap items-center gap-2.5 pt-3">
                {/* Facebook */}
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

                {/* X / Twitter */}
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

                {/* Instagram */}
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

                {/* LinkedIn */}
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

                {/* TikTok */}
                <Link
                  href={footerSettings.socialLinks?.tiktok || "https://tiktok.com"}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="TikTok"
                  className="w-9 h-9 rounded-full border border-gray-600/80 bg-neutral-900/40 hover:border-amber-500 hover:text-amber-500 hover:bg-amber-500/10 flex items-center justify-center text-gray-300 transition-all shadow-xs"
                >
                  <svg className="h-3.5 w-3.5 fill-current" viewBox="0 0 24 24">
                    <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298-.002.595.042.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66a6.34 6.34 0 0 0 10.81 4.47V13a8.27 8.27 0 0 0 5.78 2.29V11.8a4.83 4.83 0 0 1-3.77-4.25V6.69z" />
                  </svg>
                </Link>

                {/* YouTube */}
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

              {/* Member Of (Only displayed when membershipsEnabled is true - by default Disabled) */}
              {footerSettings.membershipsEnabled && footerSettings.memberships && footerSettings.memberships.length > 0 && (
                <div className="pt-4 space-y-2.5">
                  <h5 className="font-headline font-bold text-xs text-white tracking-widest uppercase">
                    MEMBER OF
                  </h5>
                  <div className="flex flex-wrap gap-2.5 items-center">
                    {footerSettings.memberships
                      .map(member => ({ ...member, resolvedImage: getMembershipBadgeImage(member) }))
                      .filter(m => m.resolvedImage)
                      .map(member => (
                        <Link
                          key={member.id}
                          href={member.link && member.link !== '#' ? member.link : '#'}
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
            <div className="space-y-4 col-span-1 lg:col-span-2">
              <h4 className="font-headline font-bold text-sm tracking-wider uppercase text-amber-500">
                COMPANY
              </h4>
              <ul className="space-y-2 text-sm">
                {companyLinks.map(link => (
                  <li key={link.id || link.label}>
                    <Link href={link.href} target={link.target || '_self'} className="text-gray-400 hover:text-white transition-colors">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* Column 3: SUPPORT */}
            <div className="space-y-4 col-span-1 lg:col-span-2">
              <h4 className="font-headline font-bold text-sm tracking-wider uppercase text-amber-500">
                SUPPORT
              </h4>
              <ul className="space-y-2 text-sm">
                {supportLinks.map((link: any, idx: number) => (
                  <li key={link.id || link.label || idx}>
                    <Link href={link.href} target={link.target || '_self'} className="text-gray-400 hover:text-white transition-colors">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            {/* Column 4: REACH US with amber/orange icons */}
            <div className="space-y-4 col-span-2 md:col-span-1 lg:col-span-4">
              <h4 className="font-headline font-bold text-sm tracking-wider uppercase text-amber-500">
                REACH US
              </h4>
              <ul className="space-y-4 text-sm">
                {/* Head Office */}
                <li className="flex gap-3 items-start">
                  <MapPin className="h-5 w-5 text-amber-500 mt-0.5 shrink-0" />
                  <div className="space-y-0.5">
                    <span className="font-bold text-white text-xs block">Head Office</span>
                    <span className="text-gray-400 text-xs leading-relaxed block">
                      {footerSettings.contact?.address || "10/25 (9th Commercial Floor), Eastern Plaza, 70 Bir Uttam C.R Datta Road, Hatirpool, Dhaka-1205"}
                    </span>
                  </div>
                </li>

                {/* Service Center */}
                {serviceCenterAddress?.trim() && (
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

                {/* Phone & Email */}
                <li className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 pt-1">
                  <div className="flex items-center gap-2">
                    <Phone className="h-4 w-4 text-amber-500 shrink-0" />
                    <a href={`tel:${footerSettings.contact?.phone || '09677460460'}`} className="text-gray-300 hover:text-white text-xs font-semibold">
                      {footerSettings.contact?.phone || '09677460460'}
                    </a>
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-amber-500 shrink-0" />
                    <a href={`mailto:${footerSettings.contact?.email || 'motionview22@gmail.com.bd'}`} className="text-gray-300 hover:text-white text-xs truncate max-w-[200px]">
                      {footerSettings.contact?.email || 'motionview22@gmail.com.bd'}
                    </a>
                  </div>
                </li>
              </ul>
            </div>

          </div>

          {/* Payment Methods Banner */}
          <div className="border-t border-gray-700/80 pt-6">
            <div className="w-full flex justify-center">
              <div className="w-full max-w-5xl">
                <Image
                  src={footerSettings.paymentMethodsImage || defaultFooterSettings.paymentMethodsImage}
                  alt="Payment Methods"
                  width={1180}
                  height={139}
                  className="w-full h-auto object-contain"
                  data-ai-hint="payment methods"
                />
              </div>
            </div>
          </div>

          {/* Copyright & Security Badges */}
          <div className="border-t border-gray-700/80 mt-6 pt-6 flex flex-col md:flex-row items-center justify-between gap-4 text-center">
            <p className="text-sm text-gray-400">
              {displayCopyright}
            </p>
            <div className="flex gap-3 items-center flex-wrap justify-center">
              {footerSettings.securityBadges
                ?.map(badge => ({ ...badge, resolvedImage: getSecurityBadgeImage(badge) }))
                .filter(b => b.resolvedImage)
                .map(badge => (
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
        </div>
      </div>
    </footer>
  );
}
