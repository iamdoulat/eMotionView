import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { Skeleton } from "@/components/ui/skeleton";

export default function AccountLoading() {
  return (
    <div className="container mx-auto px-4 py-10 space-y-6 animate-in fade-in duration-200">
      <div className="flex items-center justify-center py-6">
        <LoadingSpinner size="lg" label="Loading your account..." />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Skeleton className="h-48 rounded-xl" />
        <Skeleton className="h-48 rounded-xl md:col-span-2" />
      </div>
    </div>
  );
}
