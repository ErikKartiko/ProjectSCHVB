import { and, eq, gte, ilike, inArray, lte, ne, or, sql, desc, asc } from "drizzle-orm";
import { db } from "@/db";
import {
  academicPeriods,
  activityLogs,
  assessmentSessions,
  confirmedSchedules,
  courseOfferings,
  courses,
  emailLogs,
  faculties,
  groupMembers,
  lecturerAvailability,
  notifications,
  projectGroups,
  scheduleChangeRequests,
  scheduleDecisions,
  scheduleRequests,
  studyPrograms,
  submissionLinks,
  users,
} from "@/db/schema";
import { fcLocal } from "@/lib/time";

export interface PublicSchedule {
  id: string;
  startAt: Date;
  endAt: Date;
  groupName: string;
  projectTitle: string;
  courseName: string;
  courseCode: string;
  programName: string;
  facultyName: string;
  facultyId: string;
  programId: string;
  courseId: string;
  lecturerId: string;
  lecturerName: string;
  location: string;
  status: string;
  sessionName: string;
  durationMinutes: number;
}

const publicJoin = db
  .select({
    id: confirmedSchedules.id,
    startAt: confirmedSchedules.startAt,
    endAt: confirmedSchedules.endAt,
    groupName: projectGroups.name,
    projectTitle: projectGroups.projectTitle,
    courseName: courses.name,
    courseCode: courses.code,
    programName: studyPrograms.name,
    facultyName: faculties.name,
    facultyId: faculties.id,
    programId: studyPrograms.id,
    courseId: courses.id,
    lecturerId: users.id,
    lecturerName: users.name,
    location: confirmedSchedules.location,
    status: confirmedSchedules.status,
    sessionName: assessmentSessions.name,
    durationMinutes: confirmedSchedules.durationMinutes,
  })
  .from(confirmedSchedules)
  .innerJoin(projectGroups, eq(confirmedSchedules.groupId, projectGroups.id))
  .innerJoin(assessmentSessions, eq(confirmedSchedules.sessionId, assessmentSessions.id))
  .innerJoin(courseOfferings, eq(assessmentSessions.courseOfferingId, courseOfferings.id))
  .innerJoin(courses, eq(courseOfferings.courseId, courses.id))
  .innerJoin(studyPrograms, eq(courses.studyProgramId, studyPrograms.id))
  .innerJoin(faculties, eq(studyPrograms.facultyId, faculties.id))
  .innerJoin(users, eq(confirmedSchedules.lecturerId, users.id))
  .$dynamic();

export interface PublicFilters {
  from?: string;
  to?: string;
  facultyId?: string;
  programId?: string;
  courseId?: string;
  lecturerId?: string;
  q?: string;
}

/** HANYA jadwal terkonfirmasi/selesai; tanpa data pribadi mahasiswa. */
export async function getPublicSchedules(f: PublicFilters): Promise<PublicSchedule[]> {
  const conds = [eq(confirmedSchedules.isActive, true), inArray(confirmedSchedules.status, ["scheduled", "completed"])];
  if (f.from) conds.push(gte(confirmedSchedules.endAt, new Date(f.from)));
  if (f.to) conds.push(lte(confirmedSchedules.startAt, new Date(f.to)));
  if (f.facultyId) conds.push(eq(faculties.id, f.facultyId));
  if (f.programId) conds.push(eq(studyPrograms.id, f.programId));
  if (f.courseId) conds.push(eq(courses.id, f.courseId));
  if (f.lecturerId) conds.push(eq(users.id, f.lecturerId));
  if (f.q) {
    const q = `%${f.q}%`;
    conds.push(or(ilike(projectGroups.name, q), ilike(projectGroups.projectTitle, q))!);
  }
  return publicJoin.where(and(...conds)).orderBy(asc(confirmedSchedules.startAt)).limit(500);
}

export async function getPublicScheduleById(id: string): Promise<PublicSchedule | null> {
  const rows = await publicJoin
    .where(and(eq(confirmedSchedules.id, id), eq(confirmedSchedules.isActive, true), inArray(confirmedSchedules.status, ["scheduled", "completed"])))
    .limit(1);
  return rows[0] ?? null;
}

