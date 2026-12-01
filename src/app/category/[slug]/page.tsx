import type { Metadata } from 'next';
import { getCachedCategoryPageData } from '@/lib/public-data';
import { notFound } from 'next/navigation';
import { Breadcrumb } from '@/components/breadcrumb';
import { CategoryPageClient } from '@/components/category-page-client';

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await getCachedCategoryPageData(slug);
  if (!data?.category) return { title: 'Category Not Found' };
  return {
    title: data.category.name,
    description: `Browse ${data.category.name} products at the best price.`,
  };
}

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getCachedCategoryPageData(slug);

  if (!data?.category) {
    notFound();
  }

  const { category, products } = data;

  return (
    <div className="container mx-auto px-4 py-6">
      <div className="mb-4">
        <Breadcrumb
          items={[
            { label: 'Home', href: '/' },
            { label: 'Categories' },
            { label: category.name, href: `/category/${category.permalink}` },
          ]}
        />
      </div>
      <CategoryPageClient initialProducts={products} category={category} />
    </div>
  );
}