"use client";

import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { type Order } from '@/lib/placeholder-data';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { 
    Check, 
    CheckCircle2, 
    Copy, 
    CheckCheck, 
    Printer, 
    Truck, 
    CreditCard, 
    MapPin, 
    Phone, 
    Mail, 
    Calendar, 
    ShoppingBag, 
    PackageCheck, 
    ShieldCheck, 
    Headphones, 
    Sparkles, 
    Clock,
    Home,
    Loader2,
    ArrowRight
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { doc, getDoc, db } from '@/lib/db';
import { useCurrency } from '@/hooks/use-currency';
import { useAuth } from '@/hooks/use-auth';
import { getOrderTransactionId } from '@/lib/trx-id';
import { trackPurchase, trackThankYouPage } from '@/lib/tracking';

export function ThankYouClientPage() {
    const searchParams = useSearchParams();
    const orderId = searchParams.get('orderId');
    const { isLoading: authLoading } = useAuth();
    const [order, setOrder] = useState<Order | null | undefined>(undefined);
    const [isLoading, setIsLoading] = useState(true);
    const [copied, setCopied] = useState(false);
    const [copiedTrx, setCopiedTrx] = useState(false);
    const [storeContact, setStoreContact] = useState<{ phone: string; email: string }>({ phone: '', email: '' });
    const { formatPrice } = useCurrency();

    useEffect(() => {
        if (authLoading) return;
        if (!orderId) {
            setOrder(null);
            setIsLoading(false);
            return;
        }

        const fetchOrder = async () => {
            setIsLoading(true);
            try {
                const [orderSnap, generalSnap, homepageSnap] = await Promise.all([
                    getDoc(doc(db, 'orders', orderId)),
                    getDoc(doc(db, 'settings', 'general')),
                    getDoc(doc(db, 'public_content', 'homepage')),
                ]);
                if (orderSnap.exists()) {
                    const loadedOrder = { id: orderSnap.id, ...orderSnap.data() } as Order;
                    setOrder(loadedOrder);
                    trackPurchase(loadedOrder);
                    trackThankYouPage(loadedOrder);
                } else {
                    setOrder(null);
                }

                const general = generalSnap?.exists() ? generalSnap.data() : {};
                const footerContact = homepageSnap?.exists() ? homepageSnap.data()?.footer?.contact || {} : {};
                setStoreContact({
                    phone: general.phone || footerContact.phone || '',
                    email: general.contactNotificationEmail || general.email || footerContact.email || '',
                });
            } catch (error) {
                console.error("Error fetching order:", error);
                setOrder(null);
            } finally {
                setIsLoading(false);
            }
        };

        fetchOrder();
    }, [orderId, authLoading]);

    const handleCopyOrderId = (idToCopy: string) => {
        if (!idToCopy) return;
        navigator.clipboard.writeText(idToCopy).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
        }).catch(() => {
            // Fallback
            setCopied(true);
            setTimeout(() => setCopied(false), 2500);
        });
    };

    const handleCopyTrxId = (trx: string) => {
        if (!trx) return;
        navigator.clipboard.writeText(trx).then(() => {
            setCopiedTrx(true);
            setTimeout(() => setCopiedTrx(false), 2500);
        }).catch(() => {
            setCopiedTrx(true);
            setTimeout(() => setCopiedTrx(false), 2500);
        });
    };

    const handlePrint = () => {
        if (typeof window !== 'undefined') {
            window.open(`/invoice/${order?.id || displayOrderNumber}`, '_blank');
        }
    };

    if (isLoading) {
        return (
            <div className="container mx-auto px-4 py-16 flex flex-col justify-center items-center min-h-[60vh] gap-3">
                <Loader2 className="h-10 w-10 animate-spin text-purple-600" />
                <p className="text-sm font-semibold text-slate-600">Retrieving your order details...</p>
            </div>
        );
    }
    
    if (order === undefined) {
        return (
            <div className="container mx-auto px-4 py-12 max-w-4xl">
                <Card className="rounded-2xl border-slate-200">
                    <CardHeader className="space-y-3">
                        <Skeleton className="h-8 w-2/3" />
                        <Skeleton className="h-4 w-1/3" />
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <Skeleton className="h-32 w-full rounded-xl" />
                        <Skeleton className="h-48 w-full rounded-xl" />
                    </CardContent>
                </Card>
            </div>
        );
    }

    if (!order) {
        return (
            <div className="container mx-auto px-4 py-16 text-center max-w-lg">
                <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto mb-4">
                    <PackageCheck className="h-8 w-8" />
                </div>
                <h1 className="text-2xl font-black text-slate-900 tracking-tight">Order Not Found</h1>
                <p className="text-sm text-slate-600 mt-2">
                    We could not locate this order. Please verify your order number or check your order history in your account.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                    <Button asChild variant="outline" className="rounded-xl font-bold">
                        <Link href="/account/orders">
                            View My Orders
                        </Link>
                    </Button>
                    <Button asChild className="rounded-xl font-bold bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white shadow-md">
                        <Link href="/">
                            <Home className="mr-2 h-4 w-4" /> Go to Homepage
                        </Link>
                    </Button>
                </div>
            </div>
        );
    }

    const subtotal = order.items && order.items.length > 0
        ? order.items.reduce((sum, item) => sum + (item.price || 0) * (item.quantity || 1), 0)
        : order.total;
    const shipping = order.shippingMethod?.cost ?? Math.max(0, order.total - subtotal);
    const displayOrderNumber = order.orderNumber || order.id;

    // Format payment method title
    const formatPaymentMethodName = (method?: string) => {
        switch ((method || '').toLowerCase()) {
            case 'cod':
                return 'Cash on Delivery (COD)';
            case 'bkash':
                return 'bKash Online Payment';
            case 'sslcommerz':
                return 'SSLCommerz (Card / MFS / Net Banking)';
            case 'stripe':
                return 'Credit / Debit Card (Stripe)';
            case 'paypal':
                return 'PayPal';
            default:
                return method ? method.toUpperCase() : 'Cash on Delivery';
        }
    };

    return (
        <div className="container mx-auto px-4 py-6 md:py-10 max-w-5xl print:p-0 print:max-w-full">
            {/* 3-Step Checkout Progress Header (Step 3: Complete) */}
            <div className="mb-8 md:mb-10 print:hidden">
                <div className="flex items-center justify-center max-w-xl mx-auto px-2">
                    {/* Step 1: Cart */}
                    <Link href="/cart" className="flex items-center gap-2 group text-xs sm:text-sm font-bold">
                        <span className="flex items-center justify-center w-7 h-7 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white text-xs font-black shadow-xs">
                            <Check className="h-4 w-4" />
                        </span>
                        <span className="text-emerald-700 group-hover:underline">Shopping Cart</span>
                    </Link>

                    <div className="flex-1 mx-3 sm:mx-4 h-0.5 bg-gradient-to-r from-emerald-400 to-emerald-500" />

                    {/* Step 2: Checkout */}
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-bold">
                        <span className="flex items-center justify-center w-7 h-7 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white text-xs font-black shadow-xs">
                            <Check className="h-4 w-4" />
                        </span>
                        <span className="text-emerald-700 hidden sm:inline">Checkout &amp; Details</span>
                        <span className="text-emerald-700 sm:hidden">Checkout</span>
                    </div>

                    <div className="flex-1 mx-3 sm:mx-4 h-0.5 bg-gradient-to-r from-emerald-500 via-indigo-500 to-purple-600" />

                    {/* Step 3: Complete (Active Celebration) */}
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold">
                        <span className="flex items-center justify-center w-7 h-7 rounded-full bg-gradient-to-r from-purple-600 via-indigo-600 to-violet-600 text-white text-xs font-black shadow-sm ring-2 ring-purple-300">
                            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                        </span>
                        <span className="bg-gradient-to-r from-purple-700 via-indigo-700 to-violet-800 bg-clip-text text-transparent hidden sm:inline">
                            Order Complete
                        </span>
                        <span className="bg-gradient-to-r from-purple-700 via-indigo-700 to-violet-800 bg-clip-text text-transparent sm:hidden">
                            Complete
                        </span>
                    </div>
                </div>
            </div>

            {/* Main Receipt / Thank You Card */}
            <div className="space-y-6">
                {/* Hero Confirmation Card */}
                <Card className="border-purple-200/80 shadow-md bg-gradient-to-b from-purple-50/50 via-white to-white overflow-hidden rounded-2xl print:border-none print:shadow-none print:bg-white">
                    <CardHeader className="text-center pt-8 pb-6 px-4 sm:px-6 relative">
                        {/* Decorative background glow */}
                        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-72 h-32 bg-purple-200/40 blur-3xl -z-10 rounded-full pointer-events-none" />

                        {/* Celebration Icon */}
                        <div className="mx-auto mb-4 flex items-center justify-center">
                            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-tr from-emerald-500 to-teal-400 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25 ring-8 ring-emerald-50">
                                <CheckCircle2 className="h-10 w-10 sm:h-12 sm:w-12 text-white stroke-[2.2]" />
                            </div>
                        </div>

                        <Badge className="mx-auto mb-2 bg-emerald-100 text-emerald-800 border-emerald-300 px-3 py-1 font-bold text-xs uppercase tracking-wider">
                            Order Placed Successfully
                        </Badge>

                        <CardTitle className="text-2xl sm:text-3xl md:text-4xl font-black tracking-tight text-slate-900 font-headline">
                            Thank You For Your Order!
                        </CardTitle>
                        
                        <CardDescription className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto mt-2 leading-relaxed font-medium">
                            We have received your order and our fulfillment team has started processing it. A confirmation notification has been recorded for your account.
                        </CardDescription>

                        {/* Copyable Order ID Pill */}
                        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
                            <div className="inline-flex items-center gap-2 bg-slate-100/90 hover:bg-slate-200/80 border border-slate-300/80 rounded-xl px-3.5 py-2 transition-all">
                                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Order ID:</span>
                                <span className="text-sm sm:text-base font-extrabold text-slate-900 tracking-wide font-mono">
                                    #{displayOrderNumber}
                                </span>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => handleCopyOrderId(displayOrderNumber)}
                                    className="h-7 px-2 text-slate-600 hover:text-purple-700 hover:bg-purple-100/60 rounded-lg ml-1"
                                    title="Copy Order ID"
                                >
                                    {copied ? (
                                        <span className="flex items-center gap-1 text-emerald-600 text-xs font-bold">
                                            <CheckCheck className="h-3.5 w-3.5" /> Copied
                                        </span>
                                    ) : (
                                        <span className="flex items-center gap-1 text-xs font-semibold">
                                            <Copy className="h-3.5 w-3.5" /> Copy
                                        </span>
                                    )}
                                </Button>
                            </div>

                            <div className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-600">
                                <Calendar className="h-3.5 w-3.5 text-purple-600" />
                                <span>{order.date ? new Date(order.date).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Today'}</span>
                            </div>

                            <div className="inline-flex items-center gap-1.5 bg-purple-50 border border-purple-200 rounded-xl px-3 py-2 text-xs font-bold text-purple-700">
                                <Clock className="h-3.5 w-3.5 text-purple-600" />
                                <span>Status: {order.status || 'Processing'}</span>
                            </div>
                        </div>
                    </CardHeader>

                    <CardContent className="px-4 sm:px-8 pb-8 space-y-6">
                        {/* 2-Column Summary Cards: Delivery Details & Payment Information */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {/* Card 1: Delivery Address */}
                            <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-3">
                                <div className="flex items-center gap-2 text-slate-900 font-bold text-sm border-b border-slate-100 pb-2.5">
                                    <MapPin className="h-4 w-4 text-purple-600" />
                                    <span>Delivery Destination</span>
                                </div>

                                <div className="space-y-1.5 text-xs sm:text-sm">
                                    <p className="font-extrabold text-slate-900 text-sm">
                                        {order.shippingAddress?.firstName || order.shippingAddress?.lastName 
                                            ? `${order.shippingAddress.firstName || ''} ${order.shippingAddress.lastName || ''}`.trim()
                                            : (order.customerName || 'Customer')}
                                    </p>
                                    
                                    {(order.shippingAddress?.phone || order.customerEmail) && (
                                        <p className="text-slate-600 flex items-center gap-1.5 font-medium">
                                            <Phone className="h-3.5 w-3.5 text-purple-600 shrink-0" />
                                            <span>{order.shippingAddress?.phone || 'Phone provided at checkout'}</span>
                                        </p>
                                    )}

                                    <p className="text-slate-700 font-medium leading-relaxed pt-1">
                                        {order.shippingAddress?.street && `${order.shippingAddress.street}, `}
                                        {order.shippingAddress?.city && `${order.shippingAddress.city}, `}
                                        {order.shippingAddress?.state && `${order.shippingAddress.state} `}
                                        {order.shippingAddress?.zipCode && `- ${order.shippingAddress.zipCode}, `}
                                        {order.shippingAddress?.country || 'Bangladesh'}
                                    </p>

                                    <div className="mt-3 pt-2 border-t border-dashed border-slate-200 flex items-center justify-between text-xs">
                                        <span className="text-slate-500 font-medium flex items-center gap-1">
                                            <Truck className="h-3.5 w-3.5 text-indigo-600" /> Courier Service:
                                        </span>
                                        <span className="font-bold text-slate-800">
                                            {order.shippingMethod?.title || 'Standard Express Delivery'}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* Card 2: Payment & Order State */}
                            <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-3">
                                <div className="flex items-center gap-2 text-slate-900 font-bold text-sm border-b border-slate-100 pb-2.5">
                                    <CreditCard className="h-4 w-4 text-purple-600" />
                                    <span>Payment Summary</span>
                                </div>

                                <div className="space-y-2.5 text-xs sm:text-sm">
                                    <div className="flex items-center justify-between">
                                        <span className="text-slate-500 font-medium">Payment Method:</span>
                                        <Badge variant="outline" className="font-bold text-xs bg-slate-50 text-slate-800 border-slate-300">
                                            {formatPaymentMethodName(order.paymentMethod)}
                                        </Badge>
                                    </div>

                                    <div className="flex items-center justify-between">
                                        <span className="text-slate-500 font-medium">Payment Status:</span>
                                        <Badge className={`font-bold text-xs ${
                                            order.paymentStatus === 'completed' || (order.paymentStatus as any) === 'Paid'
                                                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                                : 'bg-amber-100 text-amber-800 border-amber-300'
                                        }`}>
                                            {order.paymentStatus === 'completed' || (order.paymentStatus as any) === 'Paid'
                                                ? 'Completed / Paid'
                                                : order.paymentStatus === 'pending'
                                                    ? (order.paymentMethod === 'cod' ? 'Pay on Delivery' : 'Pending Verification')
                                                    : (order.paymentStatus || (order.paymentMethod === 'cod' ? 'Pay on Delivery' : 'Processing'))}
                                        </Badge>
                                    </div>

                                    {(() => {
                                        const trxId = getOrderTransactionId(order);
                                        return trxId ? (
                                            <div className="flex items-center justify-between">
                                                <span className="text-slate-500 font-medium">Trx ID:</span>
                                                <div className="flex items-center gap-1.5">
                                                    <span className="font-mono text-xs font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                                                        {trxId}
                                                    </span>
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="ghost"
                                                        onClick={() => handleCopyTrxId(trxId)}
                                                        className="h-6 w-6 p-0 text-slate-500 hover:text-purple-700"
                                                        title="Copy Trx ID"
                                                    >
                                                        {copiedTrx ? <CheckCheck className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                                                    </Button>
                                                </div>
                                            </div>
                                        ) : null;
                                    })()}

                                    <div className="mt-3 pt-2 border-t border-dashed border-slate-200">
                                        <p className="text-[11px] text-slate-500 leading-relaxed">
                                            {order.paymentMethod === 'cod' 
                                                ? '💵 Please keep exact cash ready when the delivery representative arrives.'
                                                : '🔒 Digital payment recorded securely. An official digital receipt is generated.'}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Ordered Items Section */}
                        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
                            <div className="bg-slate-50/90 px-4 sm:px-5 py-3 border-b border-slate-200 flex items-center justify-between">
                                <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                                    <PackageCheck className="h-4 w-4 text-purple-600" />
                                    <span>Ordered Products ({order.items?.length || 0})</span>
                                </h3>
                                <span className="text-xs font-semibold text-slate-500 hidden sm:inline">
                                    All prices in BDT (৳)
                                </span>
                            </div>

                            <div className="p-4 sm:p-5 divide-y divide-slate-100">
                                {order.items && order.items.length > 0 ? (
                                    order.items.map((item, index) => (
                                        <div key={index} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                                                <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-xl border border-slate-200 overflow-hidden bg-slate-50 shrink-0">
                                                    {item.image ? (
                                                        <Image 
                                                            src={item.image} 
                                                            alt={item.name} 
                                                            fill 
                                                            className="object-cover" 
                                                            sizes="64px" 
                                                            unoptimized
                                                        />
                                                    ) : (
                                                        <div className="w-full h-full flex items-center justify-center text-slate-400">
                                                            <ShoppingBag className="h-6 w-6" />
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="font-bold text-slate-900 text-xs sm:text-sm truncate max-w-[220px] sm:max-w-md">
                                                        {item.name}
                                                    </p>
                                                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                                                        Qty: <span className="font-bold text-slate-800">{item.quantity}</span> × {formatPrice(item.price)}
                                                    </p>
                                                    {item.sku && (
                                                        <p className="text-[10px] text-slate-400 font-mono">
                                                            SKU: {item.sku}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="text-right shrink-0">
                                                <p className="font-extrabold text-slate-900 text-xs sm:text-sm">
                                                    {formatPrice(item.price * item.quantity)}
                                                </p>
                                            </div>
                                        </div>
                                    ))
                                ) : (
                                    <div className="py-4 text-center text-xs text-slate-500 font-medium">
                                        No item details found for this order.
                                    </div>
                                )}
                            </div>

                            {/* Financial Summary */}
                            <div className="bg-slate-50/70 p-4 sm:p-5 border-t border-slate-200 space-y-2.5">
                                <div className="flex justify-between text-xs sm:text-sm text-slate-600 font-medium">
                                    <span>Subtotal</span>
                                    <span className="font-bold text-slate-900">{formatPrice(subtotal)}</span>
                                </div>
                                <div className="flex justify-between text-xs sm:text-sm text-slate-600 font-medium">
                                    <span>Shipping &amp; Handling</span>
                                    <span className="font-bold text-slate-900">
                                        {shipping === 0 ? 'Free' : formatPrice(shipping)}
                                    </span>
                                </div>
                                {Number(order.taxAmount || 0) > 0 && (
                                    <div className="flex justify-between text-xs sm:text-sm text-slate-600 font-medium">
                                        <span>
                                            {order.taxLabel || 'Tax'}
                                            {order.taxRate ? ` (${Number(order.taxRate.toFixed(2))}%)` : ''}
                                            {order.taxMode === 'inclusive' && (
                                                <span className="ml-1 text-[10px]">(included)</span>
                                            )}
                                        </span>
                                        <span className="font-bold text-slate-900">
                                            {formatPrice(Number(order.taxAmount))}
                                        </span>
                                    </div>
                                )}
                                <Separator className="my-2 bg-slate-200" />
                                <div className="flex justify-between text-base sm:text-lg font-black text-slate-900">
                                    <span className="bg-gradient-to-r from-purple-700 to-indigo-700 bg-clip-text text-transparent">
                                        Total Payable Amount
                                    </span>
                                    <span className="font-black text-purple-700">
                                        {formatPrice(order.total)}
                                    </span>
                                </div>
                                <p className="text-[11px] text-slate-500 text-right">
                                    {Number(order.taxAmount || 0) > 0
                                        ? order.taxMode === 'inclusive'
                                            ? 'Prices are inclusive of applicable taxes'
                                            : 'Taxes are shown separately above'
                                        : 'Inclusive of applicable VAT / Taxes'}
                                </p>
                            </div>
                        </div>

                        {/* Customer Support & Help Banner */}
                        <div className="rounded-xl border border-purple-100 bg-purple-50/50 p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 print:hidden">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-purple-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                                    <Headphones className="h-5 w-5" />
                                </div>
                                <div>
                                    <h4 className="font-extrabold text-slate-900 text-sm">Need Help with Your Order?</h4>
                                    <p className="text-xs text-slate-600">
                                        Our customer care line is open every day from 10:00 AM – 8:00 PM.
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 self-stretch sm:self-auto shrink-0">
                                {storeContact.phone && (
                                    <Button asChild size="sm" variant="outline" className="rounded-xl border-purple-200 text-purple-700 hover:bg-purple-100/60 font-bold text-xs h-9">
                                        <a href={`tel:${storeContact.phone}`} className="flex items-center gap-1.5">
                                            <Phone className="h-3.5 w-3.5" /> {storeContact.phone}
                                        </a>
                                    </Button>
                                )}
                                {storeContact.email && (
                                    <Button asChild size="sm" variant="outline" className="rounded-xl border-purple-200 text-purple-700 hover:bg-purple-100/60 font-bold text-xs h-9">
                                        <a href={`mailto:${storeContact.email}`} className="flex items-center gap-1.5">
                                            <Mail className="h-3.5 w-3.5" /> Support Mail
                                        </a>
                                    </Button>
                                )}
                            </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3 print:hidden">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={handlePrint}
                                className="w-full sm:w-auto rounded-xl font-bold border-slate-300 text-slate-700 hover:bg-slate-100 h-11 px-5"
                            >
                                <Printer className="mr-2 h-4 w-4 text-slate-600" /> Print Receipt / Invoice
                            </Button>

                            <Button
                                asChild
                                variant="outline"
                                className="w-full sm:w-auto rounded-xl font-bold border-slate-300 text-slate-700 hover:bg-slate-100 h-11 px-5"
                            >
                                <Link href={`/track-order?orderId=${displayOrderNumber}`}>
                                    <Truck className="mr-2 h-4 w-4 text-indigo-600" /> Track Order Status
                                </Link>
                            </Button>

                            <Button
                                asChild
                                className="w-full sm:w-auto rounded-xl font-extrabold bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-700 hover:from-purple-700 hover:via-indigo-700 hover:to-purple-800 text-white shadow-md shadow-purple-600/25 h-11 px-6 transition-all hover:scale-[1.01]"
                            >
                                <Link href="/">
                                    <ShoppingBag className="mr-2 h-4 w-4" /> Continue Shopping
                                </Link>
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
