import { requireAdmin } from "@/lib/auth";
import { getEmailLogs, getActivityLogs } from "@/lib/services/data";
import { MonitoringView } from "./monitoring-view";

export const dynamic = "force-dynamic";

export default async function MonitoringPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const [emails, activities] = await Promise.all([getEmailLogs(sp.status), getActivityLogs()]);
  return (
    <MonitoringView
      status={sp.status ?? "all"}
      emails={emails.map((e) => ({
        id: e.id, recipient: e.recipient, subject: e.subject, kind: e.kind, status: e.status,
        attempts: e.attempts, error: e.error, createdAt: e.createdAt.toISOString(), sentAt: e.sentAt?.toISOString() ?? null,
      }))}
      activities={activities.map((a) => ({
        id: a.id, actorLabel: a.actorLabel, action: a.action, entityType: a.entityType,
        entityId: a.entityId, createdAt: a.createdAt.toISOString(),
      }))}
      resendConfigured={!!process.env.RESEND_API_KEY}
    />
  );
}