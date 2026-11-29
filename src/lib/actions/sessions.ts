"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { assessmentSessions, courseOfferings, projectGroups, submissionLinks } from "@/db/schema";
import { requireLecturer } from "@/lib/auth";
import { sessionSchema, firstIssue, type SessionInput } from "@/lib/validators";
import { jktToUtc } from "@/lib/time";
import { randomToken } from "@/lib/tokens";
import { err, ok, dbErrorMessage, type ActionResult } from "@/lib/utils";
import { logActivity } from "@/lib/activity";

async function assertSessionOwner(sessionId: string, lecturerId: string) {
  const rows = await db.select().from(assessmentSessions).where(eq(assessmentSessions.id, sessionId)).limit(1);
  const s = rows[0];
  if (!s || s.lecturerId !== lecturerId) return null;
  return s;
}

function toSessionValues(input: SessionInput) {
  return {
    name: input.name,
    description: input.description || null,
    submissionStart: jktToUtc(input.submissionStartDate, input.submissionStartTime),
    submissionEnd: jktToUtc(input.submissionEndDate, input.submissionEndTime),
    examStartDate: input.examStartDate,
    examEndDate: input.examEndDate,
    dailyStartTime: input.dailyStartTime,
    dailyEndTime: input.dailyEndTime,
    durationMinutes: input.durationMinutes ?? null,
    bufferMinutes: input.bufferMinutes ?? null,
    maxGroups: input.maxGroups,
    location: input.location,
    meetingUrl: input.meetingUrl || null,
  };
}

export async function createSessionAction(raw: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requireLecturer();
  const parsed = sessionSchema.safeParse(raw);
  if (!parsed.success) return err(firstIssue(parsed.error));
  const input = parsed.data;
  const offering = await db.select().from(courseOfferings).where(eq(courseOfferings.id, input.offeringId)).limit(1);
  if (!offering[0] || offering[0].lecturerId !== user.id) return err("Penawaran mata kuliah tidak ditemukan atau bukan milik Anda.");
  try {
    const ins = await db
      .insert(assessmentSessions)
      .values({ ...toSessionValues(input), courseOfferingId: input.offeringId, lecturerId: user.id, status: input.status })
      .returning({ id: assessmentSessions.id });
    const id = ins[0].id;
    await db.insert(submissionLinks).values({ sessionId: id, token: randomToken(18) });
    await logActivity({ actorId: user.id, actorLabel: user.name, action: "create_session", entityType: "assessment_session", entityId: id });
    revalidatePath("/dashboard", "layout");
    return ok({ id }, "Sesi ujian dibuat. Tautan pengajuan tersedia di halaman detail sesi.");
  } catch (e) {
    return err(dbErrorMessage(e, "Gagal membuat sesi ujian."));
  }
}

export async function updateSessionAction(id: string, raw: unknown): Promise<ActionResult> {
  const user = await requireLecturer();
  const s = await assertSessionOwner(id, user.id);
  if (!s) return err("Sesi tidak ditemukan atau bukan milik Anda.");
  const parsed = sessionSchema.safeParse(raw);
  if (!parsed.success) return err(firstIssue(parsed.error));
  try {
    await db.update(assessmentSessions).set(toSessionValues(parsed.data)).where(eq(assessmentSessions.id, id));
    await logActivity({ actorId: user.id, actorLabel: user.name, action: "update_session", entityType: "assessment_session", entityId: id });
    revalidatePath("/dashboard", "layout");
    return ok(undefined, "Sesi ujian diperbarui.");
  } catch (e) {
    return err(dbErrorMessage(e, "Gagal memperbarui sesi."));
  }
}

export async function setSessionStatusAction(id: string, status: "open" | "closed" | "completed"): Promise<ActionResult> {
  const user = await requireLecturer();
  const s = await assertSessionOwner(id, user.id);
  if (!s) return err("Sesi tidak ditemukan atau bukan milik Anda.");
  await db.update(assessmentSessions).set({ status }).where(eq(assessmentSessions.id, id));
  await logActivity({ actorId: user.id, actorLabel: user.name, action: `session_${status}`, entityType: "assessment_session", entityId: id });
  revalidatePath("/dashboard", "layout");
  return ok(undefined, `Status sesi diubah menjadi ${status}.`);
}

