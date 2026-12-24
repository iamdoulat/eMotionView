"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Store,
  Plus,
  Search,
  Pencil,
  Trash2,
  MapPin,
  Phone,
  Mail,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { collection, db, addDoc, updateDoc, deleteDoc, doc } from "@/lib/db";
import { cn } from "@/lib/utils";

export interface OutletRecord {
  id: string;
  name: string;
  address: string;
  phone: string;
  email: string;
  isActive: boolean;
  createdAt?: string;
}

const emptyForm = {
  name: "",
  address: "",
  phone: "",
  email: "",
  isActive: true,
};

export default function AdminOutletsPage() {
  const { toast } = useToast();
  const [outlets, setOutlets] = useState<OutletRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingOutlet, setEditingOutlet] = useState<OutletRecord | null>(null);
  const [formState, setFormState] = useState(emptyForm);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadOutlets = async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/data/outlets", { cache: "no-store" });
      const data = await res.json();
      const list = Array.isArray(data) ? data : [];
      setOutlets(
        list.map((o: any) => ({
          id: String(o._id || o.id),
          name: String(o.name || ""),
          address: String(o.address || ""),
          phone: String(o.phone || ""),
          email: String(o.email || ""),
          isActive: o.isActive !== false,
          createdAt: o.createdAt,
        }))
      );
    } catch (err) {
      console.error("Failed to fetch outlets:", err);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Could not load outlets.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadOutlets();
  }, []);

  const filteredOutlets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return outlets;
    return outlets.filter(
      (o) =>
        o.name.toLowerCase().includes(q) ||
        o.address.toLowerCase().includes(q) ||
        o.phone.toLowerCase().includes(q) ||
        o.email.toLowerCase().includes(q)
    );
  }, [outlets, searchQuery]);

  const activeCount = useMemo(() => outlets.filter((o) => o.isActive).length, [outlets]);
  const inactiveCount = outlets.length - activeCount;

  const openAddDialog = () => {
    setEditingOutlet(null);
    setFormState(emptyForm);
    setIsDialogOpen(true);
  };

  const openEditDialog = (outlet: OutletRecord) => {
    setEditingOutlet(outlet);
    setFormState({
      name: outlet.name,
      address: outlet.address,
      phone: outlet.phone,
      email: outlet.email,
      isActive: outlet.isActive,
    });
    setIsDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.name.trim()) {
      toast({
        variant: "destructive",
        title: "Outlet Name Required",
        description: "Please enter an outlet name.",
      });
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        name: formState.name.trim(),
        address: formState.address.trim(),
        phone: formState.phone.trim(),
        email: formState.email.trim(),
        isActive: Boolean(formState.isActive),
        updatedAt: new Date().toISOString(),
      };

      if (editingOutlet) {
        await updateDoc(doc(db, "outlets", editingOutlet.id), payload);
        toast({
          title: "Outlet Updated",
          description: `${payload.name} has been updated.`,
        });
      } else {
        await addDoc(collection(db, "outlets"), {
          ...payload,
          createdAt: new Date().toISOString(),
        });
        toast({
          title: "Outlet Added",
          description: `${payload.name} has been added to your outlets list.`,
        });
      }

      setIsDialogOpen(false);
      await loadOutlets();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Save Failed",
        description: err?.message || "Could not save outlet.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (outlet: OutletRecord) => {
    if (!confirm(`Delete outlet "${outlet.name}"?`)) return;
    setDeletingId(outlet.id);
    try {
      await deleteDoc(doc(db, "outlets", outlet.id));
      setOutlets((prev) => prev.filter((o) => o.id !== outlet.id));
      toast({
        title: "Outlet Deleted",
        description: `${outlet.name} has been removed.`,
      });
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Delete Failed",
        description: err?.message || "Could not delete outlet.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="rounded-2xl border border-border/80 bg-gradient-to-r from-violet-500/10 via-card to-fuchsia-500/10 p-4 sm:p-5 shadow-xs flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5 min-w-0">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-primary to-fuchsia-600 text-white shadow-md shadow-primary/25">
            <Store className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight truncate">Outlets</h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Manage physical store branches for optional per-outlet product availability.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadOutlets()}
            disabled={isLoading}
            className="h-9 gap-1.5 rounded-xl border-border/80 bg-background/80 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isLoading && "animate-spin")} />
            Refresh
          </Button>
          <Button
            size="sm"
            onClick={openAddDialog}
            className="h-9 gap-1.5 rounded-xl border-0 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-xs font-bold text-white shadow-md shadow-primary/25 hover:opacity-95 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Outlet
          </Button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid gap-3.5 sm:grid-cols-3">
        <Card className="rounded-2xl border-violet-500/25 bg-gradient-to-br from-violet-500/12 via-primary/5 to-card shadow-xs">
          <CardContent className="flex items-center gap-3.5 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white shadow-xs shadow-violet-500/25">
              <Store className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Total Outlets</p>
              <p className="text-xl font-bold text-foreground">{outlets.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-emerald-500/25 bg-gradient-to-br from-emerald-500/12 via-teal-500/5 to-card shadow-xs">
          <CardContent className="flex items-center gap-3.5 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-xs shadow-emerald-500/25">
              <CheckCircle2 className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Active Outlets</p>
              <p className="text-xl font-bold text-foreground">{activeCount}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-slate-500/25 bg-gradient-to-br from-slate-500/12 via-muted/40 to-card shadow-xs">
          <CardContent className="flex items-center gap-3.5 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-slate-500 to-slate-600 text-white shadow-xs">
              <XCircle className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Inactive Outlets</p>
              <p className="text-xl font-bold text-foreground">{inactiveCount}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Directory Card */}
      <Card className="rounded-2xl border-border/80 overflow-hidden shadow-xs">
        <CardHeader className="border-b border-border/60 bg-gradient-to-r from-violet-500/8 via-card to-fuchsia-500/8 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-bold">Outlets Directory</CardTitle>
            <CardDescription className="text-xs">
              Outlet stock quantities are optional and never affect a product&apos;s main total stock.
            </CardDescription>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, phone, address..."
              className="h-9 pl-8 text-xs rounded-xl bg-background"
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-12 flex items-center justify-center text-muted-foreground gap-2 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading outlets...
            </div>
          ) : filteredOutlets.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <Store className="h-10 w-10 mx-auto text-muted-foreground/40" />
              <p className="text-sm font-semibold text-foreground">No outlets found</p>
              <p className="text-xs text-muted-foreground">
                {searchQuery ? "Try a different search query." : "Click Add Outlet to create your first store branch."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30">
                    <TableHead className="text-xs font-semibold">Outlet Name</TableHead>
                    <TableHead className="text-xs font-semibold">Address</TableHead>
                    <TableHead className="text-xs font-semibold">Phone</TableHead>
                    <TableHead className="text-xs font-semibold">Email</TableHead>
                    <TableHead className="text-xs font-semibold">Status</TableHead>
                    <TableHead className="text-xs font-semibold text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredOutlets.map((outlet) => (
                    <TableRow key={outlet.id} className="hover:bg-muted/20">
                      <TableCell className="font-semibold text-sm">
                        <div className="flex items-center gap-2">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            <Store className="h-4 w-4" />
                          </span>
                          <span>{outlet.name}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[260px]">
                        {outlet.address ? (
                          <span className="inline-flex items-start gap-1">
                            <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5 text-muted-foreground/70" />
                            <span>{outlet.address}</span>
                          </span>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {outlet.phone ? (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3.5 w-3.5 text-muted-foreground/70" />
                            {outlet.phone}
                          </span>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {outlet.email ? (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="h-3.5 w-3.5 text-muted-foreground/70" />
                            {outlet.email}
                          </span>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={outlet.isActive ? "default" : "secondary"}
                          className={cn(
                            "text-[11px] font-semibold",
                            outlet.isActive && "bg-emerald-600 hover:bg-emerald-600 text-white"
                          )}
                        >
                          {outlet.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="outline"
                            size="icon"
                            onClick={() => openEditDialog(outlet)}
                            className="h-8 w-8 rounded-lg cursor-pointer"
                            aria-label={`Edit ${outlet.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="outline"
                            size="icon"
                            onClick={() => void handleDelete(outlet)}
                            disabled={deletingId === outlet.id}
                            className="h-8 w-8 rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                            aria-label={`Delete ${outlet.name}`}
                          >
                            {deletingId === outlet.id ? (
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
        </CardContent>
      </Card>

      {/* Add / Edit Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[480px] rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Store className="h-5 w-5 text-primary" />
              {editingOutlet ? "Edit Outlet" : "Add New Outlet"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Enter branch details. Active outlets appear in Product Price &amp; Stock settings and on product pages.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="outlet-name" className="text-xs font-semibold">
                Outlet Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="outlet-name"
                value={formState.name}
                onChange={(e) => setFormState((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Bashundhara City Branch"
                required
                className="h-10 rounded-xl"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="outlet-address" className="text-xs font-semibold">
                Address
              </Label>
              <Textarea
                id="outlet-address"
                value={formState.address}
                onChange={(e) => setFormState((p) => ({ ...p, address: e.target.value }))}
                placeholder="Level 5, Block B, Shop 12..."
                rows={2}
                className="rounded-xl"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="outlet-phone" className="text-xs font-semibold">
                  Phone
                </Label>
                <Input
                  id="outlet-phone"
                  value={formState.phone}
                  onChange={(e) => setFormState((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="+8801XXXXXXXXX"
                  className="h-10 rounded-xl"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="outlet-email" className="text-xs font-semibold">
                  Email
                </Label>
                <Input
                  id="outlet-email"
                  type="email"
                  value={formState.email}
                  onChange={(e) => setFormState((p) => ({ ...p, email: e.target.value }))}
                  placeholder="branch@store.com"
                  className="h-10 rounded-xl"
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border bg-muted/30 p-3">
              <div>
                <Label htmlFor="outlet-active" className="text-xs font-semibold">
                  Active Status
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  Show this outlet on storefront availability lists.
                </p>
              </div>
              <Switch
                id="outlet-active"
                checked={formState.isActive}
                onCheckedChange={(checked) => setFormState((p) => ({ ...p, isActive: checked }))}
              />
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsDialogOpen(false)}
                className="rounded-xl cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSaving}
                className="rounded-xl border-0 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white font-semibold shadow-sm hover:opacity-95 cursor-pointer"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : editingOutlet ? (
                  "Update Outlet"
                ) : (
                  "Save Outlet"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
