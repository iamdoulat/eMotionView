"use client";

import { useEffect, useState, useTransition } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useForm, useFieldArray, type SubmitHandler, Controller } from 'react-hook-form';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from '@/components/ui/skeleton';
import {
  Loader2,
  PlusCircle,
  Trash2,
  Store,
  Upload,
  Link2,
  Globe,
  ExternalLink,
  Eye,
  EyeOff,
  Check,
  Image as ImageIcon,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Sparkles,
  Phone,
  Mail,
  MapPin,
  ShieldCheck,
  CreditCard,
  Smartphone,
  Facebook,
  Twitter,
  Instagram,
  Linkedin,
  Youtube,
  Save,
  Info,
  Wrench
} from "lucide-react";
import { doc, getDoc, setDoc } from '@/lib/db';
import { uploadFile, getFileUrl } from '@/lib/r2';
import { useToast } from '@/hooks/use-toast';
import { defaultFooterSettings, type FooterSettings } from '@/lib/placeholder-data';
import { buildWhatsappHref } from '@/lib/whatsapp-utils';
import { WhatsappIcon } from '@/components/icons/whatsapp-icon';

const urlOrHash = z.string().optional().default('');

const linkSchema = z.object({
  label: z.string().min(1, 'Label is required'),
  href: z.string().min(1, 'Link is required'),
});

const membershipSchema = z.object({
  id: z.string(),
  name: z.string().min(1, 'Name is required'),
  link: urlOrHash,
  imageUrl: z.string().optional().default(''),
  image: z.union([z.instanceof(FileList).optional(), z.string().optional()]),
});

const securityBadgeSchema = z.object({
  id: z.string(),
  name: z.string().min(1, 'Name is required'),
  imageUrl: z.string().optional().default(''),
  image: z.union([z.instanceof(FileList).optional(), z.string().optional()]),
});

const footerSettingsSchema = z.object({
  storeName: z.string().min(1, 'Store Name is required'),
  showStoreName: z.boolean().default(true),
  logoUrl: z.string().optional().default(''),
  logo: z.union([z.instanceof(FileList).optional(), z.string().optional()]),
  description: z.string().min(1, 'Description is required'),
  socialLinks: z.object({
    facebook: urlOrHash,
    twitter: urlOrHash,
    instagram: urlOrHash,
    linkedin: urlOrHash,
    youtube: urlOrHash,
    tiktok: urlOrHash,
    whatsapp: urlOrHash,
  }),
  appStore: z.object({
    link: urlOrHash,
    imageUrl: z.string().optional().default(''),
    image: z.union([z.instanceof(FileList).optional(), z.string().optional()]),
    enabled: z.boolean().default(true),
  }),
  googlePlay: z.object({
    link: urlOrHash,
    imageUrl: z.string().optional().default(''),
    image: z.union([z.instanceof(FileList).optional(), z.string().optional()]),
    enabled: z.boolean().default(true),
  }),
  companyLinks: z.array(linkSchema),
  supportLinks: z.array(linkSchema).default([]),
  contact: z.object({
    address: z.string().min(1, 'Address is required'),
    serviceCenter: z.string().optional().default(''),
    phone: z.string().min(1, 'Phone is required'),
    phoneLabel: z.string().optional().default(''),
    email: z.string().email('Valid email is required').or(z.literal('')),
    whatsapp: z.string().optional().default(''),
    whatsappLabel: z.string().optional().default(''),
  }),
  memberships: z.array(membershipSchema),
  membershipsEnabled: z.boolean().default(false),
  paymentMethodsImageUrl: z.string().optional().default(''),
  paymentMethodsImage: z.union([z.instanceof(FileList).optional(), z.string().optional()]),
  copyrightText: z.string().min(1, 'Copyright text is required'),
  securityBadges: z.array(securityBadgeSchema),
});

type FooterSettingsFormData = z.infer<typeof footerSettingsSchema>;

const PRESET_COMPANY_LINKS = [
  { label: 'Privacy Policy', href: '/privacy' },
  { label: 'Terms and conditions', href: '/terms' },
  { label: 'Return and Refund Policy', href: '/return-and-refund' },
  { label: 'EMI', href: '/emi' },
  { label: 'Warranty', href: '/warranty' },
  { label: 'Delivery Policy', href: '/delivery-policy' },
  { label: 'Support Center', href: '/support' },
  { label: 'Contact Us', href: '/contact' },
  { label: 'Order Track', href: '/track-order' },
];

const PRESET_SUPPORT_LINKS = [
  { label: 'About Us', href: '/about' },
  { label: 'Corporate Sales', href: '/contact' },
  { label: 'Contact Us', href: '/contact' },
  { label: 'Track Order', href: '/track-order' },
  { label: 'FAQ', href: '/faq' },
  { label: 'Blog', href: '/blog' },
];

const PRESET_MEMBERSHIPS = [
  { id: 'basis', name: 'BASIS Member', link: 'https://basis.org.bd', imageUrl: '/images/badges/basis.svg' },
  { id: 'ecab', name: 'e-Cab Member', link: 'https://e-cab.net', imageUrl: '/images/badges/ecab.svg' },
  { id: 'iso', name: 'ISO 9001 Certified', link: '#', imageUrl: '' },
];

const PRESET_SECURITY_BADGES = [
  { id: 'ssl', name: 'SSL Commerz', imageUrl: '/images/badges/ssl-secure.svg' },
  { id: 'dmca', name: 'DMCA Protected', imageUrl: '/images/badges/dmca-protected.svg' },
  { id: 'visa', name: 'Verified by VISA', imageUrl: '' },
];

