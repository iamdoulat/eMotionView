

import Link from "next/link";
import Image from "next/image";
import { 
  Facebook, 
  Twitter, 
  Instagram, 
  Youtube, 
  Linkedin,
  Phone,
  Mail,
  MapPin
} from "lucide-react";
import { doc, getDoc, docToJSON } from '@/lib/db';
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

export async function Footer() {
  let footerSettings: FooterSettings;
  try {
    const docRef = doc({} as any, 'public_content', 'homepage');
    const docSnap = await getDoc(docRef);
    const data = docSnap.exists() ? docToJSON(docSnap) : null;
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
  let displayCopyright = footerSettings.copyrightText || `© ${currentYear} ${storeName}. All Rights Reserved.`;
  displayCopyright = displayCopyright.replace(/All Rights Reserved by .*$/i, 'All Rights Reserved.');
  if (!displayCopyright.endsWith('.')) {
    displayCopyright += '.';
  }

  // Secondary Menu (Footer Company Column)
  const secondaryMenu = (footerSettings as any).secondaryMenu;
  const companyLinks: Array<{ label: string; href: string; target?: string; id?: string }> = 
    (secondaryMenu && Array.isArray(secondaryMenu) && secondaryMenu.length > 0)
      ? secondaryMenu.filter((m: any) => m.isEnabled !== false)
      : (footerSettings.companyLinks || defaultFooterSettings.companyLinks);

  return (
    <footer className="border-t">
      <div className="bg-[#1e2128] text-gray-300">
        <div className="container mx-auto px-4 pt-12 md:pt-16 pb-24 md:pb-28">
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-12 mb-8">
            
            <div className="space-y-4 lg:col-span-2">
              <Link href="/" className="flex items-center gap-2 mb-4 group">
                <Image 
                  src={footerSettings.logo || defaultFooterSettings.logo} 
                  alt={`${storeName} Logo`} 
                  width={40} 
                  height={40} 
                  className="bg-white rounded-md p-1 shrink-0 object-contain" 
                  data-ai-hint="logo globe white"
                />
                {showStoreName && (
                  <span className="font-bold font-headline text-2xl text-white group-hover:text-primary transition-colors">
                    {storeName}
                  </span>
                )}
              </Link>
              <p className="text-sm max-w-md">
                {footerSettings.description}
              </p>
              <div className="flex flex-wrap gap-4 pt-4">
                {footerSettings.appStore?.enabled !== false && footerSettings.appStore?.image && (
                  <Link href={footerSettings.appStore.link || '#'} target="_blank" rel="noopener noreferrer">
                    <Image src={footerSettings.appStore.image || defaultFooterSettings.appStore.image} alt="Download on the App Store" width={135} height={40} data-ai-hint="app store badge" />
                  </Link>
                )}
                {footerSettings.googlePlay?.enabled !== false && footerSettings.googlePlay?.image && (
                  <Link href={footerSettings.googlePlay.link || '#'} target="_blank" rel="noopener noreferrer">
                    <Image src={footerSettings.googlePlay.image || defaultFooterSettings.googlePlay.image} alt="Get it on Google Play" width={135} height={40} data-ai-hint="google play badge" />
                  </Link>
                )}
              </div>
              <div className="flex space-x-4 pt-4">
                {footerSettings.socialLinks?.facebook && <Link href={footerSettings.socialLinks.facebook} target="_blank" rel="noopener noreferrer"><Facebook className="h-5 w-5 text-gray-400 hover:text-white" /></Link>}
                {footerSettings.socialLinks?.twitter && <Link href={footerSettings.socialLinks.twitter} target="_blank" rel="noopener noreferrer"><Twitter className="h-5 w-5 text-gray-400 hover:text-white" /></Link>}
                {footerSettings.socialLinks?.instagram && <Link href={footerSettings.socialLinks.instagram} target="_blank" rel="noopener noreferrer"><Instagram className="h-5 w-5 text-gray-400 hover:text-white" /></Link>}
                {footerSettings.socialLinks?.linkedin && <Link href={footerSettings.socialLinks.linkedin} target="_blank" rel="noopener noreferrer"><Linkedin className="h-5 w-5 text-gray-400 hover:text-white" /></Link>}
                {footerSettings.socialLinks?.youtube && <Link href={footerSettings.socialLinks.youtube} target="_blank" rel="noopener noreferrer"><Youtube className="h-5 w-5 text-gray-400 hover:text-white" /></Link>}
              </div>
            </div>
            
            <div className="space-y-4">
              <h4 className="font-headline font-semibold text-lg text-white">COMPANY</h4>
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

            <div className="space-y-4">
              <h4 className="font-headline font-semibold text-lg text-white">Address</h4>
              <ul className="space-y-3 text-sm">
                <li className="flex gap-3">
                    <MapPin className="h-5 w-5 mt-1 shrink-0" />
                    <span>{footerSettings.contact.address}</span>
                </li>
                <li className="flex gap-3">
                    <Phone className="h-5 w-5 shrink-0" />
                    <span>{footerSettings.contact.phone}</span>
                </li>
                <li className="flex gap-3">
                    <Mail className="h-5 w-5 shrink-0" />
                    <span>{footerSettings.contact.email}</span>
                </li>
              </ul>

              {/* Member of */}
              {footerSettings.memberships && footerSettings.memberships.length > 0 && (
                <div className="pt-2">
                  <h4 className="font-headline font-semibold text-lg text-white mb-3">Member of:</h4>
                  <div className="flex flex-wrap gap-3 items-center">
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
                            height={40} 
                            className="h-10 w-auto object-contain rounded-md border border-gray-700/60" 
                            data-ai-hint="membership badge" 
                          />
                        </Link>
                      ))}
                  </div>
                </div>
              )}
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