export async function regenerateLinkAction(id: string): Promise<ActionResult<{ token: string }>> {
  const user = await requireLecturer();
  const s = await assertSessionOwner(id, user.id);
  if (!s) return err("Sesi tidak ditemukan atau bukan milik Anda.");
  const token = randomToken(18);
  await db
    .insert(submissionLinks)
    .values({ sessionId: id, token })
    .onConflictDoUpdate({ target: submissionLinks.sessionId, set: { token, isActive: true, rotatedAt: new Date() } });
  await logActivity({ actorId: user.id, actorLabel: user.name, action: "regenerate_link", entityType: "assessment_session", entityId: id });
  revalidatePath("/dashboard", "layout");
  return ok({ token }, "Tautan baru dibuat. Tautan lama tidak berlaku lagi.");
}

export async function deleteSessionAction(id: string): Promise<ActionResult> {
  const user = await requireLecturer();
  const s = await assertSessionOwner(id, user.id);
  if (!s) return err("Sesi tidak ditemukan atau bukan milik Anda.");
  const groups = await db.select({ id: projectGroups.id }).from(projectGroups).where(eq(projectGroups.sessionId, id)).limit(1);
  if (groups.length > 0) return err("Sesi sudah memiliki kelompok terdaftar dan tidak dapat dihapus. Gunakan status Ditutup/Selesai.");
  await db.delete(assessmentSessions).where(eq(assessmentSessions.id, id));
  await logActivity({ actorId: user.id, actorLabel: user.name, action: "delete_session", entityType: "assessment_session", entityId: id });
  revalidatePath("/dashboard", "layout");
  return ok(undefined, "Sesi dihapus.");
}

export async function setGroupDurationAction(groupId: string, minutes: number | null): Promise<ActionResult> {
  const user = await requireLecturer();
  if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 480)) {
    return err("Durasi khusus harus 1–480 menit.");
  }
  const rows = await db
    .select({ g: projectGroups })
    .from(projectGroups)
    .innerJoin(assessmentSessions, eq(projectGroups.sessionId, assessmentSessions.id))
    .where(and(eq(projectGroups.id, groupId), eq(assessmentSessions.lecturerId, user.id)))
    .limit(1);
  if (!rows[0]) return err("Kelompok tidak ditemukan atau bukan milik Anda.");
  await db.update(projectGroups).set({ durationMinutes: minutes }).where(eq(projectGroups.id, groupId));
  await logActivity({ actorId: user.id, actorLabel: user.name, action: "set_group_duration", entityType: "project_group", entityId: groupId, meta: { minutes } });
  revalidatePath("/dashboard", "layout");
  return ok(undefined, "Durasi kelompok diperbarui. Berlaku untuk persetujuan berikutnya (jadwal yang sudah dikonfirmasi tidak berubah).");
}

export async function updateOfferingDefaultsAction(offeringId: string, durationMinutes: number, bufferMinutes: number): Promise<ActionResult> {
  const user = await requireLecturer();
  if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 480) return err("Durasi harus 1–480 menit.");
  if (!Number.isInteger(bufferMinutes) || bufferMinutes < 0 || bufferMinutes > 120) return err("Buffer harus 0–120 menit.");
  const rows = await db.select().from(courseOfferings).where(eq(courseOfferings.id, offeringId)).limit(1);
  if (!rows[0] || rows[0].lecturerId !== user.id) return err("Penawaran tidak ditemukan atau bukan milik Anda.");
  await db.update(courseOfferings).set({ durationMinutes, bufferMinutes }).where(eq(courseOfferings.id, offeringId));
  await logActivity({ actorId: user.id, actorLabel: user.name, action: "update_offering_defaults", entityType: "course_offering", entityId: offeringId });
  revalidatePath("/dashboard", "layout");
  return ok(undefined, "Durasi default kelas diperbarui.");
}