import type { ReactNode } from "react";
import { requireAdmin } from "@/lib/auth";
import { DashboardShell } from "@/components/shell";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireAdmin();
  return (
    <DashboardShell role="admin" userName={user.name} userEmail={user.email} notifCount={0}>
      {children}
    </DashboardShell>
  );
}