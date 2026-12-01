import Script from 'next/script';
import { isValidGaId } from '@/lib/security';

interface GoogleAnalyticsProps {
    gaId: string;
}

export function GoogleAnalytics({ gaId }: GoogleAnalyticsProps) {
    if (!gaId || !isValidGaId(gaId)) return null;
    const safeGaId = gaId.trim();

    return (
        <>
            {/* Google Analytics Script */}
            <Script
                src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(safeGaId)}`}
                strategy="afterInteractive"
            />
            <Script
                id="google-analytics"
                strategy="afterInteractive"
                dangerouslySetInnerHTML={{
                    __html: `
            window.dataLayer = window.dataLayer || [];
            window.gtag = window.gtag || function(){dataLayer.push(arguments);};
            window.__eMV_gaId = '${safeGaId}';
            gtag('js', new Date());
            gtag('config', '${safeGaId}', {
              page_path: window.location.pathname,
            });
          `,
                }}
            />
        </>
    );
}
