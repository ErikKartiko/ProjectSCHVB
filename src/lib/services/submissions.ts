import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  academicPeriods,
  assessmentSessions,
  confirmedSchedules,
  courseOfferings,
  courses,
  faculties,
  groupMembers,
  projectGroups,
  scheduleChangeRequests,
  scheduleDecisions,
  scheduleOptions,
  scheduleRequests,
  studyPrograms,
  submissionLinks,
  users,
  type ScheduleChangeRequest,
} from "@/db/schema";
import { addMinutes, jktToUtc, fmtRange } from "@/lib/time";
import { newReferenceCode, randomToken, hashToken, verifyToken } from "@/lib/tokens";
import { err, ok, dbErrorMessage, type ActionResult } from "@/lib/utils";
import { submitSchema, changeRequestSchema, optionInputSchema, type SubmitInput } from "@/lib/validators";
import { z } from "zod";
import { logActivity, notifyUser } from "@/lib/activity";
import { appBaseUrl, buildEmailHtml, sendEmail } from "@/lib/email";
import {
  approveRequest,
  effectiveBuffer,
  effectiveDuration,
  loadRequestBundle,
  validateExamWindow,
  type RequestBundle,
} from "./scheduling";
import { rateLimit } from "@/lib/rate-limit";

export interface SubmitSessionInfo {
  sessionId: string;
  sessionName: string;
  description: string | null;
  courseName: string;
  courseCode: string;
  programName: string;
  facultyName: string;
  lecturerName: string;
  className: string;
  periodLabel: string;
  submissionStart: Date;
  submissionEnd: Date;
  examStartDate: string;
  examEndDate: string;
  dailyStartTime: string;
  dailyEndTime: string;
  durationMinutes: number;
  bufferMinutes: number;
  location: string;
  meetingUrl: string | null;
  status: string;
  maxGroups: number;
  groupCount: number;
}

export async function getSessionByToken(token: string): Promise<SubmitSessionInfo | null> {
  const rows = await db
    .select({
      s: assessmentSessions,
      o: courseOfferings,
      c: courses,
      sp: studyPrograms,
      f: faculties,
      u: users,
    })
    .from(submissionLinks)
    .innerJoin(assessmentSessions, eq(submissionLinks.sessionId, assessmentSessions.id))
    .innerJoin(courseOfferings, eq(assessmentSessions.courseOfferingId, courseOfferings.id))
    .innerJoin(courses, eq(courseOfferings.courseId, courses.id))
    .innerJoin(studyPrograms, eq(courses.studyProgramId, studyPrograms.id))
    .innerJoin(faculties, eq(studyPrograms.facultyId, faculties.id))
    .innerJoin(users, eq(assessmentSessions.lecturerId, users.id))
    .where(and(eq(submissionLinks.token, token), eq(submissionLinks.isActive, true)))
    .limit(1);
  const r = rows[0];
  if (!r) return null;
  const { s, o, c } = r;
  const cnt = await db
    .select({ id: projectGroups.id })
    .from(projectGroups)
    .where(eq(projectGroups.sessionId, s.id));
  const periodRows = await db.select().from(academicPeriods).where(eq(academicPeriods.id, o.academicPeriodId)).limit(1);
  const period = periodRows[0];
  return {
    sessionId: s.id,
    sessionName: s.name,
    description: s.description,
    courseName: c.name,
    courseCode: c.code,
    programName: r.sp.name,
    facultyName: r.f.name,
    lecturerName: r.u.name,
    className: o.className,
    periodLabel: period ? `${period.term === "ganjil" ? "Ganjil" : "Genap"} ${period.yearLabel}` : "-",
    submissionStart: s.submissionStart,
    submissionEnd: s.submissionEnd,
    examStartDate: s.examStartDate,
    examEndDate: s.examEndDate,
    dailyStartTime: s.dailyStartTime,
    dailyEndTime: s.dailyEndTime,
    durationMinutes: effectiveDuration(null, s, o, c),
    bufferMinutes: effectiveBuffer(s, o),
    location: s.location,
    meetingUrl: s.meetingUrl,
    status: s.status,
    maxGroups: s.maxGroups,
    groupCount: cnt.length,
  };
}

export interface SubmitSuccess {
  referenceCode: string;
  trackingToken: string;
  trackingPath: string;
}

