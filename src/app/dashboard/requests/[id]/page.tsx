import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { groupMembers } from "@/db/schema";
import { ArrowLeft } from "lucide-react";
import { requireLecturer } from "@/lib/auth";
import { loadRequestBundle, findConflicts, effectiveDuration, effectiveBuffer } from "@/lib/services/scheduling";
import { getRequestChanges, getRequestDecisions } from "@/lib/services/data";
import { RequestDetail, type RequestDetailData } from "@/components/request-detail";
import { Button } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function RequestDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireLecturer();
  const bundle = await loadRequestBundle(db, id);
  if (!bundle || bundle.session.lecturerId !== user.id) notFound();

  const { request, group, session, offering, course } = bundle;
  const duration = effectiveDuration(group, session, offering, course);
  const buffer = effectiveBuffer(session, offering);
  const actionable = ["pending", "revision_requested"].includes(request.status);

  const [members, changes, decisions] = await Promise.all([
    db.select({ nim: groupMembers.nim, name: groupMembers.name, isLeader: groupMembers.isLeader }).from(groupMembers).where(eq(groupMembers.groupId, group.id)),
    getRequestChanges(id),
    getRequestDecisions(id),
  ]);

  const options = await Promise.all(
    bundle.options.map(async (o) => ({
      id: o.id,
      priority: o.priority,
      startAt: o.startAt.toISOString(),
      endAt: o.endAt.toISOString(),
      conflicts: actionable
        ? (await findConflicts(db, session.lecturerId, o.startAt, o.endAt, buffer)).map((c) => ({ type: c.type, title: c.title }))
        : [],
    })),
  );

  const data: RequestDetailData = {
    id: request.id,
    referenceCode: request.referenceCode,
    status: request.status,
    lecturerNote: request.lecturerNote,
    createdAt: request.createdAt.toISOString(),
    proposedStart: request.proposedStartAt?.toISOString() ?? null,
    proposedEnd: request.proposedEndAt?.toISOString() ?? null,
    group: {
      name: group.name,
      projectTitle: group.projectTitle,
      projectDescription: group.projectDescription,
      leaderName: group.leaderName,
      leaderEmail: group.leaderEmail,
      leaderPhone: group.leaderPhone,
    },
    members,
    courseName: course.name,
    sessionName: session.name,
    sessionId: session.id,
    duration,
    buffer,
    examStartDate: session.examStartDate,
    examEndDate: session.examEndDate,
    dailyStartTime: session.dailyStartTime,
    dailyEndTime: session.dailyEndTime,
    options,
    activeSchedule: bundle.activeSchedule
      ? {
          id: bundle.activeSchedule.id,
          startAt: bundle.activeSchedule.startAt.toISOString(),
          endAt: bundle.activeSchedule.endAt.toISOString(),
          status: bundle.activeSchedule.status,
        }
      : null,
    changes: changes.map((c) => ({
      id: c.id,
      type: c.type,
      reason: c.reason,
      status: c.status,
      proposedStart: c.proposedStartAt?.toISOString() ?? null,
      proposedEnd: c.proposedEndAt?.toISOString() ?? null,
      offeredStart: c.offeredStartAt?.toISOString() ?? null,
      offeredEnd: c.offeredEndAt?.toISOString() ?? null,
      lecturerNote: c.lecturerNote,
      createdAt: c.createdAt.toISOString(),
    })),
    decisions: decisions.map((d) => ({
      action: d.action,
      note: d.note,
      actorLabel: d.actorLabel,
      createdAt: d.createdAt.toISOString(),
      startAt: d.startAt?.toISOString() ?? null,
    })),
  };

  return (
    <div>
      <Link href="/dashboard/requests" className="mb-4 inline-block">
        <Button variant="ghost" size="sm"><ArrowLeft className="h-3.5 w-3.5" /> Semua Pengajuan</Button>
      </Link>
      <RequestDetail data={data} />
    </div>
  );
}