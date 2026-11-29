import { requireAdmin } from "@/lib/auth";
import { getAdminMasterOptions } from "@/lib/services/data";
import { db } from "@/db";
import { courseOfferings, courses, academicPeriods, users } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { CrudManager, type CrudRow } from "@/components/crud";

export const dynamic = "force-dynamic";

export default async function OfferingsPage() {
  await requireAdmin();
  const opts = await getAdminMasterOptions();
  const rows = await db
    .select({ o: courseOfferings, courseCode: courses.code, courseName: courses.name, periodLabel: academicPeriods.yearLabel, term: academicPeriods.term, lecturerName: users.name })
    .from(courseOfferings)
    .innerJoin(courses, eq(courseOfferings.courseId, courses.id))
    .innerJoin(academicPeriods, eq(courseOfferings.academicPeriodId, academicPeriods.id))
    .innerJoin(users, eq(courseOfferings.lecturerId, users.id))
    .orderBy(desc(courseOfferings.createdAt));
  const data: CrudRow[] = rows.map((r) => ({
    id: r.o.id,
    display: {
      course: `${r.courseCode} — ${r.courseName}`,
      period: `${r.term === "ganjil" ? "Ganjil" : "Genap"} ${r.periodLabel}`,
      lecturer: r.lecturerName, className: r.o.className,
      duration: `${r.o.durationMinutes} mnt`, buffer: `${r.o.bufferMinutes} mnt`, status: r.o.isActive ? "Aktif" : "Nonaktif",
    },
    raw: {
      courseId: r.o.courseId, academicPeriodId: r.o.academicPeriodId, lecturerId: r.o.lecturerId,
      className: r.o.className, durationMinutes: r.o.durationMinutes, bufferMinutes: r.o.bufferMinutes, isActive: r.o.isActive,
    },
  }));
  return (
    <CrudManager
      entity="course_offerings"
      title="Penawaran Mata Kuliah"
      desc="Mata kuliah yang dibuka pada semester tertentu dengan dosen pengampu dan durasi default kelas."
      columns={[
        { key: "course", label: "Mata Kuliah" }, { key: "period", label: "Semester" }, { key: "lecturer", label: "Dosen Pengampu" },
        { key: "className", label: "Kelas" }, { key: "duration", label: "Durasi" }, { key: "buffer", label: "Buffer" }, { key: "status", label: "Status" },
      ]}
      fields={[
        { key: "courseId", label: "Mata Kuliah", type: "select", required: true, options: opts.courses.map((c) => ({ value: c.id, label: `${c.code} — ${c.name}` })) },
        { key: "academicPeriodId", label: "Semester", type: "select", required: true, options: opts.periods.map((p) => ({ value: p.id, label: `${p.term === "ganjil" ? "Ganjil" : "Genap"} ${p.yearLabel}` })) },
        { key: "lecturerId", label: "Dosen Pengampu", type: "select", required: true, options: opts.lecturers.filter((l) => l.isActive).map((l) => ({ value: l.id, label: l.name })) },
        { key: "className", label: "Nama Kelas", type: "text", required: true, defaultValue: "A" },
        { key: "durationMinutes", label: "Durasi Ujian Default (menit)", type: "number", required: true, defaultValue: 20 },
        { key: "bufferMinutes", label: "Buffer (menit)", type: "number", required: true, defaultValue: 5 },
        { key: "isActive", label: "Status Aktif", type: "checkbox", defaultValue: true },
      ]}
      rows={data}
    />
  );
}