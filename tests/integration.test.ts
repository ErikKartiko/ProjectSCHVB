/**
 * Integration test terhadap PostgreSQL lokal (schema harus sudah di-push).
 * Jalankan: npx vitest run
 * Data uji terisolasi dengan sufiks unik dan dibersihkan di afterAll.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { and, eq, like } from "drizzle-orm";
import { scryptSync, randomBytes } from "node:crypto";
import { db, pool } from "../src/db";
import {
  faculties, studyPrograms, users, academicPeriods, courses, courseOfferings,
  assessmentSessions, submissionLinks, projectGroups, scheduleRequests, confirmedSchedules, emailLogs,
} from "../src/db/schema";
import { createSubmission, getTrackingBundle, studentRequestChange } from "../src/lib/services/submissions";
import { approveRequest, saveAvailability, resolveChangeRequest, loadRequestBundle } from "../src/lib/services/scheduling";
import { getPublicSchedules } from "../src/lib/services/data";
import { todayJkt, addDaysInput, jktToUtc } from "../src/lib/time";
import { randomToken } from "../src/lib/tokens";

const S = `it${Date.now() % 1_000_000}`;
const d = (n: number) => addDaysInput(todayJkt(), n);
const hash = (p: string) => `scrypt$${randomBytes(8).toString("hex")}$${scryptSync(p, "fixedsalt", 32).toString("hex")}`;

let facultyId: string, programId: string, lecturerId: string, periodId: string, courseId: string, offeringId: string, sessionId: string;
const token = randomToken(12);
const actor = () => ({ id: lecturerId, label: "Dosen Uji" });
let ipCounter = 0;
const ip = () => `it-ip-${S}-${ipCounter++}`;

async function submit(group: string, options: { date: string; time: string }[]) {
  return createSubmission(token, {
    groupName: group,
    projectTitle: `Project ${group}`,
    leaderName: `Ketua ${group}`,
    leaderNim: `${S}${group.replace(/\D/g, "")}1`,
    leaderEmail: `leader-${S}-${group.replace(/\s/g, "")}@it.test.local`,
    members: [],
    options,
  }, ip());
}

async function reqId(code: string) {
  const rows = await db.select().from(scheduleRequests).where(eq(scheduleRequests.referenceCode, code)).limit(1);
  return rows[0].id;
}

beforeAll(async () => {
  const [f] = await db.insert(faculties).values({ code: `F${S}`, name: `Fakultas Uji ${S}` }).returning();
  facultyId = f.id;
  const [p] = await db.insert(studyPrograms).values({ facultyId, code: `P${S}`, name: "Prodi Uji" }).returning();
  programId = p.id;
  const [u] = await db.insert(users).values({ name: "Dosen Uji", email: `lect-${S}@it.test.local`, passwordHash: hash("Password123"), role: "lecturer" }).returning();
  lecturerId = u.id;
  const [per] = await db.insert(academicPeriods).values({ yearLabel: `2099/${Number(S) % 10000}`, term: "genap", startDate: d(-10), endDate: d(60) }).returning();
  periodId = per.id;
  const [c] = await db.insert(courses).values({ code: `C${S}`, name: "MK Uji", studyProgramId: programId, credits: 3, defaultDurationMinutes: 20, bufferMinutes: 5 }).returning();
  courseId = c.id;
  const [o] = await db.insert(courseOfferings).values({ courseId, academicPeriodId: periodId, lecturerId, className: "A", durationMinutes: 20, bufferMinutes: 5 }).returning();
  offeringId = o.id;
  const [s] = await db.insert(assessmentSessions).values({
    courseOfferingId: offeringId, lecturerId, name: "Sesi Uji",
    submissionStart: new Date(Date.now() - 3_600_000), submissionEnd: new Date(Date.now() + 7 * 86_400_000),
    examStartDate: d(1), examEndDate: d(14), dailyStartTime: "08:00", dailyEndTime: "17:00",
    maxGroups: 20, location: "Ruang Uji", status: "open",
  }).returning();
  sessionId = s.id;
  await db.insert(submissionLinks).values({ sessionId, token });
});

afterAll(async () => {
  await db.delete(confirmedSchedules).where(eq(confirmedSchedules.sessionId, sessionId));
  await db.delete(projectGroups).where(eq(projectGroups.sessionId, sessionId)); // cascade requests -> options/decisions/changes
  await db.delete(assessmentSessions).where(eq(assessmentSessions.id, sessionId)); // cascade links
  await db.delete(courseOfferings).where(eq(courseOfferings.id, offeringId));
  await db.delete(courses).where(eq(courses.id, courseId));
  await db.delete(academicPeriods).where(eq(academicPeriods.id, periodId));
  await db.delete(emailLogs).where(like(emailLogs.recipient, `%@it.test.local`));
  await db.delete(users).where(eq(users.id, lecturerId)); // cascade sessions & availability
  await db.delete(studyPrograms).where(eq(studyPrograms.id, programId));
  await db.delete(faculties).where(eq(faculties.id, facultyId));
  await pool.end();
});

describe("Alur pengajuan & persetujuan (database nyata)", () => {
  let codeA = "", codeB = "", codeC = "", codeD = "", codeE = "", codeF = "";
  let tokenA = "";

  it("mahasiswa berhasil mengajukan jadwal tanpa akun", async () => {
    const r = await submit("Grup A", [{ date: d(1), time: "09:00" }]);
    expect(r.ok).toBe(true);
    if (r.ok) { codeA = r.data!.referenceCode; tokenA = r.data!.trackingToken; }
  });

  it("pengajuan duplikat nama kelompok ditolak", async () => {
    const r = await submit("grup a", [{ date: d(1), time: "10:00" }]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("DUPLICATE");
  });

  it("alternatif di luar periode ujian ditolak", async () => {
    const r = await submit("Grup Luar", [{ date: d(30), time: "09:00" }]);
    expect(r.ok).toBe(false);
  });

  it("pelacakan tidak dapat diakses hanya dengan kode referensi", async () => {
    expect(await getTrackingBundle(codeA, "token-salah", ip())).toBeNull();
    expect(await getTrackingBundle(codeA, tokenA, ip())).not.toBeNull();
  });

  it("dosen menyetujui alternatif -> jadwal terkonfirmasi & email tercatat", async () => {
    const id = await reqId(codeA);
    const r = await approveRequest({ actor: actor(), requestId: id, startAt: jktToUtc(d(1), "09:00"), source: "option", decision: "approve" });
    expect(r.ok).toBe(true);
    const logs = await db.select().from(emailLogs).where(eq(emailLogs.requestId, id));
    expect(logs.length).toBeGreaterThan(0); // submission_received + approved (skipped tanpa API key)
  });

  it("jadwal bertumpang tindih ditolak", async () => {
    const r0 = await submit("Grup B", [{ date: d(1), time: "09:10" }]);
    expect(r0.ok).toBe(true);
    if (r0.ok) codeB = r0.data!.referenceCode;
    const r = await approveRequest({ actor: actor(), requestId: await reqId(codeB), startAt: jktToUtc(d(1), "09:10"), source: "option", decision: "approve" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("CONFLICT");
  });

  it("buffer antarujian diperhitungkan (09:20 bentrok, 09:25 lolos)", async () => {
    const r0 = await submit("Grup C", [{ date: d(1), time: "09:20" }]);
    if (r0.ok) codeC = r0.data!.referenceCode;
    const bad = await approveRequest({ actor: actor(), requestId: await reqId(codeC), startAt: jktToUtc(d(1), "09:20"), source: "option", decision: "approve" });
    expect(bad.ok).toBe(false);
    const good = await approveRequest({ actor: actor(), requestId: await reqId(codeC), startAt: jktToUtc(d(1), "09:25"), source: "option", decision: "approve" });
    expect(good.ok).toBe(true);
  });

  it("agenda sibuk dosen memblokir persetujuan & agenda tak bisa menimpa ujian", async () => {
    const av = await saveAvailability(actor(), { title: "Rapat Uji", kind: "rapat", date: d(2), startTime: "09:00", endTime: "10:00", note: "" });
    expect(av.ok).toBe(true);
    const r0 = await submit("Grup D", [{ date: d(2), time: "09:30" }]);
    if (r0.ok) codeD = r0.data!.referenceCode;
    const r = await approveRequest({ actor: actor(), requestId: await reqId(codeD), startAt: jktToUtc(d(2), "09:30"), source: "option", decision: "approve" });
    expect(r.ok).toBe(false);
    const clash = await saveAvailability(actor(), { title: "Nimpa Ujian", kind: "rapat", date: d(1), startTime: "09:00", endTime: "09:30", note: "" });
    expect(clash.ok).toBe(false);
  });

  it("dua persetujuan bersamaan tidak menghasilkan jadwal bentrok", async () => {
    const r1 = await submit("Grup E", [{ date: d(3), time: "10:00" }]);
    const r2 = await submit("Grup F", [{ date: d(3), time: "10:00" }]);
    if (r1.ok) codeE = r1.data!.referenceCode;
    if (r2.ok) codeF = r2.data!.referenceCode;
    const [a, b] = await Promise.all([
      approveRequest({ actor: actor(), requestId: await reqId(codeE), startAt: jktToUtc(d(3), "10:00"), source: "option", decision: "approve" }),
      approveRequest({ actor: actor(), requestId: await reqId(codeF), startAt: jktToUtc(d(3), "10:00"), source: "option", decision: "approve" }),
    ]);
    expect([a.ok, b.ok].filter(Boolean).length).toBe(1);
  });

  it("kalender publik hanya menampilkan jadwal terkonfirmasi", async () => {
    const rows = await getPublicSchedules({ courseId });
    const names = rows.map((r) => r.groupName);
    expect(names).toContain("Grup A");
    expect(names).toContain("Grup C");
    expect(names).not.toContain("Grup B"); // masih pending
    expect(names).not.toContain("Grup D");
    for (const r of rows) {
      expect(r).not.toHaveProperty("leaderEmail");
      expect(r).not.toHaveProperty("leaderPhone");
    }
  });

  it("perubahan jadwal memerlukan persetujuan dosen; jadwal lama tetap sampai disetujui", async () => {
    const id = await reqId(codeA);
    const before = await loadRequestBundle(db, id);
    const oldStart = before!.activeSchedule!.startAt.toISOString();
    const req = await studentRequestChange(codeA, tokenA, ip(), { type: "reschedule", reason: "Bentrok dengan lomba kampus", date: d(4), time: "09:00" });
    expect(req.ok).toBe(true);
    const mid = await loadRequestBundle(db, id);
    expect(mid!.activeSchedule!.startAt.toISOString()).toBe(oldStart); // belum berubah
    const change = mid ? (await db.select().from(confirmedSchedules).where(and(eq(confirmedSchedules.requestId, id), eq(confirmedSchedules.isActive, true)))) : [];
    expect(change.length).toBe(1);
    const { getRequestChanges } = await import("../src/lib/services/data");
    const changes = await getRequestChanges(id);
    const pending = changes.find((c) => c.status === "pending")!;
    const res = await resolveChangeRequest(actor(), pending.id, "approve");
    expect(res.ok).toBe(true);
    const after = await loadRequestBundle(db, id);
    expect(after!.activeSchedule!.startAt.toISOString()).toBe(jktToUtc(d(4), "09:00").toISOString());
    const history = await db.select().from(confirmedSchedules).where(eq(confirmedSchedules.requestId, id));
    expect(history.length).toBe(2); // riwayat lama dipertahankan (isActive=false)
    expect(history.filter((h) => h.isActive).length).toBe(1);
  });
});