"use client";

import { useState, useEffect, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { db, doc, getDoc, setDoc } from '@/lib/db';
import { useAuth } from '@/hooks/use-auth';
import { useCurrency } from '@/hooks/use-currency';
import { currencies, currencyFlags, currencyNames, currencySymbols } from '@/lib/currency';
import { cn } from '@/lib/utils';
import {
  AlertTriangle,
  Banknote,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  Globe,
  Info,
  KeyRound,
  Loader2,
  Lock,
  Save,
  ShieldCheck,
  Smartphone,
  Wifi,
  XCircle,
} from 'lucide-react';
import type {
  BkashSettings,
  SSLCommerzSettings,
  CODSettings,
  StripeSettings,
  PayPalSettings,
  CurrencySettings,
  Currency,
} from '@/lib/placeholder-data';

const bkashSettingsSchema = z
  .object({
    appKey: z.string().default(''),
    appSecret: z.string().default(''),
    username: z.string().default(''),
    password: z.string().default(''),
    isSandbox: z.boolean().default(true),
    isEnabled: z.boolean().default(false),
  })
  .superRefine((val, ctx) => {
    if (!val.isEnabled) return;
    if (!val.appKey.trim()) ctx.addIssue({ code: 'custom', path: ['appKey'], message: 'App Key is required when bKash is enabled' });
    if (!val.appSecret.trim()) ctx.addIssue({ code: 'custom', path: ['appSecret'], message: 'App Secret is required when bKash is enabled' });
    if (!val.username.trim()) ctx.addIssue({ code: 'custom', path: ['username'], message: 'Username is required when bKash is enabled' });
    if (!val.password.trim()) ctx.addIssue({ code: 'custom', path: ['password'], message: 'Password is required when bKash is enabled' });
  });

const sslcommerzSettingsSchema = z
  .object({
    storeId: z.string().default(''),
    storePassword: z.string().default(''),
    isSandbox: z.boolean().default(true),
    isEnabled: z.boolean().default(false),
  })
  .superRefine((val, ctx) => {
    if (!val.isEnabled) return;
    if (!val.storeId.trim()) ctx.addIssue({ code: 'custom', path: ['storeId'], message: 'Store ID is required when SSLCommerz is enabled' });
    if (!val.storePassword.trim()) ctx.addIssue({ code: 'custom', path: ['storePassword'], message: 'Store Password is required when SSLCommerz is enabled' });
  });

const codSettingsSchema = z.object({
  isEnabled: z.boolean().default(true),
});

const stripeSettingsSchema = z.object({
  publishableKey: z.string().optional().default(''),
  secretKey: z.string().optional().default(''),
  isSandbox: z.boolean().default(true),
  isEnabled: z.boolean().default(false),
});

const paypalSettingsSchema = z.object({
  clientId: z.string().optional().default(''),
  secret: z.string().optional().default(''),
  isSandbox: z.boolean().default(true),
  isEnabled: z.boolean().default(false),
});

type BkashSettingsFormData = z.infer<typeof bkashSettingsSchema>;
type SSLCommerzSettingsFormData = z.infer<typeof sslcommerzSettingsSchema>;
type CODSettingsFormData = z.infer<typeof codSettingsSchema>;
type StripeSettingsFormData = z.infer<typeof stripeSettingsSchema>;
type PayPalSettingsFormData = z.infer<typeof paypalSettingsSchema>;

interface SecretInputProps {
  id: string;
  label: string;
  value?: string;
  placeholder?: string;
  error?: string;
  registerProps: ReturnType<ReturnType<typeof useForm<any>>['register']>;
}

function SecretInput({ id, label, value, placeholder, error, registerProps }: SecretInputProps) {
  const [visible, setVisible] = useState(false);
  const isMasked = typeof value === 'string' && value.includes('••••');

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id} className="text-xs font-semibold">
          {label}
        </Label>
        {isMasked && (
          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
            <Lock className="h-2.5 w-2.5" /> Encrypted
          </span>
        )}
      </div>
      <div className="relative">
        <Input
          id={id}
          type={visible ? 'text' : 'password'}
          placeholder={placeholder}
          autoComplete="off"
          className="pr-9 h-9 text-xs sm:text-sm font-mono"
          {...registerProps}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? `Hide ${label}` : `Show ${label}`}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
        >
          {visible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        </button>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

function CopyUrlRow({ label, url }: { label: string; url: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/40 px-2.5 py-1.5">
      <div className="min-w-0 flex-1">
        <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
        <span className="block truncate font-mono text-[11px] text-foreground">{url}</span>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={handleCopy}
        className="h-7 px-2 text-xs shrink-0"
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5 mr-1 text-emerald-600" />
            Copied
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5 mr-1" />
            Copy
          </>
        )}
      </Button>
    </div>
  );
}

function GatewayStatusBadge({
  enabled,
  isSandbox,
  showMode = true,
}: {
  enabled: boolean;
  isSandbox?: boolean;
  showMode?: boolean;
}) {
  if (!enabled) {
    return (
      <Badge variant="outline" className="text-[11px] text-muted-foreground font-medium">
        Disabled
      </Badge>
    );
  }
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 text-[11px] font-semibold">
        Active
      </Badge>
      {showMode && (
        <Badge
          variant="outline"
          className={cn(
            'text-[10px] font-medium',
            isSandbox
              ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/30'
              : 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/30'
          )}
        >
          {isSandbox ? 'Sandbox' : 'Production'}
        </Badge>
      )}
    </div>
  );
}

