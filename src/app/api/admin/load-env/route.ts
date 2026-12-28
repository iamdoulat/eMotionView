import { NextRequest, NextResponse } from 'next/server';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { requireAdmin } from '@/lib/server-auth';
import { decryptSecret, maskMongoUri, maskSecret } from '@/lib/crypto';
import { enforceRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ENV_PATH = resolve(process.cwd(), '.env');

function parseEnv(content: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let value = trimmed.slice(eqIdx + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    vars[key] = value;
  }
  return vars;
}

async function loadFromMongoDB(): Promise<Record<string, string>> {
  const vars: Record<string, string> = {};
  try {
    const { getMongoDb } = await import('@/lib/mongodb');
    const db = await getMongoDb();

    const dbSettings = await db.collection('settings').findOne({ _id: 'database' } as any);
    if (dbSettings?.uri) vars['MONGODB_URI'] = decryptSecret(dbSettings.uri);
    if (dbSettings?.dbName) vars['MONGODB_DB'] = dbSettings.dbName;

    const storageSettings = await db.collection('settings').findOne({ _id: 'storage' } as any);
    if (storageSettings?.endpoint) vars['R2_ENDPOINT'] = decryptSecret(storageSettings.endpoint);
    if (storageSettings?.accessKey) vars['R2_ACCESS_KEY'] = decryptSecret(storageSettings.accessKey);
    if (storageSettings?.secretKey) vars['R2_SECRET_KEY'] = decryptSecret(storageSettings.secretKey);
    if (storageSettings?.bucket) vars['R2_BUCKET'] = storageSettings.bucket;
    if (storageSettings?.publicUrl) vars['R2_PUBLIC_URL'] = storageSettings.publicUrl;
  } catch (error) {
    console.error('Failed to load settings from MongoDB:', error);
  }
  return vars;
}

export async function GET(req: NextRequest) {
  const limited = enforceRateLimit(req, 'admin:load-env', 30, 60_000);
  if (limited) return limited;

  const adminUser = await requireAdmin(req);
  if (!adminUser || adminUser.role !== 'Admin') {
    return NextResponse.json({ success: false, error: 'Forbidden: Super Admin access required' }, { status: adminUser ? 403 : 401 });
  }

  const rawVars: Record<string, string> = {};

  const envKeys = [
    'MONGODB_URI',
    'MONGODB_DB',
    'R2_ENDPOINT',
    'R2_ACCESS_KEY',
    'R2_SECRET_KEY',
    'R2_BUCKET',
    'R2_PUBLIC_URL',
    'NEXT_PUBLIC_FIREBASE_API_KEY',
    'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
    'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
    'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET',
    'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
    'NEXT_PUBLIC_FIREBASE_APP_ID',
    'NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID',
  ];

  for (const key of envKeys) {
    if (process.env[key]) rawVars[key] = process.env[key]!;
  }

  try {
    const content = await readFile(ENV_PATH, 'utf-8');
    const fileVars = parseEnv(content);
    for (const key of envKeys) {
      if (fileVars[key]) rawVars[key] = fileVars[key];
    }
  } catch {}

  try {
    const dbVars = await loadFromMongoDB();
    for (const [key, value] of Object.entries(dbVars)) {
      if (value) rawVars[key] = value;
    }
  } catch {}

  // Mask all sensitive credentials before returning to browser (never send raw secrets to client)
  const maskedVars: Record<string, string> = {
    ...rawVars,
    ...(rawVars.MONGODB_URI ? { MONGODB_URI: maskMongoUri(rawVars.MONGODB_URI) } : {}),
    ...(rawVars.R2_ACCESS_KEY ? { R2_ACCESS_KEY: maskSecret(rawVars.R2_ACCESS_KEY) } : {}),
    ...(rawVars.R2_SECRET_KEY ? { R2_SECRET_KEY: maskSecret(rawVars.R2_SECRET_KEY) } : {}),
  };

  return NextResponse.json({
    success: true,
    encryptedAtRest: true,
    hasMongoUri: Boolean(rawVars.MONGODB_URI),
    hasR2AccessKey: Boolean(rawVars.R2_ACCESS_KEY),
    hasR2SecretKey: Boolean(rawVars.R2_SECRET_KEY),
    vars: maskedVars,
  });
}
