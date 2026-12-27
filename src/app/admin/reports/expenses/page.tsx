"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Plus, Trash2, Wallet, Receipt, CalendarDays, Loader2 } from "lucide-react";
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

const EXPENSE_CATEGORIES = [
  "Purchase / Restock",
  "Rent",
  "Utilities",
  "Salary",
  "Marketing",
  "Shipping",
  "Maintenance",
  "Packaging",
  "Other",
];

function todayInputValue(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function AdminExpensesReportPage() {
  const { formatPrice } = useCurrency();
  const { toast } = useToast();
  const [period, setPeriod] = useReportPeriod();
  const [expenses, setExpenses] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayInputValue());
  const [supplier, setSupplier] = useState("");
  const [notes, setNotes] = useState("");

  const loadData = useCallback(async (manual = false) => {
    if (manual) setIsRefreshing(true);
    else setIsLoading(true);
    try {
      setExpenses(await fetchCollection("expenses"));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const periodExpenses = useMemo(() => {
    return expenses
      .filter((e) => isRecordInPeriod(e, period))
      .sort((a, b) => (getRecordDate(b)?.getTime() ?? 0) - (getRecordDate(a)?.getTime() ?? 0));
  }, [expenses, period]);

  const total = periodExpenses.reduce((sum, e) => sum + safeNumber(e.amount), 0);
  const average = periodExpenses.length > 0 ? total / periodExpenses.length : 0;

  const categoryRows = useMemo(() => {
    const map: Record<string, { count: number; total: number }> = {};
    for (const e of periodExpenses) {
      const cat = String(e.category || "Other");
      if (!map[cat]) map[cat] = { count: 0, total: 0 };
      map[cat].count += 1;
      map[cat].total += safeNumber(e.amount);
    }
    return Object.entries(map)
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.total - a.total);
  }, [periodExpenses]);

  const monthlyRows = useMemo(() => {
    const rows = MONTH_SHORT.map((label) => ({ label, count: 0, total: 0 }));
    for (const e of expenses) {
      const d = getRecordDate(e);
      if (!d || d.getFullYear() !== period.year) continue;
      rows[d.getMonth()].count += 1;
      rows[d.getMonth()].total += safeNumber(e.amount);
    }
    return rows;
  }, [expenses, period.year]);

  const openAddDialog = () => {
    setTitle("");
    setCategory(EXPENSE_CATEGORIES[0]);
    setAmount("");
    const d = new Date();
    // Default to the selected period's month/year when reporting monthly
    if (period.type === "monthly") {
      const lastDay = new Date(period.year, period.month + 1, 0).getDate();
      const day = Math.min(d.getDate(), lastDay);
      setDate(`${period.year}-${String(period.month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`);
    } else {
      setDate(todayInputValue());
    }
    setSupplier("");
    setNotes("");
    setDialogOpen(true);
  };

  const handleAddExpense = async () => {
    const cleanTitle = title.trim();
    const cleanAmount = Number(amount);
    if (!cleanTitle) {
      toast({ variant: "destructive", title: "Title required", description: "Enter a short expense title." });
      return;
    }
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
      toast({ variant: "destructive", title: "Invalid amount", description: "Enter an amount greater than 0." });
      return;
    }
    if (!date) {
      toast({ variant: "destructive", title: "Date required", description: "Choose the expense date." });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: cleanTitle,
        category: category || "Other",
        amount: cleanAmount,
        date,
        supplier: supplier.trim(),
        notes: notes.trim(),
        createdAt: new Date().toISOString(),
      };
      await addDoc(collection(db, "expenses"), payload);
      setDialogOpen(false);
      toast({
        title: "Expense Added",
        description: `${cleanTitle} • ${formatPrice(cleanAmount)}`,
      });
      await loadData(true);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Could not save expense",
        description: err?.message || "Please try again.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (expense: any) => {
    const id = String(expense.id || expense._id || "");
    if (!id) return;
    setDeletingId(id);
    try {
      await deleteDoc(doc(db, "expenses", id));
      toast({ title: "Expense Deleted", description: expense.title || "Expense entry removed." });
      await loadData(true);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Delete failed",
        description: err?.message || "Could not delete expense.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleExport = () => {
    const rows: Array<Array<unknown>> = [
      ["Expenses Report", getPeriodLabel(period)],
      ["Total Expenses", total],
      ["Entries", periodExpenses.length],
      [],
      ["Date", "Title", "Category", "Supplier", "Amount", "Notes"],
      ...periodExpenses.map((e) => [
        formatReportDate(getRecordDate(e)),
        e.title || "",
        e.category || "Other",
        e.supplier || "",
        safeNumber(e.amount),
        e.notes || "",
      ]),
    ];
    downloadCsv(
      `expense-report-${period.type}-${period.year}${period.type === "monthly" ? `-${period.month + 1}` : ""}.csv`,
      ["Field", "Value"],
      rows
    );
  };

  return (
    <div className="space-y-4 pb-10">
      <ReportsPageHeader
        title="Expense Report"
        description="Record and review business expenses by month or year."
        icon={<Wallet className="h-4.5 w-4.5" />}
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
            className="h-8 rounded-xl text-xs font-semibold gap-1.5 bg-gradient-to-r from-violet-600 to-indigo-600 text-white border-0 shadow-xs hover:opacity-95"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Expense
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <ReportStatCard
          title="Total Expenses"
          value={formatPrice(total)}
          sub={getPeriodLabel(period)}
          icon={<Wallet className="h-4 w-4" />}
          tone="amber"
          loading={isLoading}
        />
        <ReportStatCard
          title="Expense Entries"
          value={periodExpenses.length}
          sub={`${expenses.length} total recorded`}
          icon={<Receipt className="h-4 w-4" />}
          tone="violet"
          loading={isLoading}
        />
        <ReportStatCard
          title="Average Expense"
          value={formatPrice(average)}
          sub="Per entry in period"
          icon={<CalendarDays className="h-4 w-4" />}
          tone="sky"
          loading={isLoading}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden min-w-0">
          <CardHeader className="py-3 px-4 sm:px-5 bg-muted/30 border-b border-border/70">
            <CardTitle className="text-sm sm:text-base font-bold">Expenses by Category</CardTitle>
            <CardDescription className="text-xs">Where money was spent during {getPeriodLabel(period)}.</CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {categoryRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">No expenses recorded for this period.</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/20">
                    <TableHead>Category</TableHead>
                    <TableHead className="text-right">Entries</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Share</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {categoryRows.map((c) => (
                    <TableRow key={c.name} className="hover:bg-muted/25">
                      <TableCell className="text-xs font-semibold">{c.name}</TableCell>
                      <TableCell className="text-right font-mono text-xs">{c.count}</TableCell>
                      <TableCell className="text-right font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                        {formatPrice(c.total)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-muted-foreground">
                        {total > 0 ? `${((c.total / total) * 100).toFixed(1)}%` : "0%"}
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
            <CardTitle className="text-sm sm:text-base font-bold">Monthly Expenses — {period.year}</CardTitle>
            <CardDescription className="text-xs">Year overview of expense totals.</CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto max-h-[300px] overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/20">
                  <TableHead>Month</TableHead>
                  <TableHead className="text-right">Entries</TableHead>
                  <TableHead className="text-right">Total</TableHead>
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
                    <TableCell className="text-right font-mono text-xs">{r.count}</TableCell>
                    <TableCell className="text-right font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                      {formatPrice(r.total)}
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
            <CardTitle className="text-sm sm:text-base font-bold">Expense Ledger — {getPeriodLabel(period)}</CardTitle>
            <CardDescription className="text-xs">All expenses recorded in the selected period.</CardDescription>
          </div>
          <Badge variant="outline" className="font-mono text-xs">{periodExpenses.length} entry(s)</Badge>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto max-h-[460px] overflow-y-auto">
          {isLoading ? (
            <div className="p-6 text-center text-xs text-muted-foreground">Loading expenses…</div>
          ) : periodExpenses.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <AlertTriangle className="h-8 w-8 text-muted-foreground/50 mx-auto" />
              <p className="text-sm font-semibold">No expenses for this period</p>
              <p className="text-xs text-muted-foreground">Use “Add Expense” to record purchases, rent, utilities and more.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/20">
                  <TableHead>Date</TableHead>
                  <TableHead>Title</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Supplier</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-center w-14">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {periodExpenses.map((e) => {
                  const id = String(e.id || e._id || "");
                  return (
                    <TableRow key={id} className="hover:bg-muted/25">
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {formatReportDate(getRecordDate(e))}
                      </TableCell>
                      <TableCell>
                        <p className="text-xs font-semibold text-foreground">{e.title || "Expense"}</p>
                        {e.notes && <p className="text-[10px] text-muted-foreground line-clamp-1">{e.notes}</p>}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px] font-semibold">{e.category || "Other"}</Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{e.supplier || "—"}</TableCell>
                      <TableCell className="text-right font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                        {formatPrice(safeNumber(e.amount))}
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          disabled={deletingId === id}
                          onClick={() => void handleDelete(e)}
                          title="Delete expense"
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
              <Wallet className="h-4.5 w-4.5 text-primary" />
              Add Expense
            </DialogTitle>
            <DialogDescription>Record a business cost for monthly and yearly reports.</DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Title</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Supplier restock, Shop rent"
                className="h-10 rounded-xl text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Category</Label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Amount</Label>
                <Input
                  type="number"
                  min={0}
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="h-10 rounded-xl font-mono text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Date</Label>
                <Input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="h-10 rounded-xl text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Supplier (optional)</Label>
                <Input
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                  placeholder="Supplier name"
                  className="h-10 rounded-xl text-sm"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Notes (optional)</Label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Invoice number or details"
                className="h-10 rounded-xl text-sm"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDialogOpen(false)}
              className="rounded-xl"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={saving}
              onClick={() => void handleAddExpense()}
              className="rounded-xl bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white border-0 gap-1.5"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Save Expense
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
