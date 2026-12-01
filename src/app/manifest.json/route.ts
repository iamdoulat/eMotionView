import { NextResponse } from 'next/server';
import { buildPwaManifest } from '@/lib/pwa-manifest';

export const dynamic = 'force-dynamic';

export async function GET() {
  const manifest = await buildPwaManifest();
  return new NextResponse(JSON.stringify(manifest, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
    },
  });
}
