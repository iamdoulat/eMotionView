import { getMongoDb } from '@/lib/mongodb';
import { defaultTaxSettings, normalizeTaxSettings, type TaxSettings } from '@/lib/tax';

/** Mongo `admin_settings` document id that holds the store tax configuration. */
export const TAX_SETTINGS_ID = 'tax';

/**
 * Reads the store tax configuration from MongoDB.
 *
 * Falls back to the disabled default when the document is missing or the
 * database is unreachable, so a settings problem can never break checkout.
 */
export async function getTaxSettings(): Promise<TaxSettings> {
  try {
    const db = await getMongoDb();
    const doc = await db.collection('admin_settings').findOne({ _id: TAX_SETTINGS_ID as any });
    if (!doc) return defaultTaxSettings;
    return normalizeTaxSettings(doc);
  } catch (error) {
    console.error('Failed to load tax settings:', error);
    return defaultTaxSettings;
  }
}
