import { Skeleton } from "@/components/ui/skeleton";
import { StoreLoadingSpinner } from "@/components/store-loading-spinner";
import { getCachedGeneralSettings } from "@/lib/public-data";

export default async function RootLoading() {
  const settings: any = await getCachedGeneralSettings().catch(() => ({}));
  const storeName =
    (typeof settings?.storeName === "string" && settings.storeName.trim()) ||
    (typeof settings?.companyName === "string" && settings.companyName.trim()) ||
    "";

  return (
    <div className="container mx-auto px-4 py-6 space-y-8 animate-in fade-in duration-200">
      <StoreLoadingSpinner fullScreen size="lg" initialStoreName={storeName} />

      {/* Hero + Category Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <Skeleton className="hidden lg:block h-[380px] rounded-xl" />
        <div className="lg:col-span-3 space-y-4">
          <div className="hidden md:flex gap-2.5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-8 w-24 rounded-lg" />
            ))}
          </div>
          <Skeleton className="h-[240px] sm:h-[330px] w-full rounded-xl" />
        </div>
      </div>

      {/* Product Grid Skeleton */}
      <div className="space-y-4">
        <Skeleton className="h-14 w-full rounded-xl" />
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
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
  );
}