export async function getFilterOptions() {
  const [f, p, c, l] = await Promise.all([
    db.select({ id: faculties.id, name: faculties.name }).from(faculties).orderBy(faculties.name),
    db.select({ id: studyPrograms.id, name: studyPrograms.name, facultyId: studyPrograms.facultyId }).from(studyPrograms).orderBy(studyPrograms.name),
    db.select({ id: courses.id, name: courses.name, code: courses.code, programId: courses.studyProgramId }).from(courses).orderBy(courses.name),
    db.select({ id: users.id, name: users.name }).from(users).where(eq(users.role, "lecturer")).orderBy(users.name),
  ]);
  return { faculties: f, programs: p, courses: c, lecturers: l };
}

export async function getLecturerEvents(lecturerId: string, from: Date, to: Date) {
  const exams = await db
    .select({
      id: confirmedSchedules.id,
      startAt: confirmedSchedules.startAt,
      endAt: confirmedSchedules.endAt,
      status: confirmedSchedules.status,
      groupName: projectGroups.name,
      courseName: courses.name,
      location: confirmedSchedules.location,
      bufferMinutes: confirmedSchedules.bufferMinutes,
    })
    .from(confirmedSchedules)
    .innerJoin(projectGroups, eq(confirmedSchedules.groupId, projectGroups.id))
    .innerJoin(assessmentSessions, eq(confirmedSchedules.sessionId, assessmentSessions.id))
    .innerJoin(courseOfferings, eq(assessmentSessions.courseOfferingId, courseOfferings.id))
    .innerJoin(courses, eq(courseOfferings.courseId, courses.id))
    .where(
      and(
        eq(confirmedSchedules.lecturerId, lecturerId),
        eq(confirmedSchedules.isActive, true),
        ne(confirmedSchedules.status, "cancelled"),
        gte(confirmedSchedules.endAt, from),
        lte(confirmedSchedules.startAt, to),
      ),
    );
  const agendas = await db
    .select()
    .from(lecturerAvailability)
    .where(and(eq(lecturerAvailability.lecturerId, lecturerId), gte(lecturerAvailability.endAt, from), lte(lecturerAvailability.startAt, to)));
  return [
    ...exams.map((e) => ({
      id: `exam-${e.id}`,
      title: `${e.groupName} — ${e.courseName}`,
      start: fcLocal(e.startAt),
      end: fcLocal(e.endAt),
      color: e.status === "completed" ? "#64748b" : "#2563eb",
      kind: "exam" as const,
      detail: `${e.location} · buffer ${e.bufferMinutes} mnt`,
    })),
    ...agendas.map((a) => ({
      id: `agenda-${a.id}`,
      title: a.title,
      start: fcLocal(a.startAt),
      end: fcLocal(a.endAt),
      color: "#dc2626",
      kind: "agenda" as const,
      detail: a.note ?? "",
    })),
  ];
}

