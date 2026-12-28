import { NextRequest, NextResponse } from 'next/server';
import { promises as fs } from 'fs';
import { resolve } from 'path';
import { requireAdmin } from '@/lib/server-auth';
import { decryptSecret, encryptSecret, isMaskedSecret } from '@/lib/crypto';
import { assertSafeEnvValue, assertSafePublicUrl } from '@/lib/security-server';
import { clearR2Cache } from '@/lib/r2-server';
import { resetMongoCache } from '@/lib/mongodb';

const ENV_PATH = resolve(process.cwd(), '.env');

const ALLOWED_ENV_KEYS = new Set([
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
]);

const SECRET_ENV_KEYS = new Set(['MONGODB_URI', 'R2_ACCESS_KEY', 'R2_SECRET_KEY']);

function parseEnv(content: string): Map<string, string> {
  const vars = new Map<string, string>();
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
    vars.set(key, value);
  }
  return vars;
}

function serializeEnv(vars: Map<string, string>, originalContent: string): string {
  const lines = originalContent.split('\n');
  const updatedLines: string[] = [];
  const updatedKeys = new Set<string>();

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      updatedLines.push(line);
      continue;
    }
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) {
      updatedLines.push(line);
      continue;
    }
    const key = trimmed.slice(0, eqIdx).trim();
    if (vars.has(key)) {
      const value = vars.get(key)!;
      const escaped = value.includes(' ') || value.includes('#') || value.includes("'") ? `"${value}"` : value;
      updatedLines.push(`${key}=${escaped}`);
      updatedKeys.add(key);
    } else {
      updatedLines.push(line);
    }
  }

  for (const [key, value] of vars) {
    if (!updatedKeys.has(key)) {
      const escaped = value.includes(' ') || value.includes('#') || value.includes("'") ? `"${value}"` : value;
      updatedLines.push(`${key}=${escaped}`);
    }
  }

  return updatedLines.join('\n') + '\n';
}

const STORAGE_ENV_KEYS: Record<string, string> = {
  R2_ENDPOINT: 'endpoint',
  R2_ACCESS_KEY: 'accessKey',
  R2_SECRET_KEY: 'secretKey',
  R2_BUCKET: 'bucket',
  R2_PUBLIC_URL: 'publicUrl',
};

const DATABASE_ENV_KEYS: Record<string, string> = {
  MONGODB_URI: 'uri',
  MONGODB_DB: 'dbName',
};

async function saveEncryptedToMongoDB(vars: Record<string, string>): Promise<Record<string, string>> {
  const resolvedPlaintext: Record<string, string> = {};
  try {
    const { getMongoDb } = await import('@/lib/mongodb');
    const db = await getMongoDb();

    // 1. Storage settings (encrypt R2 credentials at rest)
    const storageFieldsPresent = Object.keys(STORAGE_ENV_KEYS).some((k) => vars[k] !== undefined);
    if (storageFieldsPresent) {
      const prevStorage = await db.collection('settings').findOne({ _id: 'storage' } as any);
      const storageData: Record<string, any> = { updatedAt: new Date().toISOString() };

      for (const [envKey, dbField] of Object.entries(STORAGE_ENV_KEYS)) {
        const incoming = vars[envKey];
        if (incoming === undefined) continue;

        if (envKey === 'R2_ACCESS_KEY' || envKey === 'R2_SECRET_KEY') {
          if (isMaskedSecret(incoming)) {
            const existingPlain = decryptSecret(prevStorage?.[dbField]) || process.env[envKey] || '';
            if (existingPlain) {
              storageData[dbField] = encryptSecret(existingPlain);
              resolvedPlaintext[envKey] = existingPlain;
            }
          } else if (incoming.trim()) {
            storageData[dbField] = encryptSecret(incoming.trim());
            resolvedPlaintext[envKey] = incoming.trim();
          } else {
            storageData[dbField] = '';
          }
        } else {
          storageData[dbField] = incoming.trim();
          resolvedPlaintext[envKey] = incoming.trim();
        }
      }

      await db.collection('settings').updateOne(
        { _id: 'storage' } as any,
        { $set: storageData },
        { upsert: true }
      );
      clearR2Cache();
    }

    // 2. Database settings (encrypt MongoDB URI at rest)
    const dbFieldsPresent = Object.keys(DATABASE_ENV_KEYS).some((k) => vars[k] !== undefined);
    if (dbFieldsPresent) {
      const prevDb = await db.collection('settings').findOne({ _id: 'database' } as any);
      const dbData: Record<string, any> = { updatedAt: new Date().toISOString() };

      if (vars['MONGODB_URI'] !== undefined) {
        const incomingUri = vars['MONGODB_URI'];
        if (isMaskedSecret(incomingUri)) {
          const existingUri = decryptSecret(prevDb?.uri) || process.env.MONGODB_URI || '';
          if (existingUri) {
            dbData.uri = encryptSecret(existingUri);
            resolvedPlaintext['MONGODB_URI'] = existingUri;
          }
        } else if (incomingUri.trim()) {
          dbData.uri = encryptSecret(incomingUri.trim());
          resolvedPlaintext['MONGODB_URI'] = incomingUri.trim();
        }
      }
      if (vars['MONGODB_DB'] !== undefined) {
        dbData.dbName = vars['MONGODB_DB'].trim();
        resolvedPlaintext['MONGODB_DB'] = vars['MONGODB_DB'].trim();
      }

      await db.collection('settings').updateOne(
        { _id: 'database' } as any,
        { $set: dbData },
        { upsert: true }
      );
      await resetMongoCache();
    }
  } catch (error) {
    console.error('Failed to save encrypted settings to MongoDB:', error);
  }
  return resolvedPlaintext;
}

