import { requireAdmin } from "@/lib/auth";
import { getAdminMasterOptions } from "@/lib/services/data";
import { db } from "@/db";
import { courses, studyPrograms } from "@/db/schema";
import { eq } from "drizzle-orm";
import { CrudManager, type CrudRow } from "@/components/crud";

export const dynamic = "force-dynamic";

export default async function CoursesPage() {
  await requireAdmin();
  const opts = await getAdminMasterOptions();
  const rows = await db
    .select({ c: courses, programName: studyPrograms.name })
    .from(courses)
    .innerJoin(studyPrograms, eq(courses.studyProgramId, studyPrograms.id))
    .orderBy(courses.code);
  const data: CrudRow[] = rows.map(({ c, programName }) => ({
    id: c.id,
    display: {
      code: c.code, name: c.name, program: programName, credits: `${c.credits} SKS`,
      duration: `${c.defaultDurationMinutes} mnt`, buffer: `${c.bufferMinutes} mnt`, status: c.isActive ? "Aktif" : "Nonaktif",
    },
    raw: {
      code: c.code, name: c.name, studyProgramId: c.studyProgramId, credits: c.credits,
      defaultDurationMinutes: c.defaultDurationMinutes, bufferMinutes: c.bufferMinutes, isActive: c.isActive,
    },
  }));
  return (
    <CrudManager
      entity="courses"
      title="Mata Kuliah"
      desc="Durasi default dan buffer menjadi nilai warisan bagi sesi ujian dan kelompok."
      columns={[
        { key: "code", label: "Kode" }, { key: "name", label: "Mata Kuliah" }, { key: "program", label: "Prodi" },
        { key: "credits", label: "SKS" }, { key: "duration", label: "Durasi Default" }, { key: "buffer", label: "Buffer" }, { key: "status", label: "Status" },
      ]}
      fields={[
        { key: "code", label: "Kode MK", type: "text", required: true, placeholder: "PBO" },
        { key: "name", label: "Nama MK", type: "text", required: true },
        { key: "studyProgramId", label: "Program Studi", type: "select", required: true, options: opts.programs.map((p) => ({ value: p.id, label: p.name })) },
        { key: "credits", label: "SKS", type: "number", required: true, defaultValue: 3 },
        { key: "defaultDurationMinutes", label: "Durasi Ujian Default (menit)", type: "number", required: true, defaultValue: 20 },
        { key: "bufferMinutes", label: "Buffer Antarujian (menit)", type: "number", required: true, defaultValue: 5 },
        { key: "isActive", label: "Status Aktif", type: "checkbox", defaultValue: true },
      ]}
      rows={data}
    />
  );
}