export default function PaymentSettingsPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const { setCurrency: syncGlobalCurrency } = useCurrency();

  const [isLoading, setIsLoading] = useState(true);
  const [siteOrigin, setSiteOrigin] = useState('');
  const [activeTab, setActiveTab] = useState('local');

  // Saving & Test States
  const [isBkashSaving, setIsBkashSaving] = useState(false);
  const [isBkashTesting, setIsBkashTesting] = useState(false);
  const [bkashTestResult, setBkashTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const [isSSLSaving, setIsSSLSaving] = useState(false);
  const [isCODSaving, setIsCODSaving] = useState(false);
  const [isStripeSaving, setIsStripeSaving] = useState(false);
  const [isPayPalSaving, setIsPayPalSaving] = useState(false);
  const [isCurrencySaving, setIsCurrencySaving] = useState(false);
  const [selectedCurrency, setSelectedCurrency] = useState<Currency>('BDT');

  // Forms
  const bkashForm = useForm<BkashSettingsFormData>({
    resolver: zodResolver(bkashSettingsSchema),
    defaultValues: {
      appKey: '',
      appSecret: '',
      username: '',
      password: '',
      isSandbox: true,
      isEnabled: false,
    },
  });

  const sslForm = useForm<SSLCommerzSettingsFormData>({
    resolver: zodResolver(sslcommerzSettingsSchema),
    defaultValues: {
      storeId: '',
      storePassword: '',
      isSandbox: true,
      isEnabled: false,
    },
  });

  const codForm = useForm<CODSettingsFormData>({
    resolver: zodResolver(codSettingsSchema),
    defaultValues: { isEnabled: true },
  });

  const stripeForm = useForm<StripeSettingsFormData>({
    resolver: zodResolver(stripeSettingsSchema),
    defaultValues: {
      publishableKey: '',
      secretKey: '',
      isSandbox: true,
      isEnabled: false,
    },
  });

  const paypalForm = useForm<PayPalSettingsFormData>({
    resolver: zodResolver(paypalSettingsSchema),
    defaultValues: {
      clientId: '',
      secret: '',
      isSandbox: true,
      isEnabled: false,
    },
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setSiteOrigin(window.location.origin);
    }
  }, []);

  const fetchSettings = useCallback(async () => {
    setIsLoading(true);
    try {
      const [bkashSnap, sslSnap, codSnap, stripeSnap, paypalSnap, currencySnap] = await Promise.all([
        getDoc(doc(db, 'admin_settings', 'bkash_payment')),
        getDoc(doc(db, 'admin_settings', 'sslcommerz_payment')),
        getDoc(doc(db, 'admin_settings', 'cod_payment')),
        getDoc(doc(db, 'admin_settings', 'stripe_payment')),
        getDoc(doc(db, 'admin_settings', 'paypal_payment')),
        getDoc(doc(db, 'admin_settings', 'currency')),
      ]);

      if (bkashSnap.exists()) {
        const data = bkashSnap.data() as BkashSettings;
        bkashForm.reset({
          appKey: data.appKey || '',
          appSecret: data.appSecret || '',
          username: data.username || '',
          password: data.password || '',
          isSandbox: data.isSandbox ?? true,
          isEnabled: Boolean(data.isEnabled),
        });
      }

      if (sslSnap.exists()) {
        const data = sslSnap.data() as SSLCommerzSettings;
        sslForm.reset({
          storeId: data.storeId || '',
          storePassword: data.storePassword || '',
          isSandbox: data.isSandbox ?? true,
          isEnabled: Boolean(data.isEnabled),
        });
      }

      if (codSnap.exists()) {
        const data = codSnap.data() as CODSettings;
        codForm.reset({ isEnabled: data.isEnabled !== false });
      }

      if (stripeSnap.exists()) {
        const data = stripeSnap.data() as StripeSettings;
        stripeForm.reset({
          publishableKey: data.publishableKey || '',
          secretKey: data.secretKey || '',
          isSandbox: data.isSandbox ?? true,
          isEnabled: Boolean(data.isEnabled),
        });
      }

      if (paypalSnap.exists()) {
        const data = paypalSnap.data() as PayPalSettings;
        paypalForm.reset({
          clientId: data.clientId || '',
          secret: data.secret || '',
          isSandbox: data.isSandbox ?? true,
          isEnabled: Boolean(data.isEnabled),
        });
      }

      if (currencySnap.exists()) {
        const data = currencySnap.data() as CurrencySettings;
        if (data.currency) {
          setSelectedCurrency(data.currency);
        }
      }
    } catch (error) {
      console.error('Error fetching payment settings:', error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to load payment settings.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [toast, bkashForm, sslForm, codForm, stripeForm, paypalForm]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const onCurrencyChange = async (currency: Currency) => {
    if (!user) return;
    setIsCurrencySaving(true);
    const previousCurrency = selectedCurrency;
    setSelectedCurrency(currency);
    try {
      const settingsData: CurrencySettings = {
        currency,
        updatedAt: new Date().toISOString(),
        updatedBy: user.uid,
      };
      await setDoc(doc(db, 'admin_settings', 'currency'), settingsData);
      syncGlobalCurrency(currency);
      toast({
        title: 'Currency Updated',
        description: `Store default currency is now ${currency} (${currencyNames[currency]}).`,
      });
    } catch (error) {
      console.error('Error saving currency settings:', error);
      setSelectedCurrency(previousCurrency);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to update store currency.',
      });
    } finally {
      setIsCurrencySaving(false);
    }
  };

  const onBkashSubmit = async (data: BkashSettingsFormData) => {
    if (!user) return;
    setIsBkashSaving(true);
    setBkashTestResult(null);
    try {
      const baseURL = data.isSandbox
        ? 'https://tokenized.sandbox.bka.sh/v1.2.0-beta'
        : 'https://tokenized.pay.bka.sh/v1.2.0-beta';

      const settingsData: BkashSettings = {
        appKey: data.appKey.trim(),
        appSecret: data.appSecret.trim(),
        username: data.username.trim(),
        password: data.password.trim(),
        isSandbox: data.isSandbox,
        isEnabled: data.isEnabled,
        baseURL,
        updatedAt: new Date().toISOString(),
        updatedBy: user.uid,
      };

      await setDoc(doc(db, 'admin_settings', 'bkash_payment'), settingsData);
      toast({
        title: 'bKash Settings Saved',
        description: data.isEnabled
          ? `bKash is active in ${data.isSandbox ? 'Sandbox' : 'Production'} mode.`
          : 'bKash configuration saved (currently disabled).',
      });
    } catch (error) {
      console.error('Error saving bKash settings:', error);
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to save bKash settings.' });
    } finally {
      setIsBkashSaving(false);
    }
  };

  const handleTestBkash = async () => {
    setIsBkashTesting(true);
    setBkashTestResult(null);
    try {
      const res = await fetch('/api/bkash/grant-token', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.success) {
        const msg = `Connected! Token issued (${data.token_type || 'Bearer'}, expires in ${data.expires_in || 3600}s).`;
        setBkashTestResult({ ok: true, message: msg });
        toast({ title: 'bKash Connection Verified', description: msg });
      } else {
        const errMsg = data?.error || 'Could not obtain bKash token. Save enabled credentials first.';
        setBkashTestResult({ ok: false, message: errMsg });
        toast({ variant: 'destructive', title: 'bKash Connection Failed', description: errMsg });
      }
    } catch (error: any) {
      const errMsg = error?.message || 'Network error testing bKash connection.';
      setBkashTestResult({ ok: false, message: errMsg });
      toast({ variant: 'destructive', title: 'Error', description: errMsg });
    } finally {
      setIsBkashTesting(false);
    }
  };

  const onSSLSubmit = async (data: SSLCommerzSettingsFormData) => {
    if (!user) return;
    setIsSSLSaving(true);
    try {
      const settingsData: SSLCommerzSettings = {
        storeId: data.storeId.trim(),
        storePassword: data.storePassword.trim(),
        isSandbox: data.isSandbox,
        isEnabled: data.isEnabled,
        updatedAt: new Date().toISOString(),
        updatedBy: user.uid,
      };

      await setDoc(doc(db, 'admin_settings', 'sslcommerz_payment'), settingsData);
      toast({
        title: 'SSLCommerz Settings Saved',
        description: data.isEnabled
          ? `SSLCommerz is active in ${data.isSandbox ? 'Sandbox' : 'Production'} mode.`
          : 'SSLCommerz configuration saved (currently disabled).',
      });
    } catch (error) {
      console.error('Error saving SSLCommerz settings:', error);
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to save SSLCommerz settings.' });
    } finally {
      setIsSSLSaving(false);
    }
  };

  const onCODSubmit = async (data: CODSettingsFormData) => {
    if (!user) return;
    setIsCODSaving(true);
    try {
      const settingsData: CODSettings = {
        isEnabled: data.isEnabled,
        updatedAt: new Date().toISOString(),
        updatedBy: user.uid,
      };

      await setDoc(doc(db, 'admin_settings', 'cod_payment'), settingsData);
      toast({
        title: 'Cash on Delivery Saved',
        description: data.isEnabled
          ? 'Cash on Delivery is enabled at checkout.'
          : 'Cash on Delivery has been disabled.',
      });
    } catch (error) {
      console.error('Error saving COD settings:', error);
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to save COD settings.' });
    } finally {
      setIsCODSaving(false);
    }
  };

  const onStripeSubmit = async (data: StripeSettingsFormData) => {
    if (!user) return;
    setIsStripeSaving(true);
    try {
      const settingsData: StripeSettings = {
        publishableKey: (data.publishableKey || '').trim(),
        secretKey: (data.secretKey || '').trim(),
        isSandbox: data.isSandbox,
        isEnabled: data.isEnabled,
        updatedAt: new Date().toISOString(),
        updatedBy: user.uid,
      };

      await setDoc(doc(db, 'admin_settings', 'stripe_payment'), settingsData);
      toast({ title: 'Stripe Settings Saved', description: 'Stripe configuration updated.' });
    } catch (error) {
      console.error('Error saving Stripe settings:', error);
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to save Stripe settings.' });
    } finally {
      setIsStripeSaving(false);
    }
  };

  const onPayPalSubmit = async (data: PayPalSettingsFormData) => {
    if (!user) return;
    setIsPayPalSaving(true);
    try {
      const settingsData: PayPalSettings = {
        clientId: (data.clientId || '').trim(),
        secret: (data.secret || '').trim(),
        isSandbox: data.isSandbox,
        isEnabled: data.isEnabled,
        updatedAt: new Date().toISOString(),
        updatedBy: user.uid,
      };

      await setDoc(doc(db, 'admin_settings', 'paypal_payment'), settingsData);
      toast({ title: 'PayPal Settings Saved', description: 'PayPal configuration updated.' });
    } catch (error) {
      console.error('Error saving PayPal settings:', error);
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to save PayPal settings.' });
    } finally {
      setIsPayPalSaving(false);
    }
  };

  // Live watched state
  const bkashEnabled = bkashForm.watch('isEnabled');
  const bkashSandbox = bkashForm.watch('isSandbox');
  const sslEnabled = sslForm.watch('isEnabled');
  const sslSandbox = sslForm.watch('isSandbox');
  const codEnabled = codForm.watch('isEnabled');
  const stripeEnabled = stripeForm.watch('isEnabled');
  const stripeSandbox = stripeForm.watch('isSandbox');
  const paypalEnabled = paypalForm.watch('isEnabled');
  const paypalSandbox = paypalForm.watch('isSandbox');

  const activeLiveCount = (bkashEnabled ? 1 : 0) + (sslEnabled ? 1 : 0) + (codEnabled ? 1 : 0);

  if (isLoading) {
    return (
      <div className="space-y-6 p-4 md:p-6 max-w-6xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-4 w-96" />
          </div>
          <Skeleton className="h-9 w-44" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
        <Skeleton className="h-40 rounded-xl" />
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <Skeleton className="h-96 rounded-xl" />
          <Skeleton className="h-96 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 md:p-6 max-w-6xl mx-auto">
      {/* Page Header Card */}
      <Card className="border-border/80 shadow-xs bg-card overflow-hidden">
        <CardContent className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="h-11 w-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0 border border-primary/20 shadow-xs">
              <CreditCard className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Payment Gateway Settings</h1>
              <p className="text-muted-foreground mt-0.5 text-xs sm:text-sm">
                Manage default store currency, live Bangladesh payment gateways, Cash on Delivery, and merchant credentials.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
            <Badge
              variant="outline"
              className="h-9 px-3.5 gap-1.5 text-xs font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25"
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>
                <strong>{activeLiveCount}</strong> / 3 Checkout Gateways Active
              </span>
            </Badge>
          </div>
        </CardContent>
      </Card>

      {/* Live Overview Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-card border-border/80 shadow-xs">
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                Store Currency
              </p>
              <p className="text-xl font-bold mt-1 flex items-center gap-1.5 truncate">
                <span>{currencyFlags[selectedCurrency]}</span>
                <span>{selectedCurrency}</span>
                <span className="text-sm font-medium text-muted-foreground">
                  ({currencySymbols[selectedCurrency]})
                </span>
              </p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Coins className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card
          onClick={() => setActiveTab('local')}
          className="bg-card border-border/80 shadow-xs cursor-pointer hover:border-pink-500/40 transition-colors"
        >
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-1.5">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                bKash Checkout
              </p>
              <GatewayStatusBadge enabled={bkashEnabled} isSandbox={bkashSandbox} />
            </div>
            <div className="h-10 w-10 rounded-lg bg-pink-500/10 text-pink-600 dark:text-pink-400 flex items-center justify-center shrink-0">
              <Smartphone className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card
          onClick={() => setActiveTab('local')}
          className="bg-card border-border/80 shadow-xs cursor-pointer hover:border-blue-500/40 transition-colors"
        >
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-1.5">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                SSLCommerz
              </p>
              <GatewayStatusBadge enabled={sslEnabled} isSandbox={sslSandbox} />
            </div>
            <div className="h-10 w-10 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card
          onClick={() => setActiveTab('local')}
          className="bg-card border-border/80 shadow-xs cursor-pointer hover:border-emerald-500/40 transition-colors"
        >
          <CardContent className="p-4 flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-1.5">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                Cash on Delivery
              </p>
              <GatewayStatusBadge enabled={codEnabled} showMode={false} />
            </div>
            <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Banknote className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {activeLiveCount === 0 && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>No Active Checkout Payment Methods</AlertTitle>
          <AlertDescription>
            bKash, SSLCommerz, and Cash on Delivery are all disabled. Enable at least one live payment gateway so customers can place orders at checkout.
          </AlertDescription>
        </Alert>
      )}

      {/* Main Navigation Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid w-full sm:w-auto sm:inline-grid grid-cols-2 h-11 p-1 rounded-xl bg-card border border-border/80 shadow-xs">
          <TabsTrigger
            value="local"
            className="text-xs sm:text-sm font-semibold gap-1.5 rounded-lg px-4 transition-all data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
          >
            <ShieldCheck
              className={cn(
                'h-4 w-4 shrink-0 transition-colors',
                activeTab === 'local' ? 'text-primary-foreground' : 'text-emerald-600'
              )}
            />
            <span>Currency &amp; Live Gateways</span>
          </TabsTrigger>
          <TabsTrigger
            value="international"
            className="text-xs sm:text-sm font-semibold gap-1.5 rounded-lg px-4 transition-all data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
          >
            <Globe
              className={cn(
                'h-4 w-4 shrink-0 transition-colors',
                activeTab === 'international' ? 'text-primary-foreground' : 'text-blue-600'
              )}
            />
            <span>International (Preview)</span>
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: CURRENCY, COD, BKASH & SSLCOMMERZ */}
        <TabsContent value="local" className="space-y-6 mt-0">
          {/* Currency + Cash on Delivery Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Store Currency Card */}
            <Card className="border-border/80 shadow-xs overflow-hidden">
              <CardHeader className="pb-4 border-b bg-muted/20">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="h-9 w-9 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <Coins className="h-4 w-4" />
                    </div>
                    <div>
                      <CardTitle className="text-base font-bold">Default Store Currency</CardTitle>
                      <CardDescription className="text-xs">
                        Applied immediately across storefront pricing and checkout
                      </CardDescription>
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-5 space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="currency" className="text-xs font-semibold">
                    Active Display &amp; Checkout Currency
                  </Label>
                  <div className="flex items-center gap-3">
                    <Select
                      value={selectedCurrency}
                      onValueChange={(val) => onCurrencyChange(val as Currency)}
                      disabled={isCurrencySaving}
                    >
                      <SelectTrigger id="currency" className="w-full sm:w-[320px] h-10 text-sm">
                        <SelectValue placeholder="Select currency" />
                      </SelectTrigger>
                      <SelectContent>
                        {currencies.map((code) => (
                          <SelectItem key={code} value={code}>
                            <span className="flex items-center gap-2">
                              <span>{currencyFlags[code]}</span>
                              <span className="font-semibold">{code}</span>
                              <span className="text-muted-foreground">
                                — {currencyNames[code]} ({currencySymbols[code]})
                              </span>
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {isCurrencySaving && <Loader2 className="h-4 w-4 animate-spin text-primary shrink-0" />}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Note: bKash and SSLCommerz merchant APIs process online gateway charges in{' '}
                  <strong className="text-foreground">BDT (৳)</strong>.
                </p>
              </CardContent>
            </Card>

            {/* Cash on Delivery Card */}
            <form onSubmit={codForm.handleSubmit(onCODSubmit)} className="flex">
              <Card className="border-border/80 shadow-xs overflow-hidden flex flex-col w-full">
                <CardHeader className="pb-4 border-b bg-emerald-500/[0.04]">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="h-9 w-9 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <Banknote className="h-4 w-4" />
                      </div>
                      <div>
                        <CardTitle className="text-base font-bold text-emerald-700 dark:text-emerald-400">
                          Cash on Delivery (COD)
                        </CardTitle>
                        <CardDescription className="text-xs">
                          Pay in cash directly upon order delivery
                        </CardDescription>
                      </div>
                    </div>
                    <GatewayStatusBadge enabled={codEnabled} showMode={false} />
                  </div>
                </CardHeader>
                <CardContent className="pt-5 flex-1 flex flex-col justify-between gap-5">
                  <div className="flex items-center justify-between gap-4 rounded-xl border bg-muted/30 p-3.5">
                    <div className="space-y-0.5">
                      <Label htmlFor="cod-enabled" className="text-sm font-semibold cursor-pointer">
                        Enable Cash on Delivery
                      </Label>
                      <p className="text-xs text-muted-foreground">
                        Show COD option on checkout; orders start in Pending verification state.
                      </p>
                    </div>
                    <Switch
                      id="cod-enabled"
                      checked={codEnabled}
                      onCheckedChange={(c) => codForm.setValue('isEnabled', c, { shouldDirty: true })}
                    />
                  </div>

                  <div className="flex items-center justify-end">
                    <Button
                      type="submit"
                      disabled={isCODSaving}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
                    >
                      {isCODSaving ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="mr-2 h-4 w-4" />
                      )}
                      Save COD Settings
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </form>
          </div>

          {/* bKash & SSLCommerz Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
            {/* bKash Settings */}
            <form onSubmit={bkashForm.handleSubmit(onBkashSubmit)}>
              <Card className="border-border/80 shadow-xs overflow-hidden">
                <CardHeader className="pb-4 border-b bg-pink-500/[0.04]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="h-9 w-9 rounded-lg bg-pink-500/15 text-pink-600 dark:text-pink-400 flex items-center justify-center shrink-0">
                        <Smartphone className="h-4 w-4" />
                      </div>
                      <div>
                        <CardTitle className="text-base font-bold text-pink-600 dark:text-pink-400">
                          bKash Payment Gateway
                        </CardTitle>
                        <CardDescription className="text-xs">
                          Tokenized Checkout API v1.2.0-beta
                        </CardDescription>
                      </div>
                    </div>
                    <GatewayStatusBadge enabled={bkashEnabled} isSandbox={bkashSandbox} />
                  </div>
                </CardHeader>

                <CardContent className="pt-5 space-y-5">
                  {/* Enable & Environment Controls */}
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="flex items-center justify-between gap-2 rounded-xl border bg-muted/30 px-3.5 py-2.5">
                      <div className="space-y-0.5 min-w-0">
                        <Label htmlFor="bkash-enabled" className="text-xs font-semibold cursor-pointer">
                          Enable bKash
                        </Label>
                        <p className="text-[11px] text-muted-foreground">Show at checkout</p>
                      </div>
                      <Switch
                        id="bkash-enabled"
                        checked={bkashEnabled}
                        onCheckedChange={(c) => bkashForm.setValue('isEnabled', c, { shouldDirty: true })}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-xl border bg-muted/30 px-3.5 py-2.5">
                      <div className="space-y-0.5 min-w-0">
                        <Label htmlFor="bkash-sandbox" className="text-xs font-semibold cursor-pointer">
                          Sandbox Mode
                        </Label>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {bkashSandbox ? 'tokenized.sandbox.bka.sh' : 'tokenized.pay.bka.sh'}
                        </p>
                      </div>
                      <Switch
                        id="bkash-sandbox"
                        checked={bkashSandbox}
                        onCheckedChange={(c) => bkashForm.setValue('isSandbox', c, { shouldDirty: true })}
                      />
                    </div>
                  </div>

                  {/* Merchant Credentials */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      <KeyRound className="h-3.5 w-3.5 text-pink-600" />
                      <span>Merchant Credentials</span>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-4 items-start">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between min-h-[16px]">
                          <Label htmlFor="bkash-app-key" className="text-xs font-semibold">
                            App Key
                          </Label>
                        </div>
                        <Input
                          id="bkash-app-key"
                          type="text"
                          placeholder="Enter bKash App Key"
                          className="h-9 text-xs sm:text-sm font-mono"
                          {...bkashForm.register('appKey')}
                        />
                        {bkashForm.formState.errors.appKey && (
                          <p className="text-xs text-destructive">
                            {bkashForm.formState.errors.appKey.message}
                          </p>
                        )}
                      </div>

                      <SecretInput
                        id="bkash-app-secret"
                        label="App Secret"
                        value={bkashForm.watch('appSecret')}
                        placeholder="Enter App Secret"
                        error={bkashForm.formState.errors.appSecret?.message}
                        registerProps={bkashForm.register('appSecret')}
                      />

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between min-h-[16px]">
                          <Label htmlFor="bkash-username" className="text-xs font-semibold">
                            Merchant Username
                          </Label>
                        </div>
                        <Input
                          id="bkash-username"
                          type="text"
                          placeholder="Enter Username"
                          className="h-9 text-xs sm:text-sm font-mono"
                          {...bkashForm.register('username')}
                        />
                        {bkashForm.formState.errors.username && (
                          <p className="text-xs text-destructive">
                            {bkashForm.formState.errors.username.message}
                          </p>
                        )}
                      </div>

                      <SecretInput
                        id="bkash-password"
                        label="Merchant Password"
                        value={bkashForm.watch('password')}
                        placeholder="Enter Password"
                        error={bkashForm.formState.errors.password?.message}
                        registerProps={bkashForm.register('password')}
                      />
                    </div>
                  </div>

                  {/* Callback URL */}
                  {siteOrigin && (
                    <div className="space-y-2 pt-1">
                      <CopyUrlRow label="Authorized Callback URL" url={`${siteOrigin}/checkout/callback`} />
                    </div>
                  )}

                  {/* Diagnostic Result */}
                  {bkashTestResult && (
                    <div
                      className={cn(
                        'flex items-start gap-2 rounded-lg border px-3 py-2 text-xs',
                        bkashTestResult.ok
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                          : 'bg-destructive/10 border-destructive/30 text-destructive'
                      )}
                    >
                      {bkashTestResult.ok ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      )}
                      <span>{bkashTestResult.message}</span>
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleTestBkash}
                      disabled={isBkashTesting || isBkashSaving}
                      className="h-9 text-xs font-medium"
                    >
                      {isBkashTesting ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Wifi className="mr-1.5 h-3.5 w-3.5 text-pink-600" />
                      )}
                      Test Grant Token
                    </Button>

                    <Button
                      type="submit"
                      disabled={isBkashSaving}
                      className="bg-pink-600 hover:bg-pink-700 text-white shadow-xs"
                    >
                      {isBkashSaving ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="mr-2 h-4 w-4" />
                      )}
                      Save bKash Settings
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </form>

            {/* SSLCommerz Settings */}
            <form onSubmit={sslForm.handleSubmit(onSSLSubmit)}>
              <Card className="border-border/80 shadow-xs overflow-hidden">
                <CardHeader className="pb-4 border-b bg-blue-500/[0.04]">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-9 w-9 rounded-lg bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                        <ShieldCheck className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <CardTitle className="text-base font-bold text-blue-600 dark:text-blue-400 truncate">
                          SSLCommerz Gateway
                        </CardTitle>
                        <CardDescription className="text-xs truncate">
                          Cards, MFS &amp; Net Banking checkout
                        </CardDescription>
                      </div>
                    </div>
                    <div className="shrink-0">
                      <GatewayStatusBadge enabled={sslEnabled} isSandbox={sslSandbox} />
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="pt-5 space-y-5">
                  {/* Enable & Environment Controls */}
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="flex items-center justify-between gap-2 rounded-xl border bg-muted/30 px-3.5 py-2.5">
                      <div className="space-y-0.5 min-w-0">
                        <Label htmlFor="ssl-enabled" className="text-xs font-semibold cursor-pointer">
                          Enable Gateway
                        </Label>
                        <p className="text-[11px] text-muted-foreground">Show at checkout</p>
                      </div>
                      <Switch
                        id="ssl-enabled"
                        checked={sslEnabled}
                        onCheckedChange={(c) => sslForm.setValue('isEnabled', c, { shouldDirty: true })}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-xl border bg-muted/30 px-3.5 py-2.5">
                      <div className="space-y-0.5 min-w-0">
                        <Label htmlFor="ssl-sandbox" className="text-xs font-semibold cursor-pointer">
                          Sandbox Mode
                        </Label>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {sslSandbox ? 'sandbox.sslcommerz.com' : 'securepay.sslcommerz.com'}
                        </p>
                      </div>
                      <Switch
                        id="ssl-sandbox"
                        checked={sslSandbox}
                        onCheckedChange={(c) => sslForm.setValue('isSandbox', c, { shouldDirty: true })}
                      />
                    </div>
                  </div>

                  {/* Merchant Credentials */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      <KeyRound className="h-3.5 w-3.5 text-blue-600" />
                      <span>Store Credentials</span>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-4 items-start">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between min-h-[16px]">
                          <Label htmlFor="ssl-store-id" className="text-xs font-semibold">
                            Store ID
                          </Label>
                        </div>
                        <Input
                          id="ssl-store-id"
                          type="text"
                          placeholder="Enter SSLCommerz Store ID"
                          className="h-9 text-xs sm:text-sm font-mono"
                          {...sslForm.register('storeId')}
                        />
                        {sslForm.formState.errors.storeId && (
                          <p className="text-xs text-destructive">
                            {sslForm.formState.errors.storeId.message}
                          </p>
                        )}
                      </div>

                      <SecretInput
                        id="ssl-store-password"
                        label="Store Password"
                        value={sslForm.watch('storePassword')}
                        placeholder="Enter Store Password"
                        error={sslForm.formState.errors.storePassword?.message}
                        registerProps={sslForm.register('storePassword')}
                      />
                    </div>
                  </div>

                  {/* Merchant Callback & IPN URLs */}
                  {siteOrigin && (
                    <div className="space-y-2 pt-1">
                      <span className="block text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                        Merchant Portal Redirect &amp; IPN Endpoints
                      </span>
                      <div className="space-y-1.5">
                        <CopyUrlRow label="IPN Listener URL" url={`${siteOrigin}/api/sslcommerz/ipn`} />
                        <CopyUrlRow label="Success URL" url={`${siteOrigin}/checkout/sslcommerz/success`} />
                        <CopyUrlRow label="Fail URL" url={`${siteOrigin}/checkout/sslcommerz/fail`} />
                        <CopyUrlRow label="Cancel URL" url={`${siteOrigin}/checkout/sslcommerz/cancel`} />
                      </div>
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex items-center justify-end pt-3 border-t">
                    <Button
                      type="submit"
                      disabled={isSSLSaving}
                      className="bg-blue-600 hover:bg-blue-700 text-white shadow-xs"
                    >
                      {isSSLSaving ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="mr-2 h-4 w-4" />
                      )}
                      Save SSLCommerz Settings
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </form>
          </div>
        </TabsContent>

        {/* TAB 2: INTERNATIONAL GATEWAYS (STRIPE & PAYPAL PREVIEW) */}
        <TabsContent value="international" className="space-y-6 mt-0">
          <Alert className="border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-300">
            <Info className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <AlertTitle className="text-sm font-semibold">Checkout Integration Preview</AlertTitle>
            <AlertDescription className="text-xs">
              Stripe and PayPal configuration keys can be stored here for future rollout, but live checkout currently processes orders through{' '}
              <strong>bKash</strong>, <strong>SSLCommerz</strong>, and <strong>Cash on Delivery</strong>. Enabling Stripe or PayPal will display an unavailable notice at checkout.
            </AlertDescription>
          </Alert>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
            {/* Stripe Settings */}
            <form onSubmit={stripeForm.handleSubmit(onStripeSubmit)}>
              <Card className="border-border/80 shadow-xs overflow-hidden">
                <CardHeader className="pb-4 border-b bg-purple-500/[0.04]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="h-9 w-9 rounded-lg bg-purple-500/15 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                        <CreditCard className="h-4 w-4" />
                      </div>
                      <div>
                        <CardTitle className="text-base font-bold text-purple-600 dark:text-purple-400 flex items-center gap-2">
                          <span>Stripe</span>
                          <Badge variant="outline" className="text-[10px] font-medium">Preview</Badge>
                        </CardTitle>
                        <CardDescription className="text-xs">
                          International card gateway credentials
                        </CardDescription>
                      </div>
                    </div>
                    <GatewayStatusBadge enabled={stripeEnabled} isSandbox={stripeSandbox} />
                  </div>
                </CardHeader>

                <CardContent className="pt-5 space-y-5">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="flex items-center justify-between rounded-xl border bg-muted/30 px-3.5 py-2.5">
                      <Label htmlFor="stripe-enabled" className="text-xs font-semibold cursor-pointer">
                        Show on Checkout
                      </Label>
                      <Switch
                        id="stripe-enabled"
                        checked={stripeEnabled}
                        onCheckedChange={(c) => stripeForm.setValue('isEnabled', c, { shouldDirty: true })}
                      />
                    </div>
                    <div className="flex items-center justify-between rounded-xl border bg-muted/30 px-3.5 py-2.5">
                      <Label htmlFor="stripe-sandbox" className="text-xs font-semibold cursor-pointer">
                        Test Mode
                      </Label>
                      <Switch
                        id="stripe-sandbox"
                        checked={stripeSandbox}
                        onCheckedChange={(c) => stripeForm.setValue('isSandbox', c, { shouldDirty: true })}
                      />
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="stripe-pk" className="text-xs font-semibold">
                        Publishable Key
                      </Label>
                      <Input
                        id="stripe-pk"
                        type="text"
                        placeholder="pk_test_..."
                        className="h-9 text-xs sm:text-sm font-mono"
                        {...stripeForm.register('publishableKey')}
                      />
                    </div>
                    <SecretInput
                      id="stripe-sk"
                      label="Secret Key"
                      value={stripeForm.watch('secretKey')}
                      placeholder="sk_test_..."
                      error={stripeForm.formState.errors.secretKey?.message}
                      registerProps={stripeForm.register('secretKey')}
                    />
                  </div>

                  <div className="flex items-center justify-end pt-3 border-t">
                    <Button
                      type="submit"
                      disabled={isStripeSaving}
                      className="bg-purple-600 hover:bg-purple-700 text-white shadow-xs"
                    >
                      {isStripeSaving ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="mr-2 h-4 w-4" />
                      )}
                      Save Stripe Settings
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </form>

            {/* PayPal Settings */}
            <form onSubmit={paypalForm.handleSubmit(onPayPalSubmit)}>
              <Card className="border-border/80 shadow-xs overflow-hidden">
                <CardHeader className="pb-4 border-b bg-sky-500/[0.04]">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="h-9 w-9 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                        <Globe className="h-4 w-4" />
                      </div>
                      <div>
                        <CardTitle className="text-base font-bold text-sky-600 dark:text-sky-400 flex items-center gap-2">
                          <span>PayPal</span>
                          <Badge variant="outline" className="text-[10px] font-medium">Preview</Badge>
                        </CardTitle>
                        <CardDescription className="text-xs">
                          International PayPal wallet credentials
                        </CardDescription>
                      </div>
                    </div>
                    <GatewayStatusBadge enabled={paypalEnabled} isSandbox={paypalSandbox} />
                  </div>
                </CardHeader>

                <CardContent className="pt-5 space-y-5">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="flex items-center justify-between rounded-xl border bg-muted/30 px-3.5 py-2.5">
                      <Label htmlFor="paypal-enabled" className="text-xs font-semibold cursor-pointer">
                        Show on Checkout
                      </Label>
                      <Switch
                        id="paypal-enabled"
                        checked={paypalEnabled}
                        onCheckedChange={(c) => paypalForm.setValue('isEnabled', c, { shouldDirty: true })}
                      />
                    </div>
                    <div className="flex items-center justify-between rounded-xl border bg-muted/30 px-3.5 py-2.5">
                      <Label htmlFor="paypal-sandbox" className="text-xs font-semibold cursor-pointer">
                        Sandbox Mode
                      </Label>
                      <Switch
                        id="paypal-sandbox"
                        checked={paypalSandbox}
                        onCheckedChange={(c) => paypalForm.setValue('isSandbox', c, { shouldDirty: true })}
                      />
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="paypal-client-id" className="text-xs font-semibold">
                        Client ID
                      </Label>
                      <Input
                        id="paypal-client-id"
                        type="text"
                        placeholder="PayPal Client ID"
                        className="h-9 text-xs sm:text-sm font-mono"
                        {...paypalForm.register('clientId')}
                      />
                    </div>
                    <SecretInput
                      id="paypal-secret"
                      label="Client Secret"
                      value={paypalForm.watch('secret')}
                      placeholder="PayPal Secret"
                      error={paypalForm.formState.errors.secret?.message}
                      registerProps={paypalForm.register('secret')}
                    />
                  </div>

                  <div className="flex items-center justify-end pt-3 border-t">
                    <Button
                      type="submit"
                      disabled={isPayPalSaving}
                      className="bg-sky-600 hover:bg-sky-700 text-white shadow-xs"
                    >
                      {isPayPalSaving ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="mr-2 h-4 w-4" />
                      )}
                      Save PayPal Settings
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </form>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
