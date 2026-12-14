"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { 
  Bell, 
  Mail, 
  MessageSquare, 
  Smartphone, 
  Save, 
  RotateCcw, 
  Send, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  Sliders, 
  Layers, 
  ShieldCheck, 
  Check, 
  HelpCircle,
  ExternalLink,
  Clock,
  History,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ShoppingBag,
  Truck,
  XCircle,
  FileText,
  Eye,
  Sparkles,
  Tag,
  CheckCheck,
  UserPlus,
  KeyRound,
  AlertTriangle,
  ShoppingCart,
  Heart,
  Link2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  type NotificationSettings, 
  type WhatsAppProvider, 
  type SMSProvider, 
  type NotificationTemplates,
  defaultNotificationSettings,
  defaultNotificationTemplates 
} from '@/lib/notification-settings';
import { 
  AVAILABLE_TEMPLATE_TAGS, 
  EMAIL_ITEMS_PLACEHOLDER,
  getSampleEmailItems,
  getSampleTemplateVariables, 
  parseEmailButtonsAndText,
  renderTemplate 
} from '@/lib/notification-templates';
import { NotificationAiFlowBuilder } from '@/components/admin/notification-ai-flow-builder';
import { doc, getDoc, setDoc, getDocs, deleteDoc, collection, db } from '@/lib/db';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

const EVENT_DEFINITIONS: {
  key: keyof NotificationTemplates;
  label: string;
  badgeLabel: string;
  icon: any;
  color: string;
  description: string;
}[] = [
  {
    key: 'orderPlaced',
    label: 'Purchase New Product / New Order',
    badgeLabel: 'Order Placed',
    icon: ShoppingBag,
    color: 'emerald',
    description: 'When a customer completes checkout or places a new order.',
  },
  {
    key: 'orderPending',
    label: 'Order Pending',
    badgeLabel: 'Order Pending',
    icon: Clock,
    color: 'amber',
    description: 'When an order is awaiting payment confirmation or verification.',
  },
  {
    key: 'orderProcessing',
    label: 'Order Processing',
    badgeLabel: 'Order Processing',
    icon: RefreshCw,
    color: 'blue',
    description: 'When items are being prepared, picked and packed in warehouse.',
  },
  {
    key: 'orderShipped',
    label: 'Proceed for Carrier / Shipped',
    badgeLabel: 'Proceed for Carrier',
    icon: Truck,
    color: 'purple',
    description: 'When parcel is dispatched and handed over to courier partner with tracking code.',
  },
  {
    key: 'orderDelivered',
    label: 'Order Completed / Delivered',
    badgeLabel: 'Order Completed',
    icon: CheckCircle2,
    color: 'teal',
    description: 'When order is delivered successfully and signed for by customer.',
  },
  {
    key: 'orderCancelled',
    label: 'Cancel Order',
    badgeLabel: 'Order Cancelled',
    icon: XCircle,
    color: 'rose',
    description: 'When an order is cancelled by admin or customer.',
  },
  {
    key: 'newAccount',
    label: 'New Account Creation / Welcome',
    badgeLabel: 'New Account',
    icon: UserPlus,
    color: 'indigo',
    description: 'When a new customer signs up or registers an account.',
  },
  {
    key: 'passwordReset',
    label: 'Password Reset Request',
    badgeLabel: 'Password Reset',
    icon: KeyRound,
    color: 'amber',
    description: 'When a user requests a secure password reset link.',
  },
  {
    key: 'lowStock',
    label: 'Low Stock Alert',
    badgeLabel: 'Low Stock',
    icon: AlertTriangle,
    color: 'rose',
    description: 'When product inventory drops to or below the low stock threshold.',
  },
  {
    key: 'abandonedCart',
    label: 'Abandoned Cart Recovery',
    badgeLabel: 'Abandoned Cart',
    icon: ShoppingCart,
    color: 'purple',
    description: 'Automated cart recovery with hyperlink checkout button and 5% / 10% coupon variables.',
  },
  {
    key: 'wishlistReminder',
    label: 'Wishlist Reminder & Offer',
    badgeLabel: 'Wishlist Alert',
    icon: Heart,
    color: 'rose',
    description: 'Automated reminder when customers save products to their wishlist.',
  },
];

