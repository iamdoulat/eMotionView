import 'server-only';
import crypto from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { BSON } from 'mongodb';
import { getMongoDb, getMongoConfig } from '@/lib/mongodb';
import { revalidatePublicCache } from '@/lib/public-data';

const { EJSON } = BSON;

export const BACKUP_DIR = path.resolve(process.cwd(), '.backups', 'mongodb');
export const BACKUP_META_COLLECTION = 'db_backups';

const EXCLUDED_COLLECTIONS = new Set<string>([BACKUP_META_COLLECTION]);
const INSERT_BATCH_SIZE = 500;

export interface BackupCollectionSummary {
  name: string;
  count: number;
}

export interface DatabaseBackupMeta {
  id: string;
  filename: string;
  label: string;
  dbName: string;
  collectionsCount: number;
  documentsCount: number;
  collections: BackupCollectionSummary[];
  sizeBytes: number;
  uncompressedBytes: number;
  createdAt: string;
  createdBy: string;
  status: 'ready' | 'missing';
  fileExists: boolean;
}

export interface DatabaseOverview {
  dbName: string;
  totalCollections: number;
  totalDocuments: number;
  dataSizeBytes: number;
  storageSizeBytes: number;
  collections: BackupCollectionSummary[];
}

export interface RestoreResult {
  dbName: string;
  mode: 'replace' | 'merge';
  collectionsRestored: number;
  documentsRestored: number;
  collections: BackupCollectionSummary[];
}

export function sanitizeBackupFilename(name: string): string {
  const base = path.basename(String(name || '').trim());
  if (!base || !/^[a-zA-Z0-9._-]+\.json(?:\.gz)?$/.test(base)) {
    throw new Error('Invalid backup filename.');
  }
  return base;
}

function getBackupFilePath(filename: string): string {
  const safe = sanitizeBackupFilename(filename);
  const resolved = path.resolve(BACKUP_DIR, safe);
  if (!resolved.startsWith(BACKUP_DIR + path.sep) && resolved !== BACKUP_DIR) {
    throw new Error('Invalid backup file path.');
  }
  return resolved;
}

async function ensureBackupDir(): Promise<void> {
  await fs.mkdir(BACKUP_DIR, { recursive: true });
}

const MAX_UNCOMPRESSED_BACKUP_BYTES = 150 * 1024 * 1024; // 150 MB safety cap against gzip bombs
const VALID_COLLECTION_RE = /^[a-zA-Z0-9_-]{2,64}$/;
const BLOCKED_COLLECTION_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isExcludedCollection(name: string): boolean {
  return (
    !name ||
    name.startsWith('system.') ||
    BLOCKED_COLLECTION_KEYS.has(name) ||
    !VALID_COLLECTION_RE.test(name) ||
    EXCLUDED_COLLECTIONS.has(name)
  );
}

export async function getDatabaseOverview(): Promise<DatabaseOverview> {
  const db = await getMongoDb();
  const cfg = await getMongoConfig().catch(() => ({ dbName: db.databaseName }));
  const colls = await db.listCollections({}, { nameOnly: true }).toArray();
  const names = colls
    .map((c) => c.name)
    .filter((name) => !isExcludedCollection(name))
    .sort((a, b) => a.localeCompare(b));

  const summaries: BackupCollectionSummary[] = await Promise.all(
    names.map(async (name) => {
      try {
        const count = await db.collection(name).estimatedDocumentCount();
        return { name, count };
      } catch {
        return { name, count: 0 };
      }
    })
  );

  let dataSizeBytes = 0;
  let storageSizeBytes = 0;
  try {
    const stats = await db.stats();
    dataSizeBytes = Number(stats.dataSize || 0);
    storageSizeBytes = Number(stats.storageSize || 0);
  } catch {}

  const totalDocuments = summaries.reduce((sum, c) => sum + c.count, 0);

  return {
    dbName: db.databaseName || cfg.dbName || 'emotionview',
    totalCollections: summaries.length,
    totalDocuments,
    dataSizeBytes,
    storageSizeBytes,
    collections: summaries,
  };
}

