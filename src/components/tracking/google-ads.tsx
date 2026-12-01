import Script from 'next/script';
import { isValidGoogleAdsId } from '@/lib/security';

interface GoogleAdsProps {
  adsId: string;
  conversionLabel?: string;
  gaAlreadyLoaded?: boolean;
}

export function GoogleAds({ adsId, conversionLabel, gaAlreadyLoaded = false }: GoogleAdsProps) {
  if (!adsId || !isValidGoogleAdsId(adsId)) return null;
  const safeAdsId = adsId.trim();
  const safeLabel = conversionLabel && /^[A-Za-z0-9_-]{3,60}$/.test(conversionLabel.trim())
    ? conversionLabel.trim()
    : '';
  const target = safeLabel ? `${safeAdsId}/${safeLabel}` : safeAdsId;

  return (
    <>
      {!gaAlreadyLoaded && (
        <Script
          src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(safeAdsId)}`}
          strategy="afterInteractive"
        />
      )}
      <Script
        id="google-ads-tag"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: `
            window.dataLayer = window.dataLayer || [];
            window.gtag = window.gtag || function(){dataLayer.push(arguments);};
            ${!gaAlreadyLoaded ? "gtag('js', new Date());" : ""}
            gtag('config', '${safeAdsId}');
            window.__eMV_googleAdsTarget = '${target}';
          `,
        }}
      />
    </>
  );
}
