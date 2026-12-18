"use client";

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import type {
  BkashSettings,
  SSLCommerzSettings,
  CODSettings,
  StripeSettings,
  PayPalSettings,
  ShippingMethod,
} from '@/lib/placeholder-data';
import { useState, useEffect, useMemo } from 'react';
import {
  Loader2,
  Check,
  Truck,
  CreditCard,
  Lock,
  ShieldCheck,
  MapPin,
  Package,
  Phone,
  User as UserIcon,
  FileText,
  Building2,
  Home,
  RotateCcw,
  Sparkles,
  TicketPercent,
  X,
  Minus,
  Plus,
  Trash2,
  ShoppingCart,
  Banknote,
  Store,
  AlertCircle,
  Wallet,
} from 'lucide-react';
import { useCart } from '@/hooks/use-cart';
import { useCurrency } from '@/hooks/use-currency';
import { useShipping } from '@/hooks/use-shipping';
import { calculateCartSummary, normalizeCartImage } from '@/lib/cart-utils';
import {
  computeTax,
  computeTaxedTotal,
  defaultTaxSettings,
  normalizeTaxSettings,
  taxLineLabel,
  type TaxSettings,
} from '@/lib/tax';
import {
  BD_DIVISIONS,
  findDivisionByDistrict,
  getDistrictsForDivision,
  getUpazilasForDistrict,
} from '@/lib/bd-locations';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { LoadingSpinner } from '@/components/ui/loading-spinner';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { db, doc, setDoc, getDoc, getAuthHeaders } from '@/lib/db';
import { cn } from '@/lib/utils';
import { trackInitiateCheckout, trackAddPaymentInfo } from '@/lib/tracking';

interface CountryDialInfo {
  code: string;
  name: string;
  dialCode: string;
  flag: string;
  placeholder: string;
}

const COUNTRY_DIAL_CODES: CountryDialInfo[] = [
  { code: 'BD', name: 'Bangladesh', dialCode: '+880', flag: '🇧🇩', placeholder: '17XXXXXXXX' },
  { code: 'US', name: 'United States', dialCode: '+1', flag: '🇺🇸', placeholder: '2025550143' },
  { code: 'GB', name: 'United Kingdom', dialCode: '+44', flag: '🇬🇧', placeholder: '7911123456' },
  { code: 'CA', name: 'Canada', dialCode: '+1', flag: '🇨🇦', placeholder: '4165550198' },
  { code: 'AE', name: 'United Arab Emirates', dialCode: '+971', flag: '🇦🇪', placeholder: '501234567' },
  { code: 'SA', name: 'Saudi Arabia', dialCode: '+966', flag: '🇸🇦', placeholder: '501234567' },
  { code: 'QA', name: 'Qatar', dialCode: '+974', flag: '🇶🇦', placeholder: '33123456' },
  { code: 'IN', name: 'India', dialCode: '+91', flag: '🇮🇳', placeholder: '9876543210' },
  { code: 'MY', name: 'Malaysia', dialCode: '+60', flag: '🇲🇾', placeholder: '123456789' },
  { code: 'SG', name: 'Singapore', dialCode: '+65', flag: '🇸🇬', placeholder: '81234567' },
  { code: 'AU', name: 'Australia', dialCode: '+61', flag: '🇦🇺', placeholder: '412345678' },
  { code: 'DE', name: 'Germany', dialCode: '+49', flag: '🇩🇪', placeholder: '15123456789' },
  { code: 'FR', name: 'France', dialCode: '+33', flag: '🇫🇷', placeholder: '612345678' },
  { code: 'IT', name: 'Italy', dialCode: '+39', flag: '🇮🇹', placeholder: '3123456789' },
  { code: 'JP', name: 'Japan', dialCode: '+81', flag: '🇯🇵', placeholder: '9012345678' },
  { code: 'KR', name: 'South Korea', dialCode: '+82', flag: '🇰🇷', placeholder: '1012345678' },
  { code: 'CN', name: 'China', dialCode: '+86', flag: '🇨🇳', placeholder: '13800138000' },
  { code: 'PK', name: 'Pakistan', dialCode: '+92', flag: '🇵🇰', placeholder: '3001234567' },
  { code: 'NP', name: 'Nepal', dialCode: '+977', flag: '🇳🇵', placeholder: '9841234567' },
  { code: 'LK', name: 'Sri Lanka', dialCode: '+94', flag: '🇱🇰', placeholder: '712345678' },
  { code: 'KW', name: 'Kuwait', dialCode: '+965', flag: '🇰🇼', placeholder: '91234567' },
  { code: 'OM', name: 'Oman', dialCode: '+968', flag: '🇴🇲', placeholder: '91234567' },
  { code: 'BH', name: 'Bahrain', dialCode: '+973', flag: '🇧🇭', placeholder: '36123456' },
];

const CURRENCY_TO_COUNTRY_MAP: Record<string, string> = {
  BDT: 'BD',
  USD: 'US',
  CAD: 'CA',
  AED: 'AE',
  SAR: 'SA',
  QAR: 'QA',
  INR: 'IN',
  GBP: 'GB',
  EUR: 'DE',
  AUD: 'AU',
  MYR: 'MY',
  SGD: 'SG',
};

type PaymentOptionId = 'cod' | 'bkash' | 'sslcommerz' | 'stripe' | 'paypal';
type FieldErrorKey = 'fullName' | 'phone' | 'state' | 'city' | 'upazila' | 'address' | 'terms';

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const cleaned = fullName.trim().replace(/\s+/g, ' ');
  if (!cleaned) return { firstName: '', lastName: '' };
  const idx = cleaned.indexOf(' ');
  if (idx === -1) return { firstName: cleaned, lastName: '' };
  return {
    firstName: cleaned.slice(0, idx),
    lastName: cleaned.slice(idx + 1),
  };
}

function normalizeLocalDigits(rawDigits: string, countryCode: string): string {
  const digits = rawDigits.replace(/[^\d]/g, '');
  if (countryCode === 'BD' && digits.startsWith('0')) {
    return digits.replace(/^0+/, '');
  }
  return digits;
}

