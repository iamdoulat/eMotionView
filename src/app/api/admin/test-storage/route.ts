import { NextRequest, NextResponse } from 'next/server';
import { S3Client, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { requireAdmin } from '@/lib/server-auth';
import { decryptSecret, isMaskedSecret } from '@/lib/crypto';
import { assertSafePublicUrl } from '@/lib/security-server';
import { getR2Config } from '@/lib/r2-server';

export async function POST(req: NextRequest) {
  const adminUser = await requireAdmin(req);
  if (!adminUser || adminUser.role !== 'Admin') {
    return NextResponse.json({ success: false, error: 'Forbidden: Super Admin access required' }, { status: adminUser ? 403 : 401 });
  }

  try {
    const body = await req.json();
    const endpoint = typeof body?.endpoint === 'string' ? body.endpoint.trim() : '';
    let accessKey = typeof body?.accessKey === 'string' ? body.accessKey.trim() : '';
    let secretKey = typeof body?.secretKey === 'string' ? body.secretKey.trim() : '';
    const bucket = typeof body?.bucket === 'string' ? body.bucket.trim() : '';

    // Resolve stored encrypted credentials when masked placeholders are passed from Admin UI
    if (!accessKey || isMaskedSecret(accessKey) || !secretKey || isMaskedSecret(secretKey)) {
      const stored = await getR2Config().catch(() => null);
      if (!accessKey || isMaskedSecret(accessKey)) {
        accessKey = decryptSecret(stored?.accessKey) || process.env.R2_ACCESS_KEY || '';
      }
      if (!secretKey || isMaskedSecret(secretKey)) {
        secretKey = decryptSecret(stored?.secretKey) || process.env.R2_SECRET_KEY || '';
      }
    }

    if (!endpoint || !accessKey || !secretKey) {
      return NextResponse.json(
        { success: false, error: 'Endpoint, Access Key, and Secret Key are required' },
        { status: 400 }
      );
    }

    await assertSafePublicUrl(endpoint, { requireHttps: true });

    const client = new S3Client({
      region: 'auto',
      endpoint,
      credentials: {
        accessKeyId: accessKey,
        secretAccessKey: secretKey,
      },
    });

    const startTime = performance.now();
    if (bucket) {
      await client.send(new ListObjectsV2Command({ Bucket: bucket, MaxKeys: 1 }));
    } else {
      const { ListBucketsCommand } = await import('@aws-sdk/client-s3');
      await client.send(new ListBucketsCommand({}));
    }
    const latency = Math.round(performance.now() - startTime);

    return NextResponse.json({ success: true, latency, bucket: bucket || undefined });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Storage connection test failed.' },
      { status: 500 }
    );
  }
}
