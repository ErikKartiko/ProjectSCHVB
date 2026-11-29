import { db } from "@/db";
import { activityLogs, notifications } from "@/db/schema";

export async function logActivity(entry: {
  actorId?: string | null;
  actorLabel: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  meta?: Record<string, unknown>;
}): Promise<void> {
  try {
    await db.insert(activityLogs).values({
      actorId: entry.actorId ?? null,
      actorLabel: entry.actorLabel,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      meta: entry.meta ?? null,
    });
  } catch {
    // audit bersifat best-effort agar tidak menggagalkan operasi utama
  }
}

export async function notifyUser(userId: string, title: string, body?: string, link?: string): Promise<void> {
  try {
    await db.insert(notifications).values({ userId, title, body: body ?? null, link: link ?? null });
  } catch {
    // best-effort
  }
}