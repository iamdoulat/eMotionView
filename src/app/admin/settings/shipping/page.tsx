"use client";

import { useState, useEffect } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useToast } from '@/hooks/use-toast';
import { doc, getDoc, setDoc } from '@/lib/db';
import { useAuth } from '@/hooks/use-auth';
import { useCurrency } from '@/hooks/use-currency';
import { cn } from '@/lib/utils';
import {
  Loader2,
  Truck,
  Gift,
  Store,
  Plus,
  Trash2,
  Save,
  AlertTriangle,
  MapPin,
  Sparkles,
  CreditCard,
  ShieldCheck,
  RotateCcw,
  Clock,
  PackageCheck,
  Headphones,
  PhoneCall,
} from 'lucide-react';
import type { ShippingSettings, ShippingMethod } from '@/lib/placeholder-data';
import {
  DEFAULT_DELIVERY_SERVICES,
  normalizeDeliveryServices,
  type DeliveryServiceColor,
  type DeliveryServiceIcon,
} from '@/lib/delivery-services';

const customMethodSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1, 'Method title is required'),
  cost: z.coerce.number().min(0, 'Cost must be 0 or greater'),
  description: z.string().optional().default(''),
  isEnabled: z.boolean().default(true),
});

const deliveryServiceItemSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1, 'Service title is required'),
  description: z.string().optional().default(''),
  icon: z.enum([
    'truck',
    'credit-card',
    'shield-check',
    'rotate-ccw',
    'clock',
    'package-check',
    'headphones',
  ]).default('shield-check'),
  color: z.enum(['emerald', 'blue', 'primary', 'amber', 'rose']).default('primary'),
  enabled: z.boolean().default(true),
});

const deliveryServicesSchema = z.object({
  sectionTitle: z.string().min(1, 'Card title is required'),
  showSupportHotline: z.boolean().default(true),
  supportLabel: z.string().optional().default('Need Help?'),
  supportPhone: z.string().optional().default(''),
  items: z.array(deliveryServiceItemSchema).default([]),
});

const shippingSettingsSchema = z.object({
  flatRate: z.object({
    isEnabled: z.boolean(),
    title: z.string().min(1, 'Method title is required'),
    cost: z.coerce.number().min(0, 'Cost must be 0 or greater'),
    description: z.string().optional().default(''),
  }),
  freeShipping: z.object({
    isEnabled: z.boolean(),
    title: z.string().min(1, 'Method title is required'),
    minOrderAmount: z.coerce.number().min(0, 'Minimum order amount must be 0 or greater'),
    description: z.string().optional().default(''),
  }),
  localPickup: z.object({
    isEnabled: z.boolean(),
    title: z.string().min(1, 'Method title is required'),
    description: z.string().optional().default(''),
  }),
  customMethods: z.array(customMethodSchema).default([]),
  deliveryServices: deliveryServicesSchema,
});

type ShippingSettingsFormData = z.infer<typeof shippingSettingsSchema>;

const DEFAULT_VALUES: ShippingSettingsFormData = {
  flatRate: {
    isEnabled: true,
    title: 'Flat Rate',
    cost: 60,
    description: 'Standard nationwide delivery (2–4 business days)',
  },
  freeShipping: {
    isEnabled: false,
    title: 'Free Shipping',
    minOrderAmount: 2000,
    description: 'Free shipping on orders over minimum amount',
  },
  localPickup: {
    isEnabled: false,
    title: 'Local Pickup',
    description: 'Pick up directly from our store location',
  },
  customMethods: [],
  deliveryServices: DEFAULT_DELIVERY_SERVICES,
};

function renderServiceIcon(icon: DeliveryServiceIcon, className = 'h-4 w-4') {
  switch (icon) {
    case 'truck':
      return <Truck className={className} />;
    case 'credit-card':
      return <CreditCard className={className} />;
    case 'rotate-ccw':
      return <RotateCcw className={className} />;
    case 'clock':
      return <Clock className={className} />;
    case 'package-check':
      return <PackageCheck className={className} />;
    case 'headphones':
      return <Headphones className={className} />;
    default:
      return <ShieldCheck className={className} />;
  }
}

const SERVICE_COLOR_CLASSES: Record<DeliveryServiceColor, string> = {
  emerald: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  blue: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  primary: 'bg-primary/10 text-primary',
  amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  rose: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
};

