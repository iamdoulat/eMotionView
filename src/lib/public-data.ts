import 'server-only';
import { cache } from 'react';
import { unstable_cache, revalidateTag, revalidatePath } from 'next/cache';
import { aggregate, findMany, findOne } from '@/lib/mongodb';
import { sanitizeDocForResponse, rewriteR2Value } from '@/lib/data-api-policy';
import { stripPublicProductSecrets } from '@/lib/security';
import type { Brand, Category, Product, ProductQuestion, Review, Supplier, TopbarSettings } from '@/lib/placeholder-data';
import { buildCategoryHierarchy, getCategoryId, getDescendantCategoryIds } from '@/lib/category-hierarchy';
import {
  DEFAULT_DELIVERY_SERVICES,
  normalizeDeliveryServices,
  type DeliveryServicesConfig,
} from '@/lib/delivery-services';

// Projection for product catalog grids (excludes heavy HTML descriptions, specs, and paid digital secrets)
const PRODUCT_CARD_PROJECTION: Record<string, 0 | 1> = {
  _id: 1,
  id: 1,
  name: 1,
  permalink: 1,
  sku: 1,
  price: 1,
  originalPrice: 1,
  discountPercentage: 1,
  images: 1,
  categories: 1,
  brand: 1,
  supplier: 1,
  stock: 1,
  manageStock: 1,
  rating: 1,
  reviewCount: 1,
  createdAt: 1,
  productAttributes: 1,
  colors: 1,
  features: 1,
  warranty: 1,
  isDigital: 1,
};

const PRODUCT_LIST_PROJECTION: Record<string, 0 | 1> = {
  ...PRODUCT_CARD_PROJECTION,
  description: 1,
};

function toPlainJson<T>(val: T): T {
  if (val === undefined || val === null) return val;
  return JSON.parse(JSON.stringify(val));
}

async function getApprovedReviewStatsMap(productIds?: string[]): Promise<Record<string, { avg: number; count: number }>> {
  try {
    const match: Record<string, any> = { status: 'approved' };
    if (productIds && productIds.length > 0) {
      match.productId = { $in: productIds };
    }
    const rows = await aggregate('reviews', [
      { $match: match },
      {
        $group: {
          _id: '$productId',
          avg: { $avg: '$rating' },
          count: { $sum: 1 },
        },
      },
    ]);
    const stats: Record<string, { avg: number; count: number }> = {};
    for (const row of rows) {
      if (row?._id) {
        stats[String(row._id)] = {
          avg: typeof row.avg === 'number' ? row.avg : 0,
          count: typeof row.count === 'number' ? row.count : 0,
        };
      }
    }
    return stats;
  } catch {
    return {};
  }
}

function attachReviewStats(products: any[], statsMap: Record<string, { avg: number; count: number }>): Product[] {
  return products.map((p) => {
    const safe = stripPublicProductSecrets(rewriteR2Value(p));
    const stat = statsMap[safe.id || safe._id];
    return {
      ...safe,
      rating: stat ? stat.avg : safe.rating || 0,
      reviewCount: stat ? stat.count : safe.reviewCount || 0,
    } as Product;
  });
}

/**
 * Public General Store Settings (strictly filtered through PUBLIC_GENERAL_FIELDS allowlist).
 */
export const getCachedGeneralSettings = cache(
  unstable_cache(
    async () => {
      try {
        const doc = await findOne('settings', { _id: 'general' } as any);
        if (!doc) return {};
        return toPlainJson(sanitizeDocForResponse('settings', doc, false) || {});
      } catch {
        return {};
      }
    },
    ['public-settings-general'],
    { revalidate: 120, tags: ['public-settings', 'settings-general'] }
  )
);

/**
 * Public Tracking Settings (GTM / GA / FB Pixel IDs only).
 */
