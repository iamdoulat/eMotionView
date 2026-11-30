import { redirect } from "next/navigation";
import { getAuthenticatedUser } from "@/lib/server-auth";
import { AccountShell } from "@/components/layout/account-shell";

export const dynamic = "force-dynamic";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/sign-in?redirect=/account");
  }

  return <AccountShell>{children}</AccountShell>;
}
