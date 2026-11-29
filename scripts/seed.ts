/**
 * Seeder development Project Scheduler.
 * Jalankan: npx tsx scripts/seed.ts  (setelah npx drizzle-kit push)
 * Password demo HANYA untuk development — wajib diganti sebelum production.
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { scryptSync, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { pool, db } from "../src/db";
import {
  faculties, studyPrograms, users, academicPeriods, courses, courseOfferings,
  assessmentSessions, submissionLinks, appSettings, scheduleRequests,
} from "../src/db/schema";
import { createSubmission } from "../src/lib/services/submissions";
import { approveRequest, rejectRequest, requestRevision, saveAvailability } from "../src/lib/services/scheduling";
import { hashToken } from "../src/lib/tokens";
import { todayJkt, addDaysInput, jktToUtc } from "../src/lib/time";

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  return `scrypt$${salt}$${scryptSync(password, salt, 64).toString("hex")}`;
}

async function main() {
  // 1. Constraint integritas (idempotent)
  const sqlText = readFileSync(join(__dirname, "constraints.sql"), "utf8");
  await pool.query(sqlText);
  console.log("✓ Constraint database diterapkan (btree_gist exclusion + checks)");

  const existing = await db.select().from(users).where(eq(users.email, "admin@demo.local")).limit(1);
  if (existing.length > 0) {
    console.log("✓ Data demo sudah ada — seeder dilewati.");
    await pool.end();
    return;
  }

  const today = todayJkt();
  const d = (n: number) => addDaysInput(today, n);
  const now = Date.now();

  // 2. Pengaturan & struktur akademik
  await db.insert(appSettings).values([
    { key: "institution_name", value: "Universitas Nusantara Digital" },
    { key: "reminder_hours_before", value: "24" },
  ]).onConflictDoNothing();

  const [fik] = await db.insert(faculties).values({ code: "FIK", name: "Fakultas Ilmu Komputer" }).returning();
  const [inf, si, ti] = await db.insert(studyPrograms).values([
    { facultyId: fik.id, code: "IF", name: "Informatika" },
    { facultyId: fik.id, code: "SI", name: "Sistem Informasi" },
    { facultyId: fik.id, code: "TI", name: "Teknologi Informasi" },
  ]).returning();

  const [admin] = await db.insert(users).values({
    name: "Administrator Sistem", email: "admin@demo.local", passwordHash: hashPassword("Admin123!"), role: "admin",
  }).returning();
  const [dosenA] = await db.insert(users).values({
    name: "Dr. Andi Wijaya, M.Kom.", email: "dosen.a@demo.local", passwordHash: hashPassword("Dosen123!"),
    role: "lecturer", nidn: "0012345601", facultyId: fik.id, studyProgramId: inf.id,
  }).returning();
  const [dosenB] = await db.insert(users).values({
    name: "Dr. Budi Santoso, M.T.", email: "dosen.b@demo.local", passwordHash: hashPassword("Dosen123!"),
    role: "lecturer", nidn: "0012345602", facultyId: fik.id, studyProgramId: si.id,
  }).returning();

  const [period] = await db.insert(academicPeriods).values({
    yearLabel: "2026/2027", term: "ganjil", startDate: d(-30), endDate: d(150), isActive: true,
  }).returning();

  const [pbo, imk, sig, geo] = await db.insert(courses).values([
    { code: "PBO", name: "Pemrograman Berorientasi Objek", studyProgramId: inf.id, credits: 3, defaultDurationMinutes: 20, bufferMinutes: 5 },
    { code: "IMK", name: "Interaksi Manusia dan Komputer", studyProgramId: inf.id, credits: 3, defaultDurationMinutes: 25, bufferMinutes: 5 },
    { code: "SIG", name: "Sistem Informasi Geografis", studyProgramId: si.id, credits: 3, defaultDurationMinutes: 30, bufferMinutes: 10 },
    { code: "GEO", name: "Geoinformatika", studyProgramId: ti.id, credits: 2, defaultDurationMinutes: 20, bufferMinutes: 5 },
  ]).returning();

  const [offPbo, offImk, offSig] = await db.insert(courseOfferings).values([
    { courseId: pbo.id, academicPeriodId: period.id, lecturerId: dosenA.id, className: "A", durationMinutes: 20, bufferMinutes: 5 },
    { courseId: imk.id, academicPeriodId: period.id, lecturerId: dosenA.id, className: "A", durationMinutes: 25, bufferMinutes: 5 },
    { courseId: sig.id, academicPeriodId: period.id, lecturerId: dosenB.id, className: "A", durationMinutes: 30, bufferMinutes: 10 },
    { courseId: geo.id, academicPeriodId: period.id, lecturerId: dosenB.id, className: "A", durationMinutes: 20, bufferMinutes: 5 },
  ]).returning();

  // 3. Sesi ujian
  const subStart = new Date(now - 2 * 86_400_000);
  const subEnd = new Date(now + 7 * 86_400_000);
  const [sPbo] = await db.insert(assessmentSessions).values({
    courseOfferingId: offPbo.id, lecturerId: dosenA.id, name: "Ujian Project Akhir Semester",
    description: "Ujian akhir semester berupa presentasi dan demo aplikasi project kelompok. Setiap kelompok mempresentasikan aplikasi yang dibangun selama satu semester.",
    submissionStart: subStart, submissionEnd: subEnd, examStartDate: d(1), examEndDate: d(14),
    dailyStartTime: "08:00", dailyEndTime: "17:00", maxGroups: 12, location: "Lab. Komputasi 2, Gedung FIK Lt. 3", status: "open",
  }).returning();
  const [sImk] = await db.insert(assessmentSessions).values({
    courseOfferingId: offImk.id, lecturerId: dosenA.id, name: "Presentasi Project Akhir",
    description: "Presentasi prototype antarmuka dan hasil usability testing.",
    submissionStart: subStart, submissionEnd: subEnd, examStartDate: d(2), examEndDate: d(10),
    dailyStartTime: "08:00", dailyEndTime: "16:00", durationMinutes: 30, maxGroups: 10, location: "Ruang Sidang FIK 201", status: "open",
  }).returning();
  const [sSig] = await db.insert(assessmentSessions).values({
    courseOfferingId: offSig.id, lecturerId: dosenB.id, name: "Demo Aplikasi SIG",
    description: "Demo aplikasi sistem informasi geografis berbasis web.",
    submissionStart: subStart, submissionEnd: subEnd, examStartDate: d(1), examEndDate: d(7),
    dailyStartTime: "08:00", dailyEndTime: "16:00", maxGroups: 8, location: "Lab. Geospasial FIK 105", status: "open",
  }).returning();

  await db.insert(submissionLinks).values([
    { sessionId: sPbo.id, token: "demo-pbo-2026" },
    { sessionId: sImk.id, token: "demo-imk-2026" },
    { sessionId: sSig.id, token: "demo-sig-2026" },
  ]);

  // 4. Agenda dosen (sengaja dibuat untuk mendemokan deteksi benturan)
  await saveAvailability({ id: dosenA.id, label: dosenA.name }, { title: "Rapat Fakultas", kind: "rapat", date: d(1), startTime: "09:45", endTime: "11:00", note: "Rapat rutin senat fakultas" });
  await saveAvailability({ id: dosenA.id, label: dosenA.name }, { title: "Mengajar PBO Kelas B", kind: "mengajar", date: d(2), startTime: "13:00", endTime: "14:40", note: "" });
  await saveAvailability({ id: dosenB.id, label: dosenB.name }, { title: "Seminar Nasional Geospasial", kind: "seminar", date: d(3), startTime: "10:00", endTime: "12:00", note: "" });

  // 5. Pengajuan kelompok (menggunakan service yang sama dengan UI)
  const mk = (n: number, group: string, title: string, leader: string, nim: string, members: { nim: string; name: string }[], options: { date: string; time: string }[]) =>
    createSubmission(`demo-${n === 1 || n === 2 || n === 3 || n === 4 || n === 5 ? "pbo" : "pbo"}-2026`, {
      groupName: group, projectTitle: title, projectDescription: "Project demo untuk pengujian sistem.",
      leaderName: leader, leaderNim: nim, leaderEmail: `${leader.split(" ")[0].toLowerCase()}@student.demo.local`, leaderPhone: "081234567890",
      members, options,
    }, `seed-${n}`);

  const k1 = await mk(1, "Kelompok 1", "Sistem Perpustakaan Digital Berbasis OOP", "Ahmad Fauzi", "2026110001", [
    { nim: "2026110002", name: "Siti Rahma" }, { nim: "2026110003", name: "Joko Prasetyo" },
  ], [{ date: d(1), time: "09:00" }]);
  const k2 = await mk(2, "Kelompok 2", "Aplikasi Manajemen Tugas Kuliah", "Binti Salma", "2026110004", [
    { nim: "2026110005", name: "Rudi Hartono" },
  ], [{ date: d(1), time: "09:20" }, { date: d(1), time: "11:15" }, { date: d(2), time: "13:00" }]);
  const k3 = await mk(3, "Kelompok 3", "Game Edukasi Algoritma Sorting", "Candra Kirana", "2026110006", [
    { nim: "2026110007", name: "Maya Anggraini" }, { nim: "2026110008", name: "Deni Saputra" },
  ], [{ date: d(2), time: "09:00" }, { date: d(2), time: "09:30" }]);
  const k4 = await mk(4, "Kelompok 4", "Sistem Kasir UMKM Desktop", "Dewi Lestari", "2026110009", [
    { nim: "2026110010", name: "Fajar Nugroho" },
  ], [{ date: d(3), time: "09:00" }]);
  const k5 = await mk(5, "Kelompok 5", "Chatbot Layanan Akademik", "Eko Wahyudi", "2026110011", [], [{ date: d(3), time: "10:00" }]);

  const imk1 = await createSubmission("demo-imk-2026", {
    groupName: "Kelompok 1", projectTitle: "Redesign Aplikasi KRS Mahasiswa", projectDescription: "Evaluasi heuristik dan prototype Figma.",
    leaderName: "Gita Puspita", leaderNim: "2026120001", leaderEmail: "gita@student.demo.local", leaderPhone: "",
    members: [{ nim: "2026120002", name: "Hendra Wijaya" }], options: [{ date: d(3), time: "10:00" }],
  }, "seed-imk-1");

  const sig1 = await createSubmission("demo-sig-2026", {
    groupName: "Kelompok 1", projectTitle: "WebGIS Persebaran Fasilitas Kesehatan", projectDescription: "Leaflet + PostGIS.",
    leaderName: "Irfan Maulana", leaderNim: "2026130001", leaderEmail: "irfan@student.demo.local", leaderPhone: "",
    members: [{ nim: "2026130002", name: "Rina Kurnia" }], options: [{ date: d(2), time: "09:00" }],
  }, "seed-sig-1");
  const sig2 = await createSubmission("demo-sig-2026", {
    groupName: "Kelompok 2", projectTitle: "Pemetaan Zona Rawan Banjir Kota", projectDescription: "Analisis spasial multi-kriteria.",
    leaderName: "Jihan Aulia", leaderNim: "2026130003", leaderEmail: "jihan@student.demo.local", leaderPhone: "",
    members: [], options: [{ date: d(3), time: "09:00" }],
  }, "seed-sig-2");

  for (const r of [k1, k2, k3, k4, k5, imk1, sig1, sig2]) {
    if (!r.ok) throw new Error(`Seed pengajuan gagal: ${r.error}`);
  }

  const reqByCode = async (code: string) => (await db.select().from(scheduleRequests).where(eq(scheduleRequests.referenceCode, code)).limit(1))[0];

  // 6. Keputusan dosen
  const r1 = await reqByCode(k1.ok ? k1.data!.referenceCode : "");
  await approveRequest({ actor: { id: dosenA.id, label: dosenA.name }, requestId: r1.id, startAt: jktToUtc(d(1), "09:00"), source: "option", decision: "approve" });
  const rs1 = await reqByCode(sig1.ok ? sig1.data!.referenceCode : "");
  await approveRequest({ actor: { id: dosenB.id, label: dosenB.name }, requestId: rs1.id, startAt: jktToUtc(d(2), "09:00"), source: "option", decision: "approve" });
  const r4 = await reqByCode(k4.ok ? k4.data!.referenceCode : "");
  await requestRevision({ id: dosenA.id, label: dosenA.name }, r4.id, "Mohon pilih waktu pagi sebelum pukul 10.00, sesi siang sudah dialokasikan untuk kelas lain.");
  const r5 = await reqByCode(k5.ok ? k5.data!.referenceCode : "");
  await rejectRequest({ id: dosenA.id, label: dosenA.name }, r5.id, "Judul project di luar cakupan mata kuliah PBO. Konsultasikan ulang dengan dosen pembimbing.");

  // 7. Token pelacakan deterministik untuk demo Kelompok 2 (pending, 1 alternatif bebas konflik)
  const r2 = await reqByCode(k2.ok ? k2.data!.referenceCode : "");
  await db.update(scheduleRequests).set({ referenceCode: "PS-DEMO02", trackingTokenHash: hashToken("demo-token-kelompok-2") }).where(eq(scheduleRequests.id, r2.id));

  // 8. Sesi SIG ditutup (pengajuan sudah masuk sebelumnya)
  await db.update(assessmentSessions).set({ status: "closed", submissionEnd: new Date(now - 86_400_000) }).where(eq(assessmentSessions.id, sSig.id));

  console.log("\n=== SEED PROJECT SCHEDULER SELESAI ===");
  console.log("Akun demo (WAJIB diganti sebelum production):");
  console.log("  Admin  : admin@demo.local / Admin123!");
  console.log("  Dosen A: dosen.a@demo.local / Dosen123!");
  console.log("  Dosen B: dosen.b@demo.local / Dosen123!");
  console.log("Tautan pengajuan demo:");
  console.log("  /submit/demo-pbo-2026  (PBO — open, 5 kelompok: approved/pending/revisi/ditolak)");
  console.log("  /submit/demo-imk-2026  (IMK — open)");
  console.log("  /submit/demo-sig-2026  (SIG — closed)");
  console.log("Pelacakan demo: /tracking/PS-DEMO02?t=demo-token-kelompok-2");
  console.log("Token pelacakan kelompok lain (dari seed):");
  for (const r of [k1, k3, k4, k5, imk1, sig1, sig2]) {
    if (r.ok) console.log(`  /tracking/${r.data!.referenceCode}?t=${r.data!.trackingToken}`);
  }
  await pool.end();
}

main().catch(async (e) => {
  console.error("Seed gagal:", e);
  await pool.end();
  process.exit(1);
});