"use client";

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import type { Order, User as Customer, BkashSettings, SSLCommerzSettings, CODSettings, StripeSettings, PayPalSettings } from '@/lib/placeholder-data';
import { useState, useEffect } from 'react';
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
  Sparkles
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
import { db } from '@/lib/db';
import { useToast } from '@/hooks/use-toast';
import { doc, setDoc, collection, getDoc, onSnapshot } from '@/lib/db';
import { cn } from '@/lib/utils';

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

  const shipping = shippingCost;
  const total = Math.max(0, subtotal + shipping - couponDiscount);
  const totalItemsCount = cart.reduce((sum, item) => sum + item.quantity, 0);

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

            setShippingAddress(prev => ({
              ...prev,
              firstName: shipData.firstName || rootFirst || prev.firstName,
              lastName: shipData.lastName || rootLast || prev.lastName,
              phone: shipData.mobileNumber || data.mobileNumber || prev.phone,
              address: shipData.street || prev.address,
              city: shipData.city || prev.city,
              state: shipData.state || prev.state || "Dhaka",
              zipCode: shipData.zipCode || prev.zipCode,
              country: shipData.country || "Bangladesh"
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
  }, [router]);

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

  const handleApplyCoupon = () => {
    if (!couponCode.trim()) {
      toast({
        title: "Coupon code required",
        description: "Please enter a valid coupon or promo code.",
      });
      return;
    }
    toast({
      title: "Coupon not found",
      description: `Promo code "${couponCode.trim().toUpperCase()}" is currently invalid or expired.`,
      variant: "destructive",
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

    if (!shippingAddress.phone.trim()) {
      toast({
        variant: 'destructive',
        title: 'Mobile Number Required',
        description: 'Please provide a contact phone number for delivery confirmation.',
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

    // Sync updated info to customer profile
    const customerRef = doc(db, 'customers', user.uid);
    setDoc(customerRef, {
      name: `${shippingAddress.firstName} ${shippingAddress.lastName}`.trim(),
      mobileNumber: shippingAddress.phone,
      shippingAddress: {
        firstName: shippingAddress.firstName,
        lastName: shippingAddress.lastName,
        mobileNumber: shippingAddress.phone,
        street: shippingAddress.address,
        city: shippingAddress.city,
        state: shippingAddress.state,
        zipCode: shippingAddress.zipCode,
        country: shippingAddress.country
      }
    }, { merge: true }).catch(err => console.error("Failed to sync profile from checkout:", err));

    if (paymentMethod === 'bkash') {
      await handleBkashPayment();
    } else if (paymentMethod === 'sslcommerz') {
      await handleSSLCommerzPayment();
    } else if (paymentMethod === 'cod') {
      await handleCODPayment();
    } else if (paymentMethod === 'stripe') {
      await handleStripePayment();
    } else if (paymentMethod === 'paypal') {
      await handlePayPalPayment();
    } else {
      await handleCODPayment();
    }
  };

  const handleSSLCommerzPayment = async () => {
    setIsLoading(true);
    try {
      const orderId = doc(collection(db, 'orders')).id;
      const orderNumber = `ORD-${Math.floor(100000 + Math.random() * 900000)}`;

      const customerData = {
        name: `${shippingAddress.firstName} ${shippingAddress.lastName}`.trim(),
        email: user?.email || '',
        phone: shippingAddress.phone || 'N/A',
        uid: user?.uid,
      };

      const pendingOrder = {
        orderId,
        orderNumber,
        customerData,
        shippingAddress,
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
          shippingAddress,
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

  const handleBkashPayment = async () => {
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

      sessionStorage.setItem('pendingOrder', JSON.stringify({
        orderId,
        orderNumber,
        customerData,
        shippingAddress,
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

  const handleCODPayment = async () => {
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
        shippingAddress: {
          street: shippingAddress.address,
          city: shippingAddress.city,
          state: shippingAddress.state || 'Dhaka',
          zipCode: shippingAddress.zipCode,
          country: shippingAddress.country || 'Bangladesh',
          phone: shippingAddress.phone || 'N/A',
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
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-6 md:py-10 max-w-7xl">
      {/* 3-Step Checkout Progress Header */}
      <div className="mb-8 md:mb-10">
        <div className="flex items-center justify-center max-w-xl mx-auto px-2">
          {/* Step 1: Cart */}
          <Link href="/cart" className="flex items-center gap-2 text-emerald-600 dark:text-emerald-500 font-bold text-xs sm:text-sm hover:underline">
            <span className="flex items-center justify-center w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 text-xs font-bold shadow-xs">
              <Check className="h-4 w-4" />
            </span>
            <span>Shopping Cart</span>
          </Link>

          <div className="flex-1 mx-3 sm:mx-4 h-0.5 bg-emerald-500/40" />

          {/* Step 2: Checkout */}
          <div className="flex items-center gap-2 text-primary font-bold text-xs sm:text-sm">
            <span className="flex items-center justify-center w-7 h-7 rounded-full bg-primary text-primary-foreground text-xs font-bold shadow-xs">
              2
            </span>
            <span className="hidden sm:inline">Checkout &amp; Details</span>
            <span className="sm:hidden">Checkout</span>
          </div>

          <div className="flex-1 mx-3 sm:mx-4 h-0.5 bg-border" />

          {/* Step 3: Complete */}
          <div className="flex items-center gap-2 text-muted-foreground text-xs sm:text-sm">
            <span className="flex items-center justify-center w-7 h-7 rounded-full bg-muted border border-border text-muted-foreground text-xs font-semibold">
              3
            </span>
            <span className="hidden sm:inline">Order Complete</span>
            <span className="sm:hidden">Done</span>
          </div>
        </div>
      </div>

      <header className="mb-6 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 border-b border-border/60 pb-4">
        <div>
          <h1 className="font-headline text-2xl md:text-3xl font-bold text-foreground">Secure Checkout</h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Review your order and enter delivery details to complete your purchase.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          <span>256-Bit SSL Encrypted</span>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Stacked Cards (lg:col-span-7 xl:col-span-8) */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-6">

          {/* Step 1: Delivery Address & Contact Card */}
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="pb-4">
              <div className="flex items-center gap-3">
                <span className="flex items-center justify-center w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-sm">
                  1
                </span>
                <div>
                  <CardTitle className="text-lg font-bold flex items-center gap-2">
                    <MapPin className="h-5 w-5 text-primary" /> Delivery Address &amp; Contact
                  </CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Enter the recipient details and destination for courier delivery.
                  </p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Names */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="first-name" className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <UserIcon className="h-3.5 w-3.5 text-muted-foreground" />
                    First Name <span className="text-destructive">*</span>
                  </Label>
                  <Input 
                    id="first-name" 
                    placeholder="e.g. Tanvir" 
                    value={shippingAddress.firstName} 
                    onChange={handleShippingChange} 
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="last-name" className="text-xs font-semibold text-foreground">
                    Last Name
                  </Label>
                  <Input 
                    id="last-name" 
                    placeholder="e.g. Ahmed" 
                    value={shippingAddress.lastName} 
                    onChange={handleShippingChange} 
                  />
                </div>
              </div>

              {/* Mobile Phone Number */}
              <div className="space-y-2">
                <Label htmlFor="phone" className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                  Mobile Phone Number <span className="text-destructive">*</span>
                </Label>
                <div className="relative flex">
                  <div className="flex items-center px-3 bg-muted border border-r-0 border-input rounded-l-md text-xs font-semibold text-foreground">
                    🇧🇩 +880
                  </div>
                  <Input 
                    id="phone" 
                    placeholder="17XXXXXXXX" 
                    className="rounded-l-none" 
                    value={shippingAddress.phone.startsWith('+880') ? shippingAddress.phone.slice(4) : (shippingAddress.phone.startsWith('880') ? shippingAddress.phone.slice(3) : (shippingAddress.phone.startsWith('0') ? shippingAddress.phone.slice(1) : shippingAddress.phone))} 
                    onChange={(e) => {
                      const raw = e.target.value.replace(/\D/g, '');
                      setShippingAddress(prev => ({ ...prev, phone: raw ? `0${raw.replace(/^0+/, '')}` : '' }));
                    }} 
                  />
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Our delivery courier will call or SMS this number prior to arrival.
                </p>
              </div>

              {/* Division & District */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="state" className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Building className="h-3.5 w-3.5 text-muted-foreground" />
                    Division <span className="text-destructive">*</span>
                  </Label>
                  <Select 
                    value={shippingAddress.state || "Dhaka"} 
                    onValueChange={(val) => setShippingAddress(prev => ({ ...prev, state: val }))}
                  >
                    <SelectTrigger id="state" className="text-xs sm:text-sm">
                      <SelectValue placeholder="Select Division" />
                    </SelectTrigger>
                    <SelectContent>
                      {BD_DIVISIONS.map(div => (
                        <SelectItem key={div.value} value={div.value}>
                          {div.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="city" className="text-xs font-semibold text-foreground">
                    District / City <span className="text-destructive">*</span>
                  </Label>
                  <Input 
                    id="city" 
                    placeholder="e.g. Dhaka, Gazipur, Chattogram" 
                    value={shippingAddress.city} 
                    onChange={handleShippingChange} 
                  />
                </div>
              </div>

              {/* Full Address */}
              <div className="space-y-2">
                <Label htmlFor="address" className="text-xs font-semibold text-foreground">
                  Full Street Address (House, Road, Area, Thana) <span className="text-destructive">*</span>
                </Label>
                <Textarea 
                  id="address" 
                  rows={2} 
                  placeholder="e.g. House 24, Road 7, Block C, Banani, Dhaka" 
                  value={shippingAddress.address} 
                  onChange={(e) => setShippingAddress(prev => ({ ...prev, address: e.target.value }))} 
                  className="resize-none"
                />
              </div>

              {/* Optional Postcode & Country */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="zip" className="text-xs font-semibold text-foreground">Postal Code (Optional)</Label>
                  <Input 
                    id="zip" 
                    placeholder="e.g. 1213" 
                    value={shippingAddress.zipCode} 
                    onChange={handleShippingChange} 
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="country" className="text-xs font-semibold text-foreground">Country</Label>
                  <Input 
                    id="country" 
                    value="Bangladesh" 
                    disabled 
                    className="bg-muted text-muted-foreground cursor-not-allowed" 
                  />
                </div>
              </div>

              {/* Order Notes / Instructions */}
              <div className="space-y-2 pt-1">
                <Label htmlFor="order-notes" className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                  Delivery Instructions / Order Notes (Optional)
                </Label>
                <Input 
                  id="order-notes" 
                  placeholder="e.g. Please call before arriving, deliver after 3:00 PM, leave at reception" 
                  value={orderNotes} 
                  onChange={(e) => setOrderNotes(e.target.value)} 
                />
              </div>
            </CardContent>
          </Card>

          {/* Step 2: Shipping Method Card */}
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="pb-4">
              <div className="flex items-center gap-3">
                <span className="flex items-center justify-center w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-sm">
                  2
                </span>
                <div>
                  <CardTitle className="text-lg font-bold flex items-center gap-2">
                    <Truck className="h-5 w-5 text-primary" /> Delivery Method
                  </CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Select your preferred courier service for this shipment.
                  </p>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {isLoadingShipping ? (
                <div className="flex justify-center py-6">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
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
                            ? "border-primary bg-primary/5 ring-2 ring-primary/20 shadow-xs"
                            : "border-border hover:border-primary/50 hover:bg-muted/40"
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <div className={cn(
                            "w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors",
                            isSelected ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40"
                          )}>
                            {isSelected && <div className="w-2 h-2 rounded-full bg-primary-foreground" />}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-semibold text-sm text-foreground">{method.title}</p>
                              {method.cost === 0 && (
                                <Badge variant="secondary" className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 text-[10px] font-bold">
                                  FREE
                                </Badge>
                              )}
                            </div>
                            {method.description && (
                              <p className="text-xs text-muted-foreground mt-0.5">{method.description}</p>
                            )}
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-sm text-foreground">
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
          <Card className="border border-border/80 shadow-xs">
            <CardHeader className="pb-4">
              <div className="flex items-center gap-3">
                <span className="flex items-center justify-center w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-sm">
                  3
                </span>
                <div>
                  <CardTitle className="text-lg font-bold flex items-center gap-2">
                    <CreditCard className="h-5 w-5 text-primary" /> Payment Method
                  </CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Select your preferred payment gateway or cash on delivery.
                  </p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Branded Payment Selector Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Cash on Delivery */}
                {codEnabled && (
                  <div
                    onClick={() => setPaymentMethod('cod')}
                    className={cn(
                      "p-4 border rounded-xl cursor-pointer transition-all flex flex-col justify-between relative",
                      paymentMethod === 'cod'
                        ? "border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 ring-2 ring-emerald-500/30 shadow-xs"
                        : "border-border hover:border-emerald-500/50 hover:bg-muted/40"
                    )}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 flex items-center justify-center font-bold text-xl shadow-xs">
                          💵
                        </div>
                        <div>
                          <h4 className="font-bold text-sm text-foreground">Cash on Delivery</h4>
                          <span className="text-[11px] text-muted-foreground">Pay at doorstep</span>
                        </div>
                      </div>
                      <div className={cn(
                        "w-4 h-4 rounded-full border-2 flex items-center justify-center mt-1",
                        paymentMethod === 'cod' ? "border-emerald-600 bg-emerald-600" : "border-muted-foreground/40"
                      )}>
                        {paymentMethod === 'cod' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-tight mt-1">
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
                        ? "border-[#E2136E] bg-pink-50/70 dark:bg-pink-950/30 ring-2 ring-pink-500/30 shadow-xs"
                        : "border-border hover:border-[#E2136E]/50 hover:bg-muted/40"
                    )}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-[#E2136E] text-white flex items-center justify-center font-black text-sm shadow-xs">
                          bK
                        </div>
                        <div>
                          <h4 className="font-bold text-sm text-foreground flex items-center gap-1.5">
                            bKash Payment
                            <Badge className="bg-[#E2136E] hover:bg-[#E2136E] text-white text-[9px] px-1.5 py-0 h-4">
                              Instant
                            </Badge>
                          </h4>
                          <span className="text-[11px] text-muted-foreground">Mobile Wallet / App</span>
                        </div>
                      </div>
                      <div className={cn(
                        "w-4 h-4 rounded-full border-2 flex items-center justify-center mt-1",
                        paymentMethod === 'bkash' ? "border-[#E2136E] bg-[#E2136E]" : "border-muted-foreground/40"
                      )}>
                        {paymentMethod === 'bkash' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-tight mt-1">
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
                        ? "border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 ring-2 ring-blue-500/30 shadow-xs"
                        : "border-border hover:border-blue-500/50 hover:bg-muted/40"
                    )}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-blue-600 text-white flex items-center justify-center font-black text-xs shadow-xs">
                          SSL
                        </div>
                        <div>
                          <h4 className="font-bold text-sm text-foreground flex items-center gap-1.5">
                            SSLCommerz
                            <Badge className="bg-blue-600 hover:bg-blue-600 text-white text-[9px] px-1.5 py-0 h-4">
                              Cards / MFS
                            </Badge>
                          </h4>
                          <span className="text-[11px] text-muted-foreground">Cards, Nagad, Internet Banking</span>
                        </div>
                      </div>
                      <div className={cn(
                        "w-4 h-4 rounded-full border-2 flex items-center justify-center mt-1",
                        paymentMethod === 'sslcommerz' ? "border-blue-600 bg-blue-600" : "border-muted-foreground/40"
                      )}>
                        {paymentMethod === 'sslcommerz' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-tight mt-1">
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
                        ? "border-purple-600 bg-purple-50/70 dark:bg-purple-950/30 ring-2 ring-purple-500/30 shadow-xs"
                        : "border-border hover:border-purple-500/50 hover:bg-muted/40"
                    )}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-purple-600 text-white flex items-center justify-center font-black text-sm shadow-xs">
                          S
                        </div>
                        <div>
                          <h4 className="font-bold text-sm text-foreground">Stripe</h4>
                          <span className="text-[11px] text-muted-foreground">Credit / Debit Card</span>
                        </div>
                      </div>
                      <div className={cn(
                        "w-4 h-4 rounded-full border-2 flex items-center justify-center mt-1",
                        paymentMethod === 'stripe' ? "border-purple-600 bg-purple-600" : "border-muted-foreground/40"
                      )}>
                        {paymentMethod === 'stripe' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-tight mt-1">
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
                        ? "border-blue-500 bg-blue-50/70 dark:bg-blue-950/30 ring-2 ring-blue-500/30 shadow-xs"
                        : "border-border hover:border-blue-500/50 hover:bg-muted/40"
                    )}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-blue-500 text-white flex items-center justify-center font-black text-sm shadow-xs">
                          P
                        </div>
                        <div>
                          <h4 className="font-bold text-sm text-foreground">PayPal</h4>
                          <span className="text-[11px] text-muted-foreground">PayPal Account / Wallet</span>
                        </div>
                      </div>
                      <div className={cn(
                        "w-4 h-4 rounded-full border-2 flex items-center justify-center mt-1",
                        paymentMethod === 'paypal' ? "border-blue-500 bg-blue-500" : "border-muted-foreground/40"
                      )}>
                        {paymentMethod === 'paypal' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-tight mt-1">
                      Pay securely with your international PayPal account.
                    </p>
                  </div>
                )}
              </div>

              {/* Informational Guidance Callout */}
              {paymentMethod === 'bkash' && (
                <div className="p-4 bg-pink-50/80 dark:bg-pink-950/30 rounded-xl border border-pink-200 dark:border-pink-900/60 flex items-start gap-3 text-xs text-foreground">
                  <div className="w-2.5 h-2.5 rounded-full bg-[#E2136E] mt-1 shrink-0" />
                  <p className="leading-relaxed">
                    After clicking <strong>Place Order</strong>, you will be redirected to the secure bKash payment portal to authorize payment with your PIN and OTP.
                  </p>
                </div>
              )}
              {paymentMethod === 'sslcommerz' && (
                <div className="p-4 bg-blue-50/80 dark:bg-blue-950/30 rounded-xl border border-blue-200 dark:border-blue-900/60 flex items-start gap-3 text-xs text-foreground">
                  <div className="w-2.5 h-2.5 rounded-full bg-blue-600 mt-1 shrink-0" />
                  <p className="leading-relaxed">
                    You will be redirected to the SSLCommerz gateway to pay with debit/credit cards (Visa, MasterCard, Amex) or mobile banking (Nagad, Upay, Rocket).
                  </p>
                </div>
              )}
              {paymentMethod === 'cod' && (
                <div className="p-4 bg-emerald-50/80 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-900/60 flex items-start gap-3 text-xs text-foreground">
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
          <Card className="border border-border/80 shadow-md overflow-hidden">
            <CardHeader className="bg-muted/40 pb-3 border-b border-border/60">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <Package className="h-4 w-4 text-primary" /> Order Summary
                </CardTitle>
                <Badge variant="outline" className="font-semibold text-xs bg-background">
                  {totalItemsCount} {totalItemsCount === 1 ? 'item' : 'items'}
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="pt-4 space-y-4">
              {/* Itemized Mini List with Images */}
              <div className="max-h-64 overflow-y-auto space-y-3 pr-1 divide-y divide-border/40">
                {cart.map(item => (
                  <div key={item.id} className="pt-3 first:pt-0 flex items-center gap-3">
                    <div className="relative w-12 h-12 rounded-lg bg-muted/60 border border-border/60 shrink-0 overflow-hidden flex items-center justify-center p-1">
                      <Image
                        src={item.images?.[0] || 'https://placehold.co/100x100.png?text=Item'}
                        alt={item.name}
                        width={48}
                        height={48}
                        className="object-contain w-full h-full"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h5 className="text-xs font-semibold text-foreground truncate" title={item.name}>
                        {item.name}
                      </h5>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Qty: <span className="font-medium text-foreground">{item.quantity}</span> × {formatPrice(item.price)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-xs font-bold text-foreground">
                        {formatPrice(item.price * item.quantity)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <Separator />

              {/* Promo Code Input */}
              <div className="flex gap-2">
                <Input
                  placeholder="Promo or Voucher Code"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  className="text-xs h-9"
                />
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 px-3 text-xs shrink-0 font-semibold"
                  onClick={handleApplyCoupon}
                >
                  Apply
                </Button>
              </div>

              <Separator />

              {/* Financial Calculation */}
              <div className="space-y-2 text-xs">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span className="font-semibold text-foreground">{formatPrice(subtotal)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>Estimated Delivery</span>
                  <span className="font-semibold text-foreground">
                    {shipping === 0 ? (
                      <span className="text-emerald-600 font-bold">FREE</span>
                    ) : (
                      formatPrice(shipping)
                    )}
                  </span>
                </div>
                {couponDiscount > 0 && (
                  <div className="flex justify-between text-emerald-600 font-semibold">
                    <span>Coupon Discount</span>
                    <span>-{formatPrice(couponDiscount)}</span>
                  </div>
                )}
                <Separator className="my-2" />
                <div className="flex justify-between items-baseline pt-1">
                  <span className="text-sm font-bold text-foreground">Total Payable</span>
                  <span className="text-xl font-black text-primary">{formatPrice(total)}</span>
                </div>
                <p className="text-[10px] text-muted-foreground text-right">VAT included where applicable</p>
              </div>

              {/* Terms Agreement Checkbox */}
              <div className="pt-2">
                <div className="flex items-start gap-2.5">
                  <Checkbox
                    id="terms"
                    checked={agreeTerms}
                    onCheckedChange={(checked) => setAgreeTerms(!!checked)}
                    className="mt-0.5"
                  />
                  <Label htmlFor="terms" className="text-[11px] text-muted-foreground leading-snug cursor-pointer">
                    I agree to the website{' '}
                    <Link href="/terms-and-conditions" target="_blank" className="text-primary underline hover:text-primary/80 font-medium">
                      Terms &amp; Conditions
                    </Link>{' '}
                    and{' '}
                    <Link href="/return-and-refund-policy" target="_blank" className="text-primary underline hover:text-primary/80 font-medium">
                      Return Policy
                    </Link>.
                  </Label>
                </div>
              </div>
            </CardContent>

            <CardFooter className="bg-muted/20 border-t border-border/60 pt-4 flex-col gap-3">
              <Button
                size="lg"
                className="w-full font-bold text-sm shadow-md h-12"
                onClick={handlePlaceOrder}
                disabled={isLoading || !agreeTerms}
              >
                {isLoading ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Lock className="mr-2 h-4 w-4" />
                )}
                Place Order • {formatPrice(total)}
              </Button>

              <div className="flex items-center justify-center gap-3 text-[11px] text-muted-foreground pt-1 flex-wrap">
                <span className="flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> 100% Secure
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <Truck className="h-3.5 w-3.5 text-primary" /> Fast Delivery
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <RotateCcw className="h-3.5 w-3.5 text-emerald-600" /> 7-Day Return
                </span>
              </div>
            </CardFooter>
          </Card>

          {/* Reassurance Guarantee Box */}
          <div className="rounded-xl border border-border/80 bg-card p-4 space-y-2.5 shadow-xs">
            <h5 className="font-semibold text-xs flex items-center gap-1.5 text-foreground">
              <Sparkles className="h-3.5 w-3.5 text-primary" /> Buyer Protection Guarantee
            </h5>
            <ul className="text-[11px] text-muted-foreground space-y-1.5 leading-relaxed">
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
                <span>Dedicated customer helpline: <strong>09677460460</strong></span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
