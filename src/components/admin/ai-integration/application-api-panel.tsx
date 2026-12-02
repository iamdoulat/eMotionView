"use client";

import { useEffect, useState } from 'react';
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
import { Checkbox } from '@/components/ui/checkbox';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import {
  Activity,
  Check,
  Copy,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Trash2,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  ALL_API_SCOPES,
  API_SCOPE_DEFINITIONS,
  APPLICATION_API_ENDPOINTS,
  type ApiAuditLogEntry,
  type ApiGatewayConfig,
  type ApiKeySummary,
  type ApiScope,
} from '@/lib/integration-types';

type Props = {
  config: ApiGatewayConfig;
  keys: ApiKeySummary[];
  auditLogs: ApiAuditLogEntry[];
  siteOrigin: string;
  onRefresh: () => Promise<void>;
  onConfigSaved: (next: ApiGatewayConfig) => void;
};

export function ApplicationApiPanel({
  config,
  keys,
  auditLogs,
  siteOrigin,
  onRefresh,
  onConfigSaved,
}: Props) {
  const { toast } = useToast();
  const [apiEnabled, setApiEnabled] = useState(config.apiEnabled);
  const [globalRateLimitPerMin, setGlobalRateLimitPerMin] = useState(config.globalRateLimitPerMin);
  const [allowedOriginsText, setAllowedOriginsText] = useState(config.allowedOrigins.join(', '));
  const [auditLoggingEnabled, setAuditLoggingEnabled] = useState(config.auditLoggingEnabled);
  const [isSavingPolicy, setIsSavingPolicy] = useState(false);

  useEffect(() => {
    setApiEnabled(config.apiEnabled);
    setGlobalRateLimitPerMin(config.globalRateLimitPerMin);
    setAllowedOriginsText(config.allowedOrigins.join(', '));
    setAuditLoggingEnabled(config.auditLoggingEnabled);
  }, [config]);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [keyName, setKeyName] = useState('');
  const [selectedScopes, setSelectedScopes] = useState<ApiScope[]>(['catalog:read', 'orders:read']);
  const [keyRateLimit, setKeyRateLimit] = useState(60);
  const [keyAllowedIps, setKeyAllowedIps] = useState('');
  const [keyExpireDays, setKeyExpireDays] = useState('');
  const [isCreatingKey, setIsCreatingKey] = useState(false);

  const [revealedRawKey, setRevealedRawKey] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyKeyId, setBusyKeyId] = useState<string | null>(null);
  const [isRefreshingLogs, setIsRefreshingLogs] = useState(false);

  const copyText = async (value: string, id: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
      toast({ title: 'Copied', description: `${label} copied to clipboard.` });
    } catch {
      toast({ variant: 'destructive', title: 'Copy failed', description: 'Could not access clipboard.' });
    }
  };

  const handleSaveSecurityPolicy = async () => {
    setIsSavingPolicy(true);
    try {
      const allowedOrigins = allowedOriginsText
        .split(/[,\n]/)
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch('/api/admin/api-integration', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiEnabled,
          globalRateLimitPerMin: Math.max(10, Math.min(5000, Number(globalRateLimitPerMin) || 120)),
          allowedOrigins,
          auditLoggingEnabled,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update security policy.');

      onConfigSaved(data.config);
      toast({
        title: 'API Security Policy Saved',
        description: 'Gateway rate limits, origin rules, and audit settings updated.',
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Error',
        description: err?.message || 'Could not save security policy.',
      });
    } finally {
      setIsSavingPolicy(false);
    }
  };

  const toggleScope = (scope: ApiScope) => {
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleCreateKey = async () => {
    if (!keyName.trim()) {
      toast({ variant: 'destructive', title: 'Key name required', description: 'Enter a descriptive name.' });
      return;
    }
    if (selectedScopes.length === 0) {
      toast({ variant: 'destructive', title: 'Scopes required', description: 'Select at least one permission scope.' });
      return;
    }

    setIsCreatingKey(true);
    try {
      const allowedIps = keyAllowedIps
        .split(/[,\n]/)
        .map((s) => s.trim())
        .filter(Boolean);
      const expiresInDays = keyExpireDays.trim() ? Number(keyExpireDays.trim()) : null;

      const res = await fetch('/api/admin/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: keyName.trim(),
          scopes: selectedScopes,
          rateLimitPerMin: Math.max(5, Math.min(3000, Number(keyRateLimit) || 60)),
          allowedIps,
          expiresInDays: expiresInDays && expiresInDays > 0 ? Math.floor(expiresInDays) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate API key.');

      setRevealedRawKey(data.rawKey);
      setIsCreateOpen(false);
      setKeyName('');
      setKeyAllowedIps('');
      setKeyExpireDays('');
      await onRefresh();
      toast({
        title: 'API Key Generated',
        description: 'Copy and store this key securely now — it cannot be shown again.',
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err?.message || 'Could not generate key.' });
    } finally {
      setIsCreatingKey(false);
    }
  };

  const handleToggleKey = async (item: ApiKeySummary) => {
    setBusyKeyId(item.id);
    try {
      const res = await fetch('/api/admin/api-keys', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, enabled: !item.enabled }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update API key.');
      await onRefresh();
      toast({
        title: item.enabled ? 'API Key Disabled' : 'API Key Enabled',
        description: `"${item.name}" is now ${item.enabled ? 'revoked/inactive' : 'active'}.`,
      });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err?.message || 'Failed to toggle key.' });
    } finally {
      setBusyKeyId(null);
    }
  };

  const handleDeleteKey = async (item: ApiKeySummary) => {
    setBusyKeyId(item.id);
    try {
      const res = await fetch(`/api/admin/api-keys?id=${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete key.');
      await onRefresh();
      toast({ title: 'API Key Revoked', description: `"${item.name}" has been permanently deleted.` });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err?.message || 'Failed to delete key.' });
    } finally {
      setBusyKeyId(null);
    }
  };

  const baseUrl = siteOrigin || 'https://your-store-domain.com';
  const curlExample = `curl -X GET "${baseUrl}/api/v1/products?limit=10" \\\n  -H "Authorization: Bearer YOUR_API_KEY"`;

  return (
    <div className="space-y-6">
      {/* Security Policy Card */}
      <Card className="border shadow-xs">
        <CardHeader className="border-b bg-muted/20">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <CardTitle className="text-lg flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" />
                Secured Application API Gateway Policy
              </CardTitle>
              <CardDescription>
                Control external REST API access across products, categories, orders, customers, analytics, and AI endpoints.
              </CardDescription>
            </div>
            <div className="flex items-center gap-3 bg-background px-3 py-1.5 rounded-lg border shadow-2xs shrink-0">
              <Label htmlFor="api-gateway-toggle" className="text-sm font-medium cursor-pointer">
                {apiEnabled ? 'API Gateway Active' : 'API Gateway Paused'}
              </Label>
              <Switch
                id="api-gateway-toggle"
                checked={apiEnabled}
                onCheckedChange={setApiEnabled}
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-2">
              <Label htmlFor="global-rate-limit">Global Rate Limit (requests / min / IP)</Label>
              <Input
                id="global-rate-limit"
                type="number"
                min={10}
                max={5000}
                value={globalRateLimitPerMin}
                onChange={(e) => setGlobalRateLimitPerMin(Number(e.target.value))}
              />
              <p className="text-xs text-muted-foreground">
                Edge &amp; gateway burst ceiling enforced per client IP in addition to individual key quotas.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="allowed-origins">Strict Browser CORS Allowlist (Optional)</Label>
              <Input
                id="allowed-origins"
                placeholder="https://app.example.com, https://erp.example.com"
                value={allowedOriginsText}
                onChange={(e) => setAllowedOriginsText(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Comma-separated allowed browser origins. Server-to-server requests use Bearer authentication directly.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t">
            <div className="flex items-center gap-3">
              <Switch
                id="audit-log-toggle"
                checked={auditLoggingEnabled}
                onCheckedChange={setAuditLoggingEnabled}
              />
              <div>
                <Label htmlFor="audit-log-toggle" className="text-sm font-medium cursor-pointer">
                  Security Audit Logging
                </Label>
                <p className="text-xs text-muted-foreground">
                  Record authenticated requests, rejected keys, rate-limit hits, and scope violations.
                </p>
              </div>
            </div>

            <Button
              type="button"
              onClick={handleSaveSecurityPolicy}
              disabled={isSavingPolicy}
              className="gap-2 cursor-pointer shrink-0"
            >
              {isSavingPolicy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Save API Security Policy
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* One-time Raw API Key Reveal Banner */}
      {revealedRawKey && (
        <Alert className="border-emerald-500/70 bg-emerald-50 dark:bg-emerald-950/30">
          <ShieldAlert className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
          <AlertTitle className="text-emerald-900 dark:text-emerald-300 font-semibold">
            Save Your New API Key Now (Shown Only Once)
          </AlertTitle>
          <AlertDescription className="space-y-3 mt-2">
            <p className="text-xs text-emerald-800 dark:text-emerald-300">
              For security, eMotionView stores only an irreversible SHA-256 hash of your API key. Copy it now before dismissing this banner.
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <code className="flex-1 bg-background border rounded-md px-3 py-2 text-xs font-mono break-all select-all">
                {revealedRawKey}
              </code>
              <div className="flex gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => copyText(revealedRawKey, 'raw-key', 'New API Key')}
                  className="gap-1.5 cursor-pointer"
                >
                  {copiedId === 'raw-key' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  Copy Key
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setRevealedRawKey(null)}
                  className="cursor-pointer"
                >
                  Dismiss
                </Button>
              </div>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {/* Scoped API Keys Card */}
      <Card className="border shadow-xs">
        <CardHeader className="border-b">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-primary" />
                Scoped API Keys ({keys.length})
              </CardTitle>
              <CardDescription>
                Keys are SHA-256 hashed at rest, rate-limited per token, IP-filterable, and verified with timing-safe comparison.
              </CardDescription>
            </div>
            <Button type="button" onClick={() => setIsCreateOpen(true)} className="gap-1.5 cursor-pointer shrink-0">
              <Plus className="h-4 w-4" />
              Generate API Key
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-6">
          {keys.length === 0 ? (
            <div className="text-center py-8 border border-dashed rounded-xl space-y-2">
              <Shield className="h-8 w-8 text-muted-foreground mx-auto opacity-70" />
              <p className="text-sm font-medium">No API keys created yet</p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Generate a scoped Bearer token to integrate external apps, ERP/inventory sync, or AI agents with <code>/api/v1/*</code> and <code>/api/mcp</code>.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {keys.map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    'rounded-xl border p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors',
                    item.enabled ? 'bg-card' : 'bg-muted/40 opacity-75'
                  )}
                >
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm">{item.name}</span>
                      <code className="text-xs bg-muted px-2 py-0.5 rounded font-mono">
                        {item.prefix}••••••••{item.last4}
                      </code>
                      <Badge variant={item.enabled ? 'default' : 'secondary'} className="text-[11px]">
                        {item.enabled ? 'Active' : 'Disabled'}
                      </Badge>
                      {item.expiresAt && (
                        <Badge variant="outline" className="text-[11px]">
                          Expires {new Date(item.expiresAt).toLocaleDateString()}
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {item.scopes.map((sc) => (
                        <Badge key={sc} variant="outline" className="text-[11px] font-mono">
                          {sc}
                        </Badge>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>Limit: {item.rateLimitPerMin}/min</span>
                      <span>Requests: {item.requestCount}</span>
                      <span>
                        Last used:{' '}
                        {item.lastUsedAt ? new Date(item.lastUsedAt).toLocaleString() : 'Never'}
                      </span>
                      {item.allowedIps.length > 0 && (
                        <span>IPs: {item.allowedIps.join(', ')}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 self-end lg:self-center">
                    <Switch
                      checked={item.enabled}
                      disabled={busyKeyId === item.id}
                      onCheckedChange={() => handleToggleKey(item)}
                      aria-label={`Toggle ${item.name}`}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={busyKeyId === item.id}
                      onClick={() => handleDeleteKey(item)}
                      className="text-destructive hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                      title="Delete API key"
                    >
                      {busyKeyId === item.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Endpoint Explorer & Example */}
      <Card className="border shadow-xs">
        <CardHeader className="border-b">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <Terminal className="h-5 w-5 text-primary" />
                Application API Endpoints (<code>/api/v1/*</code>)
              </CardTitle>
              <CardDescription>
                Authenticate with <code>Authorization: Bearer emv_live_...</code> or <code>X-API-Key</code>.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => copyText(curlExample, 'curl-v1', 'cURL Example')}
              className="gap-1.5 cursor-pointer shrink-0"
            >
              {copiedId === 'curl-v1' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              Copy cURL
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {APPLICATION_API_ENDPOINTS.map((ep) => (
              <div
                key={`${ep.method}-${ep.path}`}
                className="flex items-start justify-between gap-3 p-3 rounded-lg border bg-muted/20"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge
                      variant="outline"
                      className="font-mono text-[10px] px-1.5 py-0 font-bold"
                    >
                      {ep.method}
                    </Badge>
                    <code className="text-xs font-mono font-semibold truncate">{ep.path}</code>
                  </div>
                  <p className="text-xs text-muted-foreground">{ep.summary}</p>
                </div>
                <Badge variant="secondary" className="text-[10px] font-mono shrink-0">
                  {ep.scope}
                </Badge>
              </div>
            ))}
          </div>

          <pre className="p-3.5 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto">
            {curlExample}
          </pre>
        </CardContent>
      </Card>

      {/* Audit Log Card */}
      <Card className="border shadow-xs">
        <CardHeader className="border-b">
          <div className="flex items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <Activity className="h-5 w-5 text-primary" />
                Recent API &amp; MCP Audit Log
              </CardTitle>
              <CardDescription>
                Latest 30 gateway &amp; MCP verification events across the application.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isRefreshingLogs}
              onClick={async () => {
                setIsRefreshingLogs(true);
                try {
                  await onRefresh();
                } finally {
                  setIsRefreshingLogs(false);
                }
              }}
              className="gap-1.5 cursor-pointer"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', isRefreshingLogs && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-6">
          {auditLogs.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-6">
              No API or MCP gateway calls logged yet.
            </p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto modal-scrollbar pr-1">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-lg border text-xs bg-muted/15"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <Badge
                      variant={log.status < 400 ? 'default' : 'destructive'}
                      className="font-mono text-[10px] px-1.5 py-0"
                    >
                      {log.status}
                    </Badge>
                    <Badge variant="outline" className="uppercase text-[10px] px-1.5 py-0">
                      {log.channel}
                    </Badge>
                    <span className="font-mono font-semibold">{log.method}</span>
                    <code className="truncate max-w-[260px] text-muted-foreground">{log.target}</code>
                    {log.keyName && <span className="text-foreground font-medium">({log.keyName})</span>}
                    {log.message && <span className="text-muted-foreground truncate">— {log.message}</span>}
                  </div>
                  <div className="text-[11px] text-muted-foreground shrink-0">
                    {log.ip ? `${log.ip} • ` : ''}
                    {new Date(log.createdAt).toLocaleTimeString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Generate Key Dialog */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-primary" />
              Generate Secured API Key
            </DialogTitle>
            <DialogDescription>
              Grant least-privilege scopes for third-party integrations, scripts, or external MCP clients.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="new-key-name">Key Name</Label>
              <Input
                id="new-key-name"
                placeholder="e.g. ERP Sync, Claude Desktop MCP, Mobile App"
                value={keyName}
                onChange={(e) => setKeyName(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Permission Scopes</Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs cursor-pointer"
                  onClick={() =>
                    setSelectedScopes(
                      selectedScopes.length === ALL_API_SCOPES.length ? [] : [...ALL_API_SCOPES]
                    )
                  }
                >
                  {selectedScopes.length === ALL_API_SCOPES.length ? 'Clear All' : 'Select All'}
                </Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-lg border bg-muted/20">
                {API_SCOPE_DEFINITIONS.map((scopeDef) => {
                  const checked = selectedScopes.includes(scopeDef.id);
                  return (
                    <label
                      key={scopeDef.id}
                      className="flex items-start gap-2.5 cursor-pointer text-xs select-none"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => toggleScope(scopeDef.id)}
                        className="mt-0.5"
                      />
                      <div>
                        <div className="font-semibold text-foreground">{scopeDef.label}</div>
                        <div className="text-[11px] text-muted-foreground leading-snug">
                          {scopeDef.description}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="key-rate-limit">Rate Limit (req / min)</Label>
                <Input
                  id="key-rate-limit"
                  type="number"
                  min={5}
                  max={3000}
                  value={keyRateLimit}
                  onChange={(e) => setKeyRateLimit(Number(e.target.value))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="key-expire-days">Expiration (days, optional)</Label>
                <Input
                  id="key-expire-days"
                  type="number"
                  min={1}
                  max={3650}
                  placeholder="Never"
                  value={keyExpireDays}
                  onChange={(e) => setKeyExpireDays(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="key-allowed-ips">Allowed Client IPs (comma-separated, optional)</Label>
              <Input
                id="key-allowed-ips"
                placeholder="Leave blank to allow any IP"
                value={keyAllowedIps}
                onChange={(e) => setKeyAllowedIps(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={handleCreateKey} disabled={isCreatingKey} className="gap-1.5 cursor-pointer">
              {isCreatingKey ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
              Create Key
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
