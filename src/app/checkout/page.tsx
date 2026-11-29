"use client";

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import type { Order, User as Customer, BkashSettings, SSLCommerzSettings, CODSettings, StripeSettings, PayPalSettings } from '@/lib/placeholder-data';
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
  Building,
  RotateCcw,
  Sparkles,
  TicketPercent,
  X,
  Tag
} from 'lucide-react';
import { useCart } from '@/hooks/use-cart';
import { useCurrency } from '@/hooks/use-currency';
import { useShipping } from '@/hooks/use-shipping';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { generateTransactionId } from '@/lib/trx-id';
import { db } from '@/lib/db';
import { useToast } from '@/hooks/use-toast';
import { doc, setDoc, collection, getDoc, onSnapshot } from '@/lib/db';
import { cn } from '@/lib/utils';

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

const BD_DIVISIONS = [
  { value: 'Dhaka', label: 'Dhaka (ঢাকা)' },
  { value: 'Chattogram', label: 'Chattogram (চট্টগ্রাম)' },
  { value: 'Rajshahi', label: 'Rajshahi (রাজশাহী)' },
  { value: 'Khulna', label: 'Khulna (খুলনা)' },
  { value: 'Barishal', label: 'Barishal (বরিশাল)' },
  { value: 'Sylhet', label: 'Sylhet (সিলেট)' },
  { value: 'Rangpur', label: 'Rangpur (রংপুর)' },
  { value: 'Mymensingh', label: 'Mymensingh (ময়মনসিংহ)' },
];

