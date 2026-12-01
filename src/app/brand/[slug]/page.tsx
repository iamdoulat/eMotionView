
import type { Metadata } from 'next';
import { ProductCard } from '@/components/product-card';
import { getCachedBrandPageData } from '@/lib/public-data';
import { notFound } from 'next/navigation';
import { Breadcrumb } from '@/components/breadcrumb';

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await getCachedBrandPageData(slug);
  if (!data?.brand) return { title: 'Brand Not Found' };
  return {
    title: data.brand.name,
    description: `Explore authentic ${data.brand.name} products.`,
  };
}

export default async function BrandPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getCachedBrandPageData(slug);

  if (!data?.brand) {
    notFound();
  }

  const { brand, products } = data;
  
  return (
    <div className="container mx-auto px-4 py-8">
       <Breadcrumb
          items={[
            { label: 'Home', href: '/' },
            { label: 'Brands' },
            { label: brand.name, href: `/brand/${brand.permalink}` },
          ]}
        />
      <header className="my-8">
        <h1 className="font-headline text-4xl font-bold text-foreground">{brand.name}</h1>
        {/* You can add a brand description field in the future if needed */}
        {/* <p className="text-muted-foreground mt-2">{brand.description}</p> */}
      </header>

      <main>
        {products.length > 0 ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <div className="text-center py-20 border-2 border-dashed rounded-lg">
            <h2 className="mt-4 text-xl font-semibold">No Products Found</h2>
            <p className="mt-2 text-muted-foreground">There are currently no products from the brand "{brand.name}".</p>
          </div>
        )}
      </main>
    </div>
  );
}
