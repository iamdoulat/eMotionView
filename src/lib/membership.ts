export type MembershipTierType = 'free' | 'paid';

export type MembershipCardTheme = 'violet' | 'emerald' | 'amber' | 'slate' | 'rose';

export interface MembershipPlan {
  id: string;
  name: string;
  tierType: MembershipTierType;
  discountPercent: number;
  fee: number;
  durationDays: number; // 0 = lifetime
  benefits: string;
  theme: MembershipCardTheme;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CustomerMembership {
  id: string;
  customerId?: string;
  customerName: string;
  mobileNumber: string;
  normalizedMobile: string;
  email?: string;
  avatar?: string;
  planId: string;
  planName: string;
  tierType: MembershipTierType;
  discountPercent: number;
  theme: MembershipCardTheme;
  cardNumber: string;
  status: 'active' | 'expired' | 'suspended';
  feePaid: number;
  startedAt: string;
  expiresAt?: string;
  notes?: string;
  totalSavings?: number;
  usageCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Normalizes a mobile number for reliable matching across formats
 * (e.g. "+8801712345678", "8801712345678", "01712-345678" -> "01712345678" / last 10-11 digits).
 */
export function normalizeMobileForMatch(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('880') && digits.length >= 13) {
    return '0' + digits.slice(3);
  }
  return digits;
}

export function generateMembershipCardNumber(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const c1 = chars[Math.floor(Math.random() * chars.length)];
  const c2 = chars[Math.floor(Math.random() * chars.length)];
  return `MEM-${c1}${c2}-${num}`;
}

export function isMembershipActive(membership?: Partial<CustomerMembership> | null): boolean {
  if (!membership) return false;
  if (membership.status !== 'active') return false;
  if (membership.expiresAt) {
    const exp = new Date(membership.expiresAt).getTime();
    if (Number.isFinite(exp) && exp < Date.now()) {
      return false;
    }
  }
  return true;
}

export function computeMembershipDiscount(subtotal: number, discountPercent: number): number {
  const base = Number(subtotal) || 0;
  const pct = Math.max(0, Math.min(100, Number(discountPercent) || 0));
  if (base <= 0 || pct <= 0) return 0;
  return Math.round(((base * pct) / 100) * 100) / 100;
}

export function getCardThemeGradient(theme?: MembershipCardTheme): string {
  switch (theme) {
    case 'emerald':
      return 'from-emerald-600 via-teal-600 to-cyan-700';
    case 'amber':
      return 'from-amber-500 via-orange-600 to-yellow-600';
    case 'rose':
      return 'from-rose-600 via-pink-600 to-fuchsia-700';
    case 'slate':
      return 'from-slate-700 via-slate-800 to-zinc-900';
    case 'violet':
    default:
      return 'from-violet-600 via-indigo-600 to-fuchsia-600';
  }
}

export function generateShortInvoiceCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}
