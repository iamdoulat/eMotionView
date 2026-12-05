export type AutomationTriggerType = 'abandoned_cart' | 'wishlist_added';

export type AutomationNodeType =
  | 'trigger'
  | 'verify_number'
  | 'delay'
  | 'discount'
  | 'email'
  | 'whatsapp'
  | 'sms';

export type DelayUnit = 'minutes' | 'hours' | 'days';
export type DiscountOfferPercent = 'none' | '5' | '10';

export interface MobileVerificationResult {
  valid: boolean;
  raw: string;
  formatted: string;
  countryCode?: string;
  expectedCountry?: string;
  reason?: string;
}

export const COUNTRY_DIAL_ENTRIES: { code: string; name: string; dialCode: string }[] = [
  { code: 'BD', name: 'Bangladesh', dialCode: '+880' },
  { code: 'US', name: 'United States', dialCode: '+1' },
  { code: 'GB', name: 'United Kingdom', dialCode: '+44' },
  { code: 'CA', name: 'Canada', dialCode: '+1' },
  { code: 'AE', name: 'United Arab Emirates', dialCode: '+971' },
  { code: 'SA', name: 'Saudi Arabia', dialCode: '+966' },
  { code: 'QA', name: 'Qatar', dialCode: '+974' },
  { code: 'IN', name: 'India', dialCode: '+91' },
  { code: 'MY', name: 'Malaysia', dialCode: '+60' },
  { code: 'SG', name: 'Singapore', dialCode: '+65' },
  { code: 'AU', name: 'Australia', dialCode: '+61' },
  { code: 'DE', name: 'Germany', dialCode: '+49' },
  { code: 'FR', name: 'France', dialCode: '+33' },
  { code: 'IT', name: 'Italy', dialCode: '+39' },
  { code: 'JP', name: 'Japan', dialCode: '+81' },
  { code: 'KR', name: 'South Korea', dialCode: '+82' },
  { code: 'CN', name: 'China', dialCode: '+86' },
  { code: 'PK', name: 'Pakistan', dialCode: '+92' },
  { code: 'NP', name: 'Nepal', dialCode: '+977' },
  { code: 'LK', name: 'Sri Lanka', dialCode: '+94' },
  { code: 'KW', name: 'Kuwait', dialCode: '+965' },
  { code: 'OM', name: 'Oman', dialCode: '+968' },
  { code: 'BH', name: 'Bahrain', dialCode: '+973' },
];

export function resolveCountryDialCode(countryInput?: string | null): {
  dialCode: string;
  countryName: string;
} | null {
  const raw = String(countryInput || '').trim().toLowerCase();
  if (!raw) return null;
  const aliases: Record<string, string> = {
    uk: 'GB',
    usa: 'US',
    uae: 'AE',
    ksa: 'SA',
  };
  const lookupKey = (aliases[raw] || raw).toLowerCase();
  const matched = COUNTRY_DIAL_ENTRIES.find(
    (c) => c.code.toLowerCase() === lookupKey || c.name.toLowerCase() === lookupKey
  );
  return matched ? { dialCode: matched.dialCode, countryName: matched.name } : null;
}

/**
 * Normalizes and validates customer mobile numbers for WhatsApp & SMS dispatch.
 * Fixes common formatting mistakes such as `+880 01851046320` (extra trunk `0` after `+880`)
 * -> `+8801851046320`, local `01851046320` -> `+8801851046320`, and checks profile country code if provided.
 */
