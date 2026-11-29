import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { academicPeriods, assessmentSessions, courseOfferings, courses, submissionLinks } from "@/db/schema";
import { requireLecturer } from "@/lib/auth";
import { getSessionGroups } from "@/lib/services/data";
import { effectiveBuffer, effectiveDuration } from "@/lib/services/scheduling";
import { SessionDetail, type SessionRow, type GroupRow } from "@/components/sessions-manager";
import { Button } from "@/components/ui";
import { ArrowLeft } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function SessionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireLecturer();
  const rows = await db
    .select({ s: assessmentSessions, o: courseOfferings, c: courses, p: academicPeriods, token: submissionLinks.token })
    .from(assessmentSessions)
    .innerJoin(courseOfferings, eq(assessmentSessions.courseOfferingId, courseOfferings.id))
    .innerJoin(courses, eq(courseOfferings.courseId, courses.id))
    .innerJoin(academicPeriods, eq(courseOfferings.academicPeriodId, academicPeriods.id))
    .leftJoin(submissionLinks, eq(submissionLinks.sessionId, assessmentSessions.id))
    .where(and(eq(assessmentSessions.id, id), eq(assessmentSessions.lecturerId, user.id)))
    .limit(1);
  const r = rows[0];
  if (!r) notFound();
  const { s, o, c, p } = r;
  const groups = await getSessionGroups(id);

  const sessionRow: SessionRow = {
    id: s.id,
    name: s.name,
    description: s.description ?? "",
    offeringId: s.courseOfferingId,
    courseName: c.name,
    courseCode: c.code,
    className: o.className,
    periodLabel: `${p.term === "ganjil" ? "Ganjil" : "Genap"} ${p.yearLabel}`,
    status: s.status,
    token: r.token,
    groupCount: groups.length,
    pendingCount: groups.filter((g) => g.requestStatus === "pending").length,
    maxGroups: s.maxGroups,
    submissionStart: s.submissionStart.toISOString(),
    submissionEnd: s.submissionEnd.toISOString(),
    examStartDate: s.examStartDate,
    examEndDate: s.examEndDate,
    dailyStartTime: s.dailyStartTime,
    dailyEndTime: s.dailyEndTime,
    durationMinutes: s.durationMinutes,
    bufferMinutes: s.bufferMinutes,
    effectiveDuration: effectiveDuration(null, s, o, c),
    effectiveBuffer: effectiveBuffer(s, o),
    location: s.location,
    meetingUrl: s.meetingUrl ?? "",
  };

  const groupRows: GroupRow[] = groups.map((g) => ({
    groupId: g.groupId,
    name: g.name,
    projectTitle: g.projectTitle,
    leaderName: g.leaderName,
    memberCount: g.memberCount,
    durationMinutes: g.durationMinutes,
    requestId: g.requestId,
    requestStatus: g.requestStatus,
    referenceCode: g.referenceCode,
    scheduleId: g.scheduleId,
    scheduleStart: g.scheduleStart?.toISOString() ?? null,
    scheduleEnd: g.scheduleEnd?.toISOString() ?? null,
    scheduleStatus: g.scheduleStatus,
  }));

  return (
    <div>
      <Link href="/dashboard/assessment-sessions" className="mb-4 inline-block">
        <Button variant="ghost" size="sm"><ArrowLeft className="h-3.5 w-3.5" /> Semua Sesi</Button>
      </Link>
      <SessionDetail session={sessionRow} groups={groupRows} />
    </div>
  );
}