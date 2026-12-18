/**
 * Tax engine shared by every billing surface (storefront checkout, POS, invoices).
 *
 * The store owner configures tax once in Admin → Settings → Taxes. Both the
 * browser (live cart totals) and the server (authoritative order pricing) call
 * `computeTax` so the number the customer sees is the number that is charged.
 *
 * Two models are supported:
 *  - `exclusive` — the catalog price excludes tax; tax is added on top.
 *  - `inclusive` — the catalog price already contains tax; the tax amount is
 *    extracted from it and the customer pays the catalog price.
 */

export type TaxMode = 'exclusive' | 'inclusive';
export type TaxApplyOn = 'subtotal' | 'subtotal_plus_shipping';

/**
 * A category-specific rate override.
 *
 * Bangladesh VAT is not flat: trading-stage goods are 7.5%, general
 * restaurants and IT services 5%, exports 0%, and basic foodstuffs are
 * exempt. A product in a mapped category is taxed at the mapped rate
 * instead of the store's default rules.
 */
export interface TaxCategoryRate {
  /** Category name as stored on the product (`Product.categories`). */
  category: string;
  /** Rate in percent. `0` means exempt — no tax is charged. */
  rate: number;
  /** Optional note shown on invoices, e.g. "Exempt — basic foodstuff". */
  note?: string;
}

export interface TaxRule {
  id: string;
  name: string;
  /** Percentage, e.g. 15 for 15%. */
  rate: number;
  isEnabled: boolean;
  /** Optional free-text note shown on invoices (e.g. "VAT 15%"). */
  description?: string;
}

export interface TaxSettings {
  isEnabled: boolean;
  mode: TaxMode;
  /** Label used on invoices and receipts, e.g. "VAT" or "GST". */
  label: string;
  /** Whether tax is calculated on shipping too. */
  applyOn: TaxApplyOn;
  /** Rules applied together; the effective rate is their sum. */
  rules: TaxRule[];
  /** Per-category rate overrides; these win over `rules`. */
  categoryRates: TaxCategoryRate[];
  /** Shown under the totals block on invoices. */
  note: string;
  /** Registration / BIN number printed on invoices. */
  registrationNumber: string;
  updatedAt?: string;
}

export const defaultTaxSettings: TaxSettings = {
  isEnabled: false,
  mode: 'exclusive',
  label: 'VAT',
  applyOn: 'subtotal',
  rules: [
    {
      id: 'vat-standard',
      name: 'Standard VAT',
      rate: 15,
      isEnabled: true,
      description: 'Standard rate applied to all taxable goods',
    },
  ],
  categoryRates: [],
  note: 'Prices are inclusive of applicable government taxes where noted.',
  registrationNumber: '',
};

/* -------------------------------------------------------------------------- */
/*  Bangladesh VAT presets (NBR, FY2026–27)                                   */
/* -------------------------------------------------------------------------- */

export interface TaxPreset {
  id: string;
  name: string;
  description: string;
  /** Rate applied to products with no category override. */
  defaultRate: number;
  /** Category overrides seeded alongside the default rate. */
  categoryRates: TaxCategoryRate[];
}

/**
 * Bangladesh VAT rates by sector. Category names are matched
 * case-insensitively against `Product.categories`, so an admin can rename
 * or remap them on the Taxes page.
 */
export const BANGLADESH_VAT_PRESET: TaxPreset = {
  id: 'bd-vat',
  name: 'Bangladesh VAT (FY2026–27)',
  description:
    'Standard 15% with sector rates: trading-stage goods 7.5%, general restaurants and IT services 5%, exports 0%, basic essentials exempt.',
  defaultRate: 15,
  categoryRates: [
    { category: 'Trading Stage Goods', rate: 7.5, note: 'Trading-stage supply' },
    { category: 'Restaurants', rate: 5, note: 'General restaurant service' },
    { category: 'IT Services', rate: 5, note: 'IT-enabled service' },
    { category: 'Internet & ISP', rate: 5, note: 'ISP service' },
    { category: 'Ride Sharing', rate: 5, note: 'Ride-sharing service' },
    { category: 'Exports', rate: 0, note: 'Zero-rated export' },
    { category: 'Basic Essentials', rate: 0, note: 'Exempt — basic foodstuff' },
  ],
};

export const TAX_PRESETS: TaxPreset[] = [BANGLADESH_VAT_PRESET];

/**
 * Builds tax settings from a preset, keeping the store's current mode,
 * apply-on choice and registration details.
 */
export function applyTaxPreset(preset: TaxPreset, current: TaxSettings): TaxSettings {
  return {
    ...current,
    isEnabled: true,
    label: 'VAT',
    rules: [
      {
        id: 'vat-standard',
        name: 'Standard VAT',
        rate: preset.defaultRate,
        isEnabled: true,
        description: 'Applied to products without a category override',
      },
    ],
    categoryRates: preset.categoryRates.map((rate) => ({ ...rate })),
  };
}