export function normalizeAndVerifyMobileNumber(
  rawPhone?: string | null,
  options?: {
    defaultCountryCode?: string;
    profileCountry?: string;
    matchProfileCountry?: boolean;
    stripDoubleZero?: boolean;
  }
): MobileVerificationResult {
  const raw = String(rawPhone || '').trim();
  if (!raw) {
    return {
      valid: false,
      raw,
      formatted: '',
      reason: 'Customer mobile number is missing',
    };
  }

  const stripDoubleZero = options?.stripDoubleZero !== false;
  const resolvedProfileCountry = resolveCountryDialCode(options?.profileCountry);
  const enforceProfileCountry =
    Boolean(resolvedProfileCountry) && options?.matchProfileCountry !== false;

  const effectiveDial =
    resolvedProfileCountry?.dialCode || options?.defaultCountryCode || '+880';
  const defaultCcDigits = effectiveDial.replace(/[^0-9]/g, '') || '880';

  // Reject any letters (a-z) or disallowed special characters (#, %, @, $, /, -, ., {, |, <, >, stray +)
  // Only numeric digits, optional whitespace, and an optional single leading '+' for country code are allowed.
  if (!/^\+?[0-9\s]+$/.test(raw)) {
    return {
      valid: false,
      raw,
      formatted: '',
      reason: 'Only numbers (0-9) allowed; letters and special characters (#, %, @, /, -, ., etc.) are not allowed',
    };
  }

  const hadPlusOr00 = raw.startsWith('+') || raw.startsWith('00');
  let digits = raw.replace(/\s+/g, '').replace(/^\+/, '');
  if (raw.startsWith('00') && digits.startsWith('00')) {
    digits = digits.slice(2);
  }

  if (!digits) {
    return {
      valid: false,
      raw,
      formatted: '',
      reason: 'Mobile number contains no digits',
    };
  }

  // Handle Bangladesh / effective country prefixes and extra trunk 0 issues:
  if (defaultCcDigits === '880') {
    if (stripDoubleZero && /^8800+1\d{9}$/.test(digits)) {
      digits = `880${digits.slice(3).replace(/^0+/, '')}`;
    } else if (/^8801\d{9}$/.test(digits)) {
      // already normalized 8801XXXXXXXXX
    } else if (/^8800[1-9]\d{8,9}$/.test(digits) && stripDoubleZero) {
      digits = `880${digits.slice(3).replace(/^0+/, '')}`;
    } else if (/^01[3-9]\d{8}$/.test(digits)) {
      digits = `88${digits}`; // "01851046320" -> "8801851046320"
    } else if (!hadPlusOr00 && /^1[3-9]\d{8}$/.test(digits)) {
      digits = `880${digits}`; // "1851046320" -> "8801851046320"
    }
  } else {
    if (stripDoubleZero) {
      const ccTrunkRe = new RegExp(`^(${defaultCcDigits})0+(\\d{6,12})$`);
      const match = digits.match(ccTrunkRe);
      if (match) {
        digits = `${match[1]}${match[2]}`;
      }
    }
    if (!hadPlusOr00) {
      if (digits.startsWith('0') && digits.length >= 8 && digits.length <= 13) {
        digits = `${defaultCcDigits}${digits.slice(1)}`;
      } else if (!digits.startsWith(defaultCcDigits) && digits.length >= 7 && digits.length <= 11) {
        digits = `${defaultCcDigits}${digits}`;
      }
    }
  }

  // Enforce profile country <-> country code matching if enabled
  if (enforceProfileCountry && resolvedProfileCountry) {
    const expectedDigits = resolvedProfileCountry.dialCode.replace(/[^0-9]/g, '');
    if (!digits.startsWith(expectedDigits)) {
      return {
        valid: false,
        raw,
        formatted: `+${digits}`,
        countryCode: `+${digits.slice(0, 3)}`,
        expectedCountry: resolvedProfileCountry.countryName,
        reason: `Profile country (${resolvedProfileCountry.countryName}) requires country code ${resolvedProfileCountry.dialCode}`,
      };
    }
  }

  // Validate normalized E.164 digits
  if (digits.startsWith('880')) {
    if (!/^8801[3-9]\d{8}$/.test(digits)) {
      return {
        valid: false,
        raw,
        formatted: `+${digits}`,
        reason: `Invalid BD WhatsApp/SMS format (+${digits}). Expected +8801XXXXXXXXX`,
      };
    }
    return {
      valid: true,
      raw,
      formatted: `+${digits}`,
      countryCode: '+880',
      ...(resolvedProfileCountry ? { expectedCountry: resolvedProfileCountry.countryName } : {}),
    };
  }

  // Generic international E.164 check (8 to 15 digits, first digit 1-9)
  if (!/^[1-9]\d{7,14}$/.test(digits)) {
    return {
      valid: false,
      raw,
      formatted: `+${digits}`,
      reason: 'Invalid international mobile number length (expected 8-15 digits)',
    };
  }

  return {
    valid: true,
    raw,
    formatted: `+${digits}`,
    ...(resolvedProfileCountry
      ? { countryCode: resolvedProfileCountry.dialCode, expectedCountry: resolvedProfileCountry.countryName }
      : {}),
  };
}

