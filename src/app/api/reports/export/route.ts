import ExcelJS from "exceljs";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { getCurrentUser } from "@/lib/auth";
import { getReportRows, reportColumns, reportTypeLabel, type ReportFilters, type ReportType } from "@/lib/services/reports";
import { todayJkt } from "@/lib/time";
import { requestStatusLabel, scheduleStatusLabel } from "@/lib/labels";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Tidak berwenang" }, { status: 401 });
  const url = new URL(req.url);
  const g = (k: string) => url.searchParams.get(k) ?? undefined;
  const type = (g("type") as ReportType) ?? "confirmed";
  if (!reportTypeLabel[type]) return Response.json({ error: "Jenis laporan tidak valid" }, { status: 400 });
  const format = g("format") ?? "csv";
  const filters: ReportFilters = {
    type, from: g("from"), to: g("to"), facultyId: g("facultyId"), programId: g("programId"),
    courseId: g("courseId"), lecturerId: g("lecturerId"), periodId: g("periodId"),
  };
  const scope = user.role === "lecturer" ? user.id : null;
  const rows = await getReportRows(scope, filters);
  const label = reportTypeLabel[type];
  const filename = `laporan-${type}-${todayJkt()}`;
  const statusText = (s: string) => scheduleStatusLabel[s] ?? requestStatusLabel[s] ?? s;
  const headers = reportColumns.map((c) => c.label);
  const body = rows.map((r) => reportColumns.map((c) => (c.key === "status" ? statusText(r[c.key]) : r[c.key])));

  if (format === "csv") {
    const esc = (v: string) => `"${String(v).replaceAll('"', '""')}"`;
    const csv = "\uFEFF" + [headers.map(esc).join(","), ...body.map((r) => r.map(esc).join(","))].join("\r\n");
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}.csv"`,
      },
    });
  }

  if (format === "xlsx") {
    const wb = new ExcelJS.Workbook();
    wb.creator = "Project Scheduler";
    const ws = wb.addWorksheet("Laporan");
    ws.addRow([`Project Scheduler — ${label}`]);
    ws.addRow([`Dibuat: ${todayJkt()} (WIB)`]);
    ws.addRow([]);
    ws.addRow(headers);
    const headerRow = ws.getRow(4);
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
    headerRow.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2A52" } };
    });
    for (const r of body) ws.addRow(r);
    ws.columns.forEach((col) => { col.width = 24; });
    ws.getRow(1).font = { bold: true, size: 14 };
    const buffer = await wb.xlsx.writeBuffer();
    return new Response(buffer as ArrayBuffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}.xlsx"`,
      },
    });
  }

  if (format === "pdf") {
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    doc.setFontSize(14);
    doc.setTextColor(15, 42, 82);
    doc.text(`Project Scheduler — ${label}`, 14, 14);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`Dibuat ${todayJkt()} (WIB) · ${rows.length} baris · Zona waktu Asia/Jakarta`, 14, 20);
    autoTable(doc, {
      startY: 24,
      head: [headers],
      body,
      styles: { fontSize: 6.5, cellPadding: 2, overflow: "linebreak" },
      headStyles: { fillColor: [15, 42, 82], fontSize: 7 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      margin: { left: 14, right: 14 },
    });
    const out = doc.output("arraybuffer");
    return new Response(out, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}.pdf"`,
      },
    });
  }

  return Response.json({ error: "Format tidak dikenal (csv|xlsx|pdf)" }, { status: 400 });
}