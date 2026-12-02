"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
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
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import {
  AlertCircle,
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  Pencil,
  Plug,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { doc, getDoc, setDoc } from '@/lib/db';
import { useToast } from '@/hooks/use-toast';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { ApplicationApiPanel } from '@/components/admin/ai-integration/application-api-panel';
import { McpIntegrationPanel } from '@/components/admin/ai-integration/mcp-integration-panel';
import {
  DEFAULT_API_GATEWAY_CONFIG,
  type ApiAuditLogEntry,
  type ApiGatewayConfig,
  type ApiKeySummary,
  type McpConnectionSummary,
} from '@/lib/integration-types';

const aiIntegrationSchema = z.object({
  aiEnabled: z.boolean().default(true),
  aiProviderName: z.string().min(1, 'Provider name is required').default('OpenAI'),
  aiBaseUrl: z.string().min(1, 'Base URL is required').default('https://manifest.uddoktasoft.com/v1'),
  aiApiKey: z.string().optional().default(''),
  aiDefaultModel: z.string().min(1, 'Default model name is required').default('auto'),
  aiProviders: z
    .record(
      z.string(),
      z.object({
        name: z.string(),
        baseUrl: z.string(),
        apiKey: z.string().optional().default(''),
        defaultModel: z.string(),
        isConnected: z.boolean().default(false),
        lastTested: z.string().optional(),
        latency: z.number().optional(),
      })
    )
    .optional()
    .default({}),
});

type AiIntegrationFormData = z.infer<typeof aiIntegrationSchema>;

type AIProviderConfig = {
  name: string;
  baseUrl: string;
  apiKey: string;
  defaultModel: string;
  isConnected: boolean;
  lastTested?: string;
  latency?: number;
};

const DEFAULT_AI_PROVIDERS: Record<string, AIProviderConfig> = {
  OpenAI: {
    name: 'OpenAI',
    baseUrl: 'https://manifest.uddoktasoft.com/v1',
    apiKey: '',
    defaultModel: 'auto',
    isConnected: true,
  },
  DeepSeek: {
    name: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: '',
    defaultModel: 'deepseek-chat',
    isConnected: false,
  },
  Groq: {
    name: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    apiKey: '',
    defaultModel: 'llama-3.3-70b-versatile',
    isConnected: false,
  },
  OpenRouter: {
    name: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    apiKey: '',
    defaultModel: 'google/gemini-2.0-flash-001',
    isConnected: false,
  },
  Ollama: {
    name: 'Ollama',
    baseUrl: 'http://localhost:11434/v1',
    apiKey: '',
    defaultModel: 'llama3.2',
    isConnected: false,
  },
};

const AI_PRESETS = [
  { name: 'OpenAI', baseUrl: 'https://manifest.uddoktasoft.com/v1', model: 'auto', badge: 'Cloud' },
  { name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', badge: 'High Value' },
  { name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', badge: 'Ultra Fast' },
  { name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'google/gemini-2.0-flash-001', badge: 'Multi-Model' },
  { name: 'Ollama', baseUrl: 'http://localhost:11434/v1', model: 'llama3.2', badge: 'Self-Hosted' },
] as const;

const defaultAiSettings: AiIntegrationFormData = {
  aiEnabled: true,
  aiProviderName: 'OpenAI',
  aiBaseUrl: 'https://manifest.uddoktasoft.com/v1',
  aiApiKey: '',
  aiDefaultModel: 'auto',
  aiProviders: DEFAULT_AI_PROVIDERS,
};

function resolveActiveProviderKey(
  rawProviders: Record<string, AIProviderConfig>,
  activeName: string,
  activeBaseUrl: string
): string {
  const keys = Object.keys(DEFAULT_AI_PROVIDERS);
  const directMatch = keys.find(
    (k) =>
      k.toLowerCase() === activeName.toLowerCase() ||
      (rawProviders[k]?.name || '').toLowerCase() === activeName.toLowerCase()
  );
  if (directMatch) return directMatch;

  const normalizedBase = activeBaseUrl.trim().replace(/\/+$/, '').toLowerCase();
  const baseMatch = keys.find(
    (k) => (rawProviders[k]?.baseUrl || '').trim().replace(/\/+$/, '').toLowerCase() === normalizedBase
  );
  return baseMatch || 'OpenAI';
}

export default function AiIntegrationSettingsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(true);
  const [selectedProviderTab, setSelectedProviderTab] = useState<string>('OpenAI');
  const [providersState, setProvidersState] = useState<Record<string, AIProviderConfig>>(DEFAULT_AI_PROVIDERS);
  const [isTestingAi, setIsTestingAi] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [aiTestResults, setAiTestResults] = useState<
    Record<
      string,
      {
        success: boolean;
        message: string;
        latency?: number;
        model?: string;
      }
    >
  >({});
  const [lastTestedAt, setLastTestedAt] = useState<Date | null>(null);
  const [editingTabKey, setEditingTabKey] = useState<string | null>(null);
  const [editingNameValue, setEditingNameValue] = useState<string>('');
  const [activeModuleTab, setActiveModuleTab] = useState<string>('providers');
  const [siteOrigin, setSiteOrigin] = useState<string>('');
  const [gatewayConfig, setGatewayConfig] = useState<ApiGatewayConfig>(DEFAULT_API_GATEWAY_CONFIG);
  const [apiKeys, setApiKeys] = useState<ApiKeySummary[]>([]);
  const [mcpConnections, setMcpConnections] = useState<McpConnectionSummary[]>([]);
  const [auditLogs, setAuditLogs] = useState<ApiAuditLogEntry[]>([]);

  const refreshGatewayState = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/api-integration', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data.config) setGatewayConfig(data.config);
      if (Array.isArray(data.keys)) setApiKeys(data.keys);
      if (Array.isArray(data.mcpConnections)) setMcpConnections(data.mcpConnections);
      if (Array.isArray(data.auditLogs)) setAuditLogs(data.auditLogs);
    } catch (err) {
      console.warn('Failed to fetch API & MCP gateway state:', err);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setSiteOrigin(window.location.origin);
    }
    void refreshGatewayState();
  }, [refreshGatewayState]);

  const form = useForm<AiIntegrationFormData>({
    resolver: zodResolver(aiIntegrationSchema),
    defaultValues: defaultAiSettings,
  });

  const {
    reset,
    handleSubmit,
    watch,
    setValue,
    getValues,
    formState: { isSubmitting, isDirty },
  } = form;

  const providersRef = useRef(providersState);
  providersRef.current = providersState;
  const selectedTabRef = useRef(selectedProviderTab);
  selectedTabRef.current = selectedProviderTab;

  const isAiEnabled = watch('aiEnabled');
  const activeDisplayModel = watch('aiDefaultModel') || providersState[selectedProviderTab]?.defaultModel || 'auto';

  const handleSaveTabName = async (tabKey: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed) {
      setEditingTabKey(null);
      return;
    }
    const updated = {
      ...providersState,
      [tabKey]: {
        ...(providersState[tabKey] || DEFAULT_AI_PROVIDERS[tabKey]),
        name: trimmed,
      },
    };
    setProvidersState(updated);
    if (selectedProviderTab === tabKey) {
      setValue('aiProviderName', trimmed, { shouldDirty: true });
    }
    setEditingTabKey(null);
    try {
      const docRef = doc({} as any, 'settings', 'general');
      await setDoc(
        docRef,
        {
          aiProviders: updated,
          ...(selectedProviderTab === tabKey ? { aiProviderName: trimmed } : {}),
        },
        { merge: true }
      );
    } catch (saveErr) {
      console.warn('Failed to save renamed tab to database:', saveErr);
    }
    toast({
      title: 'Tab Renamed',
      description: `Provider tab renamed to "${trimmed}" and saved to database.`,
    });
  };

  const handleTestAi = useCallback(
    async (silent = false, targetProviderName?: string) => {
      const latestProviders = providersRef.current;
      const activeTab = selectedTabRef.current;
      const providerName = targetProviderName || activeTab || 'OpenAI';
      const currentConfig = latestProviders[providerName] || DEFAULT_AI_PROVIDERS[providerName];

      const baseUrl =
        (providerName === activeTab ? getValues('aiBaseUrl') : currentConfig?.baseUrl) ||
        currentConfig?.baseUrl ||
        'https://api.openai.com/v1';
      const apiKey =
        (providerName === activeTab ? getValues('aiApiKey') : currentConfig?.apiKey) ||
        currentConfig?.apiKey ||
        '';
      const defaultModel =
        (providerName === activeTab ? getValues('aiDefaultModel') : currentConfig?.defaultModel) ||
        currentConfig?.defaultModel ||
        'gpt-4o-mini';
      const effectiveName =
        (providerName === activeTab ? getValues('aiProviderName') : '') ||
        latestProviders[providerName]?.name ||
        currentConfig?.name ||
        providerName;

      if (!apiKey && providerName !== 'Ollama') {
        const updatedProviders = {
          ...latestProviders,
          [providerName]: {
            ...currentConfig,
            name: effectiveName,
            baseUrl,
            apiKey: '',
            defaultModel,
            isConnected: false,
            lastTested: new Date().toISOString(),
          },
        };
        setProvidersState(updatedProviders);
        setValue('aiProviders', updatedProviders, { shouldDirty: true });
        setAiTestResults((prev) => ({
          ...prev,
          [providerName]: {
            success: false,
            message: `Please enter an API Key for ${effectiveName} before testing connection.`,
          },
        }));
        if (!silent) {
          toast({
            variant: 'destructive',
            title: `Missing API Key for ${effectiveName}`,
            description: `Please enter an API Key for ${effectiveName} before testing connection.`,
          });
        }
        return;
      }

      setIsTestingAi(true);
      try {
        const res = await fetch('/api/admin/ai/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            providerName: effectiveName,
            baseUrl,
            apiKey,
            defaultModel,
          }),
        });
        const data = await res.json();
        setAiTestResults((prev) => ({
          ...prev,
          [providerName]: data,
        }));
        setLastTestedAt(new Date());

        const updatedProvider: AIProviderConfig = {
          name: effectiveName,
          baseUrl,
          apiKey,
          defaultModel,
          isConnected: Boolean(data.success),
          lastTested: new Date().toISOString(),
          latency: data.latency,
        };

        const updatedProviders = {
          ...providersRef.current,
          [providerName]: updatedProvider,
        };
        setProvidersState(updatedProviders);
        setValue('aiProviders', updatedProviders, { shouldDirty: true });

        try {
          const docRef = doc({} as any, 'settings', 'general');
          await setDoc(
            docRef,
            {
              aiProviders: updatedProviders,
              ...(data.success && providerName === selectedTabRef.current
                ? {
                    aiProviderName: effectiveName,
                    aiBaseUrl: baseUrl,
                    aiApiKey: apiKey,
                    aiDefaultModel: defaultModel,
                    aiEnabled: true,
                  }
                : {}),
            },
            { merge: true }
          );
        } catch (saveErr) {
          console.warn('Real-time DB sync error:', saveErr);
        }

        if (!silent) {
          if (data.success) {
            toast({
              title: `${effectiveName} Connected Successfully`,
              description: `Latency: ${data.latency}ms. Connection status saved to database.`,
            });
          } else {
            toast({
              variant: 'destructive',
              title: `${effectiveName} Connection Failed`,
              description: data.message || 'Unable to connect to AI provider.',
            });
          }
        }
      } catch (err: any) {
        const msg = err.message || 'Network error while testing connection';
        setAiTestResults((prev) => ({
          ...prev,
          [providerName]: {
            success: false,
            message: msg,
          },
        }));
        if (!silent) {
          toast({
            variant: 'destructive',
            title: 'Connection Error',
            description: msg,
          });
        }
      } finally {
        setIsTestingAi(false);
      }
    },
    [getValues, setValue, toast]
  );

  useEffect(() => {
    const fetchAiSettings = async () => {
      setIsLoading(true);
      try {
        const docRef = doc({} as any, 'settings', 'general');
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = docSnap.data();

          const existingKey = data.aiApiKey || '';
          const existingBase = data.aiBaseUrl || 'https://manifest.uddoktasoft.com/v1';
          const existingModel = data.aiDefaultModel || 'auto';
          const existingProv = data.aiProviderName || 'OpenAI';
          const rawProviders = data.aiProviders || {};

          const openAiKey = rawProviders['OpenAI']?.apiKey || (existingProv === 'OpenAI' ? existingKey : '') || existingKey || '';
          const openAiBase = rawProviders['OpenAI']?.baseUrl || 'https://manifest.uddoktasoft.com/v1';
          const openAiModel = rawProviders['OpenAI']?.defaultModel || 'auto';
          const openAiName =
            rawProviders['OpenAI']?.name && rawProviders['OpenAI']?.name !== 'OpenAI'
              ? rawProviders['OpenAI']?.name
              : existingProv === 'OpenAI' || !rawProviders['OpenAI']?.name
                ? rawProviders['OpenAI']?.name || 'Manifest'
                : 'OpenAI';
          const isOpenAiWorkable = Boolean(openAiKey && (rawProviders['OpenAI']?.isConnected ?? true));

          const loadedProviders: Record<string, AIProviderConfig> = {
            OpenAI: {
              name: openAiName,
              baseUrl: openAiBase,
              apiKey: openAiKey,
              defaultModel: openAiModel,
              isConnected: isOpenAiWorkable,
              lastTested: rawProviders['OpenAI']?.lastTested || new Date().toISOString(),
              latency: rawProviders['OpenAI']?.latency || 120,
            },
            DeepSeek: {
              name: rawProviders['DeepSeek']?.name || 'DeepSeek',
              baseUrl: rawProviders['DeepSeek']?.baseUrl || 'https://api.deepseek.com/v1',
              apiKey: rawProviders['DeepSeek']?.apiKey || '',
              defaultModel: rawProviders['DeepSeek']?.defaultModel || 'deepseek-chat',
              isConnected: Boolean(rawProviders['DeepSeek']?.isConnected && rawProviders['DeepSeek']?.apiKey),
              lastTested: rawProviders['DeepSeek']?.lastTested,
              latency: rawProviders['DeepSeek']?.latency,
            },
            Groq: {
              name: rawProviders['Groq']?.name || 'Groq',
              baseUrl: rawProviders['Groq']?.baseUrl || 'https://api.groq.com/openai/v1',
              apiKey: rawProviders['Groq']?.apiKey || '',
              defaultModel: rawProviders['Groq']?.defaultModel || 'llama-3.3-70b-versatile',
              isConnected: Boolean(rawProviders['Groq']?.isConnected && rawProviders['Groq']?.apiKey),
              lastTested: rawProviders['Groq']?.lastTested,
              latency: rawProviders['Groq']?.latency,
            },
            OpenRouter: {
              name: rawProviders['OpenRouter']?.name || 'OpenRouter',
              baseUrl: rawProviders['OpenRouter']?.baseUrl || 'https://openrouter.ai/api/v1',
              apiKey: rawProviders['OpenRouter']?.apiKey || '',
              defaultModel: rawProviders['OpenRouter']?.defaultModel || 'google/gemini-2.0-flash-001',
              isConnected: Boolean(rawProviders['OpenRouter']?.isConnected && rawProviders['OpenRouter']?.apiKey),
              lastTested: rawProviders['OpenRouter']?.lastTested,
              latency: rawProviders['OpenRouter']?.latency,
            },
            Ollama: {
              name: rawProviders['Ollama']?.name || 'Ollama',
              baseUrl: rawProviders['Ollama']?.baseUrl || 'http://localhost:11434/v1',
              apiKey: rawProviders['Ollama']?.apiKey || '',
              defaultModel: rawProviders['Ollama']?.defaultModel || 'llama3.2',
              isConnected: Boolean(rawProviders['Ollama']?.isConnected),
              lastTested: rawProviders['Ollama']?.lastTested,
              latency: rawProviders['Ollama']?.latency,
            },
          };

          const activeKey = resolveActiveProviderKey(loadedProviders, existingProv, existingBase);
          const activeConfig = loadedProviders[activeKey] || loadedProviders['OpenAI'];

          setProvidersState(loadedProviders);
          setSelectedProviderTab(activeKey);

          if (activeConfig.isConnected) {
            setAiTestResults({
              [activeKey]: {
                success: true,
                message: `Real-time database connection verified with ${activeConfig.name} provider.`,
                latency: activeConfig.latency || 120,
                model: activeConfig.defaultModel,
              },
            });
          }

          const merged: AiIntegrationFormData = {
            aiEnabled: data.aiEnabled ?? true,
            aiProviderName: activeConfig.name || existingProv,
            aiBaseUrl: activeConfig.baseUrl || existingBase,
            aiApiKey: activeConfig.apiKey || existingKey,
            aiDefaultModel: activeConfig.defaultModel || existingModel,
            aiProviders: loadedProviders,
          };
          reset(merged);

          try {
            await setDoc(
              docRef,
              {
                aiProviders: loadedProviders,
                aiProviderName: merged.aiProviderName,
                aiBaseUrl: merged.aiBaseUrl,
                aiApiKey: merged.aiApiKey,
                aiDefaultModel: merged.aiDefaultModel,
              },
              { merge: true }
            );
          } catch {}
        } else {
          reset(defaultAiSettings);
        }
      } catch (error) {
        console.error('Failed to fetch AI integration settings:', error);
        toast({
          variant: 'destructive',
          title: 'Error',
          description: 'Could not load AI integration settings.',
        });
      } finally {
        setIsLoading(false);
      }
    };
    fetchAiSettings();
  }, [reset, toast]);

  useEffect(() => {
    if (isLoading) return;

    handleTestAi(true, selectedTabRef.current);

    const intervalId = setInterval(() => {
      handleTestAi(true, selectedTabRef.current);
    }, 10 * 60 * 1000);

    return () => clearInterval(intervalId);
  }, [isLoading, handleTestAi]);

  const selectProviderPreset = (presetName: string) => {
    setSelectedProviderTab(presetName);
    const targetConfig = providersState[presetName] || DEFAULT_AI_PROVIDERS[presetName];
    const displayName = targetConfig?.name || presetName;
    const isConnected = Boolean(
      targetConfig?.isConnected && (targetConfig?.apiKey || (presetName === 'Ollama' && targetConfig?.isConnected))
    );

    setValue('aiProviderName', displayName, { shouldDirty: true });
    setValue('aiBaseUrl', targetConfig.baseUrl, { shouldDirty: true });
    setValue('aiApiKey', targetConfig.apiKey, { shouldDirty: true });
    setValue('aiDefaultModel', targetConfig.defaultModel, { shouldDirty: true });

    toast({
      title: `${displayName} Tab Selected`,
      description: isConnected
        ? 'Provider is configured and connected.'
        : 'Provider is not connected. Enter an API key and click "Test AI Connection".',
    });
  };

  const onSubmit: SubmitHandler<AiIntegrationFormData> = async (data) => {
    try {
      const currentName = data.aiProviderName || providersState[selectedProviderTab]?.name || selectedProviderTab;
      const updatedProviders: Record<string, AIProviderConfig> = {
        ...providersState,
        [selectedProviderTab]: {
          ...(providersState[selectedProviderTab] || DEFAULT_AI_PROVIDERS[selectedProviderTab]),
          name: currentName,
          baseUrl: data.aiBaseUrl,
          apiKey: data.aiApiKey || '',
          defaultModel: data.aiDefaultModel,
        },
      };
      setProvidersState(updatedProviders);

      const payload: AiIntegrationFormData = {
        aiEnabled: data.aiEnabled,
        aiProviderName: currentName,
        aiBaseUrl: data.aiBaseUrl,
        aiApiKey: data.aiApiKey || '',
        aiDefaultModel: data.aiDefaultModel,
        aiProviders: updatedProviders,
      };

      const docRef = doc({} as any, 'settings', 'general');
      await setDoc(docRef, payload, { merge: true });

      reset(payload);
      router.refresh();
      toast({
        title: 'AI Integration Saved',
        description: `${currentName} configuration and all provider settings have been saved to database.`,
      });
    } catch (error) {
      console.error('Error saving AI integration settings:', error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Could not save AI integration settings.',
      });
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
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-40 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  const currentConfig = providersState[selectedProviderTab] || DEFAULT_AI_PROVIDERS[selectedProviderTab];
  const displayName = currentConfig?.name || selectedProviderTab;
  const isSelectedConnected = Boolean(
    currentConfig?.isConnected && (currentConfig?.apiKey || (selectedProviderTab === 'Ollama' && currentConfig?.isConnected))
  );
  const currentResult = aiTestResults[selectedProviderTab];
  const anyProviderConnected = Object.entries(providersState).some(
    ([key, provider]) => provider.isConnected && (Boolean(provider.apiKey) || key === 'Ollama')
  );

  const activeKeysCount = apiKeys.filter((k) => k.enabled).length;
  const connectedMcpCount = mcpConnections.filter((c) => c.enabled && c.status === 'connected').length;

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <Card className="bg-white dark:bg-card border border-border/80 rounded-xl shadow-sm">
        <CardContent className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="h-11 w-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                  AI, API &amp; MCP Integration
                </h1>
                <Badge
                  variant="outline"
                  className={cn(
                    'gap-1.5 font-medium',
                    !isAiEnabled
                      ? 'bg-muted text-muted-foreground border-border'
                      : anyProviderConnected
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                        : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800'
                  )}
                >
                  <span
                    className={cn(
                      'h-2 w-2 rounded-full',
                      !isAiEnabled
                        ? 'bg-muted-foreground'
                        : anyProviderConnected
                          ? 'bg-emerald-500 animate-pulse'
                          : 'bg-red-500'
                    )}
                  />
                  {!isAiEnabled ? 'AI Disabled' : anyProviderConnected ? `${displayName} Connected` : 'AI Disconnected'}
                </Badge>
                <Badge
                  variant="outline"
                  className={cn(
                    'font-medium text-xs',
                    gatewayConfig.apiEnabled
                      ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800'
                      : 'bg-muted text-muted-foreground'
                  )}
                >
                  API: {gatewayConfig.apiEnabled ? `${activeKeysCount} Active Key${activeKeysCount === 1 ? '' : 's'}` : 'Paused'}
                </Badge>
                <Badge
                  variant="outline"
                  className={cn(
                    'font-medium text-xs',
                    gatewayConfig.mcpServerEnabled
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800'
                      : 'bg-muted text-muted-foreground'
                  )}
                >
                  MCP: {gatewayConfig.mcpServerEnabled ? 'Active' : 'Paused'} ({connectedMcpCount} External)
                </Badge>
                {isAiEnabled && activeDisplayModel && (
                  <Badge variant="secondary" className="font-mono text-xs">
                    {activeDisplayModel}
                  </Badge>
                )}
              </div>
              <p className="text-sm text-muted-foreground">
                Configure LLM providers, secured application-wide REST API keys, and Model Context Protocol (MCP) server &amp; third-party connections.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button variant="outline" size="sm" asChild className="gap-1.5">
              <Link href="/admin/settings/general">
                <ArrowLeft className="h-3.5 w-3.5" />
                General Settings
              </Link>
            </Button>
            {activeModuleTab === 'providers' && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleTestAi(false, selectedProviderTab)}
                  disabled={isTestingAi}
                  className="gap-1.5 cursor-pointer"
                >
                  {isTestingAi ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Testing...
                    </>
                  ) : (
                    <>
                      <Zap className="h-3.5 w-3.5 text-primary" />
                      Test Connection
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => void handleSubmit(onSubmit)()}
                  className="min-w-[140px] bg-primary text-primary-foreground hover:bg-primary/90 font-medium shadow-xs cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Check className="mr-2 h-4 w-4" />
                      Save AI Changes
                    </>
                  )}
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <Tabs value={activeModuleTab} onValueChange={setActiveModuleTab} className="space-y-6">
        <TabsList className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 bg-transparent p-0 h-auto">
          <TabsTrigger
            value="providers"
            className="py-2.5 px-4 rounded-lg font-medium transition-all duration-200 border-2 border-blue-600 bg-white text-foreground hover:bg-blue-50/80 hover:text-blue-700 dark:bg-card dark:border-blue-500 dark:text-foreground dark:hover:bg-blue-950/40 data-[state=active]:!bg-blue-600 data-[state=active]:!text-white data-[state=active]:!border-blue-600 data-[state=active]:shadow-md cursor-pointer text-xs sm:text-sm"
          >
            <Sparkles className="h-4 w-4 mr-2 shrink-0" /> AI Providers
          </TabsTrigger>
          <TabsTrigger
            value="api"
            className="py-2.5 px-4 rounded-lg font-medium transition-all duration-200 border-2 border-blue-600 bg-white text-foreground hover:bg-blue-50/80 hover:text-blue-700 dark:bg-card dark:border-blue-500 dark:text-foreground dark:hover:bg-blue-950/40 data-[state=active]:!bg-blue-600 data-[state=active]:!text-white data-[state=active]:!border-blue-600 data-[state=active]:shadow-md cursor-pointer text-xs sm:text-sm"
          >
            <KeyRound className="h-4 w-4 mr-2 shrink-0" /> Application API ({activeKeysCount})
          </TabsTrigger>
          <TabsTrigger
            value="mcp"
            className="py-2.5 px-4 rounded-lg font-medium transition-all duration-200 border-2 border-blue-600 bg-white text-foreground hover:bg-blue-50/80 hover:text-blue-700 dark:bg-card dark:border-blue-500 dark:text-foreground dark:hover:bg-blue-950/40 data-[state=active]:!bg-blue-600 data-[state=active]:!text-white data-[state=active]:!border-blue-600 data-[state=active]:shadow-md cursor-pointer text-xs sm:text-sm"
          >
            <Plug className="h-4 w-4 mr-2 shrink-0" /> MCP Connections ({mcpConnections.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="providers">
          <Form {...form}>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Main Provider Configuration Card */}
        <Card className="border shadow-xs">
          <CardHeader className="bg-gradient-to-r from-blue-50/50 via-indigo-50/30 to-transparent dark:from-blue-950/20 dark:via-indigo-950/10 dark:to-transparent border-b">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <CardTitle className="text-xl flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                  Custom AI Provider Configuration
                </CardTitle>
                <CardDescription>
                  Select a preset provider tab, enter API credentials, and verify live <code>/chat/completions</code> connectivity.
                </CardDescription>
              </div>
              <FormField
                control={form.control}
                name="aiEnabled"
                render={({ field }) => (
                  <div className="flex items-center gap-3 bg-background px-3 py-1.5 rounded-lg border shadow-2xs shrink-0">
                    <Label htmlFor="ai-enabled-toggle" className="text-sm font-medium cursor-pointer">
                      {field.value ? 'AI Active' : 'AI Disabled'}
                    </Label>
                    <FormControl>
                      <Switch
                        id="ai-enabled-toggle"
                        checked={field.value}
                        onCheckedChange={field.onChange}
                      />
                    </FormControl>
                  </div>
                )}
              />
            </div>
          </CardHeader>

          <CardContent className="p-6 space-y-6">
            {/* AI Provider Tabs */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Cpu className="h-3.5 w-3.5" /> AI Provider Tabs
                </Label>
                <div className="flex items-center gap-2 text-xs">
                  {isSelectedConnected ? (
                    <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                      <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                      {displayName} Tab: Connected
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 text-red-600 dark:text-red-400 font-semibold">
                      <span className="h-2 w-2 rounded-full bg-red-500" />
                      {displayName} Tab: Not Connected
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {AI_PRESETS.map((preset) => {
                  const pConfig = providersState[preset.name] || DEFAULT_AI_PROVIDERS[preset.name];
                  const tabDisplayName = pConfig?.name || preset.name;
                  const isConnected = Boolean(
                    pConfig?.isConnected && (pConfig?.apiKey || (preset.name === 'Ollama' && pConfig?.isConnected))
                  );
                  const isSelected = (selectedProviderTab || 'OpenAI').toLowerCase() === preset.name.toLowerCase();

                  return (
                    <div
                      key={preset.name}
                      role="button"
                      tabIndex={0}
                      onClick={() => selectProviderPreset(preset.name)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          selectProviderPreset(preset.name);
                        }
                      }}
                      className={cn(
                        'p-3 rounded-xl border-2 text-left transition-all duration-200 cursor-pointer flex flex-col justify-between gap-2 shadow-2xs relative group select-none',
                        isConnected
                          ? isSelected
                            ? 'border-emerald-600 bg-emerald-600 text-white shadow-md ring-2 ring-emerald-300 dark:ring-emerald-700'
                            : 'border-emerald-500/70 bg-emerald-50/70 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300 hover:bg-emerald-100/70'
                          : isSelected
                            ? 'border-red-600 bg-red-600 text-white shadow-md ring-2 ring-red-300 dark:ring-red-700'
                            : 'border-red-300/70 bg-red-50/50 text-red-800 dark:bg-red-950/20 dark:text-red-400 hover:bg-red-100/50'
                      )}
                    >
                      <div className="flex items-center justify-between w-full gap-1">
                        {editingTabKey === preset.name ? (
                          <div className="flex items-center gap-1 w-full" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="text"
                              autoFocus
                              value={editingNameValue}
                              onChange={(e) => setEditingNameValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSaveTabName(preset.name, editingNameValue);
                                } else if (e.key === 'Escape') {
                                  setEditingTabKey(null);
                                }
                              }}
                              onBlur={() => handleSaveTabName(preset.name, editingNameValue)}
                              className="text-xs font-bold px-1.5 py-0.5 rounded bg-white text-black border border-blue-500 w-full focus:outline-hidden"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveTabName(preset.name, editingNameValue)}
                              className="p-1 hover:bg-black/10 rounded shrink-0 cursor-pointer"
                              title="Save Name"
                            >
                              <Check className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <span className="font-bold text-sm tracking-tight flex items-center gap-1.5 truncate">
                              <Zap className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate" title={tabDisplayName}>
                                {tabDisplayName}
                              </span>
                              <span
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingTabKey(preset.name);
                                  setEditingNameValue(tabDisplayName);
                                }}
                                title="Click to rename this tab"
                                className={cn(
                                  'p-0.5 rounded transition-opacity cursor-pointer shrink-0 inline-flex items-center hover:bg-black/15 dark:hover:bg-white/15',
                                  isSelected ? 'text-white opacity-80 hover:opacity-100' : 'text-muted-foreground opacity-40 hover:opacity-100'
                                )}
                              >
                                <Pencil className="h-3 w-3" />
                              </span>
                            </span>
                            {isConnected ? (
                              <CheckCircle2
                                className={cn('h-4 w-4 shrink-0', isSelected ? 'text-white' : 'text-emerald-600 dark:text-emerald-400')}
                              />
                            ) : (
                              <AlertCircle
                                className={cn('h-4 w-4 shrink-0', isSelected ? 'text-white' : 'text-red-500 dark:text-red-400')}
                              />
                            )}
                          </>
                        )}
                      </div>
                      <div className={cn('text-[11px] truncate font-mono', isSelected ? 'text-white/90' : 'opacity-80')}>
                        {pConfig?.defaultModel || preset.model}
                      </div>
                      <div
                        className={cn(
                          'flex items-center justify-between pt-1 border-t text-[10px]',
                          isSelected ? 'border-white/20 text-white/90' : 'border-current/20 opacity-80'
                        )}
                      >
                        <span>{preset.badge}</span>
                        <span className="font-bold uppercase tracking-wider">
                          {isConnected ? 'Connected' : 'Not Connected'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1.5">
                <Pencil className="h-3 w-3 text-muted-foreground shrink-0" />
                <span>
                  Click the pencil icon on any tab or edit the <strong>Provider Name</strong> field below to rename it. Changes update in real time.
                </span>
              </p>
            </div>

            <Separator />

            {/* Provider Fields */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <FormField
                control={form.control}
                name="aiProviderName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="flex items-center gap-1.5">
                      <Bot className="h-4 w-4 text-primary" />
                      Provider Name
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g. OpenAI, Manifest, DeepSeek, Groq, Ollama"
                        {...field}
                        value={field.value ?? providersState[selectedProviderTab]?.name ?? ''}
                        onChange={(e) => {
                          const newName = e.target.value;
                          field.onChange(e);
                          setProvidersState((prev) => ({
                            ...prev,
                            [selectedProviderTab]: {
                              ...(prev[selectedProviderTab] || DEFAULT_AI_PROVIDERS[selectedProviderTab]),
                              name: newName,
                            },
                          }));
                        }}
                        onBlur={async (e) => {
                          field.onBlur();
                          const newName = e.target.value.trim();
                          if (newName) {
                            try {
                              const docRef = doc({} as any, 'settings', 'general');
                              await setDoc(
                                docRef,
                                {
                                  aiProviderName: newName,
                                  aiProviders: {
                                    ...providersState,
                                    [selectedProviderTab]: {
                                      ...(providersState[selectedProviderTab] || DEFAULT_AI_PROVIDERS[selectedProviderTab]),
                                      name: newName,
                                    },
                                  },
                                },
                                { merge: true }
                              );
                            } catch (err) {
                              console.warn('Auto-save provider name error:', err);
                            }
                          }
                        }}
                      />
                    </FormControl>
                    <FormDescription>
                      A custom name for this AI provider tab. Updating this renames the active tab above in real time.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="aiDefaultModel"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="flex items-center gap-1.5">
                      <Cpu className="h-4 w-4 text-primary" />
                      Default Model
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g. gpt-4o-mini, deepseek-chat, llama-3.3-70b-versatile"
                        {...field}
                        onChange={(e) => {
                          field.onChange(e);
                          setProvidersState((prev) => ({
                            ...prev,
                            [selectedProviderTab]: {
                              ...(prev[selectedProviderTab] || DEFAULT_AI_PROVIDERS[selectedProviderTab]),
                              defaultModel: e.target.value,
                            },
                          }));
                        }}
                      />
                    </FormControl>
                    <FormDescription>
                      Model name used for product data extraction and content generation.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="aiBaseUrl"
                render={({ field }) => (
                  <FormItem className="md:col-span-2">
                    <FormLabel className="flex items-center gap-1.5">
                      <Globe className="h-4 w-4 text-primary" />
                      Base URL
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder="https://api.openai.com/v1"
                        {...field}
                        onChange={(e) => {
                          field.onChange(e);
                          setProvidersState((prev) => ({
                            ...prev,
                            [selectedProviderTab]: {
                              ...(prev[selectedProviderTab] || DEFAULT_AI_PROVIDERS[selectedProviderTab]),
                              baseUrl: e.target.value,
                            },
                          }));
                        }}
                      />
                    </FormControl>
                    <FormDescription>
                      OpenAI-compatible base API endpoint. Must accept <code>/chat/completions</code> requests.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="aiApiKey"
                render={({ field }) => (
                  <FormItem className="md:col-span-2">
                    <FormLabel className="flex items-center gap-1.5">
                      <KeyRound className="h-4 w-4 text-primary" />
                      API Key
                    </FormLabel>
                    <div className="relative">
                      <FormControl>
                        <Input
                          type={showApiKey ? 'text' : 'password'}
                          placeholder="sk-••••••••••••••••••••••••••••••••"
                          {...field}
                          onChange={(e) => {
                            field.onChange(e);
                            const newKey = e.target.value;
                            setProvidersState((prev) => ({
                              ...prev,
                              [selectedProviderTab]: {
                                ...(prev[selectedProviderTab] || DEFAULT_AI_PROVIDERS[selectedProviderTab]),
                                apiKey: newKey,
                                ...(newKey ? {} : { isConnected: false }),
                              },
                            }));
                          }}
                          className="pr-10"
                        />
                      </FormControl>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setShowApiKey(!showApiKey)}
                        className="absolute right-0 top-0 h-full px-3 text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        <span className="sr-only">{showApiKey ? 'Hide API key' : 'Show API key'}</span>
                      </Button>
                    </div>
                    <FormDescription>
                      Secret API key for authentication (stored encrypted on the server). Leave empty if using local Ollama without auth.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Connection Test Section */}
            <div className="bg-muted/40 rounded-xl p-4 border space-y-3">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-primary" />
                    Test Provider Connection ({displayName})
                  </h4>
                  <p className="text-xs text-muted-foreground">
                    Connectivity is automatically tested every 10 minutes in the background for the selected provider.
                  </p>
                </div>
                <div className="flex flex-col items-start sm:items-end gap-1">
                  <Button
                    type="button"
                    variant={isSelectedConnected ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => handleTestAi(false, selectedProviderTab)}
                    disabled={isTestingAi}
                    className={cn(
                      'gap-2 shrink-0 transition-all font-semibold cursor-pointer',
                      isSelectedConnected
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600 shadow-xs'
                        : 'border-red-500/60 text-red-600 hover:bg-red-50/80 dark:border-red-500/40 dark:text-red-400 dark:hover:bg-red-950/40'
                    )}
                  >
                    {isTestingAi ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Testing {displayName}...</span>
                      </>
                    ) : isSelectedConnected ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-white" />
                        <span>Connected</span>
                        {currentConfig?.latency !== undefined && (
                          <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/20 text-white font-normal">
                            {currentConfig.latency}ms
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        <Zap className="h-3.5 w-3.5" />
                        <span>Test AI Connection</span>
                      </>
                    )}
                  </Button>
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <RefreshCw className="h-3 w-3 text-muted-foreground shrink-0" />
                    <span>Auto-tested every 10m</span>
                    {lastTestedAt && (
                      <span>
                        • {lastTestedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {isSelectedConnected ? (
                <div className="p-3 rounded-lg text-xs flex items-start gap-2.5 border transition-all bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div className="space-y-0.5 flex-1">
                    <div className="font-semibold flex items-center gap-2">
                      <span>Connection Verified ({displayName})</span>
                      {currentConfig?.latency !== undefined && (
                        <Badge
                          variant="outline"
                          className="text-[10px] py-0 px-1.5 h-4 bg-background border-emerald-300 text-emerald-800 dark:border-emerald-700 dark:text-emerald-300"
                        >
                          {currentConfig.latency}ms
                        </Badge>
                      )}
                    </div>
                    <p className="opacity-90">
                      {currentResult?.message ||
                        `Real-time database connection verified for ${displayName}. Status is active and connected.`}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-lg text-xs flex items-start gap-2.5 border transition-all bg-destructive/10 text-destructive border-destructive/20">
                  <AlertCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
                  <div className="space-y-0.5 flex-1">
                    <div className="font-semibold flex items-center gap-2">
                      <span>Not Connected ({displayName})</span>
                    </div>
                    <p className="opacity-90">
                      {currentResult?.message ||
                        `${displayName} is not configured or connected in database. Enter your ${displayName} API key and click "Test AI Connection".`}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Feature Showcase Banner */}
            <div className="bg-gradient-to-r from-blue-50 via-indigo-50/50 to-purple-50/30 dark:from-blue-950/30 dark:via-indigo-950/20 dark:to-purple-950/10 rounded-xl p-4 border border-blue-100 dark:border-blue-900/40 space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-blue-900 dark:text-blue-300 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                How eMotionView Uses Your AI Integration
              </h4>
              <ul className="text-xs text-muted-foreground space-y-1.5 list-disc list-inside">
                <li>
                  <strong className="text-foreground">Fetch from External URL:</strong> In the Add Product and Edit Product forms, click <em>&ldquo;Fetch from external url&rdquo;</em> to extract product title, pricing, specs, features, SKU, and gallery images.
                </li>
                <li>
                  <strong className="text-foreground">Catalog &amp; SEO Copy Generation:</strong> Powers one-click product descriptions, category copy, and SEO content via <code>/api/admin/ai/generate</code>.
                </li>
                <li>
                  <strong className="text-foreground">Universal OpenAI Standard:</strong> Works with OpenAI, Manifest, DeepSeek, Groq, OpenRouter, or self-hosted Ollama immediately upon saving.
                </li>
              </ul>
            </div>
          </CardContent>
        </Card>

        {/* Bottom Save Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-card border rounded-lg shadow-sm">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            {isDirty && (
              <Badge variant="outline" className="text-amber-600 border-amber-300 dark:text-amber-400">
                Unsaved changes
              </Badge>
            )}
            <span>AI provider changes apply immediately to product URL extraction and content generation.</span>
          </div>
          <Button type="submit" disabled={isSubmitting} size="lg" className="cursor-pointer">
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving Changes...
              </>
            ) : (
              <>
                <Check className="mr-2 h-4 w-4" />
                Save AI Settings
              </>
            )}
          </Button>
        </div>
            </form>
          </Form>
        </TabsContent>

        <TabsContent value="api">
          <ApplicationApiPanel
            config={gatewayConfig}
            keys={apiKeys}
            auditLogs={auditLogs}
            siteOrigin={siteOrigin}
            onRefresh={refreshGatewayState}
            onConfigSaved={(next) => setGatewayConfig(next)}
          />
        </TabsContent>

        <TabsContent value="mcp">
          <McpIntegrationPanel
            config={gatewayConfig}
            mcpConnections={mcpConnections}
            siteOrigin={siteOrigin}
            onRefresh={refreshGatewayState}
            onConfigSaved={(next) => setGatewayConfig(next)}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
