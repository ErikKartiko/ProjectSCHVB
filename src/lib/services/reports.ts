import { and, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  academicPeriods,
  assessmentSessions,
  confirmedSchedules,
  courseOfferings,
  courses,
  faculties,
  projectGroups,
  scheduleRequests,
  studyPrograms,
  users,
} from "@/db/schema";

export type ReportType = "confirmed" | "pending" | "rejected" | "completed" | "unscheduled";

export const reportTypeLabel: Record<ReportType, string> = {
  confirmed: "Jadwal Terkonfirmasi",
  pending: "Pengajuan Pending",
  rejected: "Pengajuan Ditolak",
  completed: "Jadwal Selesai",
  unscheduled: "Kelompok Belum Terjadwal",
};

export interface ReportFilters {
  type: ReportType;
  from?: string;
  to?: string;
  facultyId?: string;
  programId?: string;
  courseId?: string;
  lecturerId?: string;
  periodId?: string;
}

export interface ReportRow {
  referenceCode: string;
  groupName: string;
  projectTitle: string;
  courseCode: string;
  courseName: string;
  lecturerName: string;
  facultyName: string;
  programName: string;
  periodLabel: string;
  scheduleText: string;
  durationText: string;
  location: string;
  status: string;
}

const optionsAgg = sql<string>`coalesce((
  select string_agg('Alt ' || so.priority || ': ' || to_char(so.start_at AT TIME ZONE 'Asia/Jakarta', 'DD/MM/YYYY HH24:MI'), '; ' order by so.priority)
  from schedule_options so where so.request_id = ${scheduleRequests.id}
), '-')`;

export async function getReportRows(scopeLecturerId: string | null, f: ReportFilters): Promise<ReportRow[]> {
  const base = db
    .select({
      referenceCode: scheduleRequests.referenceCode,
      groupName: projectGroups.name,
      projectTitle: projectGroups.projectTitle,
      courseCode: courses.code,
      courseName: courses.name,
      lecturerName: users.name,
      facultyName: faculties.name,
      programName: studyPrograms.name,
      periodLabel: sql<string>`${academicPeriods.term} || ' ' || ${academicPeriods.yearLabel}`,
      scheduleStart: confirmedSchedules.startAt,
      scheduleEnd: confirmedSchedules.endAt,
      durationMinutes: confirmedSchedules.durationMinutes,
      location: sql<string>`coalesce(${confirmedSchedules.location}, ${assessmentSessions.location})`,
      requestStatus: scheduleRequests.status,
      scheduleStatus: confirmedSchedules.status,
      optionsText: optionsAgg,
    })
    .from(scheduleRequests)
    .innerJoin(projectGroups, eq(scheduleRequests.groupId, projectGroups.id))
    .innerJoin(assessmentSessions, eq(scheduleRequests.sessionId, assessmentSessions.id))
    .innerJoin(courseOfferings, eq(assessmentSessions.courseOfferingId, courseOfferings.id))
    .innerJoin(courses, eq(courseOfferings.courseId, courses.id))
    .innerJoin(studyPrograms, eq(courses.studyProgramId, studyPrograms.id))
    .innerJoin(faculties, eq(studyPrograms.facultyId, faculties.id))
    .innerJoin(academicPeriods, eq(courseOfferings.academicPeriodId, academicPeriods.id))
    .innerJoin(users, eq(assessmentSessions.lecturerId, users.id))
    .leftJoin(confirmedSchedules, and(eq(confirmedSchedules.requestId, scheduleRequests.id), eq(confirmedSchedules.isActive, true)))
    .$dynamic();

  const conds = [];
  if (scopeLecturerId) conds.push(eq(assessmentSessions.lecturerId, scopeLecturerId));
  if (f.facultyId) conds.push(eq(faculties.id, f.facultyId));
  if (f.programId) conds.push(eq(studyPrograms.id, f.programId));
  if (f.courseId) conds.push(eq(courses.id, f.courseId));
  if (f.lecturerId && !scopeLecturerId) conds.push(eq(assessmentSessions.lecturerId, f.lecturerId));
  if (f.periodId) conds.push(eq(academicPeriods.id, f.periodId));

  if (f.type === "confirmed") conds.push(eq(confirmedSchedules.status, "scheduled"), eq(confirmedSchedules.isActive, true));
  if (f.type === "completed") conds.push(eq(confirmedSchedules.status, "completed"));
  if (f.type === "pending") conds.push(inArray(scheduleRequests.status, ["pending", "revision_requested"]));
  if (f.type === "rejected") conds.push(eq(scheduleRequests.status, "rejected"));
  if (f.type === "unscheduled") conds.push(isNull(confirmedSchedules.id), inArray(scheduleRequests.status, ["pending", "revision_requested", "rejected"]));

  if (f.from) {
    const d = new Date(`${f.from}T00:00:00+07:00`);
    conds.push(f.type === "confirmed" || f.type === "completed" ? gte(confirmedSchedules.startAt, d) : gte(scheduleRequests.createdAt, d));
  }
  if (f.to) {
    const d = new Date(`${f.to}T23:59:59+07:00`);
    conds.push(f.type === "confirmed" || f.type === "completed" ? lte(confirmedSchedules.startAt, d) : lte(scheduleRequests.createdAt, d));
  }

  const rows = await base.where(conds.length ? and(...conds) : undefined).orderBy(projectGroups.name).limit(2000);

  const fmt = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return rows.map((r) => ({
    referenceCode: r.referenceCode,
    groupName: r.groupName,
    projectTitle: r.projectTitle,
    courseCode: r.courseCode,
    courseName: r.courseName,
    lecturerName: r.lecturerName,
    facultyName: r.facultyName,
    programName: r.programName,
    periodLabel: r.periodLabel.charAt(0).toUpperCase() + r.periodLabel.slice(1),
    scheduleText: r.scheduleStart && r.scheduleEnd ? `${fmt.format(r.scheduleStart)} – ${fmt.format(r.scheduleEnd)} WIB` : r.optionsText,
    durationText: r.durationMinutes ? `${r.durationMinutes} mnt` : "-",
    location: r.location,
    status: r.scheduleStatus ?? r.requestStatus,
  }));
}

export const reportColumns: { key: keyof ReportRow; label: string }[] = [
  { key: "referenceCode", label: "Referensi" },
  { key: "groupName", label: "Kelompok" },
  { key: "projectTitle", label: "Judul Project" },
  { key: "courseName", label: "Mata Kuliah" },
  { key: "lecturerName", label: "Dosen" },
  { key: "facultyName", label: "Fakultas" },
  { key: "programName", label: "Prodi" },
  { key: "periodLabel", label: "Semester" },
  { key: "scheduleText", label: "Waktu / Alternatif" },
  { key: "durationText", label: "Durasi" },
  { key: "location", label: "Lokasi" },
  { key: "status", label: "Status" },
];