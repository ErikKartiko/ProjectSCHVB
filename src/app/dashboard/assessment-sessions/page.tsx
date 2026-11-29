import { requireLecturer } from "@/lib/auth";
import { getLecturerSessions, getLecturerOfferings } from "@/lib/services/data";
import { effectiveDuration, effectiveBuffer } from "@/lib/services/scheduling";
import { SessionsManager, type SessionRow } from "@/components/sessions-manager";

export const dynamic = "force-dynamic";

export default async function SessionsPage() {
  const user = await requireLecturer();
  const [sessions, offerings] = await Promise.all([getLecturerSessions(user.id), getLecturerOfferings(user.id)]);

  const rows: SessionRow[] = sessions.map((r) => ({
    id: r.s.id,
    name: r.s.name,
    description: r.s.description ?? "",
    offeringId: r.s.courseOfferingId,
    courseName: r.courseName,
    courseCode: r.courseCode,
    className: r.className,
    periodLabel: r.periodLabel.charAt(0).toUpperCase() + r.periodLabel.slice(1),
    status: r.s.status,
    token: r.token,
    groupCount: r.groupCount,
    pendingCount: r.pendingCount,
    maxGroups: r.s.maxGroups,
    submissionStart: r.s.submissionStart.toISOString(),
    submissionEnd: r.s.submissionEnd.toISOString(),
    examStartDate: r.s.examStartDate,
    examEndDate: r.s.examEndDate,
    dailyStartTime: r.s.dailyStartTime,
    dailyEndTime: r.s.dailyEndTime,
    durationMinutes: r.s.durationMinutes,
    bufferMinutes: r.s.bufferMinutes,
    effectiveDuration: effectiveDuration(null, r.s, { durationMinutes: r.offeringDuration }, { defaultDurationMinutes: r.courseDuration }),
    effectiveBuffer: effectiveBuffer(r.s, { bufferMinutes: r.offeringBuffer }),
    location: r.s.location,
    meetingUrl: r.s.meetingUrl ?? "",
  }));

  const offeringOptions = offerings
    .filter((o) => o.o.isActive)
    .map((o) => ({ id: o.o.id, label: `${o.courseCode} — ${o.courseName} (Kelas ${o.o.className}, ${o.periodLabel})` }));

  return <SessionsManager offerings={offeringOptions} sessions={rows} />;
}