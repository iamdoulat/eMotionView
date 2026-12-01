import { Suspense } from 'react';
import { getCachedCatalogProducts } from '@/lib/public-data';
import { ProductsPageClient } from '@/components/products-page-client';
import CatalogLoading from './loading';

export const revalidate = 60;

export default async function ProductsPage() {
  const products = await getCachedCatalogProducts();

  return (
    <Suspense fallback={<CatalogLoading />}>
      <ProductsPageClient initialProducts={products} />
    </Suspense>
  );
}
