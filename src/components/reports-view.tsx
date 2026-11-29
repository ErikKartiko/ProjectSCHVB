import { FileDown, FileSpreadsheet, FileText, Filter } from "lucide-react";
import { Card, EmptyState, TableWrap, Td, Th, PageHeader, Badge, Select, Input, Button } from "./ui";
import { reportColumns, reportTypeLabel, type ReportFilters, type ReportRow, type ReportType } from "@/lib/services/reports";
import { requestStatusLabel, requestStatusTone, scheduleStatusLabel, scheduleStatusTone } from "@/lib/labels";

export interface ReportOptions {
  faculties: { id: string; name: string }[];
  programs: { id: string; name: string }[];
  courses: { id: string; name: string; code?: string }[];
  lecturers: { id: string; name: string }[];
  periods: { id: string; label: string }[];
}

export function ReportsView({
  basePath,
  scope,
  options,
  filters,
  rows,
}: {
  basePath: string;
  scope: "admin" | "lecturer";
  options: ReportOptions;
  filters: ReportFilters;
  rows: ReportRow[];
}) {
  const qs = new URLSearchParams();
  qs.set("type", filters.type);
  for (const k of ["from", "to", "facultyId", "programId", "courseId", "lecturerId", "periodId"] as const) {
    if (filters[k]) qs.set(k, filters[k]!);
  }
  const exportBase = `/api/reports/export?${qs.toString()}`;
  const statusLabel = (s: string) => scheduleStatusLabel[s] ?? requestStatusLabel[s] ?? s;
  const statusTone = (s: string) => scheduleStatusTone[s] ?? requestStatusTone[s] ?? "gray";

  return (
    <div>
      <PageHeader
        title="Laporan & Ekspor"
        desc="Filter laporan lalu unduh dalam format CSV, Excel, atau PDF."
        actions={
          <>
            <a href={`${exportBase}&format=csv`} className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              <FileDown className="h-4 w-4" /> CSV
            </a>
            <a href={`${exportBase}&format=xlsx`} className="inline-flex h-10 items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-4 text-sm font-semibold text-emerald-700 hover:bg-emerald-100">
              <FileSpreadsheet className="h-4 w-4" /> Excel
            </a>
            <a href={`${exportBase}&format=pdf`} className="inline-flex h-10 items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 text-sm font-semibold text-red-700 hover:bg-red-100">
              <FileText className="h-4 w-4" /> PDF
            </a>
          </>
        }
      />
      <Card className="mb-4">
        <form method="GET" action={basePath} className="grid gap-3 p-4 sm:grid-cols-3 lg:grid-cols-4">
          <Select name="type" defaultValue={filters.type}>
            {Object.entries(reportTypeLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          <Select name="periodId" defaultValue={filters.periodId ?? ""}>
            <option value="">Semua Semester</option>
            {options.periods.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </Select>
          <Select name="facultyId" defaultValue={filters.facultyId ?? ""}>
            <option value="">Semua Fakultas</option>
            {options.faculties.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </Select>
          <Select name="programId" defaultValue={filters.programId ?? ""}>
            <option value="">Semua Prodi</option>
            {options.programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
          <Select name="courseId" defaultValue={filters.courseId ?? ""}>
            <option value="">Semua Mata Kuliah</option>
            {options.courses.map((c) => <option key={c.id} value={c.id}>{c.code ? `${c.code} — ` : ""}{c.name}</option>)}
          </Select>
          {scope === "admin" && (
            <Select name="lecturerId" defaultValue={filters.lecturerId ?? ""}>
              <option value="">Semua Dosen</option>
              {options.lecturers.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </Select>
          )}
          <div className="flex items-center gap-2">
            <Input type="date" name="from" defaultValue={filters.from ?? ""} title="Dari tanggal" />
            <span className="text-xs text-slate-400">s.d.</span>
            <Input type="date" name="to" defaultValue={filters.to ?? ""} title="Sampai tanggal" />
          </div>
          <Button type="submit"><Filter className="h-4 w-4" /> Terapkan Filter</Button>
        </form>
      </Card>
      <Card>
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <p className="text-sm font-bold text-slate-700">{reportTypeLabel[filters.type as ReportType]}</p>
          <Badge tone="blue">{rows.length} baris</Badge>
        </div>
        {rows.length === 0 ? (
          <EmptyState title="Tidak ada data untuk filter ini" desc="Ubah filter atau periode untuk melihat data lain." />
        ) : (
          <TableWrap>
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr>
                {reportColumns.map((c) => <Th key={c.key}>{c.label}</Th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, i) => (
                <tr key={i} className="hover:bg-slate-50/60">
                  {reportColumns.map((c) => (
                    <Td key={c.key} className={c.key === "scheduleText" ? "whitespace-nowrap text-xs" : c.key === "projectTitle" ? "max-w-52 truncate text-xs" : "text-xs"}>
                      {c.key === "status" ? (
                        <Badge tone={statusTone(r[c.key])}>{statusLabel(r[c.key])}</Badge>
                      ) : c.key === "referenceCode" ? (
                        <span className="font-mono">{r[c.key]}</span>
                      ) : (
                        r[c.key]
                      )}
                    </Td>
                  ))}
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>
    </div>
  );
}