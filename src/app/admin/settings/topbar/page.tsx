"use client";

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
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
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import {
  Loader2,
  PlusCircle,
  Trash2,
  Save,
  RotateCcw,
  PanelTop,
  Phone,
  User,
  MapPin,
  Coins,
  SunMoon,
  ExternalLink,
  Eye,
  ArrowUp,
  ArrowDown,
  Sparkles,
  Check,
  Link2,
  GripVertical
} from "lucide-react";
import { doc, getDoc, setDoc } from '@/lib/db';
import { useToast } from '@/hooks/use-toast';
import {
  defaultTopbarSettings,
  type TopbarSettings,
  type TopbarAnnouncementItem,
  type TopbarCustomLink
} from '@/lib/placeholder-data';
import { cn } from '@/lib/utils';
import { buildWhatsappHref } from '@/lib/whatsapp-utils';
import { WhatsappIcon } from '@/components/icons/whatsapp-icon';

export default function TopbarSettingsPage() {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [settings, setSettings] = useState<TopbarSettings>(defaultTopbarSettings);
  const [previewIndex, setPreviewIndex] = useState(0);

  // Load from database
  useEffect(() => {
    const fetchSettings = async () => {
      setIsLoading(true);
      try {
        const docRef = doc({} as any, 'settings', 'topbar');
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = docSnap.data() as Partial<TopbarSettings>;
          setSettings({
            ...defaultTopbarSettings,
            ...data,
            announcements: data.announcements || defaultTopbarSettings.announcements,
            customLinks: data.customLinks || defaultTopbarSettings.customLinks,
          });
        } else {
          setSettings(defaultTopbarSettings);
        }
      } catch (error) {
        console.error("Failed to load topbar settings:", error);
        toast({
          variant: "destructive",
          title: "Error",
          description: "Could not load topbar settings. Using defaults.",
        });
        setSettings(defaultTopbarSettings);
      } finally {
        setIsLoading(false);
      }
    };
    fetchSettings();
  }, [toast]);

  // Live preview ticker
  const activeAnnouncements = useMemo(() => {
    return settings.announcements.filter((a) => a.enabled !== false && a.text.trim());
  }, [settings.announcements]);

  useEffect(() => {
    if (!settings.isAnimationEnabled || activeAnnouncements.length <= 1) {
      setPreviewIndex(0);
      return;
    }
    const intervalMs = Math.max(1500, Math.round((settings.animationSpeed || 3.5) * 1000));
    const timer = setInterval(() => {
      setPreviewIndex((prev) => (prev + 1) % activeAnnouncements.length);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [settings.isAnimationEnabled, settings.animationSpeed, activeAnnouncements.length]);

  // Handlers for Announcements
  const handleAddAnnouncement = () => {
    const newItem: TopbarAnnouncementItem = {
      id: `ann-${Date.now()}`,
      text: "",
      link: "",
      enabled: true,
    };
    setSettings((prev) => ({
      ...prev,
      announcements: [...prev.announcements, newItem],
    }));
  };

  const handleUpdateAnnouncement = (id: string, updates: Partial<TopbarAnnouncementItem>) => {
    setSettings((prev) => ({
      ...prev,
      announcements: prev.announcements.map((item) =>
        item.id === id ? { ...item, ...updates } : item
      ),
    }));
  };

  const handleRemoveAnnouncement = (id: string) => {
    setSettings((prev) => ({
      ...prev,
      announcements: prev.announcements.filter((item) => item.id !== id),
    }));
  };

  const handleMoveAnnouncement = (index: number, direction: 'up' | 'down') => {
    setSettings((prev) => {
      const list = [...prev.announcements];
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= list.length) return prev;
      const temp = list[index];
      list[index] = list[targetIndex];
      list[targetIndex] = temp;
      return { ...prev, announcements: list };
    });
  };

  // Handlers for Custom Links
  const handleAddCustomLink = () => {
    const newLink: TopbarCustomLink = {
      id: `link-${Date.now()}`,
      label: "Special Offer",
      href: "/products",
      enabled: true,
    };
    setSettings((prev) => ({
      ...prev,
      customLinks: [...(prev.customLinks || []), newLink],
    }));
  };

  const handleUpdateCustomLink = (id: string, updates: Partial<TopbarCustomLink>) => {
    setSettings((prev) => ({
      ...prev,
      customLinks: (prev.customLinks || []).map((l) =>
        l.id === id ? { ...l, ...updates } : l
      ),
    }));
  };

  const handleRemoveCustomLink = (id: string) => {
    setSettings((prev) => ({
      ...prev,
      customLinks: (prev.customLinks || []).filter((l) => l.id !== id),
    }));
  };

  // Save to DB
  const handleSave = async () => {
    setIsSubmitting(true);
    try {
      const docRef = doc({} as any, 'settings', 'topbar');
      await setDoc(docRef, settings, { merge: true });
      toast({
        title: "Topbar Settings Saved!",
        description: "Your changes are now live across the storefront topbar.",
      });
    } catch (error) {
      console.error("Failed to save topbar settings:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Could not save topbar settings. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Reset to Defaults
  const handleReset = () => {
    setSettings(defaultTopbarSettings);
    toast({
      title: "Reset to Defaults",
      description: "Default topbar settings restored. Click 'Save Changes' to apply.",
    });
  };

  if (isLoading) {
    return (
      <div className="space-y-6 max-w-5xl">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold">
              <PanelTop className="h-4 w-4" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Topbar Settings</h1>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Configure the website topbar announcement slider, phone hotline, account &amp; tracking links, currency switcher, and buttons.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleReset}
            disabled={isSubmitting}
            className="cursor-pointer"
          >
            <RotateCcw className="mr-2 h-4 w-4" />
            Reset Defaults
          </Button>
          <Button
            type="button"
            onClick={handleSave}
            disabled={isSubmitting}
            className="cursor-pointer font-semibold shadow-xs"
          >
            {isSubmitting ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            Save Changes
          </Button>
        </div>
      </div>

      {/* Global Master Switch */}
      <Card className="border border-border/80 shadow-xs">
        <CardContent className="p-5 flex items-center justify-between">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Label htmlFor="topbar-enabled" className="text-base font-semibold cursor-pointer">
                Enable Website Topbar
              </Label>
              {settings.enabled ? (
                <Badge className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 text-xs">
                  Active
                </Badge>
              ) : (
                <Badge variant="outline" className="text-xs text-muted-foreground">
                  Disabled
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              When enabled, the topbar banner is displayed at the very top of the website on desktop screens.
            </p>
          </div>
          <Switch
            id="topbar-enabled"
            checked={settings.enabled}
            onCheckedChange={(checked) => setSettings((prev) => ({ ...prev, enabled: checked }))}
          />
        </CardContent>
      </Card>

      {/* Live Preview Strip */}
      <Card className="border border-primary/20 bg-primary/5 shadow-xs overflow-hidden">
        <CardHeader className="py-3 px-5 border-b border-primary/10 bg-primary/5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-primary">
              <Eye className="h-4 w-4" />
              <span>Live Topbar Preview</span>
            </div>
            <span className="text-[11px] text-muted-foreground">
              Previewing line {previewIndex + 1} of {Math.max(1, activeAnnouncements.length)}
            </span>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="bg-secondary/70 border-b border-border py-2 px-4 text-xs font-medium">
            <div className="flex items-center justify-between gap-4">
              {/* Left animated preview */}
              <div className="relative h-6 overflow-hidden flex items-center flex-1 max-w-lg">
                {activeAnnouncements.length > 0 ? (
                  activeAnnouncements.map((item, idx) => {
                    const isCurrent = idx === previewIndex;
                    const isPrev = idx === (previewIndex - 1 + activeAnnouncements.length) % activeAnnouncements.length;
                    return (
                      <div
                        key={item.id || idx}
                        className={cn(
                          "absolute inset-0 flex items-center transition-all duration-500 ease-in-out font-bold text-xs select-none",
                          isCurrent
                            ? "translate-y-0 opacity-100"
                            : isPrev
                            ? "-translate-y-full opacity-0"
                            : "translate-y-full opacity-0"
                        )}
                      >
                        {item.link ? (
                          <span className="text-primary underline cursor-pointer truncate">
                            {item.text}
                          </span>
                        ) : (
                          <span className="truncate">{item.text}</span>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <span className="text-muted-foreground italic">No announcement lines configured</span>
                )}
              </div>

              {/* Right controls preview */}
              <div className="flex items-center gap-3 text-muted-foreground text-xs shrink-0">
                {settings.showWhatsapp && buildWhatsappHref(settings.whatsappUrl) && (
                  <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                    <WhatsappIcon className="h-3.5 w-3.5" />
                    {settings.whatsappLabel?.trim() || "WhatsApp"}
                  </span>
                )}
                {settings.showWhatsapp && buildWhatsappHref(settings.whatsappUrl) && settings.showPhone && settings.phoneNumber && (
                  <span>|</span>
                )}
                {settings.showPhone && settings.phoneNumber && (
                  <span className="flex items-center gap-1 text-foreground">
                    <Phone className="h-3.5 w-3.5 text-primary" />
                    {settings.phoneLabel || settings.phoneNumber}
                  </span>
                )}
                {settings.showAccount && (
                  <>
                    <span>|</span>
                    <span className="flex items-center gap-1">
                      <User className="h-3.5 w-3.5" />
                      {settings.accountLabel || "My Account"}
                    </span>
                  </>
                )}
                {settings.showOrderTrack && (
                  <>
                    <span>|</span>
                    <span className="flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {settings.orderTrackLabel || "Order Track"}
                    </span>
                  </>
                )}
                {settings.showCurrency && (
                  <>
                    <span>|</span>
                    <span className="flex items-center gap-1">
                      <Coins className="h-3.5 w-3.5" />
                      BDT
                    </span>
                  </>
                )}
                {settings.showThemeToggle && (
                  <>
                    <span>|</span>
                    <SunMoon className="h-3.5 w-3.5" />
                  </>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* SECTION 1: Animated Announcements (Left Side) */}
      <Card className="border border-border/80 shadow-xs">
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                <CardTitle className="text-lg">Animated Announcement Slider (Left Section)</CardTitle>
              </div>
              <CardDescription className="mt-1 text-xs">
                Line-by-line rotating text ticker. Text slides upward to transition to the next line in an infinite loop.
              </CardDescription>
            </div>

            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <Label htmlFor="ann-animated" className="text-xs cursor-pointer">
                  Auto Animation Loop
                </Label>
                <Switch
                  id="ann-animated"
                  checked={settings.isAnimationEnabled}
                  onCheckedChange={(checked) =>
                    setSettings((prev) => ({ ...prev, isAnimationEnabled: checked }))
                  }
                />
              </div>

              <div className="flex items-center gap-2">
                <Label htmlFor="ann-speed" className="text-xs text-muted-foreground whitespace-nowrap">
                  Speed:
                </Label>
                <Select
                  value={String(settings.animationSpeed || 3.5)}
                  onValueChange={(val) =>
                    setSettings((prev) => ({ ...prev, animationSpeed: Number(val) || 3.5 }))
                  }
                >
                  <SelectTrigger id="ann-speed" className="w-[125px] h-8 text-xs">
                    <SelectValue placeholder="Speed" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="2.5">2.5s (Fast)</SelectItem>
                    <SelectItem value="3.5">3.5s (Normal)</SelectItem>
                    <SelectItem value="4.5">4.5s (Relaxed)</SelectItem>
                    <SelectItem value="6.0">6.0s (Slow)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="space-y-3">
            {settings.announcements.map((item, index) => (
              <div
                key={item.id}
                className={cn(
                  "flex flex-col sm:flex-row sm:items-center gap-3 p-3.5 rounded-xl border bg-card/60 transition-all",
                  item.enabled === false && "opacity-60 bg-muted/20"
                )}
              >
                {/* Reorder and badge */}
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant="outline" className="font-mono text-xs w-7 h-7 flex items-center justify-center p-0">
                    {index + 1}
                  </Badge>
                  <div className="flex flex-col gap-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={index === 0}
                      onClick={() => handleMoveAnnouncement(index, 'up')}
                      className="h-4 w-5 p-0 hover:bg-muted cursor-pointer"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={index === settings.announcements.length - 1}
                      onClick={() => handleMoveAnnouncement(index, 'down')}
                      className="h-4 w-5 p-0 hover:bg-muted cursor-pointer"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </Button>
                  </div>
                </div>

                {/* Text input */}
                <div className="flex-1 space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Announcement Text</Label>
                  <Input
                    placeholder="e.g. Biggest Smart Gadget & SmartPhone Collection"
                    value={item.text}
                    onChange={(e) => handleUpdateAnnouncement(item.id, { text: e.target.value })}
                    className="h-9 text-xs sm:text-sm font-medium"
                  />
                </div>

                {/* Optional Link */}
                <div className="w-full sm:w-[240px] space-y-1">
                  <Label className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <Link2 className="h-3 w-3" /> Link URL (Optional)
                  </Label>
                  <Input
                    placeholder="/products or https://..."
                    value={item.link || ""}
                    onChange={(e) => handleUpdateAnnouncement(item.id, { link: e.target.value })}
                    className="h-9 text-xs font-mono"
                  />
                </div>

                {/* Toggle & delete */}
                <div className="flex items-center justify-end gap-3 pt-2 sm:pt-4 shrink-0">
                  <div className="flex items-center gap-1.5">
                    <Switch
                      checked={item.enabled !== false}
                      onCheckedChange={(checked) =>
                        handleUpdateAnnouncement(item.id, { enabled: checked })
                      }
                      id={`ann-toggle-${item.id}`}
                    />
                    <Label htmlFor={`ann-toggle-${item.id}`} className="text-xs text-muted-foreground cursor-pointer">
                      {item.enabled !== false ? "Active" : "Off"}
                    </Label>
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => handleRemoveAnnouncement(item.id)}
                    className="h-8 w-8 text-destructive hover:bg-destructive/10 cursor-pointer"
                    title="Remove Line"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={handleAddAnnouncement}
            className="w-full py-2.5 border-dashed border-primary/40 hover:border-primary text-primary hover:bg-primary/5 cursor-pointer font-medium text-xs sm:text-sm"
          >
            <PlusCircle className="mr-2 h-4 w-4" />
            + More Announcement Line
          </Button>
        </CardContent>
      </Card>

      {/* SECTION 2: Hotline & Right Controls */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Phone / Hotline */}
        <Card className="border border-border/80 shadow-xs">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-primary" />
                <CardTitle className="text-base">Hotline &amp; Phone Number</CardTitle>
              </div>
              <Switch
                checked={settings.showPhone}
                onCheckedChange={(checked) => setSettings((prev) => ({ ...prev, showPhone: checked }))}
              />
            </div>
            <CardDescription className="text-xs">
              Display customer support call button in the topbar.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="topbar-phone" className="text-xs font-semibold">
                Phone Number (tel: link)
              </Label>
              <Input
                id="topbar-phone"
                value={settings.phoneNumber}
                onChange={(e) => setSettings((prev) => ({ ...prev, phoneNumber: e.target.value }))}
                placeholder="09677460460"
                className="h-9 text-xs sm:text-sm font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="topbar-phone-label" className="text-xs font-semibold">
                Display Label (Optional)
              </Label>
              <Input
                id="topbar-phone-label"
                value={settings.phoneLabel || ""}
                onChange={(e) => setSettings((prev) => ({ ...prev, phoneLabel: e.target.value }))}
                placeholder="09677460460 or Hotline: 09677460460"
                className="h-9 text-xs sm:text-sm"
              />
            </div>

            <div className="pt-3 border-t border-border/60 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <WhatsappIcon className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <p className="text-xs font-semibold text-foreground">WhatsApp Support</p>
                    <p className="text-[11px] text-muted-foreground">
                      Show WhatsApp icon &amp; support link beside the hotline
                    </p>
                  </div>
                </div>
                <Switch
                  checked={Boolean(settings.showWhatsapp)}
                  onCheckedChange={(checked) => setSettings((prev) => ({ ...prev, showWhatsapp: checked }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="topbar-whatsapp-url" className="text-xs font-semibold">
                  WhatsApp Number or Link
                </Label>
                <Input
                  id="topbar-whatsapp-url"
                  value={settings.whatsappUrl || ""}
                  onChange={(e) => setSettings((prev) => ({ ...prev, whatsappUrl: e.target.value }))}
                  placeholder="01712345678 or https://wa.me/8801712345678"
                  className="h-9 text-xs sm:text-sm font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="topbar-whatsapp-label" className="text-xs font-semibold">
                  WhatsApp Label (Optional)
                </Label>
                <Input
                  id="topbar-whatsapp-label"
                  value={settings.whatsappLabel || ""}
                  onChange={(e) => setSettings((prev) => ({ ...prev, whatsappLabel: e.target.value }))}
                  placeholder="WhatsApp"
                  className="h-9 text-xs sm:text-sm"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Account, Track & Theme Toggles */}
        <Card className="border border-border/80 shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Navigation &amp; System Controls</CardTitle>
            <CardDescription className="text-xs">
              Toggle standard interactive elements on the right of the topbar.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Account link toggle */}
            <div className="flex items-center justify-between p-2.5 rounded-lg border bg-muted/20">
              <div className="space-y-0.5">
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-primary" />
                  Account / Login Dropdown
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  Displays &ldquo;My Account&rdquo; or &ldquo;Login&rdquo; button based on user auth state.
                </p>
              </div>
              <Switch
                checked={settings.showAccount}
                onCheckedChange={(checked) => setSettings((prev) => ({ ...prev, showAccount: checked }))}
              />
            </div>

            {/* Order Track toggle */}
            <div className="flex items-center justify-between p-2.5 rounded-lg border bg-muted/20">
              <div className="space-y-0.5">
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-primary" />
                  Order Track Link
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  Quick link for customers to track parcels via phone / order number.
                </p>
              </div>
              <Switch
                checked={settings.showOrderTrack}
                onCheckedChange={(checked) => setSettings((prev) => ({ ...prev, showOrderTrack: checked }))}
              />
            </div>

            {/* Currency switcher toggle */}
            <div className="flex items-center justify-between p-2.5 rounded-lg border bg-muted/20">
              <div className="space-y-0.5">
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <Coins className="h-3.5 w-3.5 text-primary" />
                  Currency Switcher (BDT, USD, etc.)
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  Allow customers to change storefront currency display.
                </p>
              </div>
              <Switch
                checked={settings.showCurrency}
                onCheckedChange={(checked) => setSettings((prev) => ({ ...prev, showCurrency: checked }))}
              />
            </div>

            {/* Theme toggle */}
            <div className="flex items-center justify-between p-2.5 rounded-lg border bg-muted/20">
              <div className="space-y-0.5">
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <SunMoon className="h-3.5 w-3.5 text-primary" />
                  Dark / Light Theme Toggle
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  Allow customers to toggle between dark and light modes.
                </p>
              </div>
              <Switch
                checked={settings.showThemeToggle}
                onCheckedChange={(checked) => setSettings((prev) => ({ ...prev, showThemeToggle: checked }))}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* SECTION 3: Custom Topbar Links */}
      <Card className="border border-border/80 shadow-xs">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">Custom Action Links</CardTitle>
              <CardDescription className="text-xs">
                Add optional extra navigation links to the right side of the topbar (e.g. &ldquo;Help&rdquo;, &ldquo;Store Locator&rdquo;).
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAddCustomLink}
              className="text-xs cursor-pointer"
            >
              <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
              Add Custom Link
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {(settings.customLinks || []).length > 0 ? (
            (settings.customLinks || []).map((link) => (
              <div
                key={link.id}
                className="flex items-center gap-3 p-3 rounded-xl border bg-muted/20"
              >
                <div className="flex-1 space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Link Label</Label>
                  <Input
                    placeholder="e.g. Store Locator"
                    value={link.label}
                    onChange={(e) => handleUpdateCustomLink(link.id, { label: e.target.value })}
                    className="h-8 text-xs font-medium"
                  />
                </div>
                <div className="flex-1 space-y-1">
                  <Label className="text-[11px] text-muted-foreground">Link URL</Label>
                  <Input
                    placeholder="/stores or https://..."
                    value={link.href}
                    onChange={(e) => handleUpdateCustomLink(link.id, { href: e.target.value })}
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div className="flex items-center gap-2 pt-4 shrink-0">
                  <Switch
                    checked={link.enabled !== false}
                    onCheckedChange={(checked) => handleUpdateCustomLink(link.id, { enabled: checked })}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => handleRemoveCustomLink(link.id)}
                    className="h-8 w-8 text-destructive hover:bg-destructive/10 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))
          ) : (
            <p className="text-xs text-muted-foreground italic py-2">
              No custom links added yet. Click &ldquo;Add Custom Link&rdquo; to add custom links to the right side of the topbar.
            </p>
          )}
        </CardContent>
        <CardFooter className="pt-2 border-t flex justify-end">
          <Button
            type="button"
            onClick={handleSave}
            disabled={isSubmitting}
            className="cursor-pointer font-semibold shadow-xs"
          >
            {isSubmitting ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            Save Changes
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
