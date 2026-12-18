

export type Product = {
  id: string;
  name: string;
  permalink?: string;
  description: string;
  price: number;
  originalPrice?: number;
  discountPercentage?: number;
  categories: string[];
  brand: string;
  rating: number;
  reviewCount: number;
  images: string[];
  features: string[];
  specifications: Record<string, string>;
  sku: string;
  barcode?: string;
  barcodeSymbology?: 'CODE128' | 'EAN13' | 'UPCA';
  barcodeSource?: 'sku' | 'sequential' | 'random' | 'manual';
  barcodeGeneratedAt?: string;
  stock: number;
  manageStock?: boolean;
  supplier: string;
  warranty?: string;
  points?: number;
  productType: 'Physical' | 'Digital';
  downloadUrl?: string;
  digitalProductNote?: string;
  productAttributes?: { name: string; values: string[] }[];
  videoUrl?: string;
  createdAt?: string; // Added timestamp field
};

export type Review = {
  id: string;
  productId: string;
  userId: string;
  author: string;
  avatar: string;
  rating: number;
  title: string;
  comment: string;
  date: string;
  status: 'pending' | 'approved' | 'rejected';
  reply?: {
    text: string;
    date: string;
    author: string;
  };
};

export interface ProductQuestion {
  id: string;
  productId: string;
  userId: string;
  author: string;
  avatar?: string;
  question: string;
  date: string;
  status: 'unanswered' | 'answered';
  reply?: {
    text: string;
    date: string;
    author: string;
  };
}

export type ShippingAddress = {
  fullName?: string;
  firstName?: string;
  lastName?: string;
  street: string;
  upazila?: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
  phone?: string;
  addressType?: 'home' | 'office';
}

export type PaymentMethod = 'card' | 'bkash' | 'sslcommerz' | 'cod' | 'stripe' | 'paypal' | 'wallet';
export type PaymentStatus = 'pending' | 'completed' | 'failed' | 'refunded';
export type Currency = 'USD' | 'CAD' | 'BDT' | 'QAR' | 'AED' | 'SAR';

export type ShippingMethodType = 'flat_rate' | 'free_shipping' | 'local_pickup';

export type ShippingMethod = {
  id: string;
  type: ShippingMethodType;
  title: string;
  cost: number;
  isEnabled: boolean;
  minOrderAmount?: number; // For free shipping threshold
  description?: string;
};

export type ShippingSettings = {
  methods: ShippingMethod[];
  updatedAt?: string;
  updatedBy?: string;
};

export type BkashPaymentDetails = {
  paymentID: string;
  transactionID?: string;
  trxID?: string;
  payerReference?: string;
  customerMsisdn?: string;
  amount: number;
  currency: string;
  intent: string;
  merchantInvoiceNumber?: string;
}

export type SSLCommerzPaymentDetails = {
  tran_id: string;
  val_id: string;
  amount: number;
  card_type?: string;
  store_amount?: number;
  card_no?: string;
  bank_tran_id?: string;
  status: string;
  tran_date: string;
  currency: string;
  card_issuer?: string;
  card_brand?: string;
  card_issuer_country?: string;
  verify_sign?: string;
  verify_key?: string;
  risk_level?: string;
  risk_title?: string;
}

export type PaymentDetails = {
  method: PaymentMethod;
  status: PaymentStatus;
  transactionId?: string;
  trxID?: string;
  amount?: number;
  walletAmountUsed?: number;
  payableDue?: number;
  currency?: string;
  paidAt?: string;
  createdAt?: string;
  bkash?: BkashPaymentDetails;
  sslcommerz?: SSLCommerzPaymentDetails;
}

export type BkashSettings = {
  appKey: string;
  appSecret: string;
  username: string;
  password: string;
  isSandbox: boolean;
  isEnabled: boolean;
  baseURL: string;
  updatedAt?: string;
  updatedBy?: string;
}

