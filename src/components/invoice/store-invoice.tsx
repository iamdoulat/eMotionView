"use client";

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { type Order } from '@/lib/placeholder-data';
import { type InvoiceTemplateSettings, defaultInvoiceSettings } from '@/lib/invoice-settings';
import { useCurrency } from '@/hooks/use-currency';
import QRCode from 'qrcode';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Printer, Download, MapPin, Phone, Mail, Globe, ShieldCheck } from 'lucide-react';
import { getOrderTransactionId } from '@/lib/trx-id';

interface StoreInvoiceProps {
  order: Order;
  settings?: InvoiceTemplateSettings;
  showActions?: boolean;
  previewType?: 'commercial' | 'pos';
}

export function StoreInvoice({ order, settings = defaultInvoiceSettings, showActions = true, previewType }: StoreInvoiceProps) {
  const { formatPrice } = useCurrency();
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [reviewQrDataUrl, setReviewQrDataUrl] = useState<string>('');

  const isPosOrder =
    previewType === 'pos'
      ? true
      : previewType === 'commercial'
        ? false
        : Boolean((order as any).orderSource === 'POS' || (order as any).paymentDetails?.posTerminal);
  const effectiveStyle = isPosOrder ? (settings.posTemplateStyle === 'modern' ? 'modern' : 'thermal') : settings.templateStyle;
  const displayInvoiceNumber = `${settings.invoicePrefix || 'INV-'}${order.orderNumber || order.id}`;
  const googleReviewUrl = typeof settings.googleReviewUrl === 'string' ? settings.googleReviewUrl.trim() : '';
  const googleReviewQrUrl = typeof settings.googleReviewQrUrl === 'string' ? settings.googleReviewQrUrl.trim() : '';
  const googleReviewMessage =
    typeof settings.googleReviewMessage === 'string' && settings.googleReviewMessage.trim()
      ? settings.googleReviewMessage.trim()
      : 'Loved our service? Please share your satisfaction review on Google My Business! Your feedback helps us improve our services.';
  const showGoogleReview = Boolean(settings.showGoogleReviewQr !== false && (googleReviewUrl || googleReviewQrUrl));
  const resolvedReviewQrSrc = googleReviewQrUrl || reviewQrDataUrl;
  const subtotal = order.items && order.items.length > 0
    ? order.items.reduce((sum, item) => sum + (item.price || 0) * (item.quantity || 1), 0)
    : order.total;
  const shipping = order.shippingMethod?.cost ?? Math.max(0, order.total - subtotal);
  const couponDiscount = (order as any).couponDiscount || 0;
  const taxAmount = Number(order.taxAmount || 0);
  const taxLabelText = order.taxLabel
    ? `${order.taxLabel}${order.taxRate ? ` (${Number(order.taxRate.toFixed(2))}%)` : ''}`
    : 'Tax';
  const walletUsed = Number((order as any).walletAmountUsed || order.paymentDetails?.walletAmountUsed || 0);
  const payableRemaining = Math.max(0, Math.round((Number(order.total || 0) - walletUsed) * 100) / 100);
  const trxId = getOrderTransactionId(order);

  // Generate QR code pointing to live tracking URL
  useEffect(() => {
    if (settings.showQrCode && typeof window !== 'undefined') {
      const trackingUrl = `${window.location.origin}/track-order?orderId=${encodeURIComponent(order.orderNumber || order.id)}`;
      QRCode.toDataURL(trackingUrl, { width: 120, margin: 1 })
        .then(setQrCodeDataUrl)
        .catch(console.error);
    }
  }, [settings.showQrCode, order.orderNumber, order.id]);

  // Auto-generate scannable Google Review QR if URL is set without an uploaded QR image
  useEffect(() => {
    if (!googleReviewQrUrl && googleReviewUrl && settings.showGoogleReviewQr !== false) {
      QRCode.toDataURL(googleReviewUrl, { width: 140, margin: 1 })
        .then(setReviewQrDataUrl)
        .catch(console.error);
    } else {
      setReviewQrDataUrl('');
    }
  }, [googleReviewQrUrl, googleReviewUrl, settings.showGoogleReviewQr]);

  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const formattedDate = order.date
    ? new Date(order.date).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' })
    : new Date().toLocaleDateString();

  return (
    <div className="w-full max-w-4xl mx-auto print:max-w-full print:m-0">
      {/* Top action bar (hidden on print) */}
      {showActions && (
        <div className="mb-4 flex items-center justify-between print:hidden bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 rounded-xl">
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 font-medium">
            <span className="font-bold text-slate-900 dark:text-white">
              {isPosOrder ? 'POS Invoice' : 'Commercial Invoice'}
            </span>
            <span>•</span>
            <span>{displayInvoiceNumber}</span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={handlePrint}
              className="rounded-lg h-8 text-xs font-bold gap-1.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white shadow-xs"
            >
              <Printer className="h-3.5 w-3.5" /> Print / Save PDF
            </Button>
          </div>
        </div>
      )}

      {/* Printable Invoice Container */}
      <div 
        id="store-invoice-paper"
        className={`bg-white text-slate-900 p-5 sm:p-7 rounded-2xl border border-slate-200 shadow-sm print:p-3 print:border-none print:shadow-none print:rounded-none ${
          effectiveStyle === 'thermal' ? 'max-w-lg mx-auto text-xs font-mono' : 'sm:p-10'
        }`}
        style={{
          fontFamily: effectiveStyle === 'thermal' ? 'monospace' : 'inherit',
        }}
      >
        {/* Style Variant 1: Modern (Default) */}
        {effectiveStyle === 'modern' && (
          <div className="space-y-8">
            {/* Header: Company & Invoice Identity */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 pb-6 border-b-2" style={{ borderColor: settings.accentColor }}>
              <div className="space-y-1.5">
                <div className="flex items-center gap-3">
                  {settings.storeLogoUrl ? (
                    <img 
                      src={settings.storeLogoUrl} 
                      alt={settings.storeName} 
                      className="h-10 w-auto object-contain"
                    />
                  ) : null}
                  <h1 className="text-2xl font-black tracking-tight" style={{ color: settings.accentColor }}>
                    {settings.storeName}
                  </h1>
                </div>
                {settings.taxOrBinNumber && (
                  <p className="text-xs font-semibold text-slate-500">{settings.taxOrBinNumber}</p>
                )}
                <p className="text-xs text-slate-600 max-w-sm leading-relaxed">{settings.companyAddress}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 font-medium pt-1">
                  <span>Tel: {settings.companyPhone}</span>
                  <span>Email: {settings.companyEmail}</span>
                  <span>Web: {settings.companyWebsite}</span>
                </div>
              </div>

              {/* Right: Invoice Tag, Number & Date */}
              <div className="text-left sm:text-right space-y-1.5 shrink-0">
                <span 
                  className="inline-block px-3 py-1 rounded-md text-xs font-black uppercase tracking-widest text-white shadow-xs"
                  style={{ backgroundColor: settings.accentColor }}
                >
                  {isPosOrder ? 'POS Invoice' : 'Commercial Invoice'}
                </span>
                <p className="font-mono text-base font-extrabold text-slate-900 pt-1">
                  {displayInvoiceNumber}
                </p>
                <p className="text-xs text-slate-500 font-medium">Issue Date: {formattedDate}</p>
                <p className="text-xs text-slate-500 font-medium">
                  Payment: <span className="font-bold text-slate-800 uppercase">{order.paymentMethod || 'COD'}</span> ({order.paymentStatus || 'Pending'})
                </p>
                {trxId && (
                  <p className="text-[11px] font-mono text-slate-600">
                    Trx ID: <strong className="text-slate-900 font-bold">{trxId}</strong>
                  </p>
                )}
              </div>
            </div>

            {/* Bill To & QR Code Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 p-4 rounded-xl bg-slate-50/80 border border-slate-100">
              <div className="sm:col-span-2 space-y-1 text-xs">
                <span className="font-bold uppercase tracking-wider text-slate-400 text-[10px]">Billed &amp; Shipped To:</span>
                <h3 className="font-extrabold text-sm text-slate-900">
                  {order.shippingAddress?.firstName || order.shippingAddress?.lastName
                    ? `${order.shippingAddress.firstName || ''} ${order.shippingAddress.lastName || ''}`.trim()
                    : (order.customerName || 'Customer')}
                </h3>
                {settings.showCustomerPhone && order.shippingAddress?.phone && (
                  <p className="text-slate-700 font-semibold">Phone: {order.shippingAddress.phone}</p>
                )}
                <p className="text-slate-600 leading-relaxed">
                  {order.shippingAddress?.street && `${order.shippingAddress.street}, `}
                  {order.shippingAddress?.city && `${order.shippingAddress.city}, `}
                  {order.shippingAddress?.state && `${order.shippingAddress.state} `}
                  {order.shippingAddress?.zipCode && `- ${order.shippingAddress.zipCode}, `}
                  {order.shippingAddress?.country || 'Bangladesh'}
                </p>
                <p className="text-[11px] text-slate-500 pt-1">
                  Courier: <strong>{order.shippingMethod?.title || 'Standard Delivery'}</strong>
                </p>
              </div>

              {settings.showQrCode && qrCodeDataUrl && (
                <div className="flex flex-col items-center justify-center text-center p-2 border-l border-slate-200">
                  <img src={qrCodeDataUrl} alt="Order Tracking QR" className="w-20 h-20" />
                  <span className="text-[10px] text-slate-500 font-mono mt-1">Scan to Verify</span>
                </div>
              )}
            </div>

            {/* Line Items Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b-2 border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                    <th className="py-2.5 px-2">#</th>
                    <th className="py-2.5 px-2">Description</th>
                    <th className="py-2.5 px-2 text-center">Qty</th>
                    <th className="py-2.5 px-2 text-right">Unit Price</th>
                    <th className="py-2.5 px-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {order.items && order.items.length > 0 ? (
                    order.items.map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="py-3 px-2 font-mono text-slate-400">{idx + 1}</td>
                        <td className="py-3 px-2">
                          <div className="flex items-center gap-3">
                            {settings.showProductThumbnails && item.image && (
                              <img src={item.image} alt={item.name} className="w-9 h-9 object-cover rounded border border-slate-200 shrink-0" />
                            )}
                            <div>
                              <p className="font-bold text-slate-900">{item.name}</p>
                              {item.sku && <p className="text-[10px] font-mono text-slate-400">SKU: {item.sku}</p>}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-2 text-center font-bold text-slate-800">{item.quantity}</td>
                        <td className="py-3 px-2 text-right font-medium text-slate-700">{formatPrice(item.price)}</td>
                        <td className="py-3 px-2 text-right font-bold text-slate-900">{formatPrice(item.price * item.quantity)}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-slate-400">No line items available</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Financial Calculations Grid */}
            <div className="flex justify-end pt-2">
              <div className="w-full sm:w-72 space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="font-bold text-slate-900">{formatPrice(subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Shipping &amp; Delivery</span>
                  <span className="font-bold text-slate-900">{shipping === 0 ? 'FREE' : formatPrice(shipping)}</span>
                </div>
                {couponDiscount > 0 && (
                  <div className="flex justify-between text-emerald-600 font-bold">
                    <span>Coupon Discount</span>
                    <span>-{formatPrice(couponDiscount)}</span>
                  </div>
                )}
                {taxAmount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>
                      {taxLabelText}
                      {order.taxMode === 'inclusive' && <span className="ml-1 text-[10px]">(included)</span>}
                    </span>
                    <span className="font-bold text-slate-900">{formatPrice(taxAmount)}</span>
                  </div>
                )}
                {walletUsed > 0 && (
                  <div className="flex justify-between text-emerald-600 font-bold">
                    <span>Wallet Adjusted</span>
                    <span>-{formatPrice(walletUsed)}</span>
                  </div>
                )}
                <div className="border-t-2 border-slate-900 pt-2 flex justify-between text-sm font-black text-slate-900">
                  <span>{walletUsed > 0 ? 'Remaining Payable:' : 'Total Payable:'}</span>
                  <span style={{ color: settings.accentColor }}>{formatPrice(walletUsed > 0 ? payableRemaining : order.total)}</span>
                </div>
                <p className="text-[10px] text-slate-400 text-right">All taxes and VAT included</p>
              </div>
            </div>

            {/* Google Reviews Section (Commercial Modern) */}
            {showGoogleReview && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-xl border border-amber-200 bg-amber-50/70">
                <div className="space-y-1 text-center sm:text-left">
                  <p className="text-xs font-extrabold text-amber-900 uppercase tracking-wider">
                    ★ Share Your Review on Google
                  </p>
                  <p className="text-[11px] text-amber-800/90 max-w-md leading-relaxed">
                    {googleReviewMessage}
                  </p>
                  {googleReviewUrl && (
                    <a
                      href={googleReviewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block text-[11px] font-bold text-amber-700 underline pt-0.5 break-all"
                    >
                      {googleReviewUrl}
                    </a>
                  )}
                </div>
                {resolvedReviewQrSrc && (
                  <a
                    href={googleReviewUrl || '#'}
                    target={googleReviewUrl ? '_blank' : undefined}
                    rel={googleReviewUrl ? 'noopener noreferrer' : undefined}
                    className="shrink-0 flex flex-col items-center text-center"
                  >
                    <img
                      src={resolvedReviewQrSrc}
                      alt="Google Reviews QR Code"
                      className="w-16 h-16 rounded-lg border border-amber-300 bg-white p-1 object-contain"
                    />
                    <span className="text-[9px] font-bold text-amber-800 mt-1">Scan to Review</span>
                  </a>
                )}
              </div>
            )}

            {/* Terms, Notes & Signature */}
            <div className="pt-6 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-6 items-end">
              <div className="space-y-2 text-[11px] text-slate-500 leading-relaxed">
                <p className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">Notice &amp; Warranty Policy:</p>
                <p className="whitespace-pre-line">{settings.footerNotes}</p>
                {settings.termsAndConditions && (
                  <p className="text-[10px] text-slate-400 whitespace-pre-line pt-1">{settings.termsAndConditions}</p>
                )}
              </div>

              {settings.showAuthorizedSignature && (
                <div className="flex flex-col items-center sm:items-end justify-end text-center sm:text-right pt-4 sm:pt-0">
                  <div className="w-40 border-b border-slate-400 pb-1 mb-1">
                    <span className="font-serif italic text-sm text-slate-600">{settings.storeName}</span>
                  </div>
                  <p className="text-xs font-bold text-slate-800">{settings.authorizedSignatureTitle}</p>
                  <p className="text-[10px] text-slate-400">{settings.storeName}</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Style Variant 2: Minimalist / Clean */}
        {effectiveStyle === 'minimal' && (
          <div className="space-y-6 text-slate-800">
            <div className="flex justify-between items-start pb-4 border-b border-slate-300">
              <div>
                <div className="flex items-center gap-2.5 mb-1">
                  {settings.storeLogoUrl ? (
                    <img
                      src={settings.storeLogoUrl}
                      alt={settings.storeName}
                      className="h-8 w-auto object-contain"
                    />
                  ) : null}
                  <h1 className="text-xl font-bold tracking-tight">{settings.storeName}</h1>
                </div>
                <p className="text-xs text-slate-500">{settings.companyAddress}</p>
                <p className="text-xs text-slate-500">{settings.companyPhone} • {settings.companyEmail}</p>
              </div>
              <div className="text-right">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">Invoice</h2>
                <p className="text-sm font-mono font-bold">{displayInvoiceNumber}</p>
                <p className="text-xs text-slate-500">{formattedDate}</p>
              </div>
            </div>

            <div className="text-xs grid grid-cols-2 gap-4 pb-4 border-b border-slate-200">
              <div>
                <span className="text-[10px] font-bold uppercase text-slate-400">Customer:</span>
                <p className="font-bold">{order.customerName}</p>
                <p>{order.shippingAddress?.street}</p>
                <p>{order.shippingAddress?.city}, {order.shippingAddress?.country}</p>
                <p>{order.shippingAddress?.phone}</p>
              </div>
              <div className="text-right">
                <span className="text-[10px] font-bold uppercase text-slate-400">Payment:</span>
                <p className="font-bold">{order.paymentMethod?.toUpperCase()}</p>
                <p>Status: {order.paymentStatus}</p>
                {trxId && <p className="font-mono text-[10px] text-slate-600">Trx: {trxId}</p>}
              </div>
            </div>

            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 text-left">Item</th>
                  <th className="py-2 text-center">Qty</th>
                  <th className="py-2 text-right">Price</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {order.items?.map((item, i) => (
                  <tr key={i}>
                    <td className="py-2 font-medium">{item.name}</td>
                    <td className="py-2 text-center">{item.quantity}</td>
                    <td className="py-2 text-right">{formatPrice(item.price)}</td>
                    <td className="py-2 text-right font-bold">{formatPrice(item.price * item.quantity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-end pt-2">
              <div className="w-60 space-y-1.5 text-xs text-right">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>{formatPrice(subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Shipping:</span>
                  <span>{formatPrice(shipping)}</span>
                </div>
                {couponDiscount > 0 && (
                  <div className="flex justify-between text-emerald-600 font-bold">
                    <span>Discount:</span>
                    <span>-{formatPrice(couponDiscount)}</span>
                  </div>
                )}
                {taxAmount > 0 && (
                  <div className="flex justify-between">
                    <span>
                      {taxLabelText}
                      {order.taxMode === 'inclusive' && <span className="ml-1 text-[10px]">(incl.)</span>}:
                    </span>
                    <span>{formatPrice(taxAmount)}</span>
                  </div>
                )}
                {walletUsed > 0 && (
                  <div className="flex justify-between text-emerald-600 font-bold">
                    <span>Wallet Adjusted:</span>
                    <span>-{formatPrice(walletUsed)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-sm border-t border-slate-300 pt-1">
                  <span>{walletUsed > 0 ? 'Remaining:' : 'Total:'}</span>
                  <span>{formatPrice(walletUsed > 0 ? payableRemaining : order.total)}</span>
                </div>
              </div>
            </div>

            {showGoogleReview && (
              <div className="flex items-center justify-between gap-3 p-3 rounded-lg border border-amber-200 bg-amber-50/60 text-xs">
                <div className="space-y-0.5">
                  <p className="font-bold text-amber-900">★ Rate us on Google</p>
                  <p className="text-[10px] text-amber-800">{googleReviewMessage}</p>
                </div>
                {resolvedReviewQrSrc && (
                  <a href={googleReviewUrl || '#'} target="_blank" rel="noopener noreferrer" className="shrink-0">
                    <img src={resolvedReviewQrSrc} alt="Google Reviews QR" className="w-14 h-14 bg-white border border-amber-300 rounded p-0.5 object-contain" />
                  </a>
                )}
              </div>
            )}

            <p className="text-[10px] text-slate-400 pt-4 border-t border-slate-200 text-center">
              {settings.footerNotes}
            </p>
          </div>
        )}

        {/* Style Variant 3: Classic Formal */}
        {effectiveStyle === 'classic' && (
          <div className="space-y-6 border-4 border-double border-slate-300 p-6">
            <div className="text-center space-y-1 border-b pb-4">
              {settings.storeLogoUrl ? (
                <img
                  src={settings.storeLogoUrl}
                  alt={settings.storeName}
                  className="h-10 w-auto object-contain mx-auto mb-1.5"
                />
              ) : null}
              <h1 className="text-2xl font-serif font-black tracking-wide uppercase">{settings.storeName}</h1>
              <p className="text-xs text-slate-600">{settings.companyAddress}</p>
              <p className="text-xs text-slate-500">Phone: {settings.companyPhone} | Email: {settings.companyEmail}</p>
              {settings.taxOrBinNumber && <p className="text-xs font-mono">{settings.taxOrBinNumber}</p>}
            </div>

            <div className="flex justify-between items-center bg-slate-100 p-3 rounded">
              <div>
                <p className="text-xs font-bold">INVOICE NO: {displayInvoiceNumber}</p>
                <p className="text-xs text-slate-600">DATE: {formattedDate}</p>
              </div>
              <div className="text-right">
                <p className="text-xs font-bold">ORDER STATUS: {order.status?.toUpperCase()}</p>
                <p className="text-xs text-slate-600">PAYMENT: {order.paymentMethod?.toUpperCase()}</p>
                {trxId && <p className="text-xs font-mono text-slate-700">TRX ID: {trxId}</p>}
              </div>
            </div>

            <div className="p-3 border rounded text-xs space-y-1">
              <p className="font-bold">CUSTOMER DETAILS:</p>
              <p>{order.customerName}</p>
              <p>{order.shippingAddress?.street}, {order.shippingAddress?.city}</p>
              <p>Mobile: {order.shippingAddress?.phone}</p>
            </div>

            <table className="w-full text-xs border">
              <thead className="bg-slate-100">
                <tr className="border-b">
                  <th className="p-2 text-left">SL</th>
                  <th className="p-2 text-left">Product Name</th>
                  <th className="p-2 text-center">Quantity</th>
                  <th className="p-2 text-right">Price</th>
                  <th className="p-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {order.items?.map((item, idx) => (
                  <tr key={idx}>
                    <td className="p-2">{idx + 1}</td>
                    <td className="p-2 font-medium">{item.name}</td>
                    <td className="p-2 text-center">{item.quantity}</td>
                    <td className="p-2 text-right">{formatPrice(item.price)}</td>
                    <td className="p-2 text-right font-bold">{formatPrice(item.price * item.quantity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-end">
              <div className="w-64 space-y-1 text-xs border p-3 bg-slate-50">
                <div className="flex justify-between"><span>Subtotal:</span><span>{formatPrice(subtotal)}</span></div>
                <div className="flex justify-between"><span>Shipping:</span><span>{formatPrice(shipping)}</span></div>
                {couponDiscount > 0 && <div className="flex justify-between text-emerald-600 font-bold"><span>Discount:</span><span>-{formatPrice(couponDiscount)}</span></div>}
                {taxAmount > 0 && <div className="flex justify-between"><span>{taxLabelText}{order.taxMode === 'inclusive' ? ' (incl.)' : ''}:</span><span>{formatPrice(taxAmount)}</span></div>}
                {walletUsed > 0 && <div className="flex justify-between text-emerald-600 font-bold"><span>Wallet Adjusted:</span><span>-{formatPrice(walletUsed)}</span></div>}
                <div className="flex justify-between font-bold border-t pt-1"><span>{walletUsed > 0 ? 'Remaining Payable:' : 'Net Amount:'}</span><span>{formatPrice(walletUsed > 0 ? payableRemaining : order.total)}</span></div>
              </div>
            </div>

            {showGoogleReview && (
              <div className="flex items-center justify-between gap-3 p-3 border border-amber-300 bg-amber-50/60 rounded text-xs">
                <div className="space-y-0.5">
                  <p className="font-bold text-amber-900">★ Share Your Feedback on Google</p>
                  <p className="text-[10px] text-amber-800">{googleReviewMessage}</p>
                </div>
                {resolvedReviewQrSrc && (
                  <a href={googleReviewUrl || '#'} target="_blank" rel="noopener noreferrer" className="shrink-0">
                    <img src={resolvedReviewQrSrc} alt="Google Reviews QR" className="w-14 h-14 bg-white border border-amber-300 rounded p-0.5 object-contain" />
                  </a>
                )}
              </div>
            )}

            <div className="flex justify-between items-end pt-6 text-xs">
              <div className="max-w-md text-[11px] text-slate-500">
                <p className="font-bold">Terms:</p>
                <p>{settings.footerNotes}</p>
              </div>
              <div className="text-center">
                <div className="w-32 border-b border-black mb-1"></div>
                <span>{settings.authorizedSignatureTitle}</span>
              </div>
            </div>
          </div>
        )}

        {/* Style Variant 4: Thermal Slip / POS Invoice */}
        {effectiveStyle === 'thermal' && (
          <div className="space-y-4">
            {/* Compact Header: Logo left, Store Name & Address center, Invoice meta right */}
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-dashed border-slate-300">
              {settings.storeLogoUrl ? (
                <img
                  src={settings.storeLogoUrl}
                  alt={settings.storeName}
                  className="h-11 w-auto max-w-[96px] object-contain shrink-0"
                />
              ) : (
                <div className="w-[72px] shrink-0" />
              )}
              <div className="flex-1 min-w-0 space-y-0.5 text-center">
                <h1 className="text-sm sm:text-base font-black uppercase tracking-tight leading-tight text-slate-900">
                  {settings.storeName}
                </h1>
                {settings.companyAddress && (
                  <p className="text-[10px] leading-snug text-slate-600">{settings.companyAddress}</p>
                )}
                <p className="text-[10px] text-slate-600">
                  {[settings.companyPhone ? `Tel: ${settings.companyPhone}` : '', settings.companyEmail || '']
                    .filter(Boolean)
                    .join(' • ')}
                </p>
              </div>
              <div className="text-right shrink-0 space-y-1">
                <span className="inline-block px-2 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold uppercase tracking-wider">
                  POS Invoice
                </span>
                <p className="text-[10px] font-bold text-slate-900">{displayInvoiceNumber}</p>
                <p className="text-[10px] text-slate-500">{formattedDate}</p>
              </div>
            </div>

            {/* Customer & Payment Meta (2-Column, no background/padding) */}
            <div className="grid grid-cols-2 gap-3 text-[11px]">
              <div className="space-y-0.5 min-w-0">
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Customer</p>
                <p className="font-bold text-slate-900 truncate">{order.customerName}</p>
                <p className="text-slate-600 truncate">{order.shippingAddress?.phone || 'N/A'}</p>
              </div>
              <div className="space-y-0.5 text-right min-w-0">
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Payment</p>
                <p className="font-bold text-slate-900 uppercase">
                  {order.paymentMethod || 'COD'} ({order.paymentStatus || 'completed'})
                </p>
                {trxId && (
                  <p className="text-[10px] text-slate-600 truncate" title={trxId}>
                    TRX: {trxId}
                  </p>
                )}
              </div>
            </div>

            {/* Items List */}
            <div className="border-y border-dashed border-slate-300 py-2.5 space-y-2 text-[11px]">
              <div className="flex justify-between text-[9px] font-bold uppercase tracking-wider text-slate-400 pb-1 border-b border-dotted border-slate-200">
                <span>Item</span>
                <span>Amount</span>
              </div>
              {order.items?.map((item, idx) => (
                <div key={idx} className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 leading-snug">
                      {item.quantity}x {item.name}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      @ {formatPrice(item.price)} each
                    </p>
                  </div>
                  <span className="font-bold text-slate-900 shrink-0">
                    {formatPrice(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            {/* Totals & Optional QR Code */}
            <div className="flex items-end justify-between gap-4">
              {settings.showQrCode && qrCodeDataUrl ? (
                <div className="shrink-0 text-center">
                  <img
                    src={qrCodeDataUrl}
                    alt="Invoice QR"
                    className="h-16 w-16 border border-slate-200 rounded p-0.5 bg-white"
                  />
                  <p className="text-[8px] text-slate-400 mt-0.5 uppercase tracking-wider">Verify</p>
                </div>
              ) : (
                <div />
              )}

              <div className="w-full max-w-[240px] space-y-1 text-[11px]">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal:</span>
                  <span className="font-semibold text-slate-900">{formatPrice(subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Delivery:</span>
                  <span className="font-semibold text-slate-900">{formatPrice(shipping)}</span>
                </div>
                {couponDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Discount:</span>
                    <span>-{formatPrice(couponDiscount)}</span>
                  </div>
                )}
                {taxAmount > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>{taxLabelText}{order.taxMode === 'inclusive' ? ' (incl.)' : ''}:</span>
                    <span className="font-semibold text-slate-900">{formatPrice(taxAmount)}</span>
                  </div>
                )}
                {walletUsed > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Wallet Adjusted:</span>
                    <span>-{formatPrice(walletUsed)}</span>
                  </div>
                )}
                <div className="flex justify-between items-baseline font-black text-sm text-slate-900 border-t border-dashed border-slate-400 pt-1.5 mt-1">
                  <span>{walletUsed > 0 ? 'PAYABLE:' : 'TOTAL:'}</span>
                  <span>{formatPrice(walletUsed > 0 ? payableRemaining : order.total)}</span>
                </div>
              </div>
            </div>

            {/* Google Review QR & Message (POS Invoice) */}
            {showGoogleReview && (
              <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-dashed border-slate-300 text-left">
                <div className="space-y-0.5 min-w-0">
                  <p className="text-[10px] font-bold text-slate-900">★ Rate Us on Google</p>
                  <p className="text-[9px] text-slate-600 leading-snug">{googleReviewMessage}</p>
                </div>
                {resolvedReviewQrSrc && (
                  <a
                    href={googleReviewUrl || '#'}
                    target={googleReviewUrl ? '_blank' : undefined}
                    rel={googleReviewUrl ? 'noopener noreferrer' : undefined}
                    className="shrink-0 text-center"
                  >
                    <img
                      src={resolvedReviewQrSrc}
                      alt="Google Review QR"
                      className="h-14 w-14 border border-slate-300 rounded p-0.5 bg-white object-contain"
                    />
                    <span className="block text-[7px] text-slate-500 uppercase mt-0.5">Review QR</span>
                  </a>
                )}
              </div>
            )}

            {/* Footer */}
            <div className="text-center pt-2.5 border-t border-dashed border-slate-300 space-y-1">
              {settings.footerNotes && (
                <p className="text-[10px] text-slate-600 leading-relaxed">{settings.footerNotes}</p>
              )}
              <p className="text-[9px] text-slate-400 font-semibold uppercase tracking-wider">
                Thank you for your business!
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
