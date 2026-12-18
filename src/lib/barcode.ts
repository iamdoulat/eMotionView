/**
 * Dependency-free barcode engine for eMotionView.
 *
 * - Code 128 (B / C auto-switching) encoder → SVG path, usable in the browser and on the server.
 * - EAN-13 / UPC-A validation + check-digit helpers.
 * - Barcode value generation (SKU based, sequential, random).
 * - Label sheet layout math shared by the Barcode Studio and the POS label printer.
 *
 * Everything here is pure and isomorphic: no DOM, no Node APIs.
 */

export type BarcodeSymbology = 'CODE128' | 'EAN13' | 'UPCA';

export const BARCODE_SYMBOLOGIES: Array<{
  id: BarcodeSymbology;
  label: string;
  description: string;
  digitsOnly: boolean;
  maxLength: number;
}> = [
  {
    id: 'CODE128',
    label: 'Code 128',
    description: 'Full ASCII. Best for SKUs, alphanumeric codes and internal labels.',
    digitsOnly: false,
    maxLength: 48,
  },
  {
    id: 'EAN13',
    label: 'EAN-13',
    description: '13 digits (12 + check digit). Standard retail barcode for Bangladesh & EU.',
    digitsOnly: true,
    maxLength: 13,
  },
  {
    id: 'UPCA',
    label: 'UPC-A',
    description: '12 digits (11 + check digit). North American retail barcode.',
    digitsOnly: true,
    maxLength: 12,
  },
];

/* -------------------------------------------------------------------------- */
/*  Code 128                                                                  */
/* -------------------------------------------------------------------------- */

// Bar/space widths for values 0..106 (each pattern is 6 digits: bar,space,bar,space,bar,space).
const CODE128_PATTERNS: string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

const CODE128_START_B = 104;
const CODE128_START_C = 105;
const CODE128_STOP = 106;
const CODE128_CODE_C = 99;
const CODE128_CODE_B = 100;

function isDigits(value: string): boolean {
  return /^[0-9]+$/.test(value);
}

/**
 * Encodes a value into Code 128 modules (true = bar, false = space).
 * Automatically switches to subset C for long digit runs to keep the symbol narrow.
 */
export function encodeCode128(rawValue: string): boolean[] {
  const value = String(rawValue ?? '');
  if (!value) return [];
  // Code 128 subset B covers ASCII 32..126. Anything else is dropped to keep the symbol scannable.
  const chars = value
    .split('')
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code <= 126;
    });
  if (chars.length === 0) return [];

  const codes: number[] = [];
  let index = 0;

  const digitRunAt = (from: number) => {
    let n = 0;
    while (from + n < chars.length && /[0-9]/.test(chars[from + n])) n += 1;
    return n;
  };

  // Choose the starting subset: C when the value begins with an even-length digit run (>= 4).
  const leadingDigits = digitRunAt(0);

  let subset: 'B' | 'C' = leadingDigits >= 4 && leadingDigits % 2 === 0 ? 'C' : 'B';
  codes.push(subset === 'C' ? CODE128_START_C : CODE128_START_B);

  while (index < chars.length) {
    if (subset === 'C') {
      const remaining = chars.length - index;
      const digitRun = digitRunAt(index);

      if (digitRun >= 2) {
        codes.push(Number(chars[index] + chars[index + 1]));
        index += 2;
        continue;
      }

      // Not enough digits left: fall back to subset B.
      if (remaining > 0) {
        codes.push(CODE128_CODE_B);
        subset = 'B';
        continue;
      }
      break;
    }

    // Subset B: switch to C when a long even digit run starts here.
    const digitRun = digitRunAt(index);
    if (digitRun >= 4 && digitRun % 2 === 0) {
      codes.push(CODE128_CODE_C);
      subset = 'C';
      continue;
    }

    codes.push(chars[index].charCodeAt(0) - 32);
    index += 1;
  }

  // Checksum
  let checksum = codes[0];
  for (let i = 1; i < codes.length; i += 1) {
    checksum += codes[i] * i;
  }
  codes.push(checksum % 103);
  codes.push(CODE128_STOP);

  const modules: boolean[] = [];
  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code];
    if (!pattern) continue;
    for (let i = 0; i < pattern.length; i += 1) {
      const width = Number(pattern[i]);
      const isBar = i % 2 === 0;
      for (let w = 0; w < width; w += 1) modules.push(isBar);
    }
  }
  return modules;
}

