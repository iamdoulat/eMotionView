import { NextRequest, NextResponse } from 'next/server';
import { MongoClient } from 'mongodb';
import { requireAdmin } from '@/lib/server-auth';
import { decryptSecret, isMaskedSecret } from '@/lib/crypto';
import { getMongoDb } from '@/lib/mongodb';

export async function POST(req: NextRequest) {
  const adminUser = await requireAdmin(req);
  if (!adminUser || adminUser.role !== 'Admin') {
    return NextResponse.json({ success: false, error: 'Forbidden: Super Admin access required' }, { status: adminUser ? 403 : 401 });
  }

  let client: MongoClient | null = null;
  try {
    const body = await req.json();
    let uri = typeof body?.uri === 'string' ? body.uri.trim() : '';
    const dbName = typeof body?.db === 'string' ? body.db.trim() : '';

    // Resolve existing stored/decrypted URI when client sends masked value
    if (!uri || isMaskedSecret(uri)) {
      try {
        const curDb = await getMongoDb();
        const saved = await curDb.collection('settings').findOne({ _id: 'database' } as any);
        uri = decryptSecret(saved?.uri) || process.env.MONGODB_URI || '';
      } catch {
        uri = process.env.MONGODB_URI || '';
      }
    }

    if (!uri || (!uri.startsWith('mongodb://') && !uri.startsWith('mongodb+srv://'))) {
      return NextResponse.json(
        { success: false, error: 'A valid mongodb:// or mongodb+srv:// URI is required.' },
        { status: 400 }
      );
    }

    // Block targeting cloud metadata endpoint
    if (uri.includes('169.254.169.254') || uri.toLowerCase().includes('metadata.google.internal')) {
      return NextResponse.json({ success: false, error: 'Disallowed target host.' }, { status: 400 });
    }

    const startTime = performance.now();
    client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
    });
    await client.connect();
    const db = client.db(dbName || 'test');
    await db.command({ ping: 1 });
    const latency = Math.round(performance.now() - startTime);

    return NextResponse.json({ success: true, latency, dbName: db.databaseName });
  } catch (error: any) {
    return NextResponse.json(
      {
        success: false,
        error: error?.message || 'Database connection test failed. Verify URI and network access.',
      },
      { status: 500 }
    );
  } finally {
    if (client) {
      await client.close().catch(() => {});
    }
  }
}