export async function createSubmission(token: string, raw: unknown, ip: string): Promise<ActionResult<SubmitSuccess>> {
  if (!rateLimit(`submit:${ip}`, 6, 60_000)) return err("Terlalu banyak percobaan. Coba lagi dalam satu menit.", "RATE_LIMIT");
  const info = await getSessionByToken(token);
  if (!info) return err("Tautan pengajuan tidak ditemukan atau sudah dinonaktifkan.");
  if (info.status !== "open") return err("Sesi ujian ini tidak menerima pengajuan (status bukan Open).");
  const now = new Date();
  if (now < info.submissionStart || now > info.submissionEnd) return err("Pengajuan di luar periode pengajuan yang ditetapkan dosen.");
  if (info.groupCount >= info.maxGroups) return err("Kapasitas kelompok untuk sesi ini sudah penuh.");

  const parsed = submitSchema.safeParse(raw);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? "Data tidak valid.");
  const input: SubmitInput = parsed.data;

  const sessionRows = await db.select().from(assessmentSessions).where(eq(assessmentSessions.id, info.sessionId)).limit(1);
  const session = sessionRows[0];
  const options = input.options.map((o) => {
    const startAt = jktToUtc(o.date, o.time);
    return { startAt, endAt: addMinutes(startAt, info.durationMinutes) };
  });
  for (const o of options) {
    const w = validateExamWindow(session, o.startAt, o.endAt);
    if (w) return err(`Alternatif ${fmtRange(o.startAt, o.endAt)}: ${w}`);
  }

  const nameKey = input.groupName.trim().toLowerCase();
  const existing = await db
    .select({ ref: scheduleRequests.referenceCode })
    .from(projectGroups)
    .innerJoin(scheduleRequests, eq(scheduleRequests.groupId, projectGroups.id))
    .where(and(eq(projectGroups.sessionId, info.sessionId), eq(projectGroups.nameKey, nameKey)))
    .limit(1);
  if (existing[0]) {
    return {
      ok: false,
      code: "DUPLICATE",
      error: `Kelompok "${input.groupName}" sudah pernah mengajukan pada sesi ini. Gunakan kode referensi dan token pelacakan yang dikirim ke email ketua.`,
      data: { referenceCode: existing[0].ref },
    };
  }

  const trackingToken = randomToken(24);
  let referenceCode = "";
  let requestId = "";
  try {
    await db.transaction(async (tx) => {
      const grp = await tx
        .insert(projectGroups)
        .values({
          sessionId: info.sessionId,
          name: input.groupName.trim(),
          nameKey,
          projectTitle: input.projectTitle.trim(),
          projectDescription: input.projectDescription || null,
          leaderName: input.leaderName.trim(),
          leaderEmail: input.leaderEmail.toLowerCase(),
          leaderPhone: input.leaderPhone || null,
        })
        .returning({ id: projectGroups.id });
      const groupId = grp[0].id;
      await tx.insert(groupMembers).values([
        { groupId, nim: input.leaderNim, name: input.leaderName.trim(), isLeader: true },
        ...input.members.map((m) => ({ groupId, nim: m.nim, name: m.name.trim(), isLeader: false })),
      ]);
      // Kode referensi unik; coba ulang bila tabrakan
      let req: { id: string }[] = [];
      for (let i = 0; i < 5; i++) {
        referenceCode = newReferenceCode();
        try {
          req = await tx
            .insert(scheduleRequests)
            .values({ groupId, sessionId: info.sessionId, referenceCode, trackingTokenHash: hashToken(trackingToken) })
            .returning({ id: scheduleRequests.id });
          break;
        } catch {
          if (i === 4) throw new Error("Gagal membuat kode referensi unik");
        }
      }
      requestId = req[0].id;
      await tx.insert(scheduleOptions).values(options.map((o, i) => ({ requestId, priority: i + 1, startAt: o.startAt, endAt: o.endAt })));
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (msg.includes("project_groups_session_name_uq") || msg.includes("duplicate key")) {
      return err(`Kelompok "${input.groupName}" sudah pernah mengajukan pada sesi ini.`, "DUPLICATE");
    }
    return err(dbErrorMessage(e, "Gagal menyimpan pengajuan."));
  }

  await logActivity({
    actorLabel: input.leaderName,
    action: "create_submission",
    entityType: "schedule_request",
    entityId: requestId,
    meta: { groupName: input.groupName, session: info.sessionName },
  });
  const lecturerRows = await db.select({ id: users.id }).from(assessmentSessions).innerJoin(users, eq(assessmentSessions.lecturerId, users.id)).where(eq(assessmentSessions.id, info.sessionId)).limit(1);
  const lecturerId = lecturerRows[0]?.id;
  if (lecturerId) {
    await notifyUser(lecturerId, `Pengajuan baru: ${input.groupName}`, `${info.courseName} — ${info.sessionName}`, `/dashboard/requests/${requestId}`);
  }
  const trackingPath = `/tracking/${referenceCode}?t=${trackingToken}`;
  const html = await buildEmailHtml({
    intro: "Pengajuan jadwal ujian project kelompok Anda telah DITERIMA dan menunggu persetujuan dosen. Simpan email ini: tautan pelacakan di bawah berisi token rahasia Anda.",
    statusLabel: "MENUNGGU PERSETUJUAN",
    statusColor: "#d97706",
    groupName: input.groupName,
    courseName: info.courseName,
    sessionName: info.sessionName,
    projectTitle: input.projectTitle,
    referenceCode,
    scheduleText: options.map((o, i) => `Alt ${i + 1}: ${fmtRange(o.startAt, o.endAt)}`).join(" · "),
    trackingUrl: `${appBaseUrl()}${trackingPath}`,
  });
  await sendEmail({
    recipient: input.leaderEmail,
    subject: `[Project Scheduler] Pengajuan Diterima — ${referenceCode}`,
    kind: "submission_received",
    html,
    requestId,
  });
  return ok({ referenceCode, trackingToken, trackingPath }, "Pengajuan berhasil dikirim.");
}

// ===== Pelacakan aman (kode referensi + token) =====
export interface TrackingBundle extends RequestBundle {
  members: { nim: string; name: string; isLeader: boolean }[];
  changes: ScheduleChangeRequest[];
  decisions: { action: string; note: string | null; actorLabel: string; createdAt: Date; startAt: Date | null }[];
}

export async function getTrackingBundle(code: string, token: string, ip: string): Promise<TrackingBundle | null> {
  if (!rateLimit(`track:${ip}`, 30, 60_000)) return null;
  const rows = await db.select().from(scheduleRequests).where(eq(scheduleRequests.referenceCode, code.toUpperCase())).limit(1);
  const req = rows[0];
  if (!req || !token || !verifyToken(token, req.trackingTokenHash)) return null;
  const bundle = await loadRequestBundle(db, req.id);
  if (!bundle) return null;
  const members = await db.select({ nim: groupMembers.nim, name: groupMembers.name, isLeader: groupMembers.isLeader }).from(groupMembers).where(eq(groupMembers.groupId, bundle.group.id));
  const changes = await db.select().from(scheduleChangeRequests).where(eq(scheduleChangeRequests.requestId, req.id)).orderBy(scheduleChangeRequests.createdAt);
  const decisions = await db
    .select({ action: scheduleDecisions.action, note: scheduleDecisions.note, actorLabel: scheduleDecisions.actorLabel, createdAt: scheduleDecisions.createdAt, startAt: scheduleDecisions.startAt })
    .from(scheduleDecisions)
    .where(eq(scheduleDecisions.requestId, req.id))
    .orderBy(scheduleDecisions.createdAt);
  return { ...bundle, members, changes, decisions };
}

function studentActor(b: TrackingBundle) {
  return { id: null, label: `${b.group.leaderName} (ketua ${b.group.name})` };
}

export async function studentRespondRevision(code: string, token: string, ip: string, rawOptions: unknown): Promise<ActionResult> {
  const b = await getTrackingBundle(code, token, ip);
  if (!b) return err("Kode referensi atau token tidak valid.");
  if (b.request.status !== "revision_requested") return err("Pengajuan ini tidak sedang meminta revisi.");
  const parsed = z.array(optionInputSchema).min(1).max(3).safeParse(rawOptions);
  if (!parsed.success) return err("Pilihan waktu tidak valid (1–3 alternatif).");
  const keys = parsed.data.map((o) => `${o.date}T${o.time}`);
  if (new Set(keys).size !== keys.length) return err("Alternatif waktu tidak boleh sama.");
  const options = parsed.data.map((o) => ({ startAt: jktToUtc(o.date, o.time), endAt: addMinutes(jktToUtc(o.date, o.time), effectiveDuration(b.group, b.session, b.offering, b.course)) }));
  for (const o of options) {
    const w = validateExamWindow(b.session, o.startAt, o.endAt);
    if (w) return err(w);
  }
  await db.transaction(async (tx) => {
    await tx.delete(scheduleOptions).where(eq(scheduleOptions.requestId, b.request.id));
    await tx.insert(scheduleOptions).values(options.map((o, i) => ({ requestId: b.request.id, priority: i + 1, startAt: o.startAt, endAt: o.endAt })));
    await tx.update(scheduleRequests).set({ status: "pending", updatedAt: new Date() }).where(eq(scheduleRequests.id, b.request.id));
    await tx.insert(scheduleDecisions).values({ requestId: b.request.id, actorLabel: studentActor(b).label, action: "respond_revision", note: "Alternatif waktu baru dikirim mahasiswa." });
  });
  await notifyUser(b.lecturer.id, `${b.group.name} mengirim alternatif waktu baru`, b.course.name, `/dashboard/requests/${b.request.id}`);
  await logActivity({ actorLabel: studentActor(b).label, action: "respond_revision", entityType: "schedule_request", entityId: b.request.id });
  return ok(undefined, "Alternatif waktu baru terkirim. Menunggu keputusan dosen.");
}

export async function studentRespondOffer(code: string, token: string, ip: string, accept: boolean): Promise<ActionResult> {
  const b = await getTrackingBundle(code, token, ip);
  if (!b) return err("Kode referensi atau token tidak valid.");
  if (!b.request.proposedStartAt) return err("Tidak ada penawaran waktu dari dosen.");
  if (accept) {
    const res = await approveRequest({ actor: studentActor(b), requestId: b.request.id, startAt: b.request.proposedStartAt, source: "offer", decision: "accept_offer" });
    return res;
  }
  await db.update(scheduleRequests).set({ proposedStartAt: null, proposedEndAt: null, status: "pending", updatedAt: new Date() }).where(eq(scheduleRequests.id, b.request.id));
  await db.insert(scheduleDecisions).values({ requestId: b.request.id, actorLabel: studentActor(b).label, action: "decline_offer", note: "Penawaran waktu ditolak mahasiswa." });
  await notifyUser(b.lecturer.id, `${b.group.name} menolak penawaran waktu`, "Silakan tinjau ulang pengajuan.", `/dashboard/requests/${b.request.id}`);
  return ok(undefined, "Penawaran ditolak. Dosen akan meninjau ulang pengajuan Anda.");
}

export async function studentRequestChange(code: string, token: string, ip: string, raw: unknown): Promise<ActionResult> {
  const b = await getTrackingBundle(code, token, ip);
  if (!b) return err("Kode referensi atau token tidak valid.");
  if (b.request.status !== "approved" || !b.activeSchedule) return err("Hanya jadwal yang sudah disetujui yang dapat diubah/dibatalkan.");
  if (b.changes.some((c) => ["pending", "offered"].includes(c.status))) return err("Masih ada permintaan perubahan yang belum diproses dosen.");
  const parsed = changeRequestSchema.safeParse(raw);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? "Data tidak valid.");
  const input = parsed.data;
  let proposedStartAt: Date | null = null;
  let proposedEndAt: Date | null = null;
  if (input.type === "reschedule" && input.date && input.time) {
    proposedStartAt = jktToUtc(input.date, input.time);
    proposedEndAt = addMinutes(proposedStartAt, effectiveDuration(b.group, b.session, b.offering, b.course));
    const w = validateExamWindow(b.session, proposedStartAt, proposedEndAt);
    if (w) return err(w);
  }
  const ins = await db
    .insert(scheduleChangeRequests)
    .values({ requestId: b.request.id, type: input.type, reason: input.reason, proposedStartAt, proposedEndAt })
    .returning({ id: scheduleChangeRequests.id });
  await db.insert(scheduleDecisions).values({
    requestId: b.request.id,
    actorLabel: studentActor(b).label,
    action: input.type === "cancel" ? "request_cancel" : "request_change",
    note: input.reason,
    startAt: proposedStartAt,
  });
  await notifyUser(
    b.lecturer.id,
    input.type === "cancel" ? `${b.group.name} mengajukan pembatalan` : `${b.group.name} meminta perubahan jadwal`,
    input.reason,
    `/dashboard/requests/${b.request.id}`,
  );
  await logActivity({ actorLabel: studentActor(b).label, action: `request_${input.type}`, entityType: "schedule_change_request", entityId: ins[0].id });
  return ok(undefined, "Permintaan terkirim dan menunggu persetujuan dosen. Jadwal lama tetap berlaku sampai disetujui.");
}