export async function createDatabaseBackup(
  createdBy: string,
  customLabel?: string
): Promise<DatabaseBackupMeta> {
  await ensureBackupDir();
  const db = await getMongoDb();
  const dbName = db.databaseName || 'emotionview';

  const colls = await db.listCollections({}, { nameOnly: true }).toArray();
  const names = colls
    .map((c) => c.name)
    .filter((name) => !isExcludedCollection(name))
    .sort((a, b) => a.localeCompare(b));

  const payloadCollections: Record<string, any[]> = {};
  const summaries: BackupCollectionSummary[] = [];
  let totalDocs = 0;

  for (const name of names) {
    const docs = await db.collection(name).find({}).toArray();
    payloadCollections[name] = docs;
    summaries.push({ name, count: docs.length });
    totalDocs += docs.length;
  }

  const now = new Date();
  const createdAt = now.toISOString();
  const shortId = crypto.randomBytes(3).toString('hex');
  const stamp = createdAt.replace(/[:.]/g, '-').slice(0, 19);
  const id = `bkp_${stamp}_${shortId}`;
  const filename = `backup-${stamp}-${shortId}.json.gz`;

  const backupDoc = {
    format: 'emotionview-mongodb-backup',
    version: 1,
    id,
    dbName,
    createdAt,
    createdBy: createdBy || 'admin',
    label: (customLabel || '').trim().slice(0, 80) || `Manual Backup (${stamp.replace('T', ' ')})`,
    collections: payloadCollections,
  };

  const jsonString = EJSON.stringify(backupDoc, { relaxed: false });
  const uncompressedBuffer = Buffer.from(jsonString, 'utf-8');
  const compressedBuffer = gzipSync(uncompressedBuffer, { level: 6 });

  const filePath = getBackupFilePath(filename);
  await fs.writeFile(filePath, compressedBuffer);

  const meta: DatabaseBackupMeta = {
    id,
    filename,
    label: backupDoc.label,
    dbName,
    collectionsCount: summaries.length,
    documentsCount: totalDocs,
    collections: summaries,
    sizeBytes: compressedBuffer.byteLength,
    uncompressedBytes: uncompressedBuffer.byteLength,
    createdAt,
    createdBy: createdBy || 'admin',
    status: 'ready',
    fileExists: true,
  };

  await db.collection(BACKUP_META_COLLECTION).replaceOne(
    { _id: id as any },
    { ...meta, _id: id as any },
    { upsert: true }
  );

  return meta;
}

