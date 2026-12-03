import { getCachedGeneralSettings } from '@/lib/public-data';

function inferImageMimeType(url: string): string {
  const clean = url.split('?')[0].toLowerCase();
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg';
  return 'image/png';
}

export async function buildPwaManifest() {
  const settings: any = await getCachedGeneralSettings().catch(() => ({}));

  const name =
    (typeof settings?.pwaAppName === 'string' && settings.pwaAppName.trim()) ||
    (typeof settings?.storeName === 'string' && settings.storeName.trim()) ||
    (typeof settings?.companyName === 'string' && settings.companyName.trim()) ||
    'eMotionView';

  const shortName =
    (typeof settings?.pwaShortName === 'string' && settings.pwaShortName.trim()) ||
    (name.length <= 15 ? name : name.slice(0, 15).trim());

  const description =
    (typeof settings?.seoDescription === 'string' && settings.seoDescription.trim()) ||
    (typeof settings?.storeDescription === 'string' && settings.storeDescription.trim()) ||
    'AI-Powered Product Recommendations';

  const customLogo =
    typeof settings?.pwaLogo === 'string' && settings.pwaLogo.trim()
      ? settings.pwaLogo.trim()
      : '';

  const icons = customLogo
    ? [
        {
          src: customLogo,
          sizes: '192x192',
          type: inferImageMimeType(customLogo),
          purpose: 'any',
        },
        {
          src: customLogo,
          sizes: '512x512',
          type: inferImageMimeType(customLogo),
          purpose: 'any',
        },
        {
          src: customLogo,
          sizes: '512x512',
          type: inferImageMimeType(customLogo),
          purpose: 'maskable',
        },
      ]
    : [
        {
          src: '/icon-192.png',
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/icon-512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/icon-512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ];

  const isDarkDefault = settings?.defaultTheme === 'dark';

  return {
    name,
    short_name: shortName,
    description,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: isDarkDefault ? '#000000' : '#ffffff',
    theme_color: isDarkDefault ? '#000000' : '#ffffff',
    icons,
  };
}
