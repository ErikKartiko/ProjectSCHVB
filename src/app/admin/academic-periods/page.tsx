import { requireAdmin } from "@/lib/auth";
import { db } from "@/db";
import { academicPeriods } from "@/db/schema";
import { desc } from "drizzle-orm";
import { fmtDateInput } from "@/lib/time";
import { CrudManager, type CrudRow } from "@/components/crud";

export const dynamic = "force-dynamic";

export default async function AcademicPeriodsPage() {
  await requireAdmin();
  const rows = await db.select().from(academicPeriods).orderBy(desc(academicPeriods.yearLabel));
  const data: CrudRow[] = rows.map((p) => ({
    id: p.id,
    display: {
      yearLabel: p.yearLabel, term: p.term === "ganjil" ? "Ganjil" : "Genap",
      range: `${fmtDateInput(p.startDate)} – ${fmtDateInput(p.endDate)}`, status: p.isActive ? "Aktif" : "Nonaktif",
    },
    raw: { yearLabel: p.yearLabel, term: p.term, startDate: p.startDate, endDate: p.endDate, isActive: p.isActive },
  }));
  return (
    <CrudManager
      entity="academic_periods"
      title="Tahun Akademik & Semester"
      desc="Periode akademik menjadi acuan penawaran mata kuliah."
      columns={[
        { key: "yearLabel", label: "Tahun Akademik" }, { key: "term", label: "Semester" },
        { key: "range", label: "Rentang Tanggal" }, { key: "status", label: "Status" },
      ]}
      fields={[
        { key: "yearLabel", label: "Tahun Akademik", type: "text", required: true, placeholder: "2026/2027" },
        { key: "term", label: "Semester", type: "select", required: true, options: [{ value: "ganjil", label: "Ganjil" }, { value: "genap", label: "Genap" }] },
        { key: "startDate", label: "Tanggal Mulai", type: "date", required: true },
        { key: "endDate", label: "Tanggal Selesai", type: "date", required: true },
        { key: "isActive", label: "Status Aktif", type: "checkbox", defaultValue: true },
      ]}
      rows={data}
    />
  );
}