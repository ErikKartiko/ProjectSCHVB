import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  assessmentSessions,
  confirmedSchedules,
  courseOfferings,
  courses,
  groupMembers,
  lecturerAvailability,
  projectGroups,
  scheduleChangeRequests,
  scheduleDecisions,
  scheduleOptions,
  scheduleRequests,
  users,
  type AssessmentSession,
  type ConfirmedSchedule,
  type Course,
  type CourseOffering,
  type ProjectGroup,
  type ScheduleChangeRequest,
  type ScheduleOption,
  type ScheduleRequest,
  type User,
} from "@/db/schema";
import { addMinutes, fmtRange, jktParts, jktToUtc, overlaps } from "@/lib/time";
import { err, ok, dbErrorMessage, type ActionResult } from "@/lib/utils";
import { logActivity, notifyUser } from "@/lib/activity";
import { buildEmailHtml, sendEmail, appBaseUrl } from "@/lib/email";
import type { AvailabilityInput } from "@/lib/validators";

export type DbOrTx = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];
export type Actor = { id: string | null; label: string };

export interface Conflict {
  type: "exam" | "agenda";
  title: string;
  startAt: Date;
  endAt: Date;
}

export const CONFLICT_MESSAGE =
  "Jadwal tidak dapat disetujui karena berbenturan dengan agenda atau jadwal ujian dosen.";

export interface RequestBundle {
  request: ScheduleRequest;
  group: ProjectGroup;
  session: AssessmentSession;
  offering: CourseOffering;
  course: Course;
  lecturer: User;
  options: ScheduleOption[];
  activeSchedule: ConfirmedSchedule | null;
}

export async function loadRequestBundle(exec: DbOrTx, requestId: string): Promise<RequestBundle | null> {
  const rows = await exec
    .select({
      request: scheduleRequests,
      group: projectGroups,
      session: assessmentSessions,
      offering: courseOfferings,
      course: courses,
      lecturer: users,
    })
    .from(scheduleRequests)
    .innerJoin(projectGroups, eq(scheduleRequests.groupId, projectGroups.id))
    .innerJoin(assessmentSessions, eq(scheduleRequests.sessionId, assessmentSessions.id))
    .innerJoin(courseOfferings, eq(assessmentSessions.courseOfferingId, courseOfferings.id))
    .innerJoin(courses, eq(courseOfferings.courseId, courses.id))
    .innerJoin(users, eq(assessmentSessions.lecturerId, users.id))
    .where(eq(scheduleRequests.id, requestId))
    .limit(1);
  const r = rows[0];
  if (!r) return null;
  const options = await exec
    .select()
    .from(scheduleOptions)
    .where(eq(scheduleOptions.requestId, requestId))
    .orderBy(scheduleOptions.priority);
  const active = await exec
    .select()
    .from(confirmedSchedules)
    .where(and(eq(confirmedSchedules.requestId, requestId), eq(confirmedSchedules.isActive, true)))
    .limit(1);
  return { ...r, options, activeSchedule: active[0] ?? null };
}

// ===== Pewarisan durasi & buffer =====
export function effectiveDuration(
  group: { durationMinutes: number | null } | null,
  session: { durationMinutes: number | null },
  offering: { durationMinutes: number },
  course: { defaultDurationMinutes: number },
): number {
  return group?.durationMinutes ?? session.durationMinutes ?? offering.durationMinutes ?? course.defaultDurationMinutes;
}

export function effectiveBuffer(session: { bufferMinutes: number | null }, offering: { bufferMinutes: number }): number {
  return session.bufferMinutes ?? offering.bufferMinutes;
}

