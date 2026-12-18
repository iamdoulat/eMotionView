

import Link from 'next/link';
import Image from 'next/image';
import { ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HomepageProductGrid } from '@/components/homepage-product-grid';
import type { Category } from '@/lib/placeholder-data';
import { defaultHeroBanners, defaultHomepageSections } from '@/lib/placeholder-data';
import { CategoryMenu } from '@/components/category-menu';
import {
  getCachedCategories,
  getCachedGeneralSettings,
  getCachedHomepageContent,
  getCachedHomepageProducts,
} from '@/lib/public-data';
import { buildSiteJsonLd, resolveSiteUrl } from '@/lib/seo';
import { cn } from '@/lib/utils';
import { HomepageCarousel } from '@/components/homepage-carousel';
import { HeroAllCategoriesButton } from '@/components/hero-all-categories-button';
import { buildCategoryMenuTree, getCategoryId, getDescendantCategoryIds } from '@/lib/category-hierarchy';
import { ExploreCategoriesCarousel } from '@/components/explore-categories-carousel';
import { HomeFeaturesBar } from '@/components/home-features-bar';
import { HomeAboutSection } from '@/components/home-about-section';

export const revalidate = 60;

const BannerImage = ({ banner, className, width = 800, height = 400 }: { banner: { image: string, link?: string, name?: string }, className?: string, width?: number, height?: number }) => {
    const bannerContent = (
        <Image
            src={banner.image || `https://placehold.co/${width}x${height}.png`}
            alt={banner.name || 'Promotional Banner'}
            width={width}
            height={height}
            className="w-full h-auto object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
            data-ai-hint="promotional banner"
        />
    );

    if (banner.link) {
        return (
            <Link href={banner.link} className={cn("block rounded-xl overflow-hidden group border border-border/50 transition-all duration-300 ease-in-out hover:-translate-y-1 hover:shadow-xl", className)}>
                {bannerContent}
            </Link>
        );
    }
    
    return <div className={cn("block rounded-xl overflow-hidden border border-border/50", className)}>{bannerContent}</div>
};


