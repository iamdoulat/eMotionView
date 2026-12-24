
import type { Metadata, Viewport } from 'next';
import { Inter, Space_Grotesk } from 'next/font/google';
import './globals.css';
import { cn } from '@/lib/utils';
import { Header } from '@/components/layout/header';
import { Footer } from '@/components/layout/footer';
import { Toaster } from "@/components/ui/toaster";
import { MobileNavbar } from '@/components/layout/mobile-navbar';
import { VisitorTracker } from '@/components/visitor-tracker';
import {
  getCachedCategories,
  getCachedGeneralSettings,
  getCachedTopbarSettings,
  getCachedTrackingSettings,
} from '@/lib/public-data';
import { buildCategoryMenuTree, type CategoryMenuItem } from '@/lib/category-hierarchy';
import { GoogleTagManager, GoogleTagManagerNoScript } from '@/components/tracking/google-tag-manager';
import { GoogleAnalytics } from '@/components/tracking/google-analytics';
import { GoogleAds } from '@/components/tracking/google-ads';
import { FacebookPixel } from '@/components/tracking/facebook-pixel';
import { TikTokPixel } from '@/components/tracking/tiktok-pixel';
import { CustomHeadCode, CustomBodyOrFooterCode } from '@/components/tracking/custom-code-inserter';
import { RoutePageViewTracker } from '@/components/tracking/route-page-view-tracker';
import { DataLayerProvider } from '@/components/tracking/data-layer';
import { NavigationLoader } from '@/components/navigation-loader';
import { MaintenanceGate } from '@/components/maintenance-gate';
import { TawkChat } from '@/components/tawk-chat';
import { WhatsAppChat } from '@/components/whatsapp-chat';
import { RecentPurchaseNotification } from '@/components/recent-purchase-notification';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
});

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-space-grotesk',
});