export default function AdminNotificationSettingsPage() {
  const [settings, setSettings] = useState<NotificationSettings>(defaultNotificationSettings);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Template editor states
  const [selectedTemplateEvent, setSelectedTemplateEvent] = useState<keyof NotificationTemplates>('orderPlaced');
  const [selectedTemplateChannel, setSelectedTemplateChannel] = useState<'email' | 'whatsapp' | 'sms'>('email');
  const [generalSettings, setGeneralSettings] = useState<{ storeName: string; phone: string; email: string; canonicalUrl?: string; logo?: string }>({
    storeName: 'Online Store',
    phone: '09677460460',
    email: 'motionview22@gmail.com.bd',
    canonicalUrl: '',
    logo: '',
  });
  const sampleVars = useMemo(() => getSampleTemplateVariables(generalSettings), [generalSettings]);
  const sampleEmailItems = useMemo(() => getSampleEmailItems(), []);

  // Test message states
  const [testEmail, setTestEmail] = useState('');
  const [isSendingEmailTest, setIsSendingEmailTest] = useState(false);

  const [testWhatsApp, setTestWhatsApp] = useState('');
  const [isSendingWhatsAppTest, setIsSendingWhatsAppTest] = useState(false);

  const [testSMS, setTestSMS] = useState('');
  const [isSendingSMSTest, setIsSendingSMSTest] = useState(false);

  // Dispatch logs & Pagination (50 logs per page)
  const [logs, setLogs] = useState<any[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);
  const [isClearingLogs, setIsClearingLogs] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const logsPerPage = 50;

  const { toast } = useToast();

  useEffect(() => {
    fetchSettings();
    fetchLogs();
  }, []);

  const fetchSettings = async () => {
    setIsLoading(true);
    try {
      // Fetch General Store Settings from settings/general for store branding
      try {
        const genSnap = await getDoc(doc(db, 'settings', 'general'));
        if (genSnap.exists()) {
          const genData = genSnap.data();
          setGeneralSettings({
            storeName: genData.storeName || genData.companyName || 'Online Store',
            phone: genData.phone || '09677460460',
            email: genData.email || 'motionview22@gmail.com.bd',
            canonicalUrl: genData.canonicalUrl || '',
            logo: genData.logo || genData.logoUrl || '',
          });
        }
      } catch (e) {
        console.warn('Could not load general settings in notification page:', e);
      }

      const snap = await getDoc(doc(db, 'admin_settings', 'notifications'));
      if (snap.exists()) {
        const data = snap.data();
        setSettings({
          ...defaultNotificationSettings,
          ...data,
          smtp: { ...defaultNotificationSettings.smtp, ...(data.smtp || {}) },
          whatsapp: { ...defaultNotificationSettings.whatsapp, ...(data.whatsapp || {}) },
          sms: { ...defaultNotificationSettings.sms, ...(data.sms || {}) },
          events: {
            ...defaultNotificationSettings.events,
            ...(data.events || {}),
            orderPlaced: { ...defaultNotificationSettings.events.orderPlaced, ...(data.events?.orderPlaced || {}) },
            orderPending: { ...defaultNotificationSettings.events.orderPending, ...(data.events?.orderPending || {}) },
            orderProcessing: { ...defaultNotificationSettings.events.orderProcessing, ...(data.events?.orderProcessing || {}) },
            orderShipped: { ...defaultNotificationSettings.events.orderShipped, ...(data.events?.orderShipped || {}) },
            orderDelivered: { ...defaultNotificationSettings.events.orderDelivered, ...(data.events?.orderDelivered || {}) },
            orderCancelled: { ...defaultNotificationSettings.events.orderCancelled, ...(data.events?.orderCancelled || {}) },
            newAccount: { ...defaultNotificationSettings.events.newAccount, ...(data.events?.newAccount || {}) },
            passwordReset: { ...defaultNotificationSettings.events.passwordReset, ...(data.events?.passwordReset || {}) },
            lowStock: { ...defaultNotificationSettings.events.lowStock, ...(data.events?.lowStock || {}) },
            abandonedCart: { ...defaultNotificationSettings.events.abandonedCart, ...(data.events?.abandonedCart || {}) },
            wishlistReminder: { ...defaultNotificationSettings.events.wishlistReminder, ...(data.events?.wishlistReminder || {}) },
          },
          templates: {
            ...defaultNotificationTemplates,
            ...(data.templates || {}),
            newAccount: { ...defaultNotificationTemplates.newAccount, ...(data.templates?.newAccount || {}) },
            passwordReset: { ...defaultNotificationTemplates.passwordReset, ...(data.templates?.passwordReset || {}) },
            lowStock: { ...defaultNotificationTemplates.lowStock, ...(data.templates?.lowStock || {}) },
            abandonedCart: { ...defaultNotificationTemplates.abandonedCart, ...(data.templates?.abandonedCart || {}) },
            wishlistReminder: { ...defaultNotificationTemplates.wishlistReminder, ...(data.templates?.wishlistReminder || {}) },
          },
        });
      }
    } catch (err) {
      console.error('Error loading notification settings:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchLogs = async () => {
    setIsLoadingLogs(true);
    try {
      const snap = await getDocs(collection(db, 'notification_logs'));
      const list: any[] = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() }));
      list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
      setLogs(list);
    } catch (err) {
      console.error('Error loading notification logs:', err);
    } finally {
      setIsLoadingLogs(false);
    }
  };

  const handleClearLogs = async () => {
    if (!confirm('Are you sure you want to clear all dispatch logs? This action cannot be undone.')) {
      return;
    }
    setIsClearingLogs(true);
    try {
      const snap = await getDocs(collection(db, 'notification_logs'));
      const deletes = snap.docs.map(d => deleteDoc(doc(db, 'notification_logs', d.id)));
      await Promise.all(deletes);
      setLogs([]);
      setCurrentPage(1);
      toast({
        title: 'Dispatch Logs Cleared',
        description: 'All recorded notification history has been purged successfully.',
      });
    } catch (err) {
      console.error('Error clearing logs:', err);
      toast({
        title: 'Failed to clear logs',
        description: 'Could not purge notification logs from database.',
        variant: 'destructive',
      });
    } finally {
      setIsClearingLogs(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await setDoc(doc(db, 'admin_settings', 'notifications'), {
        ...settings,
        updatedAt: new Date().toISOString(),
      });
      toast({
        title: 'Settings Saved',
        description: 'SMTP, WhatsApp, SMS and Event Trigger rules have been updated.',
      });
    } catch (err) {
      console.error('Error saving notification settings:', err);
      toast({
        title: 'Save Failed',
        description: 'Failed to update notification settings.',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    setSettings(defaultNotificationSettings);
    toast({
      title: 'Reset to Defaults',
      description: 'Default notification settings loaded.',
    });
  };

  // Template update helpers
  const updateTemplate = (
    channel: 'email' | 'whatsapp' | 'sms',
    field: 'subject' | 'body',
    value: string
  ) => {
    const currentTemplates = settings.templates || defaultNotificationTemplates;
    const currentEvent = currentTemplates[selectedTemplateEvent] || defaultNotificationTemplates[selectedTemplateEvent];

    const updatedEventGroup = { ...currentEvent };
    if (channel === 'email') {
      updatedEventGroup.email = {
        ...updatedEventGroup.email,
        [field]: value,
      };
    } else if (channel === 'whatsapp') {
      updatedEventGroup.whatsapp = {
        ...updatedEventGroup.whatsapp,
        body: value,
      };
    } else if (channel === 'sms') {
      updatedEventGroup.sms = {
        ...updatedEventGroup.sms,
        body: value,
      };
    }

    setSettings({
      ...settings,
      templates: {
        ...currentTemplates,
        [selectedTemplateEvent]: updatedEventGroup,
      },
    });
  };

  const handleInsertTag = (tag: string, targetField?: 'subject' | 'body') => {
    const currentTemplates = settings.templates || defaultNotificationTemplates;
    const currentEvent = currentTemplates[selectedTemplateEvent] || defaultNotificationTemplates[selectedTemplateEvent];

    if (selectedTemplateChannel === 'email') {
      if (targetField === 'subject') {
        const cur = currentEvent.email.subject || '';
        updateTemplate('email', 'subject', `${cur} ${tag}`.trim());
      } else {
        const cur = currentEvent.email.body || '';
        updateTemplate('email', 'body', `${cur} ${tag}`.trim());
      }
    } else if (selectedTemplateChannel === 'whatsapp') {
      const cur = currentEvent.whatsapp.body || '';
      updateTemplate('whatsapp', 'body', `${cur} ${tag}`.trim());
    } else if (selectedTemplateChannel === 'sms') {
      const cur = currentEvent.sms.body || '';
      updateTemplate('sms', 'body', `${cur} ${tag}`.trim());
    }
  };

  const handleResetCurrentEventTemplates = () => {
    const currentTemplates = settings.templates || defaultNotificationTemplates;
    setSettings({
      ...settings,
      templates: {
        ...currentTemplates,
        [selectedTemplateEvent]: defaultNotificationTemplates[selectedTemplateEvent],
      },
    });
    toast({
      title: 'Event Template Reset',
      description: `Reset ${selectedTemplateEvent} templates to default.`,
    });
  };

  const formatApiErrorMessage = (raw: unknown, fallback: string): string => {
    if (!raw) return fallback;
    if (typeof raw === 'string') return raw;
    if (typeof raw === 'object') {
      const obj = raw as Record<string, unknown>;
      if (typeof obj.message === 'string' && obj.message.trim()) return obj.message;
      try {
        return JSON.stringify(obj);
      } catch {
        return fallback;
      }
    }
    return String(raw);
  };

  // Test triggers
  const handleTestSMTP = async () => {
    if (!testEmail) {
      toast({ title: 'Recipient required', description: 'Enter an email address to send test email.', variant: 'destructive' });
      return;
    }
    setIsSendingEmailTest(true);
    try {
      const res = await fetch('/api/notifications/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: 'smtp', recipient: testEmail, customSettings: settings }),
      });
      const data = await res.json();
      if (data.success) {
        toast({ title: 'Email Sent!', description: `Test email successfully dispatched to ${testEmail}.` });
      } else {
        toast({ title: 'SMTP Test Failed', description: formatApiErrorMessage(data.message ?? data.error, 'Check your SMTP credentials.'), variant: 'destructive' });
      }
    } catch (err) {
      toast({ title: 'Error', description: 'Could not execute SMTP test.', variant: 'destructive' });
    } finally {
      setIsSendingEmailTest(false);
    }
  };

  const handleTestWhatsApp = async () => {
    if (!testWhatsApp) {
      toast({ title: 'Recipient required', description: 'Enter a WhatsApp number (e.g. +8801851046320).', variant: 'destructive' });
      return;
    }
    setIsSendingWhatsAppTest(true);
    try {
      const res = await fetch('/api/notifications/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: 'whatsapp', recipient: testWhatsApp, customSettings: settings }),
      });
      const data = await res.json();
      if (data.success) {
        toast({ title: 'WhatsApp Message Sent!', description: `Test message dispatched to ${testWhatsApp}.` });
      } else {
        toast({ title: 'WhatsApp Test Failed', description: formatApiErrorMessage(data.message ?? data.error, 'Check your API Token / Phone Number ID.'), variant: 'destructive' });
      }
    } catch (err) {
      toast({ title: 'Error', description: 'Could not execute WhatsApp test.', variant: 'destructive' });
    } finally {
      setIsSendingWhatsAppTest(false);
    }
  };

  const handleTestSMS = async () => {
    if (!testSMS) {
      toast({ title: 'Recipient required', description: 'Enter a mobile number to test SMS.', variant: 'destructive' });
      return;
    }
    setIsSendingSMSTest(true);
    try {
      const res = await fetch('/api/notifications/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: 'sms', recipient: testSMS, customSettings: settings }),
      });
      const data = await res.json();
      if (data.success) {
        toast({ title: 'SMS Sent!', description: `Test SMS dispatched to ${testSMS}.` });
      } else {
        toast({ title: 'SMS Test Failed', description: formatApiErrorMessage(data.message ?? data.error, 'Check your SMS API credentials.'), variant: 'destructive' });
      }
    } catch (err) {
      toast({ title: 'Error', description: 'Could not execute SMS test.', variant: 'destructive' });
    } finally {
      setIsSendingSMSTest(false);
    }
  };

  const currentTemplates = settings.templates || defaultNotificationTemplates;
  const activeEventTemplates = currentTemplates[selectedTemplateEvent] || defaultNotificationTemplates[selectedTemplateEvent];
  const activeEventDef = EVENT_DEFINITIONS.find(e => e.key === selectedTemplateEvent) || EVENT_DEFINITIONS[0];

  const smsText = activeEventTemplates.sms?.body || '';
  const smsCharCount = smsText.length;
  const smsParts = Math.max(1, Math.ceil(smsCharCount / 160));

  if (isLoading) {
    return (
      <div className="container mx-auto p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-5">
          <div className="flex items-center gap-3">
            <Skeleton className="w-10 h-10 rounded-xl" />
            <div className="space-y-2">
              <Skeleton className="h-7 w-72" />
              <Skeleton className="h-4 w-96" />
            </div>
          </div>
          <Skeleton className="h-9 w-32" />
        </div>
        <Skeleton className="h-11 w-full rounded-xl" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Skeleton className="h-72 rounded-xl" />
          <Skeleton className="h-72 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-card p-5 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-950/50 text-purple-700 dark:text-purple-400 flex items-center justify-center shadow-xs">
            <Bell className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white font-headline">
              Notification &amp; Messaging Services
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium">
              Configure SMTP Email, WhatsApp Gateway, SMS, and decide notification methods for orders, cancellations, and customer purchases.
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
            {isSaving ? "Saving..." : "Save Notification Settings"}
          </Button>
        </div>
      </div>

      {/* Main Tabs */}
      <Tabs defaultValue="events" className="space-y-6">
        <TabsList className="bg-slate-100/90 dark:bg-slate-900/90 p-1.5 rounded-2xl h-auto border border-slate-200/80 shadow-xs flex flex-wrap gap-1.5">
          <TabsTrigger
            value="events"
            className="rounded-xl px-4 py-2 text-xs font-bold gap-2 transition-all duration-200 data-[state=active]:bg-purple-600 data-[state=active]:text-white data-[state=active]:shadow-md data-[state=active]:shadow-purple-500/25 data-[state=inactive]:text-slate-600 dark:data-[state=inactive]:text-slate-400 hover:data-[state=inactive]:bg-slate-200/70 dark:hover:data-[state=inactive]:bg-slate-800 hover:data-[state=inactive]:text-slate-900 dark:hover:data-[state=inactive]:text-white [&[data-state=active]>svg]:text-white"
          >
            <Sliders className="h-3.5 w-3.5 text-purple-600" />
            Event Trigger
          </TabsTrigger>
          <TabsTrigger
            value="smtp"
            className="rounded-xl px-4 py-2 text-xs font-bold gap-2 transition-all duration-200 data-[state=active]:bg-purple-600 data-[state=active]:text-white data-[state=active]:shadow-md data-[state=active]:shadow-purple-500/25 data-[state=inactive]:text-slate-600 dark:data-[state=inactive]:text-slate-400 hover:data-[state=inactive]:bg-slate-200/70 dark:hover:data-[state=inactive]:bg-slate-800 hover:data-[state=inactive]:text-slate-900 dark:hover:data-[state=inactive]:text-white [&[data-state=active]>svg]:text-white"
          >
            <Mail className="h-3.5 w-3.5 text-blue-600" />
            SMTP Email Provider
          </TabsTrigger>
          <TabsTrigger
            value="whatsapp"
            className="rounded-xl px-4 py-2 text-xs font-bold gap-2 transition-all duration-200 data-[state=active]:bg-purple-600 data-[state=active]:text-white data-[state=active]:shadow-md data-[state=active]:shadow-purple-500/25 data-[state=inactive]:text-slate-600 dark:data-[state=inactive]:text-slate-400 hover:data-[state=inactive]:bg-slate-200/70 dark:hover:data-[state=inactive]:bg-slate-800 hover:data-[state=inactive]:text-slate-900 dark:hover:data-[state=inactive]:text-white [&[data-state=active]>svg]:text-white"
          >
            <MessageSquare className="h-3.5 w-3.5 text-emerald-600" />
            WhatsApp Gateway
          </TabsTrigger>
          <TabsTrigger
            value="sms"
            className="rounded-xl px-4 py-2 text-xs font-bold gap-2 transition-all duration-200 data-[state=active]:bg-purple-600 data-[state=active]:text-white data-[state=active]:shadow-md data-[state=active]:shadow-purple-500/25 data-[state=inactive]:text-slate-600 dark:data-[state=inactive]:text-slate-400 hover:data-[state=inactive]:bg-slate-200/70 dark:hover:data-[state=inactive]:bg-slate-800 hover:data-[state=inactive]:text-slate-900 dark:hover:data-[state=inactive]:text-white [&[data-state=active]>svg]:text-white"
          >
            <Smartphone className="h-3.5 w-3.5 text-amber-600" />
            SMS Gateway
          </TabsTrigger>
          <TabsTrigger
            value="logs"
            className="rounded-xl px-4 py-2 text-xs font-bold gap-2 transition-all duration-200 data-[state=active]:bg-purple-600 data-[state=active]:text-white data-[state=active]:shadow-md data-[state=active]:shadow-purple-500/25 data-[state=inactive]:text-slate-600 dark:data-[state=inactive]:text-slate-400 hover:data-[state=inactive]:bg-slate-200/70 dark:hover:data-[state=inactive]:bg-slate-800 hover:data-[state=inactive]:text-slate-900 dark:hover:data-[state=inactive]:text-white [&[data-state=active]>svg]:text-white"
          >
            <History className="h-3.5 w-3.5 text-slate-500" />
            Dispatch Logs
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: Event Trigger */}
        <TabsContent value="events" className="space-y-6">
          <Card className="rounded-2xl border-slate-200/80 shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/70 border-b pb-4">
              <CardTitle className="text-base font-bold text-slate-900 flex items-center justify-between">
                <span>Automated Event Notification Methods</span>
                <Badge className="bg-purple-100 text-purple-800 hover:bg-purple-200 hover:text-purple-900 border-purple-200 text-xs font-bold transition-colors cursor-default select-none shadow-none">
                  Admin Configured
                </Badge>
              </CardTitle>
              <CardDescription className="text-xs">
                Select which communication channels (Email, WhatsApp, SMS) will trigger automatically when an event occurs in the store.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100/70 text-slate-600 uppercase font-bold text-[11px] tracking-wider border-b">
                    <tr>
                      <th className="py-3 px-4">Event Trigger</th>
                      <th className="py-3 px-4 text-center">Customer Email</th>
                      <th className="py-3 px-4 text-center">Customer WhatsApp</th>
                      <th className="py-3 px-4 text-center">Customer SMS</th>
                      <th className="py-3 px-4 text-center">Admin Email Alert</th>
                      <th className="py-3 px-4 text-center">Admin WhatsApp Alert</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {EVENT_DEFINITIONS.map((evt) => {
                      const EvtIcon = evt.icon;
                      const eventSettings = (settings.events as any)[evt.key] || {
                        customerEmail: false,
                        customerWhatsApp: false,
                        customerSMS: false,
                        adminEmail: false,
                        adminWhatsApp: false,
                      };

                      return (
                        <tr key={evt.key} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40">
                          <td className="py-3.5 px-4">
                            <div className="flex items-start gap-2.5">
                              <div className="mt-0.5 p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
                                <EvtIcon className="h-4 w-4" />
                              </div>
                              <div className="space-y-0.5 min-w-0">
                                <p className="font-extrabold text-slate-900 dark:text-slate-100 text-xs sm:text-sm">{evt.label}</p>
                                <p className="text-[11px] text-muted-foreground">{evt.description}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <Switch
                              checked={Boolean(eventSettings.customerEmail)}
                              onCheckedChange={(val) => setSettings({
                                ...settings,
                                events: {
                                  ...settings.events,
                                  [evt.key]: { ...eventSettings, customerEmail: val }
                                }
                              })}
                            />
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <Switch
                              checked={Boolean(eventSettings.customerWhatsApp)}
                              onCheckedChange={(val) => setSettings({
                                ...settings,
                                events: {
                                  ...settings.events,
                                  [evt.key]: { ...eventSettings, customerWhatsApp: val }
                                }
                              })}
                            />
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <Switch
                              checked={Boolean(eventSettings.customerSMS)}
                              onCheckedChange={(val) => setSettings({
                                ...settings,
                                events: {
                                  ...settings.events,
                                  [evt.key]: { ...eventSettings, customerSMS: val }
                                }
                              })}
                            />
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <Switch
                              checked={Boolean(eventSettings.adminEmail)}
                              onCheckedChange={(val) => setSettings({
                                ...settings,
                                events: {
                                  ...settings.events,
                                  [evt.key]: { ...eventSettings, adminEmail: val }
                                }
                              })}
                            />
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <Switch
                              checked={Boolean(eventSettings.adminWhatsApp)}
                              onCheckedChange={(val) => setSettings({
                                ...settings,
                                events: {
                                  ...settings.events,
                                  [evt.key]: { ...eventSettings, adminWhatsApp: val }
                                }
                              })}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Admin Notification Destinations */}
          <Card className="rounded-2xl border-slate-200/80 shadow-2xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-purple-600" />
                Store Admin Alert Recipients
              </CardTitle>
              <CardDescription className="text-xs">
                Where should instant alerts for new sales and cancellations be delivered?
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Admin Email for Order Alerts</Label>
                <Input
                  value={settings.events.adminEmailRecipient}
                  onChange={(e) => setSettings({
                    ...settings,
                    events: { ...settings.events, adminEmailRecipient: e.target.value }
                  })}
                  className="h-10 text-xs rounded-xl"
                  placeholder="orders@motionview.com.bd"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Admin WhatsApp Number for Instant Alerts</Label>
                <Input
                  value={settings.events.adminWhatsAppRecipient}
                  onChange={(e) => setSettings({
                    ...settings,
                    events: { ...settings.events, adminWhatsAppRecipient: e.target.value }
                  })}
                  className="h-10 text-xs rounded-xl"
                  placeholder="+8801851046320"
                />
              </div>
            </CardContent>
          </Card>

          {/* NOTIFICATION TEMPLATES EDITOR (Emails, WhatsApp & SMS) */}
          <Card className="rounded-2xl border-slate-200/80 shadow-sm overflow-hidden">
            <CardHeader className="bg-slate-50/70 dark:bg-slate-900/50 border-b pb-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <CardTitle className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <MessageSquare className="h-5 w-5 text-purple-600" />
                    Notification Message Templates (Email, WhatsApp, SMS)
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Customize the message templates dispatched to customers and staff across Email, WhatsApp, and SMS for all eCommerce events.
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleResetCurrentEventTemplates}
                    className="h-8 text-xs font-semibold gap-1.5 rounded-lg"
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-muted-foreground" />
                    Reset This Event
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 space-y-6">
              {/* Event Selector Horizontal Pills */}
              <div className="space-y-2">
                <Label className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                  Select eCommerce Event:
                </Label>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
                  {EVENT_DEFINITIONS.map((evt) => {
                    const EvtIcon = evt.icon;
                    const isSelected = selectedTemplateEvent === evt.key;
                    return (
                      <button
                        key={evt.key}
                        type="button"
                        onClick={() => setSelectedTemplateEvent(evt.key)}
                        className={`flex flex-col items-center justify-center p-3 rounded-xl border text-xs font-bold transition-all duration-200 text-center gap-1.5 cursor-pointer select-none ${
                          isSelected
                            ? 'bg-purple-600 text-white border-purple-600 shadow-sm shadow-purple-600/30 ring-2 ring-purple-600/20'
                            : 'bg-card text-foreground hover:bg-slate-100 dark:hover:bg-slate-800 border-border/80'
                        }`}
                      >
                        <EvtIcon className={`h-4 w-4 ${isSelected ? 'text-white' : 'text-purple-600'}`} />
                        <span className="truncate w-full">{evt.badgeLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Event Banner */}
              <div className="p-3.5 rounded-xl bg-purple-50/70 dark:bg-purple-950/20 border border-purple-100 dark:border-purple-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="p-2 rounded-lg bg-purple-600 text-white shadow-2xs">
                    {React.createElement(activeEventDef.icon, { className: 'h-4 w-4' })}
                  </span>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {activeEventDef.label} Template
                    </h4>
                    <p className="text-xs text-muted-foreground">{activeEventDef.description}</p>
                  </div>
                </div>
                <Badge variant="outline" className="text-[11px] font-mono border-purple-300 dark:border-purple-800 text-purple-700 dark:text-purple-300 w-fit">
                  Event: {activeEventDef.key}
                </Badge>
              </div>

              {/* Channel Selector Tabs (Email, WhatsApp, SMS) */}
              <Tabs 
                value={selectedTemplateChannel} 
                onValueChange={(val) => setSelectedTemplateChannel(val as 'email' | 'whatsapp' | 'sms')}
                className="space-y-5"
              >
                <TabsList className="grid grid-cols-3 w-full max-w-md h-10 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl">
                  <TabsTrigger 
                    value="email" 
                    className="text-xs font-bold gap-1.5 rounded-lg data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:text-purple-600 data-[state=active]:shadow-2xs"
                  >
                    <Mail className="h-3.5 w-3.5" /> Email
                  </TabsTrigger>
                  <TabsTrigger 
                    value="whatsapp" 
                    className="text-xs font-bold gap-1.5 rounded-lg data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:text-emerald-600 data-[state=active]:shadow-2xs"
                  >
                    <MessageSquare className="h-3.5 w-3.5" /> WhatsApp
                  </TabsTrigger>
                  <TabsTrigger 
                    value="sms" 
                    className="text-xs font-bold gap-1.5 rounded-lg data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:text-blue-600 data-[state=active]:shadow-2xs"
                  >
                    <Smartphone className="h-3.5 w-3.5" /> SMS
                  </TabsTrigger>
                </TabsList>

                {/* 2-Column Editor + Live Preview Layout */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Left Column: Form Inputs & Variables */}
                  <div className="lg:col-span-7 space-y-4">
                    {/* Variable Insert Helper Badges */}
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold flex items-center gap-1.5 text-purple-700 dark:text-purple-400">
                          <Sparkles className="h-3.5 w-3.5" /> Dynamic Variable Tags
                        </span>
                        <span className="text-[11px] text-muted-foreground">Click tag to append to message</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {AVAILABLE_TEMPLATE_TAGS.map(({ tag, description }) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => handleInsertTag(tag, 'body')}
                            title={description}
                            className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-purple-400 hover:text-purple-600 dark:hover:text-purple-300 transition-colors cursor-pointer shadow-2xs"
                          >
                            +{tag}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* CHANNEL 1: EMAIL */}
                    {selectedTemplateChannel === 'email' && (
                      <div className="space-y-4">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <Label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                              Email Subject Line
                            </Label>
                            <button
                              type="button"
                              onClick={() => handleInsertTag('{orderNumber}', 'subject')}
                              className="text-[11px] text-purple-600 hover:underline font-mono"
                            >
                              + &#123;orderNumber&#125;
                            </button>
                          </div>
                          <Input
                            value={activeEventTemplates.email.subject || ''}
                            onChange={(e) => updateTemplate('email', 'subject', e.target.value)}
                            placeholder="e.g. Order Confirmed: #{orderNumber} - {storeName}"
                            className="font-mono text-xs rounded-xl h-10"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <Label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                              Email Body Content
                            </Label>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleInsertTag(
                                    selectedTemplateEvent === 'wishlistReminder'
                                      ? '\n[button:View My Wishlist|{wishlistUrl}]'
                                      : '\n[button:Complete Checkout Now|{checkoutUrl}]',
                                    'body'
                                  )
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-purple-600/10 text-purple-700 dark:text-purple-300 border border-purple-500/25 hover:bg-purple-600/20 transition-colors"
                              >
                                <Link2 className="h-3 w-3" /> + Insert Button Link
                              </button>
                              <button
                                type="button"
                                onClick={() => handleInsertTag('{discountCode5}', 'body')}
                                className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 hover:bg-emerald-500/20 transition-colors"
                              >
                                + 5% Code
                              </button>
                              <button
                                type="button"
                                onClick={() => handleInsertTag('{discountCode10}', 'body')}
                                className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25 hover:bg-rose-500/20 transition-colors"
                              >
                                + 10% Code
                              </button>
                            </div>
                          </div>
                          <Textarea
                            value={activeEventTemplates.email.body || ''}
                            onChange={(e) => updateTemplate('email', 'body', e.target.value)}
                            rows={8}
                            className="font-mono text-xs rounded-xl leading-relaxed"
                            placeholder="Email message content with {variables} and [button:Label|{checkoutUrl}]..."
                          />
                          <p className="text-[11px] text-muted-foreground">
                            Use <code className="font-mono">[button:Label|{`{checkoutUrl}`}]</code> for clickable CTA hyperlink buttons, or auto-coupon variables <code className="font-mono">{`{discountCode5}`}</code> / <code className="font-mono">{`{discountCode10}`}</code>.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* CHANNEL 2: WHATSAPP */}
                    {selectedTemplateChannel === 'whatsapp' && (
                      <div className="space-y-4">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <Label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                              WhatsApp Message Text
                            </Label>
                            <span className="text-[11px] text-muted-foreground">
                              Formatting: *bold*, _italic_, ~strike~
                            </span>
                          </div>
                          <Textarea
                            value={activeEventTemplates.whatsapp.body || ''}
                            onChange={(e) => updateTemplate('whatsapp', 'body', e.target.value)}
                            rows={10}
                            className="font-mono text-xs rounded-xl leading-relaxed"
                            placeholder="WhatsApp message body with {variables}..."
                          />
                          <p className="text-[11px] text-muted-foreground">
                            Dispatched via configured WhatsApp Gateway (BipSMS, WhatsApp Cloud API, or Twilio).
                          </p>
                        </div>
                      </div>
                    )}

                    {/* CHANNEL 3: SMS */}
                    {selectedTemplateChannel === 'sms' && (
                      <div className="space-y-4">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <Label className="text-xs font-bold text-slate-800 dark:text-slate-200">
                              SMS Message Text
                            </Label>
                            <Badge variant="outline" className="text-[11px] font-mono text-purple-700 dark:text-purple-300">
                              {smsCharCount} chars • {smsParts} SMS part{smsParts > 1 ? 's' : ''}
                            </Badge>
                          </div>
                          <Textarea
                            value={activeEventTemplates.sms.body || ''}
                            onChange={(e) => updateTemplate('sms', 'body', e.target.value)}
                            rows={5}
                            className="font-mono text-xs rounded-xl leading-relaxed"
                            placeholder="SMS short text with {variables}..."
                          />
                          <p className="text-[11px] text-muted-foreground">
                            Standard single SMS limit is 160 GSM characters. Messages longer than 160 characters will split into concatenated SMS parts.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Right Column: Live Simulated Preview */}
                  <div className="lg:col-span-5 space-y-3">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                      <span className="flex items-center gap-1.5">
                        <Eye className="h-4 w-4 text-purple-600" />
                        Live Output Preview ({selectedTemplateChannel.toUpperCase()})
                      </span>
                      <Badge variant="secondary" className="text-[10px] uppercase font-bold tracking-wider">
                        Sample Data
                      </Badge>
                    </div>

                    {/* Simulated Email Preview */}
                    {selectedTemplateChannel === 'email' && (
                      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden text-xs">
                        {/* Fake email client subject bar */}
                        <div className="p-3 bg-slate-100 dark:bg-slate-800/80 border-b space-y-1">
                          <p className="font-semibold text-slate-900 dark:text-white truncate">
                            <span className="text-muted-foreground font-normal">Subject: </span>
                            {renderTemplate(activeEventTemplates.email.subject, sampleVars)}
                          </p>
                          <p className="text-[11px] text-muted-foreground truncate">
                            From: {settings.smtp.fromName || generalSettings.storeName || 'Online Store'} &lt;{settings.smtp.fromEmail || generalSettings.email || 'orders@motionview.com.bd'}&gt;
                          </p>
                        </div>

                        {/* Branded email mockup */}
                        <div className="p-4 space-y-4">
                          {/* Email Header Banner */}
                          <div className={cn(
                            "rounded-xl p-4 text-center text-white",
                            selectedTemplateEvent === 'lowStock'
                              ? "bg-gradient-to-r from-rose-600 via-amber-600 to-rose-700"
                              : "bg-gradient-to-r from-purple-600 to-indigo-600"
                          )}>
                            {sampleVars.storeLogo && (
                              <img
                                src={sampleVars.storeLogo}
                                alt={sampleVars.storeName}
                                className="mx-auto mb-2 max-h-9 max-w-[150px] rounded-lg bg-white/95 px-2.5 py-1 object-contain shadow-xs"
                              />
                            )}
                            <h5 className="font-extrabold text-base tracking-tight">{sampleVars.storeName}</h5>
                            <p className="text-[11px] opacity-90 mt-0.5">
                              {selectedTemplateEvent === 'newAccount'
                                ? 'Welcome & Account Confirmation'
                                : selectedTemplateEvent === 'passwordReset'
                                ? 'Account Security Alert'
                                : selectedTemplateEvent === 'lowStock'
                                ? 'Automated Low Stock Inventory Warning'
                                : selectedTemplateEvent === 'abandonedCart'
                                ? 'Cart Recovery & Exclusive Offer'
                                : selectedTemplateEvent === 'wishlistReminder'
                                ? 'Wishlist Reminder & Special Offer'
                                : 'Official Order Notification'}
                            </p>
                          </div>

                          <div className="space-y-2.5 text-slate-700 dark:text-slate-300 leading-relaxed">
                            {parseEmailButtonsAndText(
                              renderTemplate(activeEventTemplates.email.body, {
                                ...sampleVars,
                                itemsList: EMAIL_ITEMS_PLACEHOLDER,
                              })
                            ).lines.map((entry, idx) =>
                              entry.type === 'button' ? (
                                <div key={idx} className="text-center py-1">
                                  <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-purple-600 text-white font-bold text-xs shadow-xs">
                                    {entry.button.label}
                                    <ExternalLink className="h-3 w-3" />
                                  </span>
                                </div>
                              ) : entry.type === 'items_list' ? (
                                <div key={idx} className="py-2 space-y-3 text-center">
                                  {sampleEmailItems.map((item, itemIdx) => (
                                    <div key={itemIdx} className="flex flex-col items-center gap-1.5">
                                      {item.image && (
                                        <img
                                          src={item.image}
                                          alt={item.name}
                                          className="h-20 w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-white object-contain p-1 shadow-xs"
                                        />
                                      )}
                                      <p className="text-xs text-slate-900 dark:text-white">
                                        {itemIdx + 1}. <strong className="font-bold">{item.name}</strong> x {item.quantity}
                                      </p>
                                    </div>
                                  ))}
                                </div>
                              ) : selectedTemplateEvent === 'abandonedCart' || selectedTemplateEvent === 'wishlistReminder' ? (
                            <div key={idx} className="p-3 rounded-xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200/70 dark:border-purple-900/50 space-y-1.5">
                              <div className="flex justify-between text-[11px]">
                                <span className="text-muted-foreground">Items Count:</span>
                                <span className="font-bold text-slate-900 dark:text-white">{sampleVars.cartItemsCount} Item(s)</span>
                              </div>
                              <div className="flex justify-between text-[11px]">
                                <span className="text-muted-foreground">Cart Value:</span>
                                <span className="font-extrabold text-purple-600 dark:text-purple-400">{sampleVars.cartTotal}</span>
                              </div>
                              <div className="flex justify-between text-[11px]">
                                <span className="text-muted-foreground">Auto Coupon Offer:</span>
                                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                  {selectedTemplateEvent === 'wishlistReminder' ? `${sampleVars.discountCode10} (10% OFF)` : `${sampleVars.discountCode5} (5% OFF)`}
                                </span>
                              </div>
                            </div>
                          ) : (
                                <p key={idx} className="whitespace-pre-line">
                                  {entry.text}
                                </p>
                              )
                            )}
                          </div>

                          {/* Sample summary table */}
                          {['orderPlaced', 'orderPending', 'orderProcessing', 'orderShipped', 'orderDelivered', 'orderCancelled'].includes(selectedTemplateEvent) ? (
                            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700/60 space-y-1.5">
                              <div className="flex justify-between text-[11px]">
                                <span className="text-muted-foreground">Order:</span>
                                <span className="font-bold text-slate-900 dark:text-white">#{sampleVars.orderNumber}</span>
                              </div>
                              <div className="flex justify-between text-[11px]">
                                <span className="text-muted-foreground">Payment:</span>
                                <span className="font-bold text-slate-900 dark:text-white">{sampleVars.paymentMethod}</span>
                              </div>
                              <div className="flex justify-between text-[11px]">
                                <span className="text-muted-foreground">Total:</span>
                                <span className="font-extrabold text-purple-600 dark:text-purple-400">{sampleVars.totalAmount}</span>
                              </div>
                            </div>
                          ) : selectedTemplateEvent === 'newAccount' ? (
                            <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60 space-y-1.5">
                              <div className="flex justify-between text-[11px]">
                                <span className="text-muted-foreground">Account Holder:</span>
                                <span className="font-bold text-slate-900 dark:text-white">{sampleVars.customerName}</span>
                              </div>
                              <div className="flex justify-between text-[11px]">
                                <span className="text-muted-foreground">Registered Email:</span>
                                <span className="font-bold text-slate-900 dark:text-white">{sampleVars.customerEmail}</span>
                              </div>
                              <div className="flex justify-between text-[11px]">
                                <span className="text-muted-foreground">Membership Status:</span>
                                <span className="font-extrabold text-emerald-600 dark:text-emerald-400">Active Member</span>
                              </div>
                            </div>
                          ) : selectedTemplateEvent === 'lowStock' ? (
                            <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 space-y-1.5">
                              <div className="flex justify-between text-[11px]">
                                <span className="text-muted-foreground">Item:</span>
                                <span className="font-bold text-slate-900 dark:text-white truncate max-w-[200px]">{sampleVars.productName}</span>
                              </div>
                              <div className="flex justify-between text-[11px]">
                                <span className="text-muted-foreground">SKU / Brand:</span>
                                <span className="font-medium text-slate-800 dark:text-slate-200">{sampleVars.productSku} ({sampleVars.productBrand})</span>
                              </div>
                              <div className="flex justify-between text-[11px]">
                                <span className="text-muted-foreground">Stock Left:</span>
                                <span className="font-extrabold text-rose-600 dark:text-rose-400">{sampleVars.remainingStock} Units (Critical Low)</span>
                              </div>
                              <div className="flex justify-between text-[11px]">
                                <span className="text-muted-foreground">Threshold:</span>
                                <span className="font-bold text-slate-700 dark:text-slate-300">{sampleVars.stockThreshold} Units</span>
                              </div>
                            </div>
                          ) : selectedTemplateEvent === 'abandonedCart' || selectedTemplateEvent === 'wishlistReminder' ? (
                            <div className="p-3 rounded-xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200/70 dark:border-purple-900/50 space-y-1.5">
                              <div className="flex justify-between text-[11px]">
                                <span className="text-muted-foreground">Items Count:</span>
                                <span className="font-bold text-slate-900 dark:text-white">{sampleVars.cartItemsCount} Item(s)</span>
                              </div>
                              <div className="flex justify-between text-[11px]">
                                <span className="text-muted-foreground">Cart Value:</span>
                                <span className="font-extrabold text-purple-600 dark:text-purple-400">{sampleVars.cartTotal}</span>
                              </div>
                              <div className="flex justify-between text-[11px]">
                                <span className="text-muted-foreground">Auto Coupon Offer:</span>
                                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                  {selectedTemplateEvent === 'wishlistReminder' ? `${sampleVars.discountCode10} (10% OFF)` : `${sampleVars.discountCode5} (5% OFF)`}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/40 border border-amber-100 dark:border-amber-900/60 space-y-1.5">
                              <div className="flex justify-between text-[11px]">
                                <span className="text-muted-foreground">Target Email:</span>
                                <span className="font-bold text-slate-900 dark:text-white">{sampleVars.customerEmail}</span>
                              </div>
                              <div className="flex justify-between text-[11px]">
                                <span className="text-muted-foreground">Link Validity:</span>
                                <span className="font-extrabold text-amber-600 dark:text-amber-400">{sampleVars.expiryTime}</span>
                              </div>
                              <div className="flex justify-between text-[11px]">
                                <span className="text-muted-foreground">Security Action:</span>
                                <span className="font-semibold text-slate-700 dark:text-slate-300">Password Reset Request</span>
                              </div>
                            </div>
                          )}

                          {/* Action button (fallback when no inline [button:Label|Url] macro is used) */}
                          {!/\[button:[^|\]]+\|[^\]]+\]/i.test(activeEventTemplates.email.body || '') && (
                            <div className="text-center pt-1">
                              <span className={cn(
                                "inline-block px-4 py-2 text-white rounded-lg font-bold text-xs shadow-xs",
                                selectedTemplateEvent === 'lowStock' ? "bg-rose-600 hover:bg-rose-700" : "bg-purple-600"
                              )}>
                                {selectedTemplateEvent === 'passwordReset'
                                  ? 'Reset Password Now'
                                  : selectedTemplateEvent === 'newAccount'
                                  ? 'Go to My Dashboard'
                                  : selectedTemplateEvent === 'lowStock'
                                  ? 'Restock in Inventory'
                                  : selectedTemplateEvent === 'abandonedCart'
                                  ? 'Complete Checkout Now'
                                  : selectedTemplateEvent === 'wishlistReminder'
                                  ? 'View My Wishlist'
                                  : 'Track Order Live'}
                              </span>
                            </div>
                          )}

                          <div className="text-center text-[10px] text-muted-foreground border-t pt-3 space-y-1">
                            {sampleVars.storeLogo && (
                              <img
                                src={sampleVars.storeLogo}
                                alt={sampleVars.storeName}
                                className="mx-auto mb-1.5 max-h-8 max-w-[140px] object-contain"
                              />
                            )}
                            <div>{sampleVars.storeName} - Helpline: {sampleVars.storePhone}</div>
                            <div>Support: {sampleVars.storeEmail}</div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Simulated WhatsApp Preview */}
                    {selectedTemplateChannel === 'whatsapp' && (
                      <div className="rounded-2xl border border-slate-300 dark:border-slate-800 bg-[#efeae2] dark:bg-[#0b141a] shadow-xs overflow-hidden text-xs">
                        {/* WhatsApp Header */}
                        <div className="bg-[#075e54] text-white p-3 flex items-center gap-2.5">
                          <div className="h-7 w-7 rounded-full bg-white text-[#075e54] flex items-center justify-center font-bold text-xs">
                            eV
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-xs leading-none truncate">{sampleVars.storeName}</p>
                            <p className="text-[10px] text-emerald-200 mt-0.5 leading-none">Online • Verified Business</p>
                          </div>
                        </div>

                        {/* Chat Message Bubble */}
                        <div className="p-4 flex flex-col space-y-2">
                          <div className="max-w-[90%] bg-white dark:bg-[#1f2c34] text-slate-900 dark:text-slate-100 p-3 rounded-xl rounded-tl-none shadow-xs space-y-1.5 self-start">
                            <p className="whitespace-pre-line leading-relaxed text-xs">
                              {renderTemplate(activeEventTemplates.whatsapp.body, sampleVars)}
                            </p>
                            <div className="flex items-center justify-end gap-1 text-[10px] text-muted-foreground pt-0.5">
                              <span>10:45 AM</span>
                              <CheckCheck className="h-3 w-3 text-sky-500" />
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Simulated SMS Preview */}
                    {selectedTemplateChannel === 'sms' && (
                      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 shadow-xs overflow-hidden text-xs">
                        {/* Mobile SMS Header */}
                        <div className="p-3 bg-white dark:bg-slate-800/80 border-b flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="h-6 w-6 rounded-full bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 flex items-center justify-center font-bold text-[10px]">
                              SMS
                            </div>
                            <span className="font-bold text-slate-900 dark:text-white text-xs">
                              {settings.sms.senderId || sampleVars.storeName}
                            </span>
                          </div>
                          <Badge variant="outline" className="text-[10px]">Text Message</Badge>
                        </div>

                        {/* SMS Bubble */}
                        <div className="p-4 space-y-2">
                          <div className="max-w-[85%] bg-blue-600 text-white p-3 rounded-2xl rounded-bl-sm shadow-xs space-y-1">
                            <p className="whitespace-pre-line leading-relaxed text-xs">
                              {renderTemplate(activeEventTemplates.sms.body, sampleVars)}
                            </p>
                            <div className="text-right text-[10px] text-blue-100">
                              Delivered
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </Tabs>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: SMTP Email Settings */}
        <TabsContent value="smtp" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <Card className="rounded-2xl border-slate-200/80 shadow-2xs">
                <CardHeader className="pb-4 flex flex-row items-center justify-between">
                  <div className="space-y-1">
                    <CardTitle className="text-sm font-bold flex items-center gap-2">
                      <Mail className="h-4 w-4 text-blue-600" />
                      SMTP Mail Server Configuration
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Send transactional purchase and order emails through your custom SMTP server or Google Workspace.
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={settings.smtp.enabled}
                      onCheckedChange={(val) => setSettings({
                        ...settings,
                        smtp: { ...settings.smtp, enabled: val }
                      })}
                    />
                    <span className="text-xs font-bold text-slate-700">
                      {settings.smtp.enabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2 space-y-1">
                      <Label className="text-xs font-bold">SMTP Host Server</Label>
                      <Input
                        value={settings.smtp.host}
                        onChange={(e) => setSettings({ ...settings, smtp: { ...settings.smtp, host: e.target.value } })}
                        placeholder="smtp.gmail.com or mail.yourdomain.com"
                        className="h-9 text-xs rounded-xl"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-bold">Port</Label>
                      <Input
                        type="number"
                        value={settings.smtp.port}
                        onChange={(e) => setSettings({ ...settings, smtp: { ...settings.smtp, port: Number(e.target.value) } })}
                        className="h-9 text-xs rounded-xl"
                        placeholder="587"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs font-bold">Username / Account</Label>
                      <Input
                        value={settings.smtp.user}
                        onChange={(e) => setSettings({ ...settings, smtp: { ...settings.smtp, user: e.target.value } })}
                        className="h-9 text-xs rounded-xl"
                        placeholder="user@example.com"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-bold">Password / App Key</Label>
                      <Input
                        type="password"
                        value={settings.smtp.pass}
                        onChange={(e) => setSettings({ ...settings, smtp: { ...settings.smtp, pass: e.target.value } })}
                        className="h-9 text-xs rounded-xl"
                        placeholder="••••••••••••"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs font-bold">From Name</Label>
                      <Input
                        value={settings.smtp.fromName}
                        onChange={(e) => setSettings({ ...settings, smtp: { ...settings.smtp, fromName: e.target.value } })}
                        className="h-9 text-xs rounded-xl"
                        placeholder={generalSettings.storeName || "Online Store"}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-bold">From Email Address</Label>
                      <Input
                        value={settings.smtp.fromEmail}
                        onChange={(e) => setSettings({ ...settings, smtp: { ...settings.smtp, fromEmail: e.target.value } })}
                        className="h-9 text-xs rounded-xl"
                        placeholder="orders@motionview.com.bd"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl border bg-slate-50">
                    <div className="space-y-0.5">
                      <p className="text-xs font-bold text-slate-800">SSL / TLS Encryption</p>
                      <p className="text-[11px] text-muted-foreground">Typically true for port 465, false for port 587 (STARTTLS)</p>
                    </div>
                    <Switch
                      checked={settings.smtp.secure}
                      onCheckedChange={(val) => setSettings({ ...settings, smtp: { ...settings.smtp, secure: val } })}
                    />
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Test Email Box */}
            <div className="space-y-4">
              <Card className="rounded-2xl border-slate-200/80 shadow-2xs">
                <CardHeader className="pb-3">
                  <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Send className="h-3.5 w-3.5 text-blue-600" /> Send Test Email
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="space-y-1">
                    <Label className="text-xs font-medium">Recipient Email</Label>
                    <Input
                      type="email"
                      value={testEmail}
                      onChange={(e) => setTestEmail(e.target.value)}
                      placeholder="you@domain.com"
                      className="h-9 text-xs rounded-xl"
                    />
                  </div>
                  <Button
                    type="button"
                    onClick={handleTestSMTP}
                    disabled={isSendingEmailTest}
                    className="w-full h-9 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl"
                  >
                    {isSendingEmailTest ? <RefreshCw className="h-3.5 w-3.5 animate-spin mr-1.5" /> : null}
                    Send Test Email
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        {/* TAB 3: WhatsApp Gateway */}
        <TabsContent value="whatsapp" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <Card className="rounded-2xl border-slate-200/80 shadow-2xs">
                <CardHeader className="pb-4 flex flex-row items-center justify-between">
                  <div className="space-y-1">
                    <CardTitle className="text-sm font-bold flex items-center gap-2">
                      <MessageSquare className="h-4 w-4 text-emerald-600" />
                      WhatsApp Gateway Provider
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Send instant WhatsApp receipts and order status messages to customers and store admins.
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={settings.whatsapp.enabled}
                      onCheckedChange={(val) => setSettings({
                        ...settings,
                        whatsapp: { ...settings.whatsapp, enabled: val }
                      })}
                    />
                    <span className="text-xs font-bold text-slate-700">
                      {settings.whatsapp.enabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 text-xs">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold">WhatsApp Provider Engine</Label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {[
                        { 
                          id: 'bipsms', 
                          name: 'BipSMS WhatsApp Gateway (Recommended)', 
                          defaultUrl: 'https://my.bipsms.com/api/v1/messages/whatsapp',
                          refUrl: 'https://my.bipsms.com/api?section=send-wa-message'
                        },
                        { 
                          id: 'whatsapp_cloud_api', 
                          name: 'Meta Cloud API (Official)', 
                          defaultUrl: 'https://graph.facebook.com/v21.0',
                          refUrl: 'https://developers.facebook.com/docs/whatsapp/cloud-api'
                        },
                        { 
                          id: 'twilio', 
                          name: 'Twilio WhatsApp', 
                          defaultUrl: 'https://api.twilio.com',
                          refUrl: 'https://www.twilio.com/docs/whatsapp'
                        },
                      ].map((prov) => (
                        <button
                          key={prov.id}
                          type="button"
                          onClick={() => setSettings({
                            ...settings,
                            whatsapp: { 
                              ...settings.whatsapp, 
                              provider: prov.id as WhatsAppProvider,
                              apiUrl: prov.defaultUrl
                            }
                          })}
                          className={`p-3 rounded-xl border text-left font-bold text-xs transition-all ${
                            settings.whatsapp.provider === prov.id
                              ? 'border-emerald-600 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-600/20 shadow-xs'
                              : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="leading-tight">{prov.name}</span>
                            {settings.whatsapp.provider === prov.id && (
                              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                            )}
                          </div>
                          <span className="text-[10px] font-normal text-muted-foreground block truncate">
                            {prov.defaultUrl}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {settings.whatsapp.provider === 'bipsms' && (
                    <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/70 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                          BipSMS Android &amp; Cloud WhatsApp Gateway
                        </span>
                        <a 
                          href="https://my.bipsms.com/api?section=send-wa-message" 
                          target="_blank" 
                          rel="noreferrer"
                          className="text-[11px] font-semibold text-emerald-800 hover:underline flex items-center gap-1"
                        >
                          API Ref: send-wa-message <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                      <p className="text-[11px] text-emerald-800 leading-relaxed">
                        Uses your BipSMS API key via <code>POST https://my.bipsms.com/api/v1/messages/whatsapp</code>. Turns connected Android devices into real WhatsApp notification senders.
                      </p>
                    </div>
                  )}

                  <div className="space-y-1">
                    <Label className="text-xs font-bold">API Base Endpoint</Label>
                    <Input
                      value={settings.whatsapp.apiUrl}
                      onChange={(e) => setSettings({
                        ...settings,
                        whatsapp: { ...settings.whatsapp, apiUrl: e.target.value }
                      })}
                      className="h-9 text-xs rounded-xl"
                      placeholder="https://my.bipsms.com/api/v1/messages/whatsapp"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs font-bold">Access Token / API Key</Label>
                      <Input
                        type="password"
                        value={settings.whatsapp.apiKey}
                        onChange={(e) => setSettings({
                          ...settings,
                          whatsapp: { ...settings.whatsapp, apiKey: e.target.value }
                        })}
                        className="h-9 text-xs rounded-xl"
                        placeholder="Bearer token from BipSMS dashboard"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-bold">WhatsApp Account ID / Sender ID (Optional)</Label>
                      <Input
                        value={settings.whatsapp.phoneNumberId}
                        onChange={(e) => setSettings({
                          ...settings,
                          whatsapp: { ...settings.whatsapp, phoneNumberId: e.target.value }
                        })}
                        className="h-9 text-xs rounded-xl"
                        placeholder="e.g. wa_account_id or phone ID"
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Test WhatsApp Box */}
            <div className="space-y-4">
              <Card className="rounded-2xl border-slate-200/80 shadow-2xs">
                <CardHeader className="pb-3">
                  <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Send className="h-3.5 w-3.5 text-emerald-600" /> Send Test WhatsApp
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="space-y-1">
                    <Label className="text-xs font-medium">Target Phone Number</Label>
                    <Input
                      value={testWhatsApp}
                      onChange={(e) => setTestWhatsApp(e.target.value)}
                      placeholder="+8801851046320"
                      className="h-9 text-xs rounded-xl"
                    />
                  </div>
                  <Button
                    type="button"
                    onClick={handleTestWhatsApp}
                    disabled={isSendingWhatsAppTest}
                    className="w-full h-9 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl"
                  >
                    {isSendingWhatsAppTest ? <RefreshCw className="h-3.5 w-3.5 animate-spin mr-1.5" /> : null}
                    Send WhatsApp Alert
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        {/* TAB 4: SMS Gateway */}
        <TabsContent value="sms" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <Card className="rounded-2xl border-slate-200/80 shadow-2xs">
                <CardHeader className="pb-4 flex flex-row items-center justify-between">
                  <div className="space-y-1">
                    <CardTitle className="text-sm font-bold flex items-center gap-2">
                      <Smartphone className="h-4 w-4 text-amber-600" />
                      SMS Gateway Provider
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Send transactional SMS notifications to customers across all 64 districts in Bangladesh.
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={settings.sms.enabled}
                      onCheckedChange={(val) => setSettings({
                        ...settings,
                        sms: { ...settings.sms, enabled: val }
                      })}
                    />
                    <span className="text-xs font-bold text-slate-700">
                      {settings.sms.enabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 text-xs">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold">SMS Provider</Label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {[
                        { 
                          id: 'bipsms', 
                          name: 'BipSMS Gateway (Recommended)', 
                          defaultUrl: 'https://my.bipsms.com/api/v1/messages/sms',
                          refUrl: 'https://my.bipsms.com/api?section=send-sms'
                        },
                        { 
                          id: 'bulksmsbd', 
                          name: 'BulkSMS BD (Dedicated)', 
                          defaultUrl: 'http://bulksmsbd.net/api/smsapi',
                          refUrl: 'https://bulksmsbd.com'
                        },
                        { 
                          id: 'greenweb', 
                          name: 'Greenweb SMS', 
                          defaultUrl: 'http://api.greenweb.com.bd/api.php',
                          refUrl: 'https://greenweb.com.bd'
                        },
                      ].map((prov) => (
                        <button
                          key={prov.id}
                          type="button"
                          onClick={() => setSettings({
                            ...settings,
                            sms: { 
                              ...settings.sms, 
                              provider: prov.id as SMSProvider,
                              apiUrl: prov.defaultUrl
                            }
                          })}
                          className={`p-3 rounded-xl border text-left font-bold text-xs transition-all ${
                            settings.sms.provider === prov.id
                              ? 'border-amber-600 bg-amber-50 text-amber-950 ring-2 ring-amber-600/20 shadow-xs'
                              : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="leading-tight">{prov.name}</span>
                            {settings.sms.provider === prov.id && (
                              <CheckCircle2 className="h-4 w-4 text-amber-600 shrink-0" />
                            )}
                          </div>
                          <span className="text-[10px] font-normal text-muted-foreground block truncate">
                            {prov.defaultUrl}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {settings.sms.provider === 'bipsms' && (
                    <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/70 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-amber-900 flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-amber-700" />
                          BipSMS Nationwide SMS Gateway
                        </span>
                        <a 
                          href="https://my.bipsms.com/api?section=send-sms" 
                          target="_blank" 
                          rel="noreferrer"
                          className="text-[11px] font-semibold text-amber-800 hover:underline flex items-center gap-1"
                        >
                          API Ref: send-sms <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                      <p className="text-[11px] text-amber-800 leading-relaxed">
                        Delivers fast transactional SMS across all Bangladeshi mobile operators using your BipSMS account via <code>POST https://my.bipsms.com/api/v1/messages/sms</code>.
                      </p>
                    </div>
                  )}

                  <div className="space-y-1">
                    <Label className="text-xs font-bold">API Base Endpoint</Label>
                    <Input
                      value={settings.sms.apiUrl}
                      onChange={(e) => setSettings({
                        ...settings,
                        sms: { ...settings.sms, apiUrl: e.target.value }
                      })}
                      className="h-9 text-xs rounded-xl"
                      placeholder="https://my.bipsms.com/api/v1/messages/sms"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs font-bold">SMS API Key / Token</Label>
                      <Input
                        type="password"
                        value={settings.sms.apiKey}
                        onChange={(e) => setSettings({
                          ...settings,
                          sms: { ...settings.sms, apiKey: e.target.value }
                        })}
                        className="h-9 text-xs rounded-xl"
                        placeholder="Your provider secret API key"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-bold">Sender ID / Masking</Label>
                      <Input
                        value={settings.sms.senderId}
                        onChange={(e) => setSettings({
                          ...settings,
                          sms: { ...settings.sms, senderId: e.target.value }
                        })}
                        className="h-9 text-xs rounded-xl"
                        placeholder={`${generalSettings.storeName || 'Online Store'} or 88096...`}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Test SMS Box */}
            <div className="space-y-4">
              <Card className="rounded-2xl border-slate-200/80 shadow-2xs">
                <CardHeader className="pb-3">
                  <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <Send className="h-3.5 w-3.5 text-amber-600" /> Send Test SMS
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="space-y-1">
                    <Label className="text-xs font-medium">Recipient Mobile Number</Label>
                    <Input
                      value={testSMS}
                      onChange={(e) => setTestSMS(e.target.value)}
                      placeholder="01851046320"
                      className="h-9 text-xs rounded-xl"
                    />
                  </div>
                  <Button
                    type="button"
                    onClick={handleTestSMS}
                    disabled={isSendingSMSTest}
                    className="w-full h-9 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-xl"
                  >
                    {isSendingSMSTest ? <RefreshCw className="h-3.5 w-3.5 animate-spin mr-1.5" /> : null}
                    Send Test SMS
                  </Button>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        {/* TAB 5: Dispatch Logs */}
        <TabsContent value="logs" className="space-y-4">
          <Card className="rounded-2xl border-slate-200/80 shadow-2xs overflow-hidden">
            <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle className="text-sm font-bold">Recent Notification Dispatches</CardTitle>
                  <Badge variant="secondary" className="text-xs font-mono">
                    {logs.length} Total
                  </Badge>
                </div>
                <CardDescription className="text-xs mt-0.5">
                  Audit log of automated emails, WhatsApp messages, and SMS alerts sent by the system (50 per page).
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button 
                  type="button" 
                  variant="outline" 
                  size="sm" 
                  onClick={fetchLogs} 
                  disabled={isLoadingLogs}
                  className="h-8 text-xs gap-1.5 rounded-xl border-slate-200"
                >
                  <RefreshCw className={`h-3 w-3 ${isLoadingLogs ? 'animate-spin' : ''}`} /> Refresh
                </Button>
                <Button 
                  type="button" 
                  variant="outline" 
                  size="sm" 
                  onClick={handleClearLogs} 
                  disabled={logs.length === 0 || isClearingLogs}
                  className="h-8 text-xs gap-1.5 rounded-xl border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 hover:border-red-300"
                >
                  <Trash2 className="h-3 w-3" />
                  {isClearingLogs ? 'Purging...' : 'Clear Logs'}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-[10px] border-b">
                    <tr>
                      <th className="py-2.5 px-4">Timestamp</th>
                      <th className="py-2.5 px-4">Event</th>
                      <th className="py-2.5 px-4">Order #</th>
                      <th className="py-2.5 px-4">Recipient</th>
                      <th className="py-2.5 px-4 text-center">Channels</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-slate-400">
                          <History className="h-8 w-8 mx-auto mb-2 text-slate-300" />
                          No dispatched notifications recorded yet.
                        </td>
                      </tr>
                    ) : (
                      logs.slice((currentPage - 1) * logsPerPage, currentPage * logsPerPage).map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/50">
                          <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">
                            {new Date(log.timestamp).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-800">
                            {log.event}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-purple-700">
                            #{log.orderNumber || log.orderId}
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {log.customerEmail || log.customerPhone || 'Admin'}
                          </td>
                          <td className="py-3 px-4 text-center space-x-1">
                            {log.result?.email?.attempted && (
                              <Badge className={`text-[10px] ${log.result.email.success ? 'bg-blue-100 text-blue-800' : 'bg-red-100 text-red-800'}`}>
                                Email
                              </Badge>
                            )}
                            {log.result?.whatsapp?.attempted && (
                              <Badge className={`text-[10px] ${log.result.whatsapp.success ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                                WhatsApp
                              </Badge>
                            )}
                            {log.result?.sms?.attempted && (
                              <Badge className={`text-[10px] ${log.result.sms.success ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'}`}>
                                SMS
                              </Badge>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Controls (50 logs per page) */}
              {logs.length > 0 && (
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between px-4 py-3 border-t border-slate-100 bg-slate-50/40 gap-3 text-xs">
                  <div className="text-slate-500">
                    Showing <strong>{((currentPage - 1) * logsPerPage) + 1}</strong> to <strong>{Math.min(currentPage * logsPerPage, logs.length)}</strong> of <strong>{logs.length}</strong> logs (50 per page)
                  </div>
                  <div className="flex items-center gap-1.5 self-end sm:self-auto">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="h-7 px-2.5 text-xs rounded-lg border-slate-200"
                    >
                      <ChevronLeft className="h-3.5 w-3.5 mr-1" /> Prev
                    </Button>
                    <span className="px-2.5 py-1 text-xs font-semibold bg-white border border-slate-200 rounded-lg text-slate-700">
                      Page {currentPage} of {Math.max(1, Math.ceil(logs.length / logsPerPage))}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage((p) => Math.min(Math.ceil(logs.length / logsPerPage), p + 1))}
                      disabled={currentPage >= Math.ceil(logs.length / logsPerPage)}
                      className="h-7 px-2.5 text-xs rounded-lg border-slate-200"
                    >
                      Next <ChevronRight className="h-3.5 w-3.5 ml-1" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Bottom Draggable AI Automation Flow Builder (Abandoned Carts & Wishlist) */}
      <NotificationAiFlowBuilder
        generalSettings={generalSettings}
        onWorkflowDispatched={fetchLogs}
      />
    </div>
  );
}
