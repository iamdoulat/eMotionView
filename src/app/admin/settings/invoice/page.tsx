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
  HelpCircle,
  Star,
  Upload,
  Trash2,
  ExternalLink,
  Loader2,
  Copy,
  Link2,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Folder,
  Target,
  Plus,
  RefreshCw,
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
  type LinkShortenerProvider,
  type SwitchyPixelEntry,
  defaultInvoiceSettings 
} from '@/lib/invoice-settings';
import { StoreInvoice } from '@/components/invoice/store-invoice';
import { type Order } from '@/lib/placeholder-data';
import { doc, getDoc, setDoc, db } from '@/lib/db';
import { uploadFile } from '@/lib/r2';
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
  const [isUploadingQr, setIsUploadingQr] = useState(false);
  const [previewMode, setPreviewMode] = useState<'commercial' | 'pos'>('commercial');
  const [showShortenerKey, setShowShortenerKey] = useState(false);
  const [isTestingShortener, setIsTestingShortener] = useState(false);
  const [isSyncingSwitchyMeta, setIsSyncingSwitchyMeta] = useState(false);
  const [shortenerTestResult, setShortenerTestResult] = useState<{
    success: boolean;
    shortUrl?: string;
    error?: string;
    provider?: string;
  } | null>(null);
  const { toast } = useToast();

  const handleSyncSwitchyMeta = async () => {
    if (!settings.switchyApiKey?.trim()) {
      toast({
        variant: 'destructive',
        title: 'API Key Required',
        description: 'Enter your Switchy.io workspace API key first.',
      });
      return;
    }
    setIsSyncingSwitchyMeta(true);
    try {
      const res = await fetch('/api/admin/settings/invoice/switchy-meta', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: settings.switchyApiKey.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast({
          variant: 'destructive',
          title: 'Switchy Sync Failed',
          description: data.error || 'Could not load folders & pixels from Switchy.io.',
        });
        return;
      }
      const domains = Array.isArray(data.domains) ? data.domains : [];
      const folders = Array.isArray(data.folders) ? data.folders : [];
      const fetchedPixels: SwitchyPixelEntry[] = Array.isArray(data.pixels) ? data.pixels : [];

      setSettings((prev) => {
        const existing = Array.isArray(prev.switchyPixels) ? prev.switchyPixels : [];
        const byKey = new Set(existing.map((p) => `${p.platform}:${p.value}`));
        const merged = [...existing];
        for (const px of fetchedPixels) {
          const key = `${px.platform}:${px.value}`;
          if (!byKey.has(key)) {
            merged.push(px);
            byKey.add(key);
          }
        }
        return {
          ...prev,
          switchyDomains: domains,
          switchyFolders: folders,
          switchyDomain: prev.switchyDomain?.trim() || (domains[0]?.name ?? ""),
          switchyPixels: merged,
        };
      });

      toast({
        title: 'Synced from Switchy.io',
        description: `Loaded ${domains.length} domain(s), ${folders.length} folder(s), and ${fetchedPixels.length} pixel(s). Click Save to persist.`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Sync Error',
        description: err?.message || 'Could not connect to Switchy.io.',
      });
    } finally {
      setIsSyncingSwitchyMeta(false);
    }
  };

  const handleAddSwitchyPixel = () => {
    setSettings((prev) => ({
      ...prev,
      switchyPixels: [
        ...(Array.isArray(prev.switchyPixels) ? prev.switchyPixels : []),
        { id: `px-${Date.now()}`, platform: 'facebook', title: '', value: '' },
      ],
    }));
  };

  const handleUpdateSwitchyPixel = (index: number, patch: Partial<SwitchyPixelEntry>) => {
    setSettings((prev) => {
      const list = Array.isArray(prev.switchyPixels) ? [...prev.switchyPixels] : [];
      if (!list[index]) return prev;
      list[index] = { ...list[index], ...patch };
      return { ...prev, switchyPixels: list };
    });
  };

  const handleRemoveSwitchyPixel = (index: number) => {
    setSettings((prev) => {
      const list = Array.isArray(prev.switchyPixels) ? [...prev.switchyPixels] : [];
      list.splice(index, 1);
      return { ...prev, switchyPixels: list };
    });
  };

  const handleTestShortener = async () => {
    setIsTestingShortener(true);
    setShortenerTestResult(null);
    try {
      const sampleUrl =
        settings.googleReviewUrl?.trim() ||
        (typeof window !== 'undefined' ? `${window.location.origin}/invoice/sample-test` : 'https://example.com/invoice/sample-test');
      const res = await fetch('/api/admin/settings/invoice/test-shortener', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: sampleUrl,
          provider: settings.linkShortenerProvider || 'switchy',
          switchyApiKey: settings.switchyApiKey || '',
          switchyDomain: settings.switchyDomain || '',
          switchyTags: settings.switchyTags || '',
          switchyFolderId: settings.switchyFolderId || '',
          switchyPixels: settings.switchyPixels || [],
          tinyurlApiKey: settings.tinyurlApiKey || '',
          tinyurlDomain: settings.tinyurlDomain || 'tinyurl.com',
          bitlyApiKey: settings.bitlyApiKey || '',
          bitlyDomain: settings.bitlyDomain || 'bit.ly',
          bitlyGroupGuid: settings.bitlyGroupGuid || '',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setShortenerTestResult({
          success: false,
          error: data.error || 'Shortener test failed.',
          provider: data.provider || settings.linkShortenerProvider,
        });
        toast({
          variant: 'destructive',
          title: 'Link Shortener Test Failed',
          description: data.error || 'Check your API key and workspace settings.',
        });
      } else {
        setShortenerTestResult({
          success: true,
          shortUrl: data.shortUrl,
          provider: data.provider,
        });
        toast({
          title: 'Short Link Created!',
          description: `${data.shortUrl}`,
        });
      }
    } catch (err: any) {
      setShortenerTestResult({
        success: false,
        error: err?.message || 'Network error testing shortener.',
      });
      toast({
        variant: 'destructive',
        title: 'Test Error',
        description: err?.message || 'Could not reach test endpoint.',
      });
    } finally {
      setIsTestingShortener(false);
    }
  };

  const handleUploadReviewQr = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast({ variant: 'destructive', title: 'Invalid File', description: 'Please upload a PNG, JPG, or WebP QR code image.' });
      return;
    }
    setIsUploadingQr(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
      const key = `invoice/google-review-qr-${Date.now()}-${safeName}`;
      const uploadedUrl = await uploadFile(key, file, file.type);
      setSettings((prev) => ({ ...prev, googleReviewQrUrl: uploadedUrl }));
      toast({ title: 'QR Code Uploaded', description: 'Google Review QR image is ready. Click Save Invoice Settings to apply.' });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Upload Failed', description: err?.message || 'Could not upload QR code image.' });
    } finally {
      setIsUploadingQr(false);
      e.target.value = '';
    }
  };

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

              {/* POS Invoice Template Style */}
              <div className="pt-2 space-y-2 border-t border-slate-100">
                <Label className="text-xs font-bold flex items-center gap-1.5">
                  <Printer className="h-3.5 w-3.5 text-purple-600" /> POS Invoice Template
                </Label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: "thermal", name: "Thermal POS Slip", desc: "Compact counter receipt" },
                    { id: "modern", name: "Modern POS Sheet", desc: "Full-width colored layout" },
                  ].map((posTpl) => {
                    const active = (settings.posTemplateStyle || "thermal") === posTpl.id;
                    return (
                      <button
                        key={posTpl.id}
                        type="button"
                        onClick={() => {
                          setSettings({ ...settings, posTemplateStyle: posTpl.id as "thermal" | "modern" });
                          setPreviewMode("pos");
                        }}
                        className={`p-2.5 text-left rounded-xl border transition-all text-xs space-y-0.5 ${
                          active
                            ? "border-emerald-600 bg-emerald-50/60 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-200 ring-2 ring-emerald-600/20"
                            : "border-slate-200 hover:border-slate-300 hover:bg-slate-50/50"
                        }`}
                      >
                        <p className="font-bold flex items-center justify-between">
                          <span>{posTpl.name}</span>
                          {active && <Check className="h-3.5 w-3.5 text-emerald-600" />}
                        </p>
                        <p className="text-[10px] text-muted-foreground">{posTpl.desc}</p>
                      </button>
                    );
                  })}
                </div>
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

          {/* Google Reviews & QR Code Card */}
          <Card className="rounded-2xl border-amber-200/80 bg-gradient-to-br from-amber-50/40 via-card to-orange-50/20 dark:from-amber-950/20 dark:to-card shadow-2xs">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-bold flex items-center gap-2">
                    <Star className="h-4 w-4 text-amber-500 fill-amber-400" />
                    Google Reviews &amp; Feedback QR
                  </CardTitle>
                  <CardDescription className="text-xs mt-0.5">
                    Shown on Commercial Invoices, POS Invoices, Emails, and as a tiny <code className="font-mono">/r</code> link in WhatsApp &amp; SMS.
                  </CardDescription>
                </div>
                <Switch
                  checked={settings.showGoogleReviewQr !== false}
                  onCheckedChange={(val) => setSettings({ ...settings, showGoogleReviewQr: val })}
                />
              </div>
            </CardHeader>
            <CardContent className="space-y-3.5 text-xs">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs font-bold">Google My Business Review Link</Label>
                  {settings.googleReviewUrl && (
                    <a
                      href={settings.googleReviewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 hover:underline"
                    >
                      Open Link <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
                <Input
                  value={settings.googleReviewUrl || ""}
                  onChange={(e) => setSettings({ ...settings, googleReviewUrl: e.target.value })}
                  className="h-9 text-xs rounded-xl font-mono bg-background"
                  placeholder="https://g.page/r/YOUR_PLACE_ID/review"
                />
                {typeof window !== "undefined" && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-200/70 bg-background/80 px-2.5 py-1.5 text-[11px]">
                    <span className="text-muted-foreground truncate">
                      Tiny SMS/WhatsApp link:{" "}
                      <code className="font-mono font-bold text-foreground">
                        {window.location.origin}/r
                      </code>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(`${window.location.origin}/r`);
                        toast({ title: "Copied!", description: `${window.location.origin}/r` });
                      }}
                      className="text-amber-700 hover:text-amber-900 p-0.5 shrink-0 cursor-pointer"
                      title="Copy tiny review link"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Review QR Code Image (Upload or URL)</Label>
                <div className="flex items-center gap-3">
                  {settings.googleReviewQrUrl ? (
                    <div className="relative shrink-0">
                      <img
                        src={settings.googleReviewQrUrl}
                        alt="Google Review QR"
                        className="h-14 w-14 rounded-lg border border-amber-300 bg-white p-1 object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => setSettings({ ...settings, googleReviewQrUrl: "" })}
                        className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-destructive text-white flex items-center justify-center shadow-xs cursor-pointer"
                        title="Remove uploaded QR"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ) : (
                    <div className="h-14 w-14 rounded-lg border border-dashed border-amber-300 bg-white/70 flex items-center justify-center text-amber-500 shrink-0">
                      <QrCode className="h-6 w-6" />
                    </div>
                  )}
                  <div className="flex-1 space-y-1.5 min-w-0">
                    <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-amber-400/60 bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-200 text-xs font-semibold cursor-pointer">
                      {isUploadingQr ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                      {isUploadingQr ? "Uploading..." : "Upload QR Image"}
                      <input type="file" accept="image/*" onChange={handleUploadReviewQr} className="hidden" disabled={isUploadingQr} />
                    </label>
                    <Input
                      value={settings.googleReviewQrUrl || ""}
                      onChange={(e) => setSettings({ ...settings, googleReviewQrUrl: e.target.value })}
                      className="h-8 text-[11px] rounded-lg font-mono bg-background"
                      placeholder="Optional direct QR image URL (auto-generated from link if empty)"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Customer Review Request Message</Label>
                <Textarea
                  rows={2}
                  value={settings.googleReviewMessage || ""}
                  onChange={(e) => setSettings({ ...settings, googleReviewMessage: e.target.value })}
                  className="text-xs rounded-xl resize-none bg-background"
                  placeholder="Loved our service? Please share your satisfaction review on Google My Business! Your feedback helps us improve our services."
                />
              </div>
            </CardContent>
          </Card>

          {/* Link Shortener Provider Card */}
          <Card className="rounded-2xl border-indigo-200/80 bg-gradient-to-br from-indigo-50/40 via-card to-sky-50/25 dark:from-indigo-950/25 dark:to-card shadow-2xs">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-sm font-bold flex items-center gap-2">
                    <Link2 className="h-4 w-4 text-indigo-600" />
                    Link Shortener Provider
                  </CardTitle>
                  <CardDescription className="text-xs mt-0.5">
                    Shorten invoice &amp; review links sent via SMS, WhatsApp, and Email. Switchy.io is the default provider.
                  </CardDescription>
                </div>
                <Switch
                  checked={settings.linkShortenerEnabled !== false}
                  onCheckedChange={(val) => setSettings({ ...settings, linkShortenerEnabled: val })}
                />
              </div>
            </CardHeader>
            <CardContent className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: "switchy", label: "Switchy.io", badge: "Default", desc: "Workspace API Key" },
                    { id: "tinyurl", label: "TinyURL", badge: "", desc: "API v2 Bearer" },
                    { id: "bitly", label: "Bitly", badge: "", desc: "API v4 Token" },
                    { id: "none", label: "Internal (/i/)", badge: "Fallback", desc: "No external API" },
                  ] as { id: LinkShortenerProvider; label: string; badge: string; desc: string }[]
                ).map((item) => {
                  const isActive = (settings.linkShortenerProvider || "switchy") === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSettings({ ...settings, linkShortenerProvider: item.id });
                        setShortenerTestResult(null);
                      }}
                      className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                        isActive
                          ? "border-indigo-600 bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-sm"
                          : "border-border bg-background hover:border-indigo-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-xs">{item.label}</span>
                        {item.badge && (
                          <span
                            className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full ${
                              isActive
                                ? "bg-white/20 text-white"
                                : "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <p className={`text-[10px] mt-0.5 ${isActive ? "text-white/80" : "text-muted-foreground"}`}>
                        {item.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              {(settings.linkShortenerProvider || "switchy") === "switchy" && (
                <div className="space-y-3 rounded-xl border border-indigo-200/70 bg-background/80 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                      Switchy.io Workspace Configuration
                    </span>
                    <a
                      href="https://developers.switchy.io/docs/overview/index"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600 hover:underline"
                    >
                      API Docs <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] font-bold">API Key (Api-Authorization Token)</Label>
                    <div className="relative">
                      <Input
                        type={showShortenerKey ? "text" : "password"}
                        value={settings.switchyApiKey || ""}
                        onChange={(e) => setSettings({ ...settings, switchyApiKey: e.target.value })}
                        className="h-9 pr-9 text-xs rounded-lg font-mono"
                        placeholder="Paste token from Switchy Workspace → Settings → Integrations"
                      />
                      <button
                        type="button"
                        onClick={() => setShowShortenerKey((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                        title={showShortenerKey ? "Hide API key" : "Show API key"}
                      >
                        {showShortenerKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                    <p className="text-[10px] text-muted-foreground">
                      Each Switchy token is automatically bound to its specific Switchy.io workspace.
                    </p>
                  </div>
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <Label className="text-[11px] font-bold">Choose Domain</Label>
                        <a
                          href="https://help.switchy.io/en/articles/2920831-custom-your-own-subdomain-recommended"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-[10px] text-indigo-600 hover:underline shrink-0"
                        >
                          Domain Guide <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      </div>
                      <select
                        value={settings.switchyDomain || ""}
                        onChange={(e) => setSettings({ ...settings, switchyDomain: e.target.value })}
                        className="w-full h-9 rounded-lg border border-input bg-background px-2.5 text-[11px] font-mono"
                      >
                        <option value="">
                          {(settings.switchyDomains || []).length > 0
                            ? "-- Select a Switchy domain --"
                            : "-- Click Sync from Switchy to load domains --"}
                        </option>
                        {(settings.switchyDomains || []).map((dom) => (
                          <option key={String(dom.id)} value={dom.name}>
                            {dom.name}
                          </option>
                        ))}
                        {settings.switchyDomain &&
                          !(settings.switchyDomains || []).some((d) => d.name === settings.switchyDomain) && (
                            <option value={settings.switchyDomain}>{settings.switchyDomain}</option>
                          )}
                      </select>
                      <Input
                        value={settings.switchyDomain || ""}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            switchyDomain: e.target.value.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, ""),
                          })
                        }
                        className="h-8 text-[11px] rounded-lg font-mono"
                        placeholder="Or type custom domain (e.g. hi.switchy.io)"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-bold">Link Tags (Optional)</Label>
                      <Input
                        value={settings.switchyTags ?? "invoice"}
                        onChange={(e) => setSettings({ ...settings, switchyTags: e.target.value })}
                        className="h-8 text-[11px] rounded-lg"
                        placeholder="invoice, pos"
                      />
                    </div>
                  </div>

                  {/* Sync Workspace Folders & Pixels */}
                  <div className="pt-2 border-t border-indigo-200/50 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-1">
                        <Folder className="h-3.5 w-3.5 shrink-0" />
                        Domains, Folders &amp; Pixels
                      </span>
                      <button
                        type="button"
                        onClick={handleSyncSwitchyMeta}
                        disabled={isSyncingSwitchyMeta}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-indigo-300 bg-indigo-50/80 hover:bg-indigo-100 text-[10px] font-bold text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300 cursor-pointer disabled:opacity-60 shrink-0 whitespace-nowrap"
                      >
                        <RefreshCw className={`h-3 w-3 ${isSyncingSwitchyMeta ? "animate-spin" : ""}`} />
                        {isSyncingSwitchyMeta ? "Syncing..." : "Sync from Switchy"}
                      </button>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <Label className="text-[11px] font-bold">Folder ID (Optional)</Label>
                        <a
                          href="https://intercom.help/switchy/en/articles/3306800-folders"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-[10px] text-indigo-600 hover:underline shrink-0"
                        >
                          Folders Guide <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      </div>
                      <select
                        value={settings.switchyFolderId || ""}
                        onChange={(e) => setSettings({ ...settings, switchyFolderId: e.target.value })}
                        className="w-full h-9 rounded-lg border border-input bg-background px-2.5 text-[11px]"
                      >
                        <option value="">
                          {(settings.switchyFolders || []).length > 0
                            ? "-- Select a Switchy folder --"
                            : "-- Click Sync from Switchy to load folders --"}
                        </option>
                        {(settings.switchyFolders || []).map((folder) => (
                          <option key={String(folder.id)} value={String(folder.id)}>
                            {folder.name} (#{folder.id})
                          </option>
                        ))}
                        {settings.switchyFolderId &&
                          !(settings.switchyFolders || []).some(
                            (f) => String(f.id) === String(settings.switchyFolderId)
                          ) && (
                            <option value={settings.switchyFolderId}>
                              Folder #{settings.switchyFolderId}
                            </option>
                          )}
                      </select>
                      <Input
                        value={settings.switchyFolderId || ""}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const urlMatch = raw.match(/switchy\.io\/(?:folders?\/)?(\d+)/i);
                          const cleaned = urlMatch ? urlMatch[1] : raw.replace(/[^\d]/g, "");
                          setSettings({ ...settings, switchyFolderId: cleaned });
                        }}
                        className="h-8 text-[11px] rounded-lg font-mono"
                        placeholder="e.g. 31576 or paste https://www.switchy.io/31576"
                      />
                      <p className="text-[10px] text-muted-foreground">
                        Paste a folder URL (e.g. <code className="font-mono">https://www.switchy.io/31576</code>) and the ID (<code className="font-mono">31576</code>) is extracted automatically.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Label className="text-[11px] font-bold flex items-center gap-1">
                          <Target className="h-3 w-3 text-indigo-600" />
                          Retargeting Pixels ({(settings.switchyPixels || []).length})
                        </Label>
                        <a
                          href="https://intercom.help/switchy/en/collections/1703866-find-add-retargeting-pixels-id"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-[10px] text-indigo-600 hover:underline"
                        >
                          Find Pixel ID <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      </div>

                      {(settings.switchyPixels || []).length === 0 ? (
                        <p className="text-[10px] text-muted-foreground italic">
                          No pixels attached yet. Add a pixel manually or click Sync from Switchy.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {(settings.switchyPixels || []).map((px, idx) => (
                            <div
                              key={px.id || idx}
                              className="rounded-lg border border-border/80 bg-card/80 p-2 space-y-1.5"
                            >
                              <div className="flex items-center gap-1.5">
                                <select
                                  value={px.platform || "facebook"}
                                  onChange={(e) =>
                                    handleUpdateSwitchyPixel(idx, { platform: e.target.value })
                                  }
                                  className="h-7 rounded-md border border-input bg-background px-1.5 text-[11px] shrink-0"
                                >
                                  <option value="facebook">Facebook / Meta</option>
                                  <option value="google_ads">Google Ads</option>
                                  <option value="google_analytics">Google Analytics</option>
                                  <option value="google_tag_manager">GTM</option>
                                  <option value="tiktok">TikTok</option>
                                  <option value="linkedin">LinkedIn</option>
                                  <option value="twitter">Twitter / X</option>
                                  <option value="pinterest">Pinterest</option>
                                  <option value="snapchat">Snapchat</option>
                                  <option value="quora">Quora</option>
                                  <option value="bing">Bing</option>
                                  <option value="adroll">AdRoll</option>
                                </select>
                                <Input
                                  value={px.title || ""}
                                  onChange={(e) =>
                                    handleUpdateSwitchyPixel(idx, { title: e.target.value })
                                  }
                                  className="h-7 text-[11px] rounded-md flex-1 min-w-0"
                                  placeholder="Label (e.g. Main Meta Pixel)"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleRemoveSwitchyPixel(idx)}
                                  className="h-7 w-7 rounded-md text-destructive hover:bg-destructive/10 flex items-center justify-center shrink-0 cursor-pointer"
                                  title="Remove pixel"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                              <Input
                                value={px.value || ""}
                                onChange={(e) =>
                                  handleUpdateSwitchyPixel(idx, { value: e.target.value })
                                }
                                className="h-7 text-[11px] rounded-md font-mono"
                                placeholder="Pixel ID (e.g. 123456789012345 or AW-XXXX)"
                              />
                            </div>
                          ))}
                        </div>
                      )}

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleAddSwitchyPixel}
                        className="h-7 text-[11px] rounded-lg px-2.5 border-dashed border-indigo-300 text-indigo-700 hover:bg-indigo-50 dark:text-indigo-300"
                      >
                        <Plus className="h-3 w-3 mr-1" />
                        Add Pixel ID
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {settings.linkShortenerProvider === "tinyurl" && (
                <div className="space-y-3 rounded-xl border border-indigo-200/70 bg-background/80 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                      TinyURL API v2 Configuration
                    </span>
                    <a
                      href="https://tinyurl.com/app/dev"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600 hover:underline"
                    >
                      Get Token <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] font-bold">API Token (Bearer)</Label>
                    <div className="relative">
                      <Input
                        type={showShortenerKey ? "text" : "password"}
                        value={settings.tinyurlApiKey || ""}
                        onChange={(e) => setSettings({ ...settings, tinyurlApiKey: e.target.value })}
                        className="h-9 pr-9 text-xs rounded-lg font-mono"
                        placeholder="Paste TinyURL API token"
                      />
                      <button
                        type="button"
                        onClick={() => setShowShortenerKey((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        {showShortenerKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] font-bold">Domain</Label>
                    <Input
                      value={settings.tinyurlDomain || "tinyurl.com"}
                      onChange={(e) => setSettings({ ...settings, tinyurlDomain: e.target.value })}
                      className="h-8 text-[11px] rounded-lg font-mono"
                      placeholder="tinyurl.com"
                    />
                  </div>
                </div>
              )}

              {settings.linkShortenerProvider === "bitly" && (
                <div className="space-y-3 rounded-xl border border-indigo-200/70 bg-background/80 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                      Bitly API v4 Configuration
                    </span>
                    <a
                      href="https://dev.bitly.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600 hover:underline"
                    >
                      Bitly Dev <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px] font-bold">Access Token (Bearer)</Label>
                    <div className="relative">
                      <Input
                        type={showShortenerKey ? "text" : "password"}
                        value={settings.bitlyApiKey || ""}
                        onChange={(e) => setSettings({ ...settings, bitlyApiKey: e.target.value })}
                        className="h-9 pr-9 text-xs rounded-lg font-mono"
                        placeholder="Paste Bitly generic access token"
                      />
                      <button
                        type="button"
                        onClick={() => setShowShortenerKey((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        {showShortenerKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-[11px] font-bold">Domain</Label>
                      <Input
                        value={settings.bitlyDomain || "bit.ly"}
                        onChange={(e) => setSettings({ ...settings, bitlyDomain: e.target.value })}
                        className="h-8 text-[11px] rounded-lg font-mono"
                        placeholder="bit.ly"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px] font-bold">Group GUID (Optional)</Label>
                      <Input
                        value={settings.bitlyGroupGuid || ""}
                        onChange={(e) => setSettings({ ...settings, bitlyGroupGuid: e.target.value })}
                        className="h-8 text-[11px] rounded-lg font-mono"
                        placeholder="Ba1bc23dE4F"
                      />
                    </div>
                  </div>
                </div>
              )}

              {(settings.linkShortenerProvider || "switchy") !== "none" && (
                <div className="space-y-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleTestShortener}
                    disabled={isTestingShortener}
                    className="w-full h-8 text-xs font-semibold rounded-xl border-indigo-300 text-indigo-700 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-950/40"
                  >
                    {isTestingShortener ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                        Testing {settings.linkShortenerProvider || "switchy"}...
                      </>
                    ) : (
                      <>
                        <Link2 className="h-3.5 w-3.5 mr-1.5" />
                        Test Shortener Connection
                      </>
                    )}
                  </Button>
                  {shortenerTestResult && (
                    <div
                      className={`rounded-xl border px-3 py-2 text-[11px] flex items-start gap-2 ${
                        shortenerTestResult.success
                          ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200"
                          : "border-rose-300 bg-rose-50 text-rose-800 dark:bg-rose-950/30 dark:text-rose-200"
                      }`}
                    >
                      {shortenerTestResult.success ? (
                        <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        {shortenerTestResult.success ? (
                          <div className="flex items-center justify-between gap-2">
                            <a
                              href={shortenerTestResult.shortUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-mono font-bold underline truncate"
                            >
                              {shortenerTestResult.shortUrl}
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                if (shortenerTestResult.shortUrl) {
                                  navigator.clipboard.writeText(shortenerTestResult.shortUrl);
                                  toast({ title: "Copied!", description: shortenerTestResult.shortUrl });
                                }
                              }}
                              className="shrink-0 cursor-pointer"
                              title="Copy short link"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <span>{shortenerTestResult.error}</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Live Interactive Preview (7 cols) */}
        <div className="xl:col-span-7 space-y-3 sticky top-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-purple-600" /> Real-time Invoice Preview
            </span>
            <div className="flex items-center gap-1 rounded-xl border bg-muted/60 p-1">
              <button
                type="button"
                onClick={() => setPreviewMode("commercial")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  previewMode === "commercial"
                    ? "bg-white dark:bg-card text-purple-700 shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Commercial Invoice
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode("pos")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  previewMode === "pos"
                    ? "bg-white dark:bg-card text-emerald-700 shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                POS Invoice
              </button>
            </div>
          </div>

          <div className="p-4 sm:p-6 bg-slate-100/80 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-inner overflow-hidden">
            <StoreInvoice 
              order={MOCK_PREVIEW_ORDER} 
              settings={settings} 
              showActions={true}
              previewType={previewMode}
            />
          </div>
        </div>
      </div>

      {/* Bottom Save Bar */}
      <div className="sticky bottom-3 z-20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card/95 backdrop-blur-md px-4 sm:px-5 py-3.5 shadow-lg shadow-purple-950/5">
        <p className="text-xs text-muted-foreground font-medium">
          Remember to save your invoice template, Google Reviews, and link shortener changes.
        </p>
        <div className="flex items-center gap-2.5 sm:ml-auto w-full sm:w-auto justify-end">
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
    </div>
  );
}