export default async function HomePage() {
  const [allProducts, settings, allCategories, generalSettings] = await Promise.all([
    getCachedHomepageProducts(),
    getCachedHomepageContent().catch(() => null),
    getCachedCategories().catch(() => [] as Category[]),
    getCachedGeneralSettings().catch(() => ({}) as any),
  ]);

  const siteUrl = resolveSiteUrl(generalSettings?.canonicalUrl);
  const storeName =
    (generalSettings?.storeName || '').trim() ||
    (generalSettings?.companyName || '').trim() ||
    'eMotionView';
  const siteJsonLd = buildSiteJsonLd({
    siteUrl,
    storeName,
    alternateNames: ['eMotionView', 'Motion View', 'emotionview.com.bd'],
    description: generalSettings?.seoDescription || generalSettings?.storeDescription,
    logo: generalSettings?.logo,
    phone: generalSettings?.phone,
    email: generalSettings?.email,
    address: generalSettings?.address,
    socialLinks: settings?.footer?.socialLinks,
  });
  
  const heroBanners = settings?.heroBanners || defaultHeroBanners;
  const sections = settings?.sections || defaultHomepageSections;
  const heroVersion = settings?.heroVersion === 'v2' ? 'v2' : 'v1';

  // Primary Menu displayed right before Hero poster
  const primaryMenu = (settings?.primaryMenu && Array.isArray(settings.primaryMenu) && settings.primaryMenu.length > 0)
    ? settings.primaryMenu.filter((m: any) => m.isEnabled !== false)
    : [
        { id: "pm-1", href: "/products", label: "Campaign" },
        { id: "pm-2", href: "/products", label: "Trending" },
        { id: "pm-3", href: "/products", label: "Brands" },
        { id: "pm-4", href: "/recommendations", label: "AI Finder" },
        { id: "pm-5", href: "/track-order", label: "Support" },
      ];

  const heroCategoryItems = buildCategoryMenuTree(allCategories || []).slice(0, 50);

  const primaryMenuLinks = primaryMenu.map((link: any) => (
    <Link
      key={link.id || link.label}
      href={link.href}
      target={link.target || '_self'}
      className="inline-flex items-center px-3 py-1 rounded-lg border border-blue-500/50 dark:border-blue-400/50 bg-background/80 hover:bg-blue-50/70 dark:hover:bg-blue-950/40 hover:border-blue-600 text-foreground hover:text-blue-600 dark:hover:text-blue-400 transition-all duration-200 shadow-2xs text-xs sm:text-sm font-medium"
    >
      {link.label}
    </Link>
  ));

  const primaryMenuNav = (
    <nav className="hidden md:flex items-center gap-2.5 -mt-[1px] mb-[15px] flex-wrap">
      {heroVersion === 'v2' && (
        <HeroAllCategoriesButton categories={heroCategoryItems} />
      )}
      {primaryMenuLinks}
    </nav>
  );


  const getProductsForGrid = (categoryName: string) => {
    if (categoryName === 'newest') {
        // Sort all products by createdAt date
        return allProducts
            .filter(p => p.createdAt) // Ensure product has a creation date
            .sort((a, b) => new Date(b.createdAt!).getTime() - new Date(a.createdAt!).getTime());
    }
    if (!categoryName) return [];
    const matchedCat = (allCategories || []).find(c => c.name === categoryName);
    const matchNames = new Set<string>([categoryName]);
    if (matchedCat) {
      const descendantIds = getDescendantCategoryIds(allCategories || [], getCategoryId(matchedCat));
      for (const c of allCategories || []) {
        if (descendantIds.has(getCategoryId(c)) && c.name) {
          matchNames.add(c.name);
        }
      }
    }
    return allProducts.filter(
      p => Array.isArray(p.categories) && p.categories.some(c => matchNames.has(c))
    );
  }

  return (
    <div className="flex flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(siteJsonLd) }}
      />
      {/* Hero Section */}
      <section className="bg-background">
        <div className="container mx-auto px-4 py-3">
          {heroVersion === 'v2' ? (
            <div className="flex flex-col">
              {primaryMenuNav}
              <HomepageCarousel banners={heroBanners} fullWidth />
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-stretch">
              <div className="hidden lg:block lg:col-span-1 relative min-h-0">
                <div className="absolute inset-0">
                  <CategoryMenu className="h-full" />
                </div>
              </div>
              <div className="lg:col-span-3 flex flex-col">
                {primaryMenuNav}
                <HomepageCarousel banners={heroBanners} />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* DYNAMIC SECTIONS RENDERER */}
      {sections.map((section: any) => {
        switch (section.type) {
            case 'featured-categories':
                // Dynamically resolve categories directly from database (allCategories)
                let resolvedCategories: any[] = [];

                if (allCategories && allCategories.length > 0) {
                    const hasExploreConfig = Array.isArray(settings?.exploreCategories?.disabledIds);
                    const disabledExploreIds = new Set<string>(
                        hasExploreConfig ? settings!.exploreCategories.disabledIds : []
                    );
                    // Sort categories: featured categories first, then display order, then alphabetically
                    const sortedCategories = [...allCategories]
                        .filter(c => {
                            if (hasExploreConfig) {
                                return !disabledExploreIds.has(String(c.id));
                            }
                            return c.showInMenu !== false || c.isFeatured;
                        })
                        .sort((a, b) => {
                            if (a.isFeatured && !b.isFeatured) return -1;
                            if (!a.isFeatured && b.isFeatured) return 1;
                            const orderA = a.order ?? 0;
                            const orderB = b.order ?? 0;
                            if (orderA !== orderB) return orderA - orderB;
                            return (a.name || '').localeCompare(b.name || '');
                        });

                    resolvedCategories = sortedCategories.map(c => {
                        const img = (c.image && c.image.trim()) || (c.banner && c.banner.trim()) || 'https://placehold.co/128x128.png';
                        return {
                            id: c.id,
                            name: c.name,
                            image: img,
                            permalink: c.permalink,
                        };
                    });
                } else {
                    // Fallback to static section content if database is empty
                    const categoryItems = section.content || [];
                    const legacyCategoryMap: Record<string, string> = {
                        'smart watches': 'wearables',
                        'headphones': 'audio',
                        'android smart tvs': 'smart-home',
                        'charger & cables': 'accessories',
                        'powerbanks': 'accessories',
                    };
                    resolvedCategories = categoryItems
                        .map((category: any) => {
                            const key = (category.name || '').toLowerCase();
                            const categoryData = allCategories.find(
                                c => c.name.toLowerCase() === key || c.permalink === legacyCategoryMap[key]
                            );
                            return {
                                id: category.id,
                                name: category.name,
                                image: category.image || 'https://placehold.co/128x128.png',
                                permalink: categoryData?.permalink || key.replace(/\s+/g, '-'),
                            };
                        })
                        .filter(Boolean);
                }

                if (resolvedCategories.length === 0) return null;
                return (
                    <section key={section.id} className="container mx-auto px-4 py-8">
                        <div className="text-center mb-6">
                            <h2 className="font-headline text-2xl md:text-3xl font-bold tracking-tight text-foreground">Explore Popular Categories</h2>
                             <p className="text-muted-foreground mt-2 text-sm md:text-base">Find your preferred item in the highlighted product selection.</p>
                        </div>
                        <ExploreCategoriesCarousel categories={resolvedCategories} />
                    </section>
                );

            case 'product-grid':
                const products = getProductsForGrid(section.content?.category);
                if (products.length === 0) return null;
                
                // For "New Arrivals", the link should go to the general products page
                const isNewArrivals = section.content?.category === 'newest';
                const categoryData = isNewArrivals ? null : allCategories.find(c => c.name === section.content?.category);
                const permalink = isNewArrivals ? '/products' : (categoryData ? `/category/${categoryData.permalink}` : null);

                if (!permalink) return null;

                return (
                    <section key={section.id} className="container mx-auto px-4 py-3 md:py-5">
                        <div className="rounded-xl border border-border/80 bg-card/90 backdrop-blur-xs px-4 py-3 sm:px-6 sm:py-3.5 shadow-xs flex items-center justify-between gap-4 mb-5 sm:mb-6">
                            <div className="flex items-center gap-3 min-w-0">
                                <span aria-hidden="true" className="h-5 w-1.5 rounded-full bg-gradient-to-b from-primary to-blue-500 shrink-0" />
                                <h2 className="font-headline text-base sm:text-lg md:text-xl font-bold tracking-tight text-foreground truncate">{section.name}</h2>
                            </div>
                            <Button asChild variant="outline" size="sm" className="h-8 px-3.5 text-xs font-semibold rounded-full border-primary/40 text-primary hover:bg-primary hover:text-primary-foreground hover:border-primary transition-all duration-200 shrink-0 group">
                                <Link href={permalink} className="inline-flex items-center gap-1">
                                    <span>See All</span>
                                    <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                                </Link>
                            </Button>
                        </div>
                        <HomepageProductGrid
                            products={products}
                            gridSettings={settings?.productGridSettings}
                        />
                    </section>
                );

            case 'promo-banner-trio':
                return (
                    <section key={section.id} className="container mx-auto px-4 py-4">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            {section.content.map((banner: any) => <BannerImage key={banner.id} banner={banner} />)}
                        </div>
                    </section>
                );
            case 'promo-banner-pair':
                 return (
                    <section key={section.id} className="container mx-auto px-4 py-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {section.content.map((banner: any) => <BannerImage key={banner.id} banner={banner} />)}
                        </div>
                    </section>
                );
            case 'single-banner-large':
            case 'one-column-banner':
                return (
                     <section key={section.id} className="container mx-auto px-4 py-4">
                        <BannerImage banner={Array.isArray(section.content) ? section.content[0] : section.content} width={1200} height={150} />
                    </section>
                );
             case 'two-column-banner':
                return (
                    <section key={section.id} className="container mx-auto px-4 py-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {section.content.map((banner: any) => <BannerImage key={banner.id} banner={banner} />)}
                        </div>
                    </section>
                );
            case 'three-column-banner':
                return (
                    <section key={section.id} className="container mx-auto px-4 py-4">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            {section.content.map((banner: any) => <BannerImage key={banner.id} banner={banner} />)}
                        </div>
                    </section>
                );
            default:
                return null;
        }
      })}

      {/* Homepage Trust Features Bar (Animated GIFs) */}
      <HomeFeaturesBar items={settings?.featuresBar} />

      {/* Homepage SEO / About Content (Home Page Only, right before footer) */}
      <HomeAboutSection
        content={settings?.aboutSection?.content ?? settings?.aboutHtml}
        enabled={settings?.aboutSection?.enabled !== false}
      />
    </div>
  );
}
    

    