export async function listDatabaseBackups(): Promise<DatabaseBackupMeta[]> {
  const diskFiles = new Map<string, { sizeBytes: number; mtimeIso: string }>();
  try {
    await ensureBackupDir();
    const entries = await fs.readdir(BACKUP_DIR);
    await Promise.all(
      entries
        .filter((f) => /^[a-zA-Z0-9._-]+\.json(?:\.gz)?$/.test(f))
        .map(async (f) => {
          try {
            const st = await fs.stat(path.join(BACKUP_DIR, f));
            if (st.isFile()) {
              diskFiles.set(f, {
                sizeBytes: st.size,
                mtimeIso: st.mtime.toISOString(),
              });
            }
          } catch {}
        })
    );
  } catch {}

  const db = await getMongoDb();
  const dbDocs = await db
    .collection(BACKUP_META_COLLECTION)
    .find({})
    .sort({ createdAt: -1 })
    .toArray();

  const knownFiles = new Set<string>();
  const results: DatabaseBackupMeta[] = [];

  for (const d of dbDocs as any[]) {
    const filename = String(d.filename || '');
    if (filename) knownFiles.add(filename);
    const disk = filename ? diskFiles.get(filename) : undefined;
    const fileExists = Boolean(disk);
    results.push({
      id: String(d.id || d._id),
      filename,
      label: String(d.label || filename || 'Backup'),
      dbName: String(d.dbName || db.databaseName || 'emotionview'),
      collectionsCount: Number(d.collectionsCount || (Array.isArray(d.collections) ? d.collections.length : 0)),
      documentsCount: Number(d.documentsCount || 0),
      collections: Array.isArray(d.collections) ? d.collections : [],
      sizeBytes: disk ? disk.sizeBytes : Number(d.sizeBytes || 0),
      uncompressedBytes: Number(d.uncompressedBytes || 0),
      createdAt: String(d.createdAt || disk?.mtimeIso || new Date().toISOString()),
      createdBy: String(d.createdBy || 'admin'),
      status: fileExists ? 'ready' : 'missing',
      fileExists,
    });
  }

  // Register any orphan backup files found on disk that aren't in metadata collection
  for (const [filename, info] of diskFiles.entries()) {
    if (knownFiles.has(filename)) continue;
    const id = `disk_${filename.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
    const entry: DatabaseBackupMeta = {
      id,
      filename,
      label: filename.replace(/\.json(?:\.gz)?$/, ''),
      dbName: db.databaseName || 'emotionview',
      collectionsCount: 0,
      documentsCount: 0,
      collections: [],
      sizeBytes: info.sizeBytes,
      uncompressedBytes: 0,
      createdAt: info.mtimeIso,
      createdBy: 'disk',
      status: 'ready',
      fileExists: true,
    };
    try {
      const rawBuf = await fs.readFile(getBackupFilePath(filename));
      const parsed = parseBackupBuffer(rawBuf, filename);
      const summaries = Object.entries(parsed.collections).map(([name, docs]) => ({
        name,
        count: Array.isArray(docs) ? docs.length : 0,
      }));
      entry.dbName = parsed.dbName || entry.dbName;
      entry.createdAt = parsed.createdAt || entry.createdAt;
      entry.createdBy = parsed.createdBy || entry.createdBy;
      entry.label = parsed.label || entry.label;
      entry.collections = summaries;
      entry.collectionsCount = summaries.length;
      entry.documentsCount = summaries.reduce((s, c) => s + c.count, 0);
      await db.collection(BACKUP_META_COLLECTION).replaceOne(
        { _id: id as any },
        { ...entry, _id: id as any },
        { upsert: true }
      );
    } catch {}
    results.push(entry);
  }

  results.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return results;
}

export async function readBackupArchive(id: string): Promise<{ filename: string; buffer: Buffer }> {
  const db = await getMongoDb();
  const doc = await db.collection(BACKUP_META_COLLECTION).findOne({
    $or: [{ _id: id as any }, { id }],
  });
  if (!doc?.filename) {
    throw new Error('Backup record not found.');
  }
  const filePath = getBackupFilePath(String(doc.filename));
  const buffer = await fs.readFile(filePath);
  return { filename: sanitizeBackupFilename(String(doc.filename)), buffer };
}

function parseBackupBuffer(
  buffer: Buffer,
  filenameHint = ''
): { dbName?: string; createdAt?: string; createdBy?: string; label?: string; collections: Record<string, any[]> } {
  const isGzip =
    filenameHint.toLowerCase().endsWith('.gz') ||
    (buffer.length >= 2 && buffer[0] === 0x1f && buffer[1] === 0x8b);

  const jsonBuffer = isGzip
    ? gunzipSync(buffer, { maxOutputLength: MAX_UNCOMPRESSED_BACKUP_BYTES })
    : buffer;
  if (jsonBuffer.byteLength > MAX_UNCOMPRESSED_BACKUP_BYTES) {
    throw new Error('Backup payload exceeds maximum allowed size (150 MB).');
  }
  const text = jsonBuffer.toString('utf-8');
  const parsed = EJSON.parse(text, { relaxed: false }) as any;

  if (!parsed || typeof parsed !== 'object' || !parsed.collections || typeof parsed.collections !== 'object' || Array.isArray(parsed.collections)) {
    throw new Error('Invalid backup format: missing "collections" object.');
  }

  return parsed;
}

export async function restoreDatabaseFromBuffer(
  buffer: Buffer,
  options: { filenameHint?: string; mode?: 'replace' | 'merge' } = {}
): Promise<RestoreResult> {
  const mode: 'replace' | 'merge' = options.mode === 'merge' ? 'merge' : 'replace';
  const parsed = parseBackupBuffer(buffer, options.filenameHint || '');
  const db = await getMongoDb();

  const restoredSummaries: BackupCollectionSummary[] = [];
  let totalDocs = 0;

  for (const [collectionName, rawDocs] of Object.entries(parsed.collections)) {
    if (isExcludedCollection(collectionName)) continue;
    if (!Array.isArray(rawDocs)) continue;

    const coll = db.collection(collectionName);
    if (mode === 'replace') {
      await coll.deleteMany({});
      for (let i = 0; i < rawDocs.length; i += INSERT_BATCH_SIZE) {
        const batch = rawDocs.slice(i, i + INSERT_BATCH_SIZE);
        if (batch.length > 0) {
          await coll.insertMany(batch, { ordered: false });
        }
      }
    } else {
      for (let i = 0; i < rawDocs.length; i += INSERT_BATCH_SIZE) {
        const batch = rawDocs.slice(i, i + INSERT_BATCH_SIZE);
        const ops = batch
          .filter((doc) => doc && typeof doc === 'object')
          .map((doc) => {
            if (doc._id !== undefined) {
              return {
                replaceOne: {
                  filter: { _id: doc._id },
                  replacement: doc,
                  upsert: true,
                },
              };
            }
            return { insertOne: { document: doc } };
          });
        if (ops.length > 0) {
          await coll.bulkWrite(ops, { ordered: false });
        }
      }
    }

    restoredSummaries.push({ name: collectionName, count: rawDocs.length });
    totalDocs += rawDocs.length;
    try {
      revalidatePublicCache(collectionName);
    } catch {}
  }

  return {
    dbName: db.databaseName || parsed.dbName || 'emotionview',
    mode,
    collectionsRestored: restoredSummaries.length,
    documentsRestored: totalDocs,
    collections: restoredSummaries,
  };
}

export async function restoreDatabaseFromBackupId(
  id: string,
  mode: 'replace' | 'merge' = 'replace'
): Promise<RestoreResult> {
  const { filename, buffer } = await readBackupArchive(id);
  return restoreDatabaseFromBuffer(buffer, { filenameHint: filename, mode });
}

export async function deleteDatabaseBackup(id: string): Promise<void> {
  const db = await getMongoDb();
  const doc = await db.collection(BACKUP_META_COLLECTION).findOne({
    $or: [{ _id: id as any }, { id }],
  });
  if (doc?.filename) {
    try {
      const filePath = getBackupFilePath(String(doc.filename));
      await fs.unlink(filePath);
    } catch {}
  }
  await db.collection(BACKUP_META_COLLECTION).deleteOne({
    $or: [{ _id: id as any }, { id }],
  });
}
