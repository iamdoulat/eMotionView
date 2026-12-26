export type InvoiceTemplateStyle = 'modern' | 'classic' | 'minimal' | 'thermal';
export type LinkShortenerProvider = 'switchy' | 'tinyurl' | 'bitly' | 'none';

export type SwitchyPixelPlatform =
  | 'facebook'
  | 'google_ads'
  | 'google_analytics'
  | 'google_tag_manager'
  | 'tiktok'
  | 'linkedin'
  | 'twitter'
  | 'pinterest'
  | 'snapchat'
  | 'quora'
  | 'bing'
  | 'adroll';

export interface SwitchyPixelEntry {
  id: string;
  platform: SwitchyPixelPlatform | string;
  title?: string;
  value: string;
  workspaceId?: number;
}

export interface InvoiceTemplateSettings {
  templateStyle: InvoiceTemplateStyle;
  posTemplateStyle?: 'thermal' | 'modern';
  storeName: string;
  storeLogoUrl: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
  companyWebsite: string;
  taxOrBinNumber: string;
  invoicePrefix: string;
  accentColor: string;
  showQrCode: boolean;
  showCustomerPhone: boolean;
  showProductThumbnails: boolean;
  showAuthorizedSignature: boolean;
  authorizedSignatureTitle: string;
  footerNotes: string;
  termsAndConditions: string;
  googleReviewUrl?: string;
  googleReviewQrUrl?: string;
  showGoogleReviewQr?: boolean;
  googleReviewMessage?: string;
  // Link shortener configuration (Switchy.io is default)
  linkShortenerEnabled?: boolean;
  linkShortenerProvider?: LinkShortenerProvider;
  switchyApiKey?: string;
  switchyDomain?: string;
  switchyTags?: string;
  switchyFolderId?: string;
  switchyPixels?: SwitchyPixelEntry[];
  switchyDomains?: { id: string | number; name: string }[];
  switchyFolders?: { id: string | number; name: string }[];
  tinyurlApiKey?: string;
  tinyurlDomain?: string;
  bitlyApiKey?: string;
  bitlyDomain?: string;
  bitlyGroupGuid?: string;
  updatedAt?: string;
}

export const defaultInvoiceSettings: InvoiceTemplateSettings = {
  templateStyle: 'modern',
  posTemplateStyle: 'thermal',
  storeName: 'eMotionView',
  storeLogoUrl: '',
  companyAddress: '10/25 (9th Commercial Floor), Eastern Plaza, 70 Bir Uttam C.R Datta Road, Hatirpool, Dhaka-1205',
  companyPhone: '09677460460',
  companyEmail: 'info@motionview.com.bd',
  companyWebsite: 'https://motionview.com.bd',
  taxOrBinNumber: 'BIN: 001928374-0102',
  invoicePrefix: 'INV-',
  accentColor: '#7c3aed',
  showQrCode: true,
  showCustomerPhone: true,
  showProductThumbnails: true,
  showAuthorizedSignature: true,
  authorizedSignatureTitle: 'Authorized Signatory',
  footerNotes: 'Thank you for shopping with eMotionView! For official warranty claims, please preserve this invoice receipt.',
  termsAndConditions: '1. Warranty coverage applies as per official manufacturer terms.\n2. Replacement claims accepted within 7 days with intact packaging.\n3. Goods once sold cannot be returned without valid reason.',
  googleReviewUrl: '',
  googleReviewQrUrl: '',
  showGoogleReviewQr: true,
  googleReviewMessage: 'Loved our service? Please share your satisfaction review on Google My Business! Your feedback helps us improve our services.',
  linkShortenerEnabled: true,
  linkShortenerProvider: 'switchy',
  switchyApiKey: '',
  switchyDomain: '',
  switchyTags: 'invoice',
  switchyFolderId: '',
  switchyPixels: [],
  switchyDomains: [],
  switchyFolders: [],
  tinyurlApiKey: '',
  tinyurlDomain: 'tinyurl.com',
  bitlyApiKey: '',
  bitlyDomain: 'bit.ly',
  bitlyGroupGuid: '',
};