export async function getLecturerDashboard(userId: string) {
  const count = async (q: Promise<{ n: number }[]>) => (await q)[0]?.n ?? 0;
  const [nOfferings, nSessions, nGroups, nPending, nApproved, nCompleted] = await Promise.all([
    count(db.select({ n: sql<number>`count(*)::int` }).from(courseOfferings).where(and(eq(courseOfferings.lecturerId, userId), eq(courseOfferings.isActive, true)))),
    count(db.select({ n: sql<number>`count(*)::int` }).from(assessmentSessions).where(and(eq(assessmentSessions.lecturerId, userId), eq(assessmentSessions.status, "open")))),
    count(db.select({ n: sql<number>`count(*)::int` }).from(projectGroups).innerJoin(assessmentSessions, eq(projectGroups.sessionId, assessmentSessions.id)).where(eq(assessmentSessions.lecturerId, userId))),
    count(db.select({ n: sql<number>`count(*)::int` }).from(scheduleRequests).innerJoin(assessmentSessions, eq(scheduleRequests.sessionId, assessmentSessions.id)).where(and(eq(assessmentSessions.lecturerId, userId), eq(scheduleRequests.status, "pending")))),
    count(db.select({ n: sql<number>`count(*)::int` }).from(confirmedSchedules).where(and(eq(confirmedSchedules.lecturerId, userId), eq(confirmedSchedules.isActive, true), eq(confirmedSchedules.status, "scheduled")))),
    count(db.select({ n: sql<number>`count(*)::int` }).from(confirmedSchedules).where(and(eq(confirmedSchedules.lecturerId, userId), eq(confirmedSchedules.status, "completed")))),
  ]);
  const recent = await db
    .select({
      id: scheduleRequests.id,
      groupName: projectGroups.name,
      projectTitle: projectGroups.projectTitle,
      courseName: courses.name,
      status: scheduleRequests.status,
      createdAt: scheduleRequests.createdAt,
    })
    .from(scheduleRequests)
    .innerJoin(projectGroups, eq(scheduleRequests.groupId, projectGroups.id))
    .innerJoin(assessmentSessions, eq(scheduleRequests.sessionId, assessmentSessions.id))
    .innerJoin(courseOfferings, eq(assessmentSessions.courseOfferingId, courseOfferings.id))
    .innerJoin(courses, eq(courseOfferings.courseId, courses.id))
    .where(eq(assessmentSessions.lecturerId, userId))
    .orderBy(desc(scheduleRequests.createdAt))
    .limit(6);
  const upcoming = await db
    .select({
      id: confirmedSchedules.id,
      startAt: confirmedSchedules.startAt,
      endAt: confirmedSchedules.endAt,
      groupName: projectGroups.name,
      courseName: courses.name,
      location: confirmedSchedules.location,
    })
    .from(confirmedSchedules)
    .innerJoin(projectGroups, eq(confirmedSchedules.groupId, projectGroups.id))
    .innerJoin(assessmentSessions, eq(confirmedSchedules.sessionId, assessmentSessions.id))
    .innerJoin(courseOfferings, eq(assessmentSessions.courseOfferingId, courseOfferings.id))
    .innerJoin(courses, eq(courseOfferings.courseId, courses.id))
    .where(and(eq(confirmedSchedules.lecturerId, userId), eq(confirmedSchedules.isActive, true), eq(confirmedSchedules.status, "scheduled"), gte(confirmedSchedules.startAt, new Date())))
    .orderBy(asc(confirmedSchedules.startAt))
    .limit(6);
  const notifs = await db.select().from(notifications).where(eq(notifications.userId, userId)).orderBy(desc(notifications.createdAt)).limit(8);
  const statusDist = await db
    .select({ status: scheduleRequests.status, n: sql<number>`count(*)::int` })
    .from(scheduleRequests)
    .innerJoin(assessmentSessions, eq(scheduleRequests.sessionId, assessmentSessions.id))
    .where(eq(assessmentSessions.lecturerId, userId))
    .groupBy(scheduleRequests.status);
  return { stats: { nOfferings, nSessions, nGroups, nPending, nApproved, nCompleted }, recent, upcoming, notifs, statusDist };
}

