import fs from 'fs';
import path from 'path';
import { findMany, findOne } from '@/lib/mongodb';

export interface SitemapEntry {
  url: string;
  lastModified?: Date | string;
  changeFrequency?: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never';
  priority?: number;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const STATIC_CONTENT_PAGES = [
  { slug: 'privacy-policy', title: 'Privacy Policy' },
  { slug: 'terms-and-conditions', title: 'Terms and Conditions' },
  { slug: 'return-and-refund-policy', title: 'Return and Refund Policy' },
  { slug: 'emi', title: 'EMI' },
  { slug: 'warranty', title: 'Warranty' },
  { slug: 'delivery-policy', title: 'Delivery Policy' },
  { slug: 'support-center', title: 'Support Center' },
  { slug: 'contact-us', title: 'Contact Us' },
];

/**
 * Fetch all entries (products, categories, brands, pages, core routes) for the sitemap.
 */
export async function getSitemapEntries(): Promise<SitemapEntry[]> {
  let settings: any = null;
  try {
    settings = await findOne('settings', { _id: 'general' } as any);
  } catch {}

  if (settings?.sitemapEnabled === false) {
    return [];
  }

  const baseUrl = (settings?.canonicalUrl || 'https://emotionview.com.bd').replace(/\/+$/, '');
  const now = new Date();

  const entries: SitemapEntry[] = [
    {
      url: `${baseUrl}`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/products`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/track-order`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/contact-us`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/wishlist`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.4,
    },
  ];

  try {
    // 1. Products
    const products = await findMany('products', {}, { updatedAt: -1, createdAt: -1 }, 50000);
    for (const p of products) {
      const slug = p.permalink || p.id || (p as any)._id;
      if (slug) {
        entries.push({
          url: `${baseUrl}/products/${slug}`,
          lastModified: p.updatedAt ? new Date(p.updatedAt) : p.createdAt ? new Date(p.createdAt) : now,
          changeFrequency: 'weekly',
          priority: 0.8,
        });
      }
    }

    // 2. Categories
    const categories = await findMany('categories', {}, { order: 1, name: 1 }, 2000);
    for (const c of categories) {
      const slug = c.permalink || c.slug || c.id || (c as any)._id;
      if (slug) {
        entries.push({
          url: `${baseUrl}/category/${slug}`,
          lastModified: c.updatedAt ? new Date(c.updatedAt) : now,
          changeFrequency: 'weekly',
          priority: 0.8,
        });
      }
    }

    // 3. Brands
    const brands = await findMany('brands', {}, { order: 1, name: 1 }, 2000);
    for (const b of brands) {
      const slug = b.permalink || b.slug || b.id || (b as any)._id;
      if (slug) {
        entries.push({
          url: `${baseUrl}/brand/${slug}`,
          lastModified: b.updatedAt ? new Date(b.updatedAt) : now,
          changeFrequency: 'weekly',
          priority: 0.7,
        });
      }
    }

    // 4. Content Pages (both static definitions and dynamic docs from pages collection)
    const seenPageSlugs = new Set<string>();
    
    // Check database custom pages
    const dbPages = await findMany('pages', {}, undefined, 1000);
    for (const page of dbPages) {
      const slug = page.slug || page.permalink || page.id || (page as any)._id;
      if (slug && !seenPageSlugs.has(slug)) {
        seenPageSlugs.add(slug);
        entries.push({
          url: `${baseUrl}/${slug}`,
          lastModified: page.updatedAt ? new Date(page.updatedAt) : now,
          changeFrequency: 'monthly',
          priority: 0.6,
        });
      }
    }

    // Add standard static pages if not already added
    for (const sp of STATIC_CONTENT_PAGES) {
      if (!seenPageSlugs.has(sp.slug)) {
        seenPageSlugs.add(sp.slug);
        entries.push({
          url: `${baseUrl}/${sp.slug}`,
          lastModified: now,
          changeFrequency: 'monthly',
          priority: 0.6,
        });
      }
    }
  } catch (err) {
    console.error('Error fetching sitemap entities from MongoDB:', err);
  }

  return entries;
}

/**
 * Builds standard XML sitemap string conforming to sitemaps.org 0.9 schema.
 */
export function buildSitemapXmlString(entries: SitemapEntry[]): string {
  const xmlItems = entries
    .map((e) => {
      const loc = escapeXml(e.url);
      const lastmod = e.lastModified
        ? new Date(e.lastModified).toISOString()
        : new Date().toISOString();
      const changefreq = e.changeFrequency || 'weekly';
      const priority = typeof e.priority === 'number' ? e.priority.toFixed(1) : '0.5';

      return `  <url>
    <loc>${loc}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${xmlItems}
</urlset>
`;
}

/**
 * Generates and writes public/sitemap.xml to disk.
 */
export async function generateSitemapXml(): Promise<{
  success: boolean;
  count: number;
  xml: string;
  filePath: string;
}> {
  const entries = await getSitemapEntries();
  const xml = buildSitemapXmlString(entries);
  const publicDir = path.join(process.cwd(), 'public');
  const filePath = path.join(publicDir, 'sitemap.xml');

  if (!fs.existsSync(publicDir)) {
    fs.mkdirSync(publicDir, { recursive: true });
  }

  await fs.promises.writeFile(filePath, xml, 'utf-8');
  return {
    success: true,
    count: entries.length,
    xml,
    filePath,
  };
}

// Debounce timer for auto-regeneration
let regenTimer: NodeJS.Timeout | null = null;

/**
 * Safely triggers sitemap regeneration in the background without blocking request threads.
 */
export function triggerSitemapRegeneration(delayMs = 1500): void {
  if (regenTimer) {
    clearTimeout(regenTimer);
  }

  regenTimer = setTimeout(async () => {
    try {
      const res = await generateSitemapXml();
      console.log(`[Sitemap] Auto-generated sitemap.xml with ${res.count} URLs at ${new Date().toISOString()}`);
    } catch (err) {
      console.error('[Sitemap] Failed to auto-generate sitemap.xml:', err);
    }
  }, delayMs);
}
