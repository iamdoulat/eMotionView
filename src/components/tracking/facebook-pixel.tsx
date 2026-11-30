import Script from 'next/script';
import { isValidFbPixelId } from '@/lib/security';

interface FacebookPixelProps {
    pixelId: string;
}

export function FacebookPixel({ pixelId }: FacebookPixelProps) {
    if (!pixelId || !isValidFbPixelId(pixelId)) return null;
    const safePixelId = pixelId.trim();

    return (
        <>
            {/* Facebook Pixel Code */}
            <Script
                id="facebook-pixel"
                strategy="afterInteractive"
                dangerouslySetInnerHTML={{
                    __html: `
            !function(f,b,e,v,n,t,s)
            {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
            n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t,s)}(window, document,'script',
            'https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', '${safePixelId}');
            fbq('track', 'PageView');
          `,
                }}
            />
            <noscript>
                <img
                    height="1"
                    width="1"
                    style={{ display: 'none' }}
                    src={`https://www.facebook.com/tr?id=${encodeURIComponent(safePixelId)}&ev=PageView&noscript=1`}
                    alt=""
                />
            </noscript>
        </>
    );
}

// Extend window type for TypeScript
declare global {
    interface Window {
        fbq: (action: string, event: string, data?: Record<string, any>) => void;
    }
}
