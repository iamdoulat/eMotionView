import { getCachedGeneralSettings } from "@/lib/public-data";
import { AuthBrandingProvider } from "@/components/auth/auth-branding";

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const settings: any = await getCachedGeneralSettings().catch(() => ({}));
  const initialLogo = typeof settings?.logo === "string" ? settings.logo : "";
  const initialStoreName =
    typeof settings?.storeName === "string" && settings.storeName.trim()
      ? settings.storeName
      : typeof settings?.companyName === "string" && settings.companyName.trim()
        ? settings.companyName
        : "eMotionView";

  return (
    <AuthBrandingProvider
      initialLogo={initialLogo}
      initialStoreName={initialStoreName}
    >
      <div className="flex min-h-[calc(100vh-8rem)] items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
        <div className="w-full max-w-md space-y-8">{children}</div>
      </div>
    </AuthBrandingProvider>
  );
}
