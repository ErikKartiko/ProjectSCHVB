import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  date,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// ===== Enums =====
export const userRoleEnum = pgEnum("user_role", ["admin", "lecturer"]);
export const termEnum = pgEnum("academic_term", ["ganjil", "genap"]);
export const sessionStatusEnum = pgEnum("session_status", ["draft", "open", "closed", "completed"]);
export const requestStatusEnum = pgEnum("request_status", [
  "pending",
  "approved",
  "rejected",
  "revision_requested",
  "cancelled",
]);
export const scheduleStatusEnum = pgEnum("schedule_status", ["scheduled", "completed", "cancelled"]);
export const decisionActionEnum = pgEnum("decision_action", [
  "approve",
  "reject",
  "request_revision",
  "offer_alternative",
  "respond_revision",
  "accept_offer",
  "decline_offer",
  "complete",
  "request_change",
  "request_cancel",
  "approve_change",
  "reject_change",
  "offer_change",
  "accept_change_offer",
  "decline_change_offer",
]);
export const availabilityKindEnum = pgEnum("availability_kind", [
  "mengajar",
  "rapat",
  "seminar",
  "penelitian",
  "tugas_fakultas",
  "luar_kampus",
  "pribadi",
  "lainnya",
]);
export const changeTypeEnum = pgEnum("change_type", ["reschedule", "cancel"]);
export const changeStatusEnum = pgEnum("change_status", ["pending", "approved", "rejected", "offered"]);
export const emailStatusEnum = pgEnum("email_status", ["queued", "sending", "sent", "failed", "skipped"]);

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

// ===== Institusi & pengguna =====
export const faculties = pgTable("faculties", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const studyPrograms = pgTable(
  "study_programs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    facultyId: uuid("faculty_id").notNull().references(() => faculties.id),
    code: text("code").notNull(),
    name: text("name").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("study_programs_faculty_code_uq").on(t.facultyId, t.code)],
);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: userRoleEnum("role").notNull().default("lecturer"),
  nidn: text("nidn"),
  facultyId: uuid("faculty_id").references(() => faculties.id),
  studyProgramId: uuid("study_program_id").references(() => studyPrograms.id),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const userSessions = pgTable(
  "user_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tokenHash: text("token_hash").notNull().unique(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    expiresAt: ts("expires_at").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("user_sessions_user_idx").on(t.userId)],
);

export const academicPeriods = pgTable(
  "academic_periods",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    yearLabel: text("year_label").notNull(), // "2026/2027"
    term: termEnum("term").notNull(),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("academic_periods_year_term_uq").on(t.yearLabel, t.term)],
);

// ===== Mata kuliah & penawaran =====
export const courses = pgTable("courses", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  studyProgramId: uuid("study_program_id").notNull().references(() => studyPrograms.id),
  credits: integer("credits").notNull().default(3),
  defaultDurationMinutes: integer("default_duration_minutes").notNull().default(20),
  bufferMinutes: integer("buffer_minutes").notNull().default(5),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const courseOfferings = pgTable(
  "course_offerings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id").notNull().references(() => courses.id),
    academicPeriodId: uuid("academic_period_id").notNull().references(() => academicPeriods.id),
    lecturerId: uuid("lecturer_id").notNull().references(() => users.id),
    className: text("class_name").notNull().default("A"),
    durationMinutes: integer("duration_minutes").notNull().default(20),
    bufferMinutes: integer("buffer_minutes").notNull().default(5),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("course_offerings_uq").on(t.courseId, t.academicPeriodId, t.className),
    index("course_offerings_lecturer_idx").on(t.lecturerId),
  ],
);

// ===== Sesi ujian =====
export const assessmentSessions = pgTable(
  "assessment_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseOfferingId: uuid("course_offering_id").notNull().references(() => courseOfferings.id),
    lecturerId: uuid("lecturer_id").notNull().references(() => users.id),
    name: text("name").notNull(),
    description: text("description"),
    submissionStart: ts("submission_start").notNull(),
    submissionEnd: ts("submission_end").notNull(),
    examStartDate: date("exam_start_date").notNull(),
    examEndDate: date("exam_end_date").notNull(),
    dailyStartTime: text("daily_start_time").notNull().default("08:00"),
    dailyEndTime: text("daily_end_time").notNull().default("17:00"),
    durationMinutes: integer("duration_minutes"), // null = warisi dari penawaran/mata kuliah
    bufferMinutes: integer("buffer_minutes"),
    maxGroups: integer("max_groups").notNull().default(20),
    location: text("location").notNull(),
    meetingUrl: text("meeting_url"),
    status: sessionStatusEnum("status").notNull().default("draft"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("assessment_sessions_lecturer_idx").on(t.lecturerId, t.status)],
);

