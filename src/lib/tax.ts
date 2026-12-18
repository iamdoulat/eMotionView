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
  note: 'Prices are inclusive of applicable government taxes where noted.',
  registrationNumber: '',
};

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

  return {
    isEnabled: raw.isEnabled === true,
    mode: raw.mode === 'inclusive' ? 'inclusive' : 'exclusive',
    label: String(raw.label || defaultTaxSettings.label).trim() || defaultTaxSettings.label,
    applyOn: raw.applyOn === 'subtotal_plus_shipping' ? 'subtotal_plus_shipping' : 'subtotal',
    rules,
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
 * Calculates tax for a cart.
 *
 * @param settings  Store tax configuration.
 * @param subtotal  Discounted goods subtotal (after coupons / manual discounts).
 * @param shipping  Shipping charge, included in the base when `applyOn` says so.
 */
export function computeTax(
  settings: TaxSettings,
  subtotal: number,
  shipping = 0
): TaxBreakdown {
  const safeSubtotal = Math.max(0, Number(subtotal) || 0);
  const safeShipping = Math.max(0, Number(shipping) || 0);
  const rate = effectiveTaxRate(settings);

  if (!settings.isEnabled || rate <= 0) {
    return { ...EMPTY_TAX_BREAKDOWN, label: settings.label || 'Tax', mode: settings.mode };
  }

  const base =
    settings.applyOn === 'subtotal_plus_shipping' ? safeSubtotal + safeShipping : safeSubtotal;

  // Inclusive pricing: the base already contains tax, so extract it.
  const amount =
    settings.mode === 'inclusive'
      ? round2(base - base / (1 + rate / 100))
      : round2((base * rate) / 100);

  const enabledRules = settings.rules.filter((rule) => rule.isEnabled && rule.rate > 0);
  const lines: TaxLine[] = enabledRules.map((rule) => ({
    id: rule.id,
    name: rule.name,
    rate: rule.rate,
    amount: round2(amount * (rule.rate / rate)),
  }));

  // Guard against rounding drift so the line items always sum to the total.
  if (lines.length > 0) {
    const drift = round2(amount - lines.reduce((sum, line) => sum + line.amount, 0));
    if (drift !== 0) lines[lines.length - 1].amount = round2(lines[lines.length - 1].amount + drift);
  }

  return {
    applied: amount > 0,
    label: settings.label || 'Tax',
    mode: settings.mode,
    rate,
    amount,
    taxableBase: round2(base),
    lines,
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

/** Human label for a tax line, e.g. "VAT (15%)". */
export function taxLineLabel(tax: TaxBreakdown): string {
  if (!tax.applied) return tax.label;
  const rate = Number(tax.rate.toFixed(2));
  return `${tax.label} (${rate}%)`;
}
