"use client";

import React, { useState, useEffect } from 'react';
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
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  type NotificationSettings, 
  type WhatsAppProvider, 
  type SMSProvider, 
  defaultNotificationSettings 
} from '@/lib/notification-settings';
import { doc, getDoc, setDoc, getDocs, deleteDoc, collection, db } from '@/lib/db';
import { useToast } from '@/hooks/use-toast';

export default function AdminNotificationSettingsPage() {
  const [settings, setSettings] = useState<NotificationSettings>(defaultNotificationSettings);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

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
      const snap = await getDoc(doc(db, 'admin_settings', 'notifications'));
      if (snap.exists()) {
        const data = snap.data();
        setSettings({
          ...defaultNotificationSettings,
          ...data,
          smtp: { ...defaultNotificationSettings.smtp, ...(data.smtp || {}) },
          whatsapp: { ...defaultNotificationSettings.whatsapp, ...(data.whatsapp || {}) },
          sms: { ...defaultNotificationSettings.sms, ...(data.sms || {}) },
          events: { ...defaultNotificationSettings.events, ...(data.events || {}) },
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
        toast({ title: 'SMTP Test Failed', description: data.message || 'Check your SMTP credentials.', variant: 'destructive' });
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
        toast({ title: 'WhatsApp Test Failed', description: data.message || 'Check your API Token / Phone Number ID.', variant: 'destructive' });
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
        toast({ title: 'SMS Test Failed', description: data.message || 'Check your SMS API credentials.', variant: 'destructive' });
      }
    } catch (err) {
      toast({ title: 'Error', description: 'Could not execute SMS test.', variant: 'destructive' });
    } finally {
      setIsSendingSMSTest(false);
    }
  };

  return (
    <div className="container mx-auto p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-5">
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
                    {/* Event 1: New Order Placed */}
                    <tr className="hover:bg-slate-50/60">
                      <td className="py-4 px-4">
                        <div className="space-y-0.5">
                          <p className="font-extrabold text-slate-900 text-sm">Purchase New Product / New Order</p>
                          <p className="text-[11px] text-muted-foreground">When a customer successfully places a new order</p>
                        </div>
                      </td>
                      <td className="py-4 px-4 text-center">
                        <Switch
                          checked={settings.events.orderPlaced.customerEmail}
                          onCheckedChange={(val) => setSettings({
                            ...settings,
                            events: { ...settings.events, orderPlaced: { ...settings.events.orderPlaced, customerEmail: val } }
                          })}
                        />
                      </td>
                      <td className="py-4 px-4 text-center">
                        <Switch
                          checked={settings.events.orderPlaced.customerWhatsApp}
                          onCheckedChange={(val) => setSettings({
                            ...settings,
                            events: { ...settings.events, orderPlaced: { ...settings.events.orderPlaced, customerWhatsApp: val } }
                          })}
                        />
                      </td>
                      <td className="py-4 px-4 text-center">
                        <Switch
                          checked={settings.events.orderPlaced.customerSMS}
                          onCheckedChange={(val) => setSettings({
                            ...settings,
                            events: { ...settings.events, orderPlaced: { ...settings.events.orderPlaced, customerSMS: val } }
                          })}
                        />
                      </td>
                      <td className="py-4 px-4 text-center">
                        <Switch
                          checked={settings.events.orderPlaced.adminEmail}
                          onCheckedChange={(val) => setSettings({
                            ...settings,
                            events: { ...settings.events, orderPlaced: { ...settings.events.orderPlaced, adminEmail: val } }
                          })}
                        />
                      </td>
                      <td className="py-4 px-4 text-center">
                        <Switch
                          checked={settings.events.orderPlaced.adminWhatsApp}
                          onCheckedChange={(val) => setSettings({
                            ...settings,
                            events: { ...settings.events, orderPlaced: { ...settings.events.orderPlaced, adminWhatsApp: val } }
                          })}
                        />
                      </td>
                    </tr>

                    {/* Event 2: Order Shipped */}
                    <tr className="hover:bg-slate-50/60">
                      <td className="py-4 px-4">
                        <div className="space-y-0.5">
                          <p className="font-extrabold text-slate-900 text-sm">Order Shipped / Courier Handover</p>
                          <p className="text-[11px] text-muted-foreground">When status updates to Shipped with tracking code</p>
                        </div>
                      </td>
                      <td className="py-4 px-4 text-center">
                        <Switch
                          checked={settings.events.orderShipped.customerEmail}
                          onCheckedChange={(val) => setSettings({
                            ...settings,
                            events: { ...settings.events, orderShipped: { ...settings.events.orderShipped, customerEmail: val } }
                          })}
                        />
                      </td>
                      <td className="py-4 px-4 text-center">
                        <Switch
                          checked={settings.events.orderShipped.customerWhatsApp}
                          onCheckedChange={(val) => setSettings({
                            ...settings,
                            events: { ...settings.events, orderShipped: { ...settings.events.orderShipped, customerWhatsApp: val } }
                          })}
                        />
                      </td>
                      <td className="py-4 px-4 text-center">
                        <Switch
                          checked={settings.events.orderShipped.customerSMS}
                          onCheckedChange={(val) => setSettings({
                            ...settings,
                            events: { ...settings.events, orderShipped: { ...settings.events.orderShipped, customerSMS: val } }
                          })}
                        />
                      </td>
                      <td className="py-4 px-4 text-center">
                        <span className="text-slate-300">—</span>
                      </td>
                      <td className="py-4 px-4 text-center">
                        <span className="text-slate-300">—</span>
                      </td>
                    </tr>

                    {/* Event 3: Order Delivered */}
                    <tr className="hover:bg-slate-50/60">
                      <td className="py-4 px-4">
                        <div className="space-y-0.5">
                          <p className="font-extrabold text-slate-900 text-sm">Order Delivered</p>
                          <p className="text-[11px] text-muted-foreground">Confirmation when customer receives their parcel</p>
                        </div>
                      </td>
                      <td className="py-4 px-4 text-center">
                        <Switch
                          checked={settings.events.orderDelivered.customerEmail}
                          onCheckedChange={(val) => setSettings({
                            ...settings,
                            events: { ...settings.events, orderDelivered: { ...settings.events.orderDelivered, customerEmail: val } }
                          })}
                        />
                      </td>
                      <td className="py-4 px-4 text-center">
                        <Switch
                          checked={settings.events.orderDelivered.customerWhatsApp}
                          onCheckedChange={(val) => setSettings({
                            ...settings,
                            events: { ...settings.events, orderDelivered: { ...settings.events.orderDelivered, customerWhatsApp: val } }
                          })}
                        />
                      </td>
                      <td className="py-4 px-4 text-center">
                        <Switch
                          checked={settings.events.orderDelivered.customerSMS}
                          onCheckedChange={(val) => setSettings({
                            ...settings,
                            events: { ...settings.events, orderDelivered: { ...settings.events.orderDelivered, customerSMS: val } }
                          })}
                        />
                      </td>
                      <td className="py-4 px-4 text-center">
                        <span className="text-slate-300">—</span>
                      </td>
                      <td className="py-4 px-4 text-center">
                        <span className="text-slate-300">—</span>
                      </td>
                    </tr>

                    {/* Event 4: Order Cancelled */}
                    <tr className="hover:bg-slate-50/60">
                      <td className="py-4 px-4">
                        <div className="space-y-0.5">
                          <p className="font-extrabold text-slate-900 text-sm">Cancel Order</p>
                          <p className="text-[11px] text-muted-foreground">When an order is cancelled by admin or customer</p>
                        </div>
                      </td>
                      <td className="py-4 px-4 text-center">
                        <Switch
                          checked={settings.events.orderCancelled.customerEmail}
                          onCheckedChange={(val) => setSettings({
                            ...settings,
                            events: { ...settings.events, orderCancelled: { ...settings.events.orderCancelled, customerEmail: val } }
                          })}
                        />
                      </td>
                      <td className="py-4 px-4 text-center">
                        <Switch
                          checked={settings.events.orderCancelled.customerWhatsApp}
                          onCheckedChange={(val) => setSettings({
                            ...settings,
                            events: { ...settings.events, orderCancelled: { ...settings.events.orderCancelled, customerWhatsApp: val } }
                          })}
                        />
                      </td>
                      <td className="py-4 px-4 text-center">
                        <Switch
                          checked={settings.events.orderCancelled.customerSMS}
                          onCheckedChange={(val) => setSettings({
                            ...settings,
                            events: { ...settings.events, orderCancelled: { ...settings.events.orderCancelled, customerSMS: val } }
                          })}
                        />
                      </td>
                      <td className="py-4 px-4 text-center">
                        <Switch
                          checked={settings.events.orderCancelled.adminEmail}
                          onCheckedChange={(val) => setSettings({
                            ...settings,
                            events: { ...settings.events, orderCancelled: { ...settings.events.orderCancelled, adminEmail: val } }
                          })}
                        />
                      </td>
                      <td className="py-4 px-4 text-center">
                        <Switch
                          checked={settings.events.orderCancelled.adminWhatsApp}
                          onCheckedChange={(val) => setSettings({
                            ...settings,
                            events: { ...settings.events, orderCancelled: { ...settings.events.orderCancelled, adminWhatsApp: val } }
                          })}
                        />
                      </td>
                    </tr>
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
                        placeholder="eMotionView Store"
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
                        placeholder="eMotionView or 88096..."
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
    </div>
  );
}
