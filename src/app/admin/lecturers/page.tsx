import { requireAdmin } from "@/lib/auth";
import { getAdminMasterOptions } from "@/lib/services/data";
import { db } from "@/db";
import { users, faculties, studyPrograms } from "@/db/schema";
import { eq } from "drizzle-orm";
import { CrudManager, type CrudRow } from "@/components/crud";

export const dynamic = "force-dynamic";

export default async function LecturersPage() {
  await requireAdmin();
  const opts = await getAdminMasterOptions();
  const rows = await db
    .select({ u: users, facultyName: faculties.name, programName: studyPrograms.name })
    .from(users)
    .leftJoin(faculties, eq(users.facultyId, faculties.id))
    .leftJoin(studyPrograms, eq(users.studyProgramId, studyPrograms.id))
    .where(eq(users.role, "lecturer"))
    .orderBy(users.name);
  const data: CrudRow[] = rows.map(({ u, facultyName, programName }) => ({
    id: u.id,
    display: {
      name: u.name,
      email: u.email,
      nidn: u.nidn ?? "-",
      faculty: facultyName ?? "-",
      program: programName ?? "-",
      status: u.isActive ? "Aktif" : "Nonaktif",
    },
    raw: { name: u.name, email: u.email, nidn: u.nidn ?? "", facultyId: u.facultyId, studyProgramId: u.studyProgramId, isActive: u.isActive },
  }));
  return (
    <CrudManager
      entity="lecturers"
      title="Dosen"
      desc="Akun dosen dikelola administrator. Password awal wajib diganti oleh dosen yang bersangkutan."
      columns={[
        { key: "name", label: "Nama" }, { key: "email", label: "Email" }, { key: "nidn", label: "NIDN" },
        { key: "faculty", label: "Fakultas" }, { key: "program", label: "Prodi" }, { key: "status", label: "Status" },
      ]}
      fields={[
        { key: "name", label: "Nama Lengkap & Gelar", type: "text", required: true },
        { key: "email", label: "Email", type: "email", required: true },
        { key: "password", label: "Password", type: "password", help: "Minimal 8 karakter. Saat mengubah data, kosongkan jika tidak ingin mengganti password." },
        { key: "nidn", label: "NIDN", type: "text" },
        { key: "facultyId", label: "Fakultas", type: "select", options: opts.faculties.map((f) => ({ value: f.id, label: f.name })) },
        { key: "studyProgramId", label: "Program Studi", type: "select", options: opts.programs.map((p) => ({ value: p.id, label: p.name })) },
        { key: "isActive", label: "Status Aktif", type: "checkbox", defaultValue: true },
      ]}
      rows={data}
      deleteMessage="Akun dosen akan DINONAKTIFKAN (soft delete) — riwayat jadwal dan keputusan tetap tersimpan. Lanjutkan?"
    />
  );
}