export async function POST(req: NextRequest) {
  const adminUser = await requireAdmin(req);
  if (!adminUser || adminUser.role !== 'Admin') {
    return NextResponse.json({ success: false, error: 'Forbidden: Super Admin access required' }, { status: adminUser ? 403 : 401 });
  }

  try {
    const body = await req.json();
    const rawVars: Record<string, unknown> = body?.vars && typeof body.vars === 'object' ? { ...body.vars } : {};

    // Backward compatibility with legacy field names
    if (body?.endpoint) rawVars['R2_ENDPOINT'] = body.endpoint;
    if (body?.accessKey) rawVars['R2_ACCESS_KEY'] = body.accessKey;
    if (body?.secretKey) rawVars['R2_SECRET_KEY'] = body.secretKey;
    if (body?.bucket) rawVars['R2_BUCKET'] = body.bucket;
    if (body?.publicUrl !== undefined) rawVars['R2_PUBLIC_URL'] = body.publicUrl;

    const sanitizedVars: Record<string, string> = {};
    for (const [key, val] of Object.entries(rawVars)) {
      if (!ALLOWED_ENV_KEYS.has(key)) {
        return NextResponse.json({ success: false, error: `Disallowed env key: ${key}` }, { status: 400 });
      }
      if (typeof val !== 'string') continue;
      assertSafeEnvValue(key, val);
      sanitizedVars[key] = val;
    }

    if (sanitizedVars.R2_ENDPOINT && !isMaskedSecret(sanitizedVars.R2_ENDPOINT)) {
      await assertSafePublicUrl(sanitizedVars.R2_ENDPOINT, { requireHttps: true });
    }
    if (sanitizedVars.R2_PUBLIC_URL && sanitizedVars.R2_PUBLIC_URL.trim()) {
      await assertSafePublicUrl(sanitizedVars.R2_PUBLIC_URL, { requireHttps: true });
    }

    const resolvedPlaintext = await saveEncryptedToMongoDB(sanitizedVars);

    // Sync local .env cleanly without writing masked placeholders or newline injections
    try {
      let originalContent = '';
      try {
        originalContent = await fs.readFile(ENV_PATH, 'utf-8');
      } catch {}

      const existing = parseEnv(originalContent);

      for (const [key, value] of Object.entries(sanitizedVars)) {
        if (!value) continue;
        if (SECRET_ENV_KEYS.has(key) && isMaskedSecret(value)) {
          const resolved = resolvedPlaintext[key];
          if (resolved) existing.set(key, assertSafeEnvValue(key, resolved));
        } else if (!isMaskedSecret(value)) {
          existing.set(key, assertSafeEnvValue(key, value));
        }
      }

      await fs.writeFile(ENV_PATH, serializeEnv(existing, originalContent || ''), 'utf-8');
    } catch {
      // Expected on read-only production filesystems (e.g. Vercel)
    }

    return NextResponse.json({ success: true, encryptedAtRest: true });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to save configuration' },
      { status: 400 }
    );
  }
}