export interface TaxLine {
  id: string;
  name: string;
  rate: number;
  amount: number;
}

export interface TaxBreakdown {
  /** True when tax was actually charged. */
  applied: boolean;
  label: string;
  mode: TaxMode;
  /** Combined rate of every enabled rule, in percent. */
  rate: number;
  /** Tax amount added to (exclusive) or contained in (inclusive) the base. */
  amount: number;
  /** Amount the tax was calculated on. */
  taxableBase: number;
  /** Per-rule amounts, for invoices that itemise tax. */
  lines: TaxLine[];
}

export const EMPTY_TAX_BREAKDOWN: TaxBreakdown = {
  applied: false,
  label: 'Tax',
  mode: 'exclusive',
  rate: 0,
  amount: 0,
  taxableBase: 0,
  lines: [],
};

const round2 = (value: number) => Math.round((Number(value) || 0) * 100) / 100;

/** Coerces stored settings (possibly partial or legacy) into a safe shape. */
export function normalizeTaxSettings(input: unknown): TaxSettings {
  const raw = (input && typeof input === 'object' ? input : {}) as Partial<TaxSettings>;
  const rules = Array.isArray(raw.rules)
    ? raw.rules
        .filter((rule): rule is TaxRule => Boolean(rule) && typeof rule === 'object')
        .map((rule, index) => ({
          id: String(rule.id || `rule-${index + 1}`),
          name: String(rule.name || `Tax ${index + 1}`).trim() || `Tax ${index + 1}`,
          rate: Math.max(0, Math.min(100, Number(rule.rate) || 0)),
          isEnabled: rule.isEnabled !== false,
          description: rule.description ? String(rule.description) : undefined,
        }))
    : defaultTaxSettings.rules;

  const categoryRates = Array.isArray(raw.categoryRates)
    ? raw.categoryRates
        .filter((entry): entry is TaxCategoryRate => Boolean(entry) && typeof entry === 'object')
        .map((entry) => ({
          category: String(entry.category || '').trim(),
          rate: Math.max(0, Math.min(100, Number(entry.rate) || 0)),
          note: entry.note ? String(entry.note) : undefined,
        }))
        .filter((entry) => entry.category.length > 0)
    : [];

  return {
    isEnabled: raw.isEnabled === true,
    mode: raw.mode === 'inclusive' ? 'inclusive' : 'exclusive',
    label: String(raw.label || defaultTaxSettings.label).trim() || defaultTaxSettings.label,
    applyOn: raw.applyOn === 'subtotal_plus_shipping' ? 'subtotal_plus_shipping' : 'subtotal',
    rules,
    categoryRates,
    note: typeof raw.note === 'string' ? raw.note : defaultTaxSettings.note,
    registrationNumber:
      typeof raw.registrationNumber === 'string' ? raw.registrationNumber : '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

/** Combined percentage of every enabled rule. */
export function effectiveTaxRate(settings: TaxSettings): number {
  if (!settings.isEnabled) return 0;
  const total = settings.rules
    .filter((rule) => rule.isEnabled && rule.rate > 0)
    .reduce((sum, rule) => sum + rule.rate, 0);
  return Math.round(total * 1000) / 1000;
}

/**
 * Finds the category override that applies to a product.
 *
 * Matching is case-insensitive and ignores surrounding whitespace. When a
 * product sits in several mapped categories the highest rate wins, so a
 * product can never be under-taxed by being filed under a cheaper category.
 *
 * An exempt (0%) mapping only applies when no other *mapped* category is
 * taxable. A product tagged both "Basic Essentials" and a taxable category
 * is taxed at the taxable rate rather than escaping VAT.
 */
export function resolveCategoryRate(
  settings: TaxSettings,
  categories: string[] | undefined
): TaxCategoryRate | undefined {
  if (!Array.isArray(categories) || categories.length === 0) return undefined;
  const normalized = new Set(
    categories.map((name) => String(name || '').trim().toLowerCase()).filter(Boolean)
  );
  const matches = settings.categoryRates.filter((entry) =>
    normalized.has(entry.category.trim().toLowerCase())
  );
  if (matches.length === 0) return undefined;

  // Highest rate among the matched categories wins.
  return matches.reduce((winner, entry) => (entry.rate > winner.rate ? entry : winner));
}

/** A cart line, as far as tax is concerned. */
export interface TaxableLine {
  /** Discounted line amount (unit price × quantity, after discounts). */
  amount: number;
  /** Product categories, used to look up a category override. */
  categories?: string[];
}

/** Tax amount for one rate group, honouring the pricing mode. */
function taxForBase(base: number, rate: number, mode: TaxMode): number {
  if (base <= 0 || rate <= 0) return 0;
  return mode === 'inclusive'
    ? round2(base - base / (1 + rate / 100))
    : round2((base * rate) / 100);
}

/**
 * Calculates tax for a cart.
 *
 * When `lines` is supplied, each line is taxed at its own category rate, so
 * a cart mixing 15% goods with exempt essentials is taxed correctly. Without
 * `lines`, the whole subtotal is taxed at the store's default rate.
 *
 * @param settings  Store tax configuration.
 * @param subtotal  Discounted goods subtotal (after coupons / manual discounts).
 * @param shipping  Shipping charge, included in the base when `applyOn` says so.
 * @param lines     Optional per-line breakdown for category-aware tax.
 */
export function computeTax(
  settings: TaxSettings,
  subtotal: number,
  shipping = 0,
  lines?: TaxableLine[]
): TaxBreakdown {
  const safeSubtotal = Math.max(0, Number(subtotal) || 0);
  const safeShipping = Math.max(0, Number(shipping) || 0);
  const defaultRate = effectiveTaxRate(settings);
  const label = settings.label || 'Tax';

  if (!settings.isEnabled || (defaultRate <= 0 && settings.categoryRates.length === 0)) {
    return { ...EMPTY_TAX_BREAKDOWN, label, mode: settings.mode };
  }

  // Group taxable amounts by rate so each group is taxed at its own rate.
  const groups = new Map<number, { base: number; note?: string }>();
  const addToGroup = (rate: number, amount: number, note?: string) => {
    if (amount <= 0) return;
    const existing = groups.get(rate);
    if (existing) existing.base = round2(existing.base + amount);
    else groups.set(rate, { base: round2(amount), note });
  };

  const usableLines = Array.isArray(lines) ? lines.filter((line) => Number(line?.amount) > 0) : [];

  if (usableLines.length > 0) {
    for (const line of usableLines) {
      const override = resolveCategoryRate(settings, line.categories);
      const rate = override ? override.rate : defaultRate;
      addToGroup(rate, Number(line.amount) || 0, override?.note);
    }
    // Shipping follows the store default rate, never a category override.
    if (settings.applyOn === 'subtotal_plus_shipping' && safeShipping > 0) {
      addToGroup(defaultRate, safeShipping);
    }
  } else {
    const base =
      settings.applyOn === 'subtotal_plus_shipping' ? safeSubtotal + safeShipping : safeSubtotal;
    addToGroup(defaultRate, base);
  }

  let amount = 0;
  let taxableBase = 0;
  const taxLines: TaxLine[] = [];
  for (const [rate, group] of groups) {
    const groupTax = taxForBase(group.base, rate, settings.mode);
    amount = round2(amount + groupTax);
    taxableBase = round2(taxableBase + group.base);
    taxLines.push({
      id: `rate-${rate}`,
      name: group.note ? `${label} ${rate}% — ${group.note}` : `${label} ${rate}%`,
      rate,
      amount: groupTax,
    });
  }

  // Highest rate first reads better on an invoice.
  taxLines.sort((a, b) => b.rate - a.rate);

  // Guard against rounding drift so the line items always sum to the total.
  if (taxLines.length > 0) {
    const drift = round2(amount - taxLines.reduce((sum, line) => sum + line.amount, 0));
    if (drift !== 0) taxLines[0].amount = round2(taxLines[0].amount + drift);
  }

  // Effective rate across the whole cart, for display.
  const rate =
    settings.mode === 'inclusive'
      ? taxableBase > 0
        ? Math.round((amount / (taxableBase - amount)) * 100 * 1000) / 1000
        : 0
      : taxableBase > 0
        ? Math.round((amount / taxableBase) * 100 * 1000) / 1000
        : 0;

  return {
    applied: amount > 0,
    label,
    mode: settings.mode,
    rate,
    amount,
    taxableBase,
    lines: taxLines,
  };
}

/**
 * Returns the order total given a discounted subtotal, shipping and tax.
 *
 * Inclusive tax is already inside the subtotal, so it must not be added again.
 */
export function computeTaxedTotal(
  subtotal: number,
  shipping: number,
  tax: TaxBreakdown
): number {
  const safeSubtotal = Math.max(0, Number(subtotal) || 0);
  const safeShipping = Math.max(0, Number(shipping) || 0);
  const taxAmount = tax.mode === 'inclusive' ? 0 : tax.amount;
  return round2(Math.max(0, safeSubtotal + safeShipping + taxAmount));
}

/** Human label for a tax line, e.g. "VAT (15%)" or "VAT (mixed)". */
export function taxLineLabel(tax: TaxBreakdown): string {
  if (!tax.applied) return tax.label;
  // A cart spanning several category rates has no single percentage.
  const distinctRates = new Set(tax.lines.map((line) => line.rate));
  if (distinctRates.size > 1) return `${tax.label} (mixed)`;
  const rate = Number(tax.rate.toFixed(2));
  return `${tax.label} (${rate}%)`;
}
