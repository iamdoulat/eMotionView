import { redirect } from "next/navigation";
import { requireAdmin, getAuthenticatedUser } from "@/lib/server-auth";
import { AdminShell } from "@/components/layout/admin-shell";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const adminUser = await requireAdmin();
  if (!adminUser) {
    const authedUser = await getAuthenticatedUser();
    if (!authedUser) {
      redirect("/sign-in?redirect=/admin");
    }
    redirect("/account");
  }

  return (
    <AdminShell
      initialRole={adminUser.role}
      initialPermissions={adminUser.permissions}
    >
      {children}
    </AdminShell>
  );
}
