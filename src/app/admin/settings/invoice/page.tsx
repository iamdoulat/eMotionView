"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { 
  FileText, 
  Save, 
  RotateCcw, 
  Printer, 
  Check, 
  Sparkles, 
  Palette, 
  QrCode, 
  ShieldCheck, 
  Building, 
  Phone, 
  Mail, 
  Globe, 
  Layers,
  HelpCircle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  type InvoiceTemplateSettings, 
  type InvoiceTemplateStyle, 
  defaultInvoiceSettings 
} from '@/lib/invoice-settings';
import { StoreInvoice } from '@/components/invoice/store-invoice';
import { type Order } from '@/lib/placeholder-data';
import { doc, getDoc, setDoc, db } from '@/lib/db';
import { useToast } from '@/hooks/use-toast';

const SAMPLE_WATCH_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"><rect width="80" height="80" rx="10" fill="#f1f5f9"/><rect x="29" y="10" width="22" height="12" rx="3" fill="#64748b"/><rect x="29" y="58" width="22" height="12" rx="3" fill="#64748b"/><rect x="20" y="20" width="40" height="40" rx="10" fill="#0f172a"/><rect x="24" y="24" width="32" height="32" rx="7" fill="#7c3aed" opacity="0.9"/><text x="40" y="44" text-anchor="middle" font-family="Arial,sans-serif" font-size="10" font-weight="700" fill="#ffffff">10:09</text></svg>`
  );

const SAMPLE_AUDIO_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"><rect width="80" height="80" rx="10" fill="#f1f5f9"/><circle cx="28" cy="30" r="9" fill="#1e293b"/><circle cx="52" cy="30" r="9" fill="#1e293b"/><rect x="25" y="38" width="6" height="22" rx="3" fill="#64748b"/><rect x="49" y="38" width="6" height="22" rx="3" fill="#64748b"/><circle cx="28" cy="30" r="3.5" fill="#7c3aed"/><circle cx="52" cy="30" r="3.5" fill="#7c3aed"/></svg>`
  );

// Sample mock order to render in the live invoice preview
const MOCK_PREVIEW_ORDER: Order = {
  id: "preview-order-1",
  userId: "user-123",
  orderNumber: "ORD-94821",
  date: new Date().toISOString(),
  customerName: "Mohammad Tanvir Ahmed",
  customerAvatar: "",
  customerEmail: "tanvir@example.com",
  status: "Processing",
  total: 4899.00,
  currency: "BDT",
  couponCode: "SAVE10",
  couponDiscount: 500,
  shippingAddress: {
    firstName: "Mohammad Tanvir",
    lastName: "Ahmed",
    phone: "+880 1712-345678",
    street: "House 24, Road 7, Sector 3, Uttara",
    city: "Dhaka",
    state: "Dhaka",
    zipCode: "1230",
    country: "Bangladesh",
  },
  shippingMethod: {
    id: "express",
    title: "Express Delivery (24-48 hrs)",
    cost: 100.00,
  },
  paymentMethod: "cod",
  paymentStatus: "pending",
  items: [
    {
      productId: "sample-1",
      name: "HAYLOU Watch Faro Voice Calling Smart Watch with AMOLED Display",
      image: SAMPLE_WATCH_SVG,
      quantity: 1,
      price: 2499.00,
      productType: "Physical",
      sku: "HAYL-FARO-BLK",
    },
    {
      productId: "sample-2",
      name: "OnePlus Bullets Wireless Z3 Magnetic Neckband Earphones",
      image: SAMPLE_AUDIO_SVG,
      quantity: 1,
      price: 2800.00,
      productType: "Physical",
      sku: "ONEP-Z3-BLU",
    },
  ],
};

