"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BadgePercent,
  Check,
  Info,
  Loader2,
  Plus,
  Receipt,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Truck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { doc, getDoc, setDoc, db } from "@/lib/db";
import { cn } from "@/lib/utils";
import {
  computeTax,
  computeTaxedTotal,
  defaultTaxSettings,
  effectiveTaxRate,
  normalizeTaxSettings,
  taxLineLabel,
  type TaxRule,
  type TaxSettings,
} from "@/lib/tax";

const TAX_DOC_ID = "tax";

/** Sample cart used for the live preview so admins see the real numbers. */
const PREVIEW_SUBTOTAL = 1000;
const PREVIEW_SHIPPING = 60;

const formatMoney = (value: number) =>
  `৳ ${Number(value || 0).toLocaleString("en-BD", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const makeRuleId = () =>
  `tax-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export default function AdminTaxSettingsPage() {
  const [settings, setSettings] = useState<TaxSettings>(defaultTaxSettings);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      try {
        const snap = await getDoc(doc(db, "admin_settings", TAX_DOC_ID));
        if (!cancelled && snap.exists()) {
          setSettings(normalizeTaxSettings(snap.data()));
        }
      } catch (err) {
        console.error("Error fetching tax settings:", err);
        if (!cancelled) {
          toast({
            variant: "destructive",
            title: "Could not load tax settings",
            description: "Showing the default configuration instead.",
          });
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [toast]);

  const update = <K extends keyof TaxSettings>(key: K, value: TaxSettings[K]) =>
    setSettings((prev) => ({ ...prev, [key]: value }));

  const updateRule = (id: string, patch: Partial<TaxRule>) =>
    setSettings((prev) => ({
      ...prev,
      rules: prev.rules.map((rule) => (rule.id === id ? { ...rule, ...patch } : rule)),
    }));

  const addRule = () =>
    setSettings((prev) => ({
      ...prev,
      rules: [
        ...prev.rules,
        { id: makeRuleId(), name: "New Tax", rate: 0, isEnabled: true, description: "" },
      ],
    }));

  const removeRule = (id: string) =>
    setSettings((prev) => ({ ...prev, rules: prev.rules.filter((rule) => rule.id !== id) }));

  const rate = effectiveTaxRate(settings);

  // Live preview of what a customer would be charged.
  const preview = useMemo(() => {
    const tax = computeTax(settings, PREVIEW_SUBTOTAL, PREVIEW_SHIPPING);
    const total = computeTaxedTotal(PREVIEW_SUBTOTAL, PREVIEW_SHIPPING, tax);
    return { tax, total };
  }, [settings]);

  const handleSave = async () => {
    // Validate before persisting so a bad rule can never reach checkout.
    const invalid = settings.rules.find(
      (rule) => !rule.name.trim() || !Number.isFinite(rule.rate) || rule.rate < 0 || rule.rate > 100
    );
    if (invalid) {
      toast({
        variant: "destructive",
        title: "Invalid tax rule",
        description: "Every rule needs a name and a rate between 0 and 100.",
      });
      return;
    }
    if (settings.isEnabled && rate <= 0) {
      toast({
        variant: "destructive",
        title: "No active tax rate",
        description: "Enable at least one rule with a rate above 0, or turn tax off.",
      });
      return;
    }

    setIsSaving(true);
    try {
      await setDoc(doc(db, "admin_settings", TAX_DOC_ID), {
        ...settings,
        updatedAt: new Date().toISOString(),
      });
      toast({
        title: "Tax settings saved",
        description: settings.isEnabled
          ? `${settings.label} at ${rate}% is now applied to checkout, POS and invoices.`
          : "Tax is disabled. No tax will be charged on new orders.",
      });
    } catch (err) {
      console.error("Error saving tax settings:", err);
      toast({
        variant: "destructive",
        title: "Save failed",
        description: "Could not save tax settings.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    setSettings(defaultTaxSettings);
    toast({
      title: "Reset to defaults",
      description: "Press Save to persist the default tax configuration.",
    });
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-96 lg:col-span-2 rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-primary to-fuchsia-600 text-white shadow-md shadow-primary/25">
            <BadgePercent className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Taxes</h1>
            <p className="text-xs text-muted-foreground">
              Configure VAT / GST once — it is applied to storefront checkout, POS sales and every invoice.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleReset}
            className="h-9 cursor-pointer gap-1.5 rounded-xl border-border/80 text-xs font-semibold hover:bg-muted/60"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </Button>
          <Button
            size="sm"
            onClick={() => void handleSave()}
            disabled={isSaving}
            className="h-9 cursor-pointer gap-1.5 rounded-xl border-0 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-xs font-bold text-white shadow-md shadow-primary/25 hover:opacity-95"
          >
            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save Changes
          </Button>
        </div>
      </div>

      {/* Status strip */}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="rounded-2xl border-border/60">
          <CardContent className="flex items-center gap-3 p-4">
            <span
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-lg",
                settings.isEnabled
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "bg-muted text-muted-foreground"
              )}
            >
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Status</p>
              <p className="text-sm font-bold">{settings.isEnabled ? "Tax enabled" : "Tax disabled"}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-border/60">
          <CardContent className="flex items-center gap-3 p-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <BadgePercent className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Effective rate
              </p>
              <p className="text-sm font-bold">{rate}%</p>
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-border/60">
          <CardContent className="flex items-center gap-3 p-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Receipt className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Pricing</p>
              <p className="text-sm font-bold capitalize">{settings.mode}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Configuration */}
        <div className="space-y-6 lg:col-span-2">
          <Card className="rounded-2xl border-border/60">
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2 text-base">
                <BadgePercent className="h-4 w-4 text-primary" /> Tax Configuration
              </CardTitle>
              <CardDescription className="text-xs">
                Turn tax on or off for billing and choose how prices are treated.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex items-center justify-between rounded-xl border bg-muted/30 p-4">
                <div className="space-y-0.5 pr-4">
                  <Label htmlFor="tax-enabled" className="text-sm font-semibold">
                    Enable tax on billing
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    When off, no tax line is added to checkout, POS or invoices.
                  </p>
                </div>
                <Switch
                  id="tax-enabled"
                  checked={settings.isEnabled}
                  onCheckedChange={(checked) => update("isEnabled", checked)}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="tax-label" className="text-xs font-semibold">
                    Tax label
                  </Label>
                  <Input
                    id="tax-label"
                    value={settings.label}
                    onChange={(e) => update("label", e.target.value)}
                    placeholder="VAT"
                    maxLength={20}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Shown on invoices and receipts, e.g. VAT, GST, Sales Tax.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tax-registration" className="text-xs font-semibold">
                    Tax / BIN registration
                  </Label>
                  <Input
                    id="tax-registration"
                    value={settings.registrationNumber}
                    onChange={(e) => update("registrationNumber", e.target.value)}
                    placeholder="BIN: 001928374-0102"
                    maxLength={60}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Printed on invoices when provided.
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Price mode</Label>
                  <Select
                    value={settings.mode}
                    onValueChange={(value) => update("mode", value as TaxSettings["mode"])}
                  >
                    <SelectTrigger id="tax-mode">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="exclusive">Exclusive — add tax on top</SelectItem>
                      <SelectItem value="inclusive">Inclusive — price already contains tax</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-muted-foreground">
                    {settings.mode === "exclusive"
                      ? "Catalog prices exclude tax; tax is added at billing."
                      : "Catalog prices include tax; the tax portion is shown separately."}
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Apply tax to</Label>
                  <Select
                    value={settings.applyOn}
                    onValueChange={(value) => update("applyOn", value as TaxSettings["applyOn"])}
                  >
                    <SelectTrigger id="tax-apply-on">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="subtotal">Goods subtotal only</SelectItem>
                      <SelectItem value="subtotal_plus_shipping">Goods subtotal + shipping</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    <Truck className="h-3 w-3" />
                    {settings.applyOn === "subtotal_plus_shipping"
                      ? "Shipping is taxed as well."
                      : "Shipping is not taxed."}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Rules */}
          <Card className="rounded-2xl border-border/60">
            <CardHeader className="flex flex-row items-start justify-between gap-3 pb-4">
              <div>
                <CardTitle className="text-base">Tax Rules</CardTitle>
                <CardDescription className="text-xs">
                  Rates are summed. Disable a rule to exclude it without deleting it.
                </CardDescription>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={addRule}
                className="h-8 cursor-pointer gap-1.5 rounded-lg border-border/80 text-xs font-semibold hover:bg-muted/60"
              >
                <Plus className="h-3.5 w-3.5" /> Add rule
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {settings.rules.length === 0 && (
                <div className="rounded-xl border border-dashed p-6 text-center text-xs text-muted-foreground">
                  No tax rules yet. Add one to start charging tax.
                </div>
              )}
              {settings.rules.map((rule) => (
                <div
                  key={rule.id}
                  className={cn(
                    "rounded-xl border p-3 transition-colors",
                    rule.isEnabled ? "border-border bg-card" : "border-dashed bg-muted/30 opacity-70"
                  )}
                >
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="min-w-[140px] flex-1 space-y-1">
                      <Label className="text-[11px] font-semibold text-muted-foreground">Name</Label>
                      <Input
                        value={rule.name}
                        onChange={(e) => updateRule(rule.id, { name: e.target.value })}
                        placeholder="Standard VAT"
                        className="h-9"
                      />
                    </div>
                    <div className="w-24 space-y-1">
                      <Label className="text-[11px] font-semibold text-muted-foreground">Rate %</Label>
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        step="0.01"
                        value={rule.rate}
                        onChange={(e) => updateRule(rule.id, { rate: Number(e.target.value) || 0 })}
                        className="h-9"
                      />
                    </div>
                    <div className="flex items-center gap-2 pb-1.5">
                      <Switch
                        checked={rule.isEnabled}
                        onCheckedChange={(checked) => updateRule(rule.id, { isEnabled: checked })}
                        aria-label={`Enable ${rule.name}`}
                      />
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {rule.isEnabled ? "Active" : "Off"}
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => removeRule(rule.id)}
                      className="h-9 w-9 cursor-pointer text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      aria-label={`Remove ${rule.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  <Input
                    value={rule.description || ""}
                    onChange={(e) => updateRule(rule.id, { description: e.target.value })}
                    placeholder="Optional note shown on invoices"
                    className="mt-2 h-8 text-xs"
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-border/60">
            <CardHeader className="pb-4">
              <CardTitle className="text-base">Invoice Note</CardTitle>
              <CardDescription className="text-xs">
                Printed beneath the totals on invoices and receipts.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Textarea
                value={settings.note}
                onChange={(e) => update("note", e.target.value)}
                rows={2}
                maxLength={200}
                placeholder="Prices are inclusive of applicable government taxes where noted."
              />
            </CardContent>
          </Card>
        </div>

        {/* Live preview */}
        <div className="space-y-4">
          <Card className="rounded-2xl border-border/60 lg:sticky lg:top-20">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Receipt className="h-4 w-4 text-primary" /> Live Preview
              </CardTitle>
              <CardDescription className="text-xs">
                Sample bill of {formatMoney(PREVIEW_SUBTOTAL)} + {formatMoney(PREVIEW_SHIPPING)} shipping.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal</span>
                <span className="font-semibold text-foreground">{formatMoney(PREVIEW_SUBTOTAL)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Shipping</span>
                <span className="font-semibold text-foreground">{formatMoney(PREVIEW_SHIPPING)}</span>
              </div>
              {preview.tax.applied && (
                <div className="flex justify-between text-muted-foreground">
                  <span>
                    {taxLineLabel(preview.tax)}
                    {preview.tax.mode === "inclusive" && (
                      <span className="ml-1 text-[10px]">(included)</span>
                    )}
                  </span>
                  <span className="font-semibold text-foreground">{formatMoney(preview.tax.amount)}</span>
                </div>
              )}
              <Separator className="my-1" />
              <div className="flex justify-between text-sm font-black">
                <span>Total</span>
                <span className="text-primary">{formatMoney(preview.total)}</span>
              </div>

              {preview.tax.applied && preview.tax.lines.length > 1 && (
                <div className="mt-3 space-y-1 rounded-lg bg-muted/40 p-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                    Breakdown
                  </p>
                  {preview.tax.lines.map((line) => (
                    <div key={line.id} className="flex justify-between text-[11px]">
                      <span className="text-muted-foreground">
                        {line.name} ({line.rate}%)
                      </span>
                      <span className="font-medium">{formatMoney(line.amount)}</span>
                    </div>
                  ))}
                </div>
              )}

              {!settings.isEnabled && (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-50/60 p-2.5 text-[11px] text-amber-800 dark:bg-amber-950/25 dark:text-amber-300">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  Tax is disabled — customers are charged the subtotal plus shipping only.
                </div>
              )}

              {settings.isEnabled && rate <= 0 && (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-2.5 text-[11px] text-destructive">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  Tax is enabled but no active rule has a rate above 0.
                </div>
              )}

              {settings.registrationNumber && (
                <div className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <Check className="h-3 w-3 text-emerald-600" />
                  Printed on invoices: <span className="font-mono">{settings.registrationNumber}</span>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-border/60">
            <CardContent className="space-y-2 p-4 text-[11px] text-muted-foreground">
              <p className="flex items-center gap-1.5 font-semibold text-foreground">
                <Info className="h-3.5 w-3.5 text-primary" /> Where tax applies
              </p>
              <ul className="list-inside list-disc space-y-1">
                <li>Storefront checkout totals and order records</li>
                <li>POS terminal bills and printed receipts</li>
                <li>Invoices, thank-you pages and order emails</li>
              </ul>
              <Badge variant="secondary" className="mt-1 text-[10px]">
                Existing orders keep the tax they were sold with
              </Badge>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