export interface AutomationFlowNode {
  id: string;
  type: AutomationNodeType;
  title: string;
  // Number verification configuration
  defaultCountryCode?: string;
  matchProfileCountry?: boolean;
  stripDoubleZero?: boolean;
  stopIfInvalid?: boolean;
  // Delay configuration
  delayAmount?: number;
  delayUnit?: DelayUnit;
  // Discount / Offer configuration (shared or per-channel override)
  discountOffer?: DiscountOfferPercent;
  // Channel message content
  subject?: string;
  messageBody?: string;
  // Email CTA button with hyperlink
  ctaLabel?: string;
  ctaUrl?: string;
  enabled?: boolean;
}

export interface AutomationWorkflow {
  id: string;
  name: string;
  description: string;
  trigger: AutomationTriggerType;
  enabled: boolean;
  aiPrompt?: string;
  isAiDraft?: boolean;
  nodes: AutomationFlowNode[];
  createdAt: string;
  updatedAt: string;
}

export interface AutomationJobLog {
  id: string;
  workflowId: string;
  workflowName: string;
  nodeId: string;
  trigger: AutomationTriggerType;
  channel: 'email' | 'whatsapp' | 'sms';
  userId: string;
  userName: string;
  userEmail?: string;
  userPhone?: string;
  status: 'pending' | 'sent' | 'failed' | 'cancelled';
  generatedCouponCode?: string;
  discountPercent?: number;
  runAt: string;
  executedAt?: string;
  errorMessage?: string;
  createdAt: string;
}

export const AUTOMATION_PALETTE_BLOCKS: {
  type: Exclude<AutomationNodeType, 'trigger'>;
  title: string;
  subtitle: string;
  defaultNode: Omit<AutomationFlowNode, 'id'>;
}[] = [
  {
    type: 'verify_number',
    title: 'Number Verification',
    subtitle: 'Fix +880 01... double-zero & stop WhatsApp/SMS if invalid',
    defaultNode: {
      type: 'verify_number',
      title: 'Verify & Normalize Mobile Number',
      defaultCountryCode: '+880',
      matchProfileCountry: true,
      stripDoubleZero: true,
      stopIfInvalid: true,
      enabled: true,
    },
  },
  {
    type: 'delay',
    title: 'Delay / Wait',
    subtitle: 'Wait before running the next action (e.g. 1 hour)',
    defaultNode: {
      type: 'delay',
      title: 'Wait 1 Hour',
      delayAmount: 1,
      delayUnit: 'hours',
      enabled: true,
    },
  },
  {
    type: 'discount',
    title: 'Auto Coupon (5% / 10%)',
    subtitle: 'Generate a single-use 5% or 10% discount code',
    defaultNode: {
      type: 'discount',
      title: 'Generate 5% Discount Code',
      discountOffer: '5',
      enabled: true,
    },
  },
  {
    type: 'email',
    title: 'Send Email',
    subtitle: 'Rich email with CTA button link & coupon code',
    defaultNode: {
      type: 'email',
      title: 'Send Recovery Email',
      discountOffer: '5',
      subject: 'Still thinking it over? Take {discountPercent} OFF your cart - {storeName}',
      messageBody:
        'Hello {customerName},\n\nYou left {cartItemsCount} item(s) waiting in your cart ({cartTotal}):\n{itemsList}\n\nUse your exclusive code *{discountCode}* at checkout for {discountPercent} OFF!\n\n[button:Complete Checkout Now|{checkoutUrl}]',
      ctaLabel: 'Complete Checkout Now',
      ctaUrl: '{checkoutUrl}',
      enabled: true,
    },
  },
  {
    type: 'whatsapp',
    title: 'Send WhatsApp',
    subtitle: 'Instant WhatsApp message via configured gateway',
    defaultNode: {
      type: 'whatsapp',
      title: 'Send WhatsApp Reminder',
      discountOffer: '5',
      messageBody:
        '🛒 *Hello {customerName}!*\nYour cart items at *{storeName}* ({cartTotal}) are still reserved for you:\n{itemsList}\n\n🎁 Use code *{discountCode}* for *{discountPercent} OFF*!\n🔗 Checkout now: {checkoutUrl}',
      enabled: true,
    },
  },
  {
    type: 'sms',
    title: 'Send SMS',
    subtitle: 'Short SMS alert via configured SMS gateway',
    defaultNode: {
      type: 'sms',
      title: 'Send SMS Alert',
      discountOffer: 'none',
      messageBody:
        '{storeName}: You left items ({cartTotal}) in your cart! Complete checkout now: {checkoutUrl}',
      enabled: true,
    },
  },
];