export async function studentRespondChangeOffer(code: string, token: string, ip: string, changeId: string, accept: boolean): Promise<ActionResult> {
  const b = await getTrackingBundle(code, token, ip);
  if (!b) return err("Kode referensi atau token tidak valid.");
  const change = b.changes.find((c) => c.id === changeId);
  if (!change || change.status !== "offered" || !change.offeredStartAt) return err("Penawaran tidak ditemukan.");
  if (accept) {
    return approveRequest({ actor: studentActor(b), requestId: b.request.id, startAt: change.offeredStartAt, source: "change_offer", decision: "accept_change_offer", changeId });
  }
  await db.update(scheduleChangeRequests).set({ status: "rejected", resolvedAt: new Date() }).where(eq(scheduleChangeRequests.id, changeId));
  await db.insert(scheduleDecisions).values({ requestId: b.request.id, actorLabel: studentActor(b).label, action: "decline_change_offer", note: "Penawaran waktu pengganti ditolak mahasiswa." });
  await notifyUser(b.lecturer.id, `${b.group.name} menolak waktu pengganti`, undefined, `/dashboard/requests/${b.request.id}`);
  return ok(undefined, "Penawaran ditolak. Jadwal lama tetap berlaku.");
}

export async function getActiveScheduleForRequest(requestId: string) {
  const rows = await db.select().from(confirmedSchedules).where(and(eq(confirmedSchedules.requestId, requestId), eq(confirmedSchedules.isActive, true))).limit(1);
  return rows[0] ?? null;
}