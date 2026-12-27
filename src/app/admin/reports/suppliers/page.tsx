"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Building, Package, Boxes, Wallet, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useCurrency } from "@/hooks/use-currency";
import {
  ReportsPageHeader,
  ReportStatCard,
  useReportPeriod,
} from "@/components/admin/reports/report-shell";
import {
  downloadCsv,
  fetchCollection,
  getPeriodLabel,
  isRecordInPeriod,
  safeNumber,
} from "@/lib/reports";

interface SupplierRow {
  name: string;
  contactPerson: string;
  email: string;
  phone: string;
  city: string;
  country: string;
  status: string;
  inDirectory: boolean;
  products: number;
  stockUnits: number;
  stockValue: number;
  lowStock: number;
  periodExpense: number;
  expenseCount: number;
}

export default function AdminSuppliersReportPage() {
  const { formatPrice } = useCurrency();
  const [period, setPeriod] = useReportPeriod();
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const loadData = useCallback(async (manual = false) => {
    if (manual) setIsRefreshing(true);
    else setIsLoading(true);
    try {
      const [suppliersData, productsData, expensesData] = await Promise.all([
        fetchCollection("suppliers"),
        fetchCollection("products"),
        fetchCollection("expenses"),
      ]);
      setSuppliers(suppliersData);
      setProducts(productsData);
      setExpenses(expensesData);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const periodExpenses = useMemo(
    () => expenses.filter((e) => isRecordInPeriod(e, period)),
    [expenses, period]
  );

  const rows = useMemo<SupplierRow[]>(() => {
    const map = new Map<string, SupplierRow>();
    const keyOf = (name: string) => name.trim().toLowerCase();

    for (const s of suppliers) {
      const name = String(s.name || "Unnamed Supplier").trim();
      if (!name) continue;
      map.set(keyOf(name), {
        name,
        contactPerson: String(s.contactPerson || ""),
        email: String(s.email || ""),
        phone: String(s.phone || ""),
        city: String(s.city || ""),
        country: String(s.country || ""),
        status: String(s.status || "active"),
        inDirectory: true,
        products: 0,
        stockUnits: 0,
        stockValue: 0,
        lowStock: 0,
        periodExpense: 0,
        expenseCount: 0,
      });
    }

    for (const p of products) {
      const supplierName = String(p.supplier || "Unassigned").trim() || "Unassigned";
      const key = keyOf(supplierName);
      if (!map.has(key)) {
        map.set(key, {
          name: supplierName,
          contactPerson: "",
          email: "",
          phone: "",
          city: "",
          country: "",
          status: "unlisted",
          inDirectory: false,
          products: 0,
          stockUnits: 0,
          stockValue: 0,
          lowStock: 0,
          periodExpense: 0,
          expenseCount: 0,
        });
      }
      const row = map.get(key)!;
      row.products += 1;
      const stock = safeNumber(p.stock);
      const price = safeNumber(p.price);
      if (p.manageStock !== false) {
        row.stockUnits += stock;
        row.stockValue += stock * price;
        if (stock > 0 && stock < 10) row.lowStock += 1;
      }
    }

    for (const e of periodExpenses) {
      const supplierName = String(e.supplier || "").trim();
      if (!supplierName) continue;
      const key = keyOf(supplierName);
      if (!map.has(key)) {
        map.set(key, {
          name: supplierName,
          contactPerson: "",
          email: "",
          phone: "",
          city: "",
          country: "",
          status: "unlisted",
          inDirectory: false,
          products: 0,
          stockUnits: 0,
          stockValue: 0,
          lowStock: 0,
          periodExpense: 0,
          expenseCount: 0,
        });
      }
      const row = map.get(key)!;
      row.periodExpense += safeNumber(e.amount);
      row.expenseCount += 1;
    }

    return Array.from(map.values()).sort(
      (a, b) => b.stockValue - a.stockValue || b.periodExpense - a.periodExpense || a.name.localeCompare(b.name)
    );
  }, [suppliers, products, periodExpenses]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.contactPerson.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q) ||
        r.country.toLowerCase().includes(q)
    );
  }, [rows, searchTerm]);

  const summary = useMemo(() => {
    const directoryCount = rows.filter((r) => r.inDirectory).length;
    const activeCount = rows.filter((r) => r.inDirectory && r.status.toLowerCase() === "active").length;
    const catalogValue = rows.reduce((sum, r) => sum + r.stockValue, 0);
    const periodExpense = rows.reduce((sum, r) => sum + r.periodExpense, 0);
    const totalStockUnits = rows.reduce((sum, r) => sum + r.stockUnits, 0);
    return { directoryCount, activeCount, catalogValue, periodExpense, totalStockUnits };
  }, [rows]);

  const handleExport = () => {
    const csvRows: Array<Array<unknown>> = [
      ["Suppliers Report", getPeriodLabel(period)],
      ["Directory Suppliers", summary.directoryCount],
      ["Active Suppliers", summary.activeCount],
      ["Catalog Stock Value", summary.catalogValue],
      ["Period Expenses", summary.periodExpense],
      [],
      [
        "Supplier",
        "Contact",
        "Email",
        "Phone",
        "City",
        "Country",
        "Status",
        "Products",
        "Stock Units",
        "Stock Value",
        "Low Stock Items",
        "Period Expense",
      ],
      ...filteredRows.map((r) => [
        r.name,
        r.contactPerson,
        r.email,
        r.phone,
        r.city,
        r.country,
        r.status,
        r.products,
        r.stockUnits,
        r.stockValue,
        r.lowStock,
        r.periodExpense,
      ]),
    ];
    downloadCsv(
      `supplier-report-${period.type}-${period.year}${period.type === "monthly" ? `-${period.month + 1}` : ""}.csv`,
      ["Field", "Value"],
      csvRows
    );
  };

  return (
    <div className="space-y-4 pb-10">
      <ReportsPageHeader
        title="Supplier Report"
        description="Supplier catalog coverage, stock valuation and purchase expenses for the selected period."
        icon={<Building className="h-4.5 w-4.5" />}
        period={period}
        onPeriodChange={setPeriod}
        onExport={handleExport}
        onRefresh={() => void loadData(true)}
        refreshing={isRefreshing}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <ReportStatCard
          title="Suppliers"
          value={summary.directoryCount}
          sub={`${summary.activeCount} active in directory`}
          icon={<Building className="h-4 w-4" />}
          tone="sky"
          loading={isLoading}
        />
        <ReportStatCard
          title="Catalog Stock Value"
          value={formatPrice(summary.catalogValue)}
          sub={`${summary.totalStockUnits.toLocaleString()} units in stock`}
          icon={<Boxes className="h-4 w-4" />}
          tone="violet"
          loading={isLoading}
        />
        <ReportStatCard
          title="Period Expenses"
          value={formatPrice(summary.periodExpense)}
          sub={`${periodExpenses.length} expense entr${periodExpenses.length === 1 ? "y" : "ies"} in ${getPeriodLabel(period)}`}
          icon={<Wallet className="h-4 w-4" />}
          tone="amber"
          loading={isLoading}
        />
        <ReportStatCard
          title="Products Linked"
          value={products.length}
          sub={`${rows.length} supplier source(s)`}
          icon={<Package className="h-4 w-4" />}
          tone="emerald"
          loading={isLoading}
        />
      </div>

      <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden">
        <CardHeader className="py-3 px-4 sm:px-5 bg-muted/30 border-b border-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <CardTitle className="text-sm sm:text-base font-bold">
              Supplier Performance — {getPeriodLabel(period)}
            </CardTitle>
            <CardDescription className="text-xs">
              Products, stock value and purchase expenses grouped by supplier.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search supplier..."
              className="h-8 w-full sm:w-56 rounded-xl text-xs bg-card"
            />
            <Badge variant="outline" className="font-mono text-xs whitespace-nowrap">
              {filteredRows.length} supplier(s)
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto max-h-[540px] overflow-y-auto">
          {isLoading ? (
            <div className="p-6 text-center text-xs text-muted-foreground">Loading suppliers…</div>
          ) : filteredRows.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">No suppliers found.</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/20">
                  <TableHead className="min-w-[190px]">Supplier</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                  <TableHead className="text-right">Products</TableHead>
                  <TableHead className="text-right">Stock Units</TableHead>
                  <TableHead className="text-right">Stock Value</TableHead>
                  <TableHead className="text-right">Low Stock</TableHead>
                  <TableHead className="text-right">Period Expense</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.map((r) => (
                  <TableRow key={r.name} className="hover:bg-muted/25">
                    <TableCell>
                      <p className="text-xs font-semibold text-foreground line-clamp-1">{r.name}</p>
                      {!r.inDirectory && (
                        <span className="text-[10px] text-muted-foreground">Not in supplier directory</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <p className="text-xs text-foreground line-clamp-1">{r.contactPerson || "—"}</p>
                      <p className="text-[10px] text-muted-foreground line-clamp-1">
                        {[r.email, r.phone].filter(Boolean).join(" • ") || "—"}
                      </p>
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge
                        className={`text-[10px] font-bold border-0 capitalize ${
                          r.status.toLowerCase() === "active"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : r.inDirectory
                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                              : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {r.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">{r.products}</TableCell>
                    <TableCell className="text-right font-mono text-xs">{r.stockUnits.toLocaleString()}</TableCell>
                    <TableCell className="text-right font-mono text-xs font-bold text-primary">
                      {formatPrice(r.stockValue)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {r.lowStock > 0 ? (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                          <AlertTriangle className="h-3 w-3" />
                          {r.lowStock}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">0</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                      {formatPrice(r.periodExpense)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
