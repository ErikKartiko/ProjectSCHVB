import type { ReactNode } from "react";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { requireLecturer } from "@/lib/auth";
import { DashboardShell } from "@/components/shell";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const user = await requireLecturer();
  const rows = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)));
  return (
    <DashboardShell role="lecturer" userName={user.name} userEmail={user.email} notifCount={rows[0]?.n ?? 0}>
      {children}
    </DashboardShell>
  );
}