export const getCachedTrackingSettings = cache(
  unstable_cache(
    async () => {
      try {
        const doc = await findOne('settings', { _id: 'tracking' } as any);
        if (!doc) return {};
        return toPlainJson(sanitizeDocForResponse('settings', doc, false) || {});
      } catch {
        return {};
      }
    },
    ['public-settings-tracking'],
    { revalidate: 120, tags: ['public-settings', 'settings-tracking'] }
  )
);

/**
 * Public Topbar Settings.
 */
export const getCachedTopbarSettings = cache(
  unstable_cache(
    async (): Promise<Partial<TopbarSettings> | null> => {
      try {
        const doc = await findOne('settings', { _id: 'topbar' } as any);
        if (!doc) return null;
        return toPlainJson(sanitizeDocForResponse('settings', doc, false));
      } catch {
        return null;
      }
    },
    ['public-settings-topbar'],
    { revalidate: 120, tags: ['public-settings', 'settings-topbar'] }
  )
);

/**
 * Public Delivery & Services card configuration (from admin_settings/shipping).
 */
export const getCachedDeliveryServices = cache(
  unstable_cache(
    async (): Promise<DeliveryServicesConfig> => {
      try {
        const doc = await findOne('admin_settings', { _id: 'shipping' } as any);
        return toPlainJson(normalizeDeliveryServices((doc as any)?.deliveryServices));
      } catch {
        return DEFAULT_DELIVERY_SERVICES;
      }
    },
    ['public-admin-settings-shipping'],
    { revalidate: 120, tags: ['public-settings', 'admin-settings-shipping'] }
  )
);

/**
 * Public Homepage Content & Footer Configuration.
 */
export const getCachedHomepageContent = cache(
  unstable_cache(
    async (): Promise<Record<string, any> | null> => {
      try {
        const doc = await findOne('public_content', { _id: 'homepage' } as any);
        if (!doc) return null;
        return toPlainJson(rewriteR2Value(doc));
      } catch {
        return null;
      }
    },
    ['public-content-homepage'],
    { revalidate: 60, tags: ['public-content', 'homepage'] }
  )
);

/**
 * Public Categories List sorted by display order and name.
 */
export const getCachedCategories = cache(
  unstable_cache(
    async (): Promise<Category[]> => {
      try {
        const docs = await findMany('categories');
        const sanitized = docs.map((d) => rewriteR2Value(d) as Category);
        const orderedHierarchy = buildCategoryHierarchy(sanitized).map((node) => node.category);
        return toPlainJson(orderedHierarchy);
      } catch {
        return [];
      }
    },
    ['public-categories'],
    { revalidate: 120, tags: ['categories'] }
  )
);

/**
 * Public Brands List.
 */
export const getCachedBrands = cache(
  unstable_cache(
    async (): Promise<Brand[]> => {
      try {
        const docs = await findMany('brands');
        return toPlainJson(docs.map((d) => rewriteR2Value(d) as Brand));
      } catch {
        return [];
      }
    },
    ['public-brands'],
    { revalidate: 120, tags: ['brands'] }
  )
);

/**
 * Public Catalog Products for Homepage Grids (lean projection, no heavy HTML blobs or fulfillment secrets).
 */
export const getCachedHomepageProducts = cache(
  unstable_cache(
    async (): Promise<Product[]> => {
      try {
        const [products, statsMap] = await Promise.all([
          findMany('products', {}, undefined, 500, PRODUCT_CARD_PROJECTION),
          getApprovedReviewStatsMap(),
        ]);
        return toPlainJson(attachReviewStats(products, statsMap));
      } catch {
        return [];
      }
    },
    ['public-homepage-products'],
    { revalidate: 60, tags: ['products', 'reviews'] }
  )
);

/**
 * Public All Products List (for /products catalog filter view).
 */
