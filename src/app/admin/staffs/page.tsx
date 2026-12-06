"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import { useForm, type SubmitHandler } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Link from "next/link";
import { type User } from "@/lib/placeholder-data";
import {
  PERMISSION_GROUPS,
  ALL_PERMISSION_IDS,
  MANAGER_PRESET_IDS,
  STAFF_PRESET_IDS,
  ROLE_DESCRIPTIONS,
  normalizePermissionIds,
  getDefaultPermissionsForRole,
} from "@/lib/staff-permissions";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Users,
  Shield,
  ShieldCheck,
  ShieldAlert,
  UserPlus,
  UserCheck,
  Mail,
  Phone,
  Building2,
  Calendar,
  Clock,
  Key,
  CheckCircle2,
  XCircle,
  Search,
  Filter,
  RotateCcw,
  MoreHorizontal,
  Edit,
  Eye,
  Trash2,
  Loader2,
  Sparkles,
  Info,
  Copy,
  Check,
  RefreshCw,
  ExternalLink,
  Lock,
  Ban,
} from "lucide-react";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";

type StaffMember = User & {
  isBootstrapAdmin?: boolean;
  isCurrentSessionUser?: boolean;
};

const DEPARTMENT_PRESETS = [
  "System Administration",
  "Inventory & Operations",
  "Customer Support & Dispatch",
  "E-Commerce & Merchandising",
  "Finance & Accounts",
  "Marketing & Promotions",
  "IT & Security",
];

// ==========================================
// ZOD VALIDATION SCHEMA
// ==========================================
const userSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters."),
  email: z.string().email("Invalid email address."),
  mobileNumber: z.string().optional(),
  department: z.string().min(1, "Department is required."),
  role: z.enum(["Admin", "Manager", "Staff"], { required_error: "Role is required." }),
  status: z.enum(["Active", "Inactive"], { required_error: "Status is required." }),
  avatar: z.string().optional(),
  bio: z.string().optional(),
  permissions: z.array(z.string()).default([]),
});

type UserFormData = z.infer<typeof userSchema>;

