import 'server-only';
import { getMongoDb, findOne } from '@/lib/mongodb';
import { decryptSecret } from '@/lib/crypto';
import { assertSafePublicUrl, readResponseTextWithLimit } from '@/lib/security-server';
import { readChatCompletionContent } from '@/lib/ai-response';

export interface ExternalSyncFields {
  price?: boolean;
  stock?: boolean;
  variants?: boolean;
  other?: boolean;
}

export interface ExternalProductSyncResult {
  price?: number;
  originalPrice?: number;
  stock?: number;
  brand?: string;
  sku?: string;
  description?: string;
  warranty?: string;
  images?: string[];
  specifications?: Record<string, string>;
  productAttributes?: Array<{ name: string; values: string[] }>;
}

function parseNumericPrice(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[^0-9.]/g, '');
    const num = Number(cleaned);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return undefined;
}

export function applyMarkupPercent(amount: number, markupPercent: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return amount;
  const pct = Number.isFinite(markupPercent) ? markupPercent : 0;
  if (pct === 0) return amount;
  const calculated = amount * (1 + pct / 100);
  return Math.max(0, Math.round(calculated * 100) / 100);
}

function cleanText(val: unknown): string {
  if (typeof val !== 'string') return '';
  return val
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveAbsoluteUrl(raw: string, base: string): string {
  try {
    return new URL(raw, base).href;
  } catch {
    return raw;
  }
}

function extractProductFromHtml(html: string, baseUrl: string): ExternalProductSyncResult {
  const result: ExternalProductSyncResult = {};
  const attrMap = new Map<string, Set<string>>();
  const specs: Record<string, string> = {};
  const images = new Set<string>();

  const addAttr = (name: string, rawVal: unknown) => {
    const key = cleanText(name);
    const val = cleanText(typeof rawVal === 'string' ? rawVal : '');
    if (!key || !val || val.length > 60) return;
    if (!attrMap.has(key)) attrMap.set(key, new Set());
    attrMap.get(key)!.add(val);
  };

  // 1. JSON-LD Product / ProductGroup / Offer blocks
  const scriptRegex = /<script\s+[^>]*?type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim());
      const items = Array.isArray(parsed) ? parsed : parsed?.['@graph'] ? parsed['@graph'] : [parsed];
      for (const item of items) {
        if (!item || typeof item !== 'object') continue;
        const typeStr = Array.isArray(item['@type'])
          ? item['@type'].join(' ').toLowerCase()
          : String(item['@type'] || '').toLowerCase();
        if (!typeStr.includes('product')) continue;

        // Basic info
        if (!result.sku && item.sku) result.sku = cleanText(String(item.sku));
        if (!result.description && item.description) result.description = cleanText(String(item.description));
        if (!result.brand && item.brand) {
          result.brand = cleanText(typeof item.brand === 'string' ? item.brand : item.brand?.name);
        }

        // Images
        if (item.image) {
          const imgList = Array.isArray(item.image) ? item.image : [item.image];
          for (const img of imgList) {
            const imgUrl = typeof img === 'string' ? img : img?.url;
            if (imgUrl && typeof imgUrl === 'string') {
              images.add(resolveAbsoluteUrl(imgUrl, baseUrl));
            }
          }
        }

        // Specifications from additionalProperty
        if (Array.isArray(item.additionalProperty)) {
          for (const prop of item.additionalProperty) {
            const k = cleanText(prop?.name);
            const v = cleanText(String(prop?.value ?? ''));
            if (k && v) {
              specs[k] = v;
              if (/warranty/i.test(k) && !result.warranty) {
                result.warranty = v;
              }
            }
          }
        }

        // Attributes from Product root
        if (item.color) addAttr('Color', item.color);
        if (item.size) addAttr('Size', item.size);
        if (item.material) addAttr('Material', item.material);
        if (item.model) addAttr('Model', item.model);

        // Variants from hasVariant (ProductGroup)
        const variantNodes = Array.isArray(item.hasVariant) ? item.hasVariant : [];
        for (const variant of variantNodes) {
          if (!variant || typeof variant !== 'object') continue;
          if (variant.color) addAttr('Color', variant.color);
          if (variant.size) addAttr('Size', variant.size);
          if (variant.material) addAttr('Material', variant.material);
          if (variant.name && !variant.color && !variant.size) {
            addAttr('Variant', variant.name);
          }
          const vOffers = variant.offers
            ? Array.isArray(variant.offers)
              ? variant.offers[0]
              : variant.offers
            : null;
          if (vOffers && typeof vOffers === 'object') {
            const vp = parseNumericPrice(vOffers.price ?? vOffers.lowPrice);
            if (vp !== undefined && result.price === undefined) {
              result.price = vp;
            }
            const vAvail = String(vOffers.availability || '').toLowerCase();
            if (vAvail.includes('instock') && result.stock === undefined) {
              result.stock = 10;
            }
          }
        }

        // Main offers
        const offersList = item.offers ? (Array.isArray(item.offers) ? item.offers : [item.offers]) : [];
        for (const offers of offersList) {
          if (!offers || typeof offers !== 'object') continue;
          const p = parseNumericPrice(offers.price ?? offers.lowPrice);
          if (p !== undefined && result.price === undefined) {
            result.price = p;
          }
          const orig = parseNumericPrice(offers.highPrice);
          if (orig !== undefined && result.originalPrice === undefined && orig > (result.price || 0)) {
            result.originalPrice = orig;
          }
          const avail = String(offers.availability || '').toLowerCase();
          if (avail.includes('outofstock') || avail.includes('soldout')) {
            if (result.stock === undefined) result.stock = 0;
          } else if (avail.includes('instock')) {
            result.stock = 10;
          }
        }
      }
    } catch {
      // ignore malformed JSON-LD
    }
  }

  // 2. Fallback to OpenGraph / meta tags
  const getMeta = (pattern: RegExp): string | undefined => {
    const m = html.match(pattern);
    return m?.[1] ? cleanText(m[1]) : undefined;
  };

  if (result.price === undefined) {
    const metaPrice = getMeta(
      /<meta\s+[^>]*?(?:property|name)\s*=\s*["'](?:product:price:amount|og:price:amount)["'][^>]*?content\s*=\s*["']([^"']+)["']/i
    );
    if (metaPrice) result.price = parseNumericPrice(metaPrice);
  }
  if (!result.description) {
    const metaDesc = getMeta(
      /<meta\s+[^>]*?(?:property|name)\s*=\s*["'](?:og:description|description)["'][^>]*?content\s*=\s*["']([^"']+)["']/i
    );
    if (metaDesc) result.description = metaDesc;
  }
  if (!result.brand) {
    const metaBrand = getMeta(
      /<meta\s+[^>]*?(?:property|name)\s*=\s*["'](?:product:brand|og:brand)["'][^>]*?content\s*=\s*["']([^"']+)["']/i
    );
    if (metaBrand) result.brand = metaBrand;
  }
  if (images.size === 0) {
    const metaImg = getMeta(
      /<meta\s+[^>]*?(?:property|name)\s*=\s*["']og:image["'][^>]*?content\s*=\s*["']([^"']+)["']/i
    );
    if (metaImg) images.add(resolveAbsoluteUrl(metaImg, baseUrl));
  }

  // Detect explicit out-of-stock phrases from visible page text when not already marked 0
  if (result.stock !== 0) {
    const visibleText = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ');
    if (/\b(out of stock|stock out|sold out|currently unavailable)\b/i.test(visibleText)) {
      result.stock = 0;
    }
  }

  if (Object.keys(specs).length > 0) {
    result.specifications = specs;
  }
  if (images.size > 0) {
    result.images = Array.from(images).slice(0, 8);
  }
  if (attrMap.size > 0) {
    result.productAttributes = Array.from(attrMap.entries()).map(([name, values]) => ({
      name,
      values: Array.from(values),
    }));
  }

  return result;
}

export async function fetchExternalProductInfoWithAi(
  url: string,
  html: string
): Promise<ExternalProductSyncResult | null> {
  try {
    const settingsDoc = await findOne('settings', { _id: 'general' } as any);
    if (!settingsDoc || settingsDoc.aiEnabled === false) return null;

    const rawProviders = settingsDoc.aiProviders || {};
    const activeName = settingsDoc.aiProviderName || 'OpenAI';
    const providerData = rawProviders[activeName] || rawProviders['OpenAI'] || {};
    const baseUrl = decryptSecret(settingsDoc.aiBaseUrl || providerData.baseUrl || '') || 'https://api.openai.com/v1';
    const apiKey = decryptSecret(settingsDoc.aiApiKey || providerData.apiKey || '');
    const model = settingsDoc.aiDefaultModel || providerData.defaultModel || 'gpt-4o-mini';

    if (!baseUrl || !model || !apiKey) return null;

    const cleanBaseUrl = baseUrl.trim().replace(/\/+$/, '');
    const endpoint = cleanBaseUrl.endsWith('/chat/completions')
      ? cleanBaseUrl
      : `${cleanBaseUrl}/chat/completions`;

    const plainText = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 12000);

    const prompt = `Extract product data from this webpage URL (${url}) and text. Return ONLY a JSON object with optional keys:
{
  "price": number,
  "originalPrice": number,
  "stock": number,
  "brand": string,
  "sku": string,
  "warranty": string,
  "description": string,
  "specifications": { "key": "value" },
  "productAttributes": [{ "name": "Color", "values": ["Black", "White"] }]
}
Important: If the product is Out of Stock, Stock Out, Sold Out, or unavailable, set "stock" to 0.
Webpage text:
${plainText}`;

    let aiResponse = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: 'You extract structured e-commerce product data. Output valid JSON only.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.1,
        stream: false,
        response_format: { type: 'json_object' },
      }),
      signal: AbortSignal.timeout(30000),
    });

    // Some providers reject response_format: { type: 'json_object' }
    if (!aiResponse.ok && aiResponse.status === 400) {
      aiResponse = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: 'You extract structured e-commerce product data. Output valid JSON only.' },
            { role: 'user', content: prompt },
          ],
          temperature: 0.1,
          stream: false,
        }),
        signal: AbortSignal.timeout(30000),
      });
    }

    if (!aiResponse.ok) return null;
    const rawContent = await readChatCompletionContent(aiResponse);
    const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;

    const parsed = JSON.parse(jsonMatch[0]);
    const out: ExternalProductSyncResult = {};
    const p = parseNumericPrice(parsed.price);
    if (p !== undefined) out.price = p;
    const op = parseNumericPrice(parsed.originalPrice);
    if (op !== undefined) out.originalPrice = op;
    if (typeof parsed.stock === 'number' && Number.isFinite(parsed.stock) && parsed.stock >= 0) {
      out.stock = Math.floor(parsed.stock);
    }
    if (typeof parsed.brand === 'string' && parsed.brand.trim()) out.brand = parsed.brand.trim();
    if (typeof parsed.sku === 'string' && parsed.sku.trim()) out.sku = parsed.sku.trim();
    if (typeof parsed.warranty === 'string' && parsed.warranty.trim()) out.warranty = parsed.warranty.trim();
    if (typeof parsed.description === 'string' && parsed.description.trim()) out.description = parsed.description.trim();
    if (parsed.specifications && typeof parsed.specifications === 'object' && !Array.isArray(parsed.specifications)) {
      const specs: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed.specifications)) {
        if (k && v !== undefined && v !== null && String(v).trim()) {
          specs[String(k).trim()] = String(v).trim();
        }
      }
      if (Object.keys(specs).length > 0) out.specifications = specs;
    }
    if (Array.isArray(parsed.productAttributes)) {
      const attrs = parsed.productAttributes
        .filter((a: any) => a && typeof a.name === 'string' && Array.isArray(a.values))
        .map((a: any) => ({
          name: a.name.trim(),
          values: a.values.map((v: any) => String(v).trim()).filter(Boolean),
        }))
        .filter((a: any) => a.name && a.values.length > 0);
      if (attrs.length > 0) out.productAttributes = attrs;
    }

    return out;
  } catch (err) {
    console.warn('External product AI extraction failed, falling back to metadata:', err);
    return null;
  }
}

