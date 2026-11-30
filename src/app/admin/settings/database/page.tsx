"use client";

import { useState, useEffect } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { AlertCircle, CheckCircle2, Database, Loader2, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { auth } from "@/lib/firebase";
import { useToast } from "@/hooks/use-toast";

async function getBearerHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  try {
    if (auth?.currentUser) {
      const token = await auth.currentUser.getIdToken();
      if (token) headers["Authorization"] = `Bearer ${token}`;
    }
  } catch {}
  return headers;
}

export default function DatabaseSettingsPage() {
  const [mongoUri, setMongoUri] = useState("");
  const [mongoDb, setMongoDb] = useState("");
  const [connectionStatus, setConnectionStatus] = useState<'unknown' | 'connected' | 'disconnected'>('unknown');
  const [isTesting, setIsTesting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    (async () => {
      let uri = '';
      let db = '';
      try {
        const headers = await getBearerHeaders();
        const envRes = await fetch('/api/admin/load-env', { headers });
        const envData = await envRes.json();
        if (envData.success && envData.vars) {
          if (envData.vars.MONGODB_URI) uri = envData.vars.MONGODB_URI;
          if (envData.vars.MONGODB_DB) db = envData.vars.MONGODB_DB;
        }
      } catch {}
      setMongoUri(uri);
      setMongoDb(db);
      if (uri) await runConnectionTest(uri, db);
    })();
  }, []);

  const runConnectionTest = async (uri: string, db: string) => {
    setIsTesting(true);
    try {
      const headers = await getBearerHeaders();
      const res = await fetch('/api/admin/test-db', {
        method: 'POST',
        headers,
        body: JSON.stringify({ uri, db }),
      });
      const data = await res.json();
      setConnectionStatus(data.success ? 'connected' : 'disconnected');
    } catch {
      setConnectionStatus('disconnected');
    } finally {
      setIsTesting(false);
    }
  };

  const testConnection = () => runConnectionTest(mongoUri, mongoDb);

  const saveConfig = async () => {
    setIsSaving(true);
    try {
      const headers = await getBearerHeaders();
      const res = await fetch('/api/admin/save-env', {
        method: 'POST',
        headers,
        body: JSON.stringify({ vars: { MONGODB_URI: mongoUri, MONGODB_DB: mongoDb } }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to save database settings');
      }
      // Reload masked display after encryption
      const reloadRes = await fetch('/api/admin/load-env', { headers });
      const reloadData = await reloadRes.json();
      if (reloadData.success && reloadData.vars?.MONGODB_URI) {
        setMongoUri(reloadData.vars.MONGODB_URI);
      }
      toast({
        title: "Database Credentials Encrypted & Saved",
        description: "MongoDB connection string is stored with AES-256-GCM encryption.",
      });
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Database Settings</h1>
          <p className="text-muted-foreground">Configure MongoDB connection for the application.</p>
        </div>
        <Badge variant="outline" className="gap-1.5 border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
          <ShieldCheck className="h-3.5 w-3.5" />
          AES-256-GCM Encrypted at Rest
        </Badge>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>MongoDB Connection</CardTitle>
              <CardDescription>
                Credentials inside MongoDB URIs are encrypted at rest and masked in UI responses.
              </CardDescription>
            </div>
            <Badge variant={connectionStatus === 'connected' ? 'default' : connectionStatus === 'disconnected' ? 'destructive' : 'secondary'}>
              {connectionStatus === 'connected' ? 'Connected' : connectionStatus === 'disconnected' ? 'Disconnected' : 'Not Tested'}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="mongo-uri">MongoDB URI</Label>
            <Input
              id="mongo-uri"
              value={mongoUri}
              onChange={(e) => setMongoUri(e.target.value)}
              placeholder="mongodb+srv://user:password@cluster.mongodb.net"
            />
            <p className="text-xs text-muted-foreground">
              Passwords displayed as <code className="font-mono">••••••••</code> remain encrypted and unchanged unless replaced.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="mongo-db">Database Name</Label>
            <Input
              id="mongo-db"
              value={mongoDb}
              onChange={(e) => setMongoDb(e.target.value)}
              placeholder="emotionview"
            />
          </div>
          {connectionStatus === 'connected' && (
            <Alert variant="default" className="border-green-500 bg-green-50 dark:bg-green-950">
              <CheckCircle2 className="h-4 w-4 text-green-600" />
              <AlertTitle>Connection Successful</AlertTitle>
              <AlertDescription>Successfully connected to MongoDB.</AlertDescription>
            </Alert>
          )}
          {connectionStatus === 'disconnected' && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Connection Failed</AlertTitle>
              <AlertDescription>Could not connect to MongoDB. Please check your URI and try again.</AlertDescription>
            </Alert>
          )}
        </CardContent>
        <CardFooter className="flex gap-4">
          <Button variant="outline" onClick={testConnection} disabled={isTesting}>
            {isTesting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            <Database className="mr-2 h-4 w-4" />
            Test Connection
          </Button>
          <Button onClick={saveConfig} disabled={isSaving}>
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save Configuration
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
