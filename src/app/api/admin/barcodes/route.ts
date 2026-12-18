import { NextRequest, NextResponse } from 'next/server';
import { getMongoDb, normalizeMongoFilter } from '@/lib/mongodb';
import { requireAdmin } from '@/lib/server-auth';
import { escapeRegex } from '@/lib/security';
import { getGeneralStoreSettings } from '@/lib/notifications';
import {
  generateBarcodeValue,
  normalizeBarcodeValue,
  validateBarcodeValue,
  type BarcodeGenerationMode,
  type BarcodeSymbology,
} from '@/lib/barcode';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_SYMBOLOGIES: BarcodeSymbology[] = ['CODE128', 'EAN13', 'UPCA'];
const VALID_MODES: BarcodeGenerationMode[] = ['sku', 'sequential', 'random'];
const MAX_BULK_PRODUCTS = 2000;

export interface BarcodeProductRow {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  barcodeSymbology: BarcodeSymbology;
  barcodeSource?: string;
  barcodeGeneratedAt?: string;
  price: number;
  stock: number;
  manageStock: boolean;
  images: string[];
  categories: string[];
  brand: string;
  supplier: string;
  productType: string;
  permalink: string;
}

export interface BarcodeSettings {
  symbology: BarcodeSymbology;
  mode: BarcodeGenerationMode;
  prefix: string;
  padding: number;
  randomLength: number;
  autoGenerateOnCreate: boolean;
  labelPreset: string;
  copies: number;
  showName: boolean;
  showPrice: boolean;
  showCodeText: boolean;
  barHeight: number;
}

const DEFAULT_SETTINGS: BarcodeSettings = {
  symbology: 'CODE128',
  mode: 'sku',
  prefix: '',
  padding: 6,
  randomLength: 8,
  autoGenerateOnCreate: true,
  labelPreset: 'a4-3x8',
  copies: 1,
  showName: true,
  showPrice: true,
  showCodeText: true,
  barHeight: 8,
};

function sanitizeSettings(raw: any): BarcodeSettings {
  const src = raw && typeof raw === 'object' ? raw : {};
  const symbology = VALID_SYMBOLOGIES.includes(src.symbology) ? src.symbology : DEFAULT_SETTINGS.symbology;
  const mode = VALID_MODES.includes(src.mode) ? src.mode : DEFAULT_SETTINGS.mode;
  return {
    symbology,
    mode,
    prefix: String(src.prefix ?? DEFAULT_SETTINGS.prefix).replace(/[^A-Za-z0-9-]/g, '').slice(0, 12),
    padding: Math.min(10, Math.max(1, Number(src.padding) || DEFAULT_SETTINGS.padding)),
    randomLength: Math.min(11, Math.max(4, Number(src.randomLength) || DEFAULT_SETTINGS.randomLength)),
    autoGenerateOnCreate: src.autoGenerateOnCreate !== false,
    labelPreset: String(src.labelPreset || DEFAULT_SETTINGS.labelPreset),
    copies: Math.min(50, Math.max(1, Number(src.copies) || 1)),
    showName: src.showName !== false,
    showPrice: src.showPrice !== false,
    showCodeText: src.showCodeText !== false,
    barHeight: Math.min(20, Math.max(6, Number(src.barHeight) || DEFAULT_SETTINGS.barHeight)),
  };
}

function toRow(doc: any): BarcodeProductRow {
  const barcode = String(doc.barcode || '').trim();
  return {
    id: String(doc._id || doc.id || ''),
    name: String(doc.name || 'Untitled Product'),
    sku: String(doc.sku || ''),
    barcode,
    barcodeSymbology: VALID_SYMBOLOGIES.includes(doc.barcodeSymbology)
      ? doc.barcodeSymbology
      : 'CODE128',
    barcodeSource: doc.barcodeSource ? String(doc.barcodeSource) : undefined,
    barcodeGeneratedAt: doc.barcodeGeneratedAt ? String(doc.barcodeGeneratedAt) : undefined,
    price: Number(doc.price || 0),
    stock: Number(doc.stock ?? 0),
    manageStock: doc.manageStock ?? true,
    images: Array.isArray(doc.images) ? doc.images.map(String) : doc.image ? [String(doc.image)] : [],
    categories: Array.isArray(doc.categories) ? doc.categories.map(String) : [],
    brand: String(doc.brand || ''),
    supplier: String(doc.supplier || ''),
    productType: String(doc.productType || 'Physical'),
    permalink: String(doc.permalink || doc._id || doc.id || ''),
  };
}

