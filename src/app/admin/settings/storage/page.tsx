"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  Globe,
  HardDrive,
  Loader2,
  RefreshCw,
  Save,
  ShieldCheck,
  Wifi,
  WifiOff,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { getAuthHeaders } from "@/lib/client-auth";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

export default function StorageSettingsPage() {
  const [endpoint, setEndpoint] = useState("");
  const [accessKey, setAccessKey] = useState("");
  const [secretKey, setSecretKey] = useState("");
  const [bucket, setBucket] = useState("");
  const [publicUrl, setPublicUrl] = useState("");
  const [showAccessKey, setShowAccessKey] = useState(false);
  const [showSecretKey, setShowSecretKey] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<"unknown" | "connected" | "disconnected">("unknown");
  const [connectionMessage, setConnectionMessage] = useState("");
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isTesting, setIsTesting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const { toast } = useToast();

  const runConnectionTest = useCallback(async (ep: string, ak: string, sk: string, bu: string) => {
    setIsTesting(true);
    setConnectionMessage("");
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/admin/test-storage", {
        method: "POST",
        headers,
        credentials: "same-origin",
        body: JSON.stringify({ endpoint: ep, accessKey: ak, secretKey: sk, bucket: bu }),
      });
      const data = await res.json();
      if (data.success) {
        setConnectionStatus("connected");
        setLatencyMs(typeof data.latency === "number" ? data.latency : null);
        setConnectionMessage(
          bu
            ? `Successfully connected to bucket "${bu}"${typeof data.latency === "number" ? ` (${data.latency}ms)` : ""}.`
            : `Successfully connected to Cloudflare R2${typeof data.latency === "number" ? ` (${data.latency}ms)` : ""}.`
        );
      } else {
        setConnectionStatus("disconnected");
        setLatencyMs(null);
        setConnectionMessage(data.error || "Could not connect to R2. Please check your credentials.");
      }
    } catch (err: any) {
      setConnectionStatus("disconnected");
      setLatencyMs(null);
      setConnectionMessage(err?.message || "Network error while testing Cloudflare R2 connection.");
    } finally {
      setIsTesting(false);
    }
  }, []);

  const loadConfig = useCallback(async () => {
    setIsLoading(true);
    try {
      const headers = await getAuthHeaders();
      const envRes = await fetch("/api/admin/load-env", {
        headers,
        cache: "no-store",
        credentials: "same-origin",
      });
      const envData = await envRes.json();
      let ep = "";
      let ak = "";
      let sk = "";
      let bu = "";
      let pu = "";
      if (envData.success && envData.vars) {
        if (envData.vars.R2_ENDPOINT) ep = envData.vars.R2_ENDPOINT;
        if (envData.vars.R2_ACCESS_KEY) ak = envData.vars.R2_ACCESS_KEY;
        if (envData.vars.R2_SECRET_KEY) sk = envData.vars.R2_SECRET_KEY;
        if (envData.vars.R2_BUCKET) bu = envData.vars.R2_BUCKET;
        if (envData.vars.R2_PUBLIC_URL) pu = envData.vars.R2_PUBLIC_URL;
      }
      setEndpoint(ep);
      setAccessKey(ak);
      setSecretKey(sk);
      setBucket(bu);
      setPublicUrl(pu);
      if (ep) {
        await runConnectionTest(ep, ak, sk, bu);
      }
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Failed to Load Storage Settings",
        description: err?.message || "Could not fetch current storage configuration.",
      });
    } finally {
      setIsLoading(false);
    }
  }, [runConnectionTest, toast]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const testConnection = () => runConnectionTest(endpoint, accessKey, secretKey, bucket);

  const saveConfig = async () => {
    setIsSaving(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/admin/save-env", {
        method: "POST",
        headers,
        credentials: "same-origin",
        body: JSON.stringify({
          vars: {
            R2_ENDPOINT: endpoint,
            R2_ACCESS_KEY: accessKey,
            R2_SECRET_KEY: secretKey,
            R2_BUCKET: bucket,
            R2_PUBLIC_URL: publicUrl,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to save R2 storage configuration.");
      }

      const reloadRes = await fetch("/api/admin/load-env", {
        headers,
        cache: "no-store",
        credentials: "same-origin",
      });
      const reloadData = await reloadRes.json();
      if (reloadData.success && reloadData.vars) {
        if (reloadData.vars.R2_ACCESS_KEY) setAccessKey(reloadData.vars.R2_ACCESS_KEY);
        if (reloadData.vars.R2_SECRET_KEY) setSecretKey(reloadData.vars.R2_SECRET_KEY);
      }

      toast({
        title: "Storage Credentials Encrypted & Saved",
        description: "R2 Access Key and Secret Key are stored with AES-256-GCM encryption.",
      });
      if (endpoint) {
        await runConnectionTest(
          endpoint,
          reloadData?.vars?.R2_ACCESS_KEY || accessKey,
          reloadData?.vars?.R2_SECRET_KEY || secretKey,
          bucket
        );
      }
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Save Failed",
        description: error?.message || "Could not save storage settings.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="rounded-2xl border border-border/80 bg-gradient-to-r from-violet-500/10 via-card to-sky-500/10 p-4 sm:p-5 shadow-xs flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5 min-w-0">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 via-primary to-violet-600 text-white shadow-md shadow-primary/25">
            <HardDrive className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight truncate">Storage Settings</h1>
              <Badge
                variant="outline"
                className="gap-1 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold"
              >
                <ShieldCheck className="h-3 w-3" />
                AES-256-GCM
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Configure Cloudflare R2 object storage for product media, invoices, and uploads.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadConfig()}
            disabled={isLoading || isTesting}
            className="h-9 gap-1.5 rounded-xl bg-background/80 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", (isLoading || isTesting) && "animate-spin")} />
            Refresh
          </Button>
          <Button
            size="sm"
            onClick={() => void saveConfig()}
            disabled={isSaving || isLoading}
            className="h-9 gap-1.5 rounded-xl border-0 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-xs font-bold text-white shadow-md shadow-primary/25 hover:opacity-95 cursor-pointer"
          >
            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save Configuration
          </Button>
        </div>
      </div>

      {/* Gradient Stat Cards */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <Card
          className={cn(
            "rounded-2xl border-0 text-white shadow-md",
            connectionStatus === "connected"
              ? "bg-gradient-to-br from-emerald-500 via-teal-600 to-cyan-700 shadow-emerald-500/25"
              : connectionStatus === "disconnected"
                ? "bg-gradient-to-br from-rose-500 via-red-600 to-orange-600 shadow-rose-500/25"
                : "bg-gradient-to-br from-slate-600 via-slate-700 to-zinc-800 shadow-slate-500/20"
          )}
        >
          <CardContent className="flex items-center gap-3.5 p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm border border-white/25">
              {connectionStatus === "connected" ? <Wifi className="h-5 w-5" /> : <WifiOff className="h-5 w-5" />}
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">Status</p>
              <p className="text-lg font-extrabold truncate">
                {connectionStatus === "connected"
                  ? "Connected"
                  : connectionStatus === "disconnected"
                    ? "Error"
                    : "Not Tested"}
              </p>
              {latencyMs !== null && connectionStatus === "connected" && (
                <p className="text-[10px] text-white/80 font-mono">{latencyMs}ms latency</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-0 bg-gradient-to-br from-violet-600 via-indigo-600 to-purple-700 text-white shadow-md shadow-violet-500/25">
          <CardContent className="flex items-center gap-3.5 p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm border border-white/25">
              <Cloud className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">Active Bucket</p>
              <p className="text-lg font-extrabold truncate">{bucket || "Not Set"}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-0 bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-700 text-white shadow-md shadow-sky-500/25">
          <CardContent className="flex items-center gap-3.5 p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm border border-white/25">
              <Globe className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">Delivery Mode</p>
              <p className="text-lg font-extrabold truncate">{publicUrl.trim() ? "Public CDN" : "Secure Proxy"}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-0 bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 text-white shadow-md shadow-amber-500/25">
          <CardContent className="flex items-center gap-3.5 p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm border border-white/25">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">Encryption</p>
              <p className="text-lg font-extrabold truncate">AES-256-GCM</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Config Card */}
      <Card className="rounded-2xl border-border/80 overflow-hidden shadow-xs">
        <CardHeader className="border-b border-border/60 bg-gradient-to-r from-sky-500/10 via-card to-violet-500/10 px-5 py-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2.5 text-base font-bold">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-xs">
                  <HardDrive className="h-3.5 w-3.5" />
                </span>
                Cloudflare R2 Configuration
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Access Keys &amp; Secret Keys are encrypted with AES-256-GCM before storage and masked on reload.
              </CardDescription>
            </div>
            <Badge
              variant={
                connectionStatus === "connected"
                  ? "default"
                  : connectionStatus === "disconnected"
                    ? "destructive"
                    : "secondary"
              }
              className={cn(
                "w-fit font-semibold",
                connectionStatus === "connected" && "bg-emerald-600 hover:bg-emerald-600 text-white"
              )}
            >
              {connectionStatus === "connected"
                ? "Connected"
                : connectionStatus === "disconnected"
                  ? "Connection Error"
                  : "Not Tested"}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-5 pt-5">
          {isLoading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading storage configuration...
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="r2-endpoint" className="text-xs font-semibold">
                  R2 Endpoint URL
                </Label>
                <Input
                  id="r2-endpoint"
                  value={endpoint}
                  onChange={(e) => setEndpoint(e.target.value)}
                  placeholder="https://<accountid>.r2.cloudflarestorage.com"
                  className="h-10 rounded-xl font-mono text-xs sm:text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="r2-access-key" className="text-xs font-semibold">
                    Access Key ID
                  </Label>
                  <div className="relative">
                    <Input
                      id="r2-access-key"
                      type={showAccessKey ? "text" : "password"}
                      value={accessKey}
                      onChange={(e) => setAccessKey(e.target.value)}
                      placeholder="Paste new Access Key or leave masked"
                      className="h-10 rounded-xl pr-10 font-mono text-xs sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAccessKey((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1 cursor-pointer"
                      aria-label={showAccessKey ? "Hide Access Key" : "Show Access Key"}
                    >
                      {showAccessKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="r2-secret-key" className="text-xs font-semibold">
                    Secret Access Key
                  </Label>
                  <div className="relative">
                    <Input
                      id="r2-secret-key"
                      type={showSecretKey ? "text" : "password"}
                      value={secretKey}
                      onChange={(e) => setSecretKey(e.target.value)}
                      placeholder="Paste new Secret Key or leave masked"
                      className="h-10 rounded-xl pr-10 font-mono text-xs sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecretKey((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1 cursor-pointer"
                      aria-label={showSecretKey ? "Hide Secret Key" : "Show Secret Key"}
                    >
                      {showSecretKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="r2-bucket" className="text-xs font-semibold">
                    Bucket Name
                  </Label>
                  <Input
                    id="r2-bucket"
                    value={bucket}
                    onChange={(e) => setBucket(e.target.value)}
                    placeholder="emotionview"
                    className="h-10 rounded-xl text-xs sm:text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="r2-public-url" className="text-xs font-semibold">
                    Public URL <span className="text-muted-foreground font-normal">(optional)</span>
                  </Label>
                  <Input
                    id="r2-public-url"
                    value={publicUrl}
                    onChange={(e) => setPublicUrl(e.target.value)}
                    placeholder="https://pub-<hash>.r2.dev"
                    className="h-10 rounded-xl font-mono text-xs sm:text-sm"
                  />
                </div>
              </div>

              <p className="text-[11px] text-muted-foreground">
                Values containing <code className="font-mono">••••</code> remain encrypted and unchanged unless replaced with a new key.
              </p>

              {connectionStatus === "connected" && (
                <Alert className="rounded-xl border-emerald-500/50 bg-emerald-50/70 dark:bg-emerald-950/30">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <AlertTitle className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    Connection Successful
                  </AlertTitle>
                  <AlertDescription className="text-xs text-emerald-700 dark:text-emerald-400">
                    {connectionMessage || "Successfully connected to Cloudflare R2."}
                  </AlertDescription>
                </Alert>
              )}

              {connectionStatus === "disconnected" && (
                <Alert variant="destructive" className="rounded-xl">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle className="text-xs font-bold">Connection Failed</AlertTitle>
                  <AlertDescription className="text-xs">
                    {connectionMessage || "Could not connect to R2. Please check your credentials."}
                  </AlertDescription>
                </Alert>
              )}
            </>
          )}
        </CardContent>

        <CardFooter className="border-t border-border/60 bg-muted/20 px-5 py-3.5 flex flex-wrap items-center justify-end gap-2.5">
          <Button
            variant="outline"
            onClick={() => void testConnection()}
            disabled={isTesting || isLoading}
            className="h-9 rounded-xl gap-1.5 text-xs font-semibold cursor-pointer"
          >
            {isTesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <HardDrive className="h-3.5 w-3.5 text-primary" />}
            Test Connection
          </Button>
          <Button
            onClick={() => void saveConfig()}
            disabled={isSaving || isLoading}
            className="h-9 rounded-xl gap-1.5 border-0 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-xs font-bold text-white shadow-sm hover:opacity-95 cursor-pointer"
          >
            {isSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save Configuration
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