// Tautan pengajuan: capability URL yang memang dibagikan luas ke mahasiswa
// (setara tautan Google Forms), sehingga disimpan apa adanya agar dosen dapat
// menyalin ulang kapan pun. Token pelacakan mahasiswa SELALU disimpan sebagai hash.
export const submissionLinks = pgTable("submission_links", {
  id: uuid("id").primaryKey().defaultRandom(),
  sessionId: uuid("session_id").notNull().unique().references(() => assessmentSessions.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: ts("created_at").notNull().defaultNow(),
  rotatedAt: ts("rotated_at"),
});

// ===== Kelompok & pengajuan =====
export const projectGroups = pgTable(
  "project_groups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id").notNull().references(() => assessmentSessions.id),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(), // lower(trim(name)) untuk cegah duplikat
    projectTitle: text("project_title").notNull(),
    projectDescription: text("project_description"),
    leaderName: text("leader_name").notNull(),
    leaderEmail: text("leader_email").notNull(),
    leaderPhone: text("leader_phone"),
    durationMinutes: integer("duration_minutes"), // durasi khusus kelompok
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("project_groups_session_name_uq").on(t.sessionId, t.nameKey)],
);

export const groupMembers = pgTable(
  "group_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id").notNull().references(() => projectGroups.id, { onDelete: "cascade" }),
    nim: text("nim").notNull(),
    name: text("name").notNull(),
    isLeader: boolean("is_leader").notNull().default(false),
  },
  (t) => [uniqueIndex("group_members_group_nim_uq").on(t.groupId, t.nim)],
);

export const scheduleRequests = pgTable(
  "schedule_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id").notNull().unique().references(() => projectGroups.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id").notNull().references(() => assessmentSessions.id),
    referenceCode: text("reference_code").notNull().unique(),
    trackingTokenHash: text("tracking_token_hash").notNull(),
    status: requestStatusEnum("status").notNull().default("pending"),
    lecturerNote: text("lecturer_note"),
    proposedStartAt: ts("proposed_start_at"), // penawaran waktu dari dosen
    proposedEndAt: ts("proposed_end_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
    decidedAt: ts("decided_at"),
  },
  (t) => [index("schedule_requests_session_status_idx").on(t.sessionId, t.status)],
);

export const scheduleOptions = pgTable(
  "schedule_options",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id").notNull().references(() => scheduleRequests.id, { onDelete: "cascade" }),
    priority: integer("priority").notNull(), // 1..3 (unique + CHECK di SQL => maks 3 alternatif)
    startAt: ts("start_at").notNull(),
    endAt: ts("end_at").notNull(),
  },
  (t) => [uniqueIndex("schedule_options_request_priority_uq").on(t.requestId, t.priority)],
);

// ===== Agenda dosen =====
export const lecturerAvailability = pgTable(
  "lecturer_availability",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    lecturerId: uuid("lecturer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    kind: availabilityKindEnum("kind").notNull().default("lainnya"),
    startAt: ts("start_at").notNull(),
    endAt: ts("end_at").notNull(),
    note: text("note"),
    source: text("source").notNull().default("manual"), // siap untuk integrasi google-calendar
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("lecturer_availability_lecturer_start_idx").on(t.lecturerId, t.startAt)],
);