async function loadSettings(): Promise<BarcodeSettings> {
  try {
    const db = await getMongoDb();
    const doc = await db.collection('settings').findOne({ _id: 'barcode' as any });
    return sanitizeSettings(doc);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/* -------------------------------------------------------------------------- */
/*  GET — catalog + settings + stats                                           */
/* -------------------------------------------------------------------------- */
export async function GET(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const db = await getMongoDb();
    const [productDocs, settings, store] = await Promise.all([
      db
        .collection('products')
        .find({})
        .project({
          _id: 1,
          id: 1,
          name: 1,
          sku: 1,
          barcode: 1,
          barcodeSymbology: 1,
          barcodeSource: 1,
          barcodeGeneratedAt: 1,
          price: 1,
          stock: 1,
          manageStock: 1,
          images: 1,
          image: 1,
          categories: 1,
          brand: 1,
          supplier: 1,
          productType: 1,
          permalink: 1,
        })
        .sort({ name: 1 })
        .toArray(),
      loadSettings(),
      getGeneralStoreSettings(),
    ]);

    const products = (productDocs as any[]).map(toRow);

    // Duplicate detection across the catalog (case-insensitive).
    const seen = new Map<string, number>();
    for (const p of products) {
      if (!p.barcode) continue;
      const key = p.barcode.toUpperCase();
      seen.set(key, (seen.get(key) || 0) + 1);
    }
    const duplicates = Array.from(seen.entries())
      .filter(([, count]) => count > 1)
      .map(([barcode, count]) => ({ barcode, count }));

    const categories = Array.from(
      new Set(products.flatMap((p) => p.categories).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
    const brands = Array.from(new Set(products.map((p) => p.brand).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b)
    );

    return NextResponse.json({
      products,
      categories,
      brands,
      settings,
      store: { storeName: store.storeName, phone: store.phone, email: store.email },
      stats: {
        total: products.length,
        withBarcode: products.filter((p) => p.barcode).length,
        missing: products.filter((p) => !p.barcode).length,
        duplicates: duplicates.length,
        physical: products.filter((p) => p.productType !== 'Digital').length,
      },
      duplicates,
    });
  } catch (error: any) {
    console.error('Barcode GET error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to load barcode workspace' },
      { status: 500 }
    );
  }
}

/* -------------------------------------------------------------------------- */
/*  POST — generate / assign / clear barcodes                                 */
/* -------------------------------------------------------------------------- */
export async function POST(req: NextRequest) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const action = String(body?.action || 'generate');
    const db = await getMongoDb();
    const nowIso = new Date().toISOString();

    if (action === 'settings') {
      const settings = sanitizeSettings(body?.settings);
      await db
        .collection('settings')
        .updateOne(
          { _id: 'barcode' as any },
          { $set: { ...settings, updatedAt: nowIso, updatedBy: admin.email || admin.uid } },
          { upsert: true }
        );
      return NextResponse.json({ success: true, settings });
    }

    if (action === 'assign') {
      // Manually set a barcode for one product.
      const productId = String(body?.productId || '').trim();
      const symbology: BarcodeSymbology = VALID_SYMBOLOGIES.includes(body?.symbology)
        ? body.symbology
        : 'CODE128';
      const rawValue = String(body?.barcode || '').trim();
      if (!productId) {
        return NextResponse.json({ error: 'Product is required.' }, { status: 400 });
      }
      const value = normalizeBarcodeValue(rawValue, symbology);
      const check = validateBarcodeValue(value, symbology);
      if (!check.valid) {
        return NextResponse.json({ error: check.message }, { status: 400 });
      }

      const product = await db
        .collection('products')
        .findOne(normalizeMongoFilter({ _id: productId } as any));
      if (!product) {
        return NextResponse.json({ error: 'Product not found.' }, { status: 404 });
      }

      const clash = await db.collection('products').findOne({
        barcode: { $regex: new RegExp(`^${escapeRegex(value)}$`, 'i') },
        _id: { $ne: product._id },
      });
      if (clash) {
        return NextResponse.json(
          { error: `Barcode "${value}" is already used by "${clash.name}".` },
          { status: 409 }
        );
      }

      await db.collection('products').updateOne(
        { _id: product._id },
        {
          $set: {
            barcode: value,
            barcodeSymbology: symbology,
            barcodeSource: 'manual',
            barcodeGeneratedAt: nowIso,
            updatedAt: nowIso,
          },
        }
      );

      return NextResponse.json({
        success: true,
        productId,
        barcode: value,
        symbology,
      });
    }

    if (action === 'clear') {
      const ids: string[] = Array.isArray(body?.productIds)
        ? body.productIds.map((v: any) => String(v)).filter(Boolean)
        : [];
      if (ids.length === 0) {
        return NextResponse.json({ error: 'Select at least one product.' }, { status: 400 });
      }
      if (ids.length > MAX_BULK_PRODUCTS) {
        return NextResponse.json(
          { error: `You can clear up to ${MAX_BULK_PRODUCTS} products at once.` },
          { status: 400 }
        );
      }
      const result = await db.collection('products').updateMany(
        { _id: { $in: ids.map((id) => normalizeMongoFilter({ _id: id } as any)._id) } } as any,
        { $unset: { barcode: '', barcodeSymbology: '', barcodeSource: '', barcodeGeneratedAt: '' }, $set: { updatedAt: nowIso } }
      );
      return NextResponse.json({ success: true, cleared: result.modifiedCount });
    }

    if (action !== 'generate') {
      return NextResponse.json({ error: `Unknown action "${action}".` }, { status: 400 });
    }

    // ---- Bulk / single generation ----
    const settings = sanitizeSettings({ ...(await loadSettings()), ...(body?.settings || {}) });
    const symbology: BarcodeSymbology = VALID_SYMBOLOGIES.includes(body?.symbology)
      ? body.symbology
      : settings.symbology;
    const mode: BarcodeGenerationMode = VALID_MODES.includes(body?.mode) ? body.mode : settings.mode;
    const prefix = String(body?.prefix ?? settings.prefix ?? '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 12);
    const padding = Math.min(10, Math.max(1, Number(body?.padding) || settings.padding));
    const randomLength = Math.min(11, Math.max(4, Number(body?.randomLength) || settings.randomLength));
    const startAt = Math.max(0, Number(body?.startAt) || 1);
    const overwrite = body?.overwrite === true;
    const productIds: string[] = Array.isArray(body?.productIds)
      ? body.productIds.map((v: any) => String(v)).filter(Boolean)
      : [];

    if (productIds.length === 0) {
      return NextResponse.json({ error: 'Select at least one product to generate barcodes for.' }, { status: 400 });
    }
    if (productIds.length > MAX_BULK_PRODUCTS) {
      return NextResponse.json(
        { error: `You can generate barcodes for up to ${MAX_BULK_PRODUCTS} products at once.` },
        { status: 400 }
      );
    }

    // Load the target products plus every existing barcode (for uniqueness).
    const [targetDocs, existingDocs] = await Promise.all([
      db
        .collection('products')
        .find({ _id: { $in: productIds.map((id) => normalizeMongoFilter({ _id: id } as any)._id) } } as any)
        .toArray(),
      db.collection('products').find({ barcode: { $exists: true, $nin: ['', null] } }).project({ barcode: 1 }).toArray(),
    ]);

    const taken = new Set<string>();
    for (const doc of existingDocs as any[]) {
      const value = String(doc.barcode || '').trim().toUpperCase();
      if (value) taken.add(value);
    }

    const updated: Array<{ productId: string; name: string; barcode: string; symbology: BarcodeSymbology }> = [];
    const skipped: Array<{ productId: string; name: string; reason: string }> = [];
    let counter = startAt;

    for (const doc of targetDocs as any[]) {
      const productId = String(doc._id);
      const name = String(doc.name || 'Untitled Product');
      const current = String(doc.barcode || '').trim();

      if (current && !overwrite) {
        skipped.push({ productId, name, reason: 'Already has a barcode' });
        continue;
      }
      if (current) taken.delete(current.toUpperCase());

      const value = generateBarcodeValue(
        { sku: doc.sku, name: doc.name, brand: doc.brand, id: productId },
        {
          mode,
          symbology,
          prefix,
          startAt: counter,
          padding,
          randomLength,
          existing: taken,
        }
      );

      // Keep sequential counters moving even when a value was skipped.
      if (mode === 'sequential') counter += 1;
      taken.add(value.toUpperCase());

      await db.collection('products').updateOne(
        { _id: doc._id },
        {
          $set: {
            barcode: value,
            barcodeSymbology: symbology,
            barcodeSource: mode === 'sku' ? 'sku' : mode,
            barcodeGeneratedAt: nowIso,
            updatedAt: nowIso,
          },
        }
      );

      updated.push({ productId, name, barcode: value, symbology });
    }

    return NextResponse.json({
      success: true,
      generated: updated.length,
      skipped: skipped.length,
      updated,
      skippedItems: skipped,
      settings,
    });
  } catch (error: any) {
    console.error('Barcode POST error:', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to process barcode request' },
      { status: 500 }
    );
  }
}