export async function getAdminDashboard() {
  const count = async (q: Promise<{ n: number }[]>) => (await q)[0]?.n ?? 0;
  const [nFac, nProg, nLect, nCourses, nSessions, nGroups, nConfirmed, nCompleted, nPending] = await Promise.all([
    count(db.select({ n: sql<number>`count(*)::int` }).from(faculties)),
    count(db.select({ n: sql<number>`count(*)::int` }).from(studyPrograms)),
    count(db.select({ n: sql<number>`count(*)::int` }).from(users).where(eq(users.role, "lecturer"))),
    count(db.select({ n: sql<number>`count(*)::int` }).from(courses)),
    count(db.select({ n: sql<number>`count(*)::int` }).from(assessmentSessions)),
    count(db.select({ n: sql<number>`count(*)::int` }).from(projectGroups)),
    count(db.select({ n: sql<number>`count(*)::int` }).from(confirmedSchedules).where(and(eq(confirmedSchedules.isActive, true), eq(confirmedSchedules.status, "scheduled")))),
    count(db.select({ n: sql<number>`count(*)::int` }).from(confirmedSchedules).where(eq(confirmedSchedules.status, "completed"))),
    count(db.select({ n: sql<number>`count(*)::int` }).from(scheduleRequests).where(eq(scheduleRequests.status, "pending"))),
  ]);
  const perFaculty = await db
    .select({ label: faculties.name, n: sql<number>`count(${confirmedSchedules.id})::int` })
    .from(faculties)
    .leftJoin(studyPrograms, eq(studyPrograms.facultyId, faculties.id))
    .leftJoin(courses, eq(courses.studyProgramId, studyPrograms.id))
    .leftJoin(courseOfferings, eq(courseOfferings.courseId, courses.id))
    .leftJoin(assessmentSessions, eq(assessmentSessions.courseOfferingId, courseOfferings.id))
    .leftJoin(confirmedSchedules, and(eq(confirmedSchedules.sessionId, assessmentSessions.id), eq(confirmedSchedules.isActive, true)))
    .groupBy(faculties.id, faculties.name);
  const activitySeries = await db
    .select({ day: sql<string>`to_char(date_trunc('day', ${activityLogs.createdAt} AT TIME ZONE 'Asia/Jakarta'), 'DD/MM')`, n: sql<number>`count(*)::int` })
    .from(activityLogs)
    .where(gte(activityLogs.createdAt, new Date(Date.now() - 13 * 86_400_000)))
    .groupBy(sql`date_trunc('day', ${activityLogs.createdAt} AT TIME ZONE 'Asia/Jakarta')`)
    .orderBy(sql`date_trunc('day', ${activityLogs.createdAt} AT TIME ZONE 'Asia/Jakarta')`);
  const emailSummary = await db.select({ status: emailLogs.status, n: sql<number>`count(*)::int` }).from(emailLogs).groupBy(emailLogs.status);
  const recentActivity = await db.select().from(activityLogs).orderBy(desc(activityLogs.createdAt)).limit(10);
  return { stats: { nFac, nProg, nLect, nCourses, nSessions, nGroups, nConfirmed, nCompleted, nPending }, perFaculty, activitySeries, emailSummary, recentActivity };
}

export async function getRequestsList(lecturerId: string, status?: string, sessionId?: string) {
  const conds = [eq(assessmentSessions.lecturerId, lecturerId)];
  if (status && status !== "all") conds.push(eq(scheduleRequests.status, status as typeof scheduleRequests.status.enumValues[number]));
  if (sessionId) conds.push(eq(scheduleRequests.sessionId, sessionId));
  return db
    .select({
      id: scheduleRequests.id,
      referenceCode: scheduleRequests.referenceCode,
      groupName: projectGroups.name,
      projectTitle: projectGroups.projectTitle,
      leaderName: projectGroups.leaderName,
      courseName: courses.name,
      sessionName: assessmentSessions.name,
      sessionId: assessmentSessions.id,
      status: scheduleRequests.status,
      createdAt: scheduleRequests.createdAt,
      memberCount: sql<number>`(select count(*)::int from group_members gm where gm.group_id = ${projectGroups.id})`,
    })
    .from(scheduleRequests)
    .innerJoin(projectGroups, eq(scheduleRequests.groupId, projectGroups.id))
    .innerJoin(assessmentSessions, eq(scheduleRequests.sessionId, assessmentSessions.id))
    .innerJoin(courseOfferings, eq(assessmentSessions.courseOfferingId, courseOfferings.id))
    .innerJoin(courses, eq(courseOfferings.courseId, courses.id))
    .where(and(...conds))
    .orderBy(desc(scheduleRequests.createdAt))
    .limit(200);
}

export async function getLecturerSessions(lecturerId: string) {
  return db
    .select({
      s: assessmentSessions,
      courseName: courses.name,
      courseCode: courses.code,
      className: courseOfferings.className,
      periodLabel: sql<string>`${academicPeriods.term} || ' ' || ${academicPeriods.yearLabel}`,
      offeringDuration: courseOfferings.durationMinutes,
      offeringBuffer: courseOfferings.bufferMinutes,
      courseDuration: courses.defaultDurationMinutes,
      token: submissionLinks.token,
      groupCount: sql<number>`(select count(*)::int from project_groups pg where pg.session_id = ${assessmentSessions.id})`,
      pendingCount: sql<number>`(select count(*)::int from schedule_requests sr where sr.session_id = ${assessmentSessions.id} and sr.status = 'pending')`,
    })
    .from(assessmentSessions)
    .innerJoin(courseOfferings, eq(assessmentSessions.courseOfferingId, courseOfferings.id))
    .innerJoin(courses, eq(courseOfferings.courseId, courses.id))
    .innerJoin(academicPeriods, eq(courseOfferings.academicPeriodId, academicPeriods.id))
    .leftJoin(submissionLinks, eq(submissionLinks.sessionId, assessmentSessions.id))
    .where(eq(assessmentSessions.lecturerId, lecturerId))
    .orderBy(desc(assessmentSessions.createdAt));
}

