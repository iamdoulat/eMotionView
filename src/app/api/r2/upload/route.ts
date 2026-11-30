import { NextRequest, NextResponse } from 'next/server';
import { uploadFile } from '@/lib/r2-server';
import { requireAdmin } from '@/lib/server-auth';
import { sanitizeR2Key } from '@/lib/security-server';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'application/pdf',
  'video/mp4',
  'video/webm',
]);

const DISALLOWED_EXTENSIONS = new Set([
  '.html',
  '.htm',
  '.xhtml',
  '.svg',
  '.svgz',
  '.js',
  '.mjs',
  '.cjs',
  '.php',
  '.asp',
  '.aspx',
  '.jsp',
  '.sh',
  '.bat',
  '.cmd',
  '.exe',
  '.dll',
  '.xml',
]);

export async function POST(req: NextRequest) {
  const adminUser = await requireAdmin(req);
  if (!adminUser) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    const rawKey = formData.get('key') as string | null;
    const contentType = ((formData.get('contentType') as string) || file?.type || '').toLowerCase().trim();

    if (!file || !rawKey) {
      return NextResponse.json({ success: false, error: 'file and key are required' }, { status: 400 });
    }

    const safeKey = sanitizeR2Key(rawKey);
    if (!safeKey) {
      return NextResponse.json({ success: false, error: 'Invalid object key' }, { status: 400 });
    }

    const lowerKey = safeKey.toLowerCase();
    for (const ext of DISALLOWED_EXTENSIONS) {
      if (lowerKey.endsWith(ext)) {
        return NextResponse.json(
          { success: false, error: `File extension ${ext} is blocked for security reasons.` },
          { status: 400 }
        );
      }
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { success: false, error: 'File exceeds maximum allowed upload limit (10 MB).' },
        { status: 413 }
      );
    }

    if (!ALLOWED_MIME_TYPES.has(contentType)) {
      return NextResponse.json(
        { success: false, error: 'Unsupported or potentially unsafe file MIME type.' },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const url = await uploadFile(safeKey, buffer, contentType);
    return NextResponse.json({ success: true, url });
  } catch {
    return NextResponse.json({ success: false, error: 'Upload failed' }, { status: 500 });
  }
}