export async function generateMetadata(): Promise<Metadata> {
  const generalSettings: any = await getCachedGeneralSettings().catch(() => ({}));

  const siteTitle = generalSettings.browserTitle || generalSettings.storeName || generalSettings.companyName || 'eMotionView';
  const siteDesc = generalSettings.seoDescription || generalSettings.storeDescription || 'AI-Powered Product Recommendations';
  const keywords = generalSettings.seoKeywords
    ? generalSettings.seoKeywords.split(',').map((k: string) => k.trim()).filter(Boolean)
    : undefined;
  const customFavicon =
    typeof generalSettings.favicon === 'string' &&
    generalSettings.favicon.trim() &&
    generalSettings.favicon.trim() !== '/favicon.ico'
      ? generalSettings.favicon.trim()
      : '';
  const pwaAppName =
    (typeof generalSettings.pwaAppName === 'string' && generalSettings.pwaAppName.trim()) ||
    generalSettings.storeName ||
    generalSettings.companyName ||
    'eMotionView';
  const pwaLogo =
    typeof generalSettings.pwaLogo === 'string' && generalSettings.pwaLogo.trim()
      ? generalSettings.pwaLogo.trim()
      : '';
  const ogImg = generalSettings.ogImage;
  const robots = generalSettings.robotsIndex === false
    ? { index: false, follow: false }
    : { index: true, follow: true };
  let metadataBase: URL | undefined = undefined;
  if (generalSettings.canonicalUrl) {
    try {
      metadataBase = new URL(generalSettings.canonicalUrl);
    } catch {}
  }

  const resolveIconUrl = (url: string): string => {
    if (!url) return '';
    if (/^https?:\/\//i.test(url)) return url;
    if (metadataBase) {
      try {
        return new URL(url, metadataBase).href;
      } catch {}
    }
    return url;
  };

  const primaryIcon = resolveIconUrl(customFavicon || pwaLogo);
  const secondaryIcon = resolveIconUrl(pwaLogo || customFavicon);
  const hasCustomIcon = Boolean(primaryIcon);

  return {
    metadataBase,
    title: {
      default: siteTitle,
      template: `%s ${generalSettings.titleSeparator || '|'} ${generalSettings.storeName || 'eMotionView'}`,
    },
    description: siteDesc,
    keywords,
    robots,
    manifest: '/manifest.webmanifest',
    other: {
      'apple-mobile-web-app-capable': 'yes',
      'apple-mobile-web-app-title': pwaAppName,
    },
    icons: hasCustomIcon
      ? {
          icon: [
            { url: primaryIcon, sizes: 'any' },
            { url: secondaryIcon, sizes: '48x48' },
            { url: secondaryIcon, sizes: '192x192' },
            { url: secondaryIcon, sizes: '512x512' },
          ],
          shortcut: [{ url: primaryIcon }],
          apple: [{ url: secondaryIcon, sizes: '180x180' }],
        }
      : {
          icon: [
            { url: '/favicon.ico', sizes: 'any' },
            { url: '/icon.png', type: 'image/png', sizes: '32x32' },
            { url: '/icon-192.png', type: 'image/png', sizes: '192x192' },
            { url: '/icon-512.png', type: 'image/png', sizes: '512x512' },
          ],
          shortcut: [{ url: '/favicon.ico' }],
          apple: [{ url: '/apple-icon.png', sizes: '180x180', type: 'image/png' }],
        },
    openGraph: {
      title: siteTitle,
      description: siteDesc,
      locale: String(generalSettings.defaultLanguage || 'en').replace('-', '_'),
      ...(ogImg ? { images: [{ url: ogImg }] } : {}),
    },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

const defaultSettings = {
  logo: '',
  logoWidth: 180,
  logoHeight: 54,
  companyName: 'Online Store',
  storeName: 'Online Store',
  favicon: '/favicon.ico',
  defaultLanguage: 'en',
  defaultTheme: 'system' as 'light' | 'dark' | 'system',
};

const defaultTrackingSettings = {
  gtmId: '',
  gtmEnabled: false,
  gaId: '',
  gaEnabled: false,
  googleAdsId: '',
  googleAdsConversionLabel: '',
  googleAdsEnabled: false,
  fbPixelId: '',
  fbPixelEnabled: false,
  tiktokPixelId: '',
  tiktokPixelEnabled: false,
  customHeadCode: '',
  customHeadEnabled: false,
  customBodyCode: '',
  customBodyEnabled: false,
  customFooterCode: '',
  customFooterEnabled: false,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let settings = defaultSettings;
  let trackingSettings = defaultTrackingSettings;
  let initialTopbarSettings: any = null;
  let initialCategories: CategoryMenuItem[] = [];

  try {
    const [generalData, trackingData, topbarData, categoriesData] = await Promise.all([
      getCachedGeneralSettings(),
      getCachedTrackingSettings(),
      getCachedTopbarSettings(),
      getCachedCategories(),
    ]);
    if (generalData && Object.keys(generalData).length > 0) {
      settings = { ...defaultSettings, ...generalData };
    }
    if (trackingData && Object.keys(trackingData).length > 0) {
      trackingSettings = { ...defaultTrackingSettings, ...trackingData };
    }
    initialTopbarSettings = topbarData;
    initialCategories = buildCategoryMenuTree(categoriesData || []);
  } catch (error) {
    console.warn("Could not fetch layout settings. Using default values.", error);
  }

  const siteLanguage =
    typeof (settings as any).defaultLanguage === 'string' && (settings as any).defaultLanguage.trim()
      ? (settings as any).defaultLanguage.trim()
      : 'en';
  const rawDefaultTheme = (settings as any).defaultTheme;
  const siteDefaultTheme: 'light' | 'dark' | 'system' =
    rawDefaultTheme === 'light' || rawDefaultTheme === 'dark' || rawDefaultTheme === 'system'
      ? rawDefaultTheme
      : 'system';

  const resolvedStoreName =
    (typeof (settings as any).storeName === 'string' && (settings as any).storeName.trim()) ||
    (typeof settings.companyName === 'string' && settings.companyName.trim()) ||
    'Online Store';

  return (
    <html
      lang={siteLanguage}
      data-default-theme={siteDefaultTheme}
      data-store-name={resolvedStoreName}
      className={cn("h-full", inter.variable, spaceGrotesk.variable)}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{localStorage.setItem('eMV_storeName',${JSON.stringify(resolvedStoreName)});}catch(e){};try{var dt=${JSON.stringify(siteDefaultTheme)};var t=localStorage.getItem('theme');var d=t==='dark'||(t!=='light'&&(dt==='dark'||(dt==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches)));var root=document.documentElement;root.classList.toggle('dark',d);root.style.colorScheme=d?'dark':'light';var sc=d?'#000000':'#ffffff';var ab=d?'black':'default';var upsert=function(id,name,val){var el=document.getElementById(id)||document.head.querySelector('meta[name="'+name+'"]');if(el){el.id=id;el.removeAttribute('media');el.setAttribute('content',val);}else{var m=document.createElement('meta');m.id=id;m.name=name;m.content=val;document.head.appendChild(m);}};upsert('emv-theme-color','theme-color',sc);upsert('emv-apple-status-bar','apple-mobile-web-app-status-bar-style',ab);upsert('emv-ms-navbutton-color','msapplication-navbutton-color',sc);}catch(e){};try{if('serviceWorker' in navigator){navigator.serviceWorker.getRegistrations().then(function(r){for(var i=0;i<r.length;i++){var u=(r[i].active&&r[i].active.scriptURL)||(r[i].installing&&r[i].installing.scriptURL)||(r[i].waiting&&r[i].waiting.scriptURL)||'';${
              process.env.NODE_ENV !== 'production'
                ? "r[i].unregister().catch(function(){});"
                : "if(u.indexOf('/firebase-messaging-sw.js')!==-1){r[i].unregister().catch(function(){});}else if(u.indexOf('/sw.js')!==-1){r[i].update().catch(function(){});}"
            }}}).catch(function(){});}}catch(e){}})();`,
          }}
        />
        {/* Google Tag Manager */}
        {trackingSettings.gtmEnabled && trackingSettings.gtmId && (
          <GoogleTagManager gtmId={trackingSettings.gtmId} />
        )}

        {/* Google Analytics 4 */}
        {trackingSettings.gaEnabled && trackingSettings.gaId && (
          <GoogleAnalytics gaId={trackingSettings.gaId} />
        )}

        {/* Google Ads Conversion Tag */}
        {trackingSettings.googleAdsEnabled && trackingSettings.googleAdsId && (
          <GoogleAds
            adsId={trackingSettings.googleAdsId}
            conversionLabel={trackingSettings.googleAdsConversionLabel}
            gaAlreadyLoaded={Boolean(trackingSettings.gaEnabled && trackingSettings.gaId)}
          />
        )}

        {/* Meta Pixel (Facebook Ads) */}
        {trackingSettings.fbPixelEnabled && trackingSettings.fbPixelId && (
          <FacebookPixel pixelId={trackingSettings.fbPixelId} />
        )}

        {/* TikTok Pixel */}
        {trackingSettings.tiktokPixelEnabled && trackingSettings.tiktokPixelId && (
          <TikTokPixel pixelId={trackingSettings.tiktokPixelId} />
        )}

        {/* Custom Header Code */}
        <CustomHeadCode
          code={trackingSettings.customHeadCode}
          enabled={trackingSettings.customHeadEnabled}
        />

        {settings.favicon && (
          <link rel="icon" href={settings.favicon} sizes="any" />
        )}
      </head>
      <body className="font-body antialiased min-h-screen flex flex-col" suppressHydrationWarning>
        {/* Google Tag Manager Noscript (Top of Body) */}
        {trackingSettings.gtmEnabled && trackingSettings.gtmId && (
          <GoogleTagManagerNoScript gtmId={trackingSettings.gtmId} />
        )}

        {/* Custom Body (Top) Code */}
        <CustomBodyOrFooterCode
          slot="body"
          code={trackingSettings.customBodyCode}
          enabled={trackingSettings.customBodyEnabled}
        />

        <DataLayerProvider>
          <RoutePageViewTracker />
          <NavigationLoader />
          <MaintenanceGate
            maintenanceEnabled={Boolean((settings as any).maintenanceMode)}
            title={(settings as any).maintenanceTitle}
            message={(settings as any).maintenanceMessage}
            estimatedTime={(settings as any).maintenanceEstimatedTime}
            allowAdminAccess={(settings as any).maintenanceAllowAdminAccess !== false}
            storeName={(settings as any).storeName || settings.companyName}
            logoUrl={settings.logo}
            phone={(settings as any).phone}
            email={(settings as any).email}
          >
            <Header
              logoUrl={settings.logo}
              logoWidth={Number((settings as any).logoWidth) || 180}
              logoHeight={Number((settings as any).logoHeight) || 54}
              companyName={(settings as any).storeName || settings.companyName}
              initialTopbarSettings={initialTopbarSettings}
              initialCategories={initialCategories}
            />
            <main className="flex-1 pb-6 md:pb-0">
              <VisitorTracker>{children}</VisitorTracker>
            </main>
            <Footer />
            <MobileNavbar />
          </MaintenanceGate>
          {(() => {
            const rawProvider = (settings as any).liveChatProvider;
            const tawkEnabled = Boolean((settings as any).tawkEnabled);
            const whatsappUrl = (settings as any).whatsappChatUrl || process.env.NEXT_PUBLIC_WHATSAPP_CHAT_URL || '';
            const activeProvider =
              rawProvider === 'whatsapp' || rawProvider === 'tawk' || rawProvider === 'none'
                ? rawProvider
                : tawkEnabled
                  ? 'tawk'
                  : whatsappUrl
                    ? 'whatsapp'
                    : 'none';
            return (
              <>
                <TawkChat
                  enabled={activeProvider === 'tawk' && tawkEnabled}
                  chatUrl={(settings as any).tawkChatUrl || ''}
                />
                <WhatsAppChat
                  enabled={activeProvider === 'whatsapp'}
                  chatUrl={whatsappUrl}
                />
              </>
            );
          })()}
          <RecentPurchaseNotification />
          <Toaster />
        </DataLayerProvider>

        {/* Custom Footer (Bottom) Code */}
        <CustomBodyOrFooterCode
          slot="footer"
          code={trackingSettings.customFooterCode}
          enabled={trackingSettings.customFooterEnabled}
        />
      </body>
    </html>
  );
}
