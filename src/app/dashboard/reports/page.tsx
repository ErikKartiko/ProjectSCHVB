import { requireLecturer } from "@/lib/auth";
import { getFilterOptions } from "@/lib/services/data";
import { getReportRows, type ReportFilters, type ReportType } from "@/lib/services/reports";
import { ReportsView } from "@/components/reports-view";
import { db } from "@/db";
import { academicPeriods } from "@/db/schema";

export const dynamic = "force-dynamic";

interface Props {
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function LecturerReportsPage({ searchParams }: Props) {
  const user = await requireLecturer();
  const sp = await searchParams;
  const filters: ReportFilters = {
    type: (sp.type as ReportType) ?? "confirmed",
    from: sp.from,
    to: sp.to,
    facultyId: sp.facultyId,
    programId: sp.programId,
    courseId: sp.courseId,
    periodId: sp.periodId,
  };
  const [rows, opts, periods] = await Promise.all([
    getReportRows(user.id, filters),
    getFilterOptions(),
    db.select().from(academicPeriods),
  ]);
  return (
    <ReportsView
      basePath="/dashboard/reports"
      scope="lecturer"
      options={{
        faculties: opts.faculties,
        programs: opts.programs,
        courses: opts.courses,
        lecturers: [{ id: user.id, name: user.name }],
        periods: periods.map((p) => ({ id: p.id, label: `${p.term === "ganjil" ? "Ganjil" : "Genap"} ${p.yearLabel}` })),
      }}
      filters={filters}
      rows={rows}
    />
  );
}