export const AI_WORKFLOW_PRESETS = [
  {
    label: 'Abandoned Cart: Immediate + 1h Email (5% Off) + WhatsApp',
    prompt:
      'Trigger on Abandoned Carts: Immediately send SMS reminder, wait 1 hour then generate 5% discount code and send Email with Complete Checkout hyperlink button and send WhatsApp notification.',
  },
  {
    label: 'Abandoned Cart: 1h 5% Off -> 24h 10% Final Offer',
    prompt:
      'When customer abandons cart, wait 1 hour and send Email with 5% discount code and checkout button. Then wait 24 hours and send WhatsApp and SMS with 10% discount code.',
  },
  {
    label: 'Wishlist Alert: Wait 30 min -> Email & WhatsApp (10% Off)',
    prompt:
      'When user adds product to Wishlist, wait 30 minutes then send Email and WhatsApp with a 10% discount code offer and wishlist button link.',
  },
];

export function makeNodeId(prefix = 'node'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function delayToMs(amount = 0, unit: DelayUnit = 'hours'): number {
  const safe = Math.max(0, Number(amount) || 0);
  if (unit === 'minutes') return safe * 60 * 1000;
  if (unit === 'days') return safe * 24 * 60 * 60 * 1000;
  return safe * 60 * 60 * 1000;
}

export function formatDelayLabel(amount = 0, unit: DelayUnit = 'hours'): string {
  const safe = Math.max(0, Number(amount) || 0);
  if (safe === 0) return 'Immediate (0 min)';
  const singular = unit.endsWith('s') && safe === 1 ? unit.slice(0, -1) : unit;
  return `Wait ${safe} ${singular}`;
}

export function normalizeWorkflowNodes(
  rawNodes: unknown,
  trigger: AutomationTriggerType
): AutomationFlowNode[] {
  const list = Array.isArray(rawNodes) ? rawNodes : [];
  const normalized: AutomationFlowNode[] = [];

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Record<string, any>;
    const typeRaw = String(raw.type || '').toLowerCase();
    const validType: AutomationNodeType | null =
      typeRaw === 'trigger' ||
      typeRaw === 'verify_number' ||
      typeRaw === 'delay' ||
      typeRaw === 'discount' ||
      typeRaw === 'email' ||
      typeRaw === 'whatsapp' ||
      typeRaw === 'sms'
        ? (typeRaw as AutomationNodeType)
        : null;
    if (!validType) continue;

    if (validType === 'trigger') continue; // We always ensure exactly one canonical trigger node at index 0

    const delayUnitRaw = String(raw.delayUnit || 'hours').toLowerCase();
    const delayUnit: DelayUnit =
      delayUnitRaw === 'minutes' || delayUnitRaw === 'days' ? delayUnitRaw : 'hours';
    const offerRaw = String(raw.discountOffer || 'none');
    const discountOffer: DiscountOfferPercent =
      offerRaw === '5' || offerRaw === '10' ? offerRaw : 'none';

    normalized.push({
      id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : makeNodeId(validType),
      type: validType,
      title: String(raw.title || validType.toUpperCase()).trim().slice(0, 80),
      ...(validType === 'verify_number'
        ? {
            defaultCountryCode: String(raw.defaultCountryCode || '+880').trim() || '+880',
            matchProfileCountry: raw.matchProfileCountry !== false,
            stripDoubleZero: raw.stripDoubleZero !== false,
            stopIfInvalid: raw.stopIfInvalid !== false,
          }
        : {}),
      ...(validType === 'delay'
        ? {
            delayAmount: Math.max(0, Math.min(720, Number(raw.delayAmount ?? 1) || 1)),
            delayUnit,
          }
        : {}),
      ...(validType === 'discount' ||
      validType === 'email' ||
      validType === 'whatsapp' ||
      validType === 'sms'
        ? { discountOffer }
        : {}),
      ...(validType === 'email'
        ? {
            subject: String(raw.subject || '').trim(),
            messageBody: String(raw.messageBody || '').trim(),
            ctaLabel: String(raw.ctaLabel || 'Complete Checkout Now').trim(),
            ctaUrl: String(raw.ctaUrl || (trigger === 'wishlist_added' ? '{wishlistUrl}' : '{checkoutUrl}')).trim(),
          }
        : {}),
      ...(validType === 'whatsapp' || validType === 'sms'
        ? {
            messageBody: String(raw.messageBody || '').trim(),
          }
        : {}),
      enabled: raw.enabled !== false,
    });
  }

  const triggerNode: AutomationFlowNode = {
    id: 'trigger-root',
    type: 'trigger',
    title: trigger === 'wishlist_added' ? 'Wishlist Item Added' : 'Abandoned Cart Trigger',
    enabled: true,
  };

  return [triggerNode, ...normalized];
}

