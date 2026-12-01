"use client";

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { doc, getDoc, setDoc } from '@/lib/db';
import { useAuth } from '@/hooks/use-auth';
import {
  isValidFbPixelId,
  isValidGaId,
  isValidGoogleAdsId,
  isValidGtmId,
  isValidTiktokPixelId,
} from '@/lib/security';
import {
  Loader2,
  Activity,
  Code2,
  Save,
  Tag,
  BarChart3,
  Megaphone,
  Share2,
  Music2,
  CheckCircle2,
} from 'lucide-react';

interface TrackingSettings {
  gtmId: string;
  gtmEnabled: boolean;
  gaId: string;
  gaEnabled: boolean;
  googleAdsId: string;
  googleAdsConversionLabel: string;
  googleAdsEnabled: boolean;
  fbPixelId: string;
  fbPixelEnabled: boolean;
  tiktokPixelId: string;
  tiktokPixelEnabled: boolean;
  customHeadCode: string;
  customHeadEnabled: boolean;
  customBodyCode: string;
  customBodyEnabled: boolean;
  customFooterCode: string;
  customFooterEnabled: boolean;
}

const defaultSettings: TrackingSettings = {
  gtmId: '',
  gtmEnabled: false,
  gaId: '',
  gaEnabled: false,
  googleAdsId: '',
  googleAdsConversionLabel: '',
  googleAdsEnabled: false,
  fbPixelId: '',
  fbPixelEnabled: false,
  tiktokPixelId: '',
  tiktokPixelEnabled: false,
  customHeadCode: '',
  customHeadEnabled: false,
  customBodyCode: '',
  customBodyEnabled: false,
  customFooterCode: '',
  customFooterEnabled: false,
};