export default function AdminStaffsPage() {
  const [users, setUsers] = useState<StaffMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Filter and search states
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [departmentFilter, setDepartmentFilter] = useState<string>("all");

  // Modal dialog states
  const [userToEdit, setUserToEdit] = useState<StaffMember | null>(null);
  const [userToView, setUserToView] = useState<StaffMember | null>(null);
  const [userToDelete, setUserToDelete] = useState<StaffMember | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [activeFormTab, setActiveFormTab] = useState("profile");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const { toast } = useToast();

  const form = useForm<UserFormData>({
    resolver: zodResolver(userSchema),
    defaultValues: {
      name: "",
      email: "",
      mobileNumber: "",
      department: "Customer Support & Dispatch",
      role: "Staff",
      status: "Active",
      avatar: "",
      bio: "",
      permissions: STAFF_PRESET_IDS,
    },
  });

  // Watch role & permissions in form
  const currentRole = form.watch("role");
  const currentPermissions = form.watch("permissions") || [];
  const currentAvatar = form.watch("avatar");
  const currentName = form.watch("name");

  // Load real staff records (Admin, Manager, Staff only — no customers or demo rows)
  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/admin/staffs", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to fetch staff members");
      }
      const staffList = Array.isArray(data?.staffs) ? (data.staffs as StaffMember[]) : [];
      setUsers(staffList);
    } catch (error: any) {
      console.error("Failed to fetch staff members:", error);
      toast({
        variant: "destructive",
        title: "Failed to Load Staff",
        description: error?.message || "Could not load internal team members.",
      });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  // Filter only staff members (exclude customers)
  const staffMembers = useMemo(() => {
    return users.filter((u) => u.role !== "Customer");
  }, [users]);

  // Derived filtered staff list
  const filteredStaff = useMemo(() => {
    return staffMembers.filter((staff) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        staff.name.toLowerCase().includes(q) ||
        staff.email.toLowerCase().includes(q) ||
        (staff.mobileNumber && staff.mobileNumber.toLowerCase().includes(q)) ||
        (staff.department && staff.department.toLowerCase().includes(q));

      const matchesRole = roleFilter === "all" || staff.role === roleFilter;
      const matchesStatus = statusFilter === "all" || staff.status === statusFilter;
      const matchesDept = departmentFilter === "all" || staff.department === departmentFilter;

      return matchesSearch && matchesRole && matchesStatus && matchesDept;
    });
  }, [staffMembers, searchQuery, roleFilter, statusFilter, departmentFilter]);

  // Metric stats
  const stats = useMemo(() => {
    const total = staffMembers.length;
    const admins = staffMembers.filter((u) => u.role === "Admin").length;
    const managers = staffMembers.filter((u) => u.role === "Manager").length;
    const active = staffMembers.filter((u) => u.status === "Active").length;
    return { total, admins, managers, active };
  }, [staffMembers]);

  // Unique departments for filter dropdown
  const uniqueDepartments = useMemo(() => {
    const depts = new Set<string>();
    staffMembers.forEach((s) => {
      if (s.department) depts.add(s.department);
    });
    return Array.from(depts);
  }, [staffMembers]);

  // Open Form Dialog (Add or Edit)
  const handleOpenForm = (user?: StaffMember | null, initialTab: "profile" | "role" | "permissions" = "profile") => {
    setActiveFormTab(initialTab);
    if (user) {
      const normalizedPerms =
        user.role === "Admin"
          ? ALL_PERMISSION_IDS
          : Array.isArray(user.permissions)
          ? normalizePermissionIds(user.permissions)
          : getDefaultPermissionsForRole(user.role);
      setUserToEdit(user);
      form.reset({
        name: user.name,
        email: user.email,
        mobileNumber: user.mobileNumber || "",
        department: user.department || "Customer Support & Dispatch",
        role: user.role as "Admin" | "Manager" | "Staff",
        status: user.status,
        avatar: user.avatar || "",
        bio: user.bio || "",
        permissions: normalizedPerms,
      });
    } else {
      setUserToEdit(null);
      form.reset({
        name: "",
        email: "",
        mobileNumber: "",
        department: "Customer Support & Dispatch",
        role: "Staff",
        status: "Active",
        avatar: "",
        bio: "",
        permissions: STAFF_PRESET_IDS,
      });
    }
    setIsFormOpen(true);
  };

  // Toggle active/suspended status directly from the table
  const handleToggleStatus = async (staff: StaffMember) => {
    const nextStatus = staff.status === "Active" ? "Inactive" : "Active";
    try {
      const res = await fetch("/api/admin/staffs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: staff.id, status: nextStatus }),
      });
      const result = await res.json();
      if (!res.ok) {
        throw new Error(result?.error || "Could not update status.");
      }
      setUsers((prev) =>
        prev.map((u) => (u.id === staff.id ? { ...u, status: nextStatus } : u))
      );
      toast({
        title: nextStatus === "Active" ? "Staff Reactivated" : "Staff Suspended",
        description: `${staff.name} is now ${nextStatus}.`,
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Status Update Blocked",
        description: error?.message || "Failed to update account status.",
      });
    }
  };

  const handleCloseForm = () => {
    setIsFormOpen(false);
    setUserToEdit(null);
  };

  // Open View Details Dialog
  const handleOpenView = (user: User) => {
    setUserToView(user);
    setIsViewOpen(true);
  };

  const handleCloseView = () => {
    setIsViewOpen(false);
    setUserToView(null);
  };

  // Switch from View to Edit
  const handleSwitchToEdit = (tab: "profile" | "role" | "permissions" = "profile") => {
    if (userToView) {
      const targetUser = userToView;
      handleCloseView();
      setTimeout(() => {
        handleOpenForm(targetUser, tab);
      }, 150);
    }
  };

  // Quick preset application for permissions
  const handleApplyPermissionPreset = (preset: "admin" | "manager" | "staff" | "clear") => {
    if (preset === "admin") {
      form.setValue("permissions", ALL_PERMISSION_IDS, { shouldDirty: true });
    } else if (preset === "manager") {
      form.setValue("permissions", MANAGER_PRESET_IDS, { shouldDirty: true });
    } else if (preset === "staff") {
      form.setValue("permissions", STAFF_PRESET_IDS, { shouldDirty: true });
    } else {
      form.setValue("permissions", [], { shouldDirty: true });
    }
  };

  // Quick avatar generator
  const handleGenerateInitialsAvatar = () => {
    const name = form.getValues("name") || "Staff Member";
    const initial = encodeURIComponent(name.charAt(0).toUpperCase());
    const bgColors = ["4f46e5", "059669", "d97706", "dc2626", "0891b2", "7c3aed"];
    const randomBg = bgColors[Math.floor(Math.random() * bgColors.length)];
    const avatarUrl = `https://ui-avatars.com/api/?name=${initial}&background=${randomBg}&color=fff&size=160&bold=true`;
    form.setValue("avatar", avatarUrl, { shouldDirty: true });
  };

  // Copy helper
  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
    toast({ title: "Copied to clipboard", description: text });
  };

  // Save handler (Add or Update via /api/admin/staffs)
  const onSubmit: SubmitHandler<UserFormData> = async (data) => {
    setIsSubmitting(true);
    try {
      const finalAvatar =
        data.avatar?.trim() ||
        `https://ui-avatars.com/api/?name=${encodeURIComponent(data.name)}&background=0284c7&color=fff&size=160&bold=true`;

      if (userToEdit) {
        const res = await fetch("/api/admin/staffs", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: userToEdit.id,
            name: data.name,
            email: data.email,
            mobileNumber: data.mobileNumber || "",
            department: data.department,
            role: data.role,
            status: data.status,
            avatar: finalAvatar,
            bio: data.bio || "",
            permissions: data.permissions,
          }),
        });
        const result = await res.json();
        if (!res.ok) {
          throw new Error(result?.error || "Failed to update staff member");
        }
        const saved = (result.staff || {
          ...userToEdit,
          ...data,
          avatar: finalAvatar,
        }) as StaffMember;

        setUsers((prev) => prev.map((u) => (u.id === userToEdit.id ? saved : u)));
        toast({
          title: "Staff Member Updated",
          description: `${data.name}'s profile and access permissions have been saved to database.`,
        });
      } else {
        const res = await fetch("/api/admin/staffs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: data.name,
            email: data.email,
            mobileNumber: data.mobileNumber || "",
            department: data.department,
            role: data.role,
            status: data.status,
            avatar: finalAvatar,
            bio: data.bio || "",
            permissions: data.permissions,
          }),
        });
        const result = await res.json();
        if (!res.ok) {
          throw new Error(result?.error || "Failed to add staff member");
        }
        const createdStaff = result.staff as StaffMember;
        setUsers((prev) => [createdStaff, ...prev]);
        toast({
          title: "Staff Member Added",
          description: `${data.name} has been saved to internal staffs.`,
        });
      }

      handleCloseForm();
    } catch (error: any) {
      console.error("Error saving staff member:", error);
      toast({
        variant: "destructive",
        title: "Error Saving Staff",
        description: error?.message || "Failed to save staff member record. Please try again.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete staff handler
  const handleDeleteUser = async () => {
    if (!userToDelete) return;
    try {
      const res = await fetch(`/api/admin/staffs?id=${encodeURIComponent(userToDelete.id)}`, {
        method: "DELETE",
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(result?.error || "Could not remove staff member.");
      }

      setUsers((prev) => prev.filter((u) => u.id !== userToDelete.id));
      toast({
        title: "Staff Member Removed",
        description: `${userToDelete.name} has been removed from internal staffs.`,
      });
    } catch (error: any) {
      console.error("Error deleting staff member:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: error?.message || "Could not remove staff member.",
      });
    } finally {
      setUserToDelete(null);
    }
  };

  // Helper for role badge colors
  const getRoleBadge = (role: string) => {
    switch (role) {
      case "Admin":
        return (
          <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30 flex items-center gap-1">
            <ShieldAlert className="h-3 w-3" />
            Admin
          </Badge>
        );
      case "Manager":
        return (
          <Badge className="bg-indigo-500/15 text-indigo-700 dark:text-indigo-400 border border-indigo-500/30 flex items-center gap-1">
            <ShieldCheck className="h-3 w-3" />
            Manager
          </Badge>
        );
      default:
        return (
          <Badge className="bg-slate-500/15 text-slate-700 dark:text-slate-300 border border-slate-500/30 flex items-center gap-1">
            <Shield className="h-3 w-3" />
            Staff
          </Badge>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* ========================================================= */}
      {/* TOP HEADER CARD & ACTION BAR                             */}
      {/* ========================================================= */}
      <Card className="rounded-2xl border-border/80 shadow-xs bg-card overflow-hidden">
        <CardContent className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-violet-600 via-primary to-fuchsia-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-primary/25">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Staff &amp; Access Control</h1>
                <Badge className="bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white border-0 text-[11px] shadow-xs">
                  Internal Team
                </Badge>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
                All Admins, Managers, and Staff accounts live here under Administration. Shoppers live separately in Customers.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              asChild
              size="sm"
              className="h-9 rounded-xl gap-1.5 text-xs font-semibold bg-gradient-to-r from-cyan-600 via-blue-600 to-indigo-600 hover:opacity-95 text-white shadow-md shadow-blue-500/20 border-0"
            >
              <Link href="/admin/customers">
                <Users className="h-3.5 w-3.5" />
                <span>Customers</span>
              </Link>
            </Button>
            <Button
              size="sm"
              onClick={fetchUsers}
              disabled={isLoading}
              className="h-9 rounded-xl gap-1.5 text-xs font-semibold bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 hover:opacity-95 text-white shadow-md shadow-indigo-500/20 border-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </Button>
            <Button
              size="sm"
              onClick={() => handleOpenForm()}
              className="h-9 rounded-xl gap-1.5 text-xs font-semibold bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 hover:opacity-95 text-white shadow-md shadow-primary/25 border-0"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Add Staff Member</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* ========================================================= */}
      {/* METRIC CARDS                                             */}
      {/* ========================================================= */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="rounded-2xl border-border/80 shadow-xs">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-violet-600 via-primary to-fuchsia-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-primary/25">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Total Staff</p>
              <h3 className="text-2xl font-bold">{stats.total}</h3>
              <p className="text-[11px] text-muted-foreground">Authorized team members</p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/80 shadow-xs">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-rose-500 via-red-500 to-pink-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-rose-500/25">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Administrators</p>
              <h3 className="text-2xl font-bold text-rose-600 dark:text-rose-400">{stats.admins}</h3>
              <p className="text-[11px] text-muted-foreground">Full system access</p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/80 shadow-xs">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-blue-500 via-indigo-500 to-cyan-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-500/25">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Managers</p>
              <h3 className="text-2xl font-bold text-indigo-600 dark:text-indigo-400">{stats.managers}</h3>
              <p className="text-[11px] text-muted-foreground">Catalog & order supervisors</p>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-border/80 shadow-xs">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-emerald-500 via-teal-500 to-green-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-emerald-500/25">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Active Staff</p>
              <h3 className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{stats.active}</h3>
              <p className="text-[11px] text-muted-foreground">Login permitted</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ========================================================= */}
      {/* FILTER & SEARCH TOOLBAR                                   */}
      {/* ========================================================= */}
      <Card className="border-border/60 shadow-sm">
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search staff by name, email, phone, or department..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 bg-background/50"
              />
            </div>

            {/* Dropdown Filters */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Role filter */}
              <Select value={roleFilter} onValueChange={setRoleFilter}>
                <SelectTrigger className="w-[130px] h-9 text-xs">
                  <SelectValue placeholder="Role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Roles</SelectItem>
                  <SelectItem value="Admin">Admin</SelectItem>
                  <SelectItem value="Manager">Manager</SelectItem>
                  <SelectItem value="Staff">Staff</SelectItem>
                </SelectContent>
              </Select>

              {/* Status filter */}
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[125px] h-9 text-xs">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="Active">Active</SelectItem>
                  <SelectItem value="Inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>

              {/* Department filter */}
              {uniqueDepartments.length > 0 && (
                <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                  <SelectTrigger className="w-[160px] h-9 text-xs">
                    <SelectValue placeholder="Department" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Departments</SelectItem>
                    {uniqueDepartments.map((dept) => (
                      <SelectItem key={dept} value={dept}>
                        {dept}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {/* Reset filter button */}
              {(searchQuery || roleFilter !== "all" || statusFilter !== "all" || departmentFilter !== "all") && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearchQuery("");
                    setRoleFilter("all");
                    setStatusFilter("all");
                    setDepartmentFilter("all");
                  }}
                  className="h-9 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  <RotateCcw className="h-3.5 w-3.5 mr-1" />
                  Reset
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ========================================================= */}
      {/* STAFF TABLE                                              */}
      {/* ========================================================= */}
      <Card className="border-border/60 shadow-sm overflow-hidden">
        <CardHeader className="p-4 sm:p-6 border-b bg-muted/20">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg">Staff Directory</CardTitle>
              <CardDescription>
                Showing {filteredStaff.length} of {staffMembers.length} staff accounts
              </CardDescription>
            </div>
            <Badge className="font-mono text-xs bg-gradient-to-r from-violet-600 via-primary to-fuchsia-600 text-white border-0 shadow-xs">
              {filteredStaff.length} Result{filteredStaff.length === 1 ? "" : "s"}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-muted/30">
              <TableRow className="bg-muted/30">
                <TableHead className="w-[270px]">Staff Member</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Permissions</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden lg:table-cell">Last Login</TableHead>
                <TableHead className="text-right pr-6">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-32 text-center">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Loader2 className="h-7 w-7 animate-spin text-primary" />
                      <p className="text-xs text-muted-foreground">Loading staff accounts...</p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : filteredStaff.length > 0 ? (
                filteredStaff.map((staff) => {
                  const effectivePerms =
                    staff.role === "Admin"
                      ? ALL_PERMISSION_IDS
                      : normalizePermissionIds(staff.permissions);
                  return (
                  <TableRow key={staff.id} className="hover:bg-muted/40 transition-colors">
                    {/* Member & Email */}
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar className="h-10 w-10 border border-border shadow-xs">
                          <AvatarImage src={staff.avatar} alt={staff.name} />
                          <AvatarFallback className="bg-primary/10 text-primary font-semibold text-xs">
                            {staff.name
                              .split(" ")
                              .map((n) => n[0])
                              .join("")
                              .slice(0, 2)
                              .toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-medium text-sm text-foreground truncate">{staff.name}</span>
                            {staff.isCurrentSessionUser && (
                              <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4 shrink-0">
                                You
                              </Badge>
                            )}
                            {staff.isBootstrapAdmin && (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 border-rose-500/30 text-rose-600 shrink-0">
                                Owner
                              </Badge>
                            )}
                          </div>
                          <span className="text-xs text-muted-foreground truncate">{staff.email}</span>
                          {staff.mobileNumber && (
                            <span className="text-[11px] text-muted-foreground/80 flex items-center gap-1 mt-0.5">
                              <Phone className="h-3 w-3" />
                              {staff.mobileNumber}
                            </span>
                          )}
                        </div>
                      </div>
                    </TableCell>

                    {/* Department */}
                    <TableCell>
                      <div className="flex items-center gap-1.5 text-xs text-foreground/80">
                        <Building2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                        <span className="truncate max-w-[140px]">{staff.department || "Operations"}</span>
                      </div>
                    </TableCell>

                    {/* Role */}
                    <TableCell>{getRoleBadge(staff.role)}</TableCell>

                    {/* Permissions Summary */}
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => handleOpenForm(staff, "permissions")}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-background hover:bg-muted px-2.5 py-1 text-[11px] font-medium transition-colors"
                        title="Click to customize module permissions"
                      >
                        <Key className="h-3 w-3 text-primary" />
                        {staff.role === "Admin" ? (
                          <span>Full Root ({ALL_PERMISSION_IDS.length}/{ALL_PERMISSION_IDS.length})</span>
                        ) : (
                          <span>
                            {effectivePerms.length}/{ALL_PERMISSION_IDS.length} Modules
                          </span>
                        )}
                      </button>
                    </TableCell>

                    {/* Status */}
                    <TableCell>
                      {staff.status === "Active" ? (
                        <Badge variant="outline" className="border-emerald-500/40 text-emerald-600 bg-emerald-500/10 gap-1.5 text-xs font-medium">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          Active
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="border-muted text-muted-foreground bg-muted/40 gap-1.5 text-xs">
                          <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground" />
                          Inactive
                        </Badge>
                      )}
                    </TableCell>

                    {/* Last Login */}
                    <TableCell className="hidden lg:table-cell text-xs text-muted-foreground">
                      {staff.lastLogin ? format(new Date(staff.lastLogin), "MMM d, h:mm a") : "Never"}
                    </TableCell>

                    {/* Actions Menu */}
                    <TableCell className="text-right pr-6">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button aria-haspopup="true" size="icon" variant="ghost" className="h-8 w-8 hover:bg-muted">
                            <MoreHorizontal className="h-4 w-4" />
                            <span className="sr-only">Actions</span>
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          <DropdownMenuLabel>Staff Actions</DropdownMenuLabel>
                          <DropdownMenuItem onClick={() => handleOpenView(staff)} className="cursor-pointer">
                            <Eye className="mr-2 h-4 w-4 text-primary" />
                            View Details
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleOpenForm(staff, "profile")} className="cursor-pointer">
                            <Edit className="mr-2 h-4 w-4 text-indigo-600" />
                            Edit Profile & Role
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleOpenForm(staff, "permissions")} className="cursor-pointer">
                            <Key className="mr-2 h-4 w-4 text-amber-600" />
                            Configure Permissions
                          </DropdownMenuItem>
                          {!staff.isCurrentSessionUser && (
                            <DropdownMenuItem onClick={() => handleToggleStatus(staff)} className="cursor-pointer">
                              {staff.status === "Active" ? (
                                <>
                                  <Ban className="mr-2 h-4 w-4 text-amber-600" />
                                  Suspend Access
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="mr-2 h-4 w-4 text-emerald-600" />
                                  Activate Access
                                </>
                              )}
                            </DropdownMenuItem>
                          )}
                          {!staff.isCurrentSessionUser && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-destructive cursor-pointer focus:text-destructive"
                                onClick={() => setUserToDelete(staff)}
                              >
                                <Trash2 className="mr-2 h-4 w-4" />
                                Remove Staff
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={7} className="h-32 text-center">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <Users className="h-8 w-8 text-muted-foreground/50" />
                      <p className="text-sm font-medium">No staff members found</p>
                      <p className="text-xs text-muted-foreground">
                        {searchQuery || roleFilter !== "all" || statusFilter !== "all"
                          ? "Try adjusting your search filters"
                          : "Click 'Add Staff Member' to register team members"}
                      </p>
                    </div>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* ========================================================= */}
      {/* ADD / EDIT STAFF MEMBER MODAL                             */}
      {/* ========================================================= */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="sm:max-w-2xl lg:max-w-3xl max-h-[92vh] flex flex-col p-0 overflow-hidden shadow-2xl">
          {/* Pinned Header */}
          <DialogHeader className="p-6 pb-4 border-b bg-muted/20 shrink-0">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                {userToEdit ? <Edit className="h-5 w-5" /> : <UserPlus className="h-5 w-5" />}
              </div>
              <div className="min-w-0 pr-8">
                <DialogTitle className="text-xl font-bold truncate">
                  {userToEdit ? `Edit Staff Member: ${userToEdit.name}` : "Add New Staff Member"}
                </DialogTitle>
                <DialogDescription className="text-xs mt-0.5">
                  {userToEdit
                    ? "Update contact credentials, assigned department, and granular administrative permissions."
                    : "Register an internal team member, select their role, and assign administrative permissions."}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {/* Modal Form with 3 Tabs */}
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col flex-1 min-h-0">
              <Tabs
                value={activeFormTab}
                onValueChange={setActiveFormTab}
                className="flex-1 flex flex-col min-h-0"
              >
                {/* Pinned Tab Bar */}
                <div className="px-6 pt-3 pb-2 border-b bg-background shrink-0">
                  <TabsList className="grid grid-cols-3 w-full h-10">
                    <TabsTrigger value="profile" className="text-xs gap-1.5">
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Profile & Account</span>
                    </TabsTrigger>
                    <TabsTrigger value="role" className="text-xs gap-1.5">
                      <Shield className="h-3.5 w-3.5" />
                      <span>Role & Department</span>
                    </TabsTrigger>
                    <TabsTrigger value="permissions" className="text-xs gap-1.5">
                      <Key className="h-3.5 w-3.5" />
                      <span>Permissions ({currentPermissions.length})</span>
                    </TabsTrigger>
                  </TabsList>
                </div>

                {/* Scrollable Tab Content Container */}
                <div className="flex-1 overflow-y-auto modal-scrollbar p-6 space-y-6">
                  {/* TAB 1: PROFILE & CONTACT */}
                  <TabsContent value="profile" className="mt-0 space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Full Name */}
                      <FormField
                        control={form.control}
                        name="name"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-semibold">
                              Full Name <span className="text-rose-500">*</span>
                            </FormLabel>
                            <FormControl>
                              <Input placeholder="e.g. Tanvir Rahman" {...field} />
                            </FormControl>
                            <FormMessage className="text-xs" />
                          </FormItem>
                        )}
                      />

                      {/* Email Address */}
                      <FormField
                        control={form.control}
                        name="email"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-semibold">
                              Work Email <span className="text-rose-500">*</span>
                            </FormLabel>
                            <FormControl>
                              <Input type="email" placeholder="staff@example.com" {...field} />
                            </FormControl>
                            <FormMessage className="text-xs" />
                          </FormItem>
                        )}
                      />

                      {/* Phone / Mobile */}
                      <FormField
                        control={form.control}
                        name="mobileNumber"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-semibold">Mobile / Phone Number</FormLabel>
                            <FormControl>
                              <Input placeholder="+880 1711-234567" {...field} />
                            </FormControl>
                            <FormMessage className="text-xs" />
                          </FormItem>
                        )}
                      />

                      {/* Department */}
                      <FormField
                        control={form.control}
                        name="department"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-semibold">
                              Department <span className="text-rose-500">*</span>
                            </FormLabel>
                            <Select onValueChange={field.onChange} defaultValue={field.value} value={field.value}>
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue placeholder="Select Department" />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {DEPARTMENT_PRESETS.map((dept) => (
                                  <SelectItem key={dept} value={dept}>
                                    {dept}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage className="text-xs" />
                          </FormItem>
                        )}
                      />
                    </div>

                    {/* Avatar URL & Generator */}
                    <div className="space-y-3 pt-2 border-t border-border/50">
                      <div className="flex items-center justify-between">
                        <FormLabel className="text-xs font-semibold">Profile Avatar</FormLabel>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleGenerateInitialsAvatar}
                          className="h-7 text-xs gap-1"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                          Auto Generate Avatar
                        </Button>
                      </div>

                      <div className="flex items-center gap-4">
                        <Avatar className="h-16 w-16 border-2 border-primary/20 shrink-0 shadow-sm">
                          <AvatarImage src={currentAvatar} alt={currentName || "Staff"} />
                          <AvatarFallback className="bg-primary/10 text-primary font-bold">
                            {(currentName || "Staff")
                              .split(" ")
                              .map((n) => n[0])
                              .join("")
                              .slice(0, 2)
                              .toUpperCase()}
                          </AvatarFallback>
                        </Avatar>

                        <div className="flex-1 space-y-1.5">
                          <FormField
                            control={form.control}
                            name="avatar"
                            render={({ field }) => (
                              <FormItem>
                                <FormControl>
                                  <Input placeholder="https://images.unsplash.com/... or auto-generate" {...field} />
                                </FormControl>
                                <FormMessage className="text-xs" />
                              </FormItem>
                            )}
                          />
                          <p className="text-[11px] text-muted-foreground">
                            Provide an image URL or click Auto Generate to create a colorful initials avatar.
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Staff Bio / Responsibilities */}
                    <FormField
                      control={form.control}
                      name="bio"
                      render={({ field }) => (
                        <FormItem className="pt-2 border-t border-border/50">
                          <FormLabel className="text-xs font-semibold">Role Responsibilities / Bio</FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="Brief description of duties, warehouse coverage, or customer tier responsibilities..."
                              className="resize-none h-20 text-xs"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage className="text-xs" />
                        </FormItem>
                      )}
                    />
                  </TabsContent>

                  {/* TAB 2: ROLE & DEPARTMENT */}
                  <TabsContent value="role" className="mt-0 space-y-5">
                    {/* Role Selection Cards */}
                    <div className="space-y-3">
                      <FormLabel className="text-xs font-semibold">Select Administrative Authority</FormLabel>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {/* Admin Card */}
                        <div
                          onClick={() => {
                            form.setValue("role", "Admin", { shouldDirty: true });
                            handleApplyPermissionPreset("admin");
                          }}
                          className={`cursor-pointer rounded-xl border p-4 transition-all ${
                            currentRole === "Admin"
                              ? "border-rose-500 bg-rose-500/10 shadow-sm ring-1 ring-rose-500"
                              : "border-border hover:border-rose-300 hover:bg-muted/30"
                          }`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <div className="h-8 w-8 rounded-lg bg-rose-500/20 text-rose-600 flex items-center justify-center">
                              <ShieldAlert className="h-4 w-4" />
                            </div>
                            {currentRole === "Admin" && (
                              <Badge className="bg-rose-500 text-white text-[10px] h-5 px-1.5">Selected</Badge>
                            )}
                          </div>
                          <h4 className="font-semibold text-sm">Administrator</h4>
                          <p className="text-xs text-muted-foreground mt-1">
                            Full root authority over settings, financial ledgers, staff access, and API configurations.
                          </p>
                        </div>

                        {/* Manager Card */}
                        <div
                          onClick={() => {
                            form.setValue("role", "Manager", { shouldDirty: true });
                            handleApplyPermissionPreset("manager");
                          }}
                          className={`cursor-pointer rounded-xl border p-4 transition-all ${
                            currentRole === "Manager"
                              ? "border-indigo-500 bg-indigo-500/10 shadow-sm ring-1 ring-indigo-500"
                              : "border-border hover:border-indigo-300 hover:bg-muted/30"
                          }`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <div className="h-8 w-8 rounded-lg bg-indigo-500/20 text-indigo-600 flex items-center justify-center">
                              <ShieldCheck className="h-4 w-4" />
                            </div>
                            {currentRole === "Manager" && (
                              <Badge className="bg-indigo-500 text-white text-[10px] h-5 px-1.5">Selected</Badge>
                            )}
                          </div>
                          <h4 className="font-semibold text-sm">Manager</h4>
                          <p className="text-xs text-muted-foreground mt-1">
                            Supervises product catalog, categories, supplier logistics, order queues, and coupons.
                          </p>
                        </div>

                        {/* Staff Card */}
                        <div
                          onClick={() => {
                            form.setValue("role", "Staff", { shouldDirty: true });
                            handleApplyPermissionPreset("staff");
                          }}
                          className={`cursor-pointer rounded-xl border p-4 transition-all ${
                            currentRole === "Staff"
                              ? "border-emerald-500 bg-emerald-500/10 shadow-sm ring-1 ring-emerald-500"
                              : "border-border hover:border-emerald-300 hover:bg-muted/30"
                          }`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <div className="h-8 w-8 rounded-lg bg-emerald-500/20 text-emerald-600 flex items-center justify-center">
                              <Shield className="h-4 w-4" />
                            </div>
                            {currentRole === "Staff" && (
                              <Badge className="bg-emerald-500 text-white text-[10px] h-5 px-1.5">Selected</Badge>
                            )}
                          </div>
                          <h4 className="font-semibold text-sm">Support Staff</h4>
                          <p className="text-xs text-muted-foreground mt-1">
                            Day-to-day operations: managing customer inquiries, order status updates, and review moderation.
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Account Status Switch / Select */}
                    <div className="pt-3 border-t border-border/50">
                      <FormField
                        control={form.control}
                        name="status"
                        render={({ field }) => (
                          <FormItem className="space-y-2">
                            <FormLabel className="text-xs font-semibold">Account Login Status</FormLabel>
                            <div className="flex items-center gap-3">
                              <Select onValueChange={field.onChange} defaultValue={field.value} value={field.value}>
                                <FormControl>
                                  <SelectTrigger className="w-[180px]">
                                    <SelectValue placeholder="Select Status" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  <SelectItem value="Active">Active (Permitted)</SelectItem>
                                  <SelectItem value="Inactive">Inactive (Suspended)</SelectItem>
                                </SelectContent>
                              </Select>
                              <span className="text-xs text-muted-foreground">
                                {field.value === "Active"
                                  ? "Account is enabled for admin dashboard login."
                                  : "Account is disabled. Login will be rejected."}
                              </span>
                            </div>
                            <FormMessage className="text-xs" />
                          </FormItem>
                        )}
                      />
                    </div>

                    {/* Authentication Notice Card */}
                    <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4 flex items-start gap-3">
                      <Info className="h-5 w-5 text-blue-500 shrink-0 mt-0.5" />
                      <div className="space-y-1 text-xs">
                        <p className="font-semibold text-blue-900 dark:text-blue-200">
                          Firebase Authentication Credentials
                        </p>
                        <p className="text-blue-700/90 dark:text-blue-300/80 leading-relaxed">
                          Staff members sign in using their registered work email address. If they have not set an initial password yet, they can initialize it via the password reset portal or standard Firebase Auth invite link.
                        </p>
                      </div>
                    </div>
                  </TabsContent>

                  {/* TAB 3: PERMISSIONS MATRIX */}
                  <TabsContent value="permissions" className="mt-0 space-y-5">
                    {/* Role Summary Banner for Permissions */}
                    {currentRole === "Admin" && (
                      <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-3.5 flex items-start gap-3">
                        <ShieldAlert className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                        <div className="text-xs">
                          <p className="font-semibold text-rose-900 dark:text-rose-200">
                            Administrator Role Has Full Root Access
                          </p>
                          <p className="text-rose-700/90 dark:text-rose-300/80 mt-0.5">
                            Administrators automatically retain access to all {ALL_PERMISSION_IDS.length} store, finance, notification, and system modules. Switch role to Manager or Staff to scope permissions.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Presets Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-muted/40 border border-border/60">
                      <div className="flex items-center gap-2">
                        <Key className="h-4 w-4 text-primary" />
                        <span className="text-xs font-semibold">
                          Quick Presets ({currentPermissions.length}/{ALL_PERMISSION_IDS.length} selected):
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleApplyPermissionPreset("admin")}
                          className="h-7 text-xs"
                        >
                          All ({ALL_PERMISSION_IDS.length})
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleApplyPermissionPreset("manager")}
                          className="h-7 text-xs"
                        >
                          Manager ({MANAGER_PRESET_IDS.length})
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleApplyPermissionPreset("staff")}
                          className="h-7 text-xs"
                        >
                          Support Staff ({STAFF_PRESET_IDS.length})
                        </Button>
                        {currentRole !== "Admin" && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => handleApplyPermissionPreset("clear")}
                            className="h-7 text-xs text-muted-foreground hover:text-destructive"
                          >
                            Clear All
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* Permissions Grid Grouped */}
                    <div className="space-y-4">
                      {PERMISSION_GROUPS.map((group) => {
                        const groupIds = group.items.map((i) => i.id);
                        const selectedInGroup = groupIds.filter((id) =>
                          currentRole === "Admin" ? true : currentPermissions.includes(id)
                        ).length;
                        const allGroupSelected = selectedInGroup === groupIds.length;
                        return (
                        <div key={group.id} className="rounded-xl border border-border/60 p-3.5 space-y-3 bg-card/40">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
                                {group.group}
                              </h4>
                              <p className="text-[11px] text-muted-foreground">{group.subtitle}</p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <Badge variant="secondary" className="text-[10px] font-mono">
                                {selectedInGroup}/{groupIds.length}
                              </Badge>
                              {currentRole !== "Admin" && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    const next = allGroupSelected
                                      ? currentPermissions.filter((id) => !groupIds.includes(id))
                                      : Array.from(new Set([...currentPermissions, ...groupIds]));
                                    form.setValue("permissions", next, { shouldDirty: true });
                                  }}
                                  className="h-6 px-2 text-[11px]"
                                >
                                  {allGroupSelected ? "Clear Group" : "Select Group"}
                                </Button>
                              )}
                            </div>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            {group.items.map((perm) => {
                              const isChecked =
                                currentRole === "Admin" || currentPermissions.includes(perm.id);
                              return (
                                <div
                                  key={perm.id}
                                  onClick={() => {
                                    if (currentRole === "Admin") return;
                                    const next = isChecked
                                      ? currentPermissions.filter((id) => id !== perm.id)
                                      : [...currentPermissions, perm.id];
                                    form.setValue("permissions", next, { shouldDirty: true });
                                  }}
                                  className={`rounded-lg border p-3 flex items-start gap-3 transition-colors ${
                                    currentRole === "Admin"
                                      ? "cursor-default opacity-90 border-primary/30 bg-primary/5"
                                      : isChecked
                                      ? "cursor-pointer border-primary/50 bg-primary/5"
                                      : "cursor-pointer border-border/60 hover:bg-muted/30"
                                  }`}
                                >
                                  <Checkbox
                                    checked={isChecked}
                                    disabled={currentRole === "Admin"}
                                    onCheckedChange={(checked) => {
                                      if (currentRole === "Admin") return;
                                      const next = checked
                                        ? Array.from(new Set([...currentPermissions, perm.id]))
                                        : currentPermissions.filter((id) => id !== perm.id);
                                      form.setValue("permissions", next, { shouldDirty: true });
                                    }}
                                    className="mt-0.5"
                                  />
                                  <div className="space-y-1 min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-1.5">
                                      <p className="text-xs font-semibold leading-tight">{perm.label}</p>
                                      {perm.sensitive && (
                                        <Badge variant="outline" className="text-[9px] px-1.5 py-0 h-4 border-amber-500/40 text-amber-600 shrink-0 gap-0.5">
                                          <Lock className="h-2.5 w-2.5" />
                                          Sensitive
                                        </Badge>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-muted-foreground leading-snug">
                                      {perm.description}
                                    </p>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                        );
                      })}
                    </div>
                  </TabsContent>
                </div>
              </Tabs>

              {/* Pinned Action Footer */}
              <DialogFooter className="p-4 px-6 border-t bg-muted/20 shrink-0 flex items-center justify-between sm:justify-between">
                <Button type="button" variant="outline" size="sm" onClick={handleCloseForm}>
                  Cancel
                </Button>
                <div className="flex items-center gap-2">
                  {activeFormTab !== "permissions" && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        if (activeFormTab === "profile") setActiveFormTab("role");
                        else if (activeFormTab === "role") setActiveFormTab("permissions");
                      }}
                      className="text-xs"
                    >
                      Next Step →
                    </Button>
                  )}
                  <Button type="submit" size="sm" disabled={isSubmitting} className="gap-2">
                    {isSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Saving Staff...</span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="h-4 w-4" />
                        <span>{userToEdit ? "Save Changes" : "Create Staff Member"}</span>
                      </>
                    )}
                  </Button>
                </div>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* ========================================================= */}
      {/* VIEW DETAILS MODAL                                        */}
      {/* ========================================================= */}
      <Dialog open={isViewOpen} onOpenChange={setIsViewOpen}>
        <DialogContent className="sm:max-w-2xl lg:max-w-3xl max-h-[90vh] flex flex-col p-0 overflow-hidden shadow-2xl">
          {userToView && (
            <>
              {/* Pinned Header */}
              <DialogHeader className="p-6 pb-4 border-b bg-muted/20 shrink-0">
                <div className="flex items-center gap-4">
                  <Avatar className="h-14 w-14 border-2 border-primary/20 shrink-0 shadow-sm">
                    <AvatarImage src={userToView.avatar} alt={userToView.name} />
                    <AvatarFallback className="bg-primary/10 text-primary font-bold text-base">
                      {userToView.name
                        .split(" ")
                        .map((n) => n[0])
                        .join("")
                        .slice(0, 2)
                        .toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 pr-8">
                    <div className="flex flex-wrap items-center gap-2">
                      <DialogTitle className="text-xl font-bold truncate">{userToView.name}</DialogTitle>
                      {getRoleBadge(userToView.role)}
                      {userToView.status === "Active" ? (
                        <Badge variant="outline" className="border-emerald-500/40 text-emerald-600 bg-emerald-500/10 text-[11px]">
                          Active
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-muted-foreground text-[11px]">
                          Inactive
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1 flex items-center gap-2">
                      <span>{userToView.email}</span>
                      {userToView.department && (
                        <>
                          <span>•</span>
                          <span className="font-medium text-foreground/80">{userToView.department}</span>
                        </>
                      )}
                    </p>
                  </div>
                </div>
              </DialogHeader>

              {/* Scrollable Inspector Body */}
              <div className="flex-1 overflow-y-auto modal-scrollbar p-6 space-y-6">
                {/* Highlights Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl border p-3 bg-muted/20">
                    <p className="text-[11px] text-muted-foreground uppercase font-medium">Department</p>
                    <p className="text-xs font-semibold mt-1 truncate">{userToView.department || "Operations"}</p>
                  </div>
                  <div className="rounded-xl border p-3 bg-muted/20">
                    <p className="text-[11px] text-muted-foreground uppercase font-medium">Phone Number</p>
                    <p className="text-xs font-semibold mt-1 truncate">{userToView.mobileNumber || "Not recorded"}</p>
                  </div>
                  <div className="rounded-xl border p-3 bg-muted/20">
                    <p className="text-[11px] text-muted-foreground uppercase font-medium">Registered Date</p>
                    <p className="text-xs font-semibold mt-1 truncate">
                      {userToView.registeredDate ? format(new Date(userToView.registeredDate), "MMM d, yyyy") : "N/A"}
                    </p>
                  </div>
                  <div className="rounded-xl border p-3 bg-muted/20">
                    <p className="text-[11px] text-muted-foreground uppercase font-medium">Last Login</p>
                    <p className="text-xs font-semibold mt-1 truncate">
                      {userToView.lastLogin ? format(new Date(userToView.lastLogin), "MMM d, h:mm a") : "Never"}
                    </p>
                  </div>
                </div>

                {/* Bio / Responsibilities */}
                {userToView.bio && (
                  <div className="rounded-xl border p-4 bg-muted/10 space-y-1.5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Staff Overview & Scope
                    </h4>
                    <p className="text-xs text-foreground/90 leading-relaxed">{userToView.bio}</p>
                  </div>
                )}

                {/* Assigned Permissions Inspection */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Assigned Module Permissions (
                      {userToView.role === "Admin"
                        ? ALL_PERMISSION_IDS.length
                        : normalizePermissionIds(userToView.permissions).length}{" "}
                      of {ALL_PERMISSION_IDS.length})
                    </h4>
                    <Badge variant="outline" className="text-[10px]">
                      {ROLE_DESCRIPTIONS[(userToView.role as "Admin" | "Manager" | "Staff") || "Staff"]?.subtitle || `${userToView.role} Authority`}
                    </Badge>
                  </div>

                  <div className="space-y-3">
                    {PERMISSION_GROUPS.map((group) => {
                      const viewedPerms =
                        userToView.role === "Admin"
                          ? ALL_PERMISSION_IDS
                          : normalizePermissionIds(userToView.permissions);
                      return (
                        <div key={group.id} className="space-y-1.5">
                          <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                            {group.group}
                          </p>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            {group.items.map((perm) => {
                              const hasPerm = viewedPerms.includes(perm.id);
                              return (
                                <div
                                  key={perm.id}
                                  className={`rounded-lg border p-2.5 flex items-center justify-between text-xs ${
                                    hasPerm
                                      ? "border-emerald-500/30 bg-emerald-500/5 text-foreground"
                                      : "border-border/40 bg-muted/15 text-muted-foreground opacity-60"
                                  }`}
                                >
                                  <div className="min-w-0 pr-2">
                                    <p className="font-medium truncate">{perm.label}</p>
                                    <p className="text-[10px] text-muted-foreground truncate">{perm.description}</p>
                                  </div>
                                  {hasPerm ? (
                                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                                  ) : (
                                    <XCircle className="h-4 w-4 text-muted-foreground/40 shrink-0" />
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* System Identifiers & Security */}
                <div className="rounded-xl border p-4 bg-muted/20 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    System & Authentication Identifiers
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="flex items-center justify-between p-2 rounded-lg bg-background border">
                      <span className="text-muted-foreground text-[11px]">Database Doc ID:</span>
                      <div className="flex items-center gap-1.5 font-mono text-[11px]">
                        <span>{userToView.id.slice(0, 16)}...</span>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleCopy(userToView.id, "docId")}
                          className="h-6 w-6"
                        >
                          {copiedId === "docId" ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </Button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between p-2 rounded-lg bg-background border">
                      <span className="text-muted-foreground text-[11px]">Firebase Auth UID:</span>
                      <div className="flex items-center gap-1.5 font-mono text-[11px]">
                        <span>{userToView.uid.slice(0, 16)}...</span>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleCopy(userToView.uid, "uid")}
                          className="h-6 w-6"
                        >
                          {copiedId === "uid" ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Pinned Footer */}
              <DialogFooter className="p-4 px-6 border-t bg-muted/20 shrink-0 flex items-center justify-between sm:justify-between">
                <Button variant="outline" size="sm" onClick={handleCloseView}>
                  Close
                </Button>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => handleSwitchToEdit("permissions")} className="gap-2">
                    <Key className="h-4 w-4 text-primary" />
                    <span>Edit Permissions</span>
                  </Button>
                  <Button size="sm" onClick={() => handleSwitchToEdit("profile")} className="gap-2">
                    <Edit className="h-4 w-4" />
                    <span>Edit Staff Member</span>
                  </Button>
                </div>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ========================================================= */}
      {/* DELETE CONFIRMATION ALERT DIALOG                          */}
      {/* ========================================================= */}
      <AlertDialog open={!!userToDelete} onOpenChange={(open) => !open && setUserToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <ShieldAlert className="h-5 w-5" />
              Remove Staff Account?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs leading-relaxed">
              This action will permanently revoke administrative access and delete the internal record for{" "}
              <strong className="text-foreground">{userToDelete?.name}</strong> ({userToDelete?.email}). They will no
              longer be able to access the admin dashboard or fulfill store operations.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setUserToDelete(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteUser}
              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
            >
              Confirm Revocation
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
