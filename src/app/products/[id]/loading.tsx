import { Skeleton } from "@/components/ui/skeleton";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { StoreLoadingSpinner } from "@/components/store-loading-spinner";
import { getCachedGeneralSettings } from "@/lib/public-data";

export default async function ProductDetailLoading() {
  const settings: any = await getCachedGeneralSettings().catch(() => ({}));
  const storeName =
    (typeof settings?.storeName === "string" && settings.storeName.trim()) ||
    (typeof settings?.companyName === "string" && settings.companyName.trim()) ||
    "";

  return (
    <div className="bg-background pb-20">
      <StoreLoadingSpinner fullScreen size="lg" initialStoreName={storeName} />
      <div className="container mx-auto px-4 py-6 space-y-6 animate-in fade-in duration-200">
        {/* Breadcrumb Skeleton */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Skeleton className="h-4 w-12" />
            <Skeleton className="h-4 w-4 rounded-full" />
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-4 rounded-full" />
            <Skeleton className="h-4 w-40" />
          </div>
        </div>

        {/* Main Gallery + Buy Box + Delivery Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          <div className="lg:col-span-9 rounded-2xl border bg-card p-5 sm:p-7">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-8">
              {/* Image Gallery Skeleton */}
              <div className="md:col-span-5 space-y-3">
                <div className="aspect-square w-full rounded-xl border bg-secondary/20 flex items-center justify-center">
                  <LoadingSpinner size="lg" />
                </div>
                <div className="flex gap-2">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-16 w-16 rounded-lg" />
                  ))}
                </div>
              </div>

              {/* Buy Box Skeleton */}
              <div className="md:col-span-7 space-y-4">
                <Skeleton className="h-5 w-28 rounded-full" />
                <Skeleton className="h-8 w-4/5" />
                <Skeleton className="h-5 w-1/3" />
                <Skeleton className="h-10 w-40" />
                <div className="space-y-2 pt-2">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-5/6" />
                  <Skeleton className="h-4 w-2/3" />
                </div>
                <div className="flex gap-3 pt-4">
                  <Skeleton className="h-11 w-32 rounded-xl" />
                  <Skeleton className="h-11 flex-1 rounded-xl" />
                  <Skeleton className="h-11 flex-1 rounded-xl" />
                </div>
              </div>
            </div>
          </div>

          {/* Right Delivery Assurance Card Skeleton */}
          <div className="lg:col-span-3 hidden lg:block space-y-4">
            <div className="rounded-2xl border bg-card p-5 space-y-4">
              <Skeleton className="h-5 w-36" />
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-start gap-2.5">
                  <Skeleton className="h-7 w-7 rounded-lg shrink-0" />
                  <div className="space-y-1.5 flex-1">
                    <Skeleton className="h-3.5 w-24" />
                    <Skeleton className="h-3 w-full" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
