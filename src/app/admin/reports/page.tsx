"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Building,
  LineChart,
  ShoppingBag,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useCurrency } from "@/hooks/use-currency";
import {
  ReportsPageHeader,
  ReportStatCard,
  useReportPeriod,
} from "@/components/admin/reports/report-shell";
import {
  MONTH_SHORT,
  downloadCsv,
  fetchCollection,
  getPeriodLabel,
  getRecordDate,
  isOrderCancelled,
  isRecordInPeriod,
  safeNumber,
} from "@/lib/reports";

export default function AdminReportsOverviewPage() {
  const { formatPrice } = useCurrency();
  const [period, setPeriod] = useReportPeriod();

  const [orders, setOrders] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [damages, setDamages] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadData = useCallback(async (manual = false) => {
    if (manual) setIsRefreshing(true);
    else setIsLoading(true);
    try {
      const [ordersData, productsData, customersData, suppliersData, expensesData, damagesData] =
        await Promise.all([
          fetchCollection("orders"),
          fetchCollection("products"),
          fetchCollection("customers"),
          fetchCollection("suppliers"),
          fetchCollection("expenses"),
          fetchCollection("damages"),
        ]);
      setOrders(ordersData);
      setProducts(productsData);
      setCustomers(customersData);
      setSuppliers(suppliersData);
      setExpenses(expensesData);
      setDamages(damagesData);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const periodOrders = useMemo(
    () => orders.filter((o) => isRecordInPeriod(o, period) && !isOrderCancelled(o)),
    [orders, period]
  );

  const periodExpenses = useMemo(
    () => expenses.filter((e) => isRecordInPeriod(e, period)),
    [expenses, period]
  );

  const periodDamages = useMemo(
    () => damages.filter((d) => isRecordInPeriod(d, period)),
    [damages, period]
  );

  const summary = useMemo(() => {
    const revenue = periodOrders.reduce((sum, o) => sum + safeNumber(o.total), 0);
    const units = periodOrders.reduce(
      (sum, o) =>
        sum + (Array.isArray(o.items) ? o.items.reduce((s: number, it: any) => s + safeNumber(it.quantity || 1), 0) : 0),
      0
    );
    const expenseTotal = periodExpenses.reduce((sum, e) => sum + safeNumber(e.amount), 0);
    const damageLoss = periodDamages.reduce((sum, d) => sum + safeNumber(d.lossValue ?? d.amount ?? 0), 0);
    const damageUnits = periodDamages.reduce((sum, d) => sum + safeNumber(d.quantity), 0);
    const newCustomers = customers.filter((c) =>
      isRecordInPeriod(c, period, ["registeredDate", "createdAt", "date"])
    ).length;
    const buyerIds = new Set(
      periodOrders
        .map((o) => String(o.userId || o.customerEmail || o.customerName || "").trim())
        .filter(Boolean)
    );
    return {
      revenue,
      orderCount: periodOrders.length,
      units,
      avgOrderValue: periodOrders.length > 0 ? revenue / periodOrders.length : 0,
      expenseTotal,
      damageLoss,
      damageUnits,
      newCustomers,
      activeBuyers: buyerIds.size,
      net: revenue - expenseTotal - damageLoss,
    };
  }, [periodOrders, periodExpenses, periodDamages, customers, period]);

  // 12-month breakdown for the selected year
  const monthlyRows = useMemo(() => {
    const rows = MONTH_SHORT.map((label, idx) => ({
      label,
      monthIndex: idx,
      revenue: 0,
      orders: 0,
      expenses: 0,
      damages: 0,
    }));
    for (const o of orders) {
      if (isOrderCancelled(o)) continue;
      const d = getRecordDate(o);
      if (!d || d.getFullYear() !== period.year) continue;
      const row = rows[d.getMonth()];
      row.revenue += safeNumber(o.total);
      row.orders += 1;
    }
    for (const e of expenses) {
      const d = getRecordDate(e);
      if (!d || d.getFullYear() !== period.year) continue;
      rows[d.getMonth()].expenses += safeNumber(e.amount);
    }
    for (const dmg of damages) {
      const d = getRecordDate(dmg);
      if (!d || d.getFullYear() !== period.year) continue;
      rows[d.getMonth()].damages += safeNumber(dmg.lossValue ?? dmg.amount ?? 0);
    }
    return rows.map((r) => ({ ...r, net: r.revenue - r.expenses - r.damages }));
  }, [orders, expenses, damages, period.year]);

  const reportLinks = [
    {
      href: "/admin/reports/sales",
      label: "Sales Report",
      description: "Revenue, units sold, average order value and top products.",
      icon: LineChart,
      tone: "from-emerald-500 to-teal-600",
      stat: formatPrice(summary.revenue),
      statLabel: `${summary.orderCount} order(s)`,
    },
    {
      href: "/admin/reports/orders",
      label: "Orders Report",
      description: "Order volumes, fulfillment status totals and order ledger.",
      icon: ShoppingCart,
      tone: "from-violet-600 to-indigo-600",
      stat: String(summary.orderCount),
      statLabel: "reportable orders",
    },
    {
      href: "/admin/reports/expenses",
      label: "Expense Report",
      description: "Track purchases, rent, utilities, salaries and other costs.",
      icon: Wallet,
      tone: "from-amber-500 to-orange-600",
      stat: formatPrice(summary.expenseTotal),
      statLabel: `${periodExpenses.length} entry(s)`,
    },
    {
      href: "/admin/reports/damages",
      label: "Damage Report",
      description: "Record damaged or lost inventory and estimated loss value.",
      icon: AlertTriangle,
      tone: "from-rose-500 to-red-600",
      stat: formatPrice(summary.damageLoss),
      statLabel: `${summary.damageUnits} unit(s) damaged`,
    },
    {
      href: "/admin/reports/suppliers",
      label: "Supplier Report",
      description: "Supplier catalog coverage, stock value and purchase expenses.",
      icon: Building,
      tone: "from-sky-500 to-blue-600",
      stat: String(suppliers.length),
      statLabel: "registered suppliers",
    },
    {
      href: "/admin/reports/customers",
      label: "Customer Report",
      description: "New signups, active buyers and top spending customers.",
      icon: Users,
      tone: "from-fuchsia-600 to-pink-600",
      stat: String(summary.newCustomers),
      statLabel: "new in period",
    },
  ];

  const handleExport = () => {
    const rows: Array<Array<unknown>> = [
      ["Summary", "Value"],
      ["Period", getPeriodLabel(period)],
      ["Gross Revenue", summary.revenue],
      ["Orders", summary.orderCount],
      ["Units Sold", summary.units],
      ["Average Order Value", summary.avgOrderValue.toFixed(2)],
      ["Expenses", summary.expenseTotal],
      ["Damages Loss", summary.damageLoss],
      ["Net (Revenue - Expenses - Damages)", summary.net],
      ["New Customers", summary.newCustomers],
      ["Active Buyers", summary.activeBuyers],
      [],
      ["Month", "Revenue", "Orders", "Expenses", "Damages", "Net"],
      ...monthlyRows.map((r) => [r.label, r.revenue, r.orders, r.expenses, r.damages, r.net]),
    ];
    downloadCsv(`reports-overview-${period.type}-${period.year}${period.type === "monthly" ? `-${period.month + 1}` : ""}.csv`, ["Metric", "Value"], rows);
  };

  return (
    <div className="space-y-4 pb-10">
      <ReportsPageHeader
        title="Reports & Business Insights"
        description="Monthly and yearly reports for sales, orders, expenses, damages, suppliers and customers."
        icon={<BarChart3 className="h-4.5 w-4.5" />}
        period={period}
        onPeriodChange={setPeriod}
        onExport={handleExport}
        onRefresh={() => void loadData(true)}
        refreshing={isRefreshing}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <ReportStatCard
          title="Gross Revenue"
          value={formatPrice(summary.revenue)}
          sub={`${summary.orderCount} order(s) • ${summary.units} unit(s)`}
          icon={<TrendingUp className="h-4 w-4" />}
          tone="emerald"
          loading={isLoading}
        />
        <ReportStatCard
          title="Avg Order Value"
          value={formatPrice(summary.avgOrderValue)}
          sub={`${summary.activeBuyers} active buyer(s)`}
          icon={<ShoppingBag className="h-4 w-4" />}
          tone="violet"
          loading={isLoading}
        />
        <ReportStatCard
          title="Total Expenses"
          value={formatPrice(summary.expenseTotal)}
          sub={`${periodExpenses.length} expense entr${periodExpenses.length === 1 ? "y" : "ies"}`}
          icon={<Wallet className="h-4 w-4" />}
          tone="amber"
          loading={isLoading}
        />
        <ReportStatCard
          title="Damage Loss"
          value={formatPrice(summary.damageLoss)}
          sub={`${summary.damageUnits} unit(s) recorded`}
          icon={<AlertTriangle className="h-4 w-4" />}
          tone="rose"
          loading={isLoading}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <ReportStatCard
          title="Net Position"
          value={formatPrice(summary.net)}
          sub="Revenue minus expenses & damages"
          icon={summary.net >= 0 ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
          tone={summary.net >= 0 ? "sky" : "rose"}
          loading={isLoading}
        />
        <ReportStatCard
          title="New Customers"
          value={summary.newCustomers}
          sub={`${customers.length} total registered`}
          icon={<Users className="h-4 w-4" />}
          tone="violet"
          loading={isLoading}
        />
        <ReportStatCard
          title="Suppliers"
          value={suppliers.length}
          sub={`${products.length} products in catalog`}
          icon={<Building className="h-4 w-4" />}
          tone="sky"
          loading={isLoading}
        />
        <ReportStatCard
          title="Period"
          value={getPeriodLabel(period)}
          sub={period.type === "yearly" ? "Yearly report with monthly rows" : "Monthly report"}
          icon={<BarChart3 className="h-4 w-4" />}
          tone="emerald"
          loading={isLoading}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {reportLinks.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="group rounded-2xl border border-border/80 bg-card p-4 shadow-xs hover:border-primary/40 hover:shadow-sm transition-all"
          >
            <div className="flex items-start gap-3">
              <span className={`h-9 w-9 rounded-xl bg-gradient-to-br ${item.tone} text-white flex items-center justify-center shrink-0 shadow-xs`}>
                <item.icon className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-foreground truncate">{item.label}</p>
                  <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary group-hover:translate-x-0.5 transition-all shrink-0" />
                </div>
                <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{item.description}</p>
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-sm font-extrabold text-foreground">{isLoading ? "…" : item.stat}</span>
                  <span className="text-[11px] text-muted-foreground">{item.statLabel}</span>
                </div>
              </div>
            </div>
          </Link>
        ))}
      </div>

      <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden">
        <CardHeader className="py-3 px-4 sm:px-5 bg-muted/30 border-b border-border/70 flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="text-sm sm:text-base font-bold">
              Monthly Performance — {period.year}
            </CardTitle>
            <CardDescription className="text-xs">
              Revenue, orders, expenses, damages and net position for each month of the selected year.
            </CardDescription>
          </div>
          <Badge variant="outline" className="font-mono text-xs shrink-0">
            {period.type === "monthly" ? `Viewing ${MONTH_SHORT[period.month]} ${period.year}` : `Full year ${period.year}`}
          </Badge>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/20">
                <TableHead className="min-w-[80px]">Month</TableHead>
                <TableHead className="text-right">Revenue</TableHead>
                <TableHead className="text-right">Orders</TableHead>
                <TableHead className="text-right">Expenses</TableHead>
                <TableHead className="text-right">Damages</TableHead>
                <TableHead className="text-right">Net</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {monthlyRows.map((row) => {
                const isSelected = period.type === "monthly" && period.month === row.monthIndex;
                return (
                  <TableRow
                    key={row.label}
                    className={isSelected ? "bg-violet-500/10 hover:bg-violet-500/15" : "hover:bg-muted/25"}
                  >
                    <TableCell className="font-semibold text-xs text-foreground">
                      {row.label}
                      {isSelected && (
                        <Badge className="ml-2 text-[9px] px-1.5 py-0 bg-violet-600 text-white border-0">Selected</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      {formatPrice(row.revenue)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-foreground">{row.orders}</TableCell>
                    <TableCell className="text-right font-mono text-xs text-amber-600 dark:text-amber-400">
                      {formatPrice(row.expenses)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-rose-600 dark:text-rose-400">
                      {formatPrice(row.damages)}
                    </TableCell>
                    <TableCell
                      className={`text-right font-mono text-xs font-bold ${
                        row.net >= 0 ? "text-primary" : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {formatPrice(row.net)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