export function getDefaultAutomationWorkflows(): AutomationWorkflow[] {
  const nowIso = new Date().toISOString();
  return [
    {
      id: 'wf-abandoned-cart-default',
      name: 'Abandoned Cart Recovery (Immediate + 1h Delay)',
      description:
        'Immediately sends an SMS nudge on cart activity, then after 1 hour sends a branded Email with a 5% discount code & checkout link plus a WhatsApp reminder.',
      trigger: 'abandoned_cart',
      enabled: true,
      nodes: [
        {
          id: 'trigger-root',
          type: 'trigger',
          title: 'Abandoned Cart Trigger',
          enabled: true,
        },
        {
          id: 'step-verify-mobile',
          type: 'verify_number',
          title: 'Verify & Normalize Mobile Number',
          defaultCountryCode: '+880',
          matchProfileCountry: true,
          stripDoubleZero: true,
          stopIfInvalid: true,
          enabled: true,
        },
        {
          id: 'step-sms-immediate',
          type: 'sms',
          title: 'Immediate Cart SMS Reminder',
          discountOffer: 'none',
          messageBody:
            '{storeName}: Items ({cartTotal}) are saved in your cart! Finish checkout anytime: {checkoutUrl}',
          enabled: true,
        },
        {
          id: 'step-delay-1h',
          type: 'delay',
          title: 'Wait 1 Hour',
          delayAmount: 1,
          delayUnit: 'hours',
          enabled: true,
        },
        {
          id: 'step-discount-5',
          type: 'discount',
          title: 'Auto-Generate 5% Coupon',
          discountOffer: '5',
          enabled: true,
        },
        {
          id: 'step-email-1h',
          type: 'email',
          title: '1h Recovery Email (5% OFF)',
          discountOffer: '5',
          subject: 'Forgot something? Enjoy {discountPercent} OFF your cart at {storeName}!',
          messageBody:
            'Hello {customerName},\n\nYour selected items ({cartTotal}) are still waiting:\n{itemsList}\n\nUse your exclusive {discountPercent} OFF coupon code *{discountCode5}* before stock runs out!\n\n[button:Complete Checkout with 5% OFF|{checkoutUrl}]\n[button:View My Cart|{cartUrl}]',
          ctaLabel: 'Complete Checkout Now',
          ctaUrl: '{checkoutUrl}',
          enabled: true,
        },
        {
          id: 'step-whatsapp-1h',
          type: 'whatsapp',
          title: '1h WhatsApp Cart Follow-up',
          discountOffer: '5',
          messageBody:
            '🛒 *Items Waiting in Your Cart - {storeName}*\nHello *{customerName}*,\nComplete your order ({cartTotal}) and save *5% OFF* using code: *{discountCode5}*\n\n📦 *Items:*\n{itemsList}\n\n🔗 *Checkout:* {checkoutUrl}',
          enabled: true,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'wf-wishlist-default',
      name: 'Wishlist Conversion Nudge (10% OFF)',
      description:
        'Triggers when a customer adds items to Wishlist, waits 1 hour, and sends a personalized Email & WhatsApp with an auto-generated 10% coupon.',
      trigger: 'wishlist_added',
      enabled: false,
      nodes: [
        {
          id: 'trigger-root',
          type: 'trigger',
          title: 'Wishlist Item Added',
          enabled: true,
        },
        {
          id: 'step-wl-delay-1h',
          type: 'delay',
          title: 'Wait 1 Hour',
          delayAmount: 1,
          delayUnit: 'hours',
          enabled: true,
        },
        {
          id: 'step-wl-discount-10',
          type: 'discount',
          title: 'Auto-Generate 10% Coupon',
          discountOffer: '10',
          enabled: true,
        },
        {
          id: 'step-wl-email',
          type: 'email',
          title: 'Wishlist 10% Offer Email',
          discountOffer: '10',
          subject: 'Your Wishlist Items + {discountPercent} OFF Code Inside - {storeName}',
          messageBody:
            'Hello {customerName},\n\nGreat choice! Your saved wishlist items are popular right now:\n{itemsList}\n\nClaim *{discountPercent} OFF* today using code *{discountCode10}*.\n\n[button:Shop My Wishlist Now|{wishlistUrl}]',
          ctaLabel: 'Shop My Wishlist',
          ctaUrl: '{wishlistUrl}',
          enabled: true,
        },
        {
          id: 'step-wl-whatsapp',
          type: 'whatsapp',
          title: 'Wishlist WhatsApp Reminder',
          discountOffer: '10',
          messageBody:
            '❤️ *Wishlist Alert - {storeName}*\nHello *{customerName}*,\nUse code *{discountCode10}* for *10% OFF* your wishlist picks!\n\n{itemsList}\n\n🔗 *Open Wishlist:* {wishlistUrl}',
          enabled: true,
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

/**
 * Deterministic fallback plain-text workflow parser when external AI provider is unconfigured/offline.
 */
export function parseWorkflowPromptLocally(promptText: string): {
  name: string;
  description: string;
  trigger: AutomationTriggerType;
  nodes: AutomationFlowNode[];
} {
  const lower = promptText.toLowerCase();
  const isWishlist = /\bwish\s?list\b/.test(lower) && !/\babandon|\bcart\b/.test(lower);
  const trigger: AutomationTriggerType = isWishlist ? 'wishlist_added' : 'abandoned_cart';

  const has10 = /10\s?%/.test(lower);
  const has5 = /5\s?%/.test(lower);
  const offer: DiscountOfferPercent = has10 ? '10' : has5 ? '5' : 'none';

  const nodes: AutomationFlowNode[] = [
    {
      id: 'trigger-root',
      type: 'trigger',
      title: trigger === 'wishlist_added' ? 'Wishlist Item Added' : 'Abandoned Cart Trigger',
      enabled: true,
    },
  ];

  // Extract delay clauses sequentially or split prompt by commas/then/after
  const clauses = promptText
    .split(/\b(?:then|and then|afterwards|next)\b|,|\./i)
    .map((c) => c.trim())
    .filter(Boolean);

  let currentOffer: DiscountOfferPercent = offer;
  let addedChannel = false;

  for (const clause of clauses) {
    const cl = clause.toLowerCase();
    if (/10\s?%/.test(cl)) currentOffer = '10';
    else if (/5\s?%/.test(cl)) currentOffer = '5';

    if ((/verify|verification|validate number|check mobile|double zero/.test(cl))) {
      nodes.push({
        id: makeNodeId('verify_number'),
        type: 'verify_number',
        title: 'Verify & Normalize Mobile Number',
        defaultCountryCode: '+880',
        matchProfileCountry: true,
        stripDoubleZero: true,
        stopIfInvalid: true,
        enabled: true,
      });
    }

    const delayMatch = cl.match(/(\d+)\s*(min|minute|minutes|hr|hrs|hour|hours|day|days)\b/);
    if (delayMatch) {
      const amount = Math.max(1, Number(delayMatch[1]) || 1);
      const rawUnit = delayMatch[2];
      const unit: DelayUnit = rawUnit.startsWith('min')
        ? 'minutes'
        : rawUnit.startsWith('day')
          ? 'days'
          : 'hours';
      nodes.push({
        id: makeNodeId('delay'),
        type: 'delay',
        title: formatDelayLabel(amount, unit),
        delayAmount: amount,
        delayUnit: unit,
        enabled: true,
      });
    }

    if ((/discount|coupon|offer|5%|10%/.test(cl)) && !/email|whatsapp|sms/.test(cl) && currentOffer !== 'none') {
      nodes.push({
        id: makeNodeId('discount'),
        type: 'discount',
        title: `Auto-Generate ${currentOffer}% Coupon`,
        discountOffer: currentOffer,
        enabled: true,
      });
    }

    const stepOfferTag =
      currentOffer === '10'
        ? '{discountCode10}'
        : currentOffer === '5'
          ? '{discountCode5}'
          : '';
    const linkVar = trigger === 'wishlist_added' ? '{wishlistUrl}' : '{checkoutUrl}';

    if (/\bemail\b/.test(cl)) {
      addedChannel = true;
      nodes.push({
        id: makeNodeId('email'),
        type: 'email',
        title:
          currentOffer !== 'none'
            ? `Send Email (${currentOffer}% OFF)`
            : 'Send Email Notification',
        discountOffer: currentOffer,
        subject:
          trigger === 'wishlist_added'
            ? `Your Wishlist at {storeName}${currentOffer !== 'none' ? ` + ${currentOffer}% OFF` : ''}`
            : `Complete your order at {storeName}${currentOffer !== 'none' ? ` (${currentOffer}% OFF)` : ''}`,
        messageBody:
          `Hello {customerName},\n\n` +
          (trigger === 'wishlist_added'
            ? `Your wishlist items are ready:\n{itemsList}`
            : `You left items waiting in your cart ({cartTotal}):\n{itemsList}`) +
          (currentOffer !== 'none'
            ? `\n\nUse your exclusive ${currentOffer}% OFF coupon code *${stepOfferTag}* at checkout!`
            : '') +
          `\n\n[button:${trigger === 'wishlist_added' ? 'Shop My Wishlist' : 'Complete Checkout Now'}|${linkVar}]`,
        ctaLabel: trigger === 'wishlist_added' ? 'Shop My Wishlist' : 'Complete Checkout Now',
        ctaUrl: linkVar,
        enabled: true,
      });
    }

    if (/\bwhatsapp\b|\bwa\b/.test(cl)) {
      addedChannel = true;
      nodes.push({
        id: makeNodeId('whatsapp'),
        type: 'whatsapp',
        title:
          currentOffer !== 'none'
            ? `Send WhatsApp (${currentOffer}% OFF)`
            : 'Send WhatsApp Notification',
        discountOffer: currentOffer,
        messageBody:
          `👋 *Hello {customerName} - {storeName}*\n` +
          (trigger === 'wishlist_added'
            ? `Your saved wishlist items:\n{itemsList}`
            : `Your cart ({cartTotal}) is waiting:\n{itemsList}`) +
          (currentOffer !== 'none'
            ? `\n\n🎁 Use code *${stepOfferTag}* for *${currentOffer}% OFF*!`
            : '') +
          `\n🔗 ${linkVar}`,
        enabled: true,
      });
    }

    if (/\bsms\b/.test(cl)) {
      addedChannel = true;
      nodes.push({
        id: makeNodeId('sms'),
        type: 'sms',
        title:
          currentOffer !== 'none' ? `Send SMS (${currentOffer}% OFF)` : 'Send SMS Notification',
        discountOffer: currentOffer,
        messageBody:
          `{storeName}: ` +
          (trigger === 'wishlist_added'
            ? `Your wishlist picks are waiting!`
            : `Items ({cartTotal}) waiting in your cart.`) +
          (currentOffer !== 'none' ? ` Use code ${stepOfferTag} for ${currentOffer}% OFF.` : '') +
          ` ${linkVar}`,
        enabled: true,
      });
    }
  }

  if (!addedChannel) {
    nodes.push(
      {
        id: makeNodeId('delay'),
        type: 'delay',
        title: 'Wait 1 Hour',
        delayAmount: 1,
        delayUnit: 'hours',
        enabled: true,
      },
      {
        id: makeNodeId('email'),
        type: 'email',
        title: 'Send Email Notification',
        discountOffer: offer === 'none' ? '5' : offer,
        subject: 'Reminder from {storeName} - Enjoy {discountPercent} OFF',
        messageBody:
          'Hello {customerName},\n\nYou have items waiting:\n{itemsList}\n\nUse code *{discountCode}* for {discountPercent} OFF.\n\n[button:Complete Checkout Now|{checkoutUrl}]',
        ctaLabel: 'Complete Checkout Now',
        ctaUrl: trigger === 'wishlist_added' ? '{wishlistUrl}' : '{checkoutUrl}',
        enabled: true,
      }
    );
  }

  return {
    name:
      trigger === 'wishlist_added'
        ? 'AI Wishlist Recovery Flow'
        : 'AI Abandoned Cart Recovery Flow',
    description: promptText.trim().slice(0, 220),
    trigger,
    nodes,
  };
}
