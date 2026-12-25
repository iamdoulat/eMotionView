"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Crown,
  Plus,
  Search,
  RefreshCw,
  Pencil,
  Trash2,
  CreditCard,
  Users,
  Sparkles,
  Loader2,
  Printer,
  CheckCircle2,
  Phone,
  Mail,
  Award,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { getAuthHeaders } from "@/lib/client-auth";
import { cn } from "@/lib/utils";
import { MembershipCard } from "@/components/membership/membership-card";
import AdminClubPointsPage from "@/app/admin/club-points/page";
import type {
  CustomerMembership,
  MembershipCardTheme,
  MembershipPlan,
  MembershipTierType,
} from "@/lib/membership";

interface SimpleCustomer {
  id: string;
  name: string;
  email: string;
  mobileNumber: string;
  avatar: string;
  points?: number;
}

type EnrichedMember = CustomerMembership & { points?: number };

export default function AdminMembershipsPage() {
  const { toast } = useToast();
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [members, setMembers] = useState<EnrichedMember[]>([]);
  const [customers, setCustomers] = useState<SimpleCustomer[]>([]);
  const [totalClubPoints, setTotalClubPoints] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Dialog states
  const [isPlanDialogOpen, setIsPlanDialogOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<MembershipPlan | null>(null);
  const [planForm, setPlanForm] = useState({
    name: "",
    tierType: "free" as MembershipTierType,
    discountPercent: 5,
    fee: 0,
    durationDays: 365,
    benefits: "",
    theme: "emerald" as MembershipCardTheme,
    isActive: true,
  });

  const [isMemberDialogOpen, setIsMemberDialogOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<CustomerMembership | null>(null);
  const [memberForm, setMemberForm] = useState({
    customerId: "",
    customerName: "",
    mobileNumber: "",
    email: "",
    avatar: "",
    planId: "",
    tierType: "free" as MembershipTierType,
    discountPercent: 0,
    feePaid: 0,
    status: "active" as "active" | "expired" | "suspended",
    notes: "",
  });

  const [previewMember, setPreviewMember] = useState<CustomerMembership | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/admin/memberships", { headers, cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load memberships");
      const data = await res.json();
      setPlans(Array.isArray(data.plans) ? data.plans : []);
      setMembers(Array.isArray(data.members) ? data.members : []);
      setCustomers(Array.isArray(data.customers) ? data.customers : []);
      setTotalClubPoints(Number(data.totalClubPoints || 0));
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: err?.message || "Could not load membership data.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const freeMembers = useMemo(() => members.filter((m) => m.tierType === "free"), [members]);
  const paidMembers = useMemo(() => members.filter((m) => m.tierType === "paid"), [members]);
  const activePlansCount = useMemo(() => plans.filter((p) => p.isActive).length, [plans]);

  const filterMembers = (list: EnrichedMember[]) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (m) =>
        m.customerName.toLowerCase().includes(q) ||
        m.mobileNumber.toLowerCase().includes(q) ||
        (m.email || "").toLowerCase().includes(q) ||
        m.cardNumber.toLowerCase().includes(q) ||
        m.planName.toLowerCase().includes(q)
    );
  };

  const openAddPlan = () => {
    setEditingPlan(null);
    setPlanForm({
      name: "",
      tierType: "free",
      discountPercent: 5,
      fee: 0,
      durationDays: 365,
      benefits: "",
      theme: "emerald",
      isActive: true,
    });
    setIsPlanDialogOpen(true);
  };

  const openEditPlan = (p: MembershipPlan) => {
    setEditingPlan(p);
    setPlanForm({
      name: p.name,
      tierType: p.tierType,
      discountPercent: p.discountPercent,
      fee: p.fee,
      durationDays: p.durationDays,
      benefits: p.benefits,
      theme: p.theme,
      isActive: p.isActive,
    });
    setIsPlanDialogOpen(true);
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/admin/memberships", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "plan",
          ...(editingPlan ? { id: editingPlan.id } : {}),
          ...planForm,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save plan");
      toast({
        title: editingPlan ? "Plan Updated" : "Plan Created",
        description: `${planForm.name} saved successfully.`,
      });
      setIsPlanDialogOpen(false);
      await loadData();
    } catch (err: any) {
      toast({ variant: "destructive", title: "Save Failed", description: err?.message });
    } finally {
      setIsSaving(false);
    }
  };

  const openEnrollMember = () => {
    setEditingMember(null);
    const defaultPlan = plans[0];
    setMemberForm({
      customerId: "",
      customerName: "",
      mobileNumber: "",
      email: "",
      avatar: "",
      planId: defaultPlan?.id || "",
      tierType: defaultPlan?.tierType || "free",
      discountPercent: defaultPlan?.discountPercent ?? 0,
      feePaid: defaultPlan?.fee ?? 0,
      status: "active",
      notes: "",
    });
    setIsMemberDialogOpen(true);
  };

  const openEditMember = (m: CustomerMembership) => {
    setEditingMember(m);
    setMemberForm({
      customerId: m.customerId || "",
      customerName: m.customerName,
      mobileNumber: m.mobileNumber,
      email: m.email || "",
      avatar: m.avatar || "",
      planId: m.planId,
      tierType: m.tierType,
      discountPercent: m.discountPercent,
      feePaid: m.feePaid,
      status: m.status,
      notes: m.notes || "",
    });
    setIsMemberDialogOpen(true);
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberForm.customerName.trim() || !memberForm.mobileNumber.trim()) {
      toast({
        variant: "destructive",
        title: "Required Fields",
        description: "Customer name and mobile number are required.",
      });
      return;
    }
    setIsSaving(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/admin/memberships", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "member",
          ...(editingMember ? { id: editingMember.id } : {}),
          ...memberForm,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save member");
      toast({
        title: editingMember ? "Membership Updated" : "Customer Enrolled",
        description: `${memberForm.customerName} is connected via ${memberForm.mobileNumber}.`,
      });
      setIsMemberDialogOpen(false);
      await loadData();
    } catch (err: any) {
      toast({ variant: "destructive", title: "Save Failed", description: err?.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (kind: "plan" | "member", id: string, label: string) => {
    if (!confirm(`Delete ${kind} "${label}"?`)) return;
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/admin/memberships?kind=${kind}&id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers,
      });
      if (!res.ok) throw new Error("Delete failed");
      toast({ title: "Deleted", description: `${label} removed.` });
      await loadData();
    } catch (err: any) {
      toast({ variant: "destructive", title: "Delete Failed", description: err?.message });
    }
  };

  const renderMemberTable = (list: EnrichedMember[]) => {
    const filtered = filterMembers(list);
    if (isLoading) {
      return (
        <div className="p-12 flex items-center justify-center text-muted-foreground gap-2 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading memberships...
        </div>
      );
    }
    if (filtered.length === 0) {
      return (
        <div className="p-12 text-center space-y-2">
          <Crown className="h-10 w-10 mx-auto text-muted-foreground/40" />
          <p className="text-sm font-semibold">No members found</p>
          <p className="text-xs text-muted-foreground">
            {searchQuery ? "Try a different mobile number, name, or card #." : "Enroll your first customer to enable automatic POS discounts."}
          </p>
        </div>
      );
    }

    return (
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/30">
              <TableHead className="text-xs font-semibold">Member</TableHead>
              <TableHead className="text-xs font-semibold">Mobile / Email</TableHead>
              <TableHead className="text-xs font-semibold">Card #</TableHead>
              <TableHead className="text-xs font-semibold">Plan &amp; Tier</TableHead>
              <TableHead className="text-xs font-semibold">Discount</TableHead>
              <TableHead className="text-xs font-semibold">Club Points</TableHead>
              <TableHead className="text-xs font-semibold">Status</TableHead>
              <TableHead className="text-xs font-semibold text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((m) => (
              <TableRow key={m.id} className="hover:bg-muted/20">
                <TableCell>
                  <div className="flex items-center gap-2.5">
                    <Avatar className="h-9 w-9 border border-primary/20">
                      <AvatarImage src={m.avatar || ""} alt={m.customerName} />
                      <AvatarFallback className="bg-primary/10 text-primary text-xs font-bold">
                        {m.customerName.slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="text-sm font-semibold text-foreground">{m.customerName}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {m.expiresAt ? `Exp: ${new Date(m.expiresAt).toLocaleDateString()}` : "Lifetime"}
                      </p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="text-xs">
                  <p className="font-medium flex items-center gap-1">
                    <Phone className="h-3 w-3 text-muted-foreground" />
                    {m.mobileNumber}
                  </p>
                  {m.email && (
                    <p className="text-muted-foreground flex items-center gap-1 mt-0.5">
                      <Mail className="h-3 w-3" />
                      {m.email}
                    </p>
                  )}
                </TableCell>
                <TableCell>
                  <code className="text-xs font-mono font-semibold bg-muted px-2 py-0.5 rounded">
                    {m.cardNumber}
                  </code>
                </TableCell>
                <TableCell>
                  <div className="space-y-1">
                    <p className="text-xs font-semibold">{m.planName}</p>
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-[10px] font-bold uppercase",
                        m.tierType === "paid"
                          ? "border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                          : "border-emerald-400 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                      )}
                    >
                      {m.tierType}
                    </Badge>
                  </div>
                </TableCell>
                <TableCell>
                  <Badge className="bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white border-0 font-bold">
                    {m.discountPercent}% OFF
                  </Badge>
                </TableCell>
                <TableCell>
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                    <Award className="h-3 w-3" />
                    {Number(m.points || 0).toLocaleString()} pts
                  </span>
                </TableCell>
                <TableCell>
                  <Badge
                    variant={m.status === "active" ? "default" : "secondary"}
                    className={cn(
                      "text-[11px] capitalize",
                      m.status === "active" && "bg-emerald-600 hover:bg-emerald-600 text-white"
                    )}
                  >
                    {m.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPreviewMember(m)}
                      className="h-8 gap-1 rounded-lg text-xs cursor-pointer"
                    >
                      <CreditCard className="h-3.5 w-3.5 text-primary" /> Card
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => openEditMember(m)}
                      className="h-8 w-8 rounded-lg cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => void handleDelete("member", m.id, m.customerName)}
                      className="h-8 w-8 rounded-lg text-destructive hover:bg-destructive/10 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="rounded-2xl border border-border/80 bg-gradient-to-r from-violet-500/10 via-card to-amber-500/10 p-4 sm:p-5 shadow-xs flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5 min-w-0">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-primary to-amber-500 text-white shadow-md shadow-primary/25">
            <Crown className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight truncate">
              Membership &amp; Points
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Free &amp; Paid membership tiers, mobile-linked automatic POS discounts, and Club Reward Points in one place.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadData()}
            disabled={isLoading}
            className="h-9 gap-1.5 rounded-xl bg-background/80 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isLoading && "animate-spin")} />
            Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={openAddPlan}
            className="h-9 gap-1.5 rounded-xl border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-500/20 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Add Plan
          </Button>
          <Button
            size="sm"
            onClick={openEnrollMember}
            className="h-9 gap-1.5 rounded-xl border-0 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-xs font-bold text-white shadow-md shadow-primary/25 hover:opacity-95 cursor-pointer"
          >
            <Plus className="h-4 w-4" /> Enroll Member
          </Button>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="rounded-2xl border-0 bg-gradient-to-br from-violet-600 via-indigo-600 to-purple-700 text-white shadow-md shadow-violet-500/25">
          <CardContent className="flex items-center gap-3.5 p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm border border-white/25 text-white">
              <Users className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">Total Members</p>
              <p className="text-2xl font-extrabold text-white">{members.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-0 bg-gradient-to-br from-emerald-500 via-teal-600 to-cyan-700 text-white shadow-md shadow-emerald-500/25">
          <CardContent className="flex items-center gap-3.5 p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm border border-white/25 text-white">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">Free Members</p>
              <p className="text-2xl font-extrabold text-white">{freeMembers.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="rounded-2xl border-0 bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 text-white shadow-md shadow-amber-500/25">
          <CardContent className="flex items-center gap-3.5 p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm border border-white/25 text-white">
              <Crown className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">Paid Members</p>
              <p className="text-2xl font-extrabold text-white">{paidMembers.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card
          onClick={() => setActiveTab("plans")}
          className="rounded-2xl border-0 bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-700 text-white shadow-md shadow-sky-500/25 cursor-pointer hover:opacity-95 transition-opacity"
        >
          <CardContent className="flex items-center gap-3.5 p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm border border-white/25 text-white">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">Active Plans</p>
              <p className="text-2xl font-extrabold text-white">{activePlansCount}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs & Table */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <TabsList className="bg-transparent p-0 h-auto flex flex-wrap gap-2">
            <TabsTrigger
              value="all"
              className="rounded-xl text-xs font-semibold px-3.5 py-2 border border-violet-300/70 bg-violet-50/70 text-violet-700 hover:bg-violet-100 dark:bg-violet-950/30 dark:text-violet-300 dark:border-violet-800 data-[state=active]:!bg-gradient-to-r data-[state=active]:from-violet-600 data-[state=active]:to-indigo-600 data-[state=active]:!text-white data-[state=active]:border-transparent data-[state=active]:shadow-md cursor-pointer transition-all"
            >
              All Members ({members.length})
            </TabsTrigger>
            <TabsTrigger
              value="free"
              className="rounded-xl text-xs font-semibold px-3.5 py-2 border border-emerald-300/70 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800 data-[state=active]:!bg-gradient-to-r data-[state=active]:from-emerald-500 data-[state=active]:to-teal-600 data-[state=active]:!text-white data-[state=active]:border-transparent data-[state=active]:shadow-md cursor-pointer transition-all"
            >
              Free ({freeMembers.length})
            </TabsTrigger>
            <TabsTrigger
              value="paid"
              className="rounded-xl text-xs font-semibold px-3.5 py-2 border border-amber-300/70 bg-amber-50/70 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-800 data-[state=active]:!bg-gradient-to-r data-[state=active]:from-amber-500 data-[state=active]:to-orange-500 data-[state=active]:!text-white data-[state=active]:border-transparent data-[state=active]:shadow-md cursor-pointer transition-all"
            >
              Paid ({paidMembers.length})
            </TabsTrigger>
            <TabsTrigger
              value="plans"
              className="rounded-xl text-xs font-semibold px-3.5 py-2 border border-sky-300/70 bg-sky-50/70 text-sky-700 hover:bg-sky-100 dark:bg-sky-950/30 dark:text-sky-300 dark:border-sky-800 data-[state=active]:!bg-gradient-to-r data-[state=active]:from-sky-500 data-[state=active]:to-blue-600 data-[state=active]:!text-white data-[state=active]:border-transparent data-[state=active]:shadow-md cursor-pointer transition-all"
            >
              Plans ({plans.length})
            </TabsTrigger>
            <TabsTrigger
              value="points"
              className="rounded-xl text-xs font-semibold px-3.5 py-2 border border-fuchsia-300/70 bg-fuchsia-50/70 text-fuchsia-700 hover:bg-fuchsia-100 dark:bg-fuchsia-950/30 dark:text-fuchsia-300 dark:border-fuchsia-800 data-[state=active]:!bg-gradient-to-r data-[state=active]:from-fuchsia-600 data-[state=active]:to-pink-600 data-[state=active]:!text-white data-[state=active]:border-transparent data-[state=active]:shadow-md cursor-pointer transition-all"
            >
              Club Points ({totalClubPoints.toLocaleString()})
            </TabsTrigger>
          </TabsList>

          {activeTab !== "plans" && activeTab !== "points" && (
            <div className="relative w-full sm:w-72">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, mobile, email, card #..."
                className="h-9 pl-8 text-xs rounded-xl bg-background"
              />
            </div>
          )}
        </div>

        <TabsContent value="all">
          <Card className="rounded-2xl border-border/80 overflow-hidden shadow-xs">
            <CardContent className="p-0">{renderMemberTable(members)}</CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="free">
          <Card className="rounded-2xl border-border/80 overflow-hidden shadow-xs">
            <CardContent className="p-0">{renderMemberTable(freeMembers)}</CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="paid">
          <Card className="rounded-2xl border-border/80 overflow-hidden shadow-xs">
            <CardContent className="p-0">{renderMemberTable(paidMembers)}</CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="plans">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {plans.map((plan) => (
              <Card
                key={plan.id}
                className={cn(
                  "rounded-2xl overflow-hidden shadow-sm border transition-all hover:shadow-md",
                  plan.tierType === "paid"
                    ? "border-amber-400/40 bg-gradient-to-br from-amber-50/60 via-card to-orange-50/40 dark:from-amber-950/20 dark:to-card"
                    : "border-emerald-400/40 bg-gradient-to-br from-emerald-50/60 via-card to-teal-50/40 dark:from-emerald-950/20 dark:to-card"
                )}
              >
                <div
                  className={cn(
                    "h-1.5 w-full bg-gradient-to-r",
                    plan.theme === "amber"
                      ? "from-amber-400 via-orange-500 to-rose-500"
                      : plan.theme === "emerald"
                        ? "from-emerald-400 via-teal-500 to-cyan-500"
                        : plan.theme === "rose"
                          ? "from-rose-400 via-pink-500 to-fuchsia-600"
                          : plan.theme === "slate"
                            ? "from-slate-600 via-slate-700 to-zinc-800"
                            : "from-violet-500 via-indigo-500 to-fuchsia-600"
                  )}
                />
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Badge
                        variant="outline"
                        className={cn(
                          "text-[10px] font-bold uppercase mb-1.5",
                          plan.tierType === "paid"
                            ? "border-amber-400 bg-amber-50 text-amber-700"
                            : "border-emerald-400 bg-emerald-50 text-emerald-700"
                        )}
                      >
                        {plan.tierType}
                      </Badge>
                      <CardTitle className="text-base">{plan.name}</CardTitle>
                    </div>
                    <div className="text-right">
                      <p className="text-xl font-extrabold text-primary">{plan.discountPercent}%</p>
                      <p className="text-[10px] text-muted-foreground">Auto Off</p>
                    </div>
                  </div>
                  <CardDescription className="text-xs">
                    {plan.tierType === "paid" ? `Fee: ৳${plan.fee}` : "Free to join"} ·{" "}
                    {plan.durationDays > 0 ? `${plan.durationDays} days` : "Lifetime"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {plan.benefits && <p className="text-xs text-muted-foreground">{plan.benefits}</p>}
                  <div className="flex items-center justify-end gap-2 pt-2 border-t">
                    <Button variant="outline" size="sm" onClick={() => openEditPlan(plan)} className="h-8 text-xs rounded-lg gap-1 cursor-pointer">
                      <Pencil className="h-3 w-3" /> Edit
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleDelete("plan", plan.id, plan.name)}
                      className="h-8 text-xs rounded-lg text-destructive hover:bg-destructive/10 gap-1 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" /> Delete
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
            {plans.length === 0 && !isLoading && (
              <Card className="sm:col-span-2 lg:col-span-3 rounded-2xl border-dashed p-10 text-center">
                <p className="text-sm font-semibold">No membership plans yet</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Create Free or Paid plans (e.g. Silver Free 2%, Gold Paid 5%, Platinum VIP 10%).
                </p>
              </Card>
            )}
          </div>
        </TabsContent>
        <TabsContent value="points">
          <AdminClubPointsPage />
        </TabsContent>
      </Tabs>

      {/* Plan Modal */}
      <Dialog open={isPlanDialogOpen} onOpenChange={setIsPlanDialogOpen}>
        <DialogContent className="sm:max-w-[460px] rounded-2xl">
          <DialogHeader>
            <DialogTitle>{editingPlan ? "Edit Membership Plan" : "Create Membership Plan"}</DialogTitle>
            <DialogDescription className="text-xs">
              Define the tier, automatic discount %, fee, and card theme.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSavePlan} className="space-y-3.5 pt-2">
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Plan Name *</Label>
              <Input
                value={planForm.name}
                onChange={(e) => setPlanForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Gold VIP"
                required
                className="h-9 rounded-xl"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Tier Type</Label>
                <Select
                  value={planForm.tierType}
                  onValueChange={(val: MembershipTierType) =>
                    setPlanForm((p) => ({ ...p, tierType: val, fee: val === "free" ? 0 : p.fee }))
                  }
                >
                  <SelectTrigger className="h-9 rounded-xl text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="free">Free</SelectItem>
                    <SelectItem value="paid">Paid</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Discount %</Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={planForm.discountPercent}
                  onChange={(e) => setPlanForm((p) => ({ ...p, discountPercent: Number(e.target.value) || 0 }))}
                  className="h-9 rounded-xl"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Membership Fee (৳)</Label>
                <Input
                  type="number"
                  min={0}
                  disabled={planForm.tierType === "free"}
                  value={planForm.fee}
                  onChange={(e) => setPlanForm((p) => ({ ...p, fee: Number(e.target.value) || 0 }))}
                  className="h-9 rounded-xl"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Duration (Days, 0 = Lifetime)</Label>
                <Input
                  type="number"
                  min={0}
                  value={planForm.durationDays}
                  onChange={(e) => setPlanForm((p) => ({ ...p, durationDays: Number(e.target.value) || 0 }))}
                  className="h-9 rounded-xl"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Card Color Theme</Label>
              <Select
                value={planForm.theme}
                onValueChange={(val: MembershipCardTheme) => setPlanForm((p) => ({ ...p, theme: val }))}
              >
                <SelectTrigger className="h-9 rounded-xl text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="violet">Royal Violet</SelectItem>
                  <SelectItem value="emerald">Emerald Teal</SelectItem>
                  <SelectItem value="amber">Gold Amber</SelectItem>
                  <SelectItem value="rose">Rose Pink</SelectItem>
                  <SelectItem value="slate">Obsidian Black</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs font-semibold">Benefits</Label>
              <Textarea
                value={planForm.benefits}
                onChange={(e) => setPlanForm((p) => ({ ...p, benefits: e.target.value }))}
                rows={2}
                placeholder="Extra discount on every POS & online order..."
                className="rounded-xl text-xs"
              />
            </div>
            <div className="flex items-center justify-between rounded-xl border bg-muted/30 px-3 py-2">
              <div>
                <Label htmlFor="plan-active-toggle" className="text-xs font-semibold">
                  Active Plan
                </Label>
                <p className="text-[10px] text-muted-foreground">
                  Saving updates discount %, name, tier, and theme for enrolled members on this plan.
                </p>
              </div>
              <Switch
                id="plan-active-toggle"
                checked={planForm.isActive}
                onCheckedChange={(checked) => setPlanForm((p) => ({ ...p, isActive: checked }))}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsPlanDialogOpen(false)} className="rounded-xl">
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSaving}
                className="rounded-xl border-0 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white"
              >
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Plan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Enroll / Edit Member Modal */}
      <Dialog open={isMemberDialogOpen} onOpenChange={setIsMemberDialogOpen}>
        <DialogContent className="sm:max-w-[480px] rounded-2xl">
          <DialogHeader>
            <DialogTitle>{editingMember ? "Edit Customer Membership" : "Enroll Customer in Membership"}</DialogTitle>
            <DialogDescription className="text-xs">
              Link a membership plan to the customer&apos;s mobile number for automatic POS counter discounts.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveMember} className="space-y-3.5 pt-2">
            {!editingMember && customers.length > 0 && (
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Quick Select Registered Customer</Label>
                <Select
                  value={memberForm.customerId || "manual"}
                  onValueChange={(val) => {
                    if (val === "manual") return;
                    const found = customers.find((c) => c.id === val);
                    if (found) {
                      setMemberForm((p) => ({
                        ...p,
                        customerId: found.id,
                        customerName: found.name || p.customerName,
                        mobileNumber: found.mobileNumber || p.mobileNumber,
                        email: found.email || p.email,
                        avatar: found.avatar || "",
                      }));
                    }
                  }}
                >
                  <SelectTrigger className="h-9 rounded-xl text-xs">
                    <SelectValue placeholder="Choose existing customer..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="manual">Enter manually</SelectItem>
                    {customers.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name} {c.mobileNumber ? `(${c.mobileNumber})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Customer Name *</Label>
                <Input
                  value={memberForm.customerName}
                  onChange={(e) => setMemberForm((p) => ({ ...p, customerName: e.target.value }))}
                  required
                  className="h-9 rounded-xl"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Mobile Number *</Label>
                <Input
                  value={memberForm.mobileNumber}
                  onChange={(e) => setMemberForm((p) => ({ ...p, mobileNumber: e.target.value }))}
                  placeholder="01XXXXXXXXX"
                  required
                  className="h-9 rounded-xl"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs font-semibold">Email</Label>
              <Input
                type="email"
                value={memberForm.email}
                onChange={(e) => setMemberForm((p) => ({ ...p, email: e.target.value }))}
                className="h-9 rounded-xl"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Membership Plan</Label>
                <Select
                  value={memberForm.planId || undefined}
                  onValueChange={(val) => {
                    const p = plans.find((x) => x.id === val);
                    if (p) {
                      setMemberForm((prev) => ({
                        ...prev,
                        planId: p.id,
                        tierType: p.tierType,
                        discountPercent: p.discountPercent,
                        feePaid: p.fee,
                      }));
                    }
                  }}
                >
                  <SelectTrigger className="h-9 rounded-xl text-xs">
                    <SelectValue placeholder="Select plan..." />
                  </SelectTrigger>
                  <SelectContent>
                    {plans.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} ({p.discountPercent}% · {p.tierType})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Extra Discount %</Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={memberForm.discountPercent}
                  onChange={(e) => setMemberForm((p) => ({ ...p, discountPercent: Number(e.target.value) || 0 }))}
                  className="h-9 rounded-xl"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Fee Paid (৳)</Label>
                <Input
                  type="number"
                  min={0}
                  value={memberForm.feePaid}
                  onChange={(e) => setMemberForm((p) => ({ ...p, feePaid: Number(e.target.value) || 0 }))}
                  className="h-9 rounded-xl"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs font-semibold">Status</Label>
                <Select
                  value={memberForm.status}
                  onValueChange={(val: "active" | "expired" | "suspended") =>
                    setMemberForm((p) => ({ ...p, status: val }))
                  }
                >
                  <SelectTrigger className="h-9 rounded-xl text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="expired">Expired</SelectItem>
                    <SelectItem value="suspended">Suspended</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsMemberDialogOpen(false)} className="rounded-xl">
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSaving}
                className="rounded-xl border-0 bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white"
              >
                {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Member"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Digital Membership Card Preview Modal */}
      <Dialog open={Boolean(previewMember)} onOpenChange={(open) => !open && setPreviewMember(null)}>
        <DialogContent className="sm:max-w-[440px] rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Crown className="h-5 w-5 text-amber-500" /> Customer Membership Card
            </DialogTitle>
          </DialogHeader>
          {previewMember && (
            <div className="space-y-4">
              <MembershipCard member={previewMember} />
              <div className="flex justify-end gap-2 print:hidden">
                <Button variant="outline" size="sm" onClick={() => window.print()} className="rounded-xl gap-1.5 cursor-pointer">
                  <Printer className="h-3.5 w-3.5" /> Print Card
                </Button>
                <Button size="sm" onClick={() => setPreviewMember(null)} className="rounded-xl cursor-pointer">
                  Close
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
