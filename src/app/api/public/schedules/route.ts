import { getPublicSchedules } from "@/lib/services/data";
import { fcLocal } from "@/lib/time";
import { rateLimit, clientIpFrom } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!rateLimit(`pubcal:${clientIpFrom(req.headers)}`, 90, 60_000)) {
    return Response.json({ error: "Terlalu banyak permintaan" }, { status: 429 });
  }
  const url = new URL(req.url);
  const g = (k: string) => url.searchParams.get(k) ?? undefined;
  const from = g("dateFrom") ? `${g("dateFrom")}T00:00:00+07:00` : g("from");
  const to = g("dateTo") ? `${g("dateTo")}T23:59:59+07:00` : g("to");
  const rows = await getPublicSchedules({
    from, to,
    facultyId: g("facultyId"), programId: g("programId"), courseId: g("courseId"),
    lecturerId: g("lecturerId"), q: g("q"),
  });
  // Hanya field publik — tanpa email/telepon/NIM/token/catatan internal.
  const events = rows.map((r) => ({
    id: r.id,
    title: `${r.groupName} — ${r.courseCode}`,
    start: fcLocal(r.startAt),
    end: fcLocal(r.endAt),
    color: r.status === "completed" ? "#64748b" : "#2563eb",
    extendedProps: {
      publicId: r.id,
      kind: "exam",
      detail: `${r.courseName} · ${r.lecturerName} · ${r.location}`,
    },
  }));
  return Response.json({ events });
}