export default function CheckoutPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const { cart, subtotal, clearCart, isInitialized } = useCart();
  const { currency, formatPrice } = useCurrency();
  const { methods: shippingMethods, selectedMethod, selectMethod, isLoading: isLoadingShipping, shippingCost } = useShipping(subtotal);
  const [user, setUser] = useState<User | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'bkash' | 'sslcommerz' | 'cod' | 'stripe' | 'paypal'>('cod');
  const [bkashEnabled, setBkashEnabled] = useState(false);
  const [sslCommerzEnabled, setSslCommerzEnabled] = useState(false);
  const [codEnabled, setCodEnabled] = useState(true);
  const [stripeEnabled, setStripeEnabled] = useState(false);
  const [paypalEnabled, setPaypalEnabled] = useState(false);

  // Store country default detection based on store settings / store currency
  const defaultStoreCountryCode = useMemo(() => {
    return CURRENCY_TO_COUNTRY_MAP[currency] || 'BD';
  }, [currency]);

  const [selectedCountry, setSelectedCountry] = useState<CountryDialInfo>(() => {
    const found = COUNTRY_DIAL_CODES.find(c => c.code === defaultStoreCountryCode);
    return found || COUNTRY_DIAL_CODES[0];
  });

  const [phoneLocalNumber, setPhoneLocalNumber] = useState("");

  const [shippingAddress, setShippingAddress] = useState({
    firstName: "",
    lastName: "",
    address: "",
    city: "",
    state: "Dhaka",
    zipCode: "",
    country: "Bangladesh",
    phone: "",
  });

  const [orderNotes, setOrderNotes] = useState("");
  const [agreeTerms, setAgreeTerms] = useState(true);
  const [couponCode, setCouponCode] = useState("");
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discount: number;
    discountSummary?: string;
  } | null>(null);
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);

  const shipping = shippingCost;
  const total = Math.max(0, subtotal + shipping - couponDiscount);
  const totalItemsCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  // Sync default country whenever store currency updates
  useEffect(() => {
    const targetCountryCode = CURRENCY_TO_COUNTRY_MAP[currency] || 'BD';
    const found = COUNTRY_DIAL_CODES.find(c => c.code === targetCountryCode);
    if (found) {
      setSelectedCountry(prev => {
        if (prev.code === 'BD' && targetCountryCode !== 'BD') {
          return found;
        }
        return prev;
      });
      setShippingAddress(prev => ({
        ...prev,
        country: prev.country || found.name
      }));
    }
  }, [currency]);

  // Query general settings for store country if defined
  useEffect(() => {
    const fetchStoreCountry = async () => {
      try {
        const res = await fetch('/api/data/settings?id=general');
        if (res.ok) {
          const data = await res.json();
          if (data?.address) {
            const addrLower = data.address.toLowerCase();
            if (addrLower.includes('bangladesh') || addrLower.includes('dhaka')) {
              const bd = COUNTRY_DIAL_CODES.find(c => c.code === 'BD');
              if (bd) {
                setSelectedCountry(bd);
                setShippingAddress(prev => ({ ...prev, country: bd.name }));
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

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        try {
          const customerDoc = await getDoc(doc(db, 'customers', currentUser.uid));
          if (customerDoc.exists()) {
            const data = customerDoc.data();
            const shipData = data.shippingAddress || {};

            const fullName = data.name || '';
            const splitName = fullName.split(' ');
            const rootFirst = splitName[0] || '';
            const rootLast = splitName.slice(1).join(' ') || '';

            const rawPhone = (shipData.mobileNumber || data.mobileNumber || '').trim();

            if (rawPhone) {
              const matchedCountry = COUNTRY_DIAL_CODES.find(c => rawPhone.startsWith(c.dialCode));
              if (matchedCountry) {
                setSelectedCountry(matchedCountry);
                const local = rawPhone.slice(matchedCountry.dialCode.length).replace(/^[-\s]+/, '');
                setPhoneLocalNumber(local);
              } else if (rawPhone.startsWith('0')) {
                const bd = COUNTRY_DIAL_CODES.find(c => c.code === 'BD')!;
                setSelectedCountry(bd);
                setPhoneLocalNumber(rawPhone.slice(1));
              } else {
                setPhoneLocalNumber(rawPhone);
              }
            }

            setShippingAddress(prev => ({
              ...prev,
              firstName: shipData.firstName || rootFirst || prev.firstName,
              lastName: shipData.lastName || rootLast || prev.lastName,
              phone: rawPhone || prev.phone,
              address: shipData.street || prev.address,
              city: shipData.city || prev.city,
              state: shipData.state || prev.state || "Dhaka",
              zipCode: shipData.zipCode || prev.zipCode,
              country: shipData.country || selectedCountry.name || "Bangladesh"
            }));
          }
        } catch (err) {
          console.error("Error fetching customer profile:", err);
        }
      } else {
        router.replace('/sign-in');
      }
    });
    return () => unsubscribe();
  }, [router, selectedCountry.name]);

  useEffect(() => {
    const unsubscribers: (() => void)[] = [];

    // Bkash listener
    const bkashUnsub = onSnapshot(
      doc(db, 'admin_settings', 'bkash_payment'),
      (snapshot) => {
        if (snapshot.exists()) {
          const settings = snapshot.data() as BkashSettings;
          setBkashEnabled(settings.isEnabled ?? false);
        } else {
          setBkashEnabled(false);
        }
      },
      (error) => {
        console.error('Error listening to Bkash settings:', error);
        setBkashEnabled(false);
      }
    );
    unsubscribers.push(bkashUnsub);

    // SSLCommerz listener
    const sslUnsub = onSnapshot(
      doc(db, 'admin_settings', 'sslcommerz_payment'),
      (snapshot) => {
        if (snapshot.exists()) {
          const settings = snapshot.data() as SSLCommerzSettings;
          setSslCommerzEnabled(settings.isEnabled ?? false);
        } else {
          setSslCommerzEnabled(false);
        }
      },
      (error) => {
        console.error('Error listening to SSL settings:', error);
        setSslCommerzEnabled(false);
      }
    );
    unsubscribers.push(sslUnsub);

    // COD listener
    const codUnsub = onSnapshot(
      doc(db, 'admin_settings', 'cod_payment'),
      (snapshot) => {
        if (snapshot.exists()) {
          const settings = snapshot.data() as CODSettings;
          setCodEnabled(settings.isEnabled ?? true);
        } else {
          setCodEnabled(true);
        }
      },
      (error) => {
        console.error('Error listening to COD settings:', error);
        setCodEnabled(true);
      }
    );
    unsubscribers.push(codUnsub);

    // Stripe listener
    const stripeUnsub = onSnapshot(
      doc(db, 'admin_settings', 'stripe_payment'),
      (snapshot) => {
        if (snapshot.exists()) {
          const settings = snapshot.data() as StripeSettings;
          setStripeEnabled(settings.isEnabled ?? false);
        } else {
          setStripeEnabled(false);
        }
      },
      (error) => {
        console.error('Error listening to Stripe settings:', error);
        setStripeEnabled(false);
      }
    );
    unsubscribers.push(stripeUnsub);

    // PayPal listener
    const paypalUnsub = onSnapshot(
      doc(db, 'admin_settings', 'paypal_payment'),
      (snapshot) => {
        if (snapshot.exists()) {
          const settings = snapshot.data() as PayPalSettings;
          setPaypalEnabled(settings.isEnabled ?? false);
        } else {
          setPaypalEnabled(false);
        }
      },
      (error) => {
        console.error('Error listening to PayPal settings:', error);
        setPaypalEnabled(false);
      }
    );
    unsubscribers.push(paypalUnsub);

    return () => {
      unsubscribers.forEach(unsub => unsub());
    };
  }, []);

  useEffect(() => {
    if (isInitialized && user && cart.length === 0 && !isLoading) {
      router.replace('/cart');
    }
  }, [isInitialized, user, cart, router, isLoading]);

  const handleShippingChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { id, value } = e.target;
    const keyMap = {
      'first-name': 'firstName',
      'last-name': 'lastName',
      'address': 'address',
      'city': 'city',
      'zip': 'zipCode',
      'state': 'state',
      'country': 'country',
      'phone': 'phone'
    } as const;

    type FormId = keyof typeof keyMap;
    if (id in keyMap) {
      setShippingAddress(prev => ({ ...prev, [keyMap[id as FormId]]: value }));
    }
  };

  const handleCountryCodeChange = (countryCode: string) => {
    const found = COUNTRY_DIAL_CODES.find(c => c.code === countryCode);
    if (found) {
      setSelectedCountry(found);
      const combinedPhone = phoneLocalNumber ? `${found.dialCode} ${phoneLocalNumber}` : '';
      setShippingAddress(prev => ({
        ...prev,
        country: found.name,
        phone: combinedPhone
      }));
    }
  };

  const handleLocalPhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawDigits = e.target.value.replace(/[^\d]/g, '');
    setPhoneLocalNumber(rawDigits);
    const combined = rawDigits ? `${selectedCountry.dialCode} ${rawDigits}` : '';
    setShippingAddress(prev => ({
      ...prev,
      phone: combined
    }));
  };

  const handleApplyCoupon = async () => {
    const clean = couponCode.trim().toUpperCase();
    if (!clean) {
      toast({
        title: "Coupon code required",
        description: "Please enter a valid coupon or promo code.",
        variant: "destructive",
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
          title: "Promo Code Applied!",
          description: data.message,
        });
      } else {
        toast({
          title: "Invalid Promo Code",
          description: data.message || "Could not apply this promo code.",
          variant: "destructive",
        });
      }
    } catch (err) {
      console.error("Error validating coupon:", err);
      toast({
        title: "Error",
        description: "Failed to validate coupon code. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setCouponCode("");
    setCouponDiscount(0);
    setAppliedCoupon(null);
    toast({
      title: "Coupon Removed",
      description: "Promo code has been removed from your order.",
    });
  };

  const handlePlaceOrder = async () => {
    if (!user) {
      toast({
        variant: 'destructive',
        title: 'Authentication Error',
        description: 'You must be logged in to place an order.',
      });
      router.push('/sign-in');
      return;
    }

    if (!shippingAddress.firstName.trim()) {
      toast({
        variant: 'destructive',
        title: 'Name Required',
        description: 'Please enter your first name for shipping.',
      });
      return;
    }

    if (!phoneLocalNumber.trim()) {
      toast({
        variant: 'destructive',
        title: 'Mobile Phone Number Required',
        description: 'Please provide a valid contact phone number for courier delivery.',
      });
      return;
    }

    if (!shippingAddress.address.trim()) {
      toast({
        variant: 'destructive',
        title: 'Delivery Address Required',
        description: 'Please provide your full delivery address (house/road/area).',
      });
      return;
    }

    if (!shippingAddress.city.trim()) {
      toast({
        variant: 'destructive',
        title: 'District/City Required',
        description: 'Please enter your district or city.',
      });
      return;
    }

    if (!agreeTerms) {
      toast({
        variant: 'destructive',
        title: 'Terms & Conditions',
        description: 'Please agree to the Terms & Conditions and Return Policy to continue.',
      });
      return;
    }

    const fullPhoneNumber = `${selectedCountry.dialCode} ${phoneLocalNumber}`.trim();

    // Sync updated info to customer profile
    const customerRef = doc(db, 'customers', user.uid);
    setDoc(customerRef, {
      name: `${shippingAddress.firstName} ${shippingAddress.lastName}`.trim(),
      mobileNumber: fullPhoneNumber,
      shippingAddress: {
        firstName: shippingAddress.firstName,
        lastName: shippingAddress.lastName,
        mobileNumber: fullPhoneNumber,
        street: shippingAddress.address,
        city: shippingAddress.city,
        state: shippingAddress.state,
        zipCode: shippingAddress.zipCode,
        country: selectedCountry.name || shippingAddress.country
      }
    }, { merge: true }).catch(err => console.error("Failed to sync profile from checkout:", err));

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
      const orderId = doc(collection(db, 'orders')).id;
      const orderNumber = `ORD-${Math.floor(100000 + Math.random() * 900000)}`;

      const customerData = {
        name: `${shippingAddress.firstName} ${shippingAddress.lastName}`.trim(),
        email: user?.email || '',
        phone: phoneToUse || 'N/A',
        uid: user?.uid,
      };

      const finalShippingAddress = {
        ...shippingAddress,
        phone: phoneToUse,
        country: selectedCountry.name
      };

      const pendingOrder = {
        orderId,
        orderNumber,
        customerData,
        shippingAddress: finalShippingAddress,
        notes: orderNotes,
        cart,
        total,
      };
      sessionStorage.setItem('pendingOrder', JSON.stringify(pendingOrder));

      const response = await fetch('/api/sslcommerz/init-payment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: total,
          tranId: orderId,
          customerData,
          shippingAddress: finalShippingAddress,
          cart,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to initiate SSLCommerz payment');
      }

      const data = await response.json();

      if (data.status === 'SUCCESS' && data.GatewayPageURL) {
        window.location.href = data.GatewayPageURL;
      } else {
        throw new Error('Invalid SSLCommerz response');
      }

    } catch (error) {
      console.error('SSLCommerz payment error:', error);
      toast({
        variant: 'destructive',
        title: 'Payment Error',
        description: 'Failed to initiate payment. Please try again.',
      });
      setIsLoading(false);
    }
  };

  const handleBkashPayment = async (phoneToUse: string) => {
    setIsLoading(true);

    try {
      const customerRef = doc(db, 'customers', user!.uid);
      const customerSnap = await getDoc(customerRef);

      if (!customerSnap.exists()) {
        throw new Error("Customer data not found.");
      }

      const customerData = customerSnap.data() as Customer;

      const tokenResponse = await fetch('/api/bkash/grant-token', {
        method: 'POST',
      });

      if (!tokenResponse.ok) {
        throw new Error('Failed to get Bkash token');
      }

      const { token } = await tokenResponse.json();

      const newOrderRef = doc(collection(db, 'orders'));
      const orderId = newOrderRef.id;
      const orderNumber = `ORD-${Math.floor(Math.random() * 900000) + 100000}`;

      const paymentResponse = await fetch('/api/bkash/create-payment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: total,
          orderId: orderNumber,
          token,
        }),
      });

      if (!paymentResponse.ok) {
        throw new Error('Failed to create Bkash payment');
      }

      const paymentData = await paymentResponse.json();

      const finalShippingAddress = {
        ...shippingAddress,
        phone: phoneToUse,
        country: selectedCountry.name
      };

      sessionStorage.setItem('pendingOrder', JSON.stringify({
        orderId,
        orderNumber,
        customerData,
        shippingAddress: finalShippingAddress,
        notes: orderNotes,
        cart,
        total,
        paymentData,
        token,
      }));

      window.location.href = paymentData.bkashURL;

    } catch (error) {
      console.error("Failed to initiate Bkash payment:", error);
      toast({
        variant: 'destructive',
        title: 'Payment Failed',
        description: 'There was a problem initiating Bkash payment. Please try again.',
      });
      setIsLoading(false);
    }
  };

  const handleCODPayment = async (phoneToUse: string) => {
    setIsLoading(true);

    try {
      const customerRef = doc(db, 'customers', user!.uid);
      const customerSnap = await getDoc(customerRef);

      let customerName = user!.displayName || 'N/A';
      let customerAvatar = user!.photoURL || `https://placehold.co/40x40.png?text=${customerName.charAt(0)}`;

      if (customerSnap.exists()) {
        const customerData = customerSnap.data() as Customer;
        customerName = customerData.name || customerName;
        customerAvatar = customerData.avatar || customerAvatar;
      }

      const newOrderRef = doc(collection(db, 'orders'));
      const orderId = newOrderRef.id;
      const uniqueTrxId = generateTransactionId('cod');

      const newOrder: Order = {
        id: orderId,
        userId: user!.uid,
        customerEmail: user!.email ?? '',
        orderNumber: `ORD-${Math.floor(Math.random() * 900000) + 100000}`,
        date: new Date().toISOString(),
        customerName,
        customerAvatar,
        status: 'Pending',
        total: total,
        currency: currency,
        couponCode: appliedCoupon?.code || undefined,
        couponDiscount: couponDiscount > 0 ? couponDiscount : undefined,
        shippingMethod: selectedMethod ? {
          id: selectedMethod.id,
          title: selectedMethod.title,
          cost: selectedMethod.cost,
        } : {
          id: 'flat_rate',
          title: 'Flat Rate',
          cost: shipping,
        },
        paymentMethod: 'cod',
        paymentStatus: 'pending',
        paymentDetails: {
          method: 'cod',
          status: 'pending',
          transactionId: uniqueTrxId,
          trxID: uniqueTrxId,
          amount: total,
          currency: (typeof currency === 'string' ? currency : 'BDT'),
          createdAt: new Date().toISOString(),
        },
        shippingAddress: {
          street: shippingAddress.address,
          city: shippingAddress.city,
          state: shippingAddress.state || 'Dhaka',
          zipCode: shippingAddress.zipCode,
          country: selectedCountry.name || shippingAddress.country || 'Bangladesh',
          phone: phoneToUse || 'N/A',
        },
        notes: orderNotes.trim() || undefined,
        items: cart.map(item => ({
          productId: item.id,
          name: item.name,
          image: item.images?.[0] || '',
          quantity: item.quantity,
          price: item.price,
          productType: item.productType || 'Physical',
          sku: item.sku,
          downloadUrl: item.downloadUrl,
          digitalProductNote: item.digitalProductNote,
          permalink: item.permalink,
        })),
      };

      await setDoc(newOrderRef, newOrder);

      // Trigger Order Placed notifications (Email, WhatsApp, SMS based on Admin event matrix)
      fetch('/api/notifications/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: 'order_placed', order: newOrder }),
      }).catch(console.error);

      if (appliedCoupon?.code) {
        fetch('/api/coupons/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: appliedCoupon.code, subtotal, apply: true }),
        }).catch(console.error);
      }
      clearCart();

      setTimeout(() => {
        router.push(`/checkout/thank-you?orderId=${orderId}`);
      }, 500);

    } catch (error) {
      console.error("Failed to place COD order:", error);
      toast({
        variant: 'destructive',
        title: 'Order Failed',
        description: 'There was a problem placing your order. Please try again.',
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

  if (!isInitialized || !user || (cart.length === 0 && !isLoading)) {
    return (
      <div className="container mx-auto px-4 py-8 flex justify-center items-center min-h-[calc(100vh-16rem)]">
        <Loader2 className="h-8 w-8 animate-spin text-purple-600" />
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-6 md:py-10 max-w-7xl">
      {/* 3-Step Checkout Progress Header */}
      <div className="mb-8 md:mb-10">
        <div className="flex items-center justify-center max-w-xl mx-auto px-2">
          {/* Step 1: Cart */}
          <Link href="/cart" className="flex items-center gap-2 group text-xs sm:text-sm font-bold">
            <span className="flex items-center justify-center w-7 h-7 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white text-xs font-black shadow-xs">
              <Check className="h-4 w-4" />
            </span>
            <span className="text-emerald-700 group-hover:underline">Shopping Cart</span>
          </Link>

          <div className="flex-1 mx-3 sm:mx-4 h-0.5 bg-gradient-to-r from-emerald-400 to-purple-400" />

          {/* Step 2: Checkout */}
          <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold">
            <span className="flex items-center justify-center w-7 h-7 rounded-full bg-gradient-to-r from-purple-600 via-indigo-600 to-violet-600 text-white text-xs font-black shadow-sm ring-2 ring-purple-200">
              2
            </span>
            <span className="bg-gradient-to-r from-purple-700 via-indigo-700 to-violet-800 bg-clip-text text-transparent hidden sm:inline">
              Checkout &amp; Details
            </span>
            <span className="bg-gradient-to-r from-purple-700 via-indigo-700 to-violet-800 bg-clip-text text-transparent sm:hidden">
              Checkout
            </span>
          </div>

          <div className="flex-1 mx-3 sm:mx-4 h-0.5 bg-neutral-200" />

          {/* Step 3: Complete */}
          <div className="flex items-center gap-2 text-slate-400 font-medium text-xs sm:text-sm">
            <span className="flex items-center justify-center w-7 h-7 rounded-full bg-slate-100 border border-slate-200 text-slate-400 text-xs font-semibold">
              3
            </span>
            <span className="hidden sm:inline">Order Complete</span>
            <span className="sm:hidden">Done</span>
          </div>
        </div>
      </div>

      <header className="mb-6 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-purple-100/80 pb-4">
        <div>
          <h1 className="font-headline text-2xl md:text-3xl font-extrabold bg-gradient-to-r from-purple-700 via-indigo-700 to-violet-800 bg-clip-text text-transparent tracking-tight">
            Secure Checkout
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 font-medium">
            Review your order and enter delivery details to complete your purchase.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold text-purple-900 border border-purple-200/80 bg-gradient-to-r from-purple-50/80 to-indigo-50/60 px-3 py-1.5 rounded-full shadow-2xs">
          <ShieldCheck className="h-4 w-4 text-purple-600" />
          <span>256-Bit SSL Encrypted Checkout</span>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Stacked Cards (lg:col-span-7 xl:col-span-8) */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-6">

          {/* Step 1: Delivery Address & Contact Card */}
          <Card className="rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-sm transition-shadow bg-card overflow-hidden">
            <CardHeader className="p-4 sm:p-5 bg-gradient-to-r from-purple-50/70 via-indigo-50/40 to-transparent border-b border-purple-100/80">
              <div className="flex items-center gap-3">
                <span className="flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br from-purple-600 to-indigo-600 text-white font-black text-sm shadow-xs shrink-0">
                  1
                </span>
                <div>
                  <CardTitle className="text-lg font-extrabold bg-gradient-to-r from-purple-950 via-indigo-950 to-slate-900 bg-clip-text text-transparent flex items-center gap-2">
                    <MapPin className="h-5 w-5 text-purple-600 shrink-0" /> Delivery Address &amp; Contact
                  </CardTitle>
                  <p className="text-xs text-slate-500 mt-0.5 font-medium">
                    Enter recipient details and delivery destination.
                  </p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 p-4 sm:p-6">
              {/* Names */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="first-name" className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <UserIcon className="h-3.5 w-3.5 text-purple-600" />
                    First Name <span className="text-red-500">*</span>
                  </Label>
                  <Input 
                    id="first-name" 
                    placeholder="e.g. Tanvir" 
                    value={shippingAddress.firstName} 
                    onChange={handleShippingChange} 
                    className="h-10 text-slate-900 font-medium placeholder:text-slate-400 border-slate-200 focus-visible:border-purple-600 focus-visible:ring-purple-500/20 rounded-xl"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="last-name" className="text-xs font-bold text-slate-800">
                    Last Name
                  </Label>
                  <Input 
                    id="last-name" 
                    placeholder="e.g. Ahmed" 
                    value={shippingAddress.lastName} 
                    onChange={handleShippingChange} 
                    className="h-10 text-slate-900 font-medium placeholder:text-slate-400 border-slate-200 focus-visible:border-purple-600 focus-visible:ring-purple-500/20 rounded-xl"
                  />
                </div>
              </div>

              {/* Mobile Phone Number with Country Code Picker */}
              <div className="space-y-2">
                <Label htmlFor="phone" className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-purple-600" />
                  Mobile Phone Number <span className="text-red-500">*</span>
                </Label>
                
                <div className="flex gap-2">
                  {/* Select Country Code */}
                  <div className="w-[140px] sm:w-[170px] shrink-0">
                    <Select 
                      value={selectedCountry.code} 
                      onValueChange={handleCountryCodeChange}
                    >
                      <SelectTrigger id="country-code" className="h-10 text-slate-900 font-bold border-slate-200 bg-slate-50/80 rounded-xl focus:border-purple-600 focus:ring-purple-500/20">
                        <SelectValue>
                          <span className="flex items-center gap-1.5 text-slate-900 font-bold text-xs sm:text-sm">
                            <span className="text-base">{selectedCountry.flag}</span>
                            <span>{selectedCountry.dialCode}</span>
                          </span>
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent className="max-h-64 rounded-xl">
                        {COUNTRY_DIAL_CODES.map(c => (
                          <SelectItem key={c.code} value={c.code} className="text-xs sm:text-sm">
                            <span className="flex items-center gap-2">
                              <span>{c.flag}</span>
                              <span className="font-bold text-purple-900">{c.dialCode}</span>
                              <span className="text-slate-600 font-medium truncate max-w-[110px]">{c.name}</span>
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Phone Local Number Input */}
                  <div className="flex-1">
                    <Input 
                      id="phone" 
                      type="tel"
                      placeholder={selectedCountry.placeholder}
                      value={phoneLocalNumber} 
                      onChange={handleLocalPhoneChange} 
                      className="h-10 text-slate-900 font-bold tracking-wide placeholder:text-slate-400 border-slate-200 focus-visible:border-purple-600 focus-visible:ring-purple-500/20 rounded-xl"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 font-medium">
                  Delivery couriers will call or SMS this number before arriving. Country code matches store defaults.
                </p>
              </div>

              {/* Division / State & District / City */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="state" className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Building className="h-3.5 w-3.5 text-purple-600" />
                    {selectedCountry.code === 'BD' ? 'Division' : 'State / Province'} <span className="text-red-500">*</span>
                  </Label>
                  {selectedCountry.code === 'BD' ? (
                    <Select 
                      value={shippingAddress.state || "Dhaka"} 
                      onValueChange={(val) => setShippingAddress(prev => ({ ...prev, state: val }))}
                    >
                      <SelectTrigger id="state" className="h-10 text-xs sm:text-sm text-slate-900 font-semibold border-slate-200 rounded-xl focus:border-purple-600 focus:ring-purple-500/20">
                        <SelectValue placeholder="Select Division" />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        {BD_DIVISIONS.map(div => (
                          <SelectItem key={div.value} value={div.value} className="text-slate-900 font-medium">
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
                      onChange={handleShippingChange} 
                      className="h-10 text-slate-900 font-medium border-slate-200 focus-visible:border-purple-600 focus-visible:ring-purple-500/20 rounded-xl"
                    />
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="city" className="text-xs font-bold text-slate-800">
                    District / City <span className="text-red-500">*</span>
                  </Label>
                  <Input 
                    id="city" 
                    placeholder="e.g. Dhaka, Gazipur, Chattogram" 
                    value={shippingAddress.city} 
                    onChange={handleShippingChange} 
                    className="h-10 text-slate-900 font-medium placeholder:text-slate-400 border-slate-200 focus-visible:border-purple-600 focus-visible:ring-purple-500/20 rounded-xl"
                  />
                </div>
              </div>

              {/* Full Address */}
              <div className="space-y-2">
                <Label htmlFor="address" className="text-xs font-bold text-slate-800">
                  Full Street Address (House, Road, Area, Thana) <span className="text-red-500">*</span>
                </Label>
                <Textarea 
                  id="address" 
                  rows={2} 
                  placeholder="e.g. House 24, Road 7, Block C, Banani, Dhaka" 
                  value={shippingAddress.address} 
                  onChange={(e) => setShippingAddress(prev => ({ ...prev, address: e.target.value }))} 
                  className="resize-none text-slate-900 font-medium border-slate-200 focus-visible:border-purple-600 focus-visible:ring-purple-500/20 placeholder:text-slate-400 rounded-xl"
                />
              </div>

              {/* Optional Postcode & Country */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="zip" className="text-xs font-bold text-slate-800">Postal Code (Optional)</Label>
                  <Input 
                    id="zip" 
                    placeholder="e.g. 1213" 
                    value={shippingAddress.zipCode} 
                    onChange={handleShippingChange} 
                    className="h-10 text-slate-900 font-medium border-slate-200 focus-visible:border-purple-600 focus-visible:ring-purple-500/20 rounded-xl"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="country" className="text-xs font-bold text-slate-800">Country</Label>
                  <Input 
                    id="country" 
                    value={selectedCountry.name} 
                    disabled 
                    className="h-10 bg-slate-100 text-slate-700 font-bold border-slate-200 rounded-xl cursor-not-allowed" 
                  />
                </div>
              </div>

              {/* Order Notes / Instructions */}
              <div className="space-y-2 pt-1">
                <Label htmlFor="order-notes" className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-purple-600" />
                  Delivery Instructions / Order Notes (Optional)
                </Label>
                <Input 
                  id="order-notes" 
                  placeholder="e.g. Please call before arriving, deliver after 3:00 PM, leave at reception" 
                  value={orderNotes} 
                  onChange={(e) => setOrderNotes(e.target.value)} 
                  className="h-10 text-slate-900 font-medium border-slate-200 focus-visible:border-purple-600 focus-visible:ring-purple-500/20 placeholder:text-slate-400 rounded-xl"
                />
              </div>
            </CardContent>
          </Card>

          {/* Step 2: Shipping Method Card */}
          <Card className="rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-sm transition-shadow bg-card overflow-hidden">
            <CardHeader className="p-4 sm:p-5 bg-gradient-to-r from-purple-50/70 via-indigo-50/40 to-transparent border-b border-purple-100/80">
              <div className="flex items-center gap-3">
                <span className="flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br from-purple-600 to-indigo-600 text-white font-black text-sm shadow-xs shrink-0">
                  2
                </span>
                <div>
                  <CardTitle className="text-lg font-extrabold bg-gradient-to-r from-purple-950 via-indigo-950 to-slate-900 bg-clip-text text-transparent flex items-center gap-2">
                    <Truck className="h-5 w-5 text-purple-600 shrink-0" /> Delivery Method
                  </CardTitle>
                  <p className="text-xs text-slate-500 mt-0.5 font-medium">
                    Select your preferred courier service for this shipment.
                  </p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-4 sm:p-6">
              {isLoadingShipping ? (
                <div className="flex justify-center py-6">
                  <Loader2 className="h-6 w-6 animate-spin text-purple-600" />
                </div>
              ) : (
                <div className="space-y-3">
                  {shippingMethods.map((method) => {
                    const isSelected = selectedMethod?.id === method.id;
                    return (
                      <div
                        key={method.id}
                        onClick={() => selectMethod(method.id)}
                        className={cn(
                          "flex items-center justify-between p-4 border rounded-xl cursor-pointer transition-all",
                          isSelected
                            ? "border-purple-500 bg-gradient-to-r from-purple-50/60 to-indigo-50/40 ring-2 ring-purple-500/20 shadow-xs"
                            : "border-slate-200 hover:border-purple-300 hover:bg-slate-50/60"
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <div className={cn(
                            "w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors",
                            isSelected ? "border-purple-600 bg-purple-600 text-white" : "border-slate-300"
                          )}>
                            {isSelected && <div className="w-2 h-2 rounded-full bg-white" />}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-extrabold text-sm text-slate-900">{method.title}</p>
                              {method.cost === 0 && (
                                <Badge variant="secondary" className="bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                                  FREE
                                </Badge>
                              )}
                            </div>
                            {method.description && (
                              <p className="text-xs text-slate-500 font-medium mt-0.5">{method.description}</p>
                            )}
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="font-black text-sm bg-gradient-to-r from-purple-700 to-indigo-700 bg-clip-text text-transparent">
                            {method.cost === 0 ? 'Free' : formatPrice(method.cost)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Step 3: Payment Method Card */}
          <Card className="rounded-2xl border border-slate-200/80 shadow-xs hover:shadow-sm transition-shadow bg-card overflow-hidden">
            <CardHeader className="p-4 sm:p-5 bg-gradient-to-r from-purple-50/70 via-indigo-50/40 to-transparent border-b border-purple-100/80">
              <div className="flex items-center gap-3">
                <span className="flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br from-purple-600 to-indigo-600 text-white font-black text-sm shadow-xs shrink-0">
                  3
                </span>
                <div>
                  <CardTitle className="text-lg font-extrabold bg-gradient-to-r from-purple-950 via-indigo-950 to-slate-900 bg-clip-text text-transparent flex items-center gap-2">
                    <CreditCard className="h-5 w-5 text-purple-600 shrink-0" /> Payment Method
                  </CardTitle>
                  <p className="text-xs text-slate-500 mt-0.5 font-medium">
                    Select your preferred payment gateway or cash on delivery.
                  </p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 p-4 sm:p-6">
              {/* Branded Payment Selector Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Cash on Delivery */}
                {codEnabled && (
                  <div
                    onClick={() => setPaymentMethod('cod')}
                    className={cn(
                      "p-4 border rounded-xl cursor-pointer transition-all flex flex-col justify-between relative",
                      paymentMethod === 'cod'
                        ? "border-emerald-600 bg-gradient-to-br from-emerald-50/80 to-teal-50/40 ring-2 ring-emerald-500/25 shadow-xs"
                        : "border-slate-200 hover:border-emerald-500/60 hover:bg-slate-50/60"
                    )}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center font-black text-xl shadow-xs">
                          💵
                        </div>
                        <div>
                          <h4 className="font-extrabold text-sm text-slate-900">Cash on Delivery</h4>
                          <span className="text-[11px] text-emerald-700 font-semibold">Pay at doorstep</span>
                        </div>
                      </div>
                      <div className={cn(
                        "w-4 h-4 rounded-full border-2 flex items-center justify-center mt-1",
                        paymentMethod === 'cod' ? "border-emerald-600 bg-emerald-600" : "border-slate-300"
                      )}>
                        {paymentMethod === 'cod' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-600 font-medium leading-tight mt-1">
                      Pay in cash after receiving and inspecting the package at your address.
                    </p>
                  </div>
                )}

                {/* bKash */}
                {bkashEnabled && (
                  <div
                    onClick={() => setPaymentMethod('bkash')}
                    className={cn(
                      "p-4 border rounded-xl cursor-pointer transition-all flex flex-col justify-between relative",
                      paymentMethod === 'bkash'
                        ? "border-[#E2136E] bg-gradient-to-br from-pink-50/80 to-rose-50/40 ring-2 ring-pink-500/25 shadow-xs"
                        : "border-slate-200 hover:border-[#E2136E]/60 hover:bg-slate-50/60"
                    )}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-[#E2136E] text-white flex items-center justify-center font-black text-sm shadow-xs">
                          bK
                        </div>
                        <div>
                          <h4 className="font-extrabold text-sm text-slate-900 flex items-center gap-1.5">
                            bKash Payment
                            <Badge className="bg-[#E2136E] hover:bg-[#E2136E] text-white text-[9px] px-1.5 py-0 h-4 font-bold">
                              Instant
                            </Badge>
                          </h4>
                          <span className="text-[11px] text-pink-700 font-semibold">Mobile Wallet / App</span>
                        </div>
                      </div>
                      <div className={cn(
                        "w-4 h-4 rounded-full border-2 flex items-center justify-center mt-1",
                        paymentMethod === 'bkash' ? "border-[#E2136E] bg-[#E2136E]" : "border-slate-300"
                      )}>
                        {paymentMethod === 'bkash' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-600 font-medium leading-tight mt-1">
                      Authorize payment directly through bKash official payment gateway.
                    </p>
                  </div>
                )}

                {/* SSLCommerz */}
                {sslCommerzEnabled && (
                  <div
                    onClick={() => setPaymentMethod('sslcommerz')}
                    className={cn(
                      "p-4 border rounded-xl cursor-pointer transition-all flex flex-col justify-between relative",
                      paymentMethod === 'sslcommerz'
                        ? "border-blue-600 bg-gradient-to-br from-blue-50/80 to-indigo-50/40 ring-2 ring-blue-500/25 shadow-xs"
                        : "border-slate-200 hover:border-blue-500/60 hover:bg-slate-50/60"
                    )}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-blue-600 text-white flex items-center justify-center font-black text-xs shadow-xs">
                          SSL
                        </div>
                        <div>
                          <h4 className="font-extrabold text-sm text-slate-900 flex items-center gap-1.5">
                            SSLCommerz
                            <Badge className="bg-blue-600 hover:bg-blue-600 text-white text-[9px] px-1.5 py-0 h-4 font-bold">
                              Cards / MFS
                            </Badge>
                          </h4>
                          <span className="text-[11px] text-blue-700 font-semibold">Cards, Nagad, Internet Banking</span>
                        </div>
                      </div>
                      <div className={cn(
                        "w-4 h-4 rounded-full border-2 flex items-center justify-center mt-1",
                        paymentMethod === 'sslcommerz' ? "border-blue-600 bg-blue-600" : "border-slate-300"
                      )}>
                        {paymentMethod === 'sslcommerz' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-600 font-medium leading-tight mt-1">
                      Pay with Visa, MasterCard, Amex, DBBL Nexus, Nagad or City Touch.
                    </p>
                  </div>
                )}

                {/* Stripe */}
                {stripeEnabled && (
                  <div
                    onClick={() => setPaymentMethod('stripe')}
                    className={cn(
                      "p-4 border rounded-xl cursor-pointer transition-all flex flex-col justify-between relative",
                      paymentMethod === 'stripe'
                        ? "border-purple-600 bg-gradient-to-br from-purple-50/80 to-violet-50/40 ring-2 ring-purple-500/25 shadow-xs"
                        : "border-slate-200 hover:border-purple-500/60 hover:bg-slate-50/60"
                    )}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-purple-600 text-white flex items-center justify-center font-black text-sm shadow-xs">
                          S
                        </div>
                        <div>
                          <h4 className="font-extrabold text-sm text-slate-900">Stripe</h4>
                          <span className="text-[11px] text-purple-700 font-semibold">Credit / Debit Card</span>
                        </div>
                      </div>
                      <div className={cn(
                        "w-4 h-4 rounded-full border-2 flex items-center justify-center mt-1",
                        paymentMethod === 'stripe' ? "border-purple-600 bg-purple-600" : "border-slate-300"
                      )}>
                        {paymentMethod === 'stripe' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-600 font-medium leading-tight mt-1">
                      International card payments powered by Stripe.
                    </p>
                  </div>
                )}

                {/* PayPal */}
                {paypalEnabled && (
                  <div
                    onClick={() => setPaymentMethod('paypal')}
                    className={cn(
                      "p-4 border rounded-xl cursor-pointer transition-all flex flex-col justify-between relative",
                      paymentMethod === 'paypal'
                        ? "border-blue-600 bg-gradient-to-br from-blue-50/80 to-cyan-50/40 ring-2 ring-blue-500/25 shadow-xs"
                        : "border-slate-200 hover:border-blue-500 hover:bg-slate-50/60"
                    )}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-blue-500 text-white flex items-center justify-center font-black text-sm shadow-xs">
                          P
                        </div>
                        <div>
                          <h4 className="font-extrabold text-sm text-slate-900">PayPal</h4>
                          <span className="text-[11px] text-blue-700 font-semibold">PayPal Account / Wallet</span>
                        </div>
                      </div>
                      <div className={cn(
                        "w-4 h-4 rounded-full border-2 flex items-center justify-center mt-1",
                        paymentMethod === 'paypal' ? "border-blue-600 bg-blue-600" : "border-slate-300"
                      )}>
                        {paymentMethod === 'paypal' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-600 font-medium leading-tight mt-1">
                      Pay securely with your international PayPal account.
                    </p>
                  </div>
                )}
              </div>

              {/* Informational Guidance Callout */}
              {paymentMethod === 'bkash' && (
                <div className="p-4 bg-gradient-to-r from-pink-50/90 to-rose-50/60 rounded-xl border border-pink-200/80 flex items-start gap-3 text-xs text-slate-800 font-medium">
                  <div className="w-2.5 h-2.5 rounded-full bg-[#E2136E] mt-1 shrink-0" />
                  <p className="leading-relaxed">
                    After clicking <strong>Place Order</strong>, you will be redirected to the secure bKash payment portal to authorize payment with your PIN and OTP.
                  </p>
                </div>
              )}
              {paymentMethod === 'sslcommerz' && (
                <div className="p-4 bg-gradient-to-r from-blue-50/90 to-indigo-50/60 rounded-xl border border-blue-200/80 flex items-start gap-3 text-xs text-slate-800 font-medium">
                  <div className="w-2.5 h-2.5 rounded-full bg-blue-600 mt-1 shrink-0" />
                  <p className="leading-relaxed">
                    You will be redirected to the SSLCommerz gateway to pay with debit/credit cards (Visa, MasterCard, Amex) or mobile banking (Nagad, Upay, Rocket).
                  </p>
                </div>
              )}
              {paymentMethod === 'cod' && (
                <div className="p-4 bg-gradient-to-r from-emerald-50/90 to-teal-50/60 rounded-xl border border-emerald-200/80 flex items-start gap-3 text-xs text-slate-800 font-medium">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-600 mt-1 shrink-0" />
                  <p className="leading-relaxed">
                    Your order will be confirmed immediately. Please keep <strong>{formatPrice(total)}</strong> in cash ready when our delivery courier arrives.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Sticky Itemized Order Summary (lg:col-span-5 xl:col-span-4) */}
        <div className="lg:col-span-5 xl:col-span-4 sticky top-24 space-y-4">
          <Card className="rounded-2xl border border-slate-200/80 shadow-md hover:shadow-lg transition-shadow overflow-hidden bg-card">
            <CardHeader className="p-4 bg-gradient-to-r from-purple-50/80 via-indigo-50/50 to-slate-50/80 border-b border-purple-100/80">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-extrabold bg-gradient-to-r from-purple-950 via-indigo-950 to-slate-900 bg-clip-text text-transparent flex items-center gap-2">
                  <Package className="h-4 w-4 text-purple-600 shrink-0" /> Order Summary
                </CardTitle>
                <Badge variant="outline" className="font-bold text-xs bg-white text-purple-900 border-purple-200/80 shadow-2xs">
                  {totalItemsCount} {totalItemsCount === 1 ? 'item' : 'items'}
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="p-4 sm:p-5 space-y-4">
              {/* Itemized Mini List with Images */}
              <div className="max-h-64 overflow-y-auto space-y-3 pr-1 divide-y divide-slate-100">
                {cart.map(item => (
                  <div key={item.id} className="pt-3 first:pt-0 flex items-center gap-3">
                    <div className="relative w-12 h-12 rounded-xl bg-slate-50 border border-slate-200/80 shrink-0 overflow-hidden flex items-center justify-center p-1">
                      <Image
                        src={item.images?.[0] || 'https://placehold.co/100x100.png?text=Item'}
                        alt={item.name}
                        width={48}
                        height={48}
                        className="object-contain w-full h-full"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h5 className="text-xs font-bold text-slate-900 truncate" title={item.name}>
                        {item.name}
                      </h5>
                      <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                        Qty: <span className="font-bold text-slate-800">{item.quantity}</span> × {formatPrice(item.price)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-xs font-black text-slate-900">
                        {formatPrice(item.price * item.quantity)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <Separator className="bg-slate-100" />

              {/* Promo Code Input or Applied Badge */}
              {appliedCoupon ? (
                <div className="flex items-center justify-between p-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70">
                  <div className="flex items-center gap-2">
                    <span className="flex items-center justify-center w-6 h-6 rounded-full bg-emerald-600 text-white shrink-0">
                      <TicketPercent className="h-3.5 w-3.5" />
                    </span>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-black text-xs text-emerald-900 tracking-wider">
                          {appliedCoupon.code}
                        </span>
                        <Badge className="bg-emerald-200 text-emerald-900 text-[10px] px-1.5 py-0 font-bold border-none">
                          Applied
                        </Badge>
                      </div>
                      <p className="text-[11px] font-semibold text-emerald-700">
                        {appliedCoupon.discountSummary || `Discount: -${formatPrice(couponDiscount)}`}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleRemoveCoupon}
                    className="h-7 w-7 p-0 text-emerald-700 hover:text-red-600 hover:bg-emerald-100/60 rounded-lg"
                    title="Remove coupon"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Input
                    placeholder="Promo or Voucher Code"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleApplyCoupon();
                      }
                    }}
                    disabled={isApplyingCoupon}
                    className="text-xs h-9 uppercase font-mono text-slate-900 font-bold border-slate-200 focus-visible:border-purple-600 focus-visible:ring-purple-500/20 rounded-lg placeholder:normal-case placeholder:font-medium placeholder:text-slate-400"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isApplyingCoupon || !couponCode.trim()}
                    className="h-9 px-3.5 text-xs shrink-0 font-bold text-purple-700 border-purple-200 bg-purple-50/50 hover:bg-purple-100 hover:text-purple-800 rounded-lg transition-colors"
                    onClick={handleApplyCoupon}
                  >
                    {isApplyingCoupon ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      "Apply"
                    )}
                  </Button>
                </div>
              )}

              <Separator className="bg-slate-100" />

              {/* Financial Calculation */}
              <div className="space-y-2 text-xs">
                <div className="flex justify-between text-slate-600 font-medium">
                  <span>Subtotal</span>
                  <span className="font-bold text-slate-900">{formatPrice(subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600 font-medium">
                  <span>Estimated Delivery</span>
                  <span className="font-bold text-slate-900">
                    {shipping === 0 ? (
                      <span className="text-emerald-600 font-black">FREE</span>
                    ) : (
                      formatPrice(shipping)
                    )}
                  </span>
                </div>
                {couponDiscount > 0 && (
                  <div className="flex justify-between text-emerald-600 font-bold">
                    <span>Coupon Discount</span>
                    <span>-{formatPrice(couponDiscount)}</span>
                  </div>
                )}
                <Separator className="my-2 bg-slate-100" />
                <div className="flex justify-between items-baseline pt-1">
                  <span className="text-sm font-extrabold text-slate-900">Total Payable</span>
                  <span className="text-2xl font-black bg-gradient-to-r from-purple-700 via-indigo-600 to-violet-800 bg-clip-text text-transparent">
                    {formatPrice(total)}
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 font-medium text-right">VAT included where applicable</p>
              </div>

              {/* Terms Agreement Checkbox */}
              <div className="pt-2">
                <div className="flex items-start gap-2.5">
                  <Checkbox
                    id="terms"
                    checked={agreeTerms}
                    onCheckedChange={(checked) => setAgreeTerms(!!checked)}
                    className="mt-0.5 rounded border-purple-300 data-[state=checked]:bg-gradient-to-r data-[state=checked]:from-purple-600 data-[state=checked]:to-indigo-600 data-[state=checked]:border-purple-600"
                  />
                  <Label htmlFor="terms" className="text-[11px] text-slate-700 font-medium leading-snug cursor-pointer">
                    I agree to the website{' '}
                    <Link href="/terms-and-conditions" target="_blank" className="text-purple-600 font-bold underline hover:text-purple-700">
                      Terms &amp; Conditions
                    </Link>{' '}
                    and{' '}
                    <Link href="/return-and-refund-policy" target="_blank" className="text-purple-600 font-bold underline hover:text-purple-700">
                      Return Policy
                    </Link>.
                  </Label>
                </div>
              </div>
            </CardContent>

            <CardFooter className="bg-gradient-to-b from-purple-50/30 to-indigo-50/50 border-t border-purple-100/80 p-4 sm:p-5 flex-col gap-3">
              <Button
                size="lg"
                className="w-full font-black text-sm shadow-md hover:shadow-lg transition-all h-12 rounded-xl bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-700 hover:from-purple-700 hover:via-indigo-700 hover:to-purple-800 text-white"
                onClick={handlePlaceOrder}
                disabled={isLoading || !agreeTerms}
              >
                {isLoading ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-white" />
                ) : (
                  <Lock className="mr-2 h-4 w-4 text-purple-200" />
                )}
                Place Order • {formatPrice(total)}
              </Button>

              <div className="flex items-center justify-center gap-3 text-[11px] text-slate-600 font-medium pt-1 flex-wrap">
                <span className="flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> 100% Secure
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <Truck className="h-3.5 w-3.5 text-purple-600" /> Fast Delivery
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <RotateCcw className="h-3.5 w-3.5 text-emerald-600" /> 7-Day Return
                </span>
              </div>
            </CardFooter>
          </Card>

          {/* Reassurance Guarantee Box */}
          <div className="rounded-2xl border border-purple-100 bg-gradient-to-br from-purple-50/40 via-white to-indigo-50/30 p-4 space-y-2.5 shadow-2xs">
            <h5 className="font-extrabold text-xs flex items-center gap-1.5 bg-gradient-to-r from-purple-900 to-indigo-900 bg-clip-text text-transparent border-b border-purple-100 pb-1.5">
              <Sparkles className="h-3.5 w-3.5 text-purple-600" /> Buyer Protection Guarantee
            </h5>
            <ul className="text-[11px] text-slate-700 space-y-1.5 leading-relaxed font-medium">
              <li className="flex items-start gap-1.5">
                <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>100% Genuine, Brand New gadgets and accessories.</span>
              </li>
              <li className="flex items-start gap-1.5">
                <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>Doorstep delivery across all 64 districts of Bangladesh.</span>
              </li>
              <li className="flex items-start gap-1.5">
                <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>Dedicated customer helpline: <strong className="text-purple-900 font-extrabold">09677460460</strong></span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