const COLOR_PRESETS = [
  { name: "Brand Purple", hex: "#7c3aed" },
  { name: "Royal Indigo", hex: "#4f46e5" },
  { name: "Ocean Blue", hex: "#0284c7" },
  { name: "Emerald Green", hex: "#059669" },
  { name: "Crimson Rose", hex: "#e11d48" },
  { name: "Charcoal Slate", hex: "#1e293b" },
];

export default function AdminInvoiceSettingsPage() {
  const [settings, setSettings] = useState<InvoiceTemplateSettings>(defaultInvoiceSettings);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    const fetchSettings = async () => {
      setIsLoading(true);
      try {
        const [snap, generalSnap] = await Promise.all([
          getDoc(doc(db, "admin_settings", "invoice")),
          getDoc(doc(db, "settings", "general")),
        ]);
        const generalData = generalSnap.exists() ? (generalSnap.data() as any) : null;
        const generalLogo = generalData?.logo || generalData?.logoUrl || "";
        const generalName = generalData?.storeName || generalData?.companyName || "";

        if (snap.exists()) {
          const data = snap.data() as Partial<InvoiceTemplateSettings>;
          const resolvedLogo =
            !data.storeLogoUrl || data.storeLogoUrl === "/logo.png"
              ? generalLogo || ""
              : data.storeLogoUrl;
          setSettings({
            ...defaultInvoiceSettings,
            ...data,
            storeLogoUrl: resolvedLogo,
            storeName: data.storeName || generalName || defaultInvoiceSettings.storeName,
          });
        } else if (generalLogo || generalName) {
          setSettings({
            ...defaultInvoiceSettings,
            storeLogoUrl: generalLogo || "",
            storeName: generalName || defaultInvoiceSettings.storeName,
          });
        }
      } catch (err) {
        console.error("Error fetching invoice settings:", err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchSettings();
  }, []);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await setDoc(doc(db, "admin_settings", "invoice"), {
        ...settings,
        updatedAt: new Date().toISOString(),
      });
      toast({
        title: "Settings Saved",
        description: "Invoice template settings have been updated successfully.",
      });
    } catch (err) {
      console.error("Error saving invoice settings:", err);
      toast({
        title: "Save failed",
        description: "Could not save invoice template settings.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    setSettings(defaultInvoiceSettings);
    toast({
      title: "Reset to Defaults",
      description: "Default invoice template configuration loaded.",
    });
  };

  if (isLoading) {
    return (
      <div className="container mx-auto p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-5">
          <div className="flex items-center gap-3">
            <Skeleton className="w-10 h-10 rounded-xl" />
            <div className="space-y-2">
              <Skeleton className="h-7 w-64" />
              <Skeleton className="h-4 w-80" />
            </div>
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-9 w-28" />
            <Skeleton className="h-9 w-32" />
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Skeleton className="lg:col-span-5 h-[480px] rounded-xl" />
          <Skeleton className="lg:col-span-7 h-[480px] rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-950/50 text-purple-700 dark:text-purple-400 flex items-center justify-center shadow-xs">
            <FileText className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white font-headline">
              Invoice Templates &amp; Branding
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium">
              Customize commercial store invoice layouts, company information, color schemes, and warranty policies.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleReset}
            className="rounded-xl h-10 text-xs font-semibold"
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reset
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            disabled={isSaving}
            className="rounded-xl h-10 px-5 text-xs font-bold gap-2 bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-700 hover:from-purple-700 hover:to-indigo-700 text-white shadow-md shadow-purple-600/20"
          >
            <Save className="h-4 w-4" />
            {isSaving ? "Saving..." : "Save Invoice Settings"}
          </Button>
        </div>
      </div>

      {/* Main 2-Column Grid: Left Controls / Right Live Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        {/* Left Column: Configuration Controls (5 cols) */}
        <div className="xl:col-span-5 space-y-6">
          {/* Template Style Card */}
          <Card className="rounded-2xl border-slate-200/80 shadow-2xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Layers className="h-4 w-4 text-purple-600" />
                Invoice Layout Style
              </CardTitle>
              <CardDescription className="text-xs">
                Select the visual format for printed and downloaded receipts.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: "modern", name: "Modern Colored", desc: "Clean colored header & badges" },
                  { id: "minimal", name: "Minimalist", desc: "Monochrome crisp lines" },
                  { id: "classic", name: "Classic Formal", desc: "Traditional border & watermark" },
                  { id: "thermal", name: "Thermal Slip", desc: "Compact 80mm POS slip" },
                ].map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setSettings({ ...settings, templateStyle: tpl.id as InvoiceTemplateStyle })}
                    className={`p-3 text-left rounded-xl border transition-all text-xs space-y-1 ${
                      settings.templateStyle === tpl.id
                        ? "border-purple-600 bg-purple-50/60 dark:bg-purple-950/30 text-purple-950 dark:text-purple-200 ring-2 ring-purple-600/20"
                        : "border-slate-200 hover:border-slate-300 hover:bg-slate-50/50"
                    }`}
                  >
                    <p className="font-extrabold flex items-center justify-between">
                      <span>{tpl.name}</span>
                      {settings.templateStyle === tpl.id && (
                        <Check className="h-3.5 w-3.5 text-purple-600" />
                      )}
                    </p>
                    <p className="text-[10px] text-muted-foreground">{tpl.desc}</p>
                  </button>
                ))}
              </div>

              {/* Accent Color Picker */}
              <div className="pt-2 space-y-2">
                <Label className="text-xs font-bold flex items-center gap-1.5">
                  <Palette className="h-3.5 w-3.5 text-purple-600" /> Accent Color
                </Label>
                <div className="flex items-center gap-2">
                  {COLOR_PRESETS.map((color) => (
                    <button
                      key={color.hex}
                      type="button"
                      onClick={() => setSettings({ ...settings, accentColor: color.hex })}
                      className="w-7 h-7 rounded-full border-2 transition-transform hover:scale-110 flex items-center justify-center"
                      style={{
                        backgroundColor: color.hex,
                        borderColor: settings.accentColor === color.hex ? "#ffffff" : "transparent",
                        boxShadow: settings.accentColor === color.hex ? "0 0 0 2px #7c3aed" : "none",
                      }}
                      title={color.name}
                    >
                      {settings.accentColor === color.hex && (
                        <Check className="h-3.5 w-3.5 text-white" />
                      )}
                    </button>
                  ))}
                  <Input
                    type="text"
                    value={settings.accentColor}
                    onChange={(e) => setSettings({ ...settings, accentColor: e.target.value })}
                    className="w-24 h-8 text-xs font-mono ml-auto"
                    placeholder="#7c3aed"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Store Branding & Contact */}
          <Card className="rounded-2xl border-slate-200/80 shadow-2xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Building className="h-4 w-4 text-purple-600" />
                Store Branding &amp; Legal Info
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Store Display Name</Label>
                  <Input
                    value={settings.storeName}
                    onChange={(e) => setSettings({ ...settings, storeName: e.target.value })}
                    className="h-9 text-xs rounded-xl"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Invoice Prefix</Label>
                  <Input
                    value={settings.invoicePrefix}
                    onChange={(e) => setSettings({ ...settings, invoicePrefix: e.target.value.toUpperCase() })}
                    className="h-9 text-xs font-mono font-bold rounded-xl"
                    placeholder="INV-"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Logo URL</Label>
                <Input
                  value={settings.storeLogoUrl}
                  onChange={(e) => setSettings({ ...settings, storeLogoUrl: e.target.value })}
                  className="h-9 text-xs rounded-xl"
                  placeholder="/logo.png or https://..."
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Tax / VAT / BIN Number</Label>
                <Input
                  value={settings.taxOrBinNumber}
                  onChange={(e) => setSettings({ ...settings, taxOrBinNumber: e.target.value })}
                  className="h-9 text-xs rounded-xl"
                  placeholder="BIN: 001928374-0102"
                />
                <p className="text-[11px] text-muted-foreground">
                  Printed in the invoice header. Tax rates and billing rules live in{" "}
                  <Link href="/admin/settings/taxes" className="font-semibold text-primary hover:underline">
                    Settings → Taxes
                  </Link>
                  .
                </p>
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-bold">Company Address</Label>
                <Textarea
                  rows={2}
                  value={settings.companyAddress}
                  onChange={(e) => setSettings({ ...settings, companyAddress: e.target.value })}
                  className="text-xs rounded-xl resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Phone Number</Label>
                  <Input
                    value={settings.companyPhone}
                    onChange={(e) => setSettings({ ...settings, companyPhone: e.target.value })}
                    className="h-9 text-xs rounded-xl"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs font-bold">Support Email</Label>
                  <Input
                    value={settings.companyEmail}
                    onChange={(e) => setSettings({ ...settings, companyEmail: e.target.value })}
                    className="h-9 text-xs rounded-xl"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Display Elements & Toggles */}
          <Card className="rounded-2xl border-slate-200/80 shadow-2xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-purple-600" />
                Invoice Features &amp; Policy
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              {/* Toggles */}
              <div className="divide-y divide-slate-100 space-y-3">
                <div className="flex items-center justify-between pt-1">
                  <div className="space-y-0.5">
                    <Label className="text-xs font-bold">Live Order QR Code</Label>
                    <p className="text-[10px] text-muted-foreground">Scannable barcode pointing to tracking URL</p>
                  </div>
                  <Switch
                    checked={settings.showQrCode}
                    onCheckedChange={(val) => setSettings({ ...settings, showQrCode: val })}
                  />
                </div>

                <div className="flex items-center justify-between pt-3">
                  <div className="space-y-0.5">
                    <Label className="text-xs font-bold">Product Thumbnails</Label>
                    <p className="text-[10px] text-muted-foreground">Show product picture beside item description</p>
                  </div>
                  <Switch
                    checked={settings.showProductThumbnails}
                    onCheckedChange={(val) => setSettings({ ...settings, showProductThumbnails: val })}
                  />
                </div>

                <div className="flex items-center justify-between pt-3">
                  <div className="space-y-0.5">
                    <Label className="text-xs font-bold">Authorized Signature Block</Label>
                    <p className="text-[10px] text-muted-foreground">Formal signatory field at the bottom</p>
                  </div>
                  <Switch
                    checked={settings.showAuthorizedSignature}
                    onCheckedChange={(val) => setSettings({ ...settings, showAuthorizedSignature: val })}
                  />
                </div>
              </div>

              {/* Policy & Notes */}
              <div className="space-y-1.5 pt-2">
                <Label className="text-xs font-bold">Warranty Notice / Footer Notes</Label>
                <Textarea
                  rows={2}
                  value={settings.footerNotes}
                  onChange={(e) => setSettings({ ...settings, footerNotes: e.target.value })}
                  className="text-xs rounded-xl resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Terms &amp; Conditions</Label>
                <Textarea
                  rows={2}
                  value={settings.termsAndConditions}
                  onChange={(e) => setSettings({ ...settings, termsAndConditions: e.target.value })}
                  className="text-xs rounded-xl resize-none"
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Live Interactive Preview (7 cols) */}
        <div className="xl:col-span-7 space-y-3 sticky top-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-purple-600" /> Real-time Invoice Preview
            </span>
            <span className="text-[11px] text-slate-400">
              Style: <strong>{settings.templateStyle.toUpperCase()}</strong>
            </span>
          </div>

          <div className="p-4 sm:p-6 bg-slate-100/80 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-inner overflow-hidden">
            <StoreInvoice 
              order={MOCK_PREVIEW_ORDER} 
              settings={settings} 
              showActions={true} 
            />
          </div>
        </div>
      </div>
    </div>
  );
}
