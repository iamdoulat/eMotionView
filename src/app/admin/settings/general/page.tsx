"use client";

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { useForm, type SubmitHandler, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { cn } from "@/lib/utils";
import { parseTawkChatUrl } from '@/lib/tawk';
import {
  Loader2,
  Store,
  Search,
  Link2,
  ShieldCheck,
  KeyRound,
  Upload,
  Globe,
  ExternalLink,
  Eye,
  Check,
  AlertCircle,
  FileCode,
  Image as ImageIcon,
  Cloud,
  CheckCircle2,
  Smartphone,
  Wrench,
  MessageSquare,
  Languages,
  Palette,
  Sun,
  Moon,
  Monitor
} from "lucide-react";
import { doc, getDoc, setDoc } from '@/lib/db';
import { uploadFile, getFileUrl } from '@/lib/r2';
import { useToast } from '@/hooks/use-toast';
import { applyAppTheme } from '@/lib/theme-client';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';

const generalSettingsSchema = z.object({
  // Store Identity
  storeName: z.string().min(1, 'Store Name is required'),
  companyName: z.string().min(1, 'Legal Company Name is required'),
  storeTagline: z.string().optional().default(''),
  storeDescription: z.string().optional().default(''),
  logo: z.string().optional().default(''),
  logoWidth: z.coerce.number().int().min(60, 'Min 60px').max(360, 'Max 360px').default(180),
  logoHeight: z.coerce.number().int().min(24, 'Min 24px').max(80, 'Max 80px').default(54),
  favicon: z.string().optional().default(''),
  pwaAppName: z.string().optional().default(''),
  pwaShortName: z.string().optional().default(''),
  pwaLogo: z.string().optional().default(''),
  address: z.string().min(1, 'Address is required'),
  phone: z.string().min(1, 'Phone number is required'),
  email: z.string().email('A valid email is required'),
  contactNotificationEmail: z.string().email('Must be a valid email').or(z.literal('')).optional().default(''),

  // SEO & Browser Titles
  browserTitle: z.string().min(1, 'Browser Title is required'),
  titleSeparator: z.string().default('|'),
  seoDescription: z.string().optional().default(''),
  seoKeywords: z.string().optional().default(''),
  canonicalUrl: z.string().url('Must be a valid URL (e.g. https://yourdomain.com)').or(z.literal('')).optional().default(''),
  robotsIndex: z.boolean().default(true),
  ogImage: z.string().optional().default(''),
  sitemapEnabled: z.boolean().default(true),
  sitemapUrl: z.string().default('/sitemap.xml'),

  // Permalinks
  permalinkProductStructure: z.string().default('/products/[slug]'),
  permalinkCategoryStructure: z.string().default('/category/[slug]'),
  trailingSlash: z.boolean().default(false),

  // Security & Captcha
  captchaEnabled: z.boolean().default(false),
  captchaProvider: z.enum(['turnstile', 'recaptcha-v2', 'recaptcha-v3']).default('turnstile'),
  captchaSiteKey: z.string().optional().default(''),
  captchaSecretKey: z.string().optional().default(''),
  captchaOnLogin: z.boolean().default(true),
  captchaOnRegister: z.boolean().default(true),
  captchaOnCheckout: z.boolean().default(false),

  // Social Login Configuration
  googleLoginEnabled: z.boolean().default(true),
  googleClientId: z.string().optional().default(''),
  googleClientSecret: z.string().optional().default(''),
  facebookLoginEnabled: z.boolean().default(false),
  facebookAppId: z.string().optional().default(''),
  facebookAppSecret: z.string().optional().default(''),

  // Maintenance Mode
  maintenanceMode: z.boolean().default(false),
  maintenanceTitle: z.string().optional().default('Site Under Construction'),
  maintenanceMessage: z.string().optional().default('We are currently performing scheduled maintenance and upgrading our store. Please check back shortly!'),
  maintenanceEstimatedTime: z.string().optional().default(''),
  maintenanceAllowAdminAccess: z.boolean().default(true),

  // Live Chat (Tawk.to or WhatsApp — only one active at a time)
  liveChatProvider: z.enum(['tawk', 'whatsapp', 'none']).default('tawk'),
  tawkEnabled: z.boolean().default(false),
  tawkChatUrl: z.string().optional().default(''),
  whatsappChatUrl: z.string().optional().default(''),

  // Website Localization & Default Theme
  defaultLanguage: z
    .string()
    .trim()
    .min(2, 'Enter a valid language code (e.g. en, bn, en-US)')
    .max(12, 'Language code must be 12 characters or fewer')
    .regex(/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/, 'Use a valid language code like en, bn, en-US, ar')
    .default('en'),
  defaultTheme: z.enum(['light', 'dark', 'system']).default('system'),
});

type GeneralSettingsFormData = z.infer<typeof generalSettingsSchema>;

const defaultSettings: GeneralSettingsFormData = {
  storeName: 'eMotionView',
  companyName: 'eMotionView Ltd.',
  storeTagline: 'Biggest Smart Gadget & SmartPhone Collection',
  storeDescription: 'Your premier destination for authentic smartwatches, audio gear, phones, and modern smart lifestyle gadgets in Bangladesh.',
  logo: '/api/r2/proxy?key=general%2F1780921429643-motion-logo.webp',
  logoWidth: 180,
  logoHeight: 54,
  favicon: '/api/r2/proxy?key=general%2Ffavicon-1795715649669.ico',
  pwaAppName: 'eMotionView',
  pwaShortName: 'eMotionView',
  pwaLogo: '/icon-512.png',
  address: '10/25 Eastern Plaza, Hatirpool, Dhaka-1205',
  phone: '09677460460',
  email: 'motionview22@gmail.com.bd',
  contactNotificationEmail: 'motionview22@gmail.com.bd',

  browserTitle: 'Authorized Gadget Distributor in Bangladesh | eMotionView',
  titleSeparator: '|',
  seoDescription: 'Buy original smartwatches, earbuds, chargers & power banks from authorized global brands. Official warranty, COD and EMI for shoppers and retailers in Bangladesh.',
  seoKeywords: 'authorized gadget distributor bangladesh, original smartwatch price in bangladesh, earbuds, power bank, charger, anker, amazfit, xiaomi, oneplus, motion view, emotionview',
  canonicalUrl: 'https://emotionview.com.bd',
  robotsIndex: true,
  ogImage: '',
  sitemapEnabled: true,
  sitemapUrl: '/sitemap.xml',

  permalinkProductStructure: '/products/[slug]',
  permalinkCategoryStructure: '/category/[slug]',
  trailingSlash: false,

  captchaEnabled: false,
  captchaProvider: 'turnstile',
  captchaSiteKey: '',
  captchaSecretKey: '',
  captchaOnLogin: true,
  captchaOnRegister: true,
  captchaOnCheckout: false,

  googleLoginEnabled: true,
  googleClientId: '',
  googleClientSecret: '',
  facebookLoginEnabled: false,
  facebookAppId: '',
  facebookAppSecret: '',

  maintenanceMode: false,
  maintenanceTitle: 'Site Under Construction',
  maintenanceMessage: 'We are currently performing scheduled maintenance and upgrading our store. Please check back shortly!',
  maintenanceEstimatedTime: '',
  maintenanceAllowAdminAccess: true,

  liveChatProvider: 'tawk',
  tawkEnabled: false,
  tawkChatUrl: '',
  whatsappChatUrl: '',

  defaultLanguage: 'en',
  defaultTheme: 'system',
};

export default function GeneralSettingsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(true);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isUploadingFavicon, setIsUploadingFavicon] = useState(false);
  const [isUploadingPwaLogo, setIsUploadingPwaLogo] = useState(false);
  const [isUploadingOg, setIsUploadingOg] = useState(false);
  const [activeTab, setActiveTab] = useState('store');

  const form = useForm<GeneralSettingsFormData>({
    resolver: zodResolver(generalSettingsSchema),
    defaultValues: defaultSettings,
  });

  const { reset, handleSubmit, watch, setValue, formState: { isSubmitting, isDirty } } = form;

  const currentLogo = watch('logo');
  const currentLogoWidth = Math.min(360, Math.max(60, Number(watch('logoWidth')) || 180));
  const currentLogoHeight = Math.min(80, Math.max(24, Number(watch('logoHeight')) || 54));
  const currentFavicon = watch('favicon');
  const currentPwaLogo = watch('pwaLogo');
  const currentOgImage = watch('ogImage');
  const currentStoreName = watch('storeName') || 'eMotionView';
  const currentMaintenanceMode = watch('maintenanceMode');
  const currentLiveChatProvider = watch('liveChatProvider') || (watch('tawkEnabled') ? 'tawk' : 'none');
  const currentTawkEnabled = watch('tawkEnabled');
  const currentTawkChatUrl = watch('tawkChatUrl') || '';
  const currentWhatsappChatUrl = watch('whatsappChatUrl') || '';
  const envWhatsappUrl = process.env.NEXT_PUBLIC_WHATSAPP_CHAT_URL || '';
  const parsedTawk = parseTawkChatUrl(currentTawkChatUrl);
  const currentPwaAppName = watch('pwaAppName') || currentStoreName;
  const currentPwaShortName = watch('pwaShortName') || currentPwaAppName;
  const currentBrowserTitle = watch('browserTitle') || 'Authorized Gadget Distributor in Bangladesh | eMotionView';
  const currentSeoDescription = watch('seoDescription') || '';
  const currentCanonicalUrl = watch('canonicalUrl') || 'https://emotionview.com.bd';

  useEffect(() => {
    const fetchSettings = async () => {
      setIsLoading(true);
      try {
        const docRef = doc({} as any, 'settings', 'general');
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = docSnap.data();
          const {
            aiEnabled: _ae,
            aiProviderName: _apn,
            aiBaseUrl: _abu,
            aiApiKey: _aak,
            aiDefaultModel: _adm,
            aiProviders: _ap,
            ...nonAiData
          } = data;

          const merged: GeneralSettingsFormData = {
            ...defaultSettings,
            ...nonAiData,
            storeName: data.storeName || data.companyName || defaultSettings.storeName,
            companyName: data.companyName || defaultSettings.companyName,
            logoWidth:
              typeof data.logoWidth === 'number' && data.logoWidth >= 60 && data.logoWidth <= 360
                ? Math.round(data.logoWidth)
                : defaultSettings.logoWidth,
            logoHeight:
              typeof data.logoHeight === 'number' && data.logoHeight >= 24 && data.logoHeight <= 80
                ? Math.round(data.logoHeight)
                : defaultSettings.logoHeight,
            defaultLanguage:
              (typeof data.defaultLanguage === 'string' && data.defaultLanguage.trim()) ||
              defaultSettings.defaultLanguage,
            defaultTheme:
              data.defaultTheme === 'light' ||
              data.defaultTheme === 'dark' ||
              data.defaultTheme === 'system'
                ? data.defaultTheme
                : defaultSettings.defaultTheme,
          };
          reset(merged);
        } else {
          reset(defaultSettings);
        }
      } catch (error) {
        console.error("Failed to fetch general settings:", error);
        toast({ variant: 'destructive', title: 'Error', description: 'Could not load general settings.' });
      } finally {
        setIsLoading(false);
      }
    };
    fetchSettings();
  }, [reset, toast]);

  const handleFileUpload = async (
    file: File,
    type: 'logo' | 'favicon' | 'ogImage' | 'pwaLogo',
    setUploading: (v: boolean) => void
  ) => {
    setUploading(true);
    try {
      const ext = file.name.split('.').pop() || 'png';
      const path = `general/${type}-${Date.now()}.${ext}`;
      const uploadedUrl = await uploadFile(path, file, file.type);
      const finalUrl = uploadedUrl || await getFileUrl(path);
      setValue(type, finalUrl, { shouldDirty: true });
      toast({
        title: 'Uploaded Successfully',
        description: `${type.toUpperCase()} file has been uploaded and updated.`,
      });
    } catch (err: any) {
      console.error(`Upload error for ${type}:`, err);
      toast({
        variant: 'destructive',
        title: 'Upload Failed',
        description: err.message || 'Could not upload file to storage.',
      });
    } finally {
      setUploading(false);
    }
  };

  const onSubmit: SubmitHandler<GeneralSettingsFormData> = async (data) => {
    const tawkParsed = parseTawkChatUrl(data.tawkChatUrl);
    if (data.liveChatProvider === 'tawk' && !tawkParsed) {
      setActiveTab('store');
      toast({
        variant: 'destructive',
        title: 'Invalid Tawk.to Chat URL',
        description: 'Please enter a valid Tawk.to chat URL (e.g. https://tawk.to/chat/PROPERTY_ID/WIDGET_ID) before enabling Tawk.to.',
      });
      return;
    }

    try {
      const payload: GeneralSettingsFormData = {
        ...data,
        liveChatProvider: data.liveChatProvider || 'none',
        tawkEnabled: data.liveChatProvider === 'tawk' && Boolean(tawkParsed),
        tawkChatUrl: tawkParsed ? tawkParsed.directChatUrl : (data.tawkChatUrl || '').trim(),
        whatsappChatUrl: (data.whatsappChatUrl || '').trim(),
      };

      const docRef = doc({} as any, 'settings', 'general');
      await setDoc(docRef, payload, { merge: true });

      // Sync language code, store name, and default theme on the live document
      if (typeof document !== 'undefined') {
        const nextStoreName = (payload.storeName || payload.companyName || '').trim();
        document.documentElement.lang = payload.defaultLanguage || 'en';
        document.documentElement.dataset.defaultTheme = payload.defaultTheme || 'system';
        if (nextStoreName) {
          document.documentElement.dataset.storeName = nextStoreName;
          try {
            localStorage.setItem('eMV_storeName', nextStoreName);
          } catch {}
          window.dispatchEvent(
            new CustomEvent('store:branding-updated', { detail: { storeName: nextStoreName } })
          );
        }
        if (form.formState.dirtyFields.defaultTheme) {
          try {
            localStorage.removeItem('theme');
          } catch {}
          const resolvedIsDark =
            payload.defaultTheme === 'dark' ||
            (payload.defaultTheme === 'system' &&
              window.matchMedia('(prefers-color-scheme: dark)').matches);
          applyAppTheme(resolvedIsDark ? 'dark' : 'light', { persist: false, clearCache: true });
        }
      }

      reset(payload);
      router.refresh();
      toast({
        title: 'Settings Saved',
        description: 'All store, SEO, permalink, captcha, social login, and maintenance settings have been saved to database.',
      });
    } catch (error) {
      console.error("Error saving general settings:", error);
      toast({ variant: 'destructive', title: 'Error', description: 'Could not save general settings.' });
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <Skeleton className="h-8 w-1/3" />
            <Skeleton className="h-4 w-1/2" />
          </CardHeader>
          <CardContent className="space-y-6">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <Form {...form}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Header with White Background */}
        <div className="bg-white dark:bg-card border border-border/80 rounded-xl p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">General &amp; SEO Settings</h1>
              {currentMaintenanceMode && (
                <Badge className="bg-amber-500 hover:bg-amber-600 text-amber-950 font-semibold gap-1">
                  <Wrench className="h-3 w-3" /> Maintenance Mode Active
                </Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground mt-1">
              Configure store identity, maintenance mode, browser titles, SEO criteria, permalinks, captcha, and social authentication.
            </p>
          </div>
          <Button
            type="submit"
            disabled={isSubmitting}
            className="min-w-[140px] shrink-0 bg-primary text-primary-foreground hover:bg-primary/90 font-medium shadow-xs"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Check className="mr-2 h-4 w-4" />
                Save Changes
              </>
            )}
          </Button>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 sm:gap-3 bg-transparent p-0 h-auto">
            <TabsTrigger
              value="store"
              className="py-2.5 px-3 sm:px-4 rounded-lg font-medium transition-all duration-200 border-2 border-blue-600 bg-white text-foreground hover:bg-blue-50/80 hover:text-blue-700 dark:bg-card dark:border-blue-500 dark:text-foreground dark:hover:bg-blue-950/40 data-[state=active]:!bg-blue-600 data-[state=active]:!text-white data-[state=active]:!border-blue-600 data-[state=active]:shadow-md cursor-pointer text-xs sm:text-sm"
            >
              <Store className="h-4 w-4 mr-2 shrink-0" /> Store Identity
            </TabsTrigger>
            <TabsTrigger
              value="seo"
              className="py-2.5 px-3 sm:px-4 rounded-lg font-medium transition-all duration-200 border-2 border-blue-600 bg-white text-foreground hover:bg-blue-50/80 hover:text-blue-700 dark:bg-card dark:border-blue-500 dark:text-foreground dark:hover:bg-blue-950/40 data-[state=active]:!bg-blue-600 data-[state=active]:!text-white data-[state=active]:!border-blue-600 data-[state=active]:shadow-md cursor-pointer text-xs sm:text-sm"
            >
              <Search className="h-4 w-4 mr-2 shrink-0" /> SEO & Titles
            </TabsTrigger>
            <TabsTrigger
              value="permalinks"
              className="py-2.5 px-3 sm:px-4 rounded-lg font-medium transition-all duration-200 border-2 border-blue-600 bg-white text-foreground hover:bg-blue-50/80 hover:text-blue-700 dark:bg-card dark:border-blue-500 dark:text-foreground dark:hover:bg-blue-950/40 data-[state=active]:!bg-blue-600 data-[state=active]:!text-white data-[state=active]:!border-blue-600 data-[state=active]:shadow-md cursor-pointer text-xs sm:text-sm"
            >
              <Link2 className="h-4 w-4 mr-2 shrink-0" /> Permalinks
            </TabsTrigger>
            <TabsTrigger
              value="security"
              className="py-2.5 px-3 sm:px-4 rounded-lg font-medium transition-all duration-200 border-2 border-blue-600 bg-white text-foreground hover:bg-blue-50/80 hover:text-blue-700 dark:bg-card dark:border-blue-500 dark:text-foreground dark:hover:bg-blue-950/40 data-[state=active]:!bg-blue-600 data-[state=active]:!text-white data-[state=active]:!border-blue-600 data-[state=active]:shadow-md cursor-pointer text-xs sm:text-sm"
            >
              <ShieldCheck className="h-4 w-4 mr-2 shrink-0" /> Captcha
            </TabsTrigger>
            <TabsTrigger
              value="social"
              className="py-2.5 px-3 sm:px-4 rounded-lg font-medium transition-all duration-200 border-2 border-blue-600 bg-white text-foreground hover:bg-blue-50/80 hover:text-blue-700 dark:bg-card dark:border-blue-500 dark:text-foreground dark:hover:bg-blue-950/40 data-[state=active]:!bg-blue-600 data-[state=active]:!text-white data-[state=active]:!border-blue-600 data-[state=active]:shadow-md cursor-pointer text-xs sm:text-sm"
            >
              <KeyRound className="h-4 w-4 mr-2 shrink-0" /> Social Login
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: Store Identity & Branding */}
          <TabsContent value="store" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-xl flex items-center gap-2">
                  <Store className="h-5 w-5 text-primary" /> Store Information & Branding
                </CardTitle>
                <CardDescription>
                  Manage store name, logo, favicon, tagline, and customer contact details.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="storeName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Store Name</FormLabel>
                        <FormControl>
                          <Input placeholder="eMotionView" {...field} />
                        </FormControl>
                        <FormDescription>Displayed across headers, order invoices, and notifications.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="companyName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Company / Legal Business Name</FormLabel>
                        <FormControl>
                          <Input placeholder="eMotionView Ltd." {...field} />
                        </FormControl>
                        <FormDescription>Used for legal terms, warranty documents, and footer copyright.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="storeTagline"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Store Tagline / Slogan</FormLabel>
                      <FormControl>
                        <Input placeholder="The Biggest Smart Gadget & Smartphone Collection" {...field} />
                      </FormControl>
                      <FormDescription>Displayed in topbar notification strips and subheaders.</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="storeDescription"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Store Description</FormLabel>
                      <FormControl>
                        <Textarea
                          rows={3}
                          placeholder="Your premier destination for authentic smartwatches, audio gear, and lifestyle gadgets..."
                          {...field}
                        />
                      </FormControl>
                      <FormDescription>Default description for social sharing and search engines.</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <Separator />

                {/* Logos and Favicon */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                  {/* Header Logo */}
                  <div className="space-y-4 p-4 rounded-lg border bg-card">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <Label className="text-base font-semibold">Header Logo</Label>
                        <p className="text-xs text-muted-foreground mt-0.5">Recommended format: Transparent PNG or WebP (max 350x90px)</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline" className="font-mono text-[11px]">
                          {currentLogoWidth} × {currentLogoHeight}px
                        </Badge>
                        <Badge variant="secondary">Header</Badge>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center gap-4 p-4 border rounded-md bg-secondary/30">
                      <div
                        className="relative rounded-md border bg-background flex items-center justify-center overflow-hidden p-2 shrink-0 max-w-full"
                        style={{
                          width: `${Math.min(currentLogoWidth + 16, 230)}px`,
                          height: `${Math.min(currentLogoHeight + 16, 92)}px`,
                        }}
                      >
                        {currentLogo ? (
                          <div
                            className="relative max-w-full max-h-full"
                            style={{
                              width: `${Math.min(currentLogoWidth, 214)}px`,
                              height: `${Math.min(currentLogoHeight, 76)}px`,
                            }}
                          >
                            <Image
                              src={currentLogo}
                              alt="Store Logo"
                              fill
                              sizes="214px"
                              className="object-contain"
                              unoptimized
                            />
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">No Logo</span>
                        )}
                      </div>
                      <div className="flex-1 w-full space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="cursor-pointer">
                            <Button type="button" variant="outline" size="sm" disabled={isUploadingLogo} asChild>
                              <span>
                                {isUploadingLogo ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
                                Upload New Logo
                              </span>
                            </Button>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleFileUpload(file, 'logo', setIsUploadingLogo);
                              }}
                            />
                          </label>
                          {(currentLogoWidth !== 180 || currentLogoHeight !== 54) && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setValue('logoWidth', 180, { shouldDirty: true });
                                setValue('logoHeight', 54, { shouldDirty: true });
                              }}
                              className="text-xs h-8 cursor-pointer"
                            >
                              Reset (180×54)
                            </Button>
                          )}
                        </div>
                        <Input
                          placeholder="Or paste direct image URL"
                          value={currentLogo || ''}
                          onChange={(e) => setValue('logo', e.target.value, { shouldDirty: true })}
                          className="text-xs h-8"
                        />
                        <div className="grid grid-cols-2 gap-3 pt-1">
                          <FormField
                            control={form.control}
                            name="logoWidth"
                            render={({ field }) => (
                              <FormItem className="space-y-1">
                                <FormLabel className="text-xs">Desktop Width (px)</FormLabel>
                                <FormControl>
                                  <Input
                                    type="number"
                                    min={60}
                                    max={360}
                                    step={2}
                                    className="h-8 text-xs"
                                    {...field}
                                    onChange={(e) => field.onChange(e.target.value === '' ? '' : Number(e.target.value))}
                                  />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={form.control}
                            name="logoHeight"
                            render={({ field }) => (
                              <FormItem className="space-y-1">
                                <FormLabel className="text-xs">Desktop Height (px)</FormLabel>
                                <FormControl>
                                  <Input
                                    type="number"
                                    min={24}
                                    max={80}
                                    step={2}
                                    className="h-8 text-xs"
                                    {...field}
                                    onChange={(e) => field.onChange(e.target.value === '' ? '' : Number(e.target.value))}
                                  />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Browser Favicon */}
                  <div className="space-y-4 p-4 rounded-lg border bg-card">
                    <div className="flex items-center justify-between">
                      <div>
                        <Label className="text-base font-semibold">Browser Favicon</Label>
                        <p className="text-xs text-muted-foreground mt-0.5">Recommended format: 32x32 or 64x64 PNG or ICO</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {currentFavicon && (currentFavicon.includes('/api/r2/') || currentFavicon.includes('r2.')) && (
                          <Badge variant="outline" className="border-blue-600/40 text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/30 text-[10px] flex items-center">
                            <Cloud className="h-3 w-3 mr-1" /> R2 Storage
                          </Badge>
                        )}
                        <Badge variant="secondary">Browser Tab</Badge>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center gap-4 p-4 border rounded-md bg-secondary/30">
                      {/* Browser tab mockup preview */}
                      <div className="w-48 rounded-t-lg border bg-background px-3 py-2 shadow-xs flex items-center gap-2">
                        <div className="relative h-4 w-4 shrink-0 flex items-center justify-center">
                          {currentFavicon ? (
                            <Image
                              src={currentFavicon}
                              alt="Favicon"
                              width={16}
                              height={16}
                              className="h-4 w-4 object-contain"
                              unoptimized
                            />
                          ) : (
                            <Globe className="h-3.5 w-3.5 text-muted-foreground" />
                          )}
                        </div>
                        <span className="text-[11px] truncate font-medium text-foreground">
                          {currentStoreName}
                        </span>
                      </div>

                      <div className="flex-1 w-full space-y-2">
                        <div className="flex items-center gap-2">
                          <label className="cursor-pointer">
                            <Button type="button" variant="outline" size="sm" disabled={isUploadingFavicon} asChild className="border-blue-600/50 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40">
                              <span>
                                {isUploadingFavicon ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
                                Upload Favicon to R2
                              </span>
                            </Button>
                            <input
                              type="file"
                              accept="image/x-icon,image/png,image/svg+xml,image/vnd.microsoft.icon"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleFileUpload(file, 'favicon', setIsUploadingFavicon);
                              }}
                            />
                          </label>
                        </div>
                        <Input
                          placeholder="Favicon URL stored on Cloudflare R2 (/api/r2/proxy?key=...)"
                          value={currentFavicon || ''}
                          onChange={(e) => setValue('favicon', e.target.value, { shouldDirty: true })}
                          className="text-xs h-8"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Progressive Web App (PWA) */}
                <div className="space-y-4 p-5 rounded-lg border bg-card">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="h-9 w-9 rounded-lg bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
                        <Smartphone className="h-5 w-5" />
                      </div>
                      <div>
                        <Label className="text-base font-semibold">Progressive Web App (PWA)</Label>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Configure the installable App Name and App Icon shown on Android, iOS, and Desktop home screens.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {currentPwaLogo && (currentPwaLogo.includes('/api/r2/') || currentPwaLogo.includes('r2.')) && (
                        <Badge variant="outline" className="border-blue-600/40 text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/30 text-[10px] flex items-center">
                          <Cloud className="h-3 w-3 mr-1" /> R2 Storage
                        </Badge>
                      )}
                      <Badge variant="secondary">Installable App</Badge>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-1">
                    {/* PWA App Name & Short Name */}
                    <div className="space-y-4">
                      <FormField
                        control={form.control}
                        name="pwaAppName"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>PWA App Name</FormLabel>
                            <FormControl>
                              <Input placeholder="e.g. eMotionView" {...field} />
                            </FormControl>
                            <FormDescription className="text-xs">
                              Full application name displayed on the install prompt and splash screen. Defaults to Store Name if blank.
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="pwaShortName"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>PWA Short Name</FormLabel>
                            <FormControl>
                              <Input placeholder="e.g. eMotionView" maxLength={20} {...field} />
                            </FormControl>
                            <FormDescription className="text-xs">
                              Compact label shown beneath the app icon on mobile home screens (recommended 12–15 characters).
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    {/* PWA App Logo Upload & Preview */}
                    <div className="space-y-3">
                      <Label className="text-sm font-medium">PWA App Icon / Logo</Label>
                      <div className="flex flex-col sm:flex-row items-center gap-4 p-4 border rounded-md bg-secondary/30">
                        {/* Mobile Home Screen Icon Mockup */}
                        <div className="flex flex-col items-center gap-1.5 shrink-0">
                          <div className="h-16 w-16 rounded-2xl border bg-background shadow-sm flex items-center justify-center overflow-hidden p-1.5">
                            {currentPwaLogo ? (
                              <Image
                                src={currentPwaLogo}
                                alt="PWA App Icon"
                                width={56}
                                height={56}
                                className="h-full w-full object-contain rounded-xl"
                                unoptimized
                              />
                            ) : (
                              <Smartphone className="h-6 w-6 text-muted-foreground" />
                            )}
                          </div>
                          <span className="text-[11px] font-medium text-muted-foreground max-w-[84px] truncate text-center">
                            {currentPwaShortName}
                          </span>
                        </div>

                        <div className="flex-1 w-full space-y-2">
                          <div className="flex items-center gap-2">
                            <label className="cursor-pointer">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isUploadingPwaLogo}
                                asChild
                                className="border-purple-600/50 text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-950/40"
                              >
                                <span>
                                  {isUploadingPwaLogo ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
                                  Upload PWA Logo
                                </span>
                              </Button>
                              <input
                                type="file"
                                accept="image/png,image/webp,image/jpeg"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) handleFileUpload(file, 'pwaLogo', setIsUploadingPwaLogo);
                                }}
                              />
                            </label>
                          </div>
                          <Input
                            placeholder="PWA Icon URL (/icon-512.png or /api/r2/proxy?key=...)"
                            value={currentPwaLogo || ''}
                            onChange={(e) => setValue('pwaLogo', e.target.value, { shouldDirty: true })}
                            className="text-xs h-8"
                          />
                          <p className="text-[11px] text-muted-foreground">
                            Recommended: Square 512×512 PNG (works for both 192px & 512px install icons).
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <Separator />

                {/* Contact Information */}
                <div className="space-y-4">
                  <h3 className="text-base font-semibold">Store Contact & Location</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormField
                      control={form.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Customer Support Email</FormLabel>
                          <FormControl>
                            <Input type="email" placeholder="support@emotionview.com.bd" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="phone"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Hotline / Phone Number</FormLabel>
                          <FormControl>
                            <Input placeholder="09677460460" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="contactNotificationEmail"
                      render={({ field }) => (
                        <FormItem className="md:col-span-2">
                          <FormLabel>Designated Contact Form Notification Email</FormLabel>
                          <FormControl>
                            <Input type="email" placeholder="admin@emotionview.com.bd (Leave empty to use Customer Support Email)" {...field} />
                          </FormControl>
                          <FormDescription className="text-xs">
                            Inquiries submitted via the customer-facing /contact page are automatically forwarded to this address.
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <FormField
                    control={form.control}
                    name="address"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Official Physical Address</FormLabel>
                        <FormControl>
                          <Textarea placeholder="10/25 Eastern Plaza, Hatirpool, Dhaka-1205" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <Separator />

                {/* Website Language & Default Theme */}
                <div className="space-y-4">
                  <div>
                    <h3 className="text-base font-semibold flex items-center gap-2">
                      <Palette className="h-4 w-4 text-primary" />
                      <span>Website Language &amp; Default Theme</span>
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Configure the default HTML document language code and initial theme appearance for visitors.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                    {/* Default Language Code */}
                    <div className="space-y-4 p-5 rounded-lg border bg-card">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="h-8 w-8 rounded-md bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                            <Languages className="h-4 w-4" />
                          </div>
                          <div>
                            <Label className="text-sm font-semibold">Default Website Language</Label>
                            <p className="text-xs text-muted-foreground">Sets the HTML lang attribute for browsers &amp; SEO</p>
                          </div>
                        </div>
                        <Badge variant="outline" className="font-mono text-[11px] shrink-0">
                          lang=&quot;{watch('defaultLanguage') || 'en'}&quot;
                        </Badge>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label htmlFor="language-preset" className="text-xs font-medium text-muted-foreground">
                            Quick Select Language
                          </Label>
                          <Select
                            value={
                              ['en', 'bn', 'en-US', 'ar', 'hi', 'ur', 'es', 'fr', 'de', 'ms', 'id', 'ja', 'ko', 'zh'].includes(
                                watch('defaultLanguage') || ''
                              )
                                ? watch('defaultLanguage')
                                : 'custom'
                            }
                            onValueChange={(val) => {
                              if (val !== 'custom') {
                                setValue('defaultLanguage', val, { shouldValidate: true, shouldDirty: true });
                              }
                            }}
                          >
                            <SelectTrigger id="language-preset" className="h-9 text-xs sm:text-sm">
                              <SelectValue placeholder="Choose language" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="en">en — English</SelectItem>
                              <SelectItem value="bn">bn — Bengali (বাংলা)</SelectItem>
                              <SelectItem value="en-US">en-US — English (US)</SelectItem>
                              <SelectItem value="ar">ar — Arabic (العربية)</SelectItem>
                              <SelectItem value="hi">hi — Hindi (हिन्दी)</SelectItem>
                              <SelectItem value="ur">ur — Urdu (اردو)</SelectItem>
                              <SelectItem value="es">es — Spanish</SelectItem>
                              <SelectItem value="fr">fr — French</SelectItem>
                              <SelectItem value="de">de — German</SelectItem>
                              <SelectItem value="ms">ms — Malay</SelectItem>
                              <SelectItem value="id">id — Indonesian</SelectItem>
                              <SelectItem value="ja">ja — Japanese</SelectItem>
                              <SelectItem value="ko">ko — Korean</SelectItem>
                              <SelectItem value="zh">zh — Chinese</SelectItem>
                              <SelectItem value="custom">Custom ISO Code...</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <FormField
                          control={form.control}
                          name="defaultLanguage"
                          render={({ field }) => (
                            <FormItem className="space-y-1.5">
                              <FormLabel className="text-xs font-medium text-muted-foreground">
                                Language Code (ISO / BCP-47)
                              </FormLabel>
                              <FormControl>
                                <Input placeholder="en" className="h-9 font-mono text-xs sm:text-sm" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>

                    {/* Default Theme Color Mode */}
                    <div className="space-y-4 p-5 rounded-lg border bg-card">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="h-8 w-8 rounded-md bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                            <Palette className="h-4 w-4" />
                          </div>
                          <div>
                            <Label className="text-sm font-semibold">Default Theme Color</Label>
                            <p className="text-xs text-muted-foreground">Initial color mode before manual visitor toggle</p>
                          </div>
                        </div>
                        <Badge variant="outline" className="capitalize text-[11px] shrink-0">
                          {watch('defaultTheme') || 'system'}
                        </Badge>
                      </div>

                      <FormField
                        control={form.control}
                        name="defaultTheme"
                        render={({ field }) => (
                          <FormItem>
                            <FormControl>
                              <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-label="Default Theme Color">
                                {[
                                  {
                                    value: 'light' as const,
                                    label: 'Light',
                                    desc: 'Bright canvas',
                                    Icon: Sun,
                                  },
                                  {
                                    value: 'dark' as const,
                                    label: 'Dark',
                                    desc: 'Dark canvas',
                                    Icon: Moon,
                                  },
                                  {
                                    value: 'system' as const,
                                    label: 'System',
                                    desc: 'Follow OS',
                                    Icon: Monitor,
                                  },
                                ].map(({ value, label, desc, Icon }) => {
                                  const isSelected = field.value === value;
                                  return (
                                    <button
                                      key={value}
                                      type="button"
                                      role="radio"
                                      aria-checked={isSelected}
                                      onClick={() => field.onChange(value)}
                                      className={cn(
                                        'flex flex-col items-center justify-center gap-1.5 rounded-lg border p-3 text-center transition-all cursor-pointer',
                                        isSelected
                                          ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary/30 shadow-xs'
                                          : 'border-border bg-background hover:bg-muted/60 text-foreground'
                                      )}
                                    >
                                      <Icon className="h-4 w-4 shrink-0" />
                                      <span className="text-xs font-semibold leading-none">{label}</span>
                                      <span className="text-[10px] text-muted-foreground leading-none">{desc}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  </div>
                </div>

                <Separator />

                {/* Maintenance Mode & Live Chat (Tawk.to) */}
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
                {/* Maintenance Mode / Site Under Construction */}
                <div className={cn(
                  "space-y-4 p-5 rounded-lg border transition-colors",
                  currentMaintenanceMode
                    ? "border-amber-500/60 bg-amber-50/40 dark:bg-amber-950/20"
                    : "bg-card"
                )}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <div className={cn(
                        "h-9 w-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5",
                        currentMaintenanceMode
                          ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                          : "bg-muted text-muted-foreground"
                      )}>
                        <Wrench className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <Label className="text-base font-semibold">Maintenance Mode (Under Construction)</Label>
                          <Badge
                            variant={currentMaintenanceMode ? "default" : "secondary"}
                            className={currentMaintenanceMode ? "bg-amber-500 text-amber-950 hover:bg-amber-500" : ""}
                          >
                            {currentMaintenanceMode ? "Active — Storefront Hidden" : "Off — Storefront Live"}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          When enabled, storefront visitors see a dedicated Maintenance / Under Construction page while <code className="font-mono">/admin</code> and <code className="font-mono">/sign-in</code> stay accessible. Click <strong>Save Changes</strong> above to apply.
                        </p>
                      </div>
                    </div>
                    <FormField
                      control={form.control}
                      name="maintenanceMode"
                      render={({ field }) => (
                        <FormItem className="flex items-center gap-2 space-y-0 shrink-0">
                          <FormControl>
                            <Switch
                              checked={Boolean(field.value)}
                              onCheckedChange={field.onChange}
                              aria-label="Enable Maintenance Mode"
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-border/60">
                    <FormField
                      control={form.control}
                      name="maintenanceTitle"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Maintenance Headline</FormLabel>
                          <FormControl>
                            <Input placeholder="Site Under Construction" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="maintenanceEstimatedTime"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Estimated Return Time / Note (optional)</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. Back online within 30 minutes" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="maintenanceMessage"
                      render={({ field }) => (
                        <FormItem className="md:col-span-2">
                          <FormLabel>Visitor Message</FormLabel>
                          <FormControl>
                            <Textarea
                              rows={3}
                              placeholder="We are currently performing scheduled maintenance and upgrading our store. Please check back shortly!"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="maintenanceAllowAdminAccess"
                      render={({ field }) => (
                        <FormItem className="md:col-span-2 flex items-center justify-between rounded-lg border bg-background/80 p-3.5">
                          <div className="space-y-0.5 pr-4">
                            <FormLabel className="text-sm font-medium">Allow Logged-in Admins to View Storefront</FormLabel>
                            <FormDescription className="text-xs">
                              Admins and staff can browse the live store with a preview banner while visitors see the Under Construction page.
                            </FormDescription>
                          </div>
                          <FormControl>
                            <Switch
                              checked={field.value !== false}
                              onCheckedChange={field.onChange}
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                  </div>
                </div>

                {/* Live Chat (Choose ONE: Tawk.to or WhatsApp) */}
                <div
                  id="live-chat"
                  className={cn(
                    "space-y-4 p-5 rounded-lg border transition-colors",
                    (currentLiveChatProvider === 'tawk' && parsedTawk) ||
                      (currentLiveChatProvider === 'whatsapp' && (currentWhatsappChatUrl.trim() || envWhatsappUrl.trim()))
                      ? "border-emerald-500/60 bg-emerald-50/40 dark:bg-emerald-950/20"
                      : "bg-card"
                  )}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <div
                        className={cn(
                          "h-9 w-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5",
                          (currentLiveChatProvider === 'tawk' && parsedTawk) ||
                            (currentLiveChatProvider === 'whatsapp' && (currentWhatsappChatUrl.trim() || envWhatsappUrl.trim()))
                            ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                            : "bg-muted text-muted-foreground"
                        )}
                      >
                        <MessageSquare className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <Label className="text-base font-semibold">Live Chat Widget</Label>
                          <Badge
                            variant={
                              currentLiveChatProvider === 'none' ? "secondary" : "default"
                            }
                            className={
                              currentLiveChatProvider !== 'none'
                                ? "bg-emerald-600 text-white hover:bg-emerald-600"
                                : ""
                            }
                          >
                            {currentLiveChatProvider === 'tawk'
                              ? "Tawk.to Active"
                              : currentLiveChatProvider === 'whatsapp'
                                ? "WhatsApp Active"
                                : "Disabled"}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Choose <strong>one</strong> floating chat icon (WhatsApp or Tawk.to) to show in the bottom-right corner of your storefront.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Single-choice provider selector */}
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { value: 'tawk', label: 'Tawk.to' },
                        { value: 'whatsapp', label: 'WhatsApp' },
                        { value: 'none', label: 'Off' },
                      ] as const
                    ).map((opt) => {
                      const active = currentLiveChatProvider === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            setValue('liveChatProvider', opt.value, { shouldDirty: true });
                            setValue('tawkEnabled', opt.value === 'tawk', { shouldDirty: true });
                          }}
                          className={cn(
                            "h-9 rounded-lg border text-xs font-semibold transition-all cursor-pointer",
                            active
                              ? "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                              : "border-border bg-background text-muted-foreground hover:bg-muted/60"
                          )}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {currentLiveChatProvider === 'tawk' && (
                    <div className="space-y-4 pt-2 border-t border-border/60">
                      <FormField
                        control={form.control}
                        name="tawkChatUrl"
                        render={({ field }) => (
                          <FormItem>
                            <div className="flex items-center justify-between gap-2">
                              <FormLabel>Tawk.to Chat URL / Embed Link</FormLabel>
                              <a
                                href="https://dashboard.tawk.to"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                              >
                                Tawk.to Dashboard <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>
                            <FormControl>
                              <Input
                                placeholder="https://tawk.to/chat/PROPERTY_ID/WIDGET_ID"
                                className="font-mono text-xs sm:text-sm"
                                {...field}
                              />
                            </FormControl>
                            <FormDescription className="text-xs">
                              Paste your Direct Chat URL (<code className="font-mono">https://tawk.to/chat/.../...</code>), Embed URL (<code className="font-mono">https://embed.tawk.to/.../...</code>), or widget snippet.
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      {currentTawkChatUrl.trim().length > 0 && !parsedTawk && (
                        <Alert variant="destructive">
                          <AlertCircle className="h-4 w-4" />
                          <AlertTitle className="text-xs font-semibold">Unrecognized Tawk.to URL</AlertTitle>
                          <AlertDescription className="text-xs">
                            Expected a Tawk.to link with Property ID and Widget ID, e.g. <code className="font-mono">https://tawk.to/chat/64a1b2c3d4e5f67890123456/1h2i3j4k5</code>.
                          </AlertDescription>
                        </Alert>
                      )}

                      {parsedTawk && (
                        <div className="rounded-lg border border-emerald-500/40 bg-background/80 p-3 space-y-2 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Valid Tawk.to Connection
                            </span>
                            <a
                              href={parsedTawk.directChatUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                            >
                              Test Chat <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <span className="text-muted-foreground">Property ID: </span>
                              <code className="font-mono font-medium text-foreground break-all">{parsedTawk.propertyId}</code>
                            </div>
                            <div>
                              <span className="text-muted-foreground">Widget ID: </span>
                              <code className="font-mono font-medium text-foreground break-all">{parsedTawk.widgetId}</code>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {currentLiveChatProvider === 'whatsapp' && (
                    <div className="space-y-3 pt-2 border-t border-border/60">
                      <FormField
                        control={form.control}
                        name="whatsappChatUrl"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>WhatsApp Chat URL (Optional override)</FormLabel>
                            <FormControl>
                              <Input
                                placeholder={envWhatsappUrl || "https://wa.me/8801XXXXXXXXX"}
                                className="font-mono text-xs sm:text-sm"
                                {...field}
                              />
                            </FormControl>
                            <FormDescription className="text-xs">
                              Leave empty to use <code className="font-mono">NEXT_PUBLIC_WHATSAPP_CHAT_URL</code> from <code className="font-mono">.env</code>. Visitors click the bottom-right WhatsApp icon to chat directly via WhatsApp.
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      {(currentWhatsappChatUrl.trim() || envWhatsappUrl.trim()) ? (
                        <div className="rounded-lg border border-emerald-500/40 bg-background/80 p-3 text-xs flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {currentWhatsappChatUrl.trim()
                              ? "Using Admin WhatsApp URL"
                              : "Using .env NEXT_PUBLIC_WHATSAPP_CHAT_URL"}
                          </span>
                        </div>
                      ) : (
                        <Alert>
                          <AlertCircle className="h-4 w-4" />
                          <AlertTitle className="text-xs font-semibold">WhatsApp URL Required</AlertTitle>
                          <AlertDescription className="text-xs">
                            Set <code className="font-mono">NEXT_PUBLIC_WHATSAPP_CHAT_URL</code> in <code className="font-mono">.env</code> or enter a <code className="font-mono">https://wa.me/...</code> URL above.
                          </AlertDescription>
                        </Alert>
                      )}
                    </div>
                  )}
                </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 2: SEO & Browser Titles */}
          <TabsContent value="seo" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-xl flex items-center gap-2">
                  <Search className="h-5 w-5 text-primary" /> Search Engine Optimization & Browser Titles
                </CardTitle>
                <CardDescription>
                  Configure browser titles, meta descriptions, search engine indexing, and social share previews.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Live Google Preview Card */}
                <div className="p-4 rounded-lg border bg-secondary/30 space-y-2">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-semibold uppercase tracking-wider flex items-center gap-1.5">
                      <Eye className="h-3.5 w-3.5" /> Google Search Preview
                    </span>
                    <span>Live Simulation</span>
                  </div>
                  <div className="space-y-1 bg-background p-3.5 rounded-md border shadow-xs">
                    <div className="text-xs text-emerald-700 dark:text-emerald-400 truncate">
                      {currentCanonicalUrl}
                    </div>
                    <div className="text-lg text-blue-700 dark:text-blue-400 hover:underline font-medium cursor-pointer truncate">
                      {currentBrowserTitle}
                    </div>
                    <div className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                      {currentSeoDescription || 'Discover the latest smartwatches, premium audio, earbuds, chargers, and mobile accessories with official warranty at eMotionView.'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="md:col-span-2">
                    <FormField
                      control={form.control}
                      name="browserTitle"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Default Browser Title (SEO Title)</FormLabel>
                          <FormControl>
                            <Input placeholder="eMotionView | Smart Gadgets & Lifestyle Store" {...field} />
                          </FormControl>
                          <FormDescription>Primary browser title displayed in browser tabs and search engines.</FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <FormField
                    control={form.control}
                    name="titleSeparator"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Title Separator</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select separator" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="|">| (Pipe)</SelectItem>
                            <SelectItem value="-">- (Hyphen)</SelectItem>
                            <SelectItem value="—">— (Em Dash)</SelectItem>
                            <SelectItem value="•">• (Bullet)</SelectItem>
                            <SelectItem value="~">~ (Tilde)</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormDescription>Separates page name and store name.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="seoDescription"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex justify-between items-center">
                        <FormLabel>SEO Meta Description</FormLabel>
                        <span className="text-xs text-muted-foreground">
                          {field.value?.length || 0} / 160 characters (recommended: 150-160)
                        </span>
                      </div>
                      <FormControl>
                        <Textarea
                          rows={3}
                          placeholder="Discover the latest smartwatches, premium audio, earbuds, chargers, and mobile accessories..."
                          {...field}
                        />
                      </FormControl>
                      <FormDescription>Appears underneath your website title in search engine result pages.</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="seoKeywords"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>SEO Meta Keywords</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="smartwatch, earbuds, wireless audio, smartphone accessories, bangladesh"
                          {...field}
                        />
                      </FormControl>
                      <FormDescription>Comma-separated target search keywords for indexing.</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="canonicalUrl"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Canonical Site URL</FormLabel>
                        <FormControl>
                          <Input placeholder="https://emotionview.com.bd" {...field} />
                        </FormControl>
                        <FormDescription>Used for canonical links, sitemaps, and social share cards.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {/* Social Share OG Image */}
                  <div className="space-y-2">
                    <FormLabel>Social Share Image (OpenGraph / Twitter)</FormLabel>
                    <div className="flex items-center gap-2">
                      <Input
                        placeholder="Image URL or upload below (1200x630)"
                        value={currentOgImage || ''}
                        onChange={(e) => setValue('ogImage', e.target.value, { shouldDirty: true })}
                      />
                      <label className="cursor-pointer shrink-0">
                        <Button type="button" variant="outline" size="icon" disabled={isUploadingOg} asChild>
                          <span>
                            {isUploadingOg ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                          </span>
                        </Button>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleFileUpload(file, 'ogImage', setIsUploadingOg);
                          }}
                        />
                      </label>
                    </div>
                    <FormDescription>Image preview shown when link is shared on Facebook, WhatsApp, or Twitter.</FormDescription>
                  </div>
                </div>

                <Separator />

                {/* Sitemaps and Crawling */}
                <div className="space-y-4">
                  <h3 className="text-base font-semibold flex items-center gap-2">
                    <Globe className="h-4 w-4 text-primary" /> Crawling & XML Sitemaps
                  </h3>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormField
                      control={form.control}
                      name="robotsIndex"
                      render={({ field }) => (
                        <FormItem className="flex items-center justify-between p-4 border rounded-lg bg-card">
                          <div className="space-y-0.5">
                            <FormLabel className="text-base">Search Engine Visibility</FormLabel>
                            <FormDescription>
                              Allow Google, Bing, and other bots to index this store.
                            </FormDescription>
                          </div>
                          <FormControl>
                            <Switch checked={field.value} onCheckedChange={field.onChange} />
                          </FormControl>
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="sitemapEnabled"
                      render={({ field }) => (
                        <FormItem className="flex items-center justify-between p-4 border rounded-lg bg-card">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <FormLabel className="text-base">XML Sitemap</FormLabel>
                              <Link
                                href="/sitemap.xml"
                                target="_blank"
                                className="text-xs text-primary hover:underline flex items-center gap-1"
                              >
                                View <ExternalLink className="h-3 w-3" />
                              </Link>
                            </div>
                            <FormDescription>
                              Automatically generate `/sitemap.xml` for all products & categories.
                            </FormDescription>
                          </div>
                          <FormControl>
                            <Switch checked={field.value} onCheckedChange={field.onChange} />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 3: Permalinks */}
          <TabsContent value="permalinks" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-xl flex items-center gap-2">
                  <Link2 className="h-5 w-5 text-primary" /> Permalink & URL Routing Settings
                </CardTitle>
                <CardDescription>
                  Define URL structures for products, categories, and custom rewrite rules.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <FormField
                  control={form.control}
                  name="permalinkProductStructure"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Product URL Structure</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select product URL pattern" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="/products/[slug]">
                            /products/[slug] (Recommended - e.g. /products/haylou-solar-plus-rt3-smartwatch)
                          </SelectItem>
                          <SelectItem value="/products/[id]">
                            /products/[id] (ID Based - e.g. /products/64f8a123)
                          </SelectItem>
                          <SelectItem value="/p/[slug]">
                            /p/[slug] (Short URL - e.g. /p/haylou-solar-plus-rt3)
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <FormDescription>
                        Customizes product landing page URLs for search engine friendliness and user readability.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="permalinkCategoryStructure"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Category URL Structure</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select category URL pattern" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="/category/[slug]">
                            /category/[slug] (Standard - e.g. /category/wearables)
                          </SelectItem>
                          <SelectItem value="/c/[slug]">
                            /c/[slug] (Short - e.g. /c/wearables)
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <FormDescription>
                        Customizes how catalog category pages are formatted.
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="trailingSlash"
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between p-4 border rounded-lg bg-card">
                      <div className="space-y-0.5">
                        <FormLabel className="text-base">Trailing Slash Strict Enforcement</FormLabel>
                        <FormDescription>
                          Appends a trailing slash to URLs (e.g. `/products/smartwatch/` instead of `/products/smartwatch`).
                        </FormDescription>
                      </div>
                      <FormControl>
                        <Switch checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 4: Security & Captcha */}
          <TabsContent value="security" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-xl flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-primary" /> Anti-Spam & Captcha Protection
                </CardTitle>
                <CardDescription>
                  Configure Cloudflare Turnstile or Google reCAPTCHA to prevent spam and credential stuffing attacks.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <FormField
                  control={form.control}
                  name="captchaEnabled"
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between p-4 border rounded-lg bg-card">
                      <div className="space-y-0.5">
                        <FormLabel className="text-base font-semibold">Enable Captcha Protection</FormLabel>
                        <FormDescription>
                          Enable verification challenges on authentication, registration, and checkout.
                        </FormDescription>
                      </div>
                      <FormControl>
                        <Switch checked={field.value} onCheckedChange={field.onChange} />
                      </FormControl>
                    </FormItem>
                  )}
                />

                {watch('captchaEnabled') && (
                  <div className="space-y-6 pt-2">
                    <FormField
                      control={form.control}
                      name="captchaProvider"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Captcha Provider</FormLabel>
                          <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Select Provider" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="turnstile">
                                Cloudflare Turnstile (Recommended - Fast & Invisible)
                              </SelectItem>
                              <SelectItem value="recaptcha-v3">
                                Google reCAPTCHA v3 (Invisible Score-based)
                              </SelectItem>
                              <SelectItem value="recaptcha-v2">
                                Google reCAPTCHA v2 ("I'm not a robot" Checkbox)
                              </SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <FormField
                        control={form.control}
                        name="captchaSiteKey"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Public Site Key</FormLabel>
                            <FormControl>
                              <Input placeholder="e.g. 0x4AAAAAA..." {...field} />
                            </FormControl>
                            <FormDescription>Client-side public key embedded in browser.</FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="captchaSecretKey"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Secret Server Key</FormLabel>
                            <FormControl>
                              <Input type="password" placeholder="e.g. 0x4AAAAAA..." {...field} />
                            </FormControl>
                            <FormDescription>Kept strictly confidential for backend verification.</FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>

                    <div className="space-y-3 pt-2">
                      <Label className="text-sm font-semibold">Protected Action Areas</Label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <FormField
                          control={form.control}
                          name="captchaOnLogin"
                          render={({ field }) => (
                            <FormItem className="flex items-center justify-between p-3 border rounded-md">
                              <FormLabel className="text-sm font-normal">Customer Login</FormLabel>
                              <FormControl>
                                <Switch checked={field.value} onCheckedChange={field.onChange} />
                              </FormControl>
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="captchaOnRegister"
                          render={({ field }) => (
                            <FormItem className="flex items-center justify-between p-3 border rounded-md">
                              <FormLabel className="text-sm font-normal">Sign Up / Registration</FormLabel>
                              <FormControl>
                                <Switch checked={field.value} onCheckedChange={field.onChange} />
                              </FormControl>
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="captchaOnCheckout"
                          render={({ field }) => (
                            <FormItem className="flex items-center justify-between p-3 border rounded-md">
                              <FormLabel className="text-sm font-normal">Order Checkout</FormLabel>
                              <FormControl>
                                <Switch checked={field.value} onCheckedChange={field.onChange} />
                              </FormControl>
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 5: Social Logins */}
          <TabsContent value="social" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-xl flex items-center gap-2">
                  <KeyRound className="h-5 w-5 text-primary" /> Social OAuth Login Configurations
                </CardTitle>
                <CardDescription>
                  Manage Google and Facebook 1-click customer login credentials and provider settings.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-8">
                {/* Google Configuration */}
                <div className="space-y-4 p-5 rounded-lg border bg-card">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full border bg-background flex items-center justify-center shadow-xs">
                        <svg className="h-5 w-5" viewBox="0 0 24 24">
                          <path
                            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                            fill="#4285F4"
                          />
                          <path
                            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                            fill="#34A853"
                          />
                          <path
                            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                            fill="#FBBC05"
                          />
                          <path
                            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                            fill="#EA4335"
                          />
                        </svg>
                      </div>
                      <div>
                        <h4 className="font-semibold text-base">Google Authentication</h4>
                        <p className="text-xs text-muted-foreground">Sign in with Google via Firebase Auth OAuth provider.</p>
                      </div>
                    </div>
                    <FormField
                      control={form.control}
                      name="googleLoginEnabled"
                      render={({ field }) => (
                        <FormItem className="flex items-center">
                          <FormControl>
                            <Switch checked={field.value} onCheckedChange={field.onChange} />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                  </div>

                  {watch('googleLoginEnabled') && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                      <FormField
                        control={form.control}
                        name="googleClientId"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Google Web Client ID</FormLabel>
                            <FormControl>
                              <Input placeholder="e.g. 123456789-abc.apps.googleusercontent.com" {...field} />
                            </FormControl>
                            <FormDescription>Configured in Google Cloud Console / Firebase Auth Providers.</FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="googleClientSecret"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Google Client Secret (Optional)</FormLabel>
                            <FormControl>
                              <Input type="password" placeholder="••••••••••••••••" {...field} />
                            </FormControl>
                            <FormDescription>Encrypted server token for custom OAuth server flows.</FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  )}
                </div>

                {/* Facebook Configuration */}
                <div className="space-y-4 p-5 rounded-lg border bg-card">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full border bg-background flex items-center justify-center shadow-xs">
                        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="#1877F2">
                          <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                        </svg>
                      </div>
                      <div>
                        <h4 className="font-semibold text-base">Facebook Login</h4>
                        <p className="text-xs text-muted-foreground">Log in with Facebook for customer convenience.</p>
                      </div>
                    </div>
                    <FormField
                      control={form.control}
                      name="facebookLoginEnabled"
                      render={({ field }) => (
                        <FormItem className="flex items-center">
                          <FormControl>
                            <Switch checked={field.value} onCheckedChange={field.onChange} />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                  </div>

                  {watch('facebookLoginEnabled') && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                      <FormField
                        control={form.control}
                        name="facebookAppId"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Facebook App ID</FormLabel>
                            <FormControl>
                              <Input placeholder="e.g. 123456789012345" {...field} />
                            </FormControl>
                            <FormDescription>Available from your Meta for Developers App Dashboard.</FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="facebookAppSecret"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Facebook App Secret</FormLabel>
                            <FormControl>
                              <Input type="password" placeholder="••••••••••••••••" {...field} />
                            </FormControl>
                            <FormDescription>App secret used to exchange Facebook access tokens.</FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Bottom Save Bar */}
        <div className="flex items-center justify-between p-4 bg-card border rounded-lg shadow-sm">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            {isDirty && (
              <Badge variant="outline" className="text-amber-600 border-amber-300 dark:text-amber-400">
                Unsaved changes
              </Badge>
            )}
            <span>Changes will apply across the store and storefront immediately upon saving.</span>
          </div>
          <Button type="submit" disabled={isSubmitting} size="lg">
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving Changes...
              </>
            ) : (
              <>
                <Check className="mr-2 h-4 w-4" />
                Save Settings
              </>
            )}
          </Button>
        </div>
      </form>
    </Form>
  );
}
