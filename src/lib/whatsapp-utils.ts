/**
 * Normalizes a WhatsApp phone number or URL into a clickable https://wa.me/... link.
 */
export function buildWhatsappHref(raw?: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const digits = trimmed.replace(/[^0-9]/g, "");
  if (!digits) return "";
  const normalized = digits.startsWith("0") && digits.length === 11 ? `88${digits}` : digits;
  return `https://wa.me/${normalized}`;
}
