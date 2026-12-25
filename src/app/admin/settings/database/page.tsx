"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Database,
  Download,
  HardDriveDownload,
  Layers,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { getAuthHeaders } from "@/lib/client-auth";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

interface BackupItem {
  id: string;
  filename: string;
  label: string;
  dbName: string;
  collectionsCount: number;
  documentsCount: number;
  sizeBytes: number;
  uncompressedBytes?: number;
  createdAt: string;
  createdBy: string;
  status: "ready" | "missing";
  fileExists: boolean;
}

interface DbOverview {
  dbName: string;
  totalCollections: number;
  totalDocuments: number;
  dataSizeBytes: number;
  storageSizeBytes: number;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(val >= 100 || idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export default function DatabaseSettingsPage() {
  const [mongoUri, setMongoUri] = useState("");
  const [mongoDb, setMongoDb] = useState("");
  const [connectionStatus, setConnectionStatus] = useState<"unknown" | "connected" | "disconnected">("unknown");
  const [connectionMessage, setConnectionMessage] = useState("");
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isTesting, setIsTesting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Backups & Restore state
  const [overview, setOverview] = useState<DbOverview | null>(null);
  const [backups, setBackups] = useState<BackupItem[]>([]);
  const [isLoadingBackups, setIsLoadingBackups] = useState(true);
  const [backupLabel, setBackupLabel] = useState("");
  const [isCreatingBackup, setIsCreatingBackup] = useState(false);
  const [restoreMode, setRestoreMode] = useState<"replace" | "merge">("replace");
  const [restoreTarget, setRestoreTarget] = useState<BackupItem | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [isConfirmUploadOpen, setIsConfirmUploadOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const { toast } = useToast();

  const runConnectionTest = useCallback(async (uri: string, db: string) => {
    setIsTesting(true);
    setConnectionMessage("");
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/admin/test-db", {
        method: "POST",
        headers,
        credentials: "same-origin",
        body: JSON.stringify({ uri, db }),
      });
      const data = await res.json();
      if (data.success) {
        setConnectionStatus("connected");
        setLatencyMs(typeof data.latency === "number" ? data.latency : null);
        setConnectionMessage(
          `Successfully connected to MongoDB database "${data.dbName || db || "default"}"${
            typeof data.latency === "number" ? ` (${data.latency}ms)` : ""
          }.`
        );
      } else {
        setConnectionStatus("disconnected");
        setLatencyMs(null);
        setConnectionMessage(data.error || "Could not connect to MongoDB. Check your URI and network access.");
      }
    } catch (err: any) {
      setConnectionStatus("disconnected");
      setLatencyMs(null);
      setConnectionMessage(err?.message || "Network error while testing MongoDB connection.");
    } finally {
      setIsTesting(false);
    }
  }, []);