export type SSLCommerzSettings = {
  storeId: string;
  storePassword: string;
  isSandbox: boolean;
  isEnabled: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export type CODSettings = {
  isEnabled: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export type StripeSettings = {
  publishableKey: string;
  secretKey: string;
  isSandbox: boolean;
  isEnabled: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export type PayPalSettings = {
  clientId: string;
  secret: string;
  isSandbox: boolean;
  isEnabled: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export type CurrencySettings = {
  currency: Currency;
  updatedAt?: string;
  updatedBy?: string;
}

export type CouponDiscountType = 'percentage' | 'fixed';

export interface Coupon {
  id: string;
  code: string; // Stored uppercase e.g. "WELCOME10"
  title?: string;
  description?: string;
  discountType: CouponDiscountType; // 'percentage' | 'fixed'
  discountAmount: number; // e.g. 10 (%) or 200 (BDT)
  minSpend?: number; // Minimum cart subtotal required to apply
  maxDiscount?: number; // Capped discount for percentage vouchers (e.g. max 500 BDT)
  startDate?: string; // ISO date string
  endDate?: string; // ISO date string for expiry
  usageLimit?: number; // Maximum times this coupon can be redeemed
  usedCount: number; // Current redemption count
  isActive: boolean; // Enable/Disable status
  createdAt: string;
  updatedAt?: string;
}

export type Order = {
  id: string;
  userId: string;
  orderNumber: string;
  date: string;
  customerName: string;
  customerAvatar: string;
  customerEmail: string;
  status: 'Pending' | 'Delivered' | 'Processing' | 'Shipped' | 'Cancelled';
  total: number;
  walletAmountUsed?: number;
  currency?: Currency; // Currency used for this order
  couponCode?: string;
  couponDiscount?: number;
  /** Tax charged on this order, captured at the time of sale. */
  taxLabel?: string;
  taxRate?: number;
  taxAmount?: number;
  taxMode?: 'exclusive' | 'inclusive';
  shippingAddress?: ShippingAddress;
  shippingMethod?: {
    id: string;
    title: string;
    cost: number;
  };
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  paymentDetails?: PaymentDetails;
  items: {
    productId: string;
    name: string;
    image: string;
    quantity: number;
    price: number;
    productType: 'Physical' | 'Digital';
    sku?: string; // Added SKU field
    downloadUrl?: string;
    digitalProductNote?: string;
    permalink?: string;
    /** Product categories, used to resolve the tax rate for this line. */
    categories?: string[];
  }[];
  notes?: string;
};

export type User = {
  id: string; // Firestore document ID
  uid: string; // Firebase Auth User ID
  name: string;
  email: string;
  mobileNumber?: string;
  avatar: string;
  registeredDate: string;
  status: 'Active' | 'Inactive';
  lastLogin: string;
  role: 'Admin' | 'Manager' | 'Staff' | 'Customer';
  points?: number;
  department?: string;
  permissions?: string[];
  bio?: string;
};

export type Category = {
  id: string;
  name: string;
  description: string;
  permalink: string;
  image?: string;
  banner?: string;
  parentId?: string | null;
  parentName?: string | null;
  isFeatured?: boolean;
  showInMenu?: boolean;
  order?: number;
  metaTitle?: string;
  metaDescription?: string;
  metaKeywords?: string;
};

export type Brand = {
  id: string;
  name: string;
  logo: string;
  permalink: string;
  description?: string;
  banner?: string;
  website?: string;
  isFeatured?: boolean;
  order?: number;
  metaTitle?: string;
  metaDescription?: string;
  metaKeywords?: string;
};

export type AttributeValueDetail = {
  value: string;
  colorHex?: string;
  image?: string;
};

export type Attribute = {
  id: string;
  name: string;
  code?: string;
  displayType?: "button" | "color" | "select" | "radio";
  description?: string;
  values: string[];
  valueDetails?: AttributeValueDetail[];
  order?: number;
  isRequired?: boolean;
  isActive?: boolean;
};

export type Supplier = {
  id: string;
  name: string;
  contactPerson: string;
  email: string;
  permalink: string;
  phone?: string;
  company?: string;
  logo?: string;
  website?: string;
  address?: string;
  city?: string;
  country?: string;
  taxId?: string;
  status?: "active" | "inactive" | "pending";
  notes?: string;
};

// Types for Homepage Settings
export interface FeaturedCategory {
  id: string;
  name: string;
  image: string;
}
export interface PromoBanner {
  id: string;
  image: string;
  link?: string;
}
export interface SingleBanner {
  image: string;
  link?: string;
}
export type SectionType =
  | 'featured-categories'
  | 'product-grid'
  | 'promo-banner-pair'
  | 'single-banner-large'
  | 'promo-banner-trio'
  | 'one-column-banner'
  | 'two-column-banner'
  | 'three-column-banner';

export interface Section {
  id: string;
  name: string;
  type: SectionType;
  content: any;
}
export interface HeroBanner {
  id: number;
  image: string;
  headline?: string;
  subheadline?: string;
  buttonText?: string;
  link?: string;
}

export interface FeatureItem {
  id?: string;
  image: string;
  title: string;
  text: string;
}

export interface TopbarAnnouncementItem {
  id: string;
  text: string;
  link?: string;
  enabled?: boolean;
}

export interface TopbarCustomLink {
  id: string;
  label: string;
  href: string;
  enabled?: boolean;
}

export interface TopbarSettings {
  enabled: boolean;
  announcements: TopbarAnnouncementItem[];
  animationSpeed: number; // Duration in seconds per slide (e.g., 3.5s)
  isAnimationEnabled: boolean;
  showPhone: boolean;
  phoneNumber: string;
  phoneLabel?: string;
  showWhatsapp?: boolean;
  whatsappUrl?: string;
  whatsappLabel?: string;
  showAccount: boolean;
  accountLabel?: string;
  showOrderTrack: boolean;
  orderTrackLabel?: string;
  orderTrackHref?: string;
  showCurrency: boolean;
  showThemeToggle: boolean;
  customLinks?: TopbarCustomLink[];
}

export interface FooterSettings {
  storeName?: string;
  showStoreName?: boolean;
  logo: string;
  description: string;
  socialLinks: {
    facebook: string;
    twitter: string;
    instagram: string;
    linkedin: string;
    youtube: string;
    tiktok?: string;
    whatsapp?: string;
  };
  appStore: {
    link: string;
    image: string;
    enabled?: boolean;
  };
  googlePlay: {
    link: string;
    image: string;
    enabled?: boolean;
  };
  companyLinks: {
    label: string;
    href: string;
  }[];
  supportLinks?: {
    label: string;
    href: string;
  }[];
  secondaryMenu?: {
    id?: string;
    label: string;
    href: string;
    target?: string;
    isEnabled?: boolean;
    order?: number;
  }[];
  contact: {
    address: string;
    serviceCenter?: string;
    phone: string;
    phoneLabel?: string;
    email: string;
    whatsapp?: string;
    whatsappLabel?: string;
  };
  membershipsEnabled?: boolean;
  memberships: {
    id: string;
    name: string;
    link: string;
    image: string;
  }[];
  paymentMethodsImage: string;
  copyrightText: string;
  securityBadges: {
    id: string;
    name: string;
    image: string;
  }[];
}


export const products: Product[] = [
  {
    id: 'kospet-tank-t2-smartwatch',
    name: 'KOSPET TANK T2 Smartwatch',
    permalink: 'kospet-tank-t2-smartwatch',
    description: 'The KOSPET TANK T2 is a rugged smartwatch designed for durability and outdoor activities, featuring a military-grade build, long battery life, and comprehensive health tracking.',
    price: 129,
    originalPrice: 159,
    discountPercentage: 19,
    categories: ['Wearables'],
    brand: 'KOSPET',
    rating: 4.8,
    reviewCount: 150,
    images: ['https://placehold.co/600x600.png', 'https://placehold.co/600x600.png', 'https://placehold.co/600x600.png'],
    features: [
      'U.S. MIL-STD-810H Certified',
      '5ATM & IP69K Waterproof',
      '1.43" AMOLED Display',
      'Bluetooth Calling with HIFI Audio',
      '70 Sports Modes with Smart Recognition'
    ],
    specifications: {
      'Display': '1.43 inch AMOLED, 466x466 resolution',
      'Battery': '410mAh Pure Cobalt Battery',
      'Connectivity': 'Bluetooth 5.0',
      'Waterproof Rating': '5ATM & IP69K',
      'Body Materials': 'Metal+ABS+PC'
    },
    sku: 'KSPT-TNK-T2',
    stock: 50,
    supplier: 'KOSPET Direct',
    warranty: '1 Year Brand Warranty',
    points: 130,
    productType: 'Physical',
    createdAt: '2023-10-01T12:00:00Z',
  },
  {
    id: 'haylou-solar-plus-rt3-smartwatch',
    name: 'Haylou Solar Plus RT3 Smartwatch',
    permalink: 'haylou-solar-plus-rt3-smartwatch',
    description: 'A stylish and affordable smartwatch with a crisp AMOLED display, Bluetooth phone calls, and extensive health monitoring features.',
    price: 55,
    categories: ['Wearables'],
    brand: 'Haylou',
    rating: 4.6,
    reviewCount: 230,
    images: ['https://placehold.co/600x600.png', 'https://placehold.co/600x600.png'],
    features: [
      '1.43" AMOLED Display',
      'Bluetooth Phone Calls',
      '105 Sport Modes',
      'SpO2 and Heart Rate Monitoring',
      'IP68 Waterproof'
    ],
    specifications: {
      'Display': '1.43 inch AMOLED, 466x466 resolution',
      'Battery': '280mAh, 7-day battery life',
      'Connectivity': 'Bluetooth 5.2',
      'Waterproof Rating': 'IP68',
      'Sensors': 'Heart rate sensor, motion sensor, SpO2 sensor'
    },
    sku: 'HAY-SOL-RT3',
    stock: 120,
    supplier: 'Haylou Official',
    warranty: '1 Year Brand Warranty',
    points: 55,
    productType: 'Physical',
    createdAt: '2023-10-02T12:00:00Z',
  },
  {
    id: 'soundpeats-air4-wireless-earbuds',
    name: 'Soundpeats Air4 Wireless Earbuds',
    permalink: 'soundpeats-air4-wireless-earbuds',
    description: 'Experience superior sound with Qualcomm aptX Lossless audio, adaptive hybrid active noise cancellation, and long battery life.',
    price: 79,
    categories: ['Audio'],
    brand: 'Soundpeats',
    rating: 4.7,
    reviewCount: 95,
    images: ['https://placehold.co/600x600.png', 'https://placehold.co/600x600.png'],
    features: [
      'aptX Lossless Audio',
      'Adaptive Hybrid Active Noise Cancellation',
      'Bluetooth 5.3 Multipoint Connection',
      '6-Mic CVC Noise Cancellation for Calls',
      '26 Hours of Playtime'
    ],
    specifications: {
      'Bluetooth': 'V5.3',
      'Profiles': 'A2DP/AVRCP/HFP/HSP',
      'Chipset': 'QCC3071',
      'Supported Codecs': 'aptX Lossless/aptX Adaptive/AAC/SBC',
      'Battery Capacity': '35*2 mAH (earbuds), 330mAH (case)'
    },
    sku: 'SP-AIR4-BLK',
    stock: 80,
    supplier: 'Soundpeats Global',
    warranty: '6 Months Warranty',
    points: 80,
    productType: 'Physical',
    createdAt: '2023-10-03T12:00:00Z',
  },
  {
    id: 'qcy-t13-anc-true-wireless-earbuds',
    name: 'QCY-T13 ANC True Wireless Earbuds',
    permalink: 'qcy-t13-anc-earbuds',
    description: 'Immerse yourself in your music with Active Noise Cancellation and enjoy crystal clear calls with a 4-mic array.',
    price: 35,
    originalPrice: 45,
    discountPercentage: 22,
    categories: ['Audio'],
    brand: 'QCY',
    rating: 4.5,
    reviewCount: 512,
    images: ['https://placehold.co/600x600.png', 'https://placehold.co/600x600.png'],
    features: [
      '28dB Active Noise Cancelling',
      '10mm Dynamic Driver',
      'Bluetooth 5.3',
      '30-Hour total battery life',
      'Wind noise cancellation'
    ],
    specifications: {
      'Driver': '10mm dynamic driver',
      'Connectivity': 'Bluetooth 5.3',
      'Playtime': '7h (ANC off), 5.5h (ANC on)',
      'Total Battery': '30h with charging case',
      'Waterproof': 'IPX5'
    },
    sku: 'QCY-T13-ANC-WHT',
    stock: 250,
    supplier: 'QCY Direct',
    warranty: '6 Months Warranty',
    points: 35,
    productType: 'Physical',
    createdAt: '2023-10-04T12:00:00Z',
  },
];
export const reviews: Omit<Review, 'id' | 'productId'>[] = [];
export const orders: Omit<Order, 'id'>[] = [];

const allUsers: Omit<User, 'id'>[] = [
  {
    uid: 'admin_user_seed_uid',
    name: 'Admin User',
    email: 'admin@example.com',
    mobileNumber: '+880 1711-000001',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80',
    registeredDate: '2023-01-15T10:00:00Z',
    status: 'Active',
    lastLogin: '2024-05-20T10:00:00Z',
    role: 'Admin',
    department: 'System Administration',
    permissions: [
      'manage_products', 'manage_categories', 'manage_brands', 'manage_suppliers',
      'manage_orders', 'manage_customers', 'manage_reviews', 'manage_transactions',
      'manage_coupons', 'manage_banners', 'manage_seo', 'manage_settings',
      'manage_users', 'view_reports', 'export_data'
    ],
    bio: 'Primary store administrator responsible for system configuration, security, and global operations.',
    points: 1000
  },
  {
    uid: 'manager_user_seed_uid',
    name: 'Sarah Rahman',
    email: 'manager@example.com',
    mobileNumber: '+880 1812-334455',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80',
    registeredDate: '2023-02-20T11:00:00Z',
    status: 'Active',
    lastLogin: '2024-05-19T11:00:00Z',
    role: 'Manager',
    department: 'Inventory & Operations',
    permissions: [
      'manage_products', 'manage_categories', 'manage_brands', 'manage_suppliers',
      'manage_orders', 'manage_customers', 'manage_reviews', 'manage_coupons',
      'view_reports', 'export_data'
    ],
    bio: 'Operations manager overseeing warehouse inventory, product listings, and order fulfillment workflows.',
    points: 500
  },
  {
    uid: 'staff_support_seed_uid',
    name: 'Tanvir Hossain',
    email: 'support@example.com',
    mobileNumber: '+880 1913-778899',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80',
    registeredDate: '2023-06-12T09:30:00Z',
    status: 'Active',
    lastLogin: '2024-05-22T08:15:00Z',
    role: 'Staff',
    department: 'Customer Support & Dispatch',
    permissions: [
      'manage_orders', 'manage_customers', 'manage_reviews'
    ],
    bio: 'Senior customer support lead assisting shoppers with inquiries, ticket resolution, and dispatching.',
    points: 150
  },
  {
    uid: 'customer_olivia_seed_uid',
    name: 'Olivia Martin',
    email: 'olivia.martin@email.com',
    avatar: 'https://placehold.co/100x100.png',
    registeredDate: '2023-03-10T12:00:00Z',
    status: 'Active',
    lastLogin: '2024-05-18T12:00:00Z',
    role: 'Customer',
    points: 250
  },
  {
    uid: 'customer_jackson_seed_uid',
    name: 'Jackson Lee',
    email: 'jackson.lee@email.com',
    avatar: 'https://placehold.co/100x100.png',
    registeredDate: '2023-04-05T13:00:00Z',
    status: 'Active',
    lastLogin: '2024-05-17T13:00:00Z',
    role: 'Customer',
    points: 120
  },
  {
    uid: 'customer_isabella_seed_uid',
    name: 'Isabella Nguyen',
    email: 'isabella.nguyen@email.com',
    avatar: 'https://placehold.co/100x100.png',
    registeredDate: '2023-05-21T14:00:00Z',
    status: 'Inactive',
    lastLogin: '2024-04-01T14:00:00Z',
    role: 'Customer',
    points: 0
  }
];

export const users = allUsers;
export const staffUsers = allUsers.filter(u => u.role !== 'Customer');
export const customerUsers = allUsers.filter(u => u.role === 'Customer');


export const categories: Omit<Category, 'id'>[] = [
  { name: 'Wearables', description: 'Smartwatches and fitness trackers.', permalink: 'wearables' },
  { name: 'Audio', description: 'Headphones, earbuds, and speakers.', permalink: 'audio' },
  { name: 'Smart Home', description: 'Connected devices for your home.', permalink: 'smart-home' },
  { name: 'Accessories', description: 'Chargers, cables, and other essentials.', permalink: 'accessories' },
  { name: 'Laptops', description: 'Portable computers for work and play.', permalink: 'laptops' },
  { name: 'Smartphones', description: 'The latest mobile phones.', permalink: 'smartphones' },
  { name: 'Drones', description: 'Unmanned aerial vehicles for fun and professional use.', permalink: 'drones' },
];
export const brands: Omit<Brand, 'id'>[] = [
  { name: 'KOSPET', logo: 'https://placehold.co/100x40.png', permalink: 'kospet' },
  { name: 'Haylou', logo: 'https://placehold.co/100x40.png', permalink: 'haylou' },
  { name: 'Soundpeats', logo: 'https://placehold.co/100x40.png', permalink: 'soundpeats' },
  { name: 'QCY', logo: 'https://placehold.co/100x40.png', permalink: 'qcy' },
  { name: 'Xiaomi', logo: 'https://placehold.co/100x40.png', permalink: 'xiaomi' },
];
export const attributes: Attribute[] = [
  {
    id: 'attr-color',
    name: 'Color',
    code: 'color',
    displayType: 'color',
    description: 'Product exterior and casing color variations',
    values: ['Black', 'White', 'Silver', 'Blue', 'Red'],
    valueDetails: [
      { value: 'Black', colorHex: '#0f172a' },
      { value: 'White', colorHex: '#ffffff' },
      { value: 'Silver', colorHex: '#94a3b8' },
      { value: 'Blue', colorHex: '#2563eb' },
      { value: 'Red', colorHex: '#ef4444' },
    ],
    order: 1,
    isRequired: true,
    isActive: true,
  },
  {
    id: 'attr-size',
    name: 'Size',
    code: 'size',
    displayType: 'button',
    description: 'Band and strap physical sizes',
    values: ['S', 'M', 'L', 'XL'],
    order: 2,
    isRequired: false,
    isActive: true,
  },
  {
    id: 'attr-storage',
    name: 'Storage',
    code: 'storage',
    displayType: 'button',
    description: 'Internal flash storage capacity',
    values: ['64GB', '128GB', '256GB', '512GB'],
    order: 3,
    isRequired: false,
    isActive: true,
  },
];
export const suppliers: Omit<Supplier, 'id'>[] = [
  {
    name: 'KOSPET Direct',
    contactPerson: 'John Kospet',
    email: 'sales@kospet.com',
    permalink: 'kospet-direct',
    phone: '+880 1711-223344',
    company: 'KOSPET Technology Inc.',
    logo: 'https://placehold.co/120x40.png',
    website: 'https://kospet.com',
    address: 'High-Tech Industrial Park, Nanshan',
    city: 'Shenzhen',
    country: 'China',
    status: 'active',
  },
  {
    name: 'Haylou Official',
    contactPerson: 'Jane Haylou',
    email: 'distro@haylou.com',
    permalink: 'haylou-official',
    phone: '+880 1819-556677',
    company: 'Dongguan Liesheng Electronic Co., Ltd.',
    logo: 'https://placehold.co/120x40.png',
    website: 'https://haylou.info',
    address: 'Suite 401, Building 1, No. 86 Hongtu Rd',
    city: 'Dongguan',
    country: 'China',
    status: 'active',
  },
  {
    name: 'Soundpeats Global',
    contactPerson: 'Peter Sound',
    email: 'global@soundpeats.com',
    permalink: 'soundpeats-global',
    phone: '+880 1912-334455',
    company: 'Shenzhen Ginto E-Commerce Co., Ltd.',
    logo: 'https://placehold.co/120x40.png',
    website: 'https://soundpeats.com',
    address: 'Building B, Galaxy World, Longgang',
    city: 'Shenzhen',
    country: 'China',
    status: 'active',
  },
  {
    name: 'QCY Direct',
    contactPerson: 'Mary QCY',
    email: 'contact@qcy.com',
    permalink: 'qcy-direct',
    phone: '+880 1610-998877',
    company: 'Dongguan Hele Electronics Co., Ltd.',
    logo: 'https://placehold.co/120x40.png',
    website: 'https://qcy.com',
    address: 'Yuehai Intelligent Park, Daojiao',
    city: 'Dongguan',
    country: 'China',
    status: 'active',
  },
  {
    name: 'Tech Wholesalers Inc.',
    contactPerson: 'Sam Smith',
    email: 'sam@techwholesalers.com',
    permalink: 'tech-wholesalers-inc',
    phone: '+880 1722-445566',
    company: 'Tech Wholesalers Bangladesh Ltd.',
    logo: 'https://placehold.co/120x40.png',
    website: 'https://techwholesalers.example.com',
    address: 'Level 5, Motijheel C/A',
    city: 'Dhaka',
    country: 'Bangladesh',
    status: 'active',
  },
];

export const predefinedProductGrids: Section[] = [
  { id: 'new-arr', name: "New Arrivals", type: 'product-grid', content: { category: 'newest' } }, // Changed category
  { id: 'pop-prod', name: "Popular Products", type: 'product-grid', content: { category: 'Audio' } },
  { id: 'smart-watches-grid', name: "Smart Watches", type: 'product-grid', content: { category: 'Wearables' } },
  { id: 'headphones-grid', name: "Headphones", type: 'product-grid', content: { category: 'Audio' } },
];

export const defaultHomepageSections: Section[] = [
  {
    id: 'feat-cat', name: "Featured Categories", type: 'featured-categories', content: [
      { id: 'fc1', name: 'Smart Watches', image: 'https://placehold.co/128x128.png' },
      { id: 'fc2', name: 'Headphones', image: 'https://placehold.co/128x128.png' },
      { id: 'fc3', name: 'Android Smart TVs', image: 'https://placehold.co/128x128.png' },
      { id: 'fc4', name: 'Charger & Cables', image: 'https://placehold.co/128x128.png' },
      { id: 'fc5', name: 'Powerbanks', image: 'https://placehold.co/128x128.png' },
    ]
  },
  predefinedProductGrids[0], // New Arrivals
  {
    id: 'promo-ban', name: "Promotional Banners", type: 'promo-banner-pair', content: [
      { id: 'promo1', image: 'https://placehold.co/800x400.png', link: '#' },
      { id: 'promo2', image: 'https://placehold.co/800x400.png', link: '#' },
    ]
  },
  predefinedProductGrids[1], // Popular Products
  { id: 'smart-watch-banner', name: "Smart Watches", type: 'single-banner-large', content: { image: 'https://placehold.co/1200x150.png', link: '/products?category=Wearables' } },
  { id: 'headphones-banner', name: "Headphones", type: 'single-banner-large', content: { image: 'https://placehold.co/1200x150.png', link: '/products?category=Audio' } },
];

export const defaultHeroBanners: HeroBanner[] = [
  {
    id: 1,
    image: `https://placehold.co/900x440.png`,
    headline: "GADGET FEST",
    subheadline: "Up to 60% off on your favorite gadgets.",
    buttonText: "Shop Now",
    link: "/products",
  },
  {
    id: 2,
    image: `https://placehold.co/900x440.png`,
  },
  {
    id: 3,
    image: `https://placehold.co/900x440.png`,
  },
];

export const defaultFeaturesBar: FeatureItem[] = [
  {
    id: "feature-1",
    image: "/images/features/24-7-support.gif",
    title: "24/7 Support",
    text: "Always here to help",
  },
  {
    id: "feature-2",
    image: "/images/features/online-payment.gif",
    title: "Online Payment",
    text: "Secure checkout",
  },
  {
    id: "feature-3",
    image: "/images/features/authentic-product.gif",
    title: "Authentic Product",
    text: "100% genuine",
  },
  {
    id: "feature-4",
    image: "/images/features/fast-delivery.gif",
    title: "Fast Delivery",
    text: "Fast shipping",
  },
];

export type HomepageHeroVersion = 'v1' | 'v2';

export type ExploreCategoriesSettings = {
  disabledIds: string[];
};

export type ProductCardStyle = 'current' | 'style1' | 'style2' | 'style3' | 'style4';

export type HomepageProductGridSettings = {
  sizingMode: 'auto' | 'manual';
  cardsPerRow: number;
  rows: number;
  cardWidth: number;
  cardHeight: number;
  cardStyle?: ProductCardStyle;
};

export const defaultHomepageProductGridSettings: HomepageProductGridSettings = {
  sizingMode: 'auto',
  cardsPerRow: 6,
  rows: 1,
  cardWidth: 220,
  cardHeight: 340,
  cardStyle: 'current',
};

export const defaultTopbarSettings: TopbarSettings = {
  enabled: true,
  announcements: [
    {
      id: "ann-1",
      text: "Biggest Smart Gadget & SmartPhone Collection",
      link: "",
      enabled: true,
    },
    {
      id: "ann-2",
      text: "100% Genuine Products with Official Brand Warranty",
      link: "/products",
      enabled: true,
    },
    {
      id: "ann-3",
      text: "Nationwide Fast Delivery Across All 64 Districts",
      link: "/track-order",
      enabled: true,
    },
  ],
  animationSpeed: 3.5,
  isAnimationEnabled: true,
  showPhone: true,
  phoneNumber: "09677460460",
  phoneLabel: "09677460460",
  showWhatsapp: false,
  whatsappUrl: "",
  whatsappLabel: "WhatsApp",
  showAccount: true,
  accountLabel: "My Account",
  showOrderTrack: true,
  orderTrackLabel: "Order Track",
  orderTrackHref: "/track-order",
  showCurrency: true,
  showThemeToggle: true,
  customLinks: [],
};

export const defaultFooterSettings: FooterSettings = {
  storeName: "eMotionView",
  showStoreName: true,
  logo: "https://placehold.co/50x50/FFFFFF/1e2128.png",
  description: "Motion View is the largest Eco Product importer and Distributor in Bangladesh and now holds the leading position in the ecosystem industry.",
  socialLinks: {
    facebook: "#",
    twitter: "#",
    instagram: "#",
    linkedin: "#",
    youtube: "#",
    tiktok: "",
    whatsapp: "",
  },
  appStore: {
    link: "#",
    image: "https://placehold.co/135x40.png",
    enabled: true,
  },
  googlePlay: {
    link: "#",
    image: "https://placehold.co/135x40.png",
    enabled: true,
  },
  companyLinks: [
    { href: "/privacy", label: "Privacy Policy" },
    { href: "#", label: "Terms and conditions" },
    { href: "#", label: "Return and Refund Policy" },
    { href: "#", label: "EMI" },
    { href: "#", label: "Warranty" },
    { href: "#", label: "Delivery Policy" },
    { href: "#", label: "Support Center" },
    { href: "/contact", label: "Contact Us" },
  ],
  contact: {
    address: "10/25 (9th Commercial Floor), Eastern Plaza, 70 Bir Uttam C.R Datta Road, Hatirpool, Dhaka-1205",
    serviceCenter: "Multiplan Centre Shop No-629, Level 6, Multiplan Centre, New Elephant Road",
    phone: "09677460460",
    phoneLabel: "",
    email: "motionview22@gmail.com.bd",
    whatsapp: "",
    whatsappLabel: "WhatsApp Support",
  },
  membershipsEnabled: false,
  memberships: [
    { id: "basis", name: "BASIS Member", image: "/images/badges/basis.svg", link: "https://basis.org.bd" },
    { id: "ecab", name: "e-Cab Member", image: "/images/badges/ecab.svg", link: "https://e-cab.net" },
  ],
  paymentMethodsImage: "https://placehold.co/1180x139.png",
  copyrightText: `© ${new Date().getFullYear()} eMotionView. All Rights Reserved.`,
  securityBadges: [
    { id: 'ssl', name: 'SSL Commerz', image: '/images/badges/ssl-secure.svg' },
    { id: 'dmca', name: 'DMCA Protected', image: '/images/badges/dmca-protected.svg' },
  ]
};

export const defaultHomepageAboutHtml = `<section class="online-store-about">

    <h1>Authorized Smartwatch, Earbuds &amp; Power Bank Distributor in Bangladesh</h1>

    <p>
        <strong>eMotionView</strong> is one of Bangladesh's trusted destinations
        for smart gadgets, technology accessories, and lifestyle electronics.
        We offer a premium collection of innovative products designed to make
        everyday life smarter, easier, and more convenient.
    </p>

    <p>
        With a strong commitment to quality, authenticity, and customer
        satisfaction, eMotionView provides a seamless shopping experience
        combining genuine products, competitive prices, and reliable nationwide
        delivery.
    </p>

    <p>
        As an authorized distributor of globally recognized brands, including
        <a href="https://motionview.com.bd/brand/Anker">Anker</a>,
        <a href="https://motionview.com.bd/brand/Amazfit">Amazfit</a>,
        <a href="https://motionview.com.bd/brand/Oneplus">OnePlus</a>,
        <a href="https://motionview.com.bd/brand/FONENG">Foneng</a>,
        <a href="https://motionview.com.bd/brand/Haylou">Haylou</a>,
        <a href="https://motionview.com.bd/brand/Imiki">Imiki</a>,
        <a href="https://motionview.com.bd/brand/Kospet">Kospet</a>,
        <a href="https://motionview.com.bd/brand/Oraimo">Oraimo</a>,
        <a href="https://motionview.com.bd/brand/Xiaomi">Xiaomi</a>,
        Kieslect, and Mibro, we bring the latest technology to customers
        across Bangladesh.
    </p>

    <p>
        From smartwatches and wireless earbuds to Bluetooth speakers,
        neckbands, power banks, charging accessories, and smart home devices,
        we offer a wide range of products to meet your everyday technology
        needs. Our goal is to help you discover the right gadgets with
        confidence and enjoy the latest innovations at competitive prices.
    </p>

    <h2>Why Choose eMotionView?</h2>

    <ul>
        <li>
            <strong>Wide Range of Global Brands:</strong>
            Explore products from internationally recognized brands and
            discover the latest gadgets, accessories, and smart devices
            in one place.
        </li>

        <li>
            <strong>100% Genuine Products:</strong>
            We are committed to providing authentic products sourced through
            authorized distribution channels, so you can shop with confidence.
        </li>

        <li>
            <strong>Official Warranty Support:</strong>
            Enjoy warranty coverage and after-sales support on eligible
            products, giving you peace of mind with every purchase.
        </li>

        <li>
            <strong>Quality and Reliability:</strong>
            We prioritize quality, product reliability, and customer
            satisfaction when selecting products for our collection.
        </li>

        <li>
            <strong>Competitive Prices:</strong>
            Shop for your favorite gadgets at competitive prices with
            regular offers, special deals, and value-for-money options.
        </li>

        <li>
            <strong>Dedicated Customer Support:</strong>
            Our customer support team is ready to help you with product
            information, recommendations, order inquiries, and after-sales
            assistance.
        </li>

        <li>
            <strong>Convenient Online Shopping:</strong>
            Enjoy an easy-to-use online shopping experience with secure
            payment options and a straightforward ordering process.
        </li>

        <li>
            <strong>Nationwide Delivery:</strong>
            We deliver your favorite gadgets across Bangladesh, making it
            convenient to shop from anywhere in the country.
        </li>
    </ul>

    <h2>Your Trusted Destination for Smart Gadgets</h2>

    <p>
        At eMotionView, we believe technology should make life better.
        Whether you are looking for the latest smartwatch, premium audio
        accessories, smart home products, or everyday tech essentials,
        we are here to help you find the products you need.
    </p>

    <p>
        Discover the latest innovations, shop genuine products, and experience
        reliable service with eMotionView — your destination for smart gadgets
        and technology in Bangladesh.
    </p>

</section>`;