export const getCachedCatalogProducts = cache(
  unstable_cache(
    async (): Promise<Product[]> => {
      try {
        const [products, statsMap] = await Promise.all([
          findMany('products', {}, undefined, 500, PRODUCT_LIST_PROJECTION),
          getApprovedReviewStatsMap(),
        ]);
        return toPlainJson(attachReviewStats(products, statsMap));
      } catch {
        return [];
      }
    },
    ['public-catalog-products'],
    { revalidate: 60, tags: ['products', 'reviews'] }
  )
);

/**
 * Public Category Page Data (category lookup + filtered products + review stats).
 */
export const getCachedCategoryPageData = cache(async (slug: string) => {
  const fetcher = unstable_cache(
    async () => {
      try {
        const allCategoryDocs = await findMany('categories');
        const allCategories = allCategoryDocs.map((d) => rewriteR2Value(d) as Category);
        const safeCategory = allCategories.find((c) => c.permalink === slug);
        if (!safeCategory) return null;

        const targetId = getCategoryId(safeCategory);
        const targetIds = targetId
          ? getDescendantCategoryIds(allCategories, targetId)
          : new Set<string>();
        const matchCategoryNames = Array.from(
          new Set(
            [
              safeCategory.name,
              ...allCategories
                .filter((c) => targetIds.has(getCategoryId(c)))
                .map((c) => c.name),
            ].filter(Boolean)
          )
        );

        const products = await findMany(
          'products',
          { categories: { $in: matchCategoryNames } } as any,
          undefined,
          500,
          PRODUCT_LIST_PROJECTION
        );
        const ids = products.map((p: any) => String(p.id || p._id)).filter(Boolean);
        const statsMap = ids.length > 0 ? await getApprovedReviewStatsMap(ids) : {};
        return toPlainJson({
          category: safeCategory,
          products: attachReviewStats(products, statsMap),
        });
      } catch {
        return null;
      }
    },
    ['public-category-page', slug],
    { revalidate: 60, tags: ['categories', 'products', 'reviews', `category-${slug}`] }
  );
  return fetcher();
});

/**
 * Public Brand Page Data.
 */
export const getCachedBrandPageData = cache(async (slug: string) => {
  const fetcher = unstable_cache(
    async () => {
      try {
        const brand = await findOne('brands', { permalink: slug } as any);
        if (!brand) return null;
        const safeBrand = rewriteR2Value(brand) as Brand;
        const products = await findMany(
          'products',
          { brand: safeBrand.name } as any,
          undefined,
          500,
          PRODUCT_CARD_PROJECTION
        );
        const ids = products.map((p: any) => String(p.id || p._id)).filter(Boolean);
        const statsMap = ids.length > 0 ? await getApprovedReviewStatsMap(ids) : {};
        return toPlainJson({
          brand: safeBrand,
          products: attachReviewStats(products, statsMap),
        });
      } catch {
        return null;
      }
    },
    ['public-brand-page', slug],
    { revalidate: 60, tags: ['brands', 'products', 'reviews', `brand-${slug}`] }
  );
  return fetcher();
});

/**
 * Public Supplier Page Data.
 */
export const getCachedSupplierPageData = cache(async (slug: string) => {
  const fetcher = unstable_cache(
    async () => {
      try {
        const supplier = await findOne('suppliers', { permalink: slug } as any);
        if (!supplier) return null;
        const safeSupplier = rewriteR2Value(supplier) as Supplier;
        const products = await findMany(
          'products',
          { supplier: safeSupplier.name } as any,
          undefined,
          500,
          PRODUCT_CARD_PROJECTION
        );
        const ids = products.map((p: any) => String(p.id || p._id)).filter(Boolean);
        const statsMap = ids.length > 0 ? await getApprovedReviewStatsMap(ids) : {};
        return toPlainJson({
          supplier: safeSupplier,
          products: attachReviewStats(products, statsMap),
        });
      } catch {
        return null;
      }
    },
    ['public-supplier-page', slug],
    { revalidate: 60, tags: ['suppliers', 'products', 'reviews', `supplier-${slug}`] }
  );
  return fetcher();
});

