import { and, eq, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import { confirmedSchedules, projectGroups, scheduleRequests, assessmentSessions, courses, courseOfferings } from "@/db/schema";
import { retryFailedEmails, sendEmail, buildEmailHtml, appBaseUrl, getSetting } from "@/lib/email";
import { fmtRange } from "@/lib/time";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Dipanggil Vercel Cron (lihat vercel.json). Tugas:
 * 1. Retry email gagal (maks 5 percobaan, idempotent).
 * 2. Kirim pengingat jadwal yang akan dimulai dalam N jam (dedupe per jadwal).
 */
async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "CRON_SECRET belum dikonfigurasi" }, { status: 503 });
  const auth = req.headers.get("authorization");
  if (auth !== `Bearer ${secret}`) return Response.json({ error: "Tidak berwenang" }, { status: 401 });

  const retried = await retryFailedEmails(10);
  const hours = Number(await getSetting("reminder_hours_before", "24"));
  const now = new Date();
  const until = new Date(now.getTime() + hours * 3_600_000);
  const upcoming = await db
    .select({
      s: confirmedSchedules,
      g: projectGroups,
      r: scheduleRequests,
      session: assessmentSessions,
      courseName: courses.name,
    })
    .from(confirmedSchedules)
    .innerJoin(projectGroups, eq(confirmedSchedules.groupId, projectGroups.id))
    .innerJoin(scheduleRequests, eq(confirmedSchedules.requestId, scheduleRequests.id))
    .innerJoin(assessmentSessions, eq(confirmedSchedules.sessionId, assessmentSessions.id))
    .innerJoin(courseOfferings, eq(assessmentSessions.courseOfferingId, courseOfferings.id))
    .innerJoin(courses, eq(courseOfferings.courseId, courses.id))
    .where(
      and(
        eq(confirmedSchedules.isActive, true),
        eq(confirmedSchedules.status, "scheduled"),
        gte(confirmedSchedules.startAt, now),
        lte(confirmedSchedules.startAt, until),
      ),
    )
    .limit(50);

  let reminders = 0;
  for (const u of upcoming) {
    const html = await buildEmailHtml({
      intro: `Pengingat: ujian project kelompok Anda akan dilaksanakan dalam waktu dekat (kurang dari ${hours} jam). Mohon hadir tepat waktu.`,
      statusLabel: "PENGINGAT JADWAL",
      statusColor: "#0f2a52",
      groupName: u.g.name,
      courseName: u.courseName,
      sessionName: u.session.name,
      projectTitle: u.g.projectTitle,
      referenceCode: u.r.referenceCode,
      scheduleText: `${fmtRange(u.s.startAt, u.s.endAt)} · ${u.s.location}`,
      trackingUrl: `${appBaseUrl()}/tracking/${u.r.referenceCode}`,
    });
    const status = await sendEmail({
      recipient: u.g.leaderEmail,
      subject: `[Project Scheduler] Pengingat Ujian — ${u.g.name}`,
      kind: "reminder",
      html,
      requestId: u.r.id,
      dedupeKey: `reminder:${u.s.id}`,
    });
    if (status === "sent") reminders++;
  }
  return Response.json({ ok: true, retried, reminders, checked: upcoming.length });
}

export async function GET(req: Request) {
  return handle(req);
}
export async function POST(req: Request) {
  return handle(req);
}