  const loadBackupsAndOverview = useCallback(async () => {
    setIsLoadingBackups(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/admin/db-backups", {
        headers,
        cache: "no-store",
        credentials: "same-origin",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to load database backups.");
      }
      setBackups(Array.isArray(data.backups) ? data.backups : []);
      if (data.overview) setOverview(data.overview);
    } catch (err: any) {
      console.error("Load backups error:", err);
      toast({
        variant: "destructive",
        title: "Backup List Error",
        description: err?.message || "Could not load generated database backups.",
      });
    } finally {
      setIsLoadingBackups(false);
    }
  }, [toast]);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    try {
      const headers = await getAuthHeaders();
      const envRes = await fetch("/api/admin/load-env", {
        headers,
        cache: "no-store",
        credentials: "same-origin",
      });
      const envData = await envRes.json();
      let uri = "";
      let db = "";
      if (envData.success && envData.vars) {
        if (envData.vars.MONGODB_URI) uri = envData.vars.MONGODB_URI;
        if (envData.vars.MONGODB_DB) db = envData.vars.MONGODB_DB;
      }
      setMongoUri(uri);
      setMongoDb(db);
      await Promise.all([
        uri ? runConnectionTest(uri, db) : Promise.resolve(),
        loadBackupsAndOverview(),
      ]);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Load Failed",
        description: err?.message || "Could not load database settings.",
      });
    } finally {
      setIsLoading(false);
    }
  }, [loadBackupsAndOverview, runConnectionTest, toast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const testConnection = () => runConnectionTest(mongoUri, mongoDb);

  const saveConfig = async () => {
    setIsSaving(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/admin/save-env", {
        method: "POST",
        headers,
        credentials: "same-origin",
        body: JSON.stringify({ vars: { MONGODB_URI: mongoUri, MONGODB_DB: mongoDb } }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to save database settings");
      }

      const reloadRes = await fetch("/api/admin/load-env", {
        headers,
        cache: "no-store",
        credentials: "same-origin",
      });
      const reloadData = await reloadRes.json();
      const nextUri = reloadData?.vars?.MONGODB_URI || mongoUri;
      if (reloadData.success && reloadData.vars?.MONGODB_URI) {
        setMongoUri(reloadData.vars.MONGODB_URI);
      }

      toast({
        title: "Database Credentials Encrypted & Saved",
        description: "MongoDB connection string is stored with AES-256-GCM encryption.",
      });
      await runConnectionTest(nextUri, mongoDb);
      await loadBackupsAndOverview();
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Save Failed",
        description: error?.message || "Could not save database configuration.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateBackup = async () => {
    setIsCreatingBackup(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/admin/db-backups", {
        method: "POST",
        headers,
        credentials: "same-origin",
        body: JSON.stringify({ label: backupLabel.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Backup creation failed.");
      }
      setBackupLabel("");
      setBackups(Array.isArray(data.backups) ? data.backups : []);
      if (data.overview) setOverview(data.overview);
      toast({
        title: "Database Backup Created",
        description: `Saved ${data.backup.documentsCount.toLocaleString()} documents across ${data.backup.collectionsCount} collections (${formatBytes(data.backup.sizeBytes)}).`,
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Backup Failed",
        description: err?.message || "Could not create database backup.",
      });
    } finally {
      setIsCreatingBackup(false);
    }
  };

  const handleDownloadBackup = async (item: BackupItem) => {
    setDownloadingId(item.id);
    try {
      const headers = await getAuthHeaders();
      delete headers["Content-Type"];
      const res = await fetch(`/api/admin/db-backups/${encodeURIComponent(item.id)}/download`, {
        headers,
        credentials: "same-origin",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Could not download backup archive.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = item.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Download Failed",
        description: err?.message || "Could not download backup file.",
      });
    } finally {
      setDownloadingId(null);
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return;
    setIsRestoring(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/admin/db-backups/restore", {
        method: "POST",
        headers,
        credentials: "same-origin",
        body: JSON.stringify({ id: restoreTarget.id, mode: restoreMode }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Restore failed.");
      }
      if (data.overview) setOverview(data.overview);
      if (Array.isArray(data.backups)) setBackups(data.backups);
      toast({
        title: "Database Restored Successfully",
        description: `Restored ${data.result.documentsRestored.toLocaleString()} documents across ${data.result.collectionsRestored} collections (${restoreMode}).`,
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Restore Failed",
        description: err?.message || "Could not restore database from backup.",
      });
    } finally {
      setIsRestoring(false);
      setRestoreTarget(null);
    }
  };

  const handleConfirmUploadRestore = async () => {
    if (!uploadFile) return;
    setIsRestoring(true);
    try {
      const authHeaders = await getAuthHeaders();
      delete authHeaders["Content-Type"];
      const formData = new FormData();
      formData.append("file", uploadFile);
      formData.append("mode", restoreMode);

      const res = await fetch("/api/admin/db-backups/restore", {
        method: "POST",
        headers: authHeaders,
        credentials: "same-origin",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Upload restore failed.");
      }
      if (data.overview) setOverview(data.overview);
      if (Array.isArray(data.backups)) setBackups(data.backups);
      toast({
        title: "Database Restored from File",
        description: `Restored ${data.result.documentsRestored.toLocaleString()} documents across ${data.result.collectionsRestored} collections (${restoreMode}).`,
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Restore Failed",
        description: err?.message || "Could not restore uploaded backup file.",
      });
    } finally {
      setIsRestoring(false);
      setIsConfirmUploadOpen(false);
      setUploadFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDeleteBackup = async (item: BackupItem) => {
    if (!confirm(`Delete backup "${item.label}" (${item.filename})?`)) return;
    setDeletingId(item.id);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/admin/db-backups?id=${encodeURIComponent(item.id)}`, {
        method: "DELETE",
        headers,
        credentials: "same-origin",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to delete backup.");
      }
      setBackups(Array.isArray(data.backups) ? data.backups : []);
      toast({
        title: "Backup Deleted",
        description: `${item.filename} has been removed.`,
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Delete Failed",
        description: err?.message || "Could not delete backup.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="rounded-2xl border border-border/80 bg-gradient-to-r from-violet-500/10 via-card to-emerald-500/10 p-4 sm:p-5 shadow-xs flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5 min-w-0">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-primary to-emerald-600 text-white shadow-md shadow-primary/25">
            <Database className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight truncate">Database Settings</h1>
              <Badge
                variant="outline"
                className="gap-1 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold"
              >
                <ShieldCheck className="h-3 w-3" />
                AES-256-GCM
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Configure MongoDB connection, inspect live database stats, and create or restore backups.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadAll()}
            disabled={isLoading || isTesting || isLoadingBackups}
            className="h-9 gap-1.5 rounded-xl bg-background/80 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", (isLoading || isTesting || isLoadingBackups) && "animate-spin")} />
            Refresh
          </Button>
          <Button
            size="sm"
            onClick={() => void handleCreateBackup()}
            disabled={isCreatingBackup || connectionStatus === "disconnected"}
            className="h-9 gap-1.5 rounded-xl border-0 bg-gradient-to-r from-emerald-500 via-teal-600 to-cyan-600 text-xs font-bold text-white shadow-md shadow-emerald-500/25 hover:opacity-95 cursor-pointer"
          >
            {isCreatingBackup ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <HardDriveDownload className="h-3.5 w-3.5" />}
            Create Backup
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
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">Connection</p>
              <p className="text-lg font-extrabold truncate">
                {connectionStatus === "connected"
                  ? "Connected"
                  : connectionStatus === "disconnected"
                    ? "Disconnected"
                    : "Not Tested"}
              </p>
              {latencyMs !== null && connectionStatus === "connected" && (
                <p className="text-[10px] text-white/80 font-mono">{latencyMs}ms ping</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-0 bg-gradient-to-br from-violet-600 via-indigo-600 to-purple-700 text-white shadow-md shadow-violet-500/25">
          <CardContent className="flex items-center gap-3.5 p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm border border-white/25">
              <Layers className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">Collections</p>
              <p className="text-2xl font-extrabold">{overview ? overview.totalCollections : "—"}</p>
              <p className="text-[10px] text-white/80 truncate">
                {overview ? `${overview.totalDocuments.toLocaleString()} documents` : "Loading..."}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-0 bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-700 text-white shadow-md shadow-sky-500/25">
          <CardContent className="flex items-center gap-3.5 p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm border border-white/25">
              <Database className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">Database Size</p>
              <p className="text-2xl font-extrabold">{overview ? formatBytes(overview.dataSizeBytes) : "—"}</p>
              <p className="text-[10px] text-white/80 truncate">
                {overview?.dbName || mongoDb || "emotionview"}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-0 bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 text-white shadow-md shadow-amber-500/25">
          <CardContent className="flex items-center gap-3.5 p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm border border-white/25">
              <Archive className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">Saved Backups</p>
              <p className="text-2xl font-extrabold">{backups.length}</p>
              <p className="text-[10px] text-white/80 truncate">
                {backups.length > 0
                  ? formatBytes(backups.reduce((sum, b) => sum + (b.sizeBytes || 0), 0))
                  : "No backups yet"}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* MongoDB Connection Card */}
      <Card className="rounded-2xl border-border/80 overflow-hidden shadow-xs">
        <CardHeader className="border-b border-border/60 bg-gradient-to-r from-violet-500/10 via-card to-indigo-500/10 px-5 py-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2.5 text-base font-bold">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-xs">
                  <Database className="h-3.5 w-3.5" />
                </span>
                MongoDB Connection
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Credentials inside MongoDB URIs are encrypted at rest and masked in UI responses.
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
                  ? "Disconnected"
                  : "Not Tested"}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 pt-5">
          {isLoading ? (
            <div className="py-8 flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading database configuration...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-8 space-y-1.5">
                  <Label htmlFor="mongo-uri" className="text-xs font-semibold">
                    MongoDB URI
                  </Label>
                  <Input
                    id="mongo-uri"
                    value={mongoUri}
                    onChange={(e) => setMongoUri(e.target.value)}
                    placeholder="mongodb+srv://user:password@cluster.mongodb.net"
                    className="h-10 rounded-xl font-mono text-xs sm:text-sm"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Passwords displayed as <code className="font-mono">••••••••</code> remain encrypted and unchanged unless replaced.
                  </p>
                </div>

                <div className="lg:col-span-4 space-y-1.5">
                  <Label htmlFor="mongo-db" className="text-xs font-semibold">
                    Database Name
                  </Label>
                  <Input
                    id="mongo-db"
                    value={mongoDb}
                    onChange={(e) => setMongoDb(e.target.value)}
                    placeholder="emotionview"
                    className="h-10 rounded-xl text-xs sm:text-sm"
                  />
                </div>
              </div>

              {connectionStatus === "connected" && (
                <Alert className="rounded-xl border-emerald-500/50 bg-emerald-50/70 dark:bg-emerald-950/30">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <AlertTitle className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    Connection Successful
                  </AlertTitle>
                  <AlertDescription className="text-xs text-emerald-700 dark:text-emerald-400">
                    {connectionMessage || "Successfully connected to MongoDB."}
                  </AlertDescription>
                </Alert>
              )}

              {connectionStatus === "disconnected" && (
                <Alert variant="destructive" className="rounded-xl">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle className="text-xs font-bold">Connection Failed</AlertTitle>
                  <AlertDescription className="text-xs">
                    {connectionMessage || "Could not connect to MongoDB. Please check your URI and try again."}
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
            {isTesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Database className="h-3.5 w-3.5 text-primary" />}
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

      {/* Database Backup & Restore Card */}
      <Card className="rounded-2xl border-border/80 overflow-hidden shadow-xs">
        <CardHeader className="border-b border-border/60 bg-gradient-to-r from-emerald-500/10 via-card to-amber-500/10 px-5 py-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2.5 text-base font-bold">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-xs">
                  <Archive className="h-3.5 w-3.5" />
                </span>
                Database Backup &amp; Restore
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Generate lossless gzip-compressed MongoDB backups (EJSON), download them, or restore from any snapshot or uploaded file.
              </CardDescription>
            </div>
            <Badge variant="outline" className="w-fit text-[11px] font-semibold">
              {backups.length} backup{backups.length === 1 ? "" : "s"}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-5 pt-5">
          {/* Action Toolbar */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5">
            {/* Create Backup */}
            <div className="xl:col-span-6 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5 space-y-2.5">
              <p className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <HardDriveDownload className="h-3.5 w-3.5 text-emerald-600" /> Create New Snapshot
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  value={backupLabel}
                  onChange={(e) => setBackupLabel(e.target.value)}
                  placeholder="Optional label (e.g. Before major update)"
                  className="h-9 rounded-xl text-xs bg-background flex-1"
                />
                <Button
                  type="button"
                  onClick={() => void handleCreateBackup()}
                  disabled={isCreatingBackup || connectionStatus === "disconnected"}
                  className="h-9 rounded-xl gap-1.5 border-0 bg-gradient-to-r from-emerald-500 to-teal-600 text-xs font-bold text-white shadow-sm hover:opacity-95 shrink-0 cursor-pointer"
                >
                  {isCreatingBackup ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <HardDriveDownload className="h-3.5 w-3.5" />}
                  Generate Backup
                </Button>
              </div>
            </div>

            {/* Upload & Restore */}
            <div className="xl:col-span-6 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3.5 space-y-2.5">
              <p className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <Upload className="h-3.5 w-3.5 text-amber-600" /> Restore from File (.json.gz / .json)
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <Select value={restoreMode} onValueChange={(v: "replace" | "merge") => setRestoreMode(v)}>
                  <SelectTrigger className="h-9 w-full sm:w-32 rounded-xl text-xs bg-background shrink-0">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="replace">Replace All</SelectItem>
                    <SelectItem value="merge">Merge Upsert</SelectItem>
                  </SelectContent>
                </Select>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".gz,.json,application/gzip,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    if (f) {
                      setUploadFile(f);
                      setIsConfirmUploadOpen(true);
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isRestoring}
                  className="h-9 rounded-xl gap-1.5 border-amber-500/40 bg-background text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 flex-1 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload &amp; Restore Backup
                </Button>
              </div>
            </div>
          </div>

          {/* Generated Backups Table */}
          <div className="rounded-xl border border-border/80 overflow-hidden">
            <div className="px-4 py-2.5 bg-muted/40 border-b border-border/70 flex items-center justify-between">
              <span className="text-xs font-bold text-foreground">Generated Backups List</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void loadBackupsAndOverview()}
                disabled={isLoadingBackups}
                className="h-7 px-2 text-[11px] gap-1 cursor-pointer"
              >
                <RefreshCw className={cn("h-3 w-3", isLoadingBackups && "animate-spin")} />
                Reload List
              </Button>
            </div>

            {isLoadingBackups ? (
              <div className="p-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading generated backups...
              </div>
            ) : backups.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Archive className="h-9 w-9 mx-auto text-muted-foreground/40" />
                <p className="text-sm font-semibold text-foreground">No backups generated yet</p>
                <p className="text-xs text-muted-foreground">
                  Click <strong>Generate Backup</strong> above to create your first downloadable MongoDB snapshot.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/20">
                      <TableHead className="text-xs font-semibold">Backup Label / File</TableHead>
                      <TableHead className="text-xs font-semibold">Created</TableHead>
                      <TableHead className="text-xs font-semibold">Collections / Docs</TableHead>
                      <TableHead className="text-xs font-semibold">Size</TableHead>
                      <TableHead className="text-xs font-semibold">Status</TableHead>
                      <TableHead className="text-xs font-semibold text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {backups.map((item) => (
                      <TableRow key={item.id} className="hover:bg-muted/20">
                        <TableCell>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-foreground truncate max-w-[260px]">
                              {item.label}
                            </p>
                            <p className="text-[10px] font-mono text-muted-foreground truncate max-w-[260px]">
                              {item.filename}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          <p className="text-foreground font-medium">
                            {new Date(item.createdAt).toLocaleString()}
                          </p>
                          <p className="text-[10px] truncate max-w-[160px]">{item.createdBy}</p>
                        </TableCell>
                        <TableCell className="text-xs whitespace-nowrap">
                          <span className="font-semibold text-foreground">{item.collectionsCount}</span> colls ·{" "}
                          <span className="font-semibold text-foreground">
                            {item.documentsCount.toLocaleString()}
                          </span>{" "}
                          docs
                        </TableCell>
                        <TableCell className="text-xs font-mono font-semibold whitespace-nowrap">
                          {formatBytes(item.sizeBytes)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={item.fileExists ? "default" : "destructive"}
                            className={cn(
                              "text-[10px] font-bold uppercase",
                              item.fileExists && "bg-emerald-600 hover:bg-emerald-600 text-white"
                            )}
                          >
                            {item.fileExists ? "Ready" : "Missing"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={!item.fileExists || isRestoring}
                              onClick={() => setRestoreTarget(item)}
                              className="h-8 gap-1 rounded-lg text-[11px] font-semibold border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" /> Restore
                            </Button>
                            <Button
                              variant="outline"
                              size="icon"
                              disabled={!item.fileExists || downloadingId === item.id}
                              onClick={() => void handleDownloadBackup(item)}
                              className="h-8 w-8 rounded-lg cursor-pointer"
                              title="Download backup archive"
                              aria-label={`Download ${item.filename}`}
                            >
                              {downloadingId === item.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Download className="h-3.5 w-3.5 text-primary" />
                              )}
                            </Button>
                            <Button
                              variant="outline"
                              size="icon"
                              disabled={deletingId === item.id}
                              onClick={() => void handleDeleteBackup(item)}
                              className="h-8 w-8 rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                              title="Delete backup"
                              aria-label={`Delete ${item.filename}`}
                            >
                              {deletingId === item.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Confirm Restore from Saved Backup */}
      <AlertDialog open={Boolean(restoreTarget)} onOpenChange={(open) => !open && setRestoreTarget(null)}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <RotateCcw className="h-5 w-5 text-amber-500" /> Restore Database Backup?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs space-y-2">
              <span className="block">
                You are about to restore <strong>{restoreTarget?.label}</strong> ({restoreTarget?.collectionsCount} collections,{" "}
                {restoreTarget?.documentsCount.toLocaleString()} documents).
              </span>
              <span className="block pt-1">
                Mode:{" "}
                <strong className={restoreMode === "replace" ? "text-destructive" : "text-primary"}>
                  {restoreMode === "replace"
                    ? "Replace All (clears each backed-up collection before importing)"
                    : "Merge Upsert (updates matching _id records without deleting others)"}
                </strong>
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-1">
            <Label className="text-xs font-semibold">Restore Mode</Label>
            <Select value={restoreMode} onValueChange={(v: "replace" | "merge") => setRestoreMode(v)}>
              <SelectTrigger className="h-9 mt-1 rounded-xl text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="replace">Replace All (Recommended for full rollback)</SelectItem>
                <SelectItem value="merge">Merge Upsert (Keep newer records)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={isRestoring}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmRestore();
              }}
              className="rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-white border-0"
            >
              {isRestoring ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Confirm Restore
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirm Restore from Uploaded File */}
      <AlertDialog
        open={isConfirmUploadOpen}
        onOpenChange={(open) => {
          if (!open) {
            setIsConfirmUploadOpen(false);
            setUploadFile(null);
            if (fileInputRef.current) fileInputRef.current.value = "";
          }
        }}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Upload className="h-5 w-5 text-amber-500" /> Restore from Uploaded File?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs space-y-1.5">
              <span className="block">
                File: <strong className="font-mono">{uploadFile?.name}</strong> ({formatBytes(uploadFile?.size || 0)})
              </span>
              <span className="block">
                Restore mode: <strong>{restoreMode === "replace" ? "Replace All" : "Merge Upsert"}</strong>
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={isRestoring}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmUploadRestore();
              }}
              className="rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 text-white border-0"
            >
              {isRestoring ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Start Restore
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