export default function CheckoutPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const { cart, subtotal, updateQuantity, removeFromCart, clearCart, isInitialized } = useCart();
  const { currency, formatPrice } = useCurrency();
  const { methods: shippingMethods, selectedMethod, selectMethod, isLoading: isLoadingShipping, shippingCost } =
    useShipping(subtotal);
  const [user, setUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  const [paymentMethod, setPaymentMethod] = useState<PaymentOptionId>('cod');
  const [bkashEnabled, setBkashEnabled] = useState(false);
  const [sslCommerzEnabled, setSslCommerzEnabled] = useState(false);
  const [codEnabled, setCodEnabled] = useState(true);
  const [stripeEnabled, setStripeEnabled] = useState(false);
  const [paypalEnabled, setPaypalEnabled] = useState(false);

  const defaultStoreCountryCode = useMemo(
    () => CURRENCY_TO_COUNTRY_MAP[currency] || 'BD',
    [currency]
  );

  const [selectedCountry, setSelectedCountry] = useState<CountryDialInfo>(() => {
    const found = COUNTRY_DIAL_CODES.find((c) => c.code === defaultStoreCountryCode);
    return found || COUNTRY_DIAL_CODES[0];
  });

  const [phoneLocalNumber, setPhoneLocalNumber] = useState('');
  const [shippingAddress, setShippingAddress] = useState({
    fullName: '',
    address: '',
    upazila: '',
    city: '',
    state: 'Dhaka',
    zipCode: '',
    country: 'Bangladesh',
    phone: '',
    addressType: 'home' as 'home' | 'office',
  });

  const [orderNotes, setOrderNotes] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(true);
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discount: number;
    discountSummary?: string;
  } | null>(null);
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldErrorKey, string>>>({});
  const [walletBalance, setWalletBalance] = useState(0);
  const [useWalletBalance, setUseWalletBalance] = useState(false);
  const [walletAdjustInput, setWalletAdjustInput] = useState('');
  const [taxSettings, setTaxSettings] = useState<TaxSettings>(defaultTaxSettings);

  const { totalItemsCount, grossSubtotal, discountTotal, netSubtotal } = useMemo(
    () => calculateCartSummary(cart),
    [cart]
  );

  const shipping = shippingCost;
  const discountedSubtotal = Math.max(0, netSubtotal - couponDiscount);
  // Tax mirrors the server calculation in `computeAuthoritativeOrder`.
  // Coupons are spread proportionally so each category keeps its own rate.
  const tax = useMemo(() => {
    const ratio = netSubtotal > 0 ? discountedSubtotal / netSubtotal : 1;
    return computeTax(
      taxSettings,
      discountedSubtotal,
      shipping,
      cart.map((item) => ({
        amount: Math.round(item.price * item.quantity * ratio * 100) / 100,
        categories: item.categories,
      }))
    );
  }, [taxSettings, discountedSubtotal, shipping, cart, netSubtotal]);
  const totalBeforeWallet = computeTaxedTotal(discountedSubtotal, shipping, tax);
  const parsedWalletInput = Math.max(0, Number(walletAdjustInput || 0) || 0);
  const maxUsableWallet = Math.max(0, Math.min(walletBalance, totalBeforeWallet));
  const walletApplied = useWalletBalance
    ? Math.round(
        Math.min(
          maxUsableWallet,
          walletAdjustInput.trim() === '' ? maxUsableWallet : parsedWalletInput
        ) * 100
      ) / 100
    : 0;
  const total = Math.max(0, Math.round((totalBeforeWallet - walletApplied) * 100) / 100);

  const isBangladesh = selectedCountry.code === 'BD';

  const districtOptions = useMemo(() => {
    const list = getDistrictsForDivision(shippingAddress.state);
    if (
      shippingAddress.city &&
      !list.some((d) => d.toLowerCase() === shippingAddress.city.toLowerCase())
    ) {
      return [shippingAddress.city, ...list];
    }
    return list;
  }, [shippingAddress.state, shippingAddress.city]);

  const upazilaOptions = useMemo(() => {
    const matchedDistrict =
      districtOptions.find((d) => d.toLowerCase() === shippingAddress.city.toLowerCase()) ||
      shippingAddress.city;
    const list = getUpazilasForDistrict(matchedDistrict);
    if (
      shippingAddress.upazila &&
      !list.some((u) => u.toLowerCase() === shippingAddress.upazila.toLowerCase())
    ) {
      return [shippingAddress.upazila, ...list];
    }
    return list;
  }, [districtOptions, shippingAddress.city, shippingAddress.upazila]);

  const clearFieldError = (key: FieldErrorKey) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  useEffect(() => {
    const targetCountryCode = CURRENCY_TO_COUNTRY_MAP[currency] || 'BD';
    const found = COUNTRY_DIAL_CODES.find((c) => c.code === targetCountryCode);
    if (found) {
      setSelectedCountry((prev) => (prev.code === 'BD' && targetCountryCode !== 'BD' ? found : prev));
      setShippingAddress((prev) => ({
        ...prev,
        country: prev.country || found.name,
      }));
    }
  }, [currency]);

  useEffect(() => {
    const fetchStoreCountry = async () => {
      try {
        const res = await fetch('/api/data/settings?id=general');
        if (res.ok) {
          const data = await res.json();
          if (data?.address) {
            const addrLower = String(data.address).toLowerCase();
            if (addrLower.includes('bangladesh') || addrLower.includes('dhaka')) {
              const bd = COUNTRY_DIAL_CODES.find((c) => c.code === 'BD');
              if (bd) {
                setSelectedCountry(bd);
                setShippingAddress((prev) => ({ ...prev, country: bd.name }));
              }
            }
          }
        }
      } catch (err) {
        console.error('Error fetching general store settings:', err);
      }
    };
    fetchStoreCountry();
  }, []);

  // Load the store tax configuration so the cart totals match what the server charges.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/data/admin_settings?id=tax', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && data) setTaxSettings(normalizeTaxSettings(data));
      } catch (err) {
        console.error('Error fetching tax settings:', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        try {
          const customerDoc = await getDoc(doc(db, 'customers', currentUser.uid));
          if (customerDoc.exists()) {
            const data = customerDoc.data();
            const shipData = data.shippingAddress || {};

            const savedFullName =
              shipData.fullName ||
              [shipData.firstName, shipData.lastName].filter(Boolean).join(' ').trim() ||
              data.name ||
              currentUser.displayName ||
              '';

            const rawPhone = (shipData.mobileNumber || shipData.phone || data.mobileNumber || '').trim();
            let resolvedCountryCode = selectedCountry.code;

            if (rawPhone) {
              const matchedCountry = COUNTRY_DIAL_CODES.find((c) => rawPhone.startsWith(c.dialCode));
              if (matchedCountry) {
                resolvedCountryCode = matchedCountry.code;
                setSelectedCountry(matchedCountry);
                const local = rawPhone.slice(matchedCountry.dialCode.length).replace(/^[-\s]+/, '');
                setPhoneLocalNumber(normalizeLocalDigits(local, matchedCountry.code));
              } else if (rawPhone.startsWith('0')) {
                const bd = COUNTRY_DIAL_CODES.find((c) => c.code === 'BD')!;
                resolvedCountryCode = bd.code;
                setSelectedCountry(bd);
                setPhoneLocalNumber(normalizeLocalDigits(rawPhone, 'BD'));
              } else {
                setPhoneLocalNumber(normalizeLocalDigits(rawPhone, resolvedCountryCode));
              }
            }

            const savedCity = String(shipData.city || '').trim();
            const inferredDivision = savedCity ? findDivisionByDistrict(savedCity) : undefined;
            const resolvedState =
              inferredDivision || String(shipData.state || '').trim() || 'Dhaka';
            const canonicalDistrict =
              getDistrictsForDivision(resolvedState).find(
                (d) => d.toLowerCase() === savedCity.toLowerCase()
              ) || savedCity;

            const savedUpazila = String(shipData.upazila || '').trim();
            const canonicalUpazila =
              getUpazilasForDistrict(canonicalDistrict).find(
                (u) => u.toLowerCase() === savedUpazila.toLowerCase()
              ) || savedUpazila;

            setShippingAddress((prev) => ({
              ...prev,
              fullName: savedFullName || prev.fullName,
              phone: rawPhone || prev.phone,
              address: shipData.street || prev.address,
              upazila: canonicalUpazila || prev.upazila,
              city: canonicalDistrict || prev.city,
              state: resolvedState,
              zipCode: shipData.zipCode || prev.zipCode,
              country: shipData.country || prev.country || 'Bangladesh',
              addressType: shipData.addressType === 'office' ? 'office' : prev.addressType,
            }));
          } else if (currentUser.displayName) {
            setShippingAddress((prev) => ({
              ...prev,
              fullName: prev.fullName || currentUser.displayName || '',
            }));
          }
          try {
            const headers = await getAuthHeaders();
            const wRes = await fetch('/api/account/wallet', { headers, cache: 'no-store' });
            if (wRes.ok) {
              const wData = await wRes.json();
              setWalletBalance(Math.max(0, Number(wData.walletBalance || 0)));
            }
          } catch {}
        } catch (err) {
          console.error('Error fetching customer profile:', err);
        }
      } else {
        setUser(null);
      }
      setIsAuthLoading(false);
    });
    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadPaymentGateways = async () => {
      try {
        const [bkashSnap, sslSnap, codSnap, stripeSnap, paypalSnap] = await Promise.all([
          getDoc(doc(db, 'admin_settings', 'bkash_payment')),
          getDoc(doc(db, 'admin_settings', 'sslcommerz_payment')),
          getDoc(doc(db, 'admin_settings', 'cod_payment')),
          getDoc(doc(db, 'admin_settings', 'stripe_payment')),
          getDoc(doc(db, 'admin_settings', 'paypal_payment')),
        ]);
        if (cancelled) return;

        const isBkash = bkashSnap.exists() ? Boolean((bkashSnap.data() as BkashSettings).isEnabled) : false;
        const isSsl = sslSnap.exists() ? Boolean((sslSnap.data() as SSLCommerzSettings).isEnabled) : false;
        const isCod = codSnap.exists() ? ((codSnap.data() as CODSettings).isEnabled ?? true) : true;
        const isStripe = stripeSnap.exists() ? Boolean((stripeSnap.data() as StripeSettings).isEnabled) : false;
        const isPaypal = paypalSnap.exists() ? Boolean((paypalSnap.data() as PayPalSettings).isEnabled) : false;

        setBkashEnabled(isBkash);
        setSslCommerzEnabled(isSsl);
        setCodEnabled(isCod);
        setStripeEnabled(isStripe);
        setPaypalEnabled(isPaypal);

        const enabledOrder: Array<{ id: PaymentOptionId; enabled: boolean }> = [
          { id: 'cod', enabled: isCod },
          { id: 'bkash', enabled: isBkash },
          { id: 'sslcommerz', enabled: isSsl },
          { id: 'stripe', enabled: isStripe },
          { id: 'paypal', enabled: isPaypal },
        ];
        setPaymentMethod((prev) => {
          const prevStillEnabled = enabledOrder.some((item) => item.id === prev && item.enabled);
          if (prevStillEnabled) return prev;
          return enabledOrder.find((item) => item.enabled)?.id || 'cod';
        });
      } catch (error) {
        console.error('Error loading payment gateway status:', error);
      }
    };

    loadPaymentGateways();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isInitialized && cart.length === 0 && !isLoading) {
      router.replace('/cart');
    }
  }, [isInitialized, cart, router, isLoading]);

  useEffect(() => {
    if (isInitialized && cart.length > 0) {
      const subtotalVal = cart.reduce((acc, item) => acc + item.price * item.quantity, 0);
      trackInitiateCheckout(cart, subtotalVal, currency || 'BDT');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInitialized]);

  const handleCountryCodeChange = (countryCode: string) => {
    const found = COUNTRY_DIAL_CODES.find((c) => c.code === countryCode);
    if (!found) return;

    const cleanedDigits = normalizeLocalDigits(phoneLocalNumber, found.code);
    setSelectedCountry(found);
    setPhoneLocalNumber(cleanedDigits);
    setShippingAddress((prev) => ({
      ...prev,
      country: found.name,
      phone: cleanedDigits ? `${found.dialCode} ${cleanedDigits}` : '',
      ...(found.code === 'BD' ? { state: BD_DIVISIONS.some((d) => d.value === prev.state) ? prev.state : 'Dhaka' } : {}),
    }));
    clearFieldError('phone');
  };

  const handleLocalPhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const normalized = normalizeLocalDigits(e.target.value, selectedCountry.code);
    setPhoneLocalNumber(normalized);
    const combined = normalized ? `${selectedCountry.dialCode} ${normalized}` : '';
    setShippingAddress((prev) => ({
      ...prev,
      phone: combined,
    }));
    clearFieldError('phone');
  };

  const handleDivisionChange = (division: string) => {
    const districtsInDivision = getDistrictsForDivision(division);
    const keepDistrict = districtsInDivision.some(
      (d) => d.toLowerCase() === shippingAddress.city.toLowerCase()
    );
    setShippingAddress((prev) => ({
      ...prev,
      state: division,
      city: keepDistrict ? prev.city : '',
      upazila: keepDistrict ? prev.upazila : '',
    }));
    clearFieldError('state');
  };

  const handleDistrictChange = (district: string) => {
    const upazilasInDistrict = getUpazilasForDistrict(district);
    const keepUpazila = upazilasInDistrict.some(
      (u) => u.toLowerCase() === shippingAddress.upazila.toLowerCase()
    );
    setShippingAddress((prev) => ({
      ...prev,
      city: district,
      upazila: keepUpazila ? prev.upazila : '',
    }));
    clearFieldError('city');
  };

  const handleApplyCoupon = async () => {
    const clean = couponCode.trim().toUpperCase();
    if (!clean) {
      toast({
        title: 'Coupon code required',
        description: 'Please enter a valid coupon or promo code.',
        variant: 'destructive',
      });
      return;
    }

    setIsApplyingCoupon(true);
    try {
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: clean, subtotal }),
      });
      const data = await res.json();

      if (data.valid && data.coupon) {
        setCouponDiscount(data.coupon.calculatedDiscount);
        setAppliedCoupon({
          code: data.coupon.code,
          discount: data.coupon.calculatedDiscount,
          discountSummary: data.discountSummary,
        });
        toast({
          title: 'Promo Code Applied!',
          description: data.message,
        });
      } else {
        toast({
          title: 'Invalid Promo Code',
          description: data.message || 'Could not apply this promo code.',
          variant: 'destructive',
        });
      }
    } catch (err) {
      console.error('Error validating coupon:', err);
      toast({
        title: 'Error',
        description: 'Failed to validate coupon code. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setCouponCode('');
    setCouponDiscount(0);
    setAppliedCoupon(null);
    toast({
      title: 'Coupon Removed',
      description: 'Promo code has been removed from your order.',
    });
  };

  const validateCheckoutForm = (): { valid: boolean; firstInvalidId?: string } => {
    const errors: Partial<Record<FieldErrorKey, string>> = {};
    let firstInvalidId: string | undefined;

    const recordError = (key: FieldErrorKey, message: string, elementId: string) => {
      errors[key] = message;
      if (!firstInvalidId) firstInvalidId = elementId;
    };

    if (!shippingAddress.fullName.trim()) {
      recordError('fullName', 'Please enter your full name.', 'full-name');
    }

    const digitsOnly = phoneLocalNumber.trim();
    if (!digitsOnly) {
      recordError('phone', 'Please enter your mobile phone number.', 'phone');
    } else if (isBangladesh && (digitsOnly.length < 10 || digitsOnly.length > 10 || !digitsOnly.startsWith('1'))) {
      recordError('phone', 'Enter a valid 10-digit Bangladesh number (e.g. 17XXXXXXXX).', 'phone');
    } else if (!isBangladesh && (digitsOnly.length < 6 || digitsOnly.length > 15)) {
      recordError('phone', 'Please enter a valid mobile number.', 'phone');
    }

    if (!shippingAddress.address.trim()) {
      recordError('address', 'Please enter your house, road, or street address.', 'address');
    }

    if (!shippingAddress.state.trim()) {
      recordError('state', isBangladesh ? 'Please select a division.' : 'Please enter your state/province.', 'state');
    }

    if (!shippingAddress.city.trim()) {
      recordError('city', isBangladesh ? 'Please select a district.' : 'Please enter your district or city.', 'city');
    }

    if (isBangladesh && !shippingAddress.upazila.trim()) {
      recordError('upazila', 'Please select your upazila / thana.', 'upazila');
    }

    if (!agreeTerms) {
      recordError('terms', 'Please agree to the Terms & Conditions and Return Policy.', 'terms');
    }

    setFieldErrors(errors);
    return { valid: Object.keys(errors).length === 0, firstInvalidId };
  };

  const buildCheckoutPayload = (phoneToUse: string) => {
    const { firstName, lastName } = splitFullName(shippingAddress.fullName);
    const resolvedFullName = shippingAddress.fullName.trim() || user?.displayName || 'Customer';

    return {
      items: cart.map((item) => ({ productId: item.id, quantity: item.quantity })),
      shippingMethodId: selectedMethod?.id,
      couponCode: appliedCoupon?.code || undefined,
      walletAmountUsed: walletApplied,
      customerName: resolvedFullName,
      customerAvatar: user?.photoURL || '',
      notes: orderNotes.trim() || undefined,
      shippingAddress: {
        fullName: resolvedFullName,
        firstName,
        lastName,
        email: user?.email || '',
        street: shippingAddress.address.trim(),
        upazila: shippingAddress.upazila.trim() || undefined,
        city: shippingAddress.city.trim(),
        state: shippingAddress.state.trim() || 'Dhaka',
        zipCode: shippingAddress.zipCode.trim(),
        country: selectedCountry.name || shippingAddress.country || 'Bangladesh',
        phone: phoneToUse || 'N/A',
        addressType: shippingAddress.addressType,
      },
    };
  };

  const handlePlaceOrder = async () => {
    if (!user) {
      toast({
        variant: 'destructive',
        title: 'Sign In Required',
        description: 'Please log in to confirm and place your order.',
      });
      router.push('/sign-in?redirect=/checkout');
      return;
    }

    const { valid, firstInvalidId } = validateCheckoutForm();
    if (!valid) {
      toast({
        variant: 'destructive',
        title: 'Missing Required Details',
        description: 'Please complete the highlighted checkout fields to continue.',
      });
      if (firstInvalidId && typeof document !== 'undefined') {
        const el = document.getElementById(firstInvalidId);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el?.focus();
      }
      return;
    }

    const fullPhoneNumber = `${selectedCountry.dialCode} ${phoneLocalNumber}`.trim();
    const { firstName, lastName } = splitFullName(shippingAddress.fullName);

    trackAddPaymentInfo(cart, total, paymentMethod, currency || 'BDT');

    const customerRef = doc(db, 'customers', user.uid);
    setDoc(
      customerRef,
      {
        name: shippingAddress.fullName.trim(),
        mobileNumber: fullPhoneNumber,
        shippingAddress: {
          fullName: shippingAddress.fullName.trim(),
          firstName,
          lastName,
          mobileNumber: fullPhoneNumber,
          street: shippingAddress.address.trim(),
          upazila: shippingAddress.upazila.trim(),
          city: shippingAddress.city.trim(),
          state: shippingAddress.state.trim(),
          zipCode: shippingAddress.zipCode.trim(),
          country: selectedCountry.name || shippingAddress.country,
          addressType: shippingAddress.addressType,
        },
      },
      { merge: true }
    ).catch((err) => console.error('Failed to sync profile from checkout:', err));

    if (walletApplied > 0 && total <= 0) {
      await handleCODPayment(fullPhoneNumber);
      return;
    }

    if (paymentMethod === 'bkash') {
      await handleBkashPayment(fullPhoneNumber);
    } else if (paymentMethod === 'sslcommerz') {
      await handleSSLCommerzPayment(fullPhoneNumber);
    } else if (paymentMethod === 'cod') {
      await handleCODPayment(fullPhoneNumber);
    } else if (paymentMethod === 'stripe') {
      await handleStripePayment();
    } else if (paymentMethod === 'paypal') {
      await handlePayPalPayment();
    } else {
      await handleCODPayment(fullPhoneNumber);
    }
  };

  const handleSSLCommerzPayment = async (phoneToUse: string) => {
    setIsLoading(true);
    try {
      const headers = await getAuthHeaders();
      const response = await fetch('/api/sslcommerz/init-payment', {
        method: 'POST',
        headers,
        body: JSON.stringify(buildCheckoutPayload(phoneToUse)),
      });

      const data = await response.json();
      if (!response.ok || data.status !== 'SUCCESS' || !data.GatewayPageURL) {
        throw new Error(data.error || 'Failed to initiate SSLCommerz payment');
      }

      sessionStorage.setItem(
        'pendingOrder',
        JSON.stringify({ orderId: data.orderId, orderNumber: data.orderNumber })
      );
      window.location.href = data.GatewayPageURL;
    } catch (error: any) {
      console.error('SSLCommerz payment error:', error);
      toast({
        variant: 'destructive',
        title: 'Payment Error',
        description: error?.message || 'Failed to initiate payment. Please try again.',
      });
      setIsLoading(false);
    }
  };

  const handleBkashPayment = async (phoneToUse: string) => {
    setIsLoading(true);
    try {
      const headers = await getAuthHeaders();
      const response = await fetch('/api/bkash/create-payment', {
        method: 'POST',
        headers,
        body: JSON.stringify(buildCheckoutPayload(phoneToUse)),
      });

      const paymentData = await response.json();
      if (!response.ok || !paymentData.bkashURL) {
        throw new Error(paymentData.error || 'Failed to create bKash payment');
      }

      sessionStorage.setItem(
        'pendingOrder',
        JSON.stringify({
          orderId: paymentData.orderId,
          orderNumber: paymentData.orderNumber,
          paymentID: paymentData.paymentID,
        })
      );
      window.location.href = paymentData.bkashURL;
    } catch (error: any) {
      console.error('Failed to initiate bKash payment:', error);
      toast({
        variant: 'destructive',
        title: 'Payment Failed',
        description: error?.message || 'There was a problem initiating bKash payment. Please try again.',
      });
      setIsLoading(false);
    }
  };

  const handleCODPayment = async (phoneToUse: string) => {
    setIsLoading(true);
    try {
      const headers = await getAuthHeaders();
      const response = await fetch('/api/orders/create', {
        method: 'POST',
        headers,
        body: JSON.stringify(buildCheckoutPayload(phoneToUse)),
      });

      const data = await response.json();
      if (!response.ok || !data.success || !data.orderId) {
        throw new Error(data.error || 'Failed to place order');
      }

      clearCart();
      setTimeout(() => {
        router.push(`/checkout/thank-you?orderId=${data.orderId}`);
      }, 300);
    } catch (error: any) {
      console.error('Failed to place COD order:', error);
      toast({
        variant: 'destructive',
        title: 'Order Failed',
        description: error?.message || 'There was a problem placing your order. Please try again.',
      });
      setIsLoading(false);
    }
  };

  const handleStripePayment = async () => {
    setIsLoading(true);
    try {
      toast({
        title: 'Coming Soon',
        description: 'Stripe payment integration is not yet active. Please choose bKash or Cash on Delivery.',
      });
      setIsLoading(false);
    } catch {
      setIsLoading(false);
    }
  };

  const handlePayPalPayment = async () => {
    setIsLoading(true);
    try {
      toast({
        title: 'Coming Soon',
        description: 'PayPal payment integration is not yet active. Please choose bKash or Cash on Delivery.',
      });
      setIsLoading(false);
    } catch {
      setIsLoading(false);
    }
  };

  const renderDeliveryIcon = (method: ShippingMethod) => {
    if (method.type === 'local_pickup') {
      return <Store className="h-4 w-4 text-primary shrink-0" />;
    }
    return <Truck className="h-4 w-4 text-primary shrink-0" />;
  };

  const renderSectionIcon = (icon: React.ReactNode) => (
    <span className="flex items-center justify-center w-8 h-8 rounded-full bg-primary text-primary-foreground shadow-xs ring-2 ring-primary/15 shrink-0">
      {icon}
    </span>
  );

  const itemCountBadgeClass =
    'rounded-full bg-primary/10 text-primary border border-primary/25 hover:bg-primary/15 px-2.5 py-0.5 font-bold text-xs';

  if (!isInitialized || isAuthLoading || (cart.length === 0 && !isLoading)) {
    return (
      <div className="container mx-auto px-4 py-8 flex justify-center items-center min-h-[calc(100vh-16rem)]">
        <LoadingSpinner size="lg" label="Preparing secure checkout..." />
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-6 md:py-10 max-w-7xl">
      {!user && (
        <div className="mb-6 rounded-2xl border border-primary/30 bg-primary/5 dark:bg-primary/10 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 text-sm">
            <Lock className="h-4 w-4 text-primary shrink-0 mt-0.5 sm:mt-0" />
            <span className="font-medium text-foreground">
              Please <strong className="font-bold">log in</strong> or create an account to complete your order and track delivery.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button asChild size="sm" variant="outline" className="rounded-xl font-semibold">
              <Link href="/sign-up?redirect=/checkout">Sign up</Link>
            </Button>
            <Button asChild size="sm" className="rounded-xl font-semibold">
              <Link href="/sign-in?redirect=/checkout">Log in</Link>
            </Button>
          </div>
        </div>
      )}
      {/* 3-Step Checkout Progress Header */}
      <div className="mb-7 md:mb-9">
        <div className="flex items-center justify-center max-w-xl mx-auto px-2">
          <Link href="/cart" className="flex items-center gap-2 group text-xs sm:text-sm font-bold">
            <span className="flex items-center justify-center w-7 h-7 rounded-full bg-emerald-600 text-white text-xs font-black shadow-xs">
              <Check className="h-4 w-4" />
            </span>
            <span className="text-emerald-600 dark:text-emerald-400 group-hover:underline">Shopping Cart</span>
          </Link>

          <div className="flex-1 mx-3 sm:mx-4 h-0.5 bg-gradient-to-r from-emerald-500 to-primary" />

          <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold">
            <span className="flex items-center justify-center w-7 h-7 rounded-full bg-primary text-primary-foreground text-xs font-black shadow-sm ring-2 ring-primary/25">
              2
            </span>
            <span className="text-primary hidden sm:inline">Checkout &amp; Details</span>
            <span className="text-primary sm:hidden">Checkout</span>
          </div>

          <div className="flex-1 mx-3 sm:mx-4 h-0.5 bg-border" />

          <div className="flex items-center gap-2 text-muted-foreground font-medium text-xs sm:text-sm">
            <span className="flex items-center justify-center w-7 h-7 rounded-full bg-muted border border-border text-muted-foreground text-xs font-semibold">
              3
            </span>
            <span className="hidden sm:inline">Order Complete</span>
            <span className="sm:hidden">Done</span>
          </div>
        </div>
      </div>

      <header className="mb-6 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-border pb-4">
        <div>
          <h1 className="font-headline text-2xl md:text-3xl font-extrabold text-foreground tracking-tight">
            Secure Checkout
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1 font-medium">
            Review your items, enter delivery address, and confirm payment.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold text-foreground border border-border bg-primary/5 dark:bg-primary/10 px-3 py-1.5 rounded-full self-start sm:self-auto">
          <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
          <span>256-Bit SSL Encrypted Checkout</span>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left Column: Shopping Cart + Delivery Address */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-6">
          {/* Card 1: Shopping Cart Items (editable right on checkout) */}
          <Card className="rounded-2xl border border-border shadow-xs bg-card overflow-hidden">
            <CardHeader className="p-4 sm:p-5 bg-muted/40 border-b border-border">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base sm:text-lg font-extrabold text-foreground flex items-center gap-3">
                  {renderSectionIcon(<ShoppingCart className="h-4 w-4" />)}
                  <span>Shopping Cart</span>
                </CardTitle>
                <Badge variant="outline" className={itemCountBadgeClass}>
                  {totalItemsCount} {totalItemsCount === 1 ? 'item' : 'items'}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="p-4 sm:p-5 divide-y divide-border/70">
              {cart.map((item) => {
                const thumb = normalizeCartImage(item.images?.[0]);
                const hasProductDiscount = item.originalPrice && item.originalPrice > item.price;

                return (
                  <div
                    key={item.id}
                    className="py-3.5 first:pt-0 last:pb-0 flex items-center gap-3.5 sm:gap-4"
                  >
                    <Link
                      href={`/products/${item.permalink || item.id}`}
                      className="h-16 w-16 rounded-xl border border-border bg-white p-1 shrink-0 overflow-hidden flex items-center justify-center"
                    >
                      <Image
                        src={thumb}
                        alt={item.name}
                        width={64}
                        height={64}
                        className="h-full w-full object-contain"
                      />
                    </Link>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/products/${item.permalink || item.id}`}
                          className="text-sm font-semibold text-foreground hover:text-primary line-clamp-2 leading-snug"
                        >
                          {item.name}
                        </Link>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.id)}
                          aria-label={`Remove ${item.name}`}
                          className="h-8 w-8 rounded-full flex items-center justify-center bg-destructive/10 text-destructive border border-destructive/25 hover:bg-destructive hover:text-destructive-foreground shadow-2xs transition-colors shrink-0 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-baseline gap-2">
                          <span className="text-xs text-muted-foreground">Price</span>
                          <span className="text-sm font-bold text-foreground">
                            {formatPrice(item.price)}
                          </span>
                          {hasProductDiscount && (
                            <span className="text-xs text-muted-foreground line-through">
                              {formatPrice(item.originalPrice!)}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="inline-flex items-center rounded-full border border-primary/25 bg-background px-1 py-0.5 shadow-2xs">
                            <button
                              type="button"
                              aria-label={`Decrease quantity for ${item.name}`}
                              onClick={() => updateQuantity(item.id, item.quantity - 1)}
                              className="h-6 w-6 rounded-full flex items-center justify-center bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-7 text-center text-xs font-semibold tabular-nums text-foreground">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`Increase quantity for ${item.name}`}
                              onClick={() => updateQuantity(item.id, item.quantity + 1)}
                              className="h-6 w-6 rounded-full flex items-center justify-center bg-primary/10 text-primary hover:bg-primary hover:text-primary-foreground transition-colors cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>

                          <div className="text-right min-w-[72px]">
                            <span className="block text-[10px] text-muted-foreground leading-none">
                              Total
                            </span>
                            <span className="text-sm font-bold text-primary">
                              {formatPrice(item.price * item.quantity)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Card 2: Delivery Address & Contact */}
          <Card className="rounded-2xl border border-border shadow-xs bg-card overflow-hidden">
            <CardHeader className="p-4 sm:p-5 bg-muted/40 border-b border-border">
              <div className="flex items-center gap-3">
                {renderSectionIcon(<MapPin className="h-4 w-4" />)}
                <div>
                  <CardTitle className="text-base sm:text-lg font-extrabold text-foreground">
                    Delivery Address
                  </CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5 font-medium">
                    Enter recipient contact details and delivery destination.
                  </p>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-4 p-4 sm:p-6">
              {/* Row 1: Full Name & Mobile Phone Number */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="full-name" className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <UserIcon className="h-3.5 w-3.5 text-primary" />
                    Full Name <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="full-name"
                    placeholder="e.g. Tanvir Ahmed"
                    value={shippingAddress.fullName}
                    onChange={(e) => {
                      setShippingAddress((prev) => ({ ...prev, fullName: e.target.value }));
                      clearFieldError('fullName');
                    }}
                    aria-invalid={Boolean(fieldErrors.fullName)}
                    className={cn(
                      'h-10 bg-background text-foreground font-medium rounded-xl',
                      fieldErrors.fullName && 'border-destructive focus-visible:ring-destructive'
                    )}
                  />
                  {fieldErrors.fullName && (
                    <p className="text-[11px] font-medium text-destructive flex items-center gap-1">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      {fieldErrors.fullName}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="phone" className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-primary" />
                    Phone <span className="text-destructive">*</span>
                  </Label>
                  <div className="flex gap-2">
                    <div className="w-[125px] shrink-0">
                      <Select value={selectedCountry.code} onValueChange={handleCountryCodeChange}>
                        <SelectTrigger
                          id="country-code"
                          aria-label="Country dial code"
                          className="h-10 text-foreground font-semibold bg-muted/50 border-border rounded-xl"
                        >
                          <SelectValue>
                            <span className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold">
                              <span>{selectedCountry.flag}</span>
                              <span>{selectedCountry.dialCode}</span>
                            </span>
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent className="max-h-64 rounded-xl">
                          {COUNTRY_DIAL_CODES.map((c) => (
                            <SelectItem key={c.code} value={c.code} className="text-xs sm:text-sm">
                              <span className="flex items-center gap-2">
                                <span>{c.flag}</span>
                                <span className="font-bold text-primary">{c.dialCode}</span>
                                <span className="text-muted-foreground truncate max-w-[120px]">{c.name}</span>
                              </span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <Input
                      id="phone"
                      type="tel"
                      inputMode="tel"
                      placeholder={selectedCountry.placeholder}
                      value={phoneLocalNumber}
                      onChange={handleLocalPhoneChange}
                      aria-invalid={Boolean(fieldErrors.phone)}
                      className={cn(
                        'h-10 flex-1 bg-background text-foreground font-semibold tracking-wide rounded-xl',
                        fieldErrors.phone && 'border-destructive focus-visible:ring-destructive'
                      )}
                    />
                  </div>
                  {fieldErrors.phone ? (
                    <p className="text-[11px] font-medium text-destructive flex items-center gap-1">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      {fieldErrors.phone}
                    </p>
                  ) : (
                    <p className="text-[11px] text-muted-foreground">
                      Courier will call this number on delivery.
                    </p>
                  )}
                </div>
              </div>

              {/* Row 2: Street Address */}
              <div className="space-y-1.5">
                <Label htmlFor="address" className="text-xs font-bold text-foreground">
                  Address (House no. / Building / Road / Area) <span className="text-destructive">*</span>
                </Label>
                <Textarea
                  id="address"
                  rows={2}
                  placeholder="e.g. House 24, Road 7, Block C, Banani"
                  value={shippingAddress.address}
                  onChange={(e) => {
                    setShippingAddress((prev) => ({ ...prev, address: e.target.value }));
                    clearFieldError('address');
                  }}
                  aria-invalid={Boolean(fieldErrors.address)}
                  className={cn(
                    'resize-none bg-background text-foreground font-medium rounded-xl',
                    fieldErrors.address && 'border-destructive focus-visible:ring-destructive'
                  )}
                />
                {fieldErrors.address && (
                  <p className="text-[11px] font-medium text-destructive flex items-center gap-1">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    {fieldErrors.address}
                  </p>
                )}
              </div>

              {/* Row 3: Division & District */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="state" className="text-xs font-bold text-foreground">
                    {isBangladesh ? 'Division' : 'State / Province'} <span className="text-destructive">*</span>
                  </Label>
                  {isBangladesh ? (
                    <Select value={shippingAddress.state || 'Dhaka'} onValueChange={handleDivisionChange}>
                      <SelectTrigger
                        id="state"
                        aria-invalid={Boolean(fieldErrors.state)}
                        className={cn(
                          'h-10 bg-background text-foreground font-medium rounded-xl',
                          fieldErrors.state && 'border-destructive focus:ring-destructive'
                        )}
                      >
                        <SelectValue placeholder="Select Division" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {BD_DIVISIONS.map((div) => (
                          <SelectItem key={div.value} value={div.value}>
                            {div.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      id="state"
                      placeholder="e.g. California, Ontario, Dubai"
                      value={shippingAddress.state}
                      onChange={(e) => {
                        setShippingAddress((prev) => ({ ...prev, state: e.target.value }));
                        clearFieldError('state');
                      }}
                      className={cn(
                        'h-10 bg-background text-foreground font-medium rounded-xl',
                        fieldErrors.state && 'border-destructive focus-visible:ring-destructive'
                      )}
                    />
                  )}
                  {fieldErrors.state && (
                    <p className="text-[11px] font-medium text-destructive flex items-center gap-1">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      {fieldErrors.state}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="city" className="text-xs font-bold text-foreground">
                    {isBangladesh ? 'District' : 'District / City'} <span className="text-destructive">*</span>
                  </Label>
                  {isBangladesh ? (
                    <Select
                      value={shippingAddress.city}
                      onValueChange={handleDistrictChange}
                      disabled={districtOptions.length === 0}
                    >
                      <SelectTrigger
                        id="city"
                        aria-invalid={Boolean(fieldErrors.city)}
                        className={cn(
                          'h-10 bg-background text-foreground font-medium rounded-xl',
                          fieldErrors.city && 'border-destructive focus:ring-destructive'
                        )}
                      >
                        <SelectValue placeholder="Select District" />
                      </SelectTrigger>
                      <SelectContent className="max-h-64 rounded-xl">
                        {districtOptions.map((district) => (
                          <SelectItem key={district} value={district}>
                            {district}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      id="city"
                      placeholder="Enter City"
                      value={shippingAddress.city}
                      onChange={(e) => {
                        setShippingAddress((prev) => ({ ...prev, city: e.target.value }));
                        clearFieldError('city');
                      }}
                      className={cn(
                        'h-10 bg-background text-foreground font-medium rounded-xl',
                        fieldErrors.city && 'border-destructive focus-visible:ring-destructive'
                      )}
                    />
                  )}
                  {fieldErrors.city && (
                    <p className="text-[11px] font-medium text-destructive flex items-center gap-1">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      {fieldErrors.city}
                    </p>
                  )}
                </div>
              </div>

              {/* Row 4: Upazila/Thana & Optional Postal Code */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="upazila" className="text-xs font-bold text-foreground">
                    {isBangladesh ? 'Upazila / Thana' : 'Area / Sub-District'}{' '}
                    {isBangladesh && <span className="text-destructive">*</span>}
                  </Label>
                  {isBangladesh && upazilaOptions.length > 0 ? (
                    <Select
                      value={shippingAddress.upazila}
                      onValueChange={(val) => {
                        setShippingAddress((prev) => ({ ...prev, upazila: val }));
                        clearFieldError('upazila');
                      }}
                      disabled={!shippingAddress.city}
                    >
                      <SelectTrigger
                        id="upazila"
                        aria-invalid={Boolean(fieldErrors.upazila)}
                        className={cn(
                          'h-10 bg-background text-foreground font-medium rounded-xl',
                          fieldErrors.upazila && 'border-destructive focus:ring-destructive'
                        )}
                      >
                        <SelectValue
                          placeholder={shippingAddress.city ? 'Select Upazila / Thana' : 'Select District first'}
                        />
                      </SelectTrigger>
                      <SelectContent className="max-h-64 rounded-xl">
                        {upazilaOptions.map((u) => (
                          <SelectItem key={u} value={u}>
                            {u}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      id="upazila"
                      placeholder={
                        isBangladesh
                          ? shippingAddress.city
                            ? 'Enter Upazila / Thana'
                            : 'Select District first'
                          : 'Area or neighborhood (Optional)'
                      }
                      value={shippingAddress.upazila}
                      onChange={(e) => {
                        setShippingAddress((prev) => ({ ...prev, upazila: e.target.value }));
                        clearFieldError('upazila');
                      }}
                      className={cn(
                        'h-10 bg-background text-foreground font-medium rounded-xl',
                        fieldErrors.upazila && 'border-destructive focus-visible:ring-destructive'
                      )}
                    />
                  )}
                  {fieldErrors.upazila && (
                    <p className="text-[11px] font-medium text-destructive flex items-center gap-1">
                      <AlertCircle className="h-3 w-3 shrink-0" />
                      {fieldErrors.upazila}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="zip" className="text-xs font-bold text-foreground">
                    Postal Code (Optional)
                  </Label>
                  <Input
                    id="zip"
                    placeholder="e.g. 1213"
                    value={shippingAddress.zipCode}
                    onChange={(e) => setShippingAddress((prev) => ({ ...prev, zipCode: e.target.value }))}
                    className="h-10 bg-background text-foreground font-medium rounded-xl"
                  />
                </div>
              </div>

              {/* Row 5: Address Type (Home / Office) - default Home */}
              <div className="space-y-1.5 pt-1">
                <Label className="text-xs font-bold text-foreground block">Address Type</Label>
                <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Address Type">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={shippingAddress.addressType === 'home'}
                    onClick={() => setShippingAddress((prev) => ({ ...prev, addressType: 'home' }))}
                    className={cn(
                      'h-11 px-4 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer',
                      shippingAddress.addressType === 'home'
                        ? 'border-primary bg-primary/10 text-primary ring-2 ring-primary/20 shadow-2xs'
                        : 'border-border bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground'
                    )}
                  >
                    <Home className="h-4 w-4 shrink-0" />
                    <span>Home</span>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={shippingAddress.addressType === 'office'}
                    onClick={() => setShippingAddress((prev) => ({ ...prev, addressType: 'office' }))}
                    className={cn(
                      'h-11 px-4 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer',
                      shippingAddress.addressType === 'office'
                        ? 'border-primary bg-primary/10 text-primary ring-2 ring-primary/20 shadow-2xs'
                        : 'border-border bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground'
                    )}
                  >
                    <Building2 className="h-4 w-4 shrink-0" />
                    <span>Office</span>
                  </button>
                </div>
              </div>

              {/* Row 6: Delivery Instructions / Order Notes */}
              <div className="space-y-1.5 pt-1">
                <Label htmlFor="order-notes" className="text-xs font-bold text-foreground flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-primary" />
                  Delivery Instructions / Order Notes (Optional)
                </Label>
                <Input
                  id="order-notes"
                  placeholder="e.g. Call before arriving, deliver after 3:00 PM, leave at reception"
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  className="h-10 bg-background text-foreground font-medium rounded-xl"
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Payment Method + Delivery Method + Checkout Summary */}
        <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-24 space-y-5">
          {/* Card 1: Select Payment Method */}
          <Card className="rounded-2xl border border-border shadow-xs bg-card overflow-hidden">
            <CardHeader className="p-4 bg-muted/40 border-b border-border">
              <CardTitle className="text-base font-extrabold text-foreground flex items-center gap-3">
                {renderSectionIcon(<CreditCard className="h-4 w-4" />)}
                <span>Select Payment Method</span>
              </CardTitle>
            </CardHeader>

            <CardContent className="p-4 space-y-2.5">
              {codEnabled && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cod')}
                  className={cn(
                    'w-full p-3.5 rounded-xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer',
                    paymentMethod === 'cod'
                      ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                      : 'border-border bg-background hover:border-primary/40 hover:bg-muted/30'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={cn(
                        'w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0',
                        paymentMethod === 'cod' ? 'border-primary bg-primary' : 'border-muted-foreground/50'
                      )}
                    >
                      {paymentMethod === 'cod' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-foreground">Cash on Delivery</p>
                      <p className="text-[11px] text-muted-foreground truncate">Pay in cash upon delivery</p>
                    </div>
                  </div>
                  <div className="w-9 h-9 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Banknote className="h-5 w-5" />
                  </div>
                </button>
              )}

              {bkashEnabled && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('bkash')}
                  className={cn(
                    'w-full p-3.5 rounded-xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer',
                    paymentMethod === 'bkash'
                      ? 'border-[#E2136E] bg-[#E2136E]/5 ring-2 ring-[#E2136E]/20'
                      : 'border-border bg-background hover:border-[#E2136E]/50 hover:bg-muted/30'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={cn(
                        'w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0',
                        paymentMethod === 'bkash' ? 'border-[#E2136E] bg-[#E2136E]' : 'border-muted-foreground/50'
                      )}
                    >
                      {paymentMethod === 'bkash' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="font-bold text-sm text-foreground">bKash</p>
                        <Badge className="bg-[#E2136E] hover:bg-[#E2136E] text-white text-[9px] px-1.5 py-0 h-4">
                          Instant
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate">Mobile wallet / bKash app</p>
                    </div>
                  </div>
                  <div className="h-8 px-2.5 rounded-lg bg-[#E2136E] text-white font-black text-xs flex items-center justify-center shrink-0">
                    bKash
                  </div>
                </button>
              )}

              {sslCommerzEnabled && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('sslcommerz')}
                  className={cn(
                    'w-full p-3.5 rounded-xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer',
                    paymentMethod === 'sslcommerz'
                      ? 'border-blue-600 bg-blue-600/5 ring-2 ring-blue-600/20'
                      : 'border-border bg-background hover:border-blue-500/50 hover:bg-muted/30'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={cn(
                        'w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0',
                        paymentMethod === 'sslcommerz' ? 'border-blue-600 bg-blue-600' : 'border-muted-foreground/50'
                      )}
                    >
                      {paymentMethod === 'sslcommerz' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-foreground">Card &amp; MFS</p>
                      <p className="text-[11px] text-muted-foreground truncate">Visa, MasterCard, Nagad, Banking</p>
                    </div>
                  </div>
                  <div className="h-8 px-2 rounded-lg bg-blue-600 text-white font-extrabold text-[10px] tracking-tight flex items-center justify-center shrink-0">
                    SSLCommerz
                  </div>
                </button>
              )}

              {stripeEnabled && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('stripe')}
                  className={cn(
                    'w-full p-3.5 rounded-xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer',
                    paymentMethod === 'stripe'
                      ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                      : 'border-border bg-background hover:border-primary/40 hover:bg-muted/30'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={cn(
                        'w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0',
                        paymentMethod === 'stripe' ? 'border-primary bg-primary' : 'border-muted-foreground/50'
                      )}
                    >
                      {paymentMethod === 'stripe' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-foreground">Stripe</p>
                      <p className="text-[11px] text-muted-foreground truncate">International credit / debit card</p>
                    </div>
                  </div>
                  <div className="h-8 px-2.5 rounded-lg bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                    Stripe
                  </div>
                </button>
              )}

              {paypalEnabled && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('paypal')}
                  className={cn(
                    'w-full p-3.5 rounded-xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer',
                    paymentMethod === 'paypal'
                      ? 'border-blue-500 bg-blue-500/5 ring-2 ring-blue-500/20'
                      : 'border-border bg-background hover:border-blue-500/40 hover:bg-muted/30'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={cn(
                        'w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0',
                        paymentMethod === 'paypal' ? 'border-blue-500 bg-blue-500' : 'border-muted-foreground/50'
                      )}
                    >
                      {paymentMethod === 'paypal' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-foreground">PayPal</p>
                      <p className="text-[11px] text-muted-foreground truncate">PayPal balance or card</p>
                    </div>
                  </div>
                  <div className="h-8 px-2.5 rounded-lg bg-blue-500 text-white font-bold text-xs flex items-center justify-center shrink-0">
                    PayPal
                  </div>
                </button>
              )}

              {/* Contextual Payment Hint */}
              <div className="rounded-xl border border-border/80 bg-muted/40 px-3 py-2.5 text-[11px] text-muted-foreground leading-relaxed">
                {paymentMethod === 'cod' && (
                  <span>
                    Order confirms immediately. Keep <strong className="text-foreground">{formatPrice(total)}</strong> ready upon delivery.
                  </span>
                )}
                {paymentMethod === 'bkash' && (
                  <span>You will be redirected to the official bKash gateway to complete payment with PIN &amp; OTP.</span>
                )}
                {paymentMethod === 'sslcommerz' && (
                  <span>You will be redirected to SSLCommerz to pay via Card, Nagad, Rocket, or Net Banking.</span>
                )}
                {(paymentMethod === 'stripe' || paymentMethod === 'paypal') && (
                  <span>Selected payment gateway will open when confirming your order.</span>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Choose Delivery Method */}
          <Card className="rounded-2xl border border-border shadow-xs bg-card overflow-hidden">
            <CardHeader className="p-4 bg-muted/40 border-b border-border">
              <CardTitle className="text-base font-extrabold text-foreground flex items-center gap-3">
                {renderSectionIcon(<Truck className="h-4 w-4" />)}
                <span>Choose Delivery Method</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              {isLoadingShipping ? (
                <div className="flex justify-center py-4">
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                </div>
              ) : (
                <div className="space-y-2.5">
                  {shippingMethods.map((method) => {
                    const isSelected = selectedMethod?.id === method.id;
                    return (
                      <button
                        type="button"
                        key={method.id}
                        onClick={() => selectMethod(method.id)}
                        className={cn(
                          'w-full p-3.5 rounded-xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer',
                          isSelected
                            ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                            : 'border-border bg-background hover:border-primary/40 hover:bg-muted/30'
                        )}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-primary/10 ring-1 ring-primary/20 flex items-center justify-center shrink-0">
                            {renderDeliveryIcon(method)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-sm text-foreground">{method.title}</span>
                              {method.cost === 0 && (
                                <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[10px] font-bold">
                                  FREE
                                </Badge>
                              )}
                            </div>
                            {method.description && (
                              <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">
                                {method.description}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="font-bold text-sm text-primary shrink-0">
                          {method.cost === 0 ? 'Free' : formatPrice(method.cost)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Card 3: Checkout Summary */}
          <Card className="rounded-2xl border border-border shadow-md bg-card overflow-hidden">
            <CardHeader className="p-4 bg-muted/40 border-b border-border">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base font-extrabold text-foreground flex items-center gap-3">
                  {renderSectionIcon(<Package className="h-4 w-4" />)}
                  <span>Checkout Summary</span>
                </CardTitle>
                <Badge variant="outline" className={itemCountBadgeClass}>
                  {totalItemsCount} {totalItemsCount === 1 ? 'item' : 'items'}
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="p-4 sm:p-5 space-y-4">
              {/* Financial Calculation */}
              <div className="space-y-2 text-xs sm:text-sm">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span className="font-semibold text-foreground">{formatPrice(grossSubtotal)}</span>
                </div>
                {discountTotal > 0 && (
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                    <span>Discount</span>
                    <span>- {formatPrice(discountTotal)}</span>
                  </div>
                )}
                <div className="flex justify-between text-muted-foreground">
                  <span>Delivery Charge</span>
                  <span className="font-semibold text-foreground">
                    {shipping === 0 ? (
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">FREE</span>
                    ) : (
                      formatPrice(shipping)
                    )}
                  </span>
                </div>
                {couponDiscount > 0 && (
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                    <span>Voucher Discount</span>
                    <span>- {formatPrice(couponDiscount)}</span>
                  </div>
                )}
                {tax.applied && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>
                      {taxLineLabel(tax)}
                      {tax.mode === 'inclusive' && (
                        <span className="ml-1 text-[10px]">(included)</span>
                      )}
                    </span>
                    <span className="font-semibold text-foreground">{formatPrice(tax.amount)}</span>
                  </div>
                )}
                {walletApplied > 0 && (
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                    <span>Wallet Adjusted</span>
                    <span>- {formatPrice(walletApplied)}</span>
                  </div>
                )}
              </div>

              {walletBalance > 0 && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="use-wallet-checkout" className="flex items-center gap-2 cursor-pointer text-xs font-bold text-foreground">
                      <Checkbox
                        id="use-wallet-checkout"
                        checked={useWalletBalance}
                        onCheckedChange={(checked) => {
                          const on = Boolean(checked);
                          setUseWalletBalance(on);
                          if (on) {
                            setWalletAdjustInput(String(Math.round(Math.min(walletBalance, totalBeforeWallet) * 100) / 100));
                          } else {
                            setWalletAdjustInput('');
                          }
                        }}
                      />
                      <Wallet className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      <span>Use Wallet Balance</span>
                    </label>
                    <Badge className="bg-emerald-600 text-white border-0 font-mono text-[11px]">
                      {formatPrice(walletBalance)}
                    </Badge>
                  </div>
                  {useWalletBalance && (
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min="0"
                        max={maxUsableWallet}
                        step="0.01"
                        value={walletAdjustInput}
                        onChange={(e) => setWalletAdjustInput(e.target.value)}
                        placeholder={`Max ${maxUsableWallet}`}
                        className="h-8 rounded-lg text-xs font-mono bg-background"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setWalletAdjustInput(String(maxUsableWallet))}
                        className="h-8 px-2.5 rounded-lg text-[11px] font-semibold shrink-0"
                      >
                        Max
                      </Button>
                    </div>
                  )}
                </div>
              )}

              <Separator />

              {/* Promo Code Input or Applied Badge */}
              {appliedCoupon ? (
                <div className="flex items-center justify-between p-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex items-center justify-center w-6 h-6 rounded-full bg-emerald-600 text-white shrink-0">
                      <TicketPercent className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-xs text-foreground tracking-wider">
                          {appliedCoupon.code}
                        </span>
                        <Badge className="bg-emerald-600 text-white text-[10px] px-1.5 py-0">Applied</Badge>
                      </div>
                      <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 truncate">
                        {appliedCoupon.discountSummary || `Discount: -${formatPrice(couponDiscount)}`}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleRemoveCoupon}
                    className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive rounded-lg shrink-0"
                    title="Remove coupon"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Input
                    placeholder="Have a voucher code?"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleApplyCoupon();
                      }
                    }}
                    disabled={isApplyingCoupon}
                    className="text-xs h-9 uppercase font-mono bg-background text-foreground font-semibold rounded-lg placeholder:normal-case placeholder:font-normal"
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={isApplyingCoupon || !couponCode.trim()}
                    className="h-9 px-4 text-xs shrink-0 font-bold bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg"
                    onClick={handleApplyCoupon}
                  >
                    {isApplyingCoupon ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Apply'}
                  </Button>
                </div>
              )}

              <Separator />

              <div className="flex justify-between items-baseline">
                <span className="text-sm font-extrabold text-foreground">
                  {walletApplied > 0 && total === 0 ? 'Paid by Wallet' : 'Total Payable'}
                </span>
                <span className="text-2xl font-black text-primary">{formatPrice(total)}</span>
              </div>
              <p className="text-[10px] text-muted-foreground text-right -mt-2">
                VAT included where applicable
              </p>

              {/* Terms Agreement Checkbox */}
              <div className="space-y-1">
                <div className="flex items-start gap-2.5">
                  <Checkbox
                    id="terms"
                    checked={agreeTerms}
                    onCheckedChange={(checked) => {
                      setAgreeTerms(Boolean(checked));
                      clearFieldError('terms');
                    }}
                    className="mt-0.5 rounded"
                  />
                  <Label htmlFor="terms" className="text-xs text-muted-foreground font-medium leading-snug cursor-pointer">
                    <span className="text-destructive mr-0.5">*</span>I agree to the{' '}
                    <Link href="/terms-and-conditions" target="_blank" className="text-primary font-semibold underline">
                      terms and conditions
                    </Link>{' '}
                    and{' '}
                    <Link href="/return-and-refund-policy" target="_blank" className="text-primary font-semibold underline">
                      return policy
                    </Link>
                    .
                  </Label>
                </div>
                {fieldErrors.terms && (
                  <p className="text-[11px] font-medium text-destructive flex items-center gap-1">
                    <AlertCircle className="h-3 w-3 shrink-0" />
                    {fieldErrors.terms}
                  </p>
                )}
              </div>
            </CardContent>

            <CardFooter className="bg-muted/30 border-t border-border p-4 sm:p-5 flex-col gap-3">
              <Button
                size="lg"
                className="w-full font-bold text-sm shadow-sm h-12 rounded-xl bg-[#7E22CE] hover:bg-purple-800 text-white"
                onClick={handlePlaceOrder}
                disabled={isLoading}
              >
                {isLoading ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-white" />
                ) : (
                  <Lock className="mr-2 h-4 w-4 text-white/85" />
                )}
                {walletApplied > 0 && total === 0
                  ? `Confirm Order with Wallet • ${formatPrice(walletApplied)}`
                  : `Confirm Order • ${formatPrice(total)}`}
              </Button>

              <div className="flex items-center justify-center gap-3 text-[11px] text-muted-foreground font-medium flex-wrap">
                <span className="flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> 100% Secure
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <Truck className="h-3.5 w-3.5 text-primary" /> Fast Delivery
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <RotateCcw className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> 7-Day Return
                </span>
              </div>
            </CardFooter>
          </Card>

          {/* Reassurance Guarantee Box */}
          <div className="rounded-2xl border border-border bg-card p-4 space-y-2.5 shadow-2xs">
            <h5 className="font-extrabold text-xs flex items-center gap-1.5 text-foreground border-b border-border pb-2">
              <Sparkles className="h-3.5 w-3.5 text-primary" /> Buyer Protection Guarantee
            </h5>
            <ul className="text-[11px] text-muted-foreground space-y-1.5 leading-relaxed font-medium">
              <li className="flex items-start gap-1.5">
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>100% Genuine, Brand New gadgets and accessories.</span>
              </li>
              <li className="flex items-start gap-1.5">
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>Doorstep delivery across all 64 districts of Bangladesh.</span>
              </li>
              <li className="flex items-start gap-1.5">
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  Dedicated customer helpline: <strong className="text-foreground font-bold">09677460460</strong>
                </span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