// ===== Deteksi benturan: interval [start, end + buffer) =====
export async function findConflicts(
  exec: DbOrTx,
  lecturerId: string,
  startAt: Date,
  endAt: Date,
  bufferMinutes: number,
  excludeRequestId?: string,
): Promise<Conflict[]> {
  const paddedEnd = addMinutes(endAt, bufferMinutes);
  const examConds = [
    eq(confirmedSchedules.lecturerId, lecturerId),
    eq(confirmedSchedules.isActive, true),
    ne(confirmedSchedules.status, "cancelled"),
    sql`${confirmedSchedules.startAt} < ${paddedEnd}`,
    sql`${confirmedSchedules.endAt} + make_interval(mins => ${confirmedSchedules.bufferMinutes}) > ${startAt}`,
  ];
  if (excludeRequestId) examConds.push(ne(confirmedSchedules.requestId, excludeRequestId));
  const exams = await exec.select().from(confirmedSchedules).where(and(...examConds));
  const agendas = await exec
    .select()
    .from(lecturerAvailability)
    .where(
      and(
        eq(lecturerAvailability.lecturerId, lecturerId),
        sql`${lecturerAvailability.startAt} < ${paddedEnd}`,
        sql`${lecturerAvailability.endAt} > ${startAt}`,
      ),
    );
  const conflicts: Conflict[] = [];
  for (const e of exams) {
    const grp = await exec.select({ name: projectGroups.name }).from(projectGroups).where(eq(projectGroups.id, e.groupId)).limit(1);
    conflicts.push({
      type: "exam",
      title: `Ujian ${grp[0]?.name ?? "kelompok lain"} (${fmtRange(e.startAt, e.endAt)} + buffer ${e.bufferMinutes} mnt)`,
      startAt: e.startAt,
      endAt: addMinutes(e.endAt, e.bufferMinutes),
    });
  }
  for (const a of agendas) {
    conflicts.push({ type: "agenda", title: `${a.title} (${fmtRange(a.startAt, a.endAt)})`, startAt: a.startAt, endAt: a.endAt });
  }
  return conflicts;
}

/** Validasi batas periode & jam harian pelaksanaan (WIB). */
export function validateExamWindow(session: AssessmentSession, startAt: Date, endAt: Date): string | null {
  const s = jktParts(startAt);
  const e = jktParts(endAt);
  if (s.date < session.examStartDate || s.date > session.examEndDate) {
    return "Waktu berada di luar periode pelaksanaan ujian.";
  }
  if (e.date !== s.date || e.time > session.dailyEndTime || s.time < session.dailyStartTime) {
    return `Waktu harus berada pada jam pelaksanaan ${session.dailyStartTime}–${session.dailyEndTime} WIB di hari yang sama.`;
  }
  if (startAt.getTime() <= Date.now()) return "Waktu yang dipilih sudah lewat.";
  return null;
}

class TxAbort extends Error {
  constructor(public result: ActionResult<never>) {
    super("tx-abort");
  }
}

