"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Users, UserPlus, ShoppingBag, DollarSign, Crown } from "lucide-react";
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
  MONTH_SHORT,
  downloadCsv,
  fetchCollection,
  formatReportDate,
  getPeriodLabel,
  getRecordDate,
  isOrderCancelled,
  isRecordInPeriod,
  safeNumber,
} from "@/lib/reports";

interface CustomerReportRow {
  key: string;
  name: string;
  email: string;
  phone: string;
  joined: string;
  isNew: boolean;
  periodOrders: number;
  periodRevenue: number;
  totalOrders: number;
  totalSpent: number;
}

export default function AdminCustomersReportPage() {
  const { formatPrice } = useCurrency();
  const [period, setPeriod] = useReportPeriod();
  const [customers, setCustomers] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const loadData = useCallback(async (manual = false) => {
    if (manual) setIsRefreshing(true);
    else setIsLoading(true);
    try {
      const [customersData, ordersData] = await Promise.all([
        fetchCollection("customers"),
        fetchCollection("orders"),
      ]);
      setCustomers(customersData);
      setOrders(ordersData);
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

  const rows = useMemo<CustomerReportRow[]>(() => {
    const map = new Map<string, CustomerReportRow>();
    const byId = new Map<string, string>();
    const byEmail = new Map<string, string>();

    const setKeys = (key: string, record: any) => {
      const id = String(record.id || record._id || "").trim();
      const uid = String(record.uid || "").trim();
      const email = String(record.email || "").trim().toLowerCase();
      if (id) byId.set(id, key);
      if (uid) byId.set(uid, key);
      if (email) byEmail.set(email, key);
    };

    for (const c of customers) {
      const name = String(c.name || c.fullName || c.email || "Customer").trim();
      const email = String(c.email || "").trim();
      const phone = String(c.mobileNumber || c.phone || "");
      const joinedRaw = c.registeredDate || c.createdAt || c.date || "";
      const key = String(c.id || c._id || c.uid || email || name).toLowerCase();
      if (map.has(key)) continue;
      map.set(key, {
        key,
        name: name || "Customer",
        email,
        phone,
        joined: joinedRaw,
        isNew: isRecordInPeriod(c, period, ["registeredDate", "createdAt", "date"]),
        periodOrders: 0,
        periodRevenue: 0,
        totalOrders: 0,
        totalSpent: 0,
      });
      setKeys(key, c);
    }

    for (const o of orders) {
      if (isOrderCancelled(o)) continue;
      const uid = String(o.userId || "").trim();
      const email = String(o.customerEmail || "").trim().toLowerCase();
      let key = (uid && byId.get(uid)) || (email && byEmail.get(email)) || "";
      const inPeriod = isRecordInPeriod(o, period);
      if (!key) {
        key = email || String(o.customerName || "guest").trim().toLowerCase() || "guest";
        if (!map.has(key)) {
          map.set(key, {
            key,
            name: String(o.customerName || "Guest Customer"),
            email: String(o.customerEmail || ""),
            phone: String(o.shippingAddress?.phone || ""),
            joined: orderDateIso(o),
            isNew: false,
            periodOrders: 0,
            periodRevenue: 0,
            totalOrders: 0,
            totalSpent: 0,
          });
          setKeys(key, { id: uid, email: o.customerEmail });
        }
      }
      const row = map.get(key);
      if (!row) continue;
      row.totalOrders += 1;
      row.totalSpent += safeNumber(o.total);
      if (inPeriod) {
        row.periodOrders += 1;
        row.periodRevenue += safeNumber(o.total);
      }
    }

    return Array.from(map.values());
  }, [customers, orders, period]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = !q
      ? rows
      : rows.filter(
          (r) =>
            r.name.toLowerCase().includes(q) ||
            r.email.toLowerCase().includes(q) ||
            r.phone.toLowerCase().includes(q)
        );
    return list.sort(
      (a, b) => b.periodRevenue - a.periodRevenue || b.periodOrders - a.periodOrders || a.name.localeCompare(b.name)
    );
  }, [rows, searchTerm]);

  const summary = useMemo(() => {
    const periodRevenue = periodOrders.reduce((sum, o) => sum + safeNumber(o.total), 0);
    const activeBuyerKeys = new Set<string>();
    for (const o of periodOrders) {
      const key = String(o.userId || o.customerEmail || o.customerName || "").trim().toLowerCase();
      if (key) activeBuyerKeys.add(key);
    }
    const newCustomers = rows.filter((r) => r.isNew).length;
    const activeBuyers = activeBuyerKeys.size;
    const repeatBuyers = rows.filter((r) => r.periodOrders > 1).length;
    return {
      totalCustomers: customers.length,
      newCustomers,
      activeBuyers,
      repeatBuyers,
      periodRevenue,
      avgSpend: activeBuyers > 0 ? periodRevenue / activeBuyers : 0,
    };
  }, [customers.length, rows, periodOrders]);

  const topBuyers = useMemo(() => {
    return [...filteredRows]
      .filter((r) => r.periodOrders > 0 || r.periodRevenue > 0)
      .sort((a, b) => b.periodRevenue - a.periodRevenue || b.periodOrders - a.periodOrders)
      .slice(0, 10);
  }, [filteredRows]);

  const monthlyRows = useMemo(() => {
    const rowsByMonth = MONTH_SHORT.map((label) => ({ label, newCustomers: 0, orders: 0, revenue: 0 }));
    for (const c of customers) {
      const d = getRecordDate(c, ["registeredDate", "createdAt", "date"]);
      if (!d || d.getFullYear() !== period.year) continue;
      rowsByMonth[d.getMonth()].newCustomers += 1;
    }
    for (const o of orders) {
      if (isOrderCancelled(o)) continue;
      const d = getRecordDate(o);
      if (!d || d.getFullYear() !== period.year) continue;
      rowsByMonth[d.getMonth()].orders += 1;
      rowsByMonth[d.getMonth()].revenue += safeNumber(o.total);
    }
    return rowsByMonth;
  }, [customers, orders, period.year]);

  const handleExport = () => {
    const csvRows: Array<Array<unknown>> = [
      ["Customers Report", getPeriodLabel(period)],
      ["Total Customers", summary.totalCustomers],
      ["New Customers", summary.newCustomers],
      ["Active Buyers", summary.activeBuyers],
      ["Period Revenue", summary.periodRevenue],
      ["Average Spend / Buyer", summary.avgSpend.toFixed(2)],
      [],
      ["Customer", "Email", "Phone", "Joined", "Period Orders", "Period Revenue", "Time Orders", "Time Revenue"],
      ...filteredRows.map((r) => [
        r.name,
        r.email,
        r.phone,
        formatReportDate(r.joined),
        r.periodOrders,
        r.periodRevenue,
        r.totalOrders,
        r.totalSpent,
      ]),
    ];
    downloadCsv(
      `customer-report-${period.type}-${period.year}${period.type === "monthly" ? `-${period.month + 1}` : ""}.csv`,
      ["Field", "Value"],
      csvRows
    );
  };

  return (
    <div className="space-y-4 pb-10">
      <ReportsPageHeader
        title="Customer Report"
        description="New signups, active buyers, repeat customers and top spenders for the selected period."
        icon={<Users className="h-4.5 w-4.5" />}
        period={period}
        onPeriodChange={setPeriod}
        onExport={handleExport}
        onRefresh={() => void loadData(true)}
        refreshing={isRefreshing}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
        <ReportStatCard
          title="Total Customers"
          value={summary.totalCustomers}
          sub="Registered accounts"
          icon={<Users className="h-4 w-4" />}
          tone="violet"
          loading={isLoading}
        />
        <ReportStatCard
          title="New Customers"
          value={summary.newCustomers}
          sub={getPeriodLabel(period)}
          icon={<UserPlus className="h-4 w-4" />}
          tone="emerald"
          loading={isLoading}
        />
        <ReportStatCard
          title="Active Buyers"
          value={summary.activeBuyers}
          sub="Placed an order in period"
          icon={<ShoppingBag className="h-4 w-4" />}
          tone="sky"
          loading={isLoading}
        />
        <ReportStatCard
          title="Period Revenue"
          value={formatPrice(summary.periodRevenue)}
          sub={`${periodOrders.length} order(s)`}
          icon={<DollarSign className="h-4 w-4" />}
          tone="amber"
          loading={isLoading}
        />
        <ReportStatCard
          title="Avg Spend / Buyer"
          value={formatPrice(summary.avgSpend)}
          sub={`${summary.repeatBuyers} repeat buyer(s)`}
          icon={<Crown className="h-4 w-4" />}
          tone="rose"
          loading={isLoading}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden min-w-0">
          <CardHeader className="py-3 px-4 sm:px-5 bg-muted/30 border-b border-border/70">
            <CardTitle className="text-sm sm:text-base font-bold">Top Customers — {getPeriodLabel(period)}</CardTitle>
            <CardDescription className="text-xs">Customers ranked by revenue in the selected period.</CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto max-h-[360px] overflow-y-auto">
            {topBuyers.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">No customer purchases in this period.</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/20">
                    <TableHead className="w-10 text-center">#</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead className="text-right">Orders</TableHead>
                    <TableHead className="text-right">Revenue</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {topBuyers.map((r, idx) => (
                    <TableRow key={r.key} className="hover:bg-muted/25">
                      <TableCell className="text-center text-xs font-mono text-muted-foreground">{idx + 1}</TableCell>
                      <TableCell>
                        <p className="text-xs font-semibold text-foreground line-clamp-1">{r.name}</p>
                        <p className="text-[10px] text-muted-foreground line-clamp-1">{r.email || r.phone || "—"}</p>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">{r.periodOrders}</TableCell>
                      <TableCell className="text-right font-mono text-xs font-bold text-primary">
                        {formatPrice(r.periodRevenue)}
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
            <CardTitle className="text-sm sm:text-base font-bold">Monthly Customer Activity — {period.year}</CardTitle>
            <CardDescription className="text-xs">New signups, orders and revenue by month.</CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto max-h-[360px] overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/20">
                  <TableHead>Month</TableHead>
                  <TableHead className="text-right">New</TableHead>
                  <TableHead className="text-right">Orders</TableHead>
                  <TableHead className="text-right">Revenue</TableHead>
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
                    <TableCell className="text-right font-mono text-xs text-emerald-600 dark:text-emerald-400">
                      +{r.newCustomers}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">{r.orders}</TableCell>
                    <TableCell className="text-right font-mono text-xs font-bold text-primary">
                      {formatPrice(r.revenue)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-2xl border-border/80 shadow-xs overflow-hidden">
        <CardHeader className="py-3 px-4 sm:px-5 bg-muted/30 border-b border-border/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <CardTitle className="text-sm sm:text-base font-bold">Customer Ledger</CardTitle>
            <CardDescription className="text-xs">Period activity with lifetime totals for every customer.</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search name, email, phone..."
              className="h-8 w-full sm:w-56 rounded-xl text-xs bg-card"
            />
            <Badge variant="outline" className="font-mono text-xs whitespace-nowrap">
              {filteredRows.length} customer(s)
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto max-h-[540px] overflow-y-auto">
          {isLoading ? (
            <div className="p-6 text-center text-xs text-muted-foreground">Loading customers…</div>
          ) : filteredRows.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">No customers found.</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/20">
                  <TableHead className="min-w-[180px]">Customer</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead className="text-center">Segment</TableHead>
                  <TableHead className="text-right">Period Orders</TableHead>
                  <TableHead className="text-right">Period Revenue</TableHead>
                  <TableHead className="text-right">Lifetime Orders</TableHead>
                  <TableHead className="text-right">Lifetime Spent</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.map((r) => (
                  <TableRow key={r.key} className="hover:bg-muted/25">
                    <TableCell>
                      <p className="text-xs font-semibold text-foreground line-clamp-1">{r.name}</p>
                      {r.isNew && (
                        <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">New in period</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <p className="text-xs text-foreground line-clamp-1">{r.email || "—"}</p>
                      <p className="text-[10px] text-muted-foreground line-clamp-1">{r.phone || "—"}</p>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {formatReportDate(r.joined)}
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge
                        className={`text-[10px] font-bold border-0 ${
                          r.periodOrders > 1
                            ? "bg-violet-500/15 text-violet-700 dark:text-violet-300"
                            : r.periodOrders === 1
                              ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                              : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {r.periodOrders > 1 ? "Repeat" : r.periodOrders === 1 ? "Buyer" : "No orders"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">{r.periodOrders}</TableCell>
                    <TableCell className="text-right font-mono text-xs font-bold text-primary">
                      {formatPrice(r.periodRevenue)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">{r.totalOrders}</TableCell>
                    <TableCell className="text-right font-mono text-xs">{formatPrice(r.totalSpent)}</TableCell>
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

function orderDateIso(order: any): string {
  const d = getRecordDate(order);
  return d ? d.toISOString() : "";
}