/**
 * Public Single Product Detail Data (deduplicated per request + cached across requests).
 * Strictly strips digital fulfillment secrets and loads approved reviews + brand in parallel.
 */
export const getCachedProductDetail = cache(async (slug: string) => {
  const fetcher = unstable_cache(
    async () => {
      try {
        let productDoc = await findOne('products', { permalink: slug } as any);
        if (!productDoc) {
          productDoc = await findOne('products', { _id: slug } as any);
        }
        if (!productDoc) return null;

        const safeProduct = stripPublicProductSecrets(rewriteR2Value(productDoc)) as Product;
        const productId = String(safeProduct.id || (safeProduct as any)._id || '');

        const [reviewDocs, questionDocs, brands] = await Promise.all([
          findMany('reviews', { productId, status: 'approved' } as any),
          findMany('product_questions', { productId } as any),
          findMany('brands'),
        ]);

        const approvedReviews = reviewDocs.map((r) => rewriteR2Value(r) as Review);
        const productQuestions = questionDocs
          .map((q) => rewriteR2Value(q) as ProductQuestion)
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        const reviewCount = approvedReviews.length;
        const averageRating =
          reviewCount > 0 ? approvedReviews.reduce((acc, r) => acc + r.rating, 0) / reviewCount : 0;

        const productBrand = brands
          .map((b) => rewriteR2Value(b) as Brand)
          .find((b) => b.name === safeProduct.brand);

        return toPlainJson({
          product: {
            ...safeProduct,
            rating: averageRating,
            reviewCount,
          } as Product,
          approvedReviews,
          productQuestions,
          averageRating,
          productBrand: productBrand || null,
        });
      } catch {
        return null;
      }
    },
    ['public-product-detail', slug],
    { revalidate: 60, tags: ['products', 'reviews', 'product_questions', 'brands', `product-${slug}`] }
  );
  return fetcher();
});

/**
 * Public Static/CMS Page Data.
 */
export const getCachedCmsPage = cache(async (slugKey: string) => {
  const fetcher = unstable_cache(
    async () => {
      try {
        let doc = await findOne('pages', { _id: slugKey } as any);
        if (!doc) {
          doc = await findOne('pages', { slug: slugKey } as any);
        }
        return doc ? toPlainJson(rewriteR2Value(doc)) : null;
      } catch {
        return null;
      }
    },
    ['public-cms-page', slugKey],
    { revalidate: 120, tags: ['pages', `page-${slugKey}`] }
  );
  return fetcher();
});

/**
 * Invalidates relevant Next.js Data Cache tags after any mutation.
 */
export function revalidatePublicCache(collection: string, docId?: string) {
  try {
    switch (collection) {
      case 'products':
        revalidateTag('products');
        if (docId) revalidateTag(`product-${docId}`);
        break;
      case 'categories':
        revalidateTag('categories');
        revalidatePath('/');
        break;
      case 'brands':
        revalidateTag('brands');
        break;
      case 'suppliers':
        revalidateTag('suppliers');
        break;
      case 'reviews':
        revalidateTag('reviews');
        break;
      case 'product_questions':
        revalidateTag('product_questions');
        break;
      case 'public_content':
        revalidateTag('public-content');
        revalidateTag('homepage');
        revalidatePath('/');
        break;
      case 'pages':
        revalidateTag('pages');
        if (docId) revalidateTag(`page-${docId}`);
        break;
      case 'settings':
        revalidateTag('public-settings');
        if (docId === 'general') {
          revalidateTag('settings-general');
          revalidatePath('/', 'layout');
        }
        if (docId === 'tracking') revalidateTag('settings-tracking');
        if (docId === 'topbar') revalidateTag('settings-topbar');
        break;
      case 'admin_settings':
        revalidateTag('public-settings');
        if (docId === 'shipping') {
          revalidateTag('admin-settings-shipping');
          revalidatePath('/products', 'layout');
        }
        break;
    }
  } catch {
    // Ignore outside request context
  }
}
