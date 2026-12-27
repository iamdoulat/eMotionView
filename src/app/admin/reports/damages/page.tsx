"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Plus, Trash2, PackageX, Loader2, CalendarDays, Package } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useCurrency } from "@/hooks/use-currency";
import { useToast } from "@/hooks/use-toast";
import { addDoc, collection, db, deleteDoc, doc } from "@/lib/db";
import {
  ReportsPageHeader,
  ReportStatCard,
  useReportPeriod,
} from "@/components/admin/reports/report-shell";
import {
  MONTH_SHORT,
  downloadCsv,
  fetchCollection,
  formatReportDate,
  getPeriodLabel,
  getRecordDate,
  isRecordInPeriod,
  safeNumber,
} from "@/lib/reports";

const DAMAGE_REASONS = [
  "Damaged in Transit",
  "Broken / Defective",
  "Expired",
  "Lost / Missing",
  "Customer Return Damage",
  "Theft",
  "Other",
];

function todayInputValue(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function AdminDamagesReportPage() {
  const { formatPrice } = useCurrency();
  const { toast } = useToast();
  const [period, setPeriod] = useReportPeriod();
  const [damages, setDamages] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const [productId, setProductId] = useState("");
  const [productName, setProductName] = useState("");
  const [sku, setSku] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unitCost, setUnitCost] = useState("");
  const [reason, setReason] = useState(DAMAGE_REASONS[0]);
  const [date, setDate] = useState(todayInputValue());
  const [notes, setNotes] = useState("");

  const loadData = useCallback(async (manual = false) => {
    if (manual) setIsRefreshing(true);
    else setIsLoading(true);
    try {
      const [damagesData, productsData] = await Promise.all([
        fetchCollection("damages"),
        fetchCollection("products"),
      ]);
      setDamages(damagesData);
      setProducts(productsData);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const periodDamages = useMemo(() => {
    return damages
      .filter((d) => isRecordInPeriod(d, period))
      .sort((a, b) => (getRecordDate(b)?.getTime() ?? 0) - (getRecordDate(a)?.getTime() ?? 0));
  }, [damages, period]);

  const getLoss = (d: any): number =>
    d.lossValue !== undefined && d.lossValue !== null && d.lossValue !== ""
      ? safeNumber(d.lossValue)
      : safeNumber(d.quantity) * safeNumber(d.unitCost);

  const totalLoss = periodDamages.reduce((sum, d) => sum + getLoss(d), 0);
  const totalUnits = periodDamages.reduce((sum, d) => sum + safeNumber(d.quantity), 0);

  const reasonRows = useMemo(() => {
    const map: Record<string, { count: number; units: number; loss: number }> = {};
    for (const d of periodDamages) {
      const key = String(d.reason || "Other");
      if (!map[key]) map[key] = { count: 0, units: 0, loss: 0 };
      map[key].count += 1;
      map[key].units += safeNumber(d.quantity);
      map[key].loss += getLoss(d);
    }
    return Object.entries(map)
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.loss - a.loss);
  }, [periodDamages]);

  const monthlyRows = useMemo(() => {
    const rows = MONTH_SHORT.map((label) => ({ label, units: 0, loss: 0 }));
    for (const d of damages) {
      const dt = getRecordDate(d);
      if (!dt || dt.getFullYear() !== period.year) continue;
      rows[dt.getMonth()].units += safeNumber(d.quantity);
      rows[dt.getMonth()].loss += getLoss(d);
    }
    return rows;
  }, [damages, period.year]);

  const openAddDialog = () => {
    setProductId("");
    setProductName("");
    setSku("");
    setQuantity("1");
    setUnitCost("");
    setReason(DAMAGE_REASONS[0]);
    if (period.type === "monthly") {
      const now = new Date();
      const lastDay = new Date(period.year, period.month + 1, 0).getDate();
      const day = Math.min(now.getDate(), lastDay);
      setDate(`${period.year}-${String(period.month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
    } else {
      setDate(todayInputValue());
    }
    setNotes("");
    setDialogOpen(true);
  };

  const handleProductSelect = (value: string) => {
    setProductId(value);
    const prod = products.find((p) => String(p.id || p._id) === value);
    if (prod) {
      setProductName(String(prod.name || ""));
      setSku(String(prod.sku || ""));
      if (!unitCost) setUnitCost(String(Number(prod.price) || 0));
    }
  };

  const handleAddDamage = async () => {
    const cleanName = productName.trim();
    const cleanQty = Math.max(1, Math.floor(Number(quantity) || 0));
    const cleanUnitCost = Math.max(0, Number(unitCost) || 0);
    if (!cleanName) {
      toast({ variant: "destructive", title: "Product required", description: "Select or enter the damaged product." });
      return;
    }
    if (!Number.isFinite(cleanQty) || cleanQty <= 0) {
      toast({ variant: "destructive", title: "Invalid quantity", description: "Quantity must be at least 1." });
      return;
    }
    if (!date) {
      toast({ variant: "destructive", title: "Date required", description: "Choose the damage date." });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        productId: productId || "",
        productName: cleanName,
        sku: sku.trim(),
        quantity: cleanQty,
        unitCost: cleanUnitCost,
        lossValue: cleanQty * cleanUnitCost,
        reason: reason || "Other",
        date,
        notes: notes.trim(),
        createdAt: new Date().toISOString(),
      };
      await addDoc(collection(db, "damages"), payload);
      setDialogOpen(false);
      toast({
        title: "Damage Recorded",
        description: `${cleanName} • ${cleanQty} unit(s) • ${formatPrice(payload.lossValue)}`,
      });
      await loadData(true);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Could not save damage",
        description: err?.message || "Please try again.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (entry: any) => {
    const id = String(entry.id || entry._id || "");
    if (!id) return;
    setDeletingId(id);
    try {
      await deleteDoc(doc(db, "damages", id));
      toast({ title: "Damage Entry Deleted", description: entry.productName || "Damage entry removed." });
      await loadData(true);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Delete failed",
        description: err?.message || "Could not delete damage entry.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleExport = () => {
    const rows: Array<Array<unknown>> = [
      ["Damages Report", getPeriodLabel(period)],
      ["Total Loss Value", totalLoss],
      ["Total Damaged Units", totalUnits],
      ["Entries", periodDamages.length],
      [],
      ["Date", "Product", "SKU", "Quantity", "Unit Cost", "Loss Value", "Reason", "Notes"],
      ...periodDamages.map((d) => [
        formatReportDate(getRecordDate(d)),
        d.productName || "",
        d.sku || "",
        safeNumber(d.quantity),
        safeNumber(d.unitCost),
        getLoss(d),
        d.reason || "Other",
        d.notes || "",
      ]),
    ];
    downloadCsv(
      `damage-report-${period.type}-${period.year}${period.type === "monthly" ? `-${period.month + 1}` : ""}.csv`,
      ["Field", "Value"],
      rows
    );
  };

  return (
    <div className="space-y-4 pb-10">
      <ReportsPageHeader
        title="Damage & Loss Report"
        description="Record damaged, expired, lost or stolen stock and estimate loss value."
        icon={<AlertTriangle className="h-4.5 w-4.5" />}
        period={period}
        onPeriodChange={setPeriod}
        onExport={handleExport}
        onRefresh={() => void loadData(true)}
        refreshing={isRefreshing}
        extra={
          <Button
            type="button"
            size="sm"
            onClick={openAddDialog}
            className="h-8 rounded-xl text-xs font-semibold gap-1.5 bg-gradient-to-r from-rose-500 to-red-600 text-white border-0 shadow-xs hover:opacity-95"
          >
            <Plus className="h-3.5 w-3.5" />
            Record Damage
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <ReportStatCard
          title="Total Loss Value"
          value={formatPrice(totalLoss)}
          sub={getPeriodLabel(period)}
          icon={<PackageX className="h-4 w-4" />}
          tone="rose"
          loading={isLoading}
        />
        <ReportStatCard
          title="Damaged Units"
          value={totalUnits}
          sub={`${periodDamages.length} damage entr${periodDamages.length === 1 ? "y" : "ies"}`}
          icon={<Package className="h-4 w-4" />}
          tone="amber"
          loading={isLoading}
        />
        <ReportStatCard
          title="Average Loss / Entry"
          value={formatPrice(periodDamages.length > 0 ? totalLoss / periodDamages.length : 0)}
          sub="Across recorded entries"
          icon={<CalendarDays className="h-4 w-4" />}
          tone="violet"
          loading={isLoading}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden min-w-0">
          <CardHeader className="py-3 px-4 sm:px-5 bg-muted/30 border-b border-border/70">
            <CardTitle className="text-sm sm:text-base font-bold">Loss by Reason</CardTitle>
            <CardDescription className="text-xs">Damage causes for {getPeriodLabel(period)}.</CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {reasonRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">No damages recorded for this period.</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/20">
                    <TableHead>Reason</TableHead>
                    <TableHead className="text-right">Entries</TableHead>
                    <TableHead className="text-right">Units</TableHead>
                    <TableHead className="text-right">Loss</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reasonRows.map((r) => (
                    <TableRow key={r.name} className="hover:bg-muted/25">
                      <TableCell className="text-xs font-semibold">{r.name}</TableCell>
                      <TableCell className="text-right font-mono text-xs">{r.count}</TableCell>
                      <TableCell className="text-right font-mono text-xs">{r.units}</TableCell>
                      <TableCell className="text-right font-mono text-xs font-bold text-rose-600 dark:text-rose-400">
                        {formatPrice(r.loss)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden min-w-0">
          <CardHeader className="py-3 px-4 sm:px-5 bg-muted/30 border-b border-border/70">
            <CardTitle className="text-sm sm:text-base font-bold">Monthly Damages — {period.year}</CardTitle>
            <CardDescription className="text-xs">Year overview of damaged units and loss value.</CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto max-h-[300px] overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/20">
                  <TableHead>Month</TableHead>
                  <TableHead className="text-right">Units</TableHead>
                  <TableHead className="text-right">Loss Value</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {monthlyRows.map((r) => (
                  <TableRow
                    key={r.label}
                    className={
                      period.type === "monthly" && r.label === MONTH_SHORT[period.month]
                        ? "bg-violet-500/10 hover:bg-violet-500/15"
                        : "hover:bg-muted/25"
                    }
                  >
                    <TableCell className="text-xs font-semibold">{r.label}</TableCell>
                    <TableCell className="text-right font-mono text-xs">{r.units}</TableCell>
                    <TableCell className="text-right font-mono text-xs font-bold text-rose-600 dark:text-rose-400">
                      {formatPrice(r.loss)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden">
        <CardHeader className="py-3 px-4 sm:px-5 bg-muted/30 border-b border-border/70 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-sm sm:text-base font-bold">Damage Ledger — {getPeriodLabel(period)}</CardTitle>
            <CardDescription className="text-xs">All damaged / lost stock entries in the selected period.</CardDescription>
          </div>
          <Badge variant="outline" className="font-mono text-xs">{periodDamages.length} entry(s)</Badge>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto max-h-[460px] overflow-y-auto">
          {isLoading ? (
            <div className="p-6 text-center text-xs text-muted-foreground">Loading damage records…</div>
          ) : periodDamages.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <PackageX className="h-8 w-8 text-muted-foreground/50 mx-auto" />
              <p className="text-sm font-semibold">No damages for this period</p>
              <p className="text-xs text-muted-foreground">Use “Record Damage” to log damaged or lost stock.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/20">
                  <TableHead>Date</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Unit Cost</TableHead>
                  <TableHead className="text-right">Loss Value</TableHead>
                  <TableHead className="text-center w-14">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {periodDamages.map((d) => {
                  const id = String(d.id || d._id || "");
                  return (
                    <TableRow key={id} className="hover:bg-muted/25">
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {formatReportDate(getRecordDate(d))}
                      </TableCell>
                      <TableCell>
                        <p className="text-xs font-semibold text-foreground line-clamp-1">{d.productName || "—"}</p>
                        {d.sku && <p className="text-[10px] font-mono text-muted-foreground">{d.sku}</p>}
                        {d.notes && <p className="text-[10px] text-muted-foreground line-clamp-1">{d.notes}</p>}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px] font-semibold">{d.reason || "Other"}</Badge>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">{safeNumber(d.quantity)}</TableCell>
                      <TableCell className="text-right font-mono text-xs">{formatPrice(safeNumber(d.unitCost))}</TableCell>
                      <TableCell className="text-right font-mono text-xs font-bold text-rose-600 dark:text-rose-400">
                        {formatPrice(getLoss(d))}
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          disabled={deletingId === id}
                          onClick={() => void handleDelete(d)}
                          title="Delete damage entry"
                          className="h-7 w-7 rounded-lg text-destructive hover:text-destructive hover:bg-destructive/10"
                        >
                          {deletingId === id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4.5 w-4.5 text-rose-500" />
              Record Damage / Loss
            </DialogTitle>
            <DialogDescription>Log damaged, expired or lost inventory for monthly and yearly reports.</DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Select Product (optional)</Label>
              <select
                value={productId}
                onChange={(e) => handleProductSelect(e.target.value)}
                className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
              >
                <option value="">— Choose from catalog or type below —</option>
                {products.map((p) => (
                  <option key={String(p.id || p._id)} value={String(p.id || p._id)}>
                    {p.name} {p.sku ? `(${p.sku})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Product Name</Label>
                <Input
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder="Damaged item"
                  className="h-10 rounded-xl text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">SKU</Label>
                <Input
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="SKU"
                  className="h-10 rounded-xl font-mono text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Quantity</Label>
                <Input
                  type="number"
                  min={1}
                  step={1}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="h-10 rounded-xl font-mono text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Unit Cost / Price</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={unitCost}
                  onChange={(e) => setUnitCost(e.target.value)}
                  placeholder="0.00"
                  className="h-10 rounded-xl font-mono text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Reason</Label>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                >
                  {DAMAGE_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Date</Label>
                <Input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="h-10 rounded-xl text-sm"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Notes (optional)</Label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Details about the damage"
                className="h-10 rounded-xl text-sm"
              />
            </div>

            <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 px-3 py-2 text-xs flex items-center justify-between">
              <span className="text-muted-foreground">Estimated Loss Value</span>
              <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                {formatPrice(Math.max(0, Number(quantity) || 0) * Math.max(0, Number(unitCost) || 0))}
              </span>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)} className="rounded-xl">
              Cancel
            </Button>
            <Button
              type="button"
              disabled={saving}
              onClick={() => void handleAddDamage()}
              className="rounded-xl bg-gradient-to-r from-rose-500 to-red-600 text-white border-0 gap-1.5"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Save Damage
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
