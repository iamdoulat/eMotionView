import { MongoClient, Db, Document, ObjectId, Filter as MongoFilter, Sort as MongoSort, OptionalUnlessRequiredId } from 'mongodb';
import { decryptSecret } from '@/lib/crypto';

const MONGODB_URI_KEY = 'MONGODB_URI';
const MONGODB_DB_KEY = 'MONGODB_DB';

interface MongoConfig {
  uri: string;
  dbName: string;
}

let cachedClient: MongoClient | null = null;
let cachedDb: Db | null = null;
let cachedConfig: MongoConfig | null = null;
let dbConfigLoaded = false;
let indexesEnsured = false;

async function ensureIndexes(db: Db): Promise<void> {
  if (indexesEnsured) return;
  indexesEnsured = true;
  const safeIdx = (collection: string, spec: Record<string, 1 | -1>, opts?: Record<string, any>) =>
    db.collection(collection).createIndex(spec, { background: true, ...(opts || {}) }).catch(() => {});

  try {
    await Promise.all([
      // Catalog & storefront reads (hot paths for 500–1000 concurrent visitors)
      safeIdx('products', { permalink: 1 }),
      safeIdx('products', { categories: 1 }),
      safeIdx('products', { brand: 1 }),
      safeIdx('products', { supplier: 1 }),
      safeIdx('products', { sku: 1 }),
      safeIdx('products', { price: 1 }),
      safeIdx('products', { stock: 1 }),
      safeIdx('products', { createdAt: -1 }),
      safeIdx('products', { externalSyncEnabled: 1, externalSyncLastRunAt: 1 }),
      safeIdx('categories', { permalink: 1 }),
      safeIdx('brands', { permalink: 1 }),
      safeIdx('suppliers', { permalink: 1 }),
      safeIdx('pages', { slug: 1 }),
      safeIdx('reviews', { productId: 1, status: 1 }),
      safeIdx('product_questions', { productId: 1, date: -1 }),

      // Orders & POS lookups
      safeIdx('orders', { userId: 1, date: -1 }),
      safeIdx('orders', { orderNumber: 1 }),
      safeIdx('orders', { shortInvoiceCode: 1 }),
      safeIdx('orders', { status: 1, date: -1 }),
      safeIdx('orders', { date: -1 }),
      safeIdx('orders', { customerEmail: 1 }),

      // Customers, Staff, Memberships & Wallets
      safeIdx('customers', { uid: 1 }),
      safeIdx('customers', { email: 1 }),
      safeIdx('customers', { normalizedMobile: 1 }),
      safeIdx('staffs', { uid: 1 }),
      safeIdx('staffs', { email: 1 }),
      safeIdx('memberships', { normalizedMobile: 1 }),
      safeIdx('memberships', { customerId: 1 }),
      safeIdx('memberships', { email: 1 }),
      safeIdx('wallet_transactions', { customerId: 1, createdAt: -1 }),
      safeIdx('wallet_vouchers', { code: 1 }),
      safeIdx('coupons', { code: 1 }),

      // Queues, automations, short links & audit logs
      safeIdx('automation_jobs', { status: 1, runAt: 1 }),
      safeIdx('automation_jobs', { status: 1, lockedAt: 1 }),
      safeIdx('automation_jobs', { userId: 1, trigger: 1, status: 1 }),
      safeIdx('short_links', { provider: 1, longUrl: 1 }),
      safeIdx('notification_logs', { timestamp: -1 }),
      safeIdx('api_keys', { keyHash: 1 }),
      safeIdx('api_audit_logs', { timestamp: -1 }),
    ]);
  } catch (err) {
    console.warn('Could not ensure MongoDB indexes:', err);
  }
}

function getEnvConfig(): MongoConfig {
  return {
    uri: process.env[MONGODB_URI_KEY] || 'mongodb://localhost:27017',
    dbName: process.env[MONGODB_DB_KEY] || 'emotionview',
  };
}

export async function getMongoConfig(): Promise<MongoConfig> {
  if (cachedConfig) return cachedConfig;
  if (dbConfigLoaded) return getEnvConfig();
  return getEnvConfig();
}

let cachedClientPromise: Promise<MongoClient> | null = null;

