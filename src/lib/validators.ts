import { z } from "zod";

const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const dateRe = /^\d{4}-\d{2}-\d{2}$/;
const timeRe = /^\d{2}:\d{2}$/;

export const emailStr = z.string().trim().regex(emailRe, "Format email tidak valid");
export const dateStr = z.string().regex(dateRe, "Format tanggal tidak valid");
export const timeStr = z.string().regex(timeRe, "Format waktu tidak valid (HH:mm)");

export const loginSchema = z.object({
  email: emailStr,
  password: z.string().min(1, "Password wajib diisi"),
});

const memberSchema = z.object({
  nim: z.string().trim().min(3, "NIM minimal 3 karakter").max(20),
  name: z.string().trim().min(2, "Nama minimal 2 karakter").max(100),
});

export const optionInputSchema = z.object({ date: dateStr, time: timeStr });

export const submitSchema = z
  .object({
    groupName: z.string().trim().min(2, "Nama kelompok minimal 2 karakter").max(80),
    projectTitle: z.string().trim().min(3, "Judul project minimal 3 karakter").max(200),
    projectDescription: z.string().trim().max(2000).optional().default(""),
    leaderName: z.string().trim().min(2).max(100),
    leaderNim: z.string().trim().min(3).max(20),
    leaderEmail: emailStr,
    leaderPhone: z.string().trim().max(20).optional().default(""),
    members: z.array(memberSchema).max(19).default([]),
    options: z.array(optionInputSchema).min(1, "Pilih minimal satu alternatif waktu").max(3, "Maksimal tiga alternatif waktu"),
  })
  .refine(
    (v) => {
      const nims = [v.leaderNim, ...v.members.map((m) => m.nim)];
      return new Set(nims).size === nims.length;
    },
    { message: "NIM tidak boleh duplikat dalam satu kelompok" },
  )
  .refine(
    (v) => {
      const keys = v.options.map((o) => `${o.date}T${o.time}`);
      return new Set(keys).size === keys.length;
    },
    { message: "Alternatif waktu tidak boleh sama" },
  );
export type SubmitInput = z.infer<typeof submitSchema>;

const optInt = (min: number, max: number) => z.number().int().min(min).max(max).nullable().optional();

export const sessionSchema = z
  .object({
    offeringId: z.string().uuid(),
    name: z.string().trim().min(3).max(120),
    description: z.string().trim().max(2000).optional().default(""),
    submissionStartDate: dateStr,
    submissionStartTime: timeStr,
    submissionEndDate: dateStr,
    submissionEndTime: timeStr,
    examStartDate: dateStr,
    examEndDate: dateStr,
    dailyStartTime: timeStr,
    dailyEndTime: timeStr,
    durationMinutes: optInt(1, 480),
    bufferMinutes: optInt(0, 120),
    maxGroups: z.number().int().min(1).max(200),
    location: z.string().trim().min(2).max(160),
    meetingUrl: z.string().trim().max(300).optional().default(""),
    status: z.enum(["draft", "open"]),
  })
  .refine((v) => `${v.submissionStartDate}T${v.submissionStartTime}` < `${v.submissionEndDate}T${v.submissionEndTime}`, {
    message: "Batas akhir pengajuan harus setelah mulai pengajuan",
  })
  .refine((v) => v.examStartDate <= v.examEndDate, { message: "Periode pelaksanaan tidak valid" })
  .refine((v) => v.dailyStartTime < v.dailyEndTime, { message: "Jam harian pelaksanaan tidak valid" });
export type SessionInput = z.infer<typeof sessionSchema>;

export const availabilitySchema = z
  .object({
    title: z.string().trim().min(2).max(120),
    kind: z.enum(["mengajar", "rapat", "seminar", "penelitian", "tugas_fakultas", "luar_kampus", "pribadi", "lainnya"]),
    date: dateStr,
    startTime: timeStr,
    endTime: timeStr,
    note: z.string().trim().max(500).optional().default(""),
  })
  .refine((v) => v.startTime < v.endTime, { message: "Waktu selesai harus setelah waktu mulai" });
export type AvailabilityInput = z.infer<typeof availabilitySchema>;

export const noteSchema = z.string().trim().min(3, "Catatan/alasan wajib diisi (min. 3 karakter)").max(1000);