async function lockLecturer(tx: DbOrTx, lecturerId: string): Promise<void> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${lecturerId}))`);
}

interface ApproveParams {
  actor: Actor;
  requestId: string;
  startAt: Date;
  source: "option" | "offer" | "change" | "change_offer";
  decision: "approve" | "accept_offer" | "approve_change" | "accept_change_offer";
  changeId?: string;
  note?: string;
}

/**
 * Persetujuan jadwal: transaksi + advisory lock per dosen + exclusion constraint
 * (btree_gist) sebagai lapisan terakhir pencegah benturan.
 */
export async function approveRequest(p: ApproveParams): Promise<ActionResult<{ scheduleId: string }>> {
  const bundle = await loadRequestBundle(db, p.requestId);
  if (!bundle) return err("Pengajuan tidak ditemukan.");
  const { request, group, session, offering, course, lecturer } = bundle;
  const isChange = p.source === "change" || p.source === "change_offer";
  if (isChange && request.status !== "approved") return err("Perubahan hanya berlaku untuk pengajuan yang sudah disetujui.");
  if (!isChange && !["pending", "revision_requested"].includes(request.status)) {
    return err("Status pengajuan saat ini tidak mengizinkan persetujuan.");
  }
  if (!["open", "closed"].includes(session.status)) return err("Sesi ujian tidak dalam status yang mengizinkan persetujuan.");

  const duration = effectiveDuration(group, session, offering, course);
  const buffer = effectiveBuffer(session, offering);
  const endAt = addMinutes(p.startAt, duration);
  const windowError = validateExamWindow(session, p.startAt, endAt);
  if (windowError) return err(windowError);

  let scheduleId = "";
  try {
    await db.transaction(async (tx) => {
      await lockLecturer(tx, lecturer.id);
      // Baca ulang status di dalam transaksi (adegan dua persetujuan bersamaan)
      const fresh = await tx
        .select()
        .from(scheduleRequests)
        .where(eq(scheduleRequests.id, p.requestId))
        .for("update")
        .limit(1);
      const freshStatus = fresh[0]?.status;
      if (!freshStatus) throw new TxAbort(err("Pengajuan tidak ditemukan."));
      if (isChange && freshStatus !== "approved") throw new TxAbort(err("Pengajuan sudah diproses pihak lain."));
      if (!isChange && !["pending", "revision_requested"].includes(freshStatus)) {
        throw new TxAbort(err("Pengajuan sudah diproses terlebih dahulu."));
      }

      if (!isChange) {
        const cap = await tx
          .select({ n: sql<number>`count(*)::int` })
          .from(confirmedSchedules)
          .where(
            and(
              eq(confirmedSchedules.sessionId, session.id),
              eq(confirmedSchedules.isActive, true),
              ne(confirmedSchedules.status, "cancelled"),
            ),
          );
        if ((cap[0]?.n ?? 0) >= session.maxGroups) {
          throw new TxAbort(err(`Kapasitas sesi penuh (maksimal ${session.maxGroups} kelompok).`));
        }
      } else {
        // Nonaktifkan jadwal lama (riwayat tetap tersimpan) sebelum memasang yang baru.
        await tx
          .update(confirmedSchedules)
          .set({ isActive: false })
          .where(and(eq(confirmedSchedules.requestId, p.requestId), eq(confirmedSchedules.isActive, true)));
      }

      const conflicts = await findConflicts(tx, lecturer.id, p.startAt, endAt, buffer, isChange ? p.requestId : undefined);
      if (conflicts.length > 0) {
        throw new TxAbort({
          ok: false,
          error: CONFLICT_MESSAGE,
          code: "CONFLICT",
          data: { conflicts: conflicts.map((c) => ({ type: c.type, title: c.title })) },
        });
      }

      const inserted = await tx
        .insert(confirmedSchedules)
        .values({
          requestId: p.requestId,
          sessionId: session.id,
          lecturerId: lecturer.id,
          groupId: group.id,
          startAt: p.startAt,
          endAt,
          durationMinutes: duration,
          bufferMinutes: buffer,
          location: session.location,
          meetingUrl: session.meetingUrl,
          approvedById: p.actor.id,
        })
        .returning({ id: confirmedSchedules.id });
      scheduleId = inserted[0].id;

      await tx
        .update(scheduleRequests)
        .set({
          status: "approved",
          decidedAt: new Date(),
          updatedAt: new Date(),
          proposedStartAt: null,
          proposedEndAt: null,
          lecturerNote: p.note ?? request.lecturerNote,
        })
        .where(eq(scheduleRequests.id, p.requestId));

      if (p.changeId) {
        await tx
          .update(scheduleChangeRequests)
          .set({ status: "approved", resolvedAt: new Date(), lecturerNote: p.note ?? null })
          .where(eq(scheduleChangeRequests.id, p.changeId));
      }

      await tx.insert(scheduleDecisions).values({
        requestId: p.requestId,
        actorId: p.actor.id,
        actorLabel: p.actor.label,
        action: p.decision,
        note: p.note ?? null,
        startAt: p.startAt,
        endAt,
      });
    });
  } catch (e) {
    if (e instanceof TxAbort) return e.result;
    return err(dbErrorMessage(e, "Gagal menyetujui jadwal."));
  }

  await logActivity({
    actorId: p.actor.id,
    actorLabel: p.actor.label,
    action: isChange ? "approve_change" : "approve_schedule",
    entityType: "schedule_request",
    entityId: p.requestId,
    meta: { startAt: p.startAt.toISOString(), groupName: group.name },
  });

  const trackingUrl = `${appBaseUrl()}/tracking/${request.referenceCode}`;
  const html = await buildEmailHtml({
    intro: isChange
      ? "Perubahan jadwal ujian project kelompok Anda telah DISETUJUI. Berikut jadwal terbaru."
      : "Selamat! Pengajuan jadwal ujian project kelompok Anda telah DISETUJUI oleh dosen penanggung jawab.",
    statusLabel: "DISETUJUI",
    statusColor: "#059669",
    groupName: group.name,
    courseName: course.name,
    sessionName: session.name,
    projectTitle: group.projectTitle,
    referenceCode: request.referenceCode,
    scheduleText: `${fmtRange(p.startAt, endAt)} · ${session.location}`,
    note: p.note ?? undefined,
    trackingUrl,
  });
  const emailStatus = await sendEmail({
    recipient: group.leaderEmail,
    subject: `[Project Scheduler] Jadwal Disetujui — ${group.name} (${request.referenceCode})`,
    kind: isChange ? "change_approved" : "approved",
    html,
    requestId: request.id,
  });
  if (p.actor.id === null) {
    await notifyUser(lecturer.id, `${group.name} menerima waktu yang ditawarkan`, fmtRange(p.startAt, endAt), `/dashboard/requests/${request.id}`);
  }
  return ok({ scheduleId }, emailStatus === "sent" ? "Jadwal disetujui dan email terkirim." : `Jadwal disetujui. Status email: ${emailStatus}.`);
}

async function simpleDecision(
  actor: Actor,
  requestId: string,
  action: "reject" | "request_revision",
  note: string,
): Promise<ActionResult> {
  const bundle = await loadRequestBundle(db, requestId);
  if (!bundle) return err("Pengajuan tidak ditemukan.");
  const { request, group, session, course, lecturer } = bundle;
  if (!["pending", "revision_requested"].includes(request.status)) return err("Status pengajuan tidak mengizinkan tindakan ini.");
  const status = action === "reject" ? "rejected" : "revision_requested";
  await db
    .update(scheduleRequests)
    .set({ status, lecturerNote: note, decidedAt: new Date(), updatedAt: new Date(), proposedStartAt: null, proposedEndAt: null })
    .where(eq(scheduleRequests.id, requestId));
  await db.insert(scheduleDecisions).values({ requestId, actorId: actor.id, actorLabel: actor.label, action, note });
  await logActivity({ actorId: actor.id, actorLabel: actor.label, action, entityType: "schedule_request", entityId: requestId });
  const html = await buildEmailHtml({
    intro:
      action === "reject"
        ? "Mohon maaf, pengajuan jadwal ujian project kelompok Anda DITOLAK oleh dosen penanggung jawab."
        : "Dosen penanggung jawab meminta REVISI alternatif waktu. Silakan kirim pilihan waktu baru melalui halaman pelacakan.",
    statusLabel: action === "reject" ? "DITOLAK" : "PERLU REVISI",
    statusColor: action === "reject" ? "#dc2626" : "#d97706",
    groupName: group.name,
    courseName: course.name,
    sessionName: session.name,
    projectTitle: group.projectTitle,
    referenceCode: request.referenceCode,
    note,
    trackingUrl: `${appBaseUrl()}/tracking/${request.referenceCode}`,
  });
  const emailStatus = await sendEmail({
    recipient: group.leaderEmail,
    subject: `[Project Scheduler] ${action === "reject" ? "Pengajuan Ditolak" : "Permintaan Revisi"} — ${group.name}`,
    kind: action === "reject" ? "rejected" : "revision_requested",
    html,
    requestId,
  });
  void lecturer;
  return ok(undefined, `Keputusan disimpan. Status email: ${emailStatus}.`);
}

export async function rejectRequest(actor: Actor, requestId: string, note: string): Promise<ActionResult> {
  return simpleDecision(actor, requestId, "reject", note);
}
export async function requestRevision(actor: Actor, requestId: string, note: string): Promise<ActionResult> {
  return simpleDecision(actor, requestId, "request_revision", note);
}

/** Dosen menawarkan waktu di luar pilihan mahasiswa; kelompok harus menerima. */
export async function offerTime(actor: Actor, requestId: string, startAt: Date): Promise<ActionResult> {
  const bundle = await loadRequestBundle(db, requestId);
  if (!bundle) return err("Pengajuan tidak ditemukan.");
  const { request, group, session, offering, course } = bundle;
  if (!["pending", "revision_requested"].includes(request.status)) return err("Status pengajuan tidak mengizinkan penawaran waktu.");
  const duration = effectiveDuration(group, session, offering, course);
  const buffer = effectiveBuffer(session, offering);
  const endAt = addMinutes(startAt, duration);
  const windowError = validateExamWindow(session, startAt, endAt);
  if (windowError) return err(windowError);
  const conflicts = await findConflicts(db, session.lecturerId, startAt, endAt, buffer);
  if (conflicts.length > 0) {
    return { ok: false, error: CONFLICT_MESSAGE, code: "CONFLICT", data: { conflicts: conflicts.map((c) => ({ type: c.type, title: c.title })) } };
  }
  await db
    .update(scheduleRequests)
    .set({ proposedStartAt: startAt, proposedEndAt: endAt, updatedAt: new Date() })
    .where(eq(scheduleRequests.id, requestId));
  await db.insert(scheduleDecisions).values({
    requestId,
    actorId: actor.id,
    actorLabel: actor.label,
    action: "offer_alternative",
    startAt,
    endAt,
  });
  await logActivity({ actorId: actor.id, actorLabel: actor.label, action: "offer_alternative", entityType: "schedule_request", entityId: requestId });
  const html = await buildEmailHtml({
    intro: "Dosen menawarkan waktu alternatif di luar pilihan Anda. Buka halaman pelacakan untuk MENERIMA atau MENOLAK penawaran ini.",
    statusLabel: "PENAWARAN WAKTU BARU",
    statusColor: "#2563eb",
    groupName: group.name,
    courseName: course.name,
    sessionName: session.name,
    projectTitle: group.projectTitle,
    referenceCode: request.referenceCode,
    scheduleText: fmtRange(startAt, endAt),
    trackingUrl: `${appBaseUrl()}/tracking/${request.referenceCode}`,
  });
  const emailStatus = await sendEmail({
    recipient: group.leaderEmail,
    subject: `[Project Scheduler] Penawaran Waktu Baru — ${group.name}`,
    kind: "offer_alternative",
    html,
    requestId,
  });
  return ok(undefined, `Penawaran disimpan. Status email: ${emailStatus}.`);
}

export async function completeSchedule(actor: Actor, scheduleId: string): Promise<ActionResult> {
  const rows = await db.select().from(confirmedSchedules).where(eq(confirmedSchedules.id, scheduleId)).limit(1);
  const s = rows[0];
  if (!s) return err("Jadwal tidak ditemukan.");
  if (s.lecturerId !== actor.id) return err("Anda tidak berwenang atas jadwal ini.");
  if (s.status !== "scheduled" || !s.isActive) return err("Hanya jadwal aktif yang dapat ditandai selesai.");
  if (Date.now() < s.endAt.getTime()) return err("Jadwal belum melewati waktu selesai pelaksanaan.");
  await db.update(confirmedSchedules).set({ status: "completed", completedAt: new Date() }).where(eq(confirmedSchedules.id, scheduleId));
  await db.insert(scheduleDecisions).values({ requestId: s.requestId, actorId: actor.id, actorLabel: actor.label, action: "complete" });
  await logActivity({ actorId: actor.id, actorLabel: actor.label, action: "complete_schedule", entityType: "confirmed_schedule", entityId: scheduleId });
  return ok(undefined, "Jadwal ditandai selesai.");
}

// ===== Permintaan perubahan / pembatalan =====
export async function resolveChangeRequest(
  actor: Actor,
  changeId: string,
  action: "approve" | "reject" | "offer",
  opts?: { note?: string; offerStart?: Date },
): Promise<ActionResult> {
  const rows = await db.select().from(scheduleChangeRequests).where(eq(scheduleChangeRequests.id, changeId)).limit(1);
  const change = rows[0];
  if (!change) return err("Permintaan perubahan tidak ditemukan.");
  if (!["pending", "offered"].includes(change.status)) return err("Permintaan sudah diproses.");
  const bundle = await loadRequestBundle(db, change.requestId);
  if (!bundle) return err("Pengajuan tidak ditemukan.");
  const { request, group, session, offering, course, lecturer } = bundle;

  if (action === "approve") {
    if (change.type === "cancel") {
      try {
        await db.transaction(async (tx) => {
          await lockLecturer(tx, lecturer.id);
          await tx
            .update(confirmedSchedules)
            .set({ isActive: false, status: "cancelled" })
            .where(and(eq(confirmedSchedules.requestId, request.id), eq(confirmedSchedules.isActive, true)));
          await tx
            .update(scheduleRequests)
            .set({ status: "cancelled", decidedAt: new Date(), updatedAt: new Date() })
            .where(eq(scheduleRequests.id, request.id));
          await tx
            .update(scheduleChangeRequests)
            .set({ status: "approved", resolvedAt: new Date(), lecturerNote: opts?.note ?? null })
            .where(eq(scheduleChangeRequests.id, changeId));
          await tx.insert(scheduleDecisions).values({
            requestId: request.id,
            actorId: actor.id,
            actorLabel: actor.label,
            action: "approve_change",
            note: `Pembatalan disetujui. ${opts?.note ?? ""}`,
          });
        });
      } catch (e) {
        return err(dbErrorMessage(e, "Gagal memproses pembatalan."));
      }
      await logActivity({ actorId: actor.id, actorLabel: actor.label, action: "approve_cancel", entityType: "schedule_request", entityId: request.id });
      const html = await buildEmailHtml({
        intro: "Permintaan pembatalan jadwal ujian kelompok Anda telah DISETUJUI. Jadwal dihapus dari kalender publik.",
        statusLabel: "DIBATALKAN",
        statusColor: "#64748b",
        groupName: group.name,
        courseName: course.name,
        sessionName: session.name,
        projectTitle: group.projectTitle,
        referenceCode: request.referenceCode,
        note: opts?.note,
        trackingUrl: `${appBaseUrl()}/tracking/${request.referenceCode}`,
      });
      await sendEmail({ recipient: group.leaderEmail, subject: `[Project Scheduler] Pembatalan Disetujui — ${group.name}`, kind: "cancelled", html, requestId: request.id });
      return ok(undefined, "Pembatalan disetujui.");
    }
    if (!change.proposedStartAt) return err("Tidak ada usulan waktu pada permintaan ini.");
    return approveRequest({
      actor,
      requestId: request.id,
      startAt: change.proposedStartAt,
      source: "change",
      decision: "approve_change",
      changeId,
      note: opts?.note,
    });
  }

  if (action === "reject") {
    if (!opts?.note) return err("Catatan penolakan wajib diisi.");
    await db
      .update(scheduleChangeRequests)
      .set({ status: "rejected", resolvedAt: new Date(), lecturerNote: opts.note })
      .where(eq(scheduleChangeRequests.id, changeId));
    await db.insert(scheduleDecisions).values({ requestId: request.id, actorId: actor.id, actorLabel: actor.label, action: "reject_change", note: opts.note });
    await logActivity({ actorId: actor.id, actorLabel: actor.label, action: "reject_change", entityType: "schedule_change_request", entityId: changeId });
    const html = await buildEmailHtml({
      intro: "Permintaan perubahan jadwal kelompok Anda DITOLAK. Jadwal tetap mengacu pada jadwal terkonfirmasi sebelumnya.",
      statusLabel: "PERUBAHAN DITOLAK",
      statusColor: "#dc2626",
      groupName: group.name,
      courseName: course.name,
      sessionName: session.name,
      projectTitle: group.projectTitle,
      referenceCode: request.referenceCode,
      scheduleText: bundle.activeSchedule ? fmtRange(bundle.activeSchedule.startAt, bundle.activeSchedule.endAt) : undefined,
      note: opts.note,
      trackingUrl: `${appBaseUrl()}/tracking/${request.referenceCode}`,
    });
    await sendEmail({ recipient: group.leaderEmail, subject: `[Project Scheduler] Perubahan Ditolak — ${group.name}`, kind: "change_rejected", html, requestId: request.id });
    return ok(undefined, "Perubahan ditolak.");
  }

  // offer
  if (!opts?.offerStart) return err("Waktu penawaran wajib diisi.");
  const duration = effectiveDuration(group, session, offering, course);
  const buffer = effectiveBuffer(session, offering);
  const endAt = addMinutes(opts.offerStart, duration);
  const windowError = validateExamWindow(session, opts.offerStart, endAt);
  if (windowError) return err(windowError);
  const conflicts = await findConflicts(db, lecturer.id, opts.offerStart, endAt, buffer, request.id);
  if (conflicts.length > 0) {
    return { ok: false, error: CONFLICT_MESSAGE, code: "CONFLICT", data: { conflicts: conflicts.map((c) => ({ type: c.type, title: c.title })) } };
  }
  await db
    .update(scheduleChangeRequests)
    .set({ status: "offered", offeredStartAt: opts.offerStart, offeredEndAt: endAt, lecturerNote: opts.note ?? null })
    .where(eq(scheduleChangeRequests.id, changeId));
  await db.insert(scheduleDecisions).values({
    requestId: request.id,
    actorId: actor.id,
    actorLabel: actor.label,
    action: "offer_change",
    startAt: opts.offerStart,
    endAt,
    note: opts.note ?? null,
  });
  const html = await buildEmailHtml({
    intro: "Dosen menawarkan waktu pengganti untuk permintaan perubahan Anda. Buka halaman pelacakan untuk menerima atau menolak.",
    statusLabel: "PENAWARAN WAKTU PENGANTI",
    statusColor: "#2563eb",
    groupName: group.name,
    courseName: course.name,
    sessionName: session.name,
    projectTitle: group.projectTitle,
    referenceCode: request.referenceCode,
    scheduleText: fmtRange(opts.offerStart, endAt),
    trackingUrl: `${appBaseUrl()}/tracking/${request.referenceCode}`,
  });
  await sendEmail({ recipient: group.leaderEmail, subject: `[Project Scheduler] Penawaran Waktu Pengganti — ${group.name}`, kind: "change_offered", html, requestId: request.id });
  return ok(undefined, "Penawaran waktu pengganti dikirim.");
}

// ===== Agenda dosen =====
export async function saveAvailability(
  actor: Actor,
  input: AvailabilityInput,
  existingId?: string,
): Promise<ActionResult> {
  const startAt = jktToUtc(input.date, input.startTime);
  const endAt = jktToUtc(input.date, input.endTime);
  if (!overlaps(startAt, endAt, startAt, endAt) || endAt <= startAt) return err("Rentang waktu tidak valid.");
  try {
    await db.transaction(async (tx) => {
      await lockLecturer(tx, actor.id ?? "");
      const exams = await tx
        .select()
        .from(confirmedSchedules)
        .where(
          and(
            eq(confirmedSchedules.lecturerId, actor.id ?? ""),
            eq(confirmedSchedules.isActive, true),
            ne(confirmedSchedules.status, "cancelled"),
            sql`${confirmedSchedules.startAt} < ${endAt}`,
            sql`${confirmedSchedules.endAt} > ${startAt}`,
          ),
        );
      if (exams.length > 0) {
        throw new TxAbort(err("Ada jadwal ujian terkonfirmasi pada rentang tersebut. Ubah jadwal ujian terlebih dahulu."));
      }
      if (existingId) {
        const own = await tx.select().from(lecturerAvailability).where(eq(lecturerAvailability.id, existingId)).limit(1);
        if (!own[0] || own[0].lecturerId !== actor.id) throw new TxAbort(err("Agenda tidak ditemukan."));
        await tx
          .update(lecturerAvailability)
          .set({ title: input.title, kind: input.kind, startAt, endAt, note: input.note || null })
          .where(eq(lecturerAvailability.id, existingId));
      } else {
        await tx.insert(lecturerAvailability).values({
          lecturerId: actor.id ?? "",
          title: input.title,
          kind: input.kind,
          startAt,
          endAt,
          note: input.note || null,
        });
      }
    });
  } catch (e) {
    if (e instanceof TxAbort) return e.result;
    return err(dbErrorMessage(e, "Gagal menyimpan agenda."));
  }
  await logActivity({ actorId: actor.id, actorLabel: actor.label, action: existingId ? "update_availability" : "create_availability", entityType: "lecturer_availability", entityId: existingId });
  return ok(undefined, "Agenda tersimpan.");
}

export async function deleteAvailability(actor: Actor, id: string): Promise<ActionResult> {
  const rows = await db.select().from(lecturerAvailability).where(eq(lecturerAvailability.id, id)).limit(1);
  if (!rows[0] || rows[0].lecturerId !== actor.id) return err("Agenda tidak ditemukan.");
  await db.delete(lecturerAvailability).where(eq(lecturerAvailability.id, id));
  await logActivity({ actorId: actor.id, actorLabel: actor.label, action: "delete_availability", entityType: "lecturer_availability", entityId: id });
  return ok(undefined, "Agenda dihapus.");
}

export type { ScheduleChangeRequest };