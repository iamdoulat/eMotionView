import { Skeleton } from "@/components/ui/skeleton";
import { StoreLoadingSpinner } from "@/components/store-loading-spinner";
import { getCachedGeneralSettings } from "@/lib/public-data";

export default async function CatalogLoading() {
  const settings: any = await getCachedGeneralSettings().catch(() => ({}));
  const storeName =
    (typeof settings?.storeName === "string" && settings.storeName.trim()) ||
    (typeof settings?.companyName === "string" && settings.companyName.trim()) ||
    "";

  return (
    <div className="container mx-auto px-4 py-6 space-y-6 animate-in fade-in duration-200">
      <StoreLoadingSpinner fullScreen size="lg" initialStoreName={storeName} />

      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-6 w-48" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Sidebar Filter Skeleton */}
        <div className="hidden lg:block space-y-4 rounded-xl border bg-card p-4 h-fit">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-9 w-full rounded-lg" />
          <div className="space-y-2 pt-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-5 w-full" />
            ))}
          </div>
        </div>

        {/* Product Grid Skeleton */}
        <div className="lg:col-span-3 space-y-4">
          <Skeleton className="h-12 w-full rounded-xl" />
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="space-y-2.5 rounded-xl border bg-card p-3">
                <Skeleton className="aspect-square w-full rounded-lg" />
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-4 w-1/2" />
                <div className="flex justify-between items-center pt-1">
                  <Skeleton className="h-5 w-16" />
                  <Skeleton className="h-8 w-8 rounded-full" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
