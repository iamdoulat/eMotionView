export type ReportPeriodType = "monthly" | "yearly";

export interface ReportPeriod {
  type: ReportPeriodType;
  year: number;
  month: number; // 0-11, only used when type === "monthly"
}

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function defaultReportPeriod(): ReportPeriod {
  const now = new Date();
  return { type: "monthly", year: now.getFullYear(), month: now.getMonth() };
}

export function toReportDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const raw = String(value).trim();
  if (!raw) return null;
  // Plain YYYY-MM-DD dates should be parsed as local dates, not UTC midnight.
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split("-").map(Number);
    const local = new Date(y, m - 1, d);
    return Number.isNaN(local.getTime()) ? null : local;
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getRecordDate(record: Record<string, any> | null | undefined, keys: string[] = ["date", "createdAt"]): Date | null {
  if (!record) return null;
  for (const key of keys) {
    const parsed = toReportDate(record[key]);
    if (parsed) return parsed;
  }
  return null;
}

export function isDateInPeriod(value: unknown, period: ReportPeriod): boolean {
  const date = toReportDate(value);
  if (!date) return false;
  if (date.getFullYear() !== period.year) return false;
  if (period.type === "yearly") return true;
  return date.getMonth() === period.month;
}

export function isRecordInPeriod(
  record: Record<string, any> | null | undefined,
  period: ReportPeriod,
  keys: string[] = ["date", "createdAt"]
): boolean {
  return isDateInPeriod(getRecordDate(record, keys), period);
}

export function getPeriodRange(period: ReportPeriod): { start: Date; end: Date; label: string } {
  if (period.type === "yearly") {
    return {
      start: new Date(period.year, 0, 1, 0, 0, 0, 0),
      end: new Date(period.year, 11, 31, 23, 59, 59, 999),
      label: `Year ${period.year}`,
    };
  }
  const month = Math.max(0, Math.min(11, period.month));
  return {
    start: new Date(period.year, month, 1, 0, 0, 0, 0),
    end: new Date(period.year, month + 1, 0, 23, 59, 59, 999),
    label: `${MONTH_NAMES[month]} ${period.year}`,
  };
}

export function getPeriodLabel(period: ReportPeriod): string {
  return getPeriodRange(period).label;
}

export function getPeriodSubLabel(period: ReportPeriod): string {
  if (period.type === "yearly") {
    return `Jan – Dec ${period.year} (monthly breakdown)`;
  }
  const month = Math.max(0, Math.min(11, period.month));
  const days = new Date(period.year, month + 1, 0).getDate();
  return `${MONTH_NAMES[month]} 1 – ${MONTH_NAMES[month]} ${days}, ${period.year}`;
}

export function isOrderReportable(order: Record<string, any> | null | undefined): boolean {
  if (!order) return false;
  return String(order.status || "").toLowerCase() !== "cancelled";
}

export function isOrderCancelled(order: Record<string, any> | null | undefined): boolean {
  if (!order) return false;
  return String(order.status || "").toLowerCase() === "cancelled";
}

export async function fetchCollection<T = any>(collection: string): Promise<T[]> {
  try {
    const res = await fetch(`/api/data/${encodeURIComponent(collection)}`, { cache: "no-store" });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? (data as T[]) : [];
  } catch {
    return [];
  }
}

export function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<unknown>>): void {
  const lines = [headers.map(csvEscape).join(",")];
  for (const row of rows) {
    lines.push(row.map(csvEscape).join(","));
  }
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function safeNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function formatReportDate(value: unknown): string {
  const date = toReportDate(value);
  if (!date) return "—";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
