import { NextRequest, NextResponse } from 'next/server';
import { generateSitemapXml } from '@/lib/sitemap-generator';
import { requireAdmin } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized. Admin privileges required.' },
      { status: 401 }
    );
  }

  try {
    const result = await generateSitemapXml();
    return NextResponse.json({
      success: true,
      message: 'sitemap.xml regenerated successfully on root (public/sitemap.xml)',
      urlCount: result.count,
      filePath: '/sitemap.xml',
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to regenerate sitemap' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  return GET(req);
}