export default function FooterSettingsPage() {
  const { toast } = useToast();
  const [currentSettings, setCurrentSettings] = useState<FooterSettings>(defaultFooterSettings);
  const [isFetchingSettings, setIsFetchingSettings] = useState(true);
  const [showLivePreview, setShowLivePreview] = useState(true);
  const [activeTab, setActiveTab] = useState("identity");

  // Local object URLs for instant preview of newly selected files
  const [previewUrls, setPreviewUrls] = useState<{
    logo?: string;
    appStore?: string;
    googlePlay?: string;
    paymentMethods?: string;
    memberships?: Record<number, string>;
    securityBadges?: Record<number, string>;
  }>({});

  const form = useForm<FooterSettingsFormData>({
    resolver: zodResolver(footerSettingsSchema),
    defaultValues: {
      ...defaultFooterSettings,
      storeName: defaultFooterSettings.storeName || "eMotionView",
      showStoreName: defaultFooterSettings.showStoreName !== false,
      logoUrl: defaultFooterSettings.logo || "",
      appStore: {
        ...defaultFooterSettings.appStore,
        imageUrl: defaultFooterSettings.appStore.image || "",
        enabled: defaultFooterSettings.appStore.enabled !== false,
      },
      googlePlay: {
        ...defaultFooterSettings.googlePlay,
        imageUrl: defaultFooterSettings.googlePlay.image || "",
        enabled: defaultFooterSettings.googlePlay.enabled !== false,
      },
      memberships: defaultFooterSettings.memberships.map(m => ({
        ...m,
        imageUrl: m.image || "",
      })),
      membershipsEnabled: defaultFooterSettings.membershipsEnabled === true,
      supportLinks: defaultFooterSettings.supportLinks || [],
      paymentMethodsImageUrl: defaultFooterSettings.paymentMethodsImage || "",
      securityBadges: defaultFooterSettings.securityBadges.map(b => ({
        ...b,
        imageUrl: b.image || "",
      })),
      socialLinks: {
        ...defaultFooterSettings.socialLinks,
        tiktok: defaultFooterSettings.socialLinks.tiktok || "",
        whatsapp: defaultFooterSettings.socialLinks.whatsapp || "",
      }
    },
  });

  const { register, control, handleSubmit, reset, watch, setValue, formState: { isSubmitting, isLoading, isDirty } } = form;

  const { fields: companyLinkFields, append: appendCompanyLink, remove: removeCompanyLink, move: moveCompanyLink } = useFieldArray({
    control,
    name: "companyLinks",
  });

  const { fields: supportLinkFields, append: appendSupportLink, remove: removeSupportLink, move: moveSupportLink } = useFieldArray({
    control,
    name: "supportLinks",
  });

  const { fields: membershipFields, append: appendMembership, remove: removeMembership, move: moveMembership } = useFieldArray({
    control,
    name: "memberships",
  });

  const { fields: securityBadgeFields, append: appendSecurityBadge, remove: removeSecurityBadge, move: moveSecurityBadge } = useFieldArray({
    control,
    name: "securityBadges",
  });

  // Watch form values for live preview
  const watchedValues = watch();

  useEffect(() => {
    const fetchFooterSettings = async () => {
      try {
        const docRef = doc({} as any, 'public_content', 'homepage');
        const docSnap = await getDoc(docRef);
        if (docSnap.exists() && docSnap.data()?.footer) {
          const raw = docSnap.data().footer;
          const settings: FooterSettings = {
            ...defaultFooterSettings,
            ...raw,
            contact: {
              ...defaultFooterSettings.contact,
              ...(raw.contact || {}),
            },
            storeName: raw.storeName || defaultFooterSettings.storeName || "eMotionView",
            showStoreName: raw.showStoreName !== false,
            membershipsEnabled: raw.membershipsEnabled === true,
          };
          setCurrentSettings(settings);
          reset({
            ...settings,
            storeName: settings.storeName || "eMotionView",
            showStoreName: settings.showStoreName !== false,
            supportLinks: settings.supportLinks || [],
            logoUrl: settings.logo || "",
            appStore: {
              ...settings.appStore,
              imageUrl: settings.appStore?.image || "",
              enabled: settings.appStore?.enabled !== false,
            },
            googlePlay: {
              ...settings.googlePlay,
              imageUrl: settings.googlePlay?.image || "",
              enabled: settings.googlePlay?.enabled !== false,
            },
            memberships: (settings.memberships || []).map(m => ({
              ...m,
              imageUrl: m.image || "",
            })),
            membershipsEnabled: settings.membershipsEnabled === true,
            paymentMethodsImageUrl: settings.paymentMethodsImage || "",
            securityBadges: (settings.securityBadges || []).map(b => ({
              ...b,
              imageUrl: b.image || "",
            })),
            socialLinks: {
              facebook: settings.socialLinks?.facebook || "",
              twitter: settings.socialLinks?.twitter || "",
              instagram: settings.socialLinks?.instagram || "",
              linkedin: settings.socialLinks?.linkedin || "",
              youtube: settings.socialLinks?.youtube || "",
              tiktok: settings.socialLinks?.tiktok || "",
              whatsapp: settings.socialLinks?.whatsapp || "",
            }
          });
        }
      } catch (error) {
        console.error("Failed to fetch footer settings:", error);
        toast({ variant: 'destructive', title: 'Error', description: 'Could not load footer settings from database.' });
      } finally {
        setIsFetchingSettings(false);
      }
    };
    fetchFooterSettings();
  }, [reset, toast]);

  const handleFileChange = (field: 'logo' | 'appStore' | 'googlePlay' | 'paymentMethods', file: File | null) => {
    if (file) {
      const objectUrl = URL.createObjectURL(file);
      setPreviewUrls(prev => ({ ...prev, [field]: objectUrl }));
    } else {
      setPreviewUrls(prev => {
        const updated = { ...prev };
        delete updated[field];
        return updated;
      });
    }
  };

  const handleMembershipFileChange = (index: number, file: File | null) => {
    if (file) {
      const objectUrl = URL.createObjectURL(file);
      setPreviewUrls(prev => ({
        ...prev,
        memberships: { ...(prev.memberships || {}), [index]: objectUrl }
      }));
    } else {
      setPreviewUrls(prev => {
        const next = { ...(prev.memberships || {}) };
        delete next[index];
        return { ...prev, memberships: next };
      });
    }
  };

  const handleSecurityBadgeFileChange = (index: number, file: File | null) => {
    if (file) {
      const objectUrl = URL.createObjectURL(file);
      setPreviewUrls(prev => ({
        ...prev,
        securityBadges: { ...(prev.securityBadges || {}), [index]: objectUrl }
      }));
    } else {
      setPreviewUrls(prev => {
        const next = { ...(prev.securityBadges || {}) };
        delete next[index];
        return { ...prev, securityBadges: next };
      });
    }
  };

  const uploadImage = async (file: File, subpath: string): Promise<string> => {
    const cleanName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
    const r2Path = `footer/${subpath}/${Date.now()}-${cleanName}`;
    await uploadFile(r2Path, file, file.type);
    return getFileUrl(r2Path);
  };

  const onSubmit: SubmitHandler<FooterSettingsFormData> = async (data) => {
    try {
      const finalData: FooterSettings = {
        storeName: data.storeName.trim() || "eMotionView",
        showStoreName: data.showStoreName,
        logo: currentSettings.logo,
        description: data.description,
        socialLinks: {
          facebook: data.socialLinks.facebook || "",
          twitter: data.socialLinks.twitter || "",
          instagram: data.socialLinks.instagram || "",
          linkedin: data.socialLinks.linkedin || "",
          youtube: data.socialLinks.youtube || "",
          tiktok: data.socialLinks.tiktok || "",
          whatsapp: data.socialLinks.whatsapp || "",
        },
        appStore: {
          link: data.appStore.link || "",
          image: data.appStore.imageUrl || currentSettings.appStore?.image || "",
          enabled: data.appStore.enabled,
        },
        googlePlay: {
          link: data.googlePlay.link || "",
          image: data.googlePlay.imageUrl || currentSettings.googlePlay?.image || "",
          enabled: data.googlePlay.enabled,
        },
        companyLinks: data.companyLinks || [],
        supportLinks: data.supportLinks || [],
        contact: {
          address: data.contact.address,
          serviceCenter: data.contact.serviceCenter ?? '',
          phone: data.contact.phone,
          phoneLabel: data.contact.phoneLabel ?? '',
          email: data.contact.email,
          whatsapp: data.contact.whatsapp ?? '',
          whatsappLabel: data.contact.whatsappLabel ?? '',
        },
        memberships: [],
        membershipsEnabled: data.membershipsEnabled === true,
        paymentMethodsImage: data.paymentMethodsImageUrl || currentSettings.paymentMethodsImage,
        copyrightText: data.copyrightText,
        securityBadges: [],
      };

      // 1. Logo
      if (data.logo instanceof FileList && data.logo.length > 0) {
        finalData.logo = await uploadImage(data.logo[0], 'logo');
      } else if (data.logoUrl) {
        finalData.logo = data.logoUrl;
      }

      // 2. App Store
      if (data.appStore.image instanceof FileList && data.appStore.image.length > 0) {
        finalData.appStore.image = await uploadImage(data.appStore.image[0], 'app-store');
      } else if (data.appStore.imageUrl) {
        finalData.appStore.image = data.appStore.imageUrl;
      }

      // 3. Google Play
      if (data.googlePlay.image instanceof FileList && data.googlePlay.image.length > 0) {
        finalData.googlePlay.image = await uploadImage(data.googlePlay.image[0], 'google-play');
      } else if (data.googlePlay.imageUrl) {
        finalData.googlePlay.image = data.googlePlay.imageUrl;
      }

      // 4. Memberships
      finalData.memberships = await Promise.all((data.memberships || []).map(async (membership, index) => {
        let imageUrl = membership.imageUrl || currentSettings.memberships?.[index]?.image || '';
        if (membership.image instanceof FileList && membership.image.length > 0) {
          imageUrl = await uploadImage(membership.image[0], `membership-${membership.id || index}`);
        }
        return {
          id: membership.id || `mem-${index}-${Date.now()}`,
          name: membership.name,
          link: membership.link || '',
          image: imageUrl,
        };
      }));

      // 5. Payment Methods
      if (data.paymentMethodsImage instanceof FileList && data.paymentMethodsImage.length > 0) {
        finalData.paymentMethodsImage = await uploadImage(data.paymentMethodsImage[0], 'payment-methods');
      } else if (data.paymentMethodsImageUrl) {
        finalData.paymentMethodsImage = data.paymentMethodsImageUrl;
      }

      // 6. Security Badges
      finalData.securityBadges = await Promise.all((data.securityBadges || []).map(async (badge, index) => {
        let imageUrl = badge.imageUrl || currentSettings.securityBadges?.[index]?.image || '';
        if (badge.image instanceof FileList && badge.image.length > 0) {
          imageUrl = await uploadImage(badge.image[0], `security-badge-${badge.id || index}`);
        }
        return {
          id: badge.id || `badge-${index}-${Date.now()}`,
          name: badge.name,
          image: imageUrl,
        };
      }));

      const docRef = doc({} as any, 'public_content', 'homepage');
      await setDoc(docRef, { footer: finalData }, { merge: true });

      setCurrentSettings(finalData);
      setPreviewUrls({});
      reset({
        ...finalData,
        logoUrl: finalData.logo || "",
        appStore: {
          ...finalData.appStore,
          imageUrl: finalData.appStore?.image || "",
        },
        googlePlay: {
          ...finalData.googlePlay,
          imageUrl: finalData.googlePlay?.image || "",
        },
        memberships: finalData.memberships.map(m => ({
          ...m,
          imageUrl: m.image,
        })),
        paymentMethodsImageUrl: finalData.paymentMethodsImage || "",
        securityBadges: finalData.securityBadges.map(b => ({
          ...b,
          imageUrl: b.image,
        })),
      });

      toast({
        title: 'Settings Saved',
        description: 'Footer settings and Store Name have been successfully updated.',
      });
    } catch (error: any) {
      console.error("Error saving footer settings:", error);
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: error?.message || 'Could not save footer settings. Please check your connection and retry.',
      });
    }
  };

  const handleResetToDefaults = () => {
    if (confirm("Reset all footer settings to the system default configuration? Any unsaved edits will be discarded.")) {
      reset({
        ...defaultFooterSettings,
        storeName: "eMotionView",
        showStoreName: true,
        logoUrl: defaultFooterSettings.logo,
        appStore: {
          ...defaultFooterSettings.appStore,
          imageUrl: defaultFooterSettings.appStore.image,
          enabled: true,
        },
        googlePlay: {
          ...defaultFooterSettings.googlePlay,
          imageUrl: defaultFooterSettings.googlePlay.image,
          enabled: true,
        },
        memberships: defaultFooterSettings.memberships.map(m => ({ ...m, imageUrl: m.image })),
        paymentMethodsImageUrl: defaultFooterSettings.paymentMethodsImage,
        securityBadges: defaultFooterSettings.securityBadges.map(b => ({ ...b, imageUrl: b.image })),
      });
      setPreviewUrls({});
      toast({ title: 'Defaults Loaded', description: 'Default settings loaded. Click Save Changes to apply to database.' });
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-64" />
        <Card>
          <CardHeader><Skeleton className="h-8 w-1/3" /></CardHeader>
          <CardContent className="space-y-4">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-40 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  // Active display values for live preview
  const liveStoreName = watchedValues.storeName || currentSettings.storeName || "eMotionView";
  const liveShowStoreName = watchedValues.showStoreName !== false;
  const liveLogo = previewUrls.logo || watchedValues.logoUrl || currentSettings.logo || defaultFooterSettings.logo;
  const liveDescription = watchedValues.description || currentSettings.description;
  const liveAppStoreImage = previewUrls.appStore || watchedValues.appStore?.imageUrl || currentSettings.appStore?.image || defaultFooterSettings.appStore.image;
  const liveGooglePlayImage = previewUrls.googlePlay || watchedValues.googlePlay?.imageUrl || currentSettings.googlePlay?.image || defaultFooterSettings.googlePlay.image;
  const livePaymentImage = previewUrls.paymentMethods || watchedValues.paymentMethodsImageUrl || currentSettings.paymentMethodsImage || defaultFooterSettings.paymentMethodsImage;
  const liveCopyright = watchedValues.copyrightText || currentSettings.copyrightText;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* Top Header & Action Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-background p-4 rounded-xl border shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Store className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight">Footer Settings</h1>
            <Badge variant="secondary" className="font-mono text-xs">Dynamic UI</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Customize Store Name, logo, contact information, navigation links, and trust badges displayed in the website footer.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowLivePreview(prev => !prev)}
            className="flex items-center gap-1.5"
          >
            {showLivePreview ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            <span>{showLivePreview ? "Hide Preview" : "Show Preview"}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleResetToDefaults}
            className="text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
            Reset Defaults
          </Button>

          <Button
            type="button"
            size="sm"
            disabled={isSubmitting}
            onClick={handleSubmit(onSubmit)}
            className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="mr-1.5 h-4 w-4" />
                Save Changes
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Real-time Interactive Live Footer Preview */}
      {showLivePreview && (
        <Card className="border-primary/20 bg-muted/40 shadow-sm overflow-hidden">
          <CardHeader className="py-3 px-4 bg-muted border-b flex flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              <CardTitle className="text-sm font-semibold">Live Real-time Footer Preview</CardTitle>
              <Badge variant="outline" className="text-[10px] bg-background">Interactive Mockup</Badge>
            </div>
            <span className="text-xs text-muted-foreground">
              Updates in real time as you edit any field below
            </span>
          </CardHeader>

          <CardContent className="p-0">
            <div className="bg-[#1e2128] text-gray-300 p-6 md:p-8 rounded-b-lg font-sans">
              {isFetchingSettings ? (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8">
                    <div className="space-y-3 lg:col-span-4">
                      <div className="flex items-center gap-2.5">
                        <Skeleton className="h-10 w-10 rounded-md bg-white/10" />
                        <Skeleton className="h-7 w-36 bg-white/10" />
                      </div>
                      <Skeleton className="h-3.5 w-full max-w-sm bg-white/10" />
                      <Skeleton className="h-3.5 w-5/6 max-w-sm bg-white/10" />
                      <div className="flex gap-3 pt-2">
                        <Skeleton className="h-9 w-28 bg-white/10" />
                        <Skeleton className="h-9 w-28 bg-white/10" />
                      </div>
                      <div className="flex gap-2 pt-2">
                        {[1, 2, 3, 4, 5].map((i) => (
                          <Skeleton key={i} className="h-7 w-7 rounded-full bg-white/10" />
                        ))}
                      </div>
                    </div>
                    <div className="space-y-2 lg:col-span-2">
                      <Skeleton className="h-3.5 w-20 bg-white/10" />
                      {[1, 2, 3, 4, 5].map((i) => (
                        <Skeleton key={i} className="h-3 w-24 bg-white/10" />
                      ))}
                    </div>
                    <div className="space-y-2 lg:col-span-2">
                      <Skeleton className="h-3.5 w-20 bg-white/10" />
                      {[1, 2, 3, 4, 5].map((i) => (
                        <Skeleton key={i} className="h-3 w-24 bg-white/10" />
                      ))}
                    </div>
                    <div className="space-y-2.5 lg:col-span-4">
                      <Skeleton className="h-3.5 w-24 bg-white/10" />
                      <Skeleton className="h-9 w-full bg-white/10" />
                      <Skeleton className="h-9 w-full bg-white/10" />
                      <Skeleton className="h-4 w-56 bg-white/10" />
                      <Skeleton className="h-4 w-48 bg-white/10" />
                    </div>
                  </div>
                  <div className="border-t border-gray-700/80 pt-4 flex justify-center">
                    <Skeleton className="h-12 w-full max-w-2xl bg-white/10" />
                  </div>
                  <div className="border-t border-gray-700/80 pt-4 flex justify-between items-center">
                    <Skeleton className="h-3.5 w-56 bg-white/10" />
                    <Skeleton className="h-6 w-32 bg-white/10" />
                  </div>
                </div>
              ) : (
              <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 mb-6">
                {/* Brand & Store Name Column */}
                <div className="space-y-3 lg:col-span-4">
                  <div className="flex items-center gap-2.5">
                    {liveLogo && (
                      <div className="relative w-10 h-10 bg-white rounded-md p-1 shrink-0 flex items-center justify-center overflow-hidden">
                        <img
                          src={liveLogo}
                          alt="Logo Preview"
                          className="w-full h-full object-contain"
                        />
                      </div>
                    )}
                    {liveShowStoreName && (
                      <span className="font-bold text-2xl text-white tracking-tight">
                        {liveStoreName}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-gray-400 max-w-md line-clamp-3 leading-relaxed">
                    {liveDescription}
                  </p>

                  {/* App badges */}
                  <div className="flex flex-wrap gap-3 pt-2">
                    {watchedValues.appStore?.enabled !== false && liveAppStoreImage && (
                      <div className="relative h-9 w-28 bg-black/40 rounded border border-white/10 overflow-hidden flex items-center justify-center">
                        <img src={liveAppStoreImage} alt="App Store" className="h-full w-full object-contain" />
                      </div>
                    )}
                    {watchedValues.googlePlay?.enabled !== false && liveGooglePlayImage && (
                      <div className="relative h-9 w-28 bg-black/40 rounded border border-white/10 overflow-hidden flex items-center justify-center">
                        <img src={liveGooglePlayImage} alt="Google Play" className="h-full w-full object-contain" />
                      </div>
                    )}
                  </div>

                  {/* Social icons */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 text-gray-300">
                    {watchedValues.socialLinks?.facebook && (
                      <span className="w-7 h-7 rounded-full border border-gray-600/80 bg-neutral-900/40 flex items-center justify-center text-gray-300">
                        <Facebook className="h-3.5 w-3.5" />
                      </span>
                    )}
                    {watchedValues.socialLinks?.twitter && (
                      <span className="w-7 h-7 rounded-full border border-gray-600/80 bg-neutral-900/40 flex items-center justify-center text-gray-300">
                        <Twitter className="h-3.5 w-3.5" />
                      </span>
                    )}
                    {watchedValues.socialLinks?.instagram && (
                      <span className="w-7 h-7 rounded-full border border-gray-600/80 bg-neutral-900/40 flex items-center justify-center text-gray-300">
                        <Instagram className="h-3.5 w-3.5" />
                      </span>
                    )}
                    {watchedValues.socialLinks?.linkedin && (
                      <span className="w-7 h-7 rounded-full border border-gray-600/80 bg-neutral-900/40 flex items-center justify-center text-gray-300">
                        <Linkedin className="h-3.5 w-3.5" />
                      </span>
                    )}
                    {watchedValues.socialLinks?.tiktok && (
                      <span className="w-7 h-7 rounded-full border border-gray-600/80 bg-neutral-900/40 flex items-center justify-center text-gray-300">
                        <svg className="h-3 w-3 fill-current" viewBox="0 0 24 24">
                          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298-.002.595.042.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66a6.34 6.34 0 0 0 10.81 4.47V13a8.27 8.27 0 0 0 5.78 2.29V11.8a4.83 4.83 0 0 1-3.77-4.25V6.69z" />
                        </svg>
                      </span>
                    )}
                    {watchedValues.socialLinks?.youtube && (
                      <span className="w-7 h-7 rounded-full border border-gray-600/80 bg-neutral-900/40 flex items-center justify-center text-gray-300">
                        <Youtube className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>

                  {/* Member of */}
                  {watchedValues.membershipsEnabled && (watchedValues.memberships?.length || 0) > 0 && (
                    <div className="pt-2">
                      <h5 className="font-semibold text-[10px] tracking-widest uppercase text-white mb-1.5">MEMBER OF</h5>
                      <div className="flex flex-wrap gap-2">
                        {(watchedValues.memberships || []).map((m, i) => {
                          const img = previewUrls.memberships?.[i] || m.imageUrl || currentSettings.memberships?.[i]?.image;
                          return img ? (
                            <div key={i} className="h-7 w-16 bg-white/10 rounded border border-white/10 overflow-hidden flex items-center justify-center p-0.5">
                              <img src={img} alt={m.name || "Member"} className="max-h-full max-w-full object-contain" />
                            </div>
                          ) : null;
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Company Links Column */}
                <div className="space-y-2 lg:col-span-2">
                  <h4 className="font-bold text-xs tracking-wider uppercase text-amber-500">Company</h4>
                  <ul className="space-y-1.5 text-xs text-gray-400">
                    {(watchedValues.companyLinks || []).map((link, idx) => (
                      <li key={idx} className="hover:text-white transition-colors truncate">
                        {link.label || 'Link Label'}
                      </li>
                    ))}
                    {(watchedValues.companyLinks?.length || 0) === 0 && (
                      <li className="text-[11px] text-gray-500 italic">No company links added</li>
                    )}
                  </ul>
                </div>

                {/* Support Links Column */}
                <div className="space-y-2 lg:col-span-2">
                  <h4 className="font-bold text-xs tracking-wider uppercase text-amber-500">Support</h4>
                  <ul className="space-y-1.5 text-xs text-gray-400">
                    {(watchedValues.supportLinks || []).map((link, idx) => (
                      <li key={idx} className="hover:text-white transition-colors truncate">
                        {link.label || 'Link Label'}
                      </li>
                    ))}
                    {(watchedValues.supportLinks?.length || 0) === 0 && (
                      <li className="text-[11px] text-gray-500 italic">No support links added</li>
                    )}
                  </ul>
                </div>

                {/* Reach Us Column */}
                <div className="space-y-2 lg:col-span-4">
                  <h4 className="font-bold text-xs tracking-wider uppercase text-amber-500">Reach Us</h4>
                  <div className="space-y-2 text-xs text-gray-400">
                    <div>
                      <p className="flex items-start gap-1.5">
                        <MapPin className="h-3.5 w-3.5 mt-0.5 shrink-0 text-amber-500" />
                        <span className="font-semibold text-white">Head Office:</span>
                      </p>
                      <span className="line-clamp-2 pl-5 text-[11px] text-gray-400">{watchedValues.contact?.address || "Address"}</span>
                    </div>
                    {watchedValues.contact?.serviceCenter?.trim() && (
                      <div>
                        <p className="flex items-start gap-1.5">
                          <Wrench className="h-3.5 w-3.5 mt-0.5 shrink-0 text-amber-500" />
                          <span className="font-semibold text-white">Service Center:</span>
                        </p>
                        <span className="line-clamp-2 pl-5 text-[11px] text-gray-400">{watchedValues.contact.serviceCenter}</span>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5">
                      <a
                        href={watchedValues.contact?.phone ? `tel:${watchedValues.contact.phone}` : "#"}
                        className="flex items-center gap-1.5 text-gray-300 hover:text-white font-semibold transition-colors"
                      >
                        <Phone className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                        <span>{watchedValues.contact?.phoneLabel?.trim() || watchedValues.contact?.phone || "Phone"}</span>
                      </a>
                      {buildWhatsappHref(watchedValues.contact?.whatsapp) && (
                        <a
                          href={buildWhatsappHref(watchedValues.contact?.whatsapp)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1.5 text-emerald-300 hover:text-emerald-200 font-medium transition-colors"
                        >
                          <WhatsappIcon className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          <span>{watchedValues.contact?.whatsappLabel?.trim() || "WhatsApp Support"}</span>
                        </a>
                      )}
                    </div>
                    <a
                      href={watchedValues.contact?.email ? `mailto:${watchedValues.contact.email}` : "#"}
                      className="flex items-center gap-1.5 text-gray-300 hover:text-white transition-colors"
                    >
                      <Mail className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                      <span className="truncate">{watchedValues.contact?.email || "Email"}</span>
                    </a>
                  </div>
                </div>
              </div>

              {/* Payment Methods Row */}
              <div className="border-t border-gray-700/80 pt-4 mb-4 flex justify-center">
                <div className="w-full max-w-4xl overflow-hidden rounded flex justify-center">
                  {livePaymentImage && (
                    <img src={livePaymentImage} alt="Payment Methods" className="w-full max-h-14 object-contain" />
                  )}
                </div>
              </div>

              {/* Bottom Copyright & Security Badges Row */}
              <div className="border-t border-gray-700/80 pt-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-400">
                <p className="text-center sm:text-left">
                  {(liveCopyright || "")
                    .replace(/\{year\}/gi, String(new Date().getFullYear()))
                    .replace(/\{storeName\}/gi, liveStoreName)
                    .replace(/All Rights Reserved by .*$/i, 'All Rights Reserved.')
                    .trim()
                    .replace(/[\s.]+$/, '') + '.'}
                </p>
                <div className="flex items-center gap-2">
                  {(watchedValues.securityBadges || []).map((b, i) => {
                    const badgeImg = previewUrls.securityBadges?.[i] || b.imageUrl || currentSettings.securityBadges?.[i]?.image;
                    return badgeImg ? (
                      <img key={i} src={badgeImg} alt={b.name || "Badge"} className="h-5 object-contain" />
                    ) : null;
                  })}
                </div>
              </div>
              </>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Main Settings Tabs Form */}
      {isFetchingSettings ? (
        <div className="space-y-4">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-80 w-full rounded-xl" />
        </div>
      ) : (
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid grid-cols-2 md:grid-cols-6 h-auto p-1 bg-muted/80 rounded-xl gap-1">
            <TabsTrigger value="identity" className="flex items-center gap-1.5 py-2.5 data-[state=active]:bg-background data-[state=active]:shadow-sm">
              <Store className="h-4 w-4 text-primary" />
              <span className="font-medium text-xs md:text-sm">Store Identity</span>
            </TabsTrigger>
            <TabsTrigger value="contact_social" className="flex items-center gap-1.5 py-2.5 data-[state=active]:bg-background data-[state=active]:shadow-sm">
              <Phone className="h-4 w-4 text-blue-500" />
              <span className="font-medium text-xs md:text-sm">Contact & Social</span>
            </TabsTrigger>
            <TabsTrigger value="navigation" className="flex items-center gap-1.5 py-2.5 data-[state=active]:bg-background data-[state=active]:shadow-sm">
              <Link2 className="h-4 w-4 text-emerald-500" />
              <span className="font-medium text-xs md:text-sm">Quick Links</span>
            </TabsTrigger>
            <TabsTrigger value="apps_memberships" className="flex items-center gap-1.5 py-2.5 data-[state=active]:bg-background data-[state=active]:shadow-sm">
              <Smartphone className="h-4 w-4 text-purple-500" />
              <span className="font-medium text-xs md:text-sm">Apps & Badges</span>
            </TabsTrigger>
            <TabsTrigger value="payment_security" className="flex items-center gap-1.5 py-2.5 data-[state=active]:bg-background data-[state=active]:shadow-sm">
              <CreditCard className="h-4 w-4 text-amber-500" />
              <span className="font-medium text-xs md:text-sm">Payment Methods</span>
            </TabsTrigger>
            <TabsTrigger value="copyright_legal" className="flex items-center gap-1.5 py-2.5 data-[state=active]:bg-background data-[state=active]:shadow-sm">
              <ShieldCheck className="h-4 w-4 text-rose-500" />
              <span className="font-medium text-xs md:text-sm">Copyright & Legal</span>
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: STORE IDENTITY & LOGO */}
          <TabsContent value="identity" className="space-y-6 pt-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Store className="h-5 w-5 text-primary" />
                      Store Brand & Identity
                    </CardTitle>
                    <CardDescription>
                      Configure the store name and logo displayed prominently in the footer.
                    </CardDescription>
                  </div>
                  <Badge variant="outline" className="border-primary/30 text-primary">Core Brand</Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-6">
                {/* Store Name Input */}
                <div className="p-4 rounded-xl border bg-card/60 shadow-xs space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <Label htmlFor="storeName" className="text-base font-semibold text-foreground flex items-center gap-2">
                        Store Name <span className="text-destructive">*</span>
                        <Badge variant="secondary" className="text-[11px] font-normal">Displayed next to logo</Badge>
                      </Label>
                      <p className="text-xs text-muted-foreground">
                        The public brand name shown in the footer heading (e.g. <strong>eMotionView</strong> or your custom store name).
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5 p-2 rounded-lg bg-muted/60 border shrink-0">
                      <Label htmlFor="showStoreName" className="text-xs font-medium cursor-pointer">
                        Display text next to logo
                      </Label>
                      <Controller
                        control={control}
                        name="showStoreName"
                        render={({ field }) => (
                          <Switch
                            id="showStoreName"
                            checked={field.value}
                            onCheckedChange={field.onChange}
                          />
                        )}
                      />
                    </div>
                  </div>

                  <div className="relative">
                    <Store className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="storeName"
                      {...register('storeName')}
                      placeholder="e.g. eMotionView"
                      className="pl-9 font-semibold text-base"
                    />
                  </div>
                  {form.formState.errors.storeName && (
                    <p className="text-xs text-destructive font-medium">{form.formState.errors.storeName.message}</p>
                  )}
                </div>

                {/* Footer Logo */}
                <div className="p-4 rounded-xl border bg-card/60 shadow-xs space-y-4">
                  <div className="space-y-1">
                    <Label className="text-base font-semibold text-foreground flex items-center gap-2">
                      <ImageIcon className="h-4 w-4 text-primary" />
                      Footer Logo
                      <Badge variant="outline" className="text-[11px]">Recommended: 50×50px or 200×50px PNG/SVG</Badge>
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      Upload a transparent logo icon or enter an existing image URL. Rendered on the dark footer background.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
                    {/* Visual Preview Box */}
                    <div className="flex flex-col items-center justify-center p-4 rounded-xl border bg-[#1e2128] text-white space-y-2">
                      <span className="text-[11px] uppercase tracking-wider text-gray-400 font-semibold">Active Preview</span>
                      <div className="w-16 h-16 rounded-lg bg-white p-2 shadow-xs flex items-center justify-center overflow-hidden">
                        {liveLogo ? (
                          <img src={liveLogo} alt="Logo" className="w-full h-full object-contain" />
                        ) : (
                          <ImageIcon className="h-8 w-8 text-gray-400" />
                        )}
                      </div>
                      <div className="text-center">
                        <span className="font-bold text-sm text-white">{liveStoreName}</span>
                      </div>
                    </div>

                    {/* Upload & URL Inputs */}
                    <div className="md:col-span-2 space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor="logo" className="text-xs font-medium">Upload File from Device</Label>
                        <Input
                          id="logo"
                          type="file"
                          accept="image/*"
                          {...register('logo', {
                            onChange: (e) => {
                              const file = e.target.files?.[0] || null;
                              handleFileChange('logo', file);
                            }
                          })}
                        />
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="logoUrl" className="text-xs font-medium">Or Image URL</Label>
                        <Input
                          id="logoUrl"
                          {...register('logoUrl')}
                          placeholder="https://... or /api/r2/proxy?key=..."
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Footer Description */}
                <div className="p-4 rounded-xl border bg-card/60 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="description" className="text-base font-semibold text-foreground">
                      About Store / Footer Description
                    </Label>
                    <span className="text-xs text-muted-foreground font-mono">
                      {(watchedValues.description || "").length} characters
                    </span>
                  </div>
                  <Textarea
                    id="description"
                    rows={4}
                    {...register('description')}
                    placeholder="Enter a short bio or mission statement about your company displayed under the logo..."
                    className="leading-relaxed"
                  />
                  {form.formState.errors.description && (
                    <p className="text-xs text-destructive font-medium">{form.formState.errors.description.message}</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 2: CONTACT & SOCIAL */}
          <TabsContent value="contact_social" className="space-y-6 pt-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Phone className="h-5 w-5 text-blue-500" />
                  Contact Information
                </CardTitle>
                <CardDescription>
                  Store contact details shown under the "Address" section in the footer.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="contact.address" className="text-sm font-medium flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 text-rose-500" />
                    Physical Office Address
                  </Label>
                  <Input
                    id="contact.address"
                    {...register('contact.address')}
                    placeholder="10/25 (9th Commercial Floor), Eastern Plaza, Dhaka-1205"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="contact.serviceCenter" className="text-sm font-medium flex items-center gap-1.5">
                    <Wrench className="h-4 w-4 text-amber-500" />
                    Service Center Address
                  </Label>
                  <Input
                    id="contact.serviceCenter"
                    {...register('contact.serviceCenter')}
                    placeholder="Multiplan Centre Shop No-629, Level 6, Multiplan Centre, New Elephant Road"
                  />
                  <p className="text-xs text-muted-foreground">
                    Displayed under &quot;Service Center&quot; in the footer Reach Us section. Leave blank to hide.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="contact.phone" className="text-sm font-medium flex items-center gap-1.5">
                      <Phone className="h-4 w-4 text-emerald-500" />
                      Customer Support Hotline / Phone (tel: link)
                    </Label>
                    <Input
                      id="contact.phone"
                      {...register('contact.phone')}
                      placeholder="09677460460"
                      className="font-mono text-sm"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="contact.phoneLabel" className="text-sm font-medium">
                      Hotline Display Label (Optional)
                    </Label>
                    <Input
                      id="contact.phoneLabel"
                      {...register('contact.phoneLabel')}
                      placeholder="09677460460 or Hotline: 09677460460"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="contact.whatsapp" className="text-sm font-medium flex items-center gap-1.5">
                      <WhatsappIcon className="h-4 w-4 text-emerald-500" />
                      WhatsApp Support (Number or Link)
                    </Label>
                    <Input
                      id="contact.whatsapp"
                      {...register('contact.whatsapp')}
                      placeholder="01712345678 or https://wa.me/8801712345678"
                      className="font-mono text-sm"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="contact.whatsappLabel" className="text-sm font-medium">
                      WhatsApp Display Label (Optional)
                    </Label>
                    <Input
                      id="contact.whatsappLabel"
                      {...register('contact.whatsappLabel')}
                      placeholder="WhatsApp Support"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="contact.email" className="text-sm font-medium flex items-center gap-1.5">
                    <Mail className="h-4 w-4 text-blue-500" />
                    Support Email
                  </Label>
                  <Input
                    id="contact.email"
                    type="email"
                    {...register('contact.email')}
                    placeholder="support@emotionview.com.bd"
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Globe className="h-5 w-5 text-primary" />
                  Social Media Channels
                </CardTitle>
                <CardDescription>
                  Connect your brand's social media pages. Leave empty to hide any channel.
                </CardDescription>
              </CardHeader>

              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-3 rounded-lg border bg-card/60 space-y-2">
                    <Label className="text-xs font-semibold flex items-center gap-1.5 text-blue-600">
                      <Facebook className="h-4 w-4" /> Facebook Page
                    </Label>
                    <Input {...register('socialLinks.facebook')} placeholder="https://facebook.com/yourbrand" />
                  </div>

                  <div className="p-3 rounded-lg border bg-card/60 space-y-2">
                    <Label className="text-xs font-semibold flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
                      <Twitter className="h-4 w-4" /> Twitter / X Profile
                    </Label>
                    <Input {...register('socialLinks.twitter')} placeholder="https://x.com/yourbrand" />
                  </div>

                  <div className="p-3 rounded-lg border bg-card/60 space-y-2">
                    <Label className="text-xs font-semibold flex items-center gap-1.5 text-pink-600">
                      <Instagram className="h-4 w-4" /> Instagram Account
                    </Label>
                    <Input {...register('socialLinks.instagram')} placeholder="https://instagram.com/yourbrand" />
                  </div>

                  <div className="p-3 rounded-lg border bg-card/60 space-y-2">
                    <Label className="text-xs font-semibold flex items-center gap-1.5 text-blue-700">
                      <Linkedin className="h-4 w-4" /> LinkedIn Company
                    </Label>
                    <Input {...register('socialLinks.linkedin')} placeholder="https://linkedin.com/company/yourbrand" />
                  </div>

                  <div className="p-3 rounded-lg border bg-card/60 space-y-2">
                    <Label className="text-xs font-semibold flex items-center gap-1.5 text-red-600">
                      <Youtube className="h-4 w-4" /> YouTube Channel
                    </Label>
                    <Input {...register('socialLinks.youtube')} placeholder="https://youtube.com/@yourbrand" />
                  </div>

                  <div className="p-3 rounded-lg border bg-card/60 space-y-2">
                    <Label className="text-xs font-semibold flex items-center gap-1.5 text-emerald-600">
                      <Phone className="h-4 w-4" /> WhatsApp Support
                    </Label>
                    <Input {...register('socialLinks.whatsapp')} placeholder="https://wa.me/8801700000000" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 3: QUICK LINKS */}
          <TabsContent value="navigation" className="space-y-6 pt-4">
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Link2 className="h-5 w-5 text-emerald-500" />
                    Company Navigation Links
                  </CardTitle>
                  <CardDescription>
                    Manage the quick links displayed in the "COMPANY" column of the footer.
                  </CardDescription>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => appendCompanyLink({ label: '', href: '/' })}
                  className="shrink-0"
                >
                  <PlusCircle className="mr-1.5 h-4 w-4 text-emerald-600" /> Add Custom Link
                </Button>
              </CardHeader>

              <CardContent className="space-y-4">
                {/* Quick Presets Toolbar */}
                <div className="p-3 bg-muted/50 rounded-lg border space-y-2">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                    Quick Add Common Pages
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {PRESET_COMPANY_LINKS.map(preset => {
                      const alreadyAdded = (watchedValues.companyLinks || []).some(l => l.href === preset.href);
                      return (
                        <Button
                          key={preset.label}
                          type="button"
                          variant={alreadyAdded ? "secondary" : "outline"}
                          size="sm"
                          disabled={alreadyAdded}
                          onClick={() => appendCompanyLink(preset)}
                          className="text-xs h-7 px-2.5"
                        >
                          {alreadyAdded ? <Check className="mr-1 h-3 w-3 text-emerald-600" /> : <PlusCircle className="mr-1 h-3 w-3" />}
                          {preset.label}
                        </Button>
                      );
                    })}
                  </div>
                </div>

                {/* Company Link Items */}
                <div className="space-y-2.5">
                  {companyLinkFields.map((field, index) => (
                    <div
                      key={field.id}
                      className="flex items-center gap-3 p-3 rounded-xl border bg-card shadow-2xs hover:border-primary/40 transition-colors"
                    >
                      <span className="font-mono text-xs font-semibold text-muted-foreground w-6 text-center shrink-0">
                        #{index + 1}
                      </span>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 flex-1">
                        <Input
                          {...register(`companyLinks.${index}.label`)}
                          placeholder="Link Label (e.g. Privacy Policy)"
                          className="h-9 text-sm"
                        />
                        <Input
                          {...register(`companyLinks.${index}.href`)}
                          placeholder="URL / Path (e.g. /privacy)"
                          className="h-9 text-sm font-mono"
                        />
                      </div>

                      {/* Reorder and Delete Buttons */}
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={index === 0}
                          onClick={() => moveCompanyLink(index, index - 1)}
                          className="h-8 w-8 text-muted-foreground hover:text-foreground"
                          title="Move Up"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={index === companyLinkFields.length - 1}
                          onClick={() => moveCompanyLink(index, index + 1)}
                          className="h-8 w-8 text-muted-foreground hover:text-foreground"
                          title="Move Down"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeCompanyLink(index)}
                          className="h-8 w-8 text-destructive hover:bg-destructive/10"
                          title="Remove Link"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}

                  {companyLinkFields.length === 0 && (
                    <div className="p-8 text-center rounded-xl border border-dashed text-muted-foreground text-sm">
                      No navigation links configured. Click "Add Custom Link" or select from the presets above.
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Support Column Links */}
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Link2 className="h-5 w-5 text-amber-500" />
                    Support Navigation Links
                  </CardTitle>
                  <CardDescription>
                    Manage the quick links displayed in the &quot;SUPPORT&quot; column of the footer.
                  </CardDescription>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => appendSupportLink({ label: '', href: '/' })}
                  className="shrink-0"
                >
                  <PlusCircle className="mr-1.5 h-4 w-4 text-amber-600" /> Add Custom Link
                </Button>
              </CardHeader>

              <CardContent className="space-y-4">
                {/* Quick Presets Toolbar */}
                <div className="p-3 bg-muted/50 rounded-lg border space-y-2">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                    Quick Add Support Pages
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {PRESET_SUPPORT_LINKS.map(preset => {
                      const alreadyAdded = (watchedValues.supportLinks || []).some(
                        l => l.label.toLowerCase() === preset.label.toLowerCase()
                      );
                      return (
                        <Button
                          key={preset.label}
                          type="button"
                          variant={alreadyAdded ? "secondary" : "outline"}
                          size="sm"
                          disabled={alreadyAdded}
                          onClick={() => appendSupportLink(preset)}
                          className="text-xs h-7 px-2.5"
                        >
                          {alreadyAdded ? <Check className="mr-1 h-3 w-3 text-emerald-600" /> : <PlusCircle className="mr-1 h-3 w-3" />}
                          {preset.label}
                        </Button>
                      );
                    })}
                  </div>
                </div>

                {/* Support Link Items */}
                <div className="space-y-2.5">
                  {supportLinkFields.map((field, index) => (
                    <div
                      key={field.id}
                      className="flex items-center gap-3 p-3 rounded-xl border bg-card shadow-2xs hover:border-primary/40 transition-colors"
                    >
                      <span className="font-mono text-xs font-semibold text-muted-foreground w-6 text-center shrink-0">
                        #{index + 1}
                      </span>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 flex-1">
                        <Input
                          {...register(`supportLinks.${index}.label`)}
                          placeholder="Link Label (e.g. About Us)"
                          className="h-9 text-sm"
                        />
                        <Input
                          {...register(`supportLinks.${index}.href`)}
                          placeholder="URL / Path (e.g. /about)"
                          className="h-9 text-sm font-mono"
                        />
                      </div>

                      {/* Reorder and Delete Buttons */}
                      <div className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={index === 0}
                          onClick={() => moveSupportLink(index, index - 1)}
                          className="h-8 w-8 text-muted-foreground hover:text-foreground"
                          title="Move Up"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={index === supportLinkFields.length - 1}
                          onClick={() => moveSupportLink(index, index + 1)}
                          className="h-8 w-8 text-muted-foreground hover:text-foreground"
                          title="Move Down"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeSupportLink(index)}
                          className="h-8 w-8 text-destructive hover:bg-destructive/10"
                          title="Remove Link"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}

                  {supportLinkFields.length === 0 && (
                    <div className="p-8 text-center rounded-xl border border-dashed text-muted-foreground text-sm">
                      No support links configured. Click &quot;Add Custom Link&quot; or select from the presets above.
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 4: APPS & TRUST BADGES */}
          <TabsContent value="apps_memberships" className="space-y-6 pt-4">
            {/* App Store Links */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Smartphone className="h-5 w-5 text-purple-500" />
                  Mobile App Store Badges
                </CardTitle>
                <CardDescription>
                  Links to your iOS and Android mobile apps displayed with download badges.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Apple App Store */}
                  <div className="p-4 rounded-xl border bg-card/60 space-y-4">
                    <div className="flex items-center justify-between">
                      <Label className="font-semibold text-sm flex items-center gap-2">
                        Apple App Store
                      </Label>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">Enable</span>
                        <Controller
                          control={control}
                          name="appStore.enabled"
                          render={({ field }) => (
                            <Switch checked={field.value} onCheckedChange={field.onChange} />
                          )}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="w-32 h-10 bg-black/60 rounded border flex items-center justify-center overflow-hidden shrink-0">
                        {liveAppStoreImage && (
                          <img src={liveAppStoreImage} alt="App Store Badge" className="h-full w-full object-contain" />
                        )}
                      </div>
                      <div className="flex-1 space-y-1">
                        <Label className="text-xs text-muted-foreground">Change Badge Image</Label>
                        <Input
                          type="file"
                          accept="image/*"
                          {...register('appStore.image', {
                            onChange: (e) => handleFileChange('appStore', e.target.files?.[0] || null)
                          })}
                          className="h-8 text-xs"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium">Store URL</Label>
                      <Input {...register('appStore.link')} placeholder="https://apps.apple.com/..." />
                    </div>
                  </div>

                  {/* Google Play Store */}
                  <div className="p-4 rounded-xl border bg-card/60 space-y-4">
                    <div className="flex items-center justify-between">
                      <Label className="font-semibold text-sm flex items-center gap-2">
                        Google Play Store
                      </Label>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">Enable</span>
                        <Controller
                          control={control}
                          name="googlePlay.enabled"
                          render={({ field }) => (
                            <Switch checked={field.value} onCheckedChange={field.onChange} />
                          )}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="w-32 h-10 bg-black/60 rounded border flex items-center justify-center overflow-hidden shrink-0">
                        {liveGooglePlayImage && (
                          <img src={liveGooglePlayImage} alt="Google Play Badge" className="h-full w-full object-contain" />
                        )}
                      </div>
                      <div className="flex-1 space-y-1">
                        <Label className="text-xs text-muted-foreground">Change Badge Image</Label>
                        <Input
                          type="file"
                          accept="image/*"
                          {...register('googlePlay.image', {
                            onChange: (e) => handleFileChange('googlePlay', e.target.files?.[0] || null)
                          })}
                          className="h-8 text-xs"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium">Play Store URL</Label>
                      <Input {...register('googlePlay.link')} placeholder="https://play.google.com/..." />
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Memberships & Affiliations */}
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-purple-500" />
                    Memberships & Affiliations
                  </CardTitle>
                  <CardDescription>
                    Display organization affiliations (e.g. BASIS, e-CAB) in the footer.
                  </CardDescription>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <Controller
                    name="membershipsEnabled"
                    control={control}
                    render={({ field }) => (
                      <div className="flex items-center gap-2 bg-muted/60 hover:bg-muted/90 px-3 py-1.5 rounded-lg border border-border/70 transition-colors">
                        <Switch
                          id="memberships-enabled-switch"
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                        <Label
                          htmlFor="memberships-enabled-switch"
                          className="text-xs font-medium cursor-pointer select-none"
                        >
                          {field.value ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Enabled</span>
                          ) : (
                            <span className="text-muted-foreground">Disabled</span>
                          )}
                        </Label>
                      </div>
                    )}
                  />

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => appendMembership({
                      id: `mem-${Date.now()}`,
                      name: 'New Association',
                      link: '#',
                      imageUrl: 'https://placehold.co/100x40.png',
                      image: undefined
                    })}
                    className="shrink-0"
                  >
                    <PlusCircle className="mr-1.5 h-4 w-4" /> Add Membership
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                {/* Presets */}
                <div className="p-3 bg-muted/50 rounded-lg border flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Presets:</span>
                  {PRESET_MEMBERSHIPS.map(preset => (
                    <Button
                      key={preset.id}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => appendMembership({ ...preset, id: `${preset.id}-${Date.now()}`, image: undefined })}
                      className="text-xs h-7"
                    >
                      <PlusCircle className="mr-1 h-3 w-3" /> {preset.name}
                    </Button>
                  ))}
                </div>

                {/* List */}
                <div className="space-y-3">
                  {membershipFields.map((field, index) => {
                    const badgePreview = previewUrls.memberships?.[index] || watchedValues.memberships?.[index]?.imageUrl || currentSettings.memberships?.[index]?.image;
                    return (
                      <div
                        key={field.id}
                        className="p-4 rounded-xl border bg-card shadow-2xs space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-xs text-muted-foreground uppercase tracking-wider">
                            Badge #{index + 1}
                          </span>
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={index === 0}
                              onClick={() => moveMembership(index, index - 1)}
                              className="h-7 w-7"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={index === membershipFields.length - 1}
                              onClick={() => moveMembership(index, index + 1)}
                              className="h-7 w-7"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => removeMembership(index)}
                              className="h-7 w-7 text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-center">
                          {/* Preview */}
                          <div className="h-12 w-28 bg-[#1e2128] rounded border border-white/10 p-1 flex items-center justify-center shrink-0">
                            {badgePreview ? (
                              <img src={badgePreview} alt="Preview" className="max-h-full max-w-full object-contain" />
                            ) : (
                              <ImageIcon className="h-5 w-5 text-gray-500" />
                            )}
                          </div>

                          <div className="space-y-1">
                            <Label className="text-xs">Badge Name</Label>
                            <Input {...register(`memberships.${index}.name`)} placeholder="e.g. BASIS Member" className="h-8 text-xs" />
                          </div>

                          <div className="space-y-1">
                            <Label className="text-xs">Target Link</Label>
                            <Input {...register(`memberships.${index}.link`)} placeholder="https://..." className="h-8 text-xs" />
                          </div>

                          <div className="space-y-1">
                            <Label className="text-xs">Upload Logo (100×40)</Label>
                            <Input
                              type="file"
                              accept="image/*"
                              {...register(`memberships.${index}.image`, {
                                onChange: (e) => handleMembershipFileChange(index, e.target.files?.[0] || null)
                              })}
                              className="h-8 text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 5: PAYMENT & SECURITY */}
          <TabsContent value="payment_security" className="space-y-6 pt-4">
            {/* Payment Methods Banner */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <CreditCard className="h-5 w-5 text-amber-500" />
                      Payment Gateways & Methods Banner
                    </CardTitle>
                    <CardDescription>
                      Full-width banner showing accepted payment providers (bKash, Nagad, Visa, Mastercard, SSLCommerz).
                    </CardDescription>
                  </div>
                  <Badge variant="outline">Recommended: 1180×139px</Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                {/* Visual Preview */}
                <div className="p-4 rounded-xl border bg-[#1e2128] text-white space-y-2">
                  <div className="flex items-center justify-between text-xs text-gray-400">
                    <span className="font-semibold uppercase tracking-wider">Current Banner Rendering</span>
                    <span>1180×139 Aspect Ratio</span>
                  </div>
                  <div className="w-full max-h-24 flex items-center justify-center overflow-hidden rounded bg-black/40 p-2">
                    {livePaymentImage ? (
                      <img src={livePaymentImage} alt="Payment Banner" className="w-full max-h-20 object-contain" />
                    ) : (
                      <span className="text-xs text-gray-500">No payment banner image uploaded</span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="paymentMethodsImage" className="text-xs font-semibold">Upload New Banner</Label>
                    <Input
                      id="paymentMethodsImage"
                      type="file"
                      accept="image/*"
                      {...register('paymentMethodsImage', {
                        onChange: (e) => handleFileChange('paymentMethods', e.target.files?.[0] || null)
                      })}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="paymentMethodsImageUrl" className="text-xs font-semibold">Or Image URL</Label>
                    <Input
                      id="paymentMethodsImageUrl"
                      {...register('paymentMethodsImageUrl')}
                      placeholder="https://... or /api/r2/proxy?key=..."
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Security Badges */}
            <Card>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-emerald-500" />
                    Security & Trust Badges
                  </CardTitle>
                  <CardDescription>
                    Small security badges shown at the bottom right next to the copyright text (e.g. SSL Commerz, DMCA).
                  </CardDescription>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => appendSecurityBadge({
                    id: `badge-${Date.now()}`,
                    name: 'New Badge',
                    imageUrl: 'https://placehold.co/121x24.png',
                    image: undefined
                  })}
                >
                  <PlusCircle className="mr-1.5 h-4 w-4" /> Add Security Badge
                </Button>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="p-3 bg-muted/50 rounded-lg border flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Presets:</span>
                  {PRESET_SECURITY_BADGES.map(preset => (
                    <Button
                      key={preset.id}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => appendSecurityBadge({ ...preset, id: `${preset.id}-${Date.now()}`, image: undefined })}
                      className="text-xs h-7"
                    >
                      <PlusCircle className="mr-1 h-3 w-3" /> {preset.name}
                    </Button>
                  ))}
                </div>

                <div className="space-y-3">
                  {securityBadgeFields.map((field, index) => {
                    const badgePreview = previewUrls.securityBadges?.[index] || watchedValues.securityBadges?.[index]?.imageUrl || currentSettings.securityBadges?.[index]?.image;
                    return (
                      <div
                        key={field.id}
                        className="p-3 rounded-xl border bg-card shadow-2xs space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-xs text-muted-foreground uppercase tracking-wider">
                            Badge #{index + 1}
                          </span>
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={index === 0}
                              onClick={() => moveSecurityBadge(index, index - 1)}
                              className="h-7 w-7"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={index === securityBadgeFields.length - 1}
                              onClick={() => moveSecurityBadge(index, index + 1)}
                              className="h-7 w-7"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => removeSecurityBadge(index)}
                              className="h-7 w-7 text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
                          <div className="h-8 w-28 bg-[#1e2128] rounded border border-white/10 p-1 flex items-center justify-center shrink-0">
                            {badgePreview ? (
                              <img src={badgePreview} alt="Preview" className="max-h-full max-w-full object-contain" />
                            ) : (
                              <ImageIcon className="h-4 w-4 text-gray-500" />
                            )}
                          </div>

                          <div className="space-y-1">
                            <Label className="text-xs">Badge Name</Label>
                            <Input {...register(`securityBadges.${index}.name`)} placeholder="e.g. SSL Commerz" className="h-8 text-xs" />
                          </div>

                          <div className="space-y-1">
                            <Label className="text-xs">Upload Badge (121×24)</Label>
                            <Input
                              type="file"
                              accept="image/*"
                              {...register(`securityBadges.${index}.image`, {
                                onChange: (e) => handleSecurityBadgeFileChange(index, e.target.files?.[0] || null)
                              })}
                              className="h-8 text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* TAB 6: COPYRIGHT & LEGAL */}
          <TabsContent value="copyright_legal" className="space-y-6 pt-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-rose-500" />
                  Copyright Notice & Legal Line
                </CardTitle>
                <CardDescription>
                  Configure the bottom-most copyright attribution line.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="p-4 rounded-xl border bg-card/60 space-y-3">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="copyrightText" className="text-sm font-semibold">
                      Copyright Text Format
                    </Label>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-muted-foreground mr-1">Insert Tags:</span>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="text-xs h-6 px-2"
                        onClick={() => {
                          const current = watchedValues.copyrightText || "";
                          setValue('copyrightText', `${current} {year}`.trim(), { shouldDirty: true });
                        }}
                      >
                        + &#123;year&#125;
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="text-xs h-6 px-2"
                        onClick={() => {
                          const current = watchedValues.copyrightText || "";
                          setValue('copyrightText', `${current} {storeName}`.trim(), { shouldDirty: true });
                        }}
                      >
                        + &#123;storeName&#125;
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="text-xs h-6 px-2"
                        onClick={() => {
                          setValue('copyrightText', `© ${new Date().getFullYear()} ${liveStoreName}. All Rights Reserved by ${liveStoreName}`, { shouldDirty: true });
                        }}
                      >
                        Standard Template
                      </Button>
                    </div>
                  </div>

                  <Input
                    id="copyrightText"
                    {...register('copyrightText')}
                    placeholder={`© ${new Date().getFullYear()} ${liveStoreName}. All Rights Reserved`}
                    className="font-mono text-sm"
                  />

                  {/* Dynamic Output Preview */}
                  <div className="p-3 bg-muted rounded-lg border text-xs space-y-1">
                    <span className="font-semibold text-muted-foreground uppercase tracking-wider block text-[10px]">
                      Rendered Output in Footer:
                    </span>
                    <p className="text-foreground font-medium">
                      {(watchedValues.copyrightText || "")
                        .replace(/\{year\}/gi, String(new Date().getFullYear()))
                        .replace(/\{storeName\}/gi, liveStoreName)
                        .replace(/All Rights Reserved by .*$/i, 'All Rights Reserved.')
                        .trim()
                        .replace(/[\s.]+$/, '') + '.'}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Bottom Floating / Sticky Save Bar */}
        <div className="flex items-center justify-between p-4 rounded-xl border bg-background/95 backdrop-blur shadow-sm">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Info className="h-4 w-4 text-primary shrink-0" />
            <span>Changes will immediately update the live storefront footer upon saving.</span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSubmitting}
              onClick={handleResetToDefaults}
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              Reset to Defaults
            </Button>

            <Button
              type="submit"
              size="sm"
              disabled={isSubmitting}
              className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-5"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  Saving Changes...
                </>
              ) : (
                <>
                  <Save className="mr-1.5 h-4 w-4" />
                  Save Changes
                </>
              )}
            </Button>
          </div>
        </div>
      </form>
      )}
    </div>
  );
}