export default function TrackingSettingsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [settings, setSettings] = useState<TrackingSettings>(defaultSettings);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const fetchSettings = useCallback(async () => {
    setIsLoading(true);
    try {
      const settingsRef = doc({} as any, 'settings', 'tracking');
      const settingsSnap = await getDoc(settingsRef);

      if (settingsSnap.exists()) {
        setSettings({ ...defaultSettings, ...settingsSnap.data() });
      }
    } catch (error) {
      console.error('Failed to fetch tracking settings:', error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to load tracking settings',
      });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const validateSettings = (): boolean => {
    if (settings.gtmEnabled && !settings.gtmId.trim()) {
      toast({
        variant: 'destructive',
        title: 'Validation Error',
        description: 'Google Tag Manager ID is required when enabled.',
      });
      return false;
    }
    if (settings.gtmId.trim() && !isValidGtmId(settings.gtmId)) {
      toast({
        variant: 'destructive',
        title: 'Validation Error',
        description: 'Invalid GTM format (expected GTM-XXXXXXX).',
      });
      return false;
    }

    if (settings.gaEnabled && !settings.gaId.trim()) {
      toast({
        variant: 'destructive',
        title: 'Validation Error',
        description: 'Google Analytics ID is required when enabled.',
      });
      return false;
    }
    if (settings.gaId.trim() && !isValidGaId(settings.gaId)) {
      toast({
        variant: 'destructive',
        title: 'Validation Error',
        description: 'Invalid Google Analytics ID format (expected G-XXXXXXXXXX).',
      });
      return false;
    }

    if (settings.googleAdsEnabled && !settings.googleAdsId.trim()) {
      toast({
        variant: 'destructive',
        title: 'Validation Error',
        description: 'Google Ads Conversion ID is required when enabled.',
      });
      return false;
    }
    if (settings.googleAdsId.trim() && !isValidGoogleAdsId(settings.googleAdsId)) {
      toast({
        variant: 'destructive',
        title: 'Validation Error',
        description: 'Invalid Google Ads ID format (expected AW-XXXXXXXXXX).',
      });
      return false;
    }

    if (settings.fbPixelEnabled && !settings.fbPixelId.trim()) {
      toast({
        variant: 'destructive',
        title: 'Validation Error',
        description: 'Meta Pixel ID is required when enabled.',
      });
      return false;
    }
    if (settings.fbPixelId.trim() && !isValidFbPixelId(settings.fbPixelId)) {
      toast({
        variant: 'destructive',
        title: 'Validation Error',
        description: 'Meta Pixel ID must be numeric (5-25 digits).',
      });
      return false;
    }

    if (settings.tiktokPixelEnabled && !settings.tiktokPixelId.trim()) {
      toast({
        variant: 'destructive',
        title: 'Validation Error',
        description: 'TikTok Pixel ID is required when enabled.',
      });
      return false;
    }
    if (settings.tiktokPixelId.trim() && !isValidTiktokPixelId(settings.tiktokPixelId)) {
      toast({
        variant: 'destructive',
        title: 'Validation Error',
        description: 'Invalid TikTok Pixel ID format.',
      });
      return false;
    }

    return true;
  };

  const handleSave = async () => {
    if (!validateSettings()) return;

    setIsSaving(true);
    try {
      const settingsRef = doc({} as any, 'settings', 'tracking');
      await setDoc(settingsRef, {
        ...settings,
        gtmId: settings.gtmId.trim(),
        gaId: settings.gaId.trim(),
        googleAdsId: settings.googleAdsId.trim(),
        googleAdsConversionLabel: settings.googleAdsConversionLabel.trim(),
        fbPixelId: settings.fbPixelId.trim(),
        tiktokPixelId: settings.tiktokPixelId.trim(),
        updatedAt: new Date().toISOString(),
        updatedBy: user?.uid || 'unknown',
      });

      toast({
        title: 'Tracking Settings Saved',
        description: 'All tracking pixels and custom code snippets have been saved and published.',
      });
    } catch (error) {
      console.error('Failed to save tracking settings:', error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to save tracking settings.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Header Card */}
      <Card className="border-border/80 shadow-xs">
        <CardHeader className="p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="h-11 w-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Activity className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <CardTitle className="text-2xl sm:text-3xl font-bold tracking-tight">
                    Tracking &amp; Analytics
                  </CardTitle>
                  <Badge variant="secondary" className="text-[11px] font-semibold">
                    {[
                      settings.gtmEnabled,
                      settings.gaEnabled,
                      settings.googleAdsEnabled,
                      settings.fbPixelEnabled,
                      settings.tiktokPixelEnabled,
                    ].filter(Boolean).length}{' '}
                    Active Pixels
                  </Badge>
                </div>
                <CardDescription className="mt-1">
                  Configure Google Tag Manager, GA4, Google Ads, Meta Pixel, TikTok Pixel, and custom Header/Body/Footer scripts.
                </CardDescription>
              </div>
            </div>
            <Button onClick={handleSave} disabled={isSaving} className="shrink-0">
              {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Save All Changes
            </Button>
          </div>
        </CardHeader>
      </Card>

      {/* Platform Pixels & Ad Networks Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Google Tag Manager */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Tag className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    Google Tag Manager
                    {settings.gtmEnabled && (
                      <Badge variant="secondary" className="text-[10px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                        Active
                      </Badge>
                    )}
                  </CardTitle>
                  <CardDescription>Centralized tag & dataLayer management</CardDescription>
                </div>
              </div>
              <Switch
                aria-label="Enable Google Tag Manager"
                checked={settings.gtmEnabled}
                onCheckedChange={(checked) => setSettings({ ...settings, gtmEnabled: checked })}
              />
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="gtmId">Container ID</Label>
              <Input
                id="gtmId"
                placeholder="GTM-XXXXXXX"
                value={settings.gtmId}
                onChange={(e) => setSettings({ ...settings, gtmId: e.target.value })}
                disabled={!settings.gtmEnabled}
              />
              <p className="text-xs text-muted-foreground">Format: GTM-XXXXXXX (e.g., GTM-ABC1234)</p>
            </div>
          </CardContent>
        </Card>

        {/* Google Analytics 4 */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <BarChart3 className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    Google Analytics 4 (GA4)
                    {settings.gaEnabled && (
                      <Badge variant="secondary" className="text-[10px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                        Active
                      </Badge>
                    )}
                  </CardTitle>
                  <CardDescription>Website traffic & e-commerce funnel events</CardDescription>
                </div>
              </div>
              <Switch
                aria-label="Enable Google Analytics 4"
                checked={settings.gaEnabled}
                onCheckedChange={(checked) => setSettings({ ...settings, gaEnabled: checked })}
              />
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="gaId">Measurement ID</Label>
              <Input
                id="gaId"
                placeholder="G-XXXXXXXXXX"
                value={settings.gaId}
                onChange={(e) => setSettings({ ...settings, gaId: e.target.value })}
                disabled={!settings.gaEnabled}
              />
              <p className="text-xs text-muted-foreground">Format: G-XXXXXXXXXX (e.g., G-ABC1234567)</p>
            </div>
          </CardContent>
        </Card>

        {/* Google Ads Conversion Tracking */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Megaphone className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    Google Ads Conversion
                    {settings.googleAdsEnabled && (
                      <Badge variant="secondary" className="text-[10px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                        Active
                      </Badge>
                    )}
                  </CardTitle>
                  <CardDescription>Remarketing tag & Purchase conversion tracking</CardDescription>
                </div>
              </div>
              <Switch
                aria-label="Enable Google Ads"
                checked={settings.googleAdsEnabled}
                onCheckedChange={(checked) => setSettings({ ...settings, googleAdsEnabled: checked })}
              />
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="googleAdsId">Conversion ID</Label>
                <Input
                  id="googleAdsId"
                  placeholder="AW-123456789"
                  value={settings.googleAdsId}
                  onChange={(e) => setSettings({ ...settings, googleAdsId: e.target.value })}
                  disabled={!settings.googleAdsEnabled}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="googleAdsConversionLabel">Purchase Conversion Label (Optional)</Label>
                <Input
                  id="googleAdsConversionLabel"
                  placeholder="AbCdEfGhIjKlMnOpQrSt"
                  value={settings.googleAdsConversionLabel}
                  onChange={(e) =>
                    setSettings({ ...settings, googleAdsConversionLabel: e.target.value })
                  }
                  disabled={!settings.googleAdsEnabled}
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Format: AW-XXXXXXXXX. Fires automatic Purchase conversions when an order is completed.
            </p>
          </CardContent>
        </Card>

        {/* Meta Pixel (Facebook Ads) */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Share2 className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    Meta Pixel (Facebook & Instagram Ads)
                    {settings.fbPixelEnabled && (
                      <Badge variant="secondary" className="text-[10px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                        Active
                      </Badge>
                    )}
                  </CardTitle>
                  <CardDescription>PageView, ViewContent, AddToCart, InitiateCheckout & Purchase</CardDescription>
                </div>
              </div>
              <Switch
                aria-label="Enable Meta Pixel"
                checked={settings.fbPixelEnabled}
                onCheckedChange={(checked) => setSettings({ ...settings, fbPixelEnabled: checked })}
              />
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="fbPixelId">Meta Pixel ID</Label>
              <Input
                id="fbPixelId"
                placeholder="1234567890123456"
                value={settings.fbPixelId}
                onChange={(e) => setSettings({ ...settings, fbPixelId: e.target.value })}
                disabled={!settings.fbPixelEnabled}
              />
              <p className="text-xs text-muted-foreground">Format: Numeric (e.g., 1234567890123456)</p>
            </div>
          </CardContent>
        </Card>

        {/* TikTok Pixel */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <Music2 className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    TikTok Pixel (TikTok Ads)
                    {settings.tiktokPixelEnabled && (
                      <Badge variant="secondary" className="text-[10px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                        Active
                      </Badge>
                    )}
                  </CardTitle>
                  <CardDescription>
                    Tracks PageView, ViewContent, AddToCart, InitiateCheckout, and CompletePayment events
                  </CardDescription>
                </div>
              </div>
              <Switch
                aria-label="Enable TikTok Pixel"
                checked={settings.tiktokPixelEnabled}
                onCheckedChange={(checked) => setSettings({ ...settings, tiktokPixelEnabled: checked })}
              />
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5 max-w-md">
              <Label htmlFor="tiktokPixelId">TikTok Pixel ID</Label>
              <Input
                id="tiktokPixelId"
                placeholder="CXXXXXXXXXXXXXXX"
                value={settings.tiktokPixelId}
                onChange={(e) => setSettings({ ...settings, tiktokPixelId: e.target.value })}
                disabled={!settings.tiktokPixelEnabled}
              />
              <p className="text-xs text-muted-foreground">
                Find your Pixel ID inside TikTok Ads Manager → Assets → Events → Web Events.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Section: Header, Body & Footer Custom Code Inserter */}
      <Card className="border-primary/25 shadow-sm">
        <CardHeader className="border-b bg-muted/30">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Code2 className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-xl">Custom Code Inserter (Header, Body & Footer)</CardTitle>
                <CardDescription>
                  Inject verification meta tags, chat widgets, custom tracking pixels, or schema scripts safely into your storefront.
                </CardDescription>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {settings.customHeadEnabled && <Badge variant="outline">Header On</Badge>}
              {settings.customBodyEnabled && <Badge variant="outline">Body On</Badge>}
              {settings.customFooterEnabled && <Badge variant="outline">Footer On</Badge>}
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-6">
          <Tabs defaultValue="header" className="w-full">
            <TabsList className="grid w-full grid-cols-3 max-w-xl mb-6 h-auto p-1.5 gap-1.5 rounded-xl bg-muted/70 border border-border/70">
              <TabsTrigger
                value="header"
                className="rounded-lg py-2 px-3 text-xs sm:text-sm font-semibold border-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm transition-all"
              >
                Header (&lt;head&gt;)
              </TabsTrigger>
              <TabsTrigger
                value="body"
                className="rounded-lg py-2 px-3 text-xs sm:text-sm font-semibold border-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm transition-all"
              >
                Body (Top)
              </TabsTrigger>
              <TabsTrigger
                value="footer"
                className="rounded-lg py-2 px-3 text-xs sm:text-sm font-semibold border-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm transition-all"
              >
                Footer (Bottom)
              </TabsTrigger>
            </TabsList>

            {/* Header Tab */}
            <TabsContent value="header" className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border p-3.5 bg-card">
                <div>
                  <Label htmlFor="customHeadEnabled" className="font-semibold text-sm">
                    Enable Header Code Injection (&lt;head&gt;)
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Ideal for Google Site Verification &lt;meta&gt; tags, Meta Domain Verification, custom stylesheets, or head scripts.
                  </p>
                </div>
                <Switch
                  id="customHeadEnabled"
                  checked={settings.customHeadEnabled}
                  onCheckedChange={(checked) =>
                    setSettings({ ...settings, customHeadEnabled: checked })
                  }
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="customHeadCode">Header HTML / Scripts</Label>
                <Textarea
                  id="customHeadCode"
                  rows={8}
                  value={settings.customHeadCode}
                  onChange={(e) => setSettings({ ...settings, customHeadCode: e.target.value })}
                  disabled={!settings.customHeadEnabled}
                  placeholder={`<!-- Example: Meta Domain Verification or Custom Script -->\n<meta name="facebook-domain-verification" content="your-verification-code" />\n<script>console.log("Header script loaded");</script>`}
                  className="font-mono text-xs leading-relaxed"
                />
              </div>
            </TabsContent>

            {/* Body Tab */}
            <TabsContent value="body" className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border p-3.5 bg-card">
                <div>
                  <Label htmlFor="customBodyEnabled" className="font-semibold text-sm">
                    Enable Body Code Injection (Top of &lt;body&gt;)
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Injected immediately after the opening &lt;body&gt; tag. Great for &lt;noscript&gt; pixels and top-level SDK loaders.
                  </p>
                </div>
                <Switch
                  id="customBodyEnabled"
                  checked={settings.customBodyEnabled}
                  onCheckedChange={(checked) =>
                    setSettings({ ...settings, customBodyEnabled: checked })
                  }
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="customBodyCode">Body (Top) HTML / Scripts</Label>
                <Textarea
                  id="customBodyCode"
                  rows={8}
                  value={settings.customBodyCode}
                  onChange={(e) => setSettings({ ...settings, customBodyCode: e.target.value })}
                  disabled={!settings.customBodyEnabled}
                  placeholder={`<!-- Example: Custom noscript or body tracking snippet -->\n<noscript><img height="1" width="1" style="display:none" src="https://example.com/pixel" alt="" /></noscript>`}
                  className="font-mono text-xs leading-relaxed"
                />
              </div>
            </TabsContent>

            {/* Footer Tab */}
            <TabsContent value="footer" className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border p-3.5 bg-card">
                <div>
                  <Label htmlFor="customFooterEnabled" className="font-semibold text-sm">
                    Enable Footer Code Injection (Before &lt;/body&gt;)
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Loaded at the end of &lt;body&gt;. Ideal for Live Chat widgets (Tawk.to, Crisp, Messenger), feedback scripts, or custom JS.
                  </p>
                </div>
                <Switch
                  id="customFooterEnabled"
                  checked={settings.customFooterEnabled}
                  onCheckedChange={(checked) =>
                    setSettings({ ...settings, customFooterEnabled: checked })
                  }
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="customFooterCode">Footer HTML / Scripts</Label>
                <Textarea
                  id="customFooterCode"
                  rows={8}
                  value={settings.customFooterCode}
                  onChange={(e) => setSettings({ ...settings, customFooterCode: e.target.value })}
                  disabled={!settings.customFooterEnabled}
                  placeholder={`<!-- Example: Live Chat Widget or Footer Script -->\n<script type="text/javascript">\n  // Your chat widget or footer script here\n</script>`}
                  className="font-mono text-xs leading-relaxed"
                />
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Bottom Save Button */}
      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={isSaving} size="lg">
          {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save All Tracking & Custom Code Settings
        </Button>
      </div>

      {/* Info Box: All Supported Automatic E-Commerce Events */}
      <Card className="border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/25">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <CardTitle className="text-blue-900 dark:text-blue-200 flex items-center gap-2 text-base sm:text-lg">
                <Activity className="h-5 w-5" />
                Supported Automatic E-Commerce Events
              </CardTitle>
              <CardDescription className="text-blue-800/80 dark:text-blue-300/80 text-xs mt-1">
                All standard storefront events dispatch automatically across GTM (dataLayer), GA4, Google Ads, Meta Pixel, and TikTok Pixel.
              </CardDescription>
            </div>
            <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white text-[11px]">
              12 Events Active
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="text-xs sm:text-sm text-blue-900/90 dark:text-blue-200/85 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {[
            { name: 'PageView / page_view', desc: 'Initial load & every SPA route transition.' },
            { name: 'Search / search', desc: 'Product search bar & catalog query submissions.' },
            { name: 'ViewCategory / view_item_list', desc: 'Browsing category or all-products listings.' },
            { name: 'ViewContent / view_item', desc: 'Product quick-view modal & single product pages.' },
            { name: 'AddToWishlist / add_to_wishlist', desc: 'Adding any product to customer wishlist.' },
            { name: 'AddToCart / add_to_cart', desc: 'Quick-add, quick-view & product page additions.' },
            { name: 'RemoveFromCart / remove_from_cart', desc: 'Removing an item from the shopping cart.' },
            { name: 'ViewCart / view_cart', desc: 'Opening and viewing the shopping cart page.' },
            { name: 'InitiateCheckout / begin_checkout', desc: 'Proceeding to checkout with cart items.' },
            { name: 'AddPaymentInfo / add_payment_info', desc: 'Submitting order with selected payment method.' },
            { name: 'Purchase / CompletePayment', desc: 'Verified order confirmation & Google Ads conversion.' },
            { name: 'ThankYouPage / thank_you_page_view', desc: 'Order Thank You page with Trx ID, total & items.' },
          ].map((ev) => (
            <div
              key={ev.name}
              className="flex items-start gap-2 rounded-lg bg-white/70 dark:bg-background/50 border border-blue-200/70 dark:border-blue-800/40 p-2.5"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
              <div className="min-w-0">
                <p className="font-semibold text-xs text-blue-950 dark:text-blue-100 truncate">{ev.name}</p>
                <p className="text-[11px] text-blue-800/80 dark:text-blue-300/80 leading-snug mt-0.5">{ev.desc}</p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