export async function resetMongoCache(): Promise<void> {
  cachedConfig = null;
  cachedDb = null;
  dbConfigLoaded = false;
  indexesEnsured = false;
  cachedClientPromise = null;
  if (cachedClient) {
    const old = cachedClient;
    cachedClient = null;
    try {
      await old.close();
    } catch {}
  }
}

async function loadDbConfigFromDb(): Promise<MongoConfig | null> {
  if (dbConfigLoaded) return null;
  try {
    if (!cachedClient) return null;
    const db = cachedClient.db(getEnvConfig().dbName);
    const settings = await db.collection('settings').findOne({ _id: 'database' } as any);
    if (settings?.uri && settings?.dbName) {
      const decryptedUri = decryptSecret(settings.uri);
      dbConfigLoaded = true;
      if (decryptedUri) {
        return { uri: decryptedUri, dbName: settings.dbName };
      }
    }
  } catch {}
  dbConfigLoaded = true;
  return null;
}

export async function getMongoClient(): Promise<MongoClient> {
  if (cachedClient) return cachedClient;

  if (!cachedClientPromise) {
    cachedClientPromise = (async () => {
      const initialConfig = getEnvConfig();
      const client = new MongoClient(initialConfig.uri, {
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 45000,
        maxPoolSize: 60,
        minPoolSize: 5,
        maxIdleTimeMS: 60000,
        retryWrites: true,
        retryReads: true,
      });
      await client.connect();
      cachedClient = client;

      const dbConfig = await loadDbConfigFromDb();
      if (dbConfig && (dbConfig.uri !== initialConfig.uri || dbConfig.dbName !== initialConfig.dbName)) {
        cachedConfig = dbConfig;
        await client.close();
        cachedClient = null;
        const newClient = new MongoClient(dbConfig.uri, {
          serverSelectionTimeoutMS: 5000,
          socketTimeoutMS: 45000,
          maxPoolSize: 60,
          minPoolSize: 5,
          maxIdleTimeMS: 60000,
          retryWrites: true,
          retryReads: true,
        });
        await newClient.connect();
        cachedClient = newClient;
      } else if (dbConfig) {
        cachedConfig = dbConfig;
      }

      return cachedClient!;
    })();
  }

  return cachedClientPromise;
}

export async function getMongoDb(): Promise<Db> {
  if (cachedDb) return cachedDb;
  const client = await getMongoClient();
  const config = cachedConfig || getEnvConfig();
  cachedDb = client.db(config.dbName);
  void ensureIndexes(cachedDb);
  return cachedDb;
}

function normalizeMongoDoc(doc: any): any {
  if (!doc || typeof doc !== 'object') return doc;
  if (doc._id) {
    const idStr =
      typeof doc._id.toString === 'function' && doc._id.toString() !== '[object Object]'
        ? doc._id.toString()
        : doc._id.buffer
        ? Object.values(doc._id.buffer)
            .map((b: any) => Number(b).toString(16).padStart(2, '0'))
            .join('')
        : String(doc._id);
    doc._id = idStr;
    if (!doc.id) doc.id = idStr;
  }
  return doc;
}

export function normalizeMongoFilter<T = Document>(filter: MongoFilter<T>): MongoFilter<T> {
  if (!filter || typeof filter !== 'object') return filter;
  const normalized: any = { ...filter };

  if (typeof normalized._id === 'string') {
    if (ObjectId.isValid(normalized._id)) {
      normalized._id = { $in: [new ObjectId(normalized._id), normalized._id] };
    }
  } else if (normalized._id && typeof normalized._id === 'object' && !Array.isArray(normalized._id)) {
    if (typeof normalized._id.$eq === 'string' && ObjectId.isValid(normalized._id.$eq)) {
      normalized._id = { $in: [new ObjectId(normalized._id.$eq), normalized._id.$eq] };
    } else if (Array.isArray(normalized._id.$in)) {
      const expanded: any[] = [];
      for (const val of normalized._id.$in) {
        if (typeof val === 'string' && ObjectId.isValid(val)) {
          expanded.push(new ObjectId(val), val);
        } else {
          expanded.push(val);
        }
      }
      normalized._id = { ...normalized._id, $in: expanded };
    }
  }

  if (Array.isArray(normalized.$or)) {
    normalized.$or = normalized.$or.map((sub: any) => normalizeMongoFilter(sub));
  }

  return normalized;
}

