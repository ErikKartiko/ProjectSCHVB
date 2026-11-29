"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { academicPeriods, appSettings, courseOfferings, courses, faculties, notifications, studyPrograms, users } from "@/db/schema";
import { requireAdmin, requireUser, hashPassword } from "@/lib/auth";
import { crudSchemas, settingsSchema, firstIssue, type CrudEntity } from "@/lib/validators";
import { err, ok, dbErrorMessage, type ActionResult } from "@/lib/utils";
import { logActivity } from "@/lib/activity";
import { retryEmail } from "@/lib/email";

export async function crudAction(
  entity: CrudEntity,
  mode: "create" | "update" | "delete",
  id: string | null,
  values: Record<string, unknown>,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  try {
    if (mode === "delete") {
      if (!id) return err("ID data tidak ada.");
      if (entity === "lecturers") {
        // Soft delete: akun dosen dinonaktifkan, riwayat tetap utuh.
        await db.update(users).set({ isActive: false }).where(eq(users.id, id));
      } else {
        const table = { faculties, study_programs: studyPrograms, courses, academic_periods: academicPeriods, course_offerings: courseOfferings, lecturers: users }[entity];
        await db.delete(table).where(eq(table.id, id));
      }
    } else {
      const schema = crudSchemas[entity][mode];
      const parsed = schema.safeParse(values);
      if (!parsed.success) return err(firstIssue(parsed.error));
      const v = parsed.data as Record<string, unknown>;
      if (entity === "faculties") {
        const data = { code: String(v.code).toUpperCase(), name: String(v.name) };
        if (mode === "create") await db.insert(faculties).values(data);
        else await db.update(faculties).set(data).where(eq(faculties.id, id!));
      } else if (entity === "study_programs") {
        const data = { facultyId: String(v.facultyId), code: String(v.code).toUpperCase(), name: String(v.name) };
        if (mode === "create") await db.insert(studyPrograms).values(data);
        else await db.update(studyPrograms).set(data).where(eq(studyPrograms.id, id!));
      } else if (entity === "lecturers") {
        const password = String(v.password ?? "");
        const base = {
          name: String(v.name),
          email: String(v.email).toLowerCase(),
          nidn: String(v.nidn ?? "") || null,
          facultyId: (v.facultyId as string | null) ?? null,
          studyProgramId: (v.studyProgramId as string | null) ?? null,
        };
        if (mode === "create") {
          if (password.length < 8) return err("Password minimal 8 karakter.");
          await db.insert(users).values({ ...base, role: "lecturer", passwordHash: hashPassword(password) });
        } else {
          const patch: Record<string, unknown> = { ...base, isActive: Boolean(v.isActive ?? true) };
          if (password) {
            if (password.length < 8) return err("Password baru minimal 8 karakter.");
            patch.passwordHash = hashPassword(password);
          }
          await db.update(users).set(patch).where(eq(users.id, id!));
        }
      } else if (entity === "courses") {
        const data = {
          code: String(v.code).toUpperCase(),
          name: String(v.name),
          studyProgramId: String(v.studyProgramId),
          credits: Number(v.credits),
          defaultDurationMinutes: Number(v.defaultDurationMinutes),
          bufferMinutes: Number(v.bufferMinutes),
          isActive: Boolean(v.isActive ?? true),
        };
        if (mode === "create") await db.insert(courses).values(data);
        else await db.update(courses).set(data).where(eq(courses.id, id!));
      } else if (entity === "academic_periods") {
        const data = {
          yearLabel: String(v.yearLabel),
          term: v.term as "ganjil" | "genap",
          startDate: String(v.startDate),
          endDate: String(v.endDate),
          isActive: Boolean(v.isActive ?? true),
        };
        if (data.startDate >= data.endDate) return err("Tanggal selesai harus setelah tanggal mulai.");
        if (mode === "create") await db.insert(academicPeriods).values(data);
        else await db.update(academicPeriods).set(data).where(eq(academicPeriods.id, id!));
      } else if (entity === "course_offerings") {
        const data = {
          courseId: String(v.courseId),
          academicPeriodId: String(v.academicPeriodId),
          lecturerId: String(v.lecturerId),
          className: String(v.className),
          durationMinutes: Number(v.durationMinutes),
          bufferMinutes: Number(v.bufferMinutes),
          isActive: Boolean(v.isActive ?? true),
        };
        const lect = await db.select({ role: users.role }).from(users).where(eq(users.id, data.lecturerId)).limit(1);
        if (lect[0]?.role !== "lecturer") return err("Penawaran harus diampu oleh akun dosen.");
        if (mode === "create") await db.insert(courseOfferings).values(data);
        else await db.update(courseOfferings).set(data).where(eq(courseOfferings.id, id!));
      }
    }
  } catch (e) {
    return err(dbErrorMessage(e, "Operasi gagal. Periksa kembali data Anda."));
  }
  await logActivity({ actorId: admin.id, actorLabel: admin.name, action: `${mode}_${entity}`, entityType: entity, entityId: id });
  revalidatePath("/admin", "layout");
  return ok(undefined, mode === "delete" ? "Data dihapus/dinonaktifkan." : "Data tersimpan.");
}

export async function retryEmailAction(logId: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const status = await retryEmail(logId);
  await logActivity({ actorId: admin.id, actorLabel: admin.name, action: `retry_email:${status}`, entityType: "email_log", entityId: logId });
  revalidatePath("/admin/monitoring");
  if (status === "sent") return ok(undefined, "Email berhasil dikirim ulang.");
  if (status === "already_sent") return err("Email ini sudah terkirim.");
  if (status === "max_attempts") return err("Batas maksimum percobaan (5) tercapai.");
  if (status === "skipped") return err("RESEND_API_KEY belum dikonfigurasi — email tetap dalam mode demo.");
  return err(`Pengiriman ulang gagal (status: ${status}).`);
}

export async function saveSettingsAction(formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = settingsSchema.safeParse({
    institutionName: formData.get("institutionName"),
    reminderHoursBefore: Number(formData.get("reminderHoursBefore")),
  });
  if (!parsed.success) return err(firstIssue(parsed.error));
  const entries: [string, string][] = [
    ["institution_name", parsed.data.institutionName],
    ["reminder_hours_before", String(parsed.data.reminderHoursBefore)],
  ];
  for (const [key, value] of entries) {
    await db.insert(appSettings).values({ key, value }).onConflictDoUpdate({ target: appSettings.key, set: { value } });
  }
  await logActivity({ actorId: admin.id, actorLabel: admin.name, action: "update_settings", entityType: "app_settings" });
  revalidatePath("/admin", "layout");
  return ok(undefined, "Pengaturan sistem tersimpan.");
}

export async function markNotificationReadAction(id: string): Promise<ActionResult> {
  const user = await requireUser();
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.id, id), eq(notifications.userId, user.id)));
  revalidatePath("/dashboard");
  return ok();
}