/* -------------------------------------------------------------------------- */
/*  EAN-13 / UPC-A                                                            */
/* -------------------------------------------------------------------------- */

const EAN_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const EAN_G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const EAN_R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
const EAN_PARITY = [
  'LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL',
];

export function computeEan13CheckDigit(first12: string): number {
  const digits = first12.replace(/\D/g, '').slice(0, 12).padStart(12, '0').split('').map(Number);
  const sum = digits.reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10;
}

export function computeUpcCheckDigit(first11: string): number {
  const digits = first11.replace(/\D/g, '').slice(0, 11).padStart(11, '0').split('').map(Number);
  const sum = digits.reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10;
}

export function isValidEan13(value: string): boolean {
  const clean = String(value || '').replace(/\D/g, '');
  if (clean.length !== 13) return false;
  return computeEan13CheckDigit(clean.slice(0, 12)) === Number(clean[12]);
}

export function isValidUpcA(value: string): boolean {
  const clean = String(value || '').replace(/\D/g, '');
  if (clean.length !== 12) return false;
  return computeUpcCheckDigit(clean.slice(0, 11)) === Number(clean[11]);
}

/**
 * Returns the value with a correct check digit appended (EAN-13 / UPC-A) or the raw value.
 *
 * When the caller already supplied a full-length code (13 digits for EAN-13, 12 for
 * UPC-A) the payload is kept as-is and only the check digit is recomputed, so typing
 * a complete barcode never silently truncates it.
 */
export function normalizeBarcodeValue(value: string, symbology: BarcodeSymbology): string {
  const clean = String(value ?? '').trim();
  if (symbology === 'EAN13') {
    const digits = clean.replace(/\D/g, '');
    const payload = digits.length >= 13 ? digits.slice(0, 12) : digits.slice(0, 12).padStart(12, '0');
    return `${payload}${computeEan13CheckDigit(payload)}`;
  }
  if (symbology === 'UPCA') {
    const digits = clean.replace(/\D/g, '');
    const payload = digits.length >= 12 ? digits.slice(0, 11) : digits.slice(0, 11).padStart(11, '0');
    return `${payload}${computeUpcCheckDigit(payload)}`;
  }
  return clean;
}

export function validateBarcodeValue(
  value: string,
  symbology: BarcodeSymbology
): { valid: boolean; message?: string } {
  const clean = String(value ?? '').trim();
  if (!clean) return { valid: false, message: 'Barcode value is required.' };
  if (symbology === 'EAN13') {
    if (!/^\d{13}$/.test(clean)) return { valid: false, message: 'EAN-13 needs exactly 13 digits.' };
    if (!isValidEan13(clean)) return { valid: false, message: 'EAN-13 check digit is invalid.' };
    return { valid: true };
  }
  if (symbology === 'UPCA') {
    if (!/^\d{12}$/.test(clean)) return { valid: false, message: 'UPC-A needs exactly 12 digits.' };
    if (!isValidUpcA(clean)) return { valid: false, message: 'UPC-A check digit is invalid.' };
    return { valid: true };
  }
  if (clean.length > 48) return { valid: false, message: 'Code 128 supports up to 48 characters.' };
  if (!/^[\x20-\x7E]+$/.test(clean)) {
    return { valid: false, message: 'Code 128 supports printable ASCII characters only.' };
  }
  return { valid: true };
}

/* -------------------------------------------------------------------------- */
/*  Rendering                                                                 */
/* -------------------------------------------------------------------------- */

export interface BarcodeRenderOptions {
  /** Total width of the symbol in user units (px). */
  width?: number;
  /** Total height of the bars in user units (px). */
  height?: number;
  /** Quiet zone in modules on each side. */
  quietZone?: number;
  /** Module width in user units. Defaults to width / total modules. */
  moduleWidth?: number;
}

export interface BarcodeRenderResult {
  /** SVG path `d` attribute drawing every bar. */
  path: string;
  /** Total symbol width in user units. */
  width: number;
  /** Bar height in user units. */
  height: number;
  /** Number of encoded modules (excluding quiet zones). */
  modules: number;
  /** The text that should be printed under the bars. */
  text: string;
  /** True when the value could not be encoded. */
  empty: boolean;
}

/**
 * Builds an SVG path for the given value. Bars are drawn as rectangles so the
 * result renders crisply at any size and prints identically on thermal printers.
 */
export function renderBarcode(
  value: string,
  symbology: BarcodeSymbology = 'CODE128',
  options: BarcodeRenderOptions = {}
): BarcodeRenderResult {
  const text = String(value ?? '').trim();
  const height = Math.max(8, Math.round(options.height ?? 60));
  const quietZone = Math.max(2, Math.round(options.quietZone ?? 10));

  let modules: boolean[] = [];
  let normalizedText = text;

  if (symbology === 'EAN13' || symbology === 'UPCA') {
    const normalized = normalizeBarcodeValue(text, symbology);
    normalizedText = normalized;
    modules = encodeEanUpcModules(normalized, symbology);
  } else {
    modules = encodeCode128(text);
  }

  if (modules.length === 0) {
    return { path: '', width: 0, height, modules: 0, text: normalizedText, empty: true };
  }

  const totalModules = modules.length + quietZone * 2;
  const moduleWidth =
    options.moduleWidth && options.moduleWidth > 0
      ? options.moduleWidth
      : Math.max(0.6, (options.width ?? 240) / totalModules);

  const segments: string[] = [];
  let runStart = -1;
  for (let i = 0; i <= modules.length; i += 1) {
    const isBar = i < modules.length ? modules[i] : false;
    if (isBar && runStart === -1) {
      runStart = i;
    } else if (!isBar && runStart !== -1) {
      const x = (runStart + quietZone) * moduleWidth;
      const w = (i - runStart) * moduleWidth;
      segments.push(`M${round(x)} 0h${round(w)}v${height}h-${round(w)}z`);
      runStart = -1;
    }
  }

  return {
    path: segments.join(''),
    width: round(totalModules * moduleWidth),
    height,
    modules: modules.length,
    text: normalizedText,
    empty: false,
  };
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function encodeEanUpcModules(value: string, symbology: BarcodeSymbology): boolean[] {
  const digits = value.replace(/\D/g, '');
  const expected = symbology === 'EAN13' ? 13 : 12;
  if (digits.length !== expected) return [];

  const bits: string[] = [];
  if (symbology === 'EAN13') {
    const parity = EAN_PARITY[Number(digits[0])] || 'LLLLLL';
    bits.push('101');
    for (let i = 0; i < 6; i += 1) {
      const d = Number(digits[i + 1]);
      bits.push(parity[i] === 'L' ? EAN_L[d] : EAN_G[d]);
    }
    bits.push('01010');
    for (let i = 0; i < 6; i += 1) {
      bits.push(EAN_R[Number(digits[i + 7])]);
    }
    bits.push('101');
  } else {
    bits.push('101');
    for (let i = 0; i < 6; i += 1) bits.push(EAN_L[Number(digits[i])]);
    bits.push('01010');
    for (let i = 0; i < 6; i += 1) bits.push(EAN_R[Number(digits[i + 6])]);
    bits.push('101');
  }

  return bits.join('').split('').map((b) => b === '1');
}

/* -------------------------------------------------------------------------- */
/*  Value generation                                                          */
/* -------------------------------------------------------------------------- */

export type BarcodeGenerationMode = 'sku' | 'sequential' | 'random';

export interface BarcodeGenerationOptions {
  mode: BarcodeGenerationMode;
  symbology: BarcodeSymbology;
  /** Prefix for sequential / random modes. */
  prefix?: string;
  /** Starting number for sequential mode. */
  startAt?: number;
  /** Zero padding for sequential mode. */
  padding?: number;
  /** Number of random digits for random mode. */
  randomLength?: number;
  /** Existing values that must not be reused. */
  existing?: Iterable<string>;
}

export function slugToBarcodePart(input: string, maxLength = 20): string {
  return String(input || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, maxLength);
}

/** Stable 32-bit FNV-1a hash, used to derive deterministic numeric codes from text. */
function hashString(input: string): number {
  let hash = 0x811c9dc5;
  const text = String(input || '');
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Builds a numeric body of exactly `length` digits from arbitrary text.
 * The hash is mixed with a counter so distinct inputs (and retries) never
 * collapse to the same digits — this is what keeps EAN-13 / UPC-A unique.
 */
function numericBodyFromText(text: string, length: number, attempt = 0): string {
  const digitsNeeded = Math.max(1, length);
  let out = '';
  let salt = attempt;
  while (out.length < digitsNeeded) {
    const hashed = hashString(`${text}#${salt}`);
    out += String(hashed).padStart(10, '0');
    salt += 1;
  }
  return out.slice(0, digitsNeeded);
}

/** Number of digits available for the body, given the symbology and prefix. */
function numericBodyLength(symbology: BarcodeSymbology, prefixDigits: number): number {
  // EAN-13 carries 12 payload digits, UPC-A carries 11.
  const payload = symbology === 'EAN13' ? 12 : 11;
  return Math.max(1, payload - prefixDigits);
}

/** Keeps only the digits of a prefix (numeric symbologies cannot encode letters). */
function numericPrefix(prefix: string): string {
  return String(prefix || '').replace(/\D/g, '');
}

/**
 * Pads a numeric body so `prefix + body` fills the symbology's payload exactly.
 * Padding goes on the LEFT of the body, which keeps the prefix at the front of
 * the final code (left-padding the whole string would push the prefix out).
 */
function padBody(body: string, bodyLength: number): string {
  return body.padStart(bodyLength, '0').slice(-bodyLength);
}

/**
 * Generates a unique barcode value for a product.
 * SKU mode keeps the SKU readable (e.g. `HAY-SOL-RT3`), sequential/random modes
 * produce numeric values that also work with EAN-13 / UPC-A symbologies.
 */
export function generateBarcodeValue(
  seed: { sku?: string; name?: string; brand?: string; id?: string },
  options: BarcodeGenerationOptions
): string {
  const taken = new Set<string>();
  for (const value of options.existing || []) {
    if (value) taken.add(String(value).trim().toUpperCase());
  }

  const prefix = slugToBarcodePart(options.prefix || '', 12);
  const digitsPrefix = numericPrefix(options.prefix || '');

  if (options.mode === 'sku') {
    const base =
      slugToBarcodePart(seed.sku || '', 24) ||
      `${slugToBarcodePart(seed.brand || '', 4)}${slugToBarcodePart(seed.name || '', 8)}` ||
      slugToBarcodePart(seed.id || '', 12) ||
      'PRODUCT';
    if (options.symbology === 'CODE128') {
      let candidate = base;
      let suffix = 1;
      while (taken.has(candidate)) {
        suffix += 1;
        candidate = `${base}-${suffix}`;
      }
      return candidate;
    }

    // Numeric symbologies: derive a stable, unique digit body from the SKU.
    // Hashing (rather than stripping non-digits) keeps different SKUs apart —
    // stripping produced the same all-zero code for every alphanumeric SKU.
    const bodyLength = numericBodyLength(options.symbology, digitsPrefix.length);
    const seedText = `${seed.sku || ''}|${seed.name || ''}|${seed.id || ''}`;
    for (let attempt = 0; attempt < 500; attempt += 1) {
      const body = numericBodyFromText(seedText, bodyLength, attempt);
      const candidate = normalizeBarcodeValue(`${digitsPrefix}${body}`, options.symbology);
      if (!taken.has(candidate.toUpperCase())) return candidate;
    }
    // Extremely unlikely: fall back to a time-seeded body.
    return normalizeBarcodeValue(
      `${digitsPrefix}${numericBodyFromText(`${seedText}#${Date.now()}`, bodyLength)}`,
      options.symbology
    );
  }

  if (options.mode === 'random') {
    const bodyLength = numericBodyLength(options.symbology, digitsPrefix.length);
    const length = Math.min(bodyLength, Math.max(4, options.randomLength ?? 8));
    for (let attempt = 0; attempt < 50; attempt += 1) {
      let body = '';
      for (let i = 0; i < length; i += 1) body += Math.floor(Math.random() * 10);
      // Right-align the random body so the prefix stays at the front.
      const candidate = normalizeBarcodeValue(`${digitsPrefix}${padBody(body, bodyLength)}`, options.symbology);
      if (!taken.has(candidate.toUpperCase())) return candidate;
    }
    return normalizeBarcodeValue(
      `${digitsPrefix}${numericBodyFromText(String(Date.now()), bodyLength)}`,
      options.symbology
    );
  }

  // Sequential
  const bodyLength = numericBodyLength(options.symbology, digitsPrefix.length);
  const padding = Math.min(bodyLength, Math.max(1, options.padding ?? 6));
  let counter = Math.max(0, Math.floor(options.startAt ?? 1));
  for (let attempt = 0; attempt < 100000; attempt += 1) {
    const body = padBody(String(counter), bodyLength);
    const candidate = normalizeBarcodeValue(`${digitsPrefix}${body}`, options.symbology);
    if (!taken.has(candidate.toUpperCase())) return candidate;
    counter += 1;
  }
  return normalizeBarcodeValue(
    `${digitsPrefix}${numericBodyFromText(String(Date.now()), bodyLength)}`,
    options.symbology
  );
}

/* -------------------------------------------------------------------------- */
/*  Label sheet layout                                                        */
/* -------------------------------------------------------------------------- */

export interface LabelSheetPreset {
  id: string;
  /** Human readable name shown in the UI. */
  name: string;
  /** Page size in millimetres. */
  page: { width: number; height: number };
  /** Label size in millimetres. */
  label: { width: number; height: number };
  columns: number;
  rows: number;
  margin: { top: number; left: number };
  gap: { x: number; y: number };
}

export const LABEL_SHEET_PRESETS: LabelSheetPreset[] = [
  {
    id: 'a4-3x8',
    name: 'A4 · 3 × 8 (24 labels)',
    page: { width: 210, height: 297 },
    label: { width: 63.5, height: 33.9 },
    columns: 3,
    rows: 8,
    // 7.5 + 3×63.5 + 2×2.5 + 7.5 = 210.5 → 7.25 keeps the row inside the page.
    margin: { top: 12.7, left: 7.25 },
    gap: { x: 2.5, y: 0 },
  },
  {
    id: 'a4-2x7',
    name: 'A4 · 2 × 7 (14 labels)',
    page: { width: 210, height: 297 },
    label: { width: 99, height: 38 },
    columns: 2,
    rows: 7,
    // 5 + 2×99 + 2 + 5 = 210 exactly; 12 + 7×38 + 6×2 + 12 = 302 → 9.5 top/bottom.
    margin: { top: 9.5, left: 5 },
    gap: { x: 2, y: 2 },
  },
  {
    id: 'a4-4x10',
    name: 'A4 · 4 × 10 (40 labels)',
    page: { width: 210, height: 297 },
    label: { width: 48, height: 25 },
    columns: 4,
    rows: 10,
    margin: { top: 10, left: 6 },
    gap: { x: 2, y: 2 },
  },
  {
    id: 'thermal-50x25',
    name: 'Thermal · 50 × 25 mm',
    page: { width: 50, height: 25 },
    label: { width: 50, height: 25 },
    columns: 1,
    rows: 1,
    margin: { top: 0, left: 0 },
    gap: { x: 0, y: 0 },
  },
  {
    id: 'thermal-40x30',
    name: 'Thermal · 40 × 30 mm',
    page: { width: 40, height: 30 },
    label: { width: 40, height: 30 },
    columns: 1,
    rows: 1,
    margin: { top: 0, left: 0 },
    gap: { x: 0, y: 0 },
  },
];

export function getLabelPreset(id: string): LabelSheetPreset {
  return LABEL_SHEET_PRESETS.find((p) => p.id === id) || LABEL_SHEET_PRESETS[0];
}

export function labelsPerSheet(preset: LabelSheetPreset): number {
  return Math.max(1, preset.columns * preset.rows);
}

export function sheetCount(totalLabels: number, preset: LabelSheetPreset): number {
  return Math.max(1, Math.ceil(totalLabels / labelsPerSheet(preset)));
}

/* -------------------------------------------------------------------------- */
/*  Scanner helpers                                                           */
/* -------------------------------------------------------------------------- */

/**
 * Normalises a scanned value so keyboard-wedge scanners (which append Enter and
 * sometimes prefix/suffix characters) match stored barcodes reliably.
 */
export function normalizeScannedCode(raw: string): string {
  return String(raw ?? '')
    .replace(/[\r\n\t]/g, '')
    .trim()
    .toUpperCase();
}

/** Formats a barcode for display: groups long numeric codes for readability. */
export function formatBarcodeDisplay(value: string): string {
  const clean = String(value ?? '').trim();
  if (/^\d{13}$/.test(clean)) return `${clean[0]} ${clean.slice(1, 7)} ${clean.slice(7)}`;
  if (/^\d{12}$/.test(clean)) return `${clean.slice(0, 1)} ${clean.slice(1, 6)} ${clean.slice(6, 11)} ${clean.slice(11)}`;
  return clean;
}

/* -------------------------------------------------------------------------- */
/*  Scannability                                                              */
/* -------------------------------------------------------------------------- */

/** Minimum module (narrow bar) width in mm for a reliable laser/thermal scan. */
export const MIN_MODULE_MM = 0.19;

export interface BarcodeFitResult {
  /** Number of encoded modules including quiet zones. */
  totalModules: number;
  /** Module width in mm at the given print width. */
  moduleMm: number;
  /** True when the symbol is wide enough to scan reliably. */
  scannable: boolean;
  /** Narrowest label width (mm) that keeps the symbol scannable. */
  minWidthMm: number;
}

/**
 * Checks whether a value can be printed at a given label width without the bars
 * collapsing into each other. Long Code 128 values need a wider label.
 */
export function checkBarcodeFit(
  value: string,
  symbology: BarcodeSymbology,
  availableWidthMm: number
): BarcodeFitResult {
  const rendered = renderBarcode(value, symbology, { width: 1000, height: 50 });
  if (rendered.empty) {
    return { totalModules: 0, moduleMm: 0, scannable: false, minWidthMm: 0 };
  }
  const totalModules = rendered.modules + 20; // quiet zones
  const moduleMm = availableWidthMm / totalModules;
  return {
    totalModules,
    moduleMm,
    scannable: moduleMm >= MIN_MODULE_MM,
    minWidthMm: Math.ceil(totalModules * MIN_MODULE_MM * 10) / 10,
  };
}