export async function fetchExternalProductInfo(
  url: string,
  options?: { useAi?: boolean }
): Promise<ExternalProductSyncResult> {
  const safeUrl = await assertSafePublicUrl(url.trim());
  const res = await fetch(safeUrl.toString(), {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; eMotionViewBot/1.0)',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    },
    redirect: 'follow',
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching external URL`);
  }
  const html = await readResponseTextWithLimit(res, 1_500_000);
  const metadataResult = extractProductFromHtml(html, safeUrl.toString());

  let aiResult: ExternalProductSyncResult | null = null;
  if (options?.useAi !== false) {
    aiResult = await fetchExternalProductInfoWithAi(safeUrl.toString(), html);
  }

  const extracted: ExternalProductSyncResult = {
    ...metadataResult,
    ...(aiResult || {}),
    specifications:
      metadataResult.specifications || aiResult?.specifications
        ? { ...(metadataResult.specifications || {}), ...(aiResult?.specifications || {}) }
        : undefined,
    productAttributes: aiResult?.productAttributes?.length
      ? aiResult.productAttributes
      : metadataResult.productAttributes,
  };

  const hasAnyField =
    extracted.price !== undefined ||
    extracted.stock !== undefined ||
    Boolean(extracted.productAttributes?.length) ||
    Boolean(extracted.specifications && Object.keys(extracted.specifications).length > 0) ||
    Boolean(extracted.description) ||
    Boolean(extracted.brand);

  if (!hasAnyField) {
    throw new Error('Could not detect product details from external URL');
  }
  return extracted;
}

// Keep alias for any existing callers
export const fetchExternalPriceAndStock = fetchExternalProductInfo;

function getDhakaDateAndTime(now: Date): { dateKey: string; hhmm: string; dayOfWeek: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    weekday: 'short',
  }).formatToParts(now);

  const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };

  return {
    dateKey: `${get('year')}-${get('month')}-${get('day')}`,
    hhmm: `${get('hour')}:${get('minute')}`,
    dayOfWeek: weekdayMap[get('weekday')] ?? now.getDay(),
  };
}

export type ExternalSyncTimeWindow = 'night' | 'morning' | 'afternoon' | 'evening' | 'any';

const TIME_WINDOW_RANGES: Record<ExternalSyncTimeWindow, [number, number]> = {
  night: [0, 360],        // 12:00 AM - 6:00 AM
  morning: [360, 720],    // 6:00 AM - 12:00 PM
  afternoon: [720, 1080], // 12:00 PM - 6:00 PM
  evening: [1080, 1440],  // 6:00 PM - 12:00 AM
  any: [0, 1440],         // Anytime (00:00 - 24:00)
};

const MAX_SYNC_PER_RUN = 5;
const QUEUE_DELAY_MS = 1500;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function deriveWindowFromLegacyTime(hhmm?: string): ExternalSyncTimeWindow {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return 'night';
  const hour = parseInt(hhmm.split(':')[0], 10);
  if (hour >= 6 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  if (hour >= 18) return 'evening';
  return 'night';
}

/**
 * Computes a deterministic random minute-of-day (0..1439) inside the product's
 * configured time window so products are naturally staggered instead of fetching all at once.
 */
function getStaggeredTargetMinute(seed: string, window: ExternalSyncTimeWindow): number {
  const [start, end] = TIME_WINDOW_RANGES[window] || TIME_WINDOW_RANGES.night;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const span = Math.max(1, end - start);
  const offset = Math.abs(hash) % span;
  return start + offset;
}

export async function runDailyExternalProductSyncSweep(): Promise<{
  checked: number;
  due: number;
  queued: number;
  synced: number;
  failed: number;
}> {
  const db = await getMongoDb();
  const products = await db
    .collection('products')
    .find({
      externalSyncEnabled: true,
      externalSyncUrl: { $exists: true, $ne: '' },
    })
    .toArray();

  const now = new Date();
  const { dateKey: todayKey, hhmm: nowHhmm, dayOfWeek: todayDayOfWeek } = getDhakaDateAndTime(now);
  const [nowH, nowM] = nowHhmm.split(':').map((n) => parseInt(n, 10) || 0);
  const nowMinutes = nowH * 60 + nowM;

  let checked = 0;
  const dueProducts: any[] = [];

  for (const product of products) {
    checked++;
    const frequency = product.externalSyncFrequency === 'weekly' ? 'weekly' : 'daily';
    const scheduledDay =
      typeof product.externalSyncDayOfWeek === 'number' &&
      product.externalSyncDayOfWeek >= 0 &&
      product.externalSyncDayOfWeek <= 6
        ? product.externalSyncDayOfWeek
        : 0;

    // Weekly schedule runs only on the configured day of week
    if (frequency === 'weekly' && todayDayOfWeek !== scheduledDay) continue;

    // Skip if already synced today
    if (product.externalSyncLastRunAt) {
      const lastDate = getDhakaDateAndTime(new Date(product.externalSyncLastRunAt)).dateKey;
      if (lastDate === todayKey) continue;
    }

    const window: ExternalSyncTimeWindow =
      product.externalSyncTimeWindow && product.externalSyncTimeWindow in TIME_WINDOW_RANGES
        ? product.externalSyncTimeWindow
        : deriveWindowFromLegacyTime(product.externalSyncTime);

    const targetMinute = getStaggeredTargetMinute(`${String(product._id)}:${todayKey}`, window);
    if (nowMinutes < targetMinute) continue;

    dueProducts.push(product);
  }

  // Prioritize never-synced or oldest-synced products first
  dueProducts.sort((a, b) => {
    const ta = a.externalSyncLastRunAt ? new Date(a.externalSyncLastRunAt).getTime() : 0;
    const tb = b.externalSyncLastRunAt ? new Date(b.externalSyncLastRunAt).getTime() : 0;
    return ta - tb;
  });

  // Process sequentially in a capped queue so the server never hangs
  const queueBatch = dueProducts.slice(0, MAX_SYNC_PER_RUN);
  let synced = 0;
  let failed = 0;

  for (let i = 0; i < queueBatch.length; i++) {
    const product = queueBatch[i];
    const fields: ExternalSyncFields = {
      price: product.externalSyncFields?.price ?? true,
      stock: product.externalSyncFields?.stock ?? true,
      variants: product.externalSyncFields?.variants ?? true,
      other: product.externalSyncFields?.other ?? true,
    };

    try {
      const extracted = await fetchExternalProductInfo(String(product.externalSyncUrl), {
        useAi: product.externalSyncUseAi !== false,
      });
      const updateFields: Record<string, any> = {
        externalSyncLastRunAt: new Date().toISOString(),
        externalSyncLastStatus: 'success',
        externalSyncLastError: '',
        updatedAt: new Date().toISOString(),
      };

      if (fields.price) {
        const markupPct = Number(product.externalSyncPriceMarkupPercent) || 0;
        if (extracted.price !== undefined) {
          updateFields.price = applyMarkupPercent(extracted.price, markupPct);
        }
        if (extracted.originalPrice !== undefined) {
          updateFields.originalPrice = applyMarkupPercent(extracted.originalPrice, markupPct);
        }
      }
      if (fields.stock && extracted.stock !== undefined) {
        updateFields.stock = extracted.stock;
      }
      if (fields.variants && extracted.productAttributes?.length) {
        updateFields.productAttributes = extracted.productAttributes;
      }
      if (fields.other) {
        if (extracted.brand) updateFields.brand = extracted.brand;
        if (extracted.sku) updateFields.sku = extracted.sku;
        if (extracted.warranty) updateFields.warranty = extracted.warranty;
        if (extracted.description) updateFields.description = extracted.description;
        if (extracted.specifications && Object.keys(extracted.specifications).length > 0) {
          updateFields.specifications = {
            ...(product.specifications && typeof product.specifications === 'object' ? product.specifications : {}),
            ...extracted.specifications,
          };
        }
        if (extracted.images?.length && (!Array.isArray(product.images) || product.images.length === 0)) {
          updateFields.images = extracted.images;
        }
      }

      await db.collection('products').updateOne({ _id: product._id }, { $set: updateFields });
      synced++;
    } catch (err: any) {
      failed++;
      await db.collection('products').updateOne(
        { _id: product._id },
        {
          $set: {
            externalSyncLastRunAt: new Date().toISOString(),
            externalSyncLastStatus: 'failed',
            externalSyncLastError: err?.message || 'Sync failed',
          },
        }
      );
    }

    // Polite delay between queued external requests
    if (i < queueBatch.length - 1) {
      await sleep(QUEUE_DELAY_MS);
    }
  }

  return {
    checked,
    due: dueProducts.length,
    queued: queueBatch.length,
    synced,
    failed,
  };
}
