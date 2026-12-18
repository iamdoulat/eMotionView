/**
 * Structured-data (JSON-LD) helpers.
 *
 * Google picks the site name shown in search results primarily from WebSite
 * markup on the home page, and the logo from Organization/OnlineStore markup.
 * Keep the `name` values here aligned with `storeName` / `browserTitle` in
 * General Settings so every source agrees.
 */

const FALLBACK_SITE_URL = 'https://emotionview.com.bd';

export function resolveSiteUrl(canonicalUrl?: string | null): string {
  const raw = (canonicalUrl || '').trim() || FALLBACK_SITE_URL;
  try {
    return new URL(raw).origin;
  } catch {
    return FALLBACK_SITE_URL;
  }
}

function absoluteUrl(url: string | undefined | null, siteUrl: string): string | undefined {
  if (!url || !url.trim()) return undefined;
  const value = url.trim();
  if (/^https?:\/\//i.test(value)) return value;
  return `${siteUrl}${value.startsWith('/') ? '' : '/'}${value}`;
}

export interface SiteIdentityInput {
  siteUrl: string;
  storeName: string;
  alternateNames?: string[];
  description?: string;
  logo?: string;
  phone?: string;
  email?: string;
  address?: string;
  socialLinks?: Record<string, string | undefined | null>;
}

/** Social profile URLs that are real profiles, not bare platform homepages. */
export function collectSameAs(
  socialLinks: Record<string, string | undefined | null> | undefined
): string[] {
  if (!socialLinks) return [];
  const bareHosts = new Set([
    'facebook.com',
    'www.facebook.com',
    'x.com',
    'twitter.com',
    'www.twitter.com',
    'instagram.com',
    'www.instagram.com',
    'linkedin.com',
    'www.linkedin.com',
    'youtube.com',
    'www.youtube.com',
    'tiktok.com',
    'www.tiktok.com',
  ]);

  return Object.values(socialLinks)
    .filter((url): url is string => typeof url === 'string' && /^https?:\/\//i.test(url.trim()))
    .map((url) => url.trim())
    .filter((url) => {
      try {
        const parsed = new URL(url);
        const path = parsed.pathname.replace(/\/+$/, '');
        return !(bareHosts.has(parsed.hostname.toLowerCase()) && path === '');
      } catch {
        return false;
      }
    });
}

export function buildSiteJsonLd(input: SiteIdentityInput) {
  const { siteUrl, storeName } = input;
  const logo = absoluteUrl(input.logo, siteUrl);
  const sameAs = collectSameAs(input.socialLinks);

  const organization: Record<string, any> = {
    '@type': 'OnlineStore',
    '@id': `${siteUrl}/#organization`,
    name: storeName,
    url: siteUrl,
  };
  if (logo) organization.logo = logo;
  if (input.description) organization.description = input.description;
  if (sameAs.length > 0) organization.sameAs = sameAs;
  if (input.phone) organization.telephone = input.phone;
  if (input.email) organization.email = input.email;
  if (input.address) {
    organization.address = {
      '@type': 'PostalAddress',
      streetAddress: input.address,
      addressLocality: 'Dhaka',
      addressCountry: 'BD',
    };
  }

  const website: Record<string, any> = {
    '@type': 'WebSite',
    '@id': `${siteUrl}/#website`,
    name: storeName,
    url: siteUrl,
    publisher: { '@id': `${siteUrl}/#organization` },
  };
  if (input.alternateNames && input.alternateNames.length > 0) {
    website.alternateName = input.alternateNames;
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [organization, website],
  };
}
