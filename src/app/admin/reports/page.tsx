import { requireAdmin } from "@/lib/auth";
import { getFilterOptions } from "@/lib/services/data";
import { getReportRows, type ReportFilters, type ReportType } from "@/lib/services/reports";
import { ReportsView } from "@/components/reports-view";
import { db } from "@/db";
import { academicPeriods } from "@/db/schema";

export const dynamic = "force-dynamic";

export default async function AdminReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const filters: ReportFilters = {
    type: (sp.type as ReportType) ?? "confirmed",
    from: sp.from, to: sp.to,
    facultyId: sp.facultyId, programId: sp.programId, courseId: sp.courseId,
    lecturerId: sp.lecturerId, periodId: sp.periodId,
  };
  const [rows, opts, periods] = await Promise.all([
    getReportRows(null, filters),
    getFilterOptions(),
    db.select().from(academicPeriods),
  ]);
  return (
    <ReportsView
      basePath="/admin/reports"
      scope="admin"
      options={{
        faculties: opts.faculties,
        programs: opts.programs,
        courses: opts.courses,
        lecturers: opts.lecturers,
        periods: periods.map((p) => ({ id: p.id, label: `${p.term === "ganjil" ? "Ganjil" : "Genap"} ${p.yearLabel}` })),
      }}
      filters={filters}
      rows={rows}
    />
  );
}