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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  Pencil,
  Plug,
  Plus,
  ShieldCheck,
  Trash2,
  Wrench,
  Zap,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import {
  APPLICATION_MCP_TOOLS,
  type ApiGatewayConfig,
  type McpAuthType,
  type McpConnectionSummary,
} from '@/lib/integration-types';

type Props = {
  config: ApiGatewayConfig;
  mcpConnections: McpConnectionSummary[];
  siteOrigin: string;
  onRefresh: () => Promise<void>;
  onConfigSaved: (next: ApiGatewayConfig) => void;
};

export function McpIntegrationPanel({
  config,
  mcpConnections,
  siteOrigin,
  onRefresh,
  onConfigSaved,
}: Props) {
  const { toast } = useToast();
  const [mcpServerEnabled, setMcpServerEnabled] = useState(config.mcpServerEnabled);
  const [isSavingServerToggle, setIsSavingServerToggle] = useState(false);

  useEffect(() => {
    setMcpServerEnabled(config.mcpServerEnabled);
  }, [config.mcpServerEnabled]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Add / Edit 3rd-party MCP modal state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [connName, setConnName] = useState('');
  const [connUrl, setConnUrl] = useState('');
  const [connDescription, setConnDescription] = useState('');
  const [connAuthType, setConnAuthType] = useState<McpAuthType>('bearer');
  const [connHeaderName, setConnHeaderName] = useState('X-API-Key');
  const [connSecret, setConnSecret] = useState('');
  const [connEnabled, setConnEnabled] = useState(true);
  const [isSavingConn, setIsSavingConn] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const baseUrl = siteOrigin || 'https://your-store-domain.com';
  const mcpEndpointUrl = `${baseUrl}/api/mcp`;

  const clientConfigSnippet = JSON.stringify(
    {
      mcpServers: {
        emotionview: {
          url: mcpEndpointUrl,
          headers: {
            Authorization: 'Bearer YOUR_MCP_SCOPED_API_KEY',
          },
        },
      },
    },
    null,
    2
  );

  const copyText = async (value: string, id: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
      toast({ title: 'Copied', description: `${label} copied to clipboard.` });
    } catch {
      toast({ variant: 'destructive', title: 'Copy failed', description: 'Could not copy to clipboard.' });
    }
  };

  const handleToggleMcpServer = async (checked: boolean) => {
    setMcpServerEnabled(checked);
    setIsSavingServerToggle(true);
    try {
      const res = await fetch('/api/admin/api-integration', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mcpServerEnabled: checked }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update MCP Server status.');
      onConfigSaved(data.config);
      toast({
        title: checked ? 'MCP Server Enabled' : 'MCP Server Disabled',
        description: checked
          ? 'External MCP clients with mcp:access scope can now connect to /api/mcp.'
          : 'Inbound connections to /api/mcp are paused.',
      });
    } catch (err: any) {
      setMcpServerEnabled(!checked);
      toast({ variant: 'destructive', title: 'Error', description: err?.message || 'Failed to save toggle.' });
    } finally {
      setIsSavingServerToggle(false);
    }
  };

  const openNewConnection = () => {
    setEditingId(null);
    setConnName('');
    setConnUrl('');
    setConnDescription('');
    setConnAuthType('bearer');
    setConnHeaderName('X-API-Key');
    setConnSecret('');
    setConnEnabled(true);
    setDialogOpen(true);
  };

  const openEditConnection = (item: McpConnectionSummary) => {
    setEditingId(item.id);
    setConnName(item.name);
    setConnUrl(item.url);
    setConnDescription(item.description);
    setConnAuthType(item.authType);
    setConnHeaderName(item.headerName || 'X-API-Key');
    setConnSecret(item.secretMask || '');
    setConnEnabled(item.enabled);
    setDialogOpen(true);
  };

  const handleSaveConnection = async () => {
    if (!connName.trim() || !connUrl.trim()) {
      toast({
        variant: 'destructive',
        title: 'Required fields missing',
        description: 'Enter both connection name and public MCP endpoint URL.',
      });
      return;
    }

    setIsSavingConn(true);
    try {
      const res = await fetch('/api/admin/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingId || undefined,
          name: connName.trim(),
          url: connUrl.trim(),
          description: connDescription.trim(),
          authType: connAuthType,
          headerName: connAuthType === 'header' ? connHeaderName.trim() : 'Authorization',
          secret: connSecret,
          enabled: connEnabled,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save third-party MCP connection.');

      setDialogOpen(false);
      await onRefresh();
      toast({
        title: editingId ? 'MCP Connection Updated' : 'MCP Connection Added',
        description: `"${connName.trim()}" saved securely with encrypted credentials.`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Save Failed',
        description: err?.message || 'Could not save third-party MCP connection.',
      });
    } finally {
      setIsSavingConn(false);
    }
  };

  const handleTestConnection = async (item: McpConnectionSummary) => {
    setTestingId(item.id);
    try {
      const res = await fetch('/api/admin/mcp/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id }),
      });
      const data = await res.json();
      await onRefresh();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Handshake failed');
      }
      toast({
        title: `${item.name} Connected`,
        description: `Verified MCP handshake in ${data.latencyMs}ms (${data.tools?.length || 0} tools discovered).`,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: `${item.name} Connection Failed`,
        description: err?.message || 'Unable to verify external MCP endpoint.',
      });
    } finally {
      setTestingId(null);
    }
  };

  const handleToggleConnection = async (item: McpConnectionSummary) => {
    setBusyId(item.id);
    try {
      const res = await fetch('/api/admin/mcp', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, enabled: !item.enabled }),
      });
      if (!res.ok) throw new Error('Failed to toggle connection.');
      await onRefresh();
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err?.message || 'Toggle failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteConnection = async (item: McpConnectionSummary) => {
    setBusyId(item.id);
    try {
      const res = await fetch(`/api/admin/mcp?id=${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Failed to delete MCP connection.');
      await onRefresh();
      toast({ title: 'Connection Removed', description: `"${item.name}" has been deleted.` });
    } catch (err: any) {
      toast({ variant: 'destructive', title: 'Error', description: err?.message || 'Delete failed.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Inbound Application MCP Server */}
      <Card className="border shadow-xs">
        <CardHeader className="border-b bg-gradient-to-r from-indigo-50/50 via-blue-50/30 to-transparent dark:from-indigo-950/20 dark:via-blue-950/10 dark:to-transparent">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <CardTitle className="text-lg flex items-center gap-2">
                <Plug className="h-5 w-5 text-primary" />
                eMotionView MCP Server (Third-Party Client Access)
              </CardTitle>
              <CardDescription>
                Expose store catalog, order operations, analytics, and AI generation to Claude Desktop, Cursor, n8n, or external agents over Streamable HTTP JSON-RPC 2.0.
              </CardDescription>
            </div>
            <div className="flex items-center gap-3 bg-background px-3 py-1.5 rounded-lg border shadow-2xs shrink-0">
              <Label htmlFor="mcp-server-toggle" className="text-sm font-medium cursor-pointer">
                {mcpServerEnabled ? 'MCP Server Active' : 'MCP Server Paused'}
              </Label>
              <Switch
                id="mcp-server-toggle"
                checked={mcpServerEnabled}
                disabled={isSavingServerToggle}
                onCheckedChange={handleToggleMcpServer}
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-6 space-y-5">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 rounded-xl border bg-muted/25">
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                Secured MCP Endpoint (Requires <code>mcp:access</code> API Key)
              </div>
              <code className="text-sm font-mono font-semibold break-all">{mcpEndpointUrl}</code>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Badge variant="outline" className="font-mono text-xs">
                MCP 2024-11-05
              </Badge>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => copyText(mcpEndpointUrl, 'mcp-url', 'MCP Endpoint URL')}
                className="gap-1.5 cursor-pointer"
              >
                {copiedId === 'mcp-url' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                Copy URL
              </Button>
            </div>
          </div>

          {/* Client Setup Snippet */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Claude Desktop / Cursor / Antigravity <code>mcpServers</code> Config
              </Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => copyText(clientConfigSnippet, 'mcp-json', 'MCP Client JSON Config')}
                className="h-7 gap-1.5 text-xs cursor-pointer"
              >
                {copiedId === 'mcp-json' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                Copy JSON
              </Button>
            </div>
            <pre className="p-3.5 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto">
              {clientConfigSnippet}
            </pre>
          </div>

          {/* Exposed Tools Directory */}
          <div className="space-y-2.5">
            <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Wrench className="h-3.5 w-3.5" />
              Exposed Store MCP Tools ({APPLICATION_MCP_TOOLS.length})
            </Label>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {APPLICATION_MCP_TOOLS.map((tool) => (
                <div key={tool.name} className="p-3 rounded-lg border bg-card space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <code className="text-xs font-mono font-bold text-primary truncate">{tool.name}</code>
                    <Badge variant="secondary" className="text-[10px] font-mono shrink-0">
                      {tool.scope}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground leading-snug">{tool.description}</p>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Outbound Third-Party MCP Connections */}
      <Card className="border shadow-xs">
        <CardHeader className="border-b">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <Globe className="h-5 w-5 text-primary" />
                Third-Party MCP Connections ({mcpConnections.length})
              </CardTitle>
              <CardDescription>
                Connect eMotionView to external MCP servers (ERP, shipping, CRM, automation) with SSRF protection and AES-256-GCM encrypted credentials.
              </CardDescription>
            </div>
            <Button type="button" onClick={openNewConnection} className="gap-1.5 cursor-pointer shrink-0">
              <Plus className="h-4 w-4" />
              Add Third-Party MCP
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-6">
          {mcpConnections.length === 0 ? (
            <div className="text-center py-8 border border-dashed rounded-xl space-y-2">
              <ExternalLink className="h-8 w-8 text-muted-foreground mx-auto opacity-70" />
              <p className="text-sm font-medium">No third-party MCP servers connected</p>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                Register an external HTTP/Streamable-HTTP MCP server endpoint to test connectivity and discover remote tools.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {mcpConnections.map((conn) => (
                <div
                  key={conn.id}
                  className={cn(
                    'rounded-xl border p-4 space-y-3 transition-colors',
                    conn.enabled ? 'bg-card' : 'bg-muted/40 opacity-80'
                  )}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm">{conn.name}</span>
                        {conn.status === 'connected' ? (
                          <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1 text-[11px]">
                            <CheckCircle2 className="h-3 w-3" />
                            Connected{conn.latencyMs !== undefined ? ` (${conn.latencyMs}ms)` : ''}
                          </Badge>
                        ) : conn.status === 'error' ? (
                          <Badge variant="destructive" className="gap-1 text-[11px]">
                            <AlertCircle className="h-3 w-3" />
                            Error
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[11px]">
                            Not Tested
                          </Badge>
                        )}
                        <Badge variant="secondary" className="text-[11px] font-mono">
                          {conn.authType === 'none'
                            ? 'No Auth'
                            : conn.authType === 'bearer'
                              ? 'Bearer Token'
                              : conn.headerName}
                        </Badge>
                      </div>

                      <div className="text-xs font-mono text-muted-foreground truncate">
                        {conn.url}
                      </div>
                      {conn.description && (
                        <p className="text-xs text-muted-foreground">{conn.description}</p>
                      )}
                      {conn.lastError && conn.status === 'error' && (
                        <p className="text-xs text-destructive">{conn.lastError}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={testingId === conn.id}
                        onClick={() => handleTestConnection(conn)}
                        className="gap-1.5 cursor-pointer"
                      >
                        {testingId === conn.id ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Testing...
                          </>
                        ) : (
                          <>
                            <Zap className="h-3.5 w-3.5 text-primary" />
                            Test &amp; Discover
                          </>
                        )}
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => openEditConnection(conn)}
                        title="Edit connection"
                        className="cursor-pointer"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>

                      <Switch
                        checked={conn.enabled}
                        disabled={busyId === conn.id}
                        onCheckedChange={() => handleToggleConnection(conn)}
                        aria-label={`Toggle ${conn.name}`}
                      />

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={busyId === conn.id}
                        onClick={() => handleDeleteConnection(conn)}
                        className="text-destructive hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                        title="Delete connection"
                      >
                        {busyId === conn.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                  </div>

                  {conn.discoveredTools.length > 0 && (
                    <div className="pt-2 border-t space-y-1.5">
                      <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                        Discovered Tools ({conn.discoveredTools.length})
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {conn.discoveredTools.map((tool) => (
                          <Badge
                            key={tool.name}
                            variant="outline"
                            className="text-[11px] font-mono"
                            title={tool.description || tool.name}
                          >
                            {tool.name}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add / Edit Third-Party MCP Connection Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plug className="h-5 w-5 text-primary" />
              {editingId ? 'Edit Third-Party MCP Server' : 'Connect Third-Party MCP Server'}
            </DialogTitle>
            <DialogDescription>
              Endpoint URLs are SSRF-validated against private networks and credentials are stored encrypted via AES-256-GCM.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="mcp-conn-name">Connection Name</Label>
              <Input
                id="mcp-conn-name"
                placeholder="e.g. Zapier MCP, Warehouse ERP, Slack MCP"
                value={connName}
                onChange={(e) => setConnName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mcp-conn-url">MCP Server Endpoint URL</Label>
              <Input
                id="mcp-conn-url"
                placeholder="https://mcp.example.com/sse"
                value={connUrl}
                onChange={(e) => setConnUrl(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mcp-conn-desc">Description (optional)</Label>
              <Input
                id="mcp-conn-desc"
                placeholder="Inventory synchronization & supplier tools"
                value={connDescription}
                onChange={(e) => setConnDescription(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Authentication Mode</Label>
                <Select value={connAuthType} onValueChange={(v) => setConnAuthType(v as McpAuthType)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bearer">Bearer Token</SelectItem>
                    <SelectItem value="header">Custom API Header</SelectItem>
                    <SelectItem value="none">No Authentication</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {connAuthType === 'header' && (
                <div className="space-y-1.5">
                  <Label htmlFor="mcp-header-name">Header Name</Label>
                  <Input
                    id="mcp-header-name"
                    placeholder="X-API-Key"
                    value={connHeaderName}
                    onChange={(e) => setConnHeaderName(e.target.value)}
                  />
                </div>
              )}
            </div>

            {connAuthType !== 'none' && (
              <div className="space-y-1.5">
                <Label htmlFor="mcp-conn-secret">Secret / Token</Label>
                <Input
                  id="mcp-conn-secret"
                  type="password"
                  placeholder={editingId ? 'Leave masked to keep saved secret' : 'Enter secret token'}
                  value={connSecret}
                  onChange={(e) => setConnSecret(e.target.value)}
                />
              </div>
            )}

            <div className="flex items-center gap-2.5 pt-1">
              <Switch
                id="mcp-conn-enabled"
                checked={connEnabled}
                onCheckedChange={setConnEnabled}
              />
              <Label htmlFor="mcp-conn-enabled" className="cursor-pointer">
                Enable connection
              </Label>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={handleSaveConnection} disabled={isSavingConn} className="gap-1.5 cursor-pointer">
              {isSavingConn ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              {editingId ? 'Save Changes' : 'Add Connection'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
