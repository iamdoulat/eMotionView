import { StoreLoadingSpinner } from "@/components/store-loading-spinner";
import { Skeleton } from "@/components/ui/skeleton";
import { getCachedGeneralSettings } from "@/lib/public-data";

export default async function AccountLoading() {
  const settings: any = await getCachedGeneralSettings().catch(() => ({}));
  const storeName =
    (typeof settings?.storeName === "string" && settings.storeName.trim()) ||
    (typeof settings?.companyName === "string" && settings.companyName.trim()) ||
    "";

  return (
    <div className="container mx-auto px-4 py-10 space-y-6 animate-in fade-in duration-200">
      <StoreLoadingSpinner fullScreen size="lg" initialStoreName={storeName} />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Skeleton className="h-48 rounded-xl" />
        <Skeleton className="h-48 rounded-xl md:col-span-2" />
      </div>
    </div>
  );
}