export const changeRequestSchema = z
  .object({
    type: z.enum(["reschedule", "cancel"]),
    reason: z.string().trim().min(5, "Alasan minimal 5 karakter").max(1000),
    date: dateStr.optional(),
    time: timeStr.optional(),
  })
  .refine((v) => v.type !== "reschedule" || (v.date && v.time), {
    message: "Usulan waktu baru wajib diisi untuk perubahan jadwal",
  });

export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, "Password baru minimal 8 karakter").max(100),
});

export const settingsSchema = z.object({
  institutionName: z.string().trim().min(2).max(120),
  reminderHoursBefore: z.number().int().min(1).max(168),
});

// ===== Skema CRUD master data (admin) =====
const uuidOpt = z.string().uuid().nullable().optional();

export const crudSchemas = {
  faculties: {
    create: z.object({ code: z.string().trim().min(2).max(12), name: z.string().trim().min(3).max(120) }),
    update: z.object({ code: z.string().trim().min(2).max(12), name: z.string().trim().min(3).max(120) }),
  },
  study_programs: {
    create: z.object({ facultyId: z.string().uuid(), code: z.string().trim().min(2).max(12), name: z.string().trim().min(3).max(120) }),
    update: z.object({ facultyId: z.string().uuid(), code: z.string().trim().min(2).max(12), name: z.string().trim().min(3).max(120) }),
  },
  lecturers: {
    create: z.object({
      name: z.string().trim().min(3).max(120),
      email: emailStr,
      password: z.string().min(8, "Password minimal 8 karakter").max(100),
      nidn: z.string().trim().max(20).optional().default(""),
      facultyId: uuidOpt,
      studyProgramId: uuidOpt,
    }),
    update: z.object({
      name: z.string().trim().min(3).max(120),
      email: emailStr,
      password: z.string().max(100).optional().default(""),
      nidn: z.string().trim().max(20).optional().default(""),
      facultyId: uuidOpt,
      studyProgramId: uuidOpt,
      isActive: z.boolean().default(true),
    }),
  },
  courses: {
    create: z.object({
      code: z.string().trim().min(2).max(16),
      name: z.string().trim().min(3).max(160),
      studyProgramId: z.string().uuid(),
      credits: z.number().int().min(1).max(6),
      defaultDurationMinutes: z.number().int().min(1).max(480),
      bufferMinutes: z.number().int().min(0).max(120),
      isActive: z.boolean().default(true),
    }),
    update: z.object({
      code: z.string().trim().min(2).max(16),
      name: z.string().trim().min(3).max(160),
      studyProgramId: z.string().uuid(),
      credits: z.number().int().min(1).max(6),
      defaultDurationMinutes: z.number().int().min(1).max(480),
      bufferMinutes: z.number().int().min(0).max(120),
      isActive: z.boolean().default(true),
    }),
  },
  academic_periods: {
    create: z.object({
      yearLabel: z.string().trim().regex(/^\d{4}\/\d{4}$/, "Format tahun: 2026/2027"),
      term: z.enum(["ganjil", "genap"]),
      startDate: dateStr,
      endDate: dateStr,
      isActive: z.boolean().default(true),
    }),
    update: z.object({
      yearLabel: z.string().trim().regex(/^\d{4}\/\d{4}$/, "Format tahun: 2026/2027"),
      term: z.enum(["ganjil", "genap"]),
      startDate: dateStr,
      endDate: dateStr,
      isActive: z.boolean().default(true),
    }),
  },
  course_offerings: {
    create: z.object({
      courseId: z.string().uuid(),
      academicPeriodId: z.string().uuid(),
      lecturerId: z.string().uuid(),
      className: z.string().trim().min(1).max(20),
      durationMinutes: z.number().int().min(1).max(480),
      bufferMinutes: z.number().int().min(0).max(120),
      isActive: z.boolean().default(true),
    }),
    update: z.object({
      courseId: z.string().uuid(),
      academicPeriodId: z.string().uuid(),
      lecturerId: z.string().uuid(),
      className: z.string().trim().min(1).max(20),
      durationMinutes: z.number().int().min(1).max(480),
      bufferMinutes: z.number().int().min(0).max(120),
      isActive: z.boolean().default(true),
    }),
  },
} as const;

export type CrudEntity = keyof typeof crudSchemas;

export function firstIssue(e: z.ZodError): string {
  return e.issues[0]?.message ?? "Data tidak valid";
}