// ===== Jadwal terkonfirmasi =====
export const confirmedSchedules = pgTable(
  "confirmed_schedules",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id").notNull().references(() => scheduleRequests.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id").notNull().references(() => assessmentSessions.id),
    lecturerId: uuid("lecturer_id").notNull().references(() => users.id),
    groupId: uuid("group_id").notNull().references(() => projectGroups.id),
    startAt: ts("start_at").notNull(),
    endAt: ts("end_at").notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    bufferMinutes: integer("buffer_minutes").notNull().default(0),
    status: scheduleStatusEnum("status").notNull().default("scheduled"),
    isActive: boolean("is_active").notNull().default(true),
    location: text("location").notNull(),
    meetingUrl: text("meeting_url"),
    approvedById: uuid("approved_by_id").references(() => users.id),
    createdAt: ts("created_at").notNull().defaultNow(),
    completedAt: ts("completed_at"),
  },
  (t) => [
    uniqueIndex("confirmed_schedules_active_request_uq").on(t.requestId).where(sql`is_active`),
    index("confirmed_schedules_lecturer_start_idx").on(t.lecturerId, t.startAt),
    index("confirmed_schedules_session_idx").on(t.sessionId),
  ],
);

export const scheduleDecisions = pgTable(
  "schedule_decisions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id").notNull().references(() => scheduleRequests.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id").references(() => users.id),
    actorLabel: text("actor_label").notNull(),
    action: decisionActionEnum("action").notNull(),
    note: text("note"),
    startAt: ts("start_at"),
    endAt: ts("end_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("schedule_decisions_request_idx").on(t.requestId)],
);

export const scheduleChangeRequests = pgTable(
  "schedule_change_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id").notNull().references(() => scheduleRequests.id, { onDelete: "cascade" }),
    type: changeTypeEnum("type").notNull(),
    reason: text("reason").notNull(),
    proposedStartAt: ts("proposed_start_at"),
    proposedEndAt: ts("proposed_end_at"),
    offeredStartAt: ts("offered_start_at"),
    offeredEndAt: ts("offered_end_at"),
    status: changeStatusEnum("status").notNull().default("pending"),
    lecturerNote: text("lecturer_note"),
    createdAt: ts("created_at").notNull().defaultNow(),
    resolvedAt: ts("resolved_at"),
  },
  (t) => [index("schedule_change_requests_request_idx").on(t.requestId, t.status)],
);

// ===== Notifikasi, email, audit =====
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body"),
    link: text("link"),
    readAt: ts("read_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.readAt)],
);

export const emailLogs = pgTable(
  "email_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    recipient: text("recipient").notNull(),
    subject: text("subject").notNull(),
    kind: text("kind").notNull(),
    status: emailStatusEnum("status").notNull().default("queued"),
    providerId: text("provider_id"),
    error: text("error"),
    attempts: integer("attempts").notNull().default(0),
    dedupeKey: text("dedupe_key").unique(),
    payload: jsonb("payload").notNull(), // { html } utk retry idempotent
    requestId: uuid("request_id").references(() => scheduleRequests.id, { onDelete: "set null" }),
    createdAt: ts("created_at").notNull().defaultNow(),
    sentAt: ts("sent_at"),
  },
  (t) => [index("email_logs_status_idx").on(t.status, t.createdAt)],
);

export const activityLogs = pgTable(
  "activity_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    actorLabel: text("actor_label").notNull(),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    meta: jsonb("meta"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("activity_logs_created_idx").on(t.createdAt)],
);

export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

// ===== Tipe =====
export type User = typeof users.$inferSelect;
export type Faculty = typeof faculties.$inferSelect;
export type StudyProgram = typeof studyPrograms.$inferSelect;
export type Course = typeof courses.$inferSelect;
export type CourseOffering = typeof courseOfferings.$inferSelect;
export type AcademicPeriod = typeof academicPeriods.$inferSelect;
export type AssessmentSession = typeof assessmentSessions.$inferSelect;
export type ProjectGroup = typeof projectGroups.$inferSelect;
export type GroupMember = typeof groupMembers.$inferSelect;
export type ScheduleRequest = typeof scheduleRequests.$inferSelect;
export type ScheduleOption = typeof scheduleOptions.$inferSelect;
export type LecturerAvailability = typeof lecturerAvailability.$inferSelect;
export type ConfirmedSchedule = typeof confirmedSchedules.$inferSelect;
export type ScheduleDecision = typeof scheduleDecisions.$inferSelect;
export type ScheduleChangeRequest = typeof scheduleChangeRequests.$inferSelect;
export type EmailLog = typeof emailLogs.$inferSelect;