export default function ShippingSettingsPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const { currency, symbol, formatPrice } = useCurrency();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const form = useForm<ShippingSettingsFormData>({
    resolver: zodResolver(shippingSettingsSchema),
    defaultValues: DEFAULT_VALUES,
  });

  const { fields: customFields, append, remove } = useFieldArray({
    control: form.control,
    name: 'customMethods',
  });

  const {
    fields: serviceFields,
    append: appendService,
    remove: removeService,
  } = useFieldArray({
    control: form.control,
    name: 'deliveryServices.items',
  });

  useEffect(() => {
    const fetchSettings = async () => {
      setIsLoading(true);
      try {
        const shippingSnap = await getDoc(doc({} as any, 'admin_settings', 'shipping'));

        let nextValues: ShippingSettingsFormData = { ...DEFAULT_VALUES };

        if (shippingSnap.exists()) {
          const data = shippingSnap.data() as ShippingSettings;
          const methods = Array.isArray(data?.methods) ? data.methods : [];

          const flatRate = methods.find((m) => m.id === 'flat_rate') || methods.find((m) => m.type === 'flat_rate');
          const freeShipping = methods.find((m) => m.id === 'free_shipping') || methods.find((m) => m.type === 'free_shipping');
          const localPickup = methods.find((m) => m.id === 'local_pickup') || methods.find((m) => m.type === 'local_pickup');

          const builtInIds = new Set([
            flatRate?.id || 'flat_rate',
            freeShipping?.id || 'free_shipping',
            localPickup?.id || 'local_pickup',
          ]);

          const extraMethods = methods
            .filter((m) => m && !builtInIds.has(m.id))
            .map((m) => ({
              id: m.id,
              title: m.title || 'Custom Delivery',
              cost: Number(m.cost || 0),
              description: m.description || '',
              isEnabled: Boolean(m.isEnabled),
            }));

          nextValues = {
            ...nextValues,
            flatRate: {
              isEnabled: flatRate?.isEnabled ?? true,
              title: flatRate?.title || 'Flat Rate',
              cost: Number(flatRate?.cost ?? 60),
              description: flatRate?.description || 'Standard flat rate shipping',
            },
            freeShipping: {
              isEnabled: freeShipping?.isEnabled ?? false,
              title: freeShipping?.title || 'Free Shipping',
              minOrderAmount: Number(freeShipping?.minOrderAmount ?? 2000),
              description: freeShipping?.description || 'Free shipping on orders over minimum amount',
            },
            localPickup: {
              isEnabled: localPickup?.isEnabled ?? false,
              title: localPickup?.title || 'Local Pickup',
              description: localPickup?.description || 'Pick up from our store location',
            },
            customMethods: extraMethods,
            deliveryServices: normalizeDeliveryServices((data as any)?.deliveryServices),
          };
        }

        form.reset(nextValues);
      } catch (error) {
        console.error('Error fetching shipping settings:', error);
        toast({
          variant: 'destructive',
          title: 'Error',
          description: 'Failed to load shipping settings.',
        });
      } finally {
        setIsLoading(false);
      }
    };

    fetchSettings();
  }, [toast, form]);

  const onSubmit = async (data: ShippingSettingsFormData) => {
    if (!user) return;
    setIsSaving(true);

    try {
      const methods: ShippingMethod[] = [
        {
          id: 'flat_rate',
          type: 'flat_rate',
          title: data.flatRate.title.trim(),
          cost: Number(data.flatRate.cost),
          isEnabled: data.flatRate.isEnabled,
          description: data.flatRate.description?.trim() || '',
        },
        ...data.customMethods.map((cm) => ({
          id: cm.id,
          type: 'flat_rate' as const,
          title: cm.title.trim(),
          cost: Number(cm.cost),
          isEnabled: cm.isEnabled,
          description: cm.description?.trim() || '',
        })),
        {
          id: 'free_shipping',
          type: 'free_shipping',
          title: data.freeShipping.title.trim(),
          cost: 0,
          isEnabled: data.freeShipping.isEnabled,
          minOrderAmount: Number(data.freeShipping.minOrderAmount),
          description: data.freeShipping.description?.trim() || '',
        },
        {
          id: 'local_pickup',
          type: 'local_pickup',
          title: data.localPickup.title.trim(),
          cost: 0,
          isEnabled: data.localPickup.isEnabled,
          description: data.localPickup.description?.trim() || '',
        },
      ];

      const settingsData: ShippingSettings & { deliveryServices: ReturnType<typeof normalizeDeliveryServices> } = {
        methods,
        deliveryServices: normalizeDeliveryServices(data.deliveryServices),
        updatedAt: new Date().toISOString(),
        updatedBy: user.uid,
      };

      await setDoc(doc({} as any, 'admin_settings', 'shipping'), settingsData);

      form.reset(data);
      toast({
        title: 'Shipping Settings Saved',
        description: 'Delivery methods and Delivery & Services card have been updated.',
      });
    } catch (error) {
      console.error('Error saving shipping settings:', error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to save shipping settings.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddZonePreset = (title: string, cost: number, description: string) => {
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const id = `${slug || 'zone'}_${Date.now().toString().slice(-4)}`;
    append({
      id,
      title,
      cost,
      description,
      isEnabled: true,
    });
  };

  const watched = form.watch();
  const activeCustomMethods = (watched.customMethods || []).filter((m) => m.isEnabled);
  const enabledCount =
    (watched.flatRate?.isEnabled ? 1 : 0) +
    (watched.freeShipping?.isEnabled ? 1 : 0) +
    (watched.localPickup?.isEnabled ? 1 : 0) +
    activeCustomMethods.length;

  const previewMethods: ShippingMethod[] = [
    ...(watched.flatRate?.isEnabled
      ? [
          {
            id: 'flat_rate',
            type: 'flat_rate' as const,
            title: watched.flatRate.title || 'Flat Rate',
            cost: Number(watched.flatRate.cost || 0),
            isEnabled: true,
            description: watched.flatRate.description,
          },
        ]
      : []),
    ...activeCustomMethods.map((m) => ({
      id: m.id,
      type: 'flat_rate' as const,
      title: m.title || 'Custom Zone',
      cost: Number(m.cost || 0),
      isEnabled: true,
      description: m.description,
    })),
    ...(watched.freeShipping?.isEnabled
      ? [
          {
            id: 'free_shipping',
            type: 'free_shipping' as const,
            title: watched.freeShipping.title || 'Free Shipping',
            cost: 0,
            isEnabled: true,
            minOrderAmount: Number(watched.freeShipping.minOrderAmount || 0),
            description: watched.freeShipping.description,
          },
        ]
      : []),
    ...(watched.localPickup?.isEnabled
      ? [
          {
            id: 'local_pickup',
            type: 'local_pickup' as const,
            title: watched.localPickup.title || 'Local Pickup',
            cost: 0,
            isEnabled: true,
            description: watched.localPickup.description,
          },
        ]
      : []),
  ];

  if (isLoading) {
    return (
      <div className="space-y-6 p-4 md:p-6 max-w-6xl mx-auto">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-4 w-96" />
          </div>
          <Skeleton className="h-10 w-40" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
        <Skeleton className="h-56 rounded-xl" />
        <Skeleton className="h-56 rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 md:p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Shipping & Delivery</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Configure delivery rates, courier zones, free shipping thresholds, and store pickup options.
          </p>
        </div>
        <Button
          type="button"
          onClick={form.handleSubmit(onSubmit)}
          disabled={isSaving}
          size="lg"
          className="bg-purple-700 hover:bg-purple-800 dark:bg-purple-600 dark:hover:bg-purple-500 text-white shrink-0"
        >
          {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save Shipping Settings
        </Button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Card className="bg-card">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Active Methods</p>
              <p className="text-2xl font-bold mt-1">{enabledCount}</p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-blue-100 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Truck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-card">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Free Shipping Goal</p>
              <p className="text-2xl font-bold mt-1">
                {watched.freeShipping?.isEnabled
                  ? formatPrice(Number(watched.freeShipping.minOrderAmount || 0))
                  : 'Disabled'}
              </p>
            </div>
            <div className="h-10 w-10 rounded-lg bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Gift className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {enabledCount === 0 && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>No Active Shipping Methods</AlertTitle>
          <AlertDescription>
            All shipping methods are currently disabled. Enable at least one option so customers can select a valid delivery method at checkout (otherwise the server falls back to default 5 {currency}).
          </AlertDescription>
        </Alert>
      )}

      <form onSubmit={form.handleSubmit(onSubmit)} className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left Column: Shipping Method Cards */}
        <div className="lg:col-span-2 space-y-6">
          {/* 1. Flat Rate / Standard Shipping */}
          <Card className={cn('transition-colors', watched.flatRate?.isEnabled && 'border-blue-500/40')}>
            <CardHeader className="pb-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-blue-100 dark:bg-blue-950/50 rounded-lg shrink-0">
                    <Truck className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <CardTitle className="text-lg">Flat Rate / Standard Delivery</CardTitle>
                      <Badge variant={watched.flatRate?.isEnabled ? 'default' : 'secondary'} className={watched.flatRate?.isEnabled ? 'bg-blue-600 text-white' : ''}>
                        {watched.flatRate?.isEnabled ? 'Active' : 'Disabled'}
                      </Badge>
                    </div>
                    <CardDescription className="mt-0.5">
                      Primary fixed-cost shipping option shown at checkout
                    </CardDescription>
                  </div>
                </div>
                <Switch
                  id="flatRate-enabled"
                  checked={watched.flatRate?.isEnabled}
                  onCheckedChange={(c) => form.setValue('flatRate.isEnabled', c, { shouldDirty: true })}
                />
              </div>
            </CardHeader>

            {watched.flatRate?.isEnabled && (
              <CardContent className="space-y-4 pt-0">
                <Separator />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div className="space-y-2">
                    <Label htmlFor="flatRate-title">Method Title</Label>
                    <Input
                      id="flatRate-title"
                      placeholder="e.g. Inside Dhaka Delivery"
                      {...form.register('flatRate.title')}
                    />
                    {form.formState.errors.flatRate?.title && (
                      <p className="text-xs text-destructive">{form.formState.errors.flatRate.title.message}</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="flatRate-cost">Delivery Charge ({symbol} {currency})</Label>
                    <Input
                      id="flatRate-cost"
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="60.00"
                      {...form.register('flatRate.cost')}
                    />
                    {form.formState.errors.flatRate?.cost && (
                      <p className="text-xs text-destructive">{form.formState.errors.flatRate.cost.message}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="flatRate-description">Delivery Estimate / Description (optional)</Label>
                  <Input
                    id="flatRate-description"
                    placeholder="e.g. Delivered within 24–48 hours"
                    {...form.register('flatRate.description')}
                  />
                </div>
              </CardContent>
            )}
          </Card>

          {/* 2. Custom Delivery Zones / Courier Methods */}
          <Card>
            <CardHeader className="pb-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-indigo-100 dark:bg-indigo-950/50 rounded-lg shrink-0">
                    <MapPin className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                  </div>
                  <div>
                    <CardTitle className="text-lg">Additional Delivery Zones & Couriers</CardTitle>
                    <CardDescription className="mt-0.5">
                      Add extra options like Outside Dhaka, Express Same-Day, or Sub-Urban Courier
                    </CardDescription>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleAddZonePreset('Outside Dhaka Delivery', 120, 'Nationwide courier delivery (2–5 business days)')}
                >
                  <Plus className="h-4 w-4 mr-1.5" />
                  Add Zone
                </Button>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              {customFields.length === 0 ? (
                <div className="rounded-lg border border-dashed p-5 text-center space-y-3 bg-muted/20">
                  <p className="text-sm text-muted-foreground">
                    No extra delivery zones configured yet. Quick-add common options below:
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleAddZonePreset('Outside Dhaka Courier', 120, 'Steadfast / Pathao / RedX nationwide delivery (2–4 days)')}
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" /> Outside Dhaka ({formatPrice(120)})
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleAddZonePreset('Express Same-Day Delivery', 150, 'Order before 2 PM for same-day delivery inside city')}
                    >
                      <Plus className="h-3.5 w-3.5 mr-1" /> Express Same-Day ({formatPrice(150)})
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {customFields.map((field, index) => (
                    <div key={field.id} className="rounded-lg border p-4 space-y-3 bg-secondary/20">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={watched.customMethods?.[index]?.isEnabled ?? true}
                            onCheckedChange={(c) => form.setValue(`customMethods.${index}.isEnabled`, c, { shouldDirty: true })}
                          />
                          <span className="text-sm font-semibold">
                            {watched.customMethods?.[index]?.title || `Zone #${index + 1}`}
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive hover:bg-destructive/10 h-8 px-2"
                          onClick={() => remove(index)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs">Zone / Courier Title</Label>
                          <Input
                            placeholder="e.g. Outside Dhaka Courier"
                            {...form.register(`customMethods.${index}.title`)}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Cost ({symbol} {currency})</Label>
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="120.00"
                            {...form.register(`customMethods.${index}.cost`)}
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs">Description / ETA (optional)</Label>
                        <Input
                          placeholder="e.g. Delivered in 2–4 business days"
                          {...form.register(`customMethods.${index}.description`)}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* 3. Free Shipping */}
          <Card className={cn('transition-colors', watched.freeShipping?.isEnabled && 'border-emerald-500/40')}>
            <CardHeader className="pb-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-emerald-100 dark:bg-emerald-950/50 rounded-lg shrink-0">
                    <Gift className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <CardTitle className="text-lg">Free Shipping</CardTitle>
                      <Badge variant={watched.freeShipping?.isEnabled ? 'default' : 'secondary'} className={watched.freeShipping?.isEnabled ? 'bg-emerald-600 text-white' : ''}>
                        {watched.freeShipping?.isEnabled ? 'Active' : 'Disabled'}
                      </Badge>
                    </div>
                    <CardDescription className="mt-0.5">
                      Automatically unlocks at checkout when cart subtotal reaches the minimum threshold
                    </CardDescription>
                  </div>
                </div>
                <Switch
                  id="freeShipping-enabled"
                  checked={watched.freeShipping?.isEnabled}
                  onCheckedChange={(c) => form.setValue('freeShipping.isEnabled', c, { shouldDirty: true })}
                />
              </div>
            </CardHeader>

            {watched.freeShipping?.isEnabled && (
              <CardContent className="space-y-4 pt-0">
                <Separator />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div className="space-y-2">
                    <Label htmlFor="freeShipping-title">Method Title</Label>
                    <Input
                      id="freeShipping-title"
                      placeholder="Free Shipping"
                      {...form.register('freeShipping.title')}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="freeShipping-minAmount">Minimum Order Amount ({symbol} {currency})</Label>
                    <Input
                      id="freeShipping-minAmount"
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="2000.00"
                      {...form.register('freeShipping.minOrderAmount')}
                    />
                    {form.formState.errors.freeShipping?.minOrderAmount && (
                      <p className="text-xs text-destructive">{form.formState.errors.freeShipping.minOrderAmount.message}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="freeShipping-description">Description (optional)</Label>
                  <Input
                    id="freeShipping-description"
                    placeholder="Free shipping on orders over minimum amount"
                    {...form.register('freeShipping.description')}
                  />
                </div>
              </CardContent>
            )}
          </Card>

          {/* 4. Local Pickup */}
          <Card className={cn('transition-colors', watched.localPickup?.isEnabled && 'border-purple-500/40')}>
            <CardHeader className="pb-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-purple-100 dark:bg-purple-950/50 rounded-lg shrink-0">
                    <Store className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <CardTitle className="text-lg">Local Store Pickup</CardTitle>
                      <Badge variant={watched.localPickup?.isEnabled ? 'default' : 'secondary'} className={watched.localPickup?.isEnabled ? 'bg-purple-600 text-white' : ''}>
                        {watched.localPickup?.isEnabled ? 'Active' : 'Disabled'}
                      </Badge>
                    </div>
                    <CardDescription className="mt-0.5">
                      Zero-cost pickup directly from your showroom or pickup point
                    </CardDescription>
                  </div>
                </div>
                <Switch
                  id="localPickup-enabled"
                  checked={watched.localPickup?.isEnabled}
                  onCheckedChange={(c) => form.setValue('localPickup.isEnabled', c, { shouldDirty: true })}
                />
              </div>
            </CardHeader>

            {watched.localPickup?.isEnabled && (
              <CardContent className="space-y-4 pt-0">
                <Separator />
                <div className="space-y-2 pt-2">
                  <Label htmlFor="localPickup-title">Method Title</Label>
                  <Input
                    id="localPickup-title"
                    placeholder="Local Pickup"
                    {...form.register('localPickup.title')}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="localPickup-description">Pickup Address / Instructions</Label>
                  <Input
                    id="localPickup-description"
                    placeholder="Pick up from 10/25 Eastern Plaza, Hatirpool, Dhaka"
                    {...form.register('localPickup.description')}
                  />
                </div>
              </CardContent>
            )}
          </Card>

          {/* 5. Product Page Delivery & Services Card Editor */}
          <Card className="border-primary/25 shadow-xs">
            <CardHeader className="pb-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-violet-600 via-primary to-fuchsia-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-primary/25">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <CardTitle className="text-lg">Product Page &ldquo;Delivery &amp; Services&rdquo; Card</CardTitle>
                    <CardDescription className="mt-0.5">
                      Customize delivery promises, cash on delivery, warranty, return policy, and support hotline shown on every product page
                    </CardDescription>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    appendService({
                      id: `service_${Date.now().toString().slice(-4)}`,
                      title: 'Express Support',
                      description: 'Dedicated support & fast processing',
                      icon: 'package-check',
                      color: 'primary',
                      enabled: true,
                    })
                  }
                >
                  <Plus className="h-4 w-4 mr-1.5" />
                  Add Highlight
                </Button>
              </div>
            </CardHeader>

            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="ds-section-title">Card Heading Title</Label>
                  <Input
                    id="ds-section-title"
                    placeholder="Delivery & Services"
                    {...form.register('deliveryServices.sectionTitle')}
                  />
                </div>
                <div className="flex items-center justify-between rounded-xl border p-3 bg-muted/20">
                  <div className="space-y-0.5">
                    <Label htmlFor="ds-hotline-switch" className="text-sm font-semibold">
                      Show Support Hotline
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      Displays &ldquo;Need Help?&rdquo; phone link at card footer
                    </p>
                  </div>
                  <Switch
                    id="ds-hotline-switch"
                    checked={watched.deliveryServices?.showSupportHotline ?? true}
                    onCheckedChange={(c) =>
                      form.setValue('deliveryServices.showSupportHotline', c, { shouldDirty: true })
                    }
                  />
                </div>
              </div>

              {(watched.deliveryServices?.showSupportHotline ?? true) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border p-4 bg-muted/20">
                  <div className="space-y-1.5">
                    <Label htmlFor="ds-support-label" className="text-xs">
                      Support Label
                    </Label>
                    <Input
                      id="ds-support-label"
                      placeholder="Need Help?"
                      {...form.register('deliveryServices.supportLabel')}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ds-support-phone" className="text-xs">
                      Support Phone Number
                    </Label>
                    <Input
                      id="ds-support-phone"
                      placeholder="09677460460"
                      {...form.register('deliveryServices.supportPhone')}
                    />
                  </div>
                </div>
              )}

              <Separator />

              <div className="space-y-3">
                <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Service Highlights ({serviceFields.length})
                </Label>
                {serviceFields.map((field, index) => {
                  const itemValues = watched.deliveryServices?.items?.[index];
                  return (
                    <div key={field.id} className="rounded-xl border p-4 space-y-3 bg-secondary/20">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <Switch
                            checked={itemValues?.enabled ?? true}
                            onCheckedChange={(c) =>
                              form.setValue(`deliveryServices.items.${index}.enabled`, c, {
                                shouldDirty: true,
                              })
                            }
                          />
                          <div
                            className={cn(
                              'h-7 w-7 rounded-lg flex items-center justify-center shrink-0',
                              SERVICE_COLOR_CLASSES[itemValues?.color || 'primary']
                            )}
                          >
                            {renderServiceIcon(itemValues?.icon || 'shield-check', 'h-4 w-4')}
                          </div>
                          <span className="text-sm font-semibold">
                            {itemValues?.title || `Highlight #${index + 1}`}
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive hover:bg-destructive/10 h-8 px-2"
                          onClick={() => removeService(index)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1.5">
                          <Label className="text-xs">Title</Label>
                          <Input
                            placeholder="e.g. Fast Delivery"
                            {...form.register(`deliveryServices.items.${index}.title`)}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Icon</Label>
                          <Select
                            value={itemValues?.icon || 'shield-check'}
                            onValueChange={(val) =>
                              form.setValue(
                                `deliveryServices.items.${index}.icon`,
                                val as DeliveryServiceIcon,
                                { shouldDirty: true }
                              )
                            }
                          >
                            <SelectTrigger className="h-9 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="truck">Truck (Delivery)</SelectItem>
                              <SelectItem value="credit-card">Card / COD</SelectItem>
                              <SelectItem value="shield-check">Shield (Authentic)</SelectItem>
                              <SelectItem value="rotate-ccw">Return / Replacement</SelectItem>
                              <SelectItem value="clock">Clock (Speed)</SelectItem>
                              <SelectItem value="package-check">Package Verified</SelectItem>
                              <SelectItem value="headphones">Support</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Badge Color</Label>
                          <Select
                            value={itemValues?.color || 'primary'}
                            onValueChange={(val) =>
                              form.setValue(
                                `deliveryServices.items.${index}.color`,
                                val as DeliveryServiceColor,
                                { shouldDirty: true }
                              )
                            }
                          >
                            <SelectTrigger className="h-9 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="emerald">Emerald Green</SelectItem>
                              <SelectItem value="blue">Blue</SelectItem>
                              <SelectItem value="primary">Brand Purple</SelectItem>
                              <SelectItem value="amber">Amber Gold</SelectItem>
                              <SelectItem value="rose">Rose Red</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs">Description (new lines create separate lines)</Label>
                        <Textarea
                          rows={2}
                          placeholder="Inside Dhaka: ৳60 (24-48h)&#10;Outside Dhaka: ৳120 (2-4 days)"
                          className="text-xs resize-none"
                          {...form.register(`deliveryServices.items.${index}.description`)}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={isSaving}
              size="lg"
              className="bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 hover:opacity-95 text-white shadow-md shadow-primary/25 border-0"
            >
              {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
              Save Shipping Settings
            </Button>
          </div>
        </div>

        {/* Right Column: Live Checkout Preview */}
        <div className="space-y-4 lg:sticky lg:top-24">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-purple-600" />
                <CardTitle className="text-base">Checkout Preview</CardTitle>
              </div>
              <CardDescription className="text-xs">
                How customers see shipping options at <code className="font-mono">/checkout</code>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {previewMethods.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4 text-center">
                  No shipping methods enabled.
                </p>
              ) : (
                previewMethods.map((method, idx) => (
                  <div
                    key={method.id}
                    className={cn(
                      'flex items-center justify-between p-3 rounded-xl border text-left',
                      idx === 0
                        ? 'border-purple-500/60 bg-purple-50/50 dark:bg-purple-950/20'
                        : 'border-border bg-background'
                    )}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="text-xs font-bold text-foreground truncate">{method.title}</p>
                        {method.cost === 0 && (
                          <Badge variant="secondary" className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 text-[10px] px-1.5 py-0">
                            FREE
                          </Badge>
                        )}
                      </div>
                      {method.description && (
                        <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">{method.description}</p>
                      )}
                      {method.type === 'free_shipping' && (
                        <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium mt-0.5">
                          Unlocks at subtotal ≥ {formatPrice(method.minOrderAmount || 0)}
                        </p>
                      )}
                    </div>
                    <span className="text-xs font-extrabold text-purple-700 dark:text-purple-400 shrink-0">
                      {method.cost === 0 ? 'Free' : formatPrice(method.cost)}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Product Page Delivery & Services Live Preview */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-primary" />
                <CardTitle className="text-base">
                  {watched.deliveryServices?.sectionTitle || 'Delivery & Services'}
                </CardTitle>
              </div>
              <CardDescription className="text-xs">
                Live preview on <code className="font-mono">/products/[id]</code>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {(watched.deliveryServices?.items || [])
                .filter((it) => it.enabled !== false)
                .map((it, i, arr) => (
                  <div
                    key={it.id || i}
                    className={cn(
                      'flex items-start gap-2.5',
                      i < arr.length - 1 && 'pb-2.5 border-b border-border/60'
                    )}
                  >
                    <div
                      className={cn(
                        'h-7 w-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5',
                        SERVICE_COLOR_CLASSES[it.color || 'primary']
                      )}
                    >
                      {renderServiceIcon(it.icon || 'shield-check', 'h-4 w-4')}
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-foreground">{it.title}</div>
                      {it.description && (
                        <div className="text-muted-foreground text-[11px] mt-0.5 whitespace-pre-line">
                          {it.description}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              {(watched.deliveryServices?.showSupportHotline ?? true) &&
                Boolean(watched.deliveryServices?.supportPhone?.trim()) && (
                  <div className="pt-3 border-t border-border/60 flex items-center justify-between text-xs">
                    <span className="text-muted-foreground flex items-center gap-1.5">
                      <PhoneCall className="h-3.5 w-3.5 text-primary" />
                      {watched.deliveryServices?.supportLabel || 'Need Help?'}
                    </span>
                    <span className="font-bold text-primary">
                      {watched.deliveryServices?.supportPhone}
                    </span>
                  </div>
                )}
            </CardContent>
          </Card>
        </div>
      </form>
    </div>
  );
}
