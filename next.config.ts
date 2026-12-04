
import path from 'node:path';
import type {NextConfig} from 'next';

const withPWA = require('@ducanh2912/next-pwa').default({
  dest: 'public',
  register: true,
  skipWaiting: true,
  disable: process.env.NODE_ENV === 'development',
});

// Suppress the flaky unhandledRejection from next-pwa probing for pages/_document
// in App Router-only projects (Next.js 15 + @ducanh2912/next-pwa compatibility)
if (typeof process !== 'undefined') {
  process.on('unhandledRejection', (err: any) => {
    if (err?.type === 'PageNotFoundError' || err?.message?.includes('_document')) return;
    throw err;
  });
}

const isProd = process.env.NODE_ENV === 'production';

const cspDirectives = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? '' : " 'unsafe-eval'"} https://www.googletagmanager.com https://www.google-analytics.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://connect.facebook.net https://analytics.tiktok.com https://apis.google.com https://accounts.google.com https://www.google.com https://www.gstatic.com https://challenges.cloudflare.com https://*.firebaseapp.com https://embed.tawk.to https://*.tawk.to https://cdn.jsdelivr.net`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://embed.tawk.to https://*.tawk.to",
  "font-src 'self' data: https://fonts.gstatic.com https://embed.tawk.to https://*.tawk.to",
  "img-src 'self' data: blob: https:",
  "media-src 'self' https://embed.tawk.to https://*.tawk.to",
  "connect-src 'self' https: wss:",
  "frame-src 'self' https://www.google.com https://recaptcha.google.com https://challenges.cloudflare.com https://maps.google.com https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com https://www.googletagmanager.com https://td.doubleclick.net https://*.firebaseapp.com https://accounts.google.com https://embed.tawk.to https://*.tawk.to https://tawk.to",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://tokenized.pay.bka.sh https://tokenized.sandbox.bka.sh https://securepay.sslcommerz.com https://sandbox.sslcommerz.com",
  ...(isProd ? ["upgrade-insecure-requests"] : []),
].join('; ');

const nextConfig: NextConfig = {
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  poweredByHeader: false,
  serverExternalPackages: ['mongodb', 'sanitize-html'],
  experimental: {
    optimizePackageImports: ['lucide-react', 'date-fns', 'recharts'],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          { key: 'Content-Security-Policy', value: cspDirectives },
          ...(isProd
            ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]
            : []),
        ],
      },
    ];
  },
  webpack(config, { isServer }) {
    config.experiments = { ...config.experiments, asyncWebAssembly: true };
    
    // Add node: protocol externals — safely handle any existing externals type
    const extra = ["node:process", "node:stream", "node:crypto"];
    if (Array.isArray(config.externals)) {
      config.externals = [...config.externals, ...extra];
    } else if (config.externals) {
      config.externals = [config.externals, ...extra];
    } else {
      config.externals = extra;
    }

    if (!isServer) {
      // Stub server-only modules on the client bundle so webpack doesn't
      // trace into node:crypto / mongodb driver / server-only helpers.
      const cwd = process.cwd();
      const cryptoStubPath = path.resolve(cwd, 'src/lib/crypto-stub.ts');
      const cryptoRealFile = path.resolve(cwd, 'src/lib/crypto.ts');
      const mongoRealFile = path.resolve(cwd, 'src/lib/mongodb.ts');

      config.resolve.alias = {
        ...config.resolve.alias,
        '@/lib/crypto': cryptoStubPath,
        [cryptoRealFile]: cryptoStubPath,
        [cryptoRealFile.replace(/\\/g, '/')]: cryptoStubPath,
        '@/lib/mongodb': false,
        [mongoRealFile]: false,
        [mongoRealFile.replace(/\\/g, '/')]: false,
      };
      config.resolve.fallback = {
        ...config.resolve.fallback,
        net: false,
        tls: false,
        fs: false,
        'fs/promises': false,
        child_process: false,
        dns: false,
        'dns/promises': false,
        'timers/promises': false,
        os: false,
        path: false,
        crypto: false,
        'node:crypto': false,
        socks: false,
        'mongodb-client-encryption': false,
        aws4: false,
        kerberos: false,
        '@mongodb-js/zstd': false,
        snappy: false,
        '@aws-sdk/credential-providers': false,
        'gcp-metadata': false,
      };
    }

    return config;
  },
  env: {
    NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    NEXT_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  eslint: {
    ignoreDuringBuilds: false,
  },
  images: {
    localPatterns: [
      {
        pathname: '/api/r2/proxy',
      },
      {
        pathname: '/**',
      },
    ],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
      {
        protocol: 'https',
        hostname: 'placehold.co',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'firebasestorage.googleapis.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '*.r2.cloudflarestorage.com',
        port: '',
        pathname: '/**',
      },
    ],
  },
};

export default withPWA(nextConfig);
