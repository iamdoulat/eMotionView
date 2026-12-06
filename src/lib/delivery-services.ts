export type DeliveryServiceIcon =
  | 'truck'
  | 'credit-card'
  | 'shield-check'
  | 'rotate-ccw'
  | 'clock'
  | 'package-check'
  | 'headphones';

export type DeliveryServiceColor =
  | 'emerald'
  | 'blue'
  | 'primary'
  | 'amber'
  | 'rose';

export interface DeliveryServiceItem {
  id: string;
  title: string;
  description: string;
  icon: DeliveryServiceIcon;
  color: DeliveryServiceColor;
  enabled: boolean;
}

export interface DeliveryServicesConfig {
  sectionTitle: string;
  showSupportHotline: boolean;
  supportLabel: string;
  supportPhone: string;
  items: DeliveryServiceItem[];
}

export const DEFAULT_DELIVERY_SERVICES: DeliveryServicesConfig = {
  sectionTitle: 'Delivery & Services',
  showSupportHotline: true,
  supportLabel: 'Need Help?',
  supportPhone: '09677460460',
  items: [
    {
      id: 'fast_delivery',
      title: 'Fast Delivery',
      description: 'Inside Dhaka: ৳60 (24-48h)\nOutside Dhaka: ৳120 (2-4 days)',
      icon: 'truck',
      color: 'emerald',
      enabled: true,
    },
    {
      id: 'cash_on_delivery',
      title: 'Cash on Delivery',
      description: 'Pay upon delivery or via bKash / Cards',
      icon: 'credit-card',
      color: 'blue',
      enabled: true,
    },
    {
      id: 'authentic_product',
      title: '100% Authentic Product',
      description: 'Official Brand Certified with Official Warranty',
      icon: 'shield-check',
      color: 'primary',
      enabled: true,
    },
    {
      id: 'seven_days_replacement',
      title: '7 Days Replacement',
      description: 'Easy replacement if found defective',
      icon: 'rotate-ccw',
      color: 'amber',
      enabled: true,
    },
  ],
};

export function normalizeDeliveryServices(raw?: unknown): DeliveryServicesConfig {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_DELIVERY_SERVICES;
  }
  const obj = raw as Record<string, any>;
  const rawItems = Array.isArray(obj.items) ? obj.items : null;
  const items: DeliveryServiceItem[] = rawItems
    ? rawItems
        .filter((it: any) => it && typeof it === 'object')
        .map((it: any, idx: number) => ({
          id: String(it.id || `service_${idx + 1}`),
          title: String(it.title || '').trim() || 'Service',
          description: String(it.description || '').trim(),
          icon: ([
            'truck',
            'credit-card',
            'shield-check',
            'rotate-ccw',
            'clock',
            'package-check',
            'headphones',
          ].includes(it.icon)
            ? it.icon
            : 'shield-check') as DeliveryServiceIcon,
          color: (['emerald', 'blue', 'primary', 'amber', 'rose'].includes(it.color)
            ? it.color
            : 'primary') as DeliveryServiceColor,
          enabled: it.enabled !== false,
        }))
    : DEFAULT_DELIVERY_SERVICES.items;

  return {
    sectionTitle: String(obj.sectionTitle || DEFAULT_DELIVERY_SERVICES.sectionTitle).trim() || 'Delivery & Services',
    showSupportHotline: obj.showSupportHotline !== false,
    supportLabel: String(obj.supportLabel || DEFAULT_DELIVERY_SERVICES.supportLabel).trim() || 'Need Help?',
    supportPhone: String(obj.supportPhone ?? DEFAULT_DELIVERY_SERVICES.supportPhone).trim(),
    items,
  };
}
