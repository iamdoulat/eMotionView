import { StoreLoadingSpinner } from "@/components/store-loading-spinner";
import { Skeleton } from "@/components/ui/skeleton";
import { getCachedGeneralSettings } from "@/lib/public-data";

export default async function AdminLoading() {
  const settings: any = await getCachedGeneralSettings().catch(() => ({}));
  const storeName =
    (typeof settings?.storeName === "string" && settings.storeName.trim()) ||
    (typeof settings?.companyName === "string" && settings.companyName.trim()) ||
    "";

  return (
    <div className="p-6 space-y-6 animate-in fade-in duration-200">
      <StoreLoadingSpinner fullScreen size="lg" initialStoreName={storeName} />
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-48" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-80 w-full rounded-xl" />
    </div>
  );
}