export async function findOne(collectionName: string, filter: MongoFilter<Document> = {}) {
  const db = await getMongoDb();
  const normalized = normalizeMongoFilter(filter);
  const doc = await db.collection(collectionName).findOne(normalized);
  return normalizeMongoDoc(doc);
}

export async function findMany(
  collectionName: string,
  filter: MongoFilter<Document> = {},
  sort?: MongoSort,
  limitCount?: number,
  projection?: Record<string, 0 | 1>
) {
  const db = await getMongoDb();
  const normalized = normalizeMongoFilter(filter);
  let cursor = db.collection(collectionName).find(normalized, projection ? { projection } : undefined);
  if (sort) cursor = cursor.sort(sort);
  if (limitCount !== undefined) cursor = cursor.limit(limitCount);
  const docs = await cursor.toArray();
  return docs.map(normalizeMongoDoc);
}

export async function insertOne(collectionName: string, data: any) {
  const db = await getMongoDb();
  const result = await db.collection(collectionName).insertOne(data as OptionalUnlessRequiredId<Document>);
  return result.insertedId.toString();
}

export async function updateOne(collectionName: string, filter: MongoFilter<Document>, data: any, upsert = false) {
  const db = await getMongoDb();
  const normalizedFilter = normalizeMongoFilter(filter);
  
  const $set: Record<string, any> = {};
  const $inc: Record<string, any> = {};
  const $push: Record<string, any> = {};
  const $pullAll: Record<string, any> = {};
  
  let hasSet = false;
  let hasInc = false;
  let hasPush = false;
  let hasPull = false;

  for (const [key, value] of Object.entries(data)) {
    if (key === '_id' || key === 'id') continue;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      if ('_increment' in value) {
        $inc[key] = (value as any)._increment;
        hasInc = true;
      } else if ('_arrayUnion' in value) {
        $push[key] = { $each: (value as any)._arrayUnion };
        hasPush = true;
      } else if ('_arrayRemove' in value) {
        $pullAll[key] = (value as any)._arrayRemove;
        hasPull = true;
      } else {
        $set[key] = value;
        hasSet = true;
      }
    } else {
      $set[key] = value;
      hasSet = true;
    }
  }

  const updateDoc: any = {};
  if (hasSet) updateDoc.$set = $set;
  if (hasInc) updateDoc.$inc = $inc;
  if (hasPush) updateDoc.$push = $push;
  if (hasPull) updateDoc.$pullAll = $pullAll;

  if (Object.keys(updateDoc).length === 0) {
      if (upsert) updateDoc.$setOnInsert = {};
      else return { modifiedCount: 0 };
  }

  const result = await db.collection(collectionName).updateOne(normalizedFilter, updateDoc, { upsert });
  return result;
}

export async function replaceOne(collectionName: string, filter: MongoFilter<Document>, data: any) {
  const db = await getMongoDb();
  const normalizedFilter = normalizeMongoFilter(filter);
  const result = await db.collection(collectionName).replaceOne(normalizedFilter, data, { upsert: true });
  return result;
}

export async function deleteOne(collectionName: string, filter: MongoFilter<Document>) {
  const db = await getMongoDb();
  const normalizedFilter = normalizeMongoFilter(filter);
  const result = await db.collection(collectionName).deleteOne(normalizedFilter);
  return result;
}

export async function aggregate(collectionName: string, pipeline: Document[]) {
  const db = await getMongoDb();
  return db.collection(collectionName).aggregate(pipeline).toArray();
}

export async function countDocuments(collectionName: string, filter: MongoFilter<Document> = {}) {
  const db = await getMongoDb();
  const normalizedFilter = normalizeMongoFilter(filter);
  return db.collection(collectionName).countDocuments(normalizedFilter);
}

export function toPlainObject(doc: Document | null): any {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return { ...rest, id: _id.toString() };
}

export function toPlainObjects(docs: Document[]): any[] {
  return docs.map(toPlainObject);
}

export function objectId(id: string) {
  return new ObjectId(id);
}