export async function getLecturerOfferings(lecturerId: string) {
  return db
    .select({ o: courseOfferings, courseName: courses.name, courseCode: courses.code, periodLabel: sql<string>`${academicPeriods.term} || ' ' || ${academicPeriods.yearLabel}` })
    .from(courseOfferings)
    .innerJoin(courses, eq(courseOfferings.courseId, courses.id))
    .innerJoin(academicPeriods, eq(courseOfferings.academicPeriodId, academicPeriods.id))
    .where(eq(courseOfferings.lecturerId, lecturerId))
    .orderBy(desc(courseOfferings.createdAt));
}

export async function getSessionGroups(sessionId: string) {
  return db
    .select({
      groupId: projectGroups.id,
      name: projectGroups.name,
      projectTitle: projectGroups.projectTitle,
      leaderName: projectGroups.leaderName,
      durationMinutes: projectGroups.durationMinutes,
      requestId: scheduleRequests.id,
      requestStatus: scheduleRequests.status,
      referenceCode: scheduleRequests.referenceCode,
      scheduleStart: confirmedSchedules.startAt,
      scheduleEnd: confirmedSchedules.endAt,
      scheduleId: confirmedSchedules.id,
      scheduleStatus: confirmedSchedules.status,
      memberCount: sql<number>`(select count(*)::int from group_members gm where gm.group_id = ${projectGroups.id})`,
    })
    .from(projectGroups)
    .leftJoin(scheduleRequests, eq(scheduleRequests.groupId, projectGroups.id))
    .leftJoin(confirmedSchedules, and(eq(confirmedSchedules.requestId, scheduleRequests.id), eq(confirmedSchedules.isActive, true)))
    .where(eq(projectGroups.sessionId, sessionId))
    .orderBy(projectGroups.createdAt);
}

export async function getRequestChanges(requestId: string) {
  return db.select().from(scheduleChangeRequests).where(eq(scheduleChangeRequests.requestId, requestId)).orderBy(desc(scheduleChangeRequests.createdAt));
}

export async function getRequestDecisions(requestId: string) {
  return db
    .select()
    .from(scheduleDecisions)
    .where(eq(scheduleDecisions.requestId, requestId))
    .orderBy(desc(scheduleDecisions.createdAt))
    .limit(50);
}

export async function getEmailLogs(status?: string) {
  const conds = status && status !== "all" ? [eq(emailLogs.status, status as typeof emailLogs.status.enumValues[number])] : [];
  return db.select().from(emailLogs).where(conds.length ? and(...conds) : undefined).orderBy(desc(emailLogs.createdAt)).limit(200);
}

export async function getActivityLogs() {
  return db.select().from(activityLogs).orderBy(desc(activityLogs.createdAt)).limit(150);
}

export async function getAvailabilityList(lecturerId: string) {
  return db.select().from(lecturerAvailability).where(eq(lecturerAvailability.lecturerId, lecturerId)).orderBy(asc(lecturerAvailability.startAt)).limit(200);
}

export async function getAdminMasterOptions() {
  const [f, p, c, l, per] = await Promise.all([
    db.select().from(faculties).orderBy(faculties.name),
    db.select().from(studyPrograms).orderBy(studyPrograms.name),
    db.select().from(courses).orderBy(courses.name),
    db.select({ id: users.id, name: users.name, email: users.email, isActive: users.isActive }).from(users).where(eq(users.role, "lecturer")).orderBy(users.name),
    db.select().from(academicPeriods).orderBy(desc(academicPeriods.yearLabel)),
  ]);
  return { faculties: f, programs: p, courses: c, lecturers: l, periods: per };
}

export { ne };