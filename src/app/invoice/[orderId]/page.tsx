"use client";

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { type Order } from '@/lib/placeholder-data';
import { type InvoiceTemplateSettings, defaultInvoiceSettings } from '@/lib/invoice-settings';
import { StoreInvoice } from '@/components/invoice/store-invoice';
import { doc, getDoc, db } from '@/lib/db';
import { useAuth } from '@/hooks/use-auth';
import { Loader2, ArrowLeft, Home } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

export default function StandaloneInvoicePage() {
  const params = useParams<{ orderId: string }>();
  const orderId = params.orderId;
  const { isLoading: authLoading } = useAuth();
  const [order, setOrder] = useState<Order | null>(null);
  const [settings, setSettings] = useState<InvoiceTemplateSettings>(defaultInvoiceSettings);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!orderId) {
      setIsLoading(false);
      return;
    }

    const loadData = async () => {
      setIsLoading(true);
      try {
        const [invoiceRes, settingsSnap, generalSnap, homepageSnap] = await Promise.all([
          fetch(`/api/public/invoice/${encodeURIComponent(orderId)}`, { cache: 'no-store' }),
          getDoc(doc(db, 'admin_settings', 'invoice')),
          getDoc(doc(db, 'settings', 'general')),
          getDoc(doc(db, 'public_content', 'homepage')),
        ]);

        if (invoiceRes.ok) {
          const data = await invoiceRes.json();
          setOrder(data?.invoice ? (data.invoice as Order) : null);
        } else {
          setOrder(null);
        }

        const general = generalSnap.exists() ? (generalSnap.data() as any) : {};
        const footer = homepageSnap.exists() ? (homepageSnap.data() as any)?.footer || {} : {};
        const storeLogo =
          general.logo || general.logoUrl || footer.logo || '';
        const storeName =
          general.storeName || general.companyName || footer.storeName || '';

        const invData = settingsSnap.exists()
          ? (settingsSnap.data() as Partial<InvoiceTemplateSettings>)
          : {};
        const savedLogo = typeof invData.storeLogoUrl === 'string' ? invData.storeLogoUrl.trim() : '';
        const resolvedLogo =
          !savedLogo || savedLogo === '/logo.png'
            ? storeLogo
            : savedLogo;

        setSettings({
          ...defaultInvoiceSettings,
          ...invData,
          storeLogoUrl: resolvedLogo,
          storeName: invData.storeName || storeName || defaultInvoiceSettings.storeName,
          companyPhone: invData.companyPhone || general.phone || defaultInvoiceSettings.companyPhone,
          companyEmail: invData.companyEmail || general.email || defaultInvoiceSettings.companyEmail,
          companyAddress: invData.companyAddress || general.address || defaultInvoiceSettings.companyAddress,
        });
      } catch (err) {
        console.error("Error loading invoice:", err);
        setOrder(null);
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, [orderId]);

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-20 flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-purple-600" />
        <p className="text-sm font-semibold text-slate-600">Generating invoice receipt...</p>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="container mx-auto px-4 py-20 text-center max-w-md">
        <h1 className="text-2xl font-black text-slate-900">Invoice Not Found</h1>
        <p className="text-xs text-slate-500 mt-2">
          We could not locate this order or invoice document.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Button asChild variant="outline" className="rounded-xl font-bold">
            <Link href="/">
              <Home className="mr-2 h-4 w-4" /> Go to Store
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100/60 dark:bg-slate-950/40 py-6 sm:py-10 print:bg-white print:p-0">
      <div className="container mx-auto px-4">
        <StoreInvoice order={order} settings={settings} showActions={true} />
      </div>
    </div>
  );
}
