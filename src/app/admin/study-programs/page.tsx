import { requireAdmin } from "@/lib/auth";
import { getAdminMasterOptions } from "@/lib/services/data";
import { db } from "@/db";
import { studyPrograms, faculties } from "@/db/schema";
import { eq } from "drizzle-orm";
import { CrudManager, type CrudRow } from "@/components/crud";

export const dynamic = "force-dynamic";

export default async function StudyProgramsPage() {
  await requireAdmin();
  const [opts, rows] = await Promise.all([
    getAdminMasterOptions(),
    db.select({ sp: studyPrograms, facultyName: faculties.name }).from(studyPrograms).innerJoin(faculties, eq(studyPrograms.facultyId, faculties.id)).orderBy(studyPrograms.name),
  ]);
  const data: CrudRow[] = rows.map(({ sp, facultyName }) => ({
    id: sp.id,
    display: { code: sp.code, name: sp.name, faculty: facultyName },
    raw: { code: sp.code, name: sp.name, facultyId: sp.facultyId },
  }));
  return (
    <CrudManager
      entity="study_programs"
      title="Program Studi"
      desc="Program studi berada di bawah fakultas."
      columns={[{ key: "code", label: "Kode" }, { key: "name", label: "Program Studi" }, { key: "faculty", label: "Fakultas" }]}
      fields={[
        { key: "facultyId", label: "Fakultas", type: "select", required: true, options: opts.faculties.map((f) => ({ value: f.id, label: f.name })) },
        { key: "code", label: "Kode Prodi", type: "text", required: true, placeholder: "IF" },
        { key: "name", label: "Nama Prodi", type: "text", required: true, placeholder: "Informatika" },
      ]}
      rows={data}
    />
  );
}