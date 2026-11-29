import Link from "next/link";
import { BookOpen, ClipboardList, Users, Hourglass, CalendarCheck2, CheckCircle2, ArrowRight } from "lucide-react";
import { requireLecturer } from "@/lib/auth";
import { getLecturerDashboard } from "@/lib/services/data";
import { requestStatusLabel, requestStatusTone } from "@/lib/labels";
import { fmtDateTime, fmtRange } from "@/lib/time";
import { Card, CardContent, CardHeader, Badge, EmptyState, StatCard, TableWrap, Td, Th, PageHeader, Button } from "@/components/ui";
import { StatusBarChart } from "@/components/charts";
import { NotificationsPanel } from "@/components/notifications-panel";

export const dynamic = "force-dynamic";

const statusColors: Record<string, string> = {
  pending: "#f59e0b",
  approved: "#059669",
  rejected: "#dc2626",
  revision_requested: "#2563eb",
  cancelled: "#64748b",
};

export default async function LecturerDashboard() {
  const user = await requireLecturer();
  const d = await getLecturerDashboard(user.id);
  const chartData = ["pending", "approved", "rejected", "revision_requested", "cancelled"].map((s) => ({
    label: requestStatusLabel[s],
    value: d.statusDist.find((x) => x.status === s)?.n ?? 0,
    color: statusColors[s],
  }));

  return (
    <div>
      <PageHeader title={`Selamat datang, ${user.name.split(" ")[0]}!`} desc="Ringkasan penjadwalan ujian project yang Anda ampu." />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Mata Kuliah" value={d.stats.nOfferings} icon={<BookOpen className="h-4 w-4" />} />
        <StatCard label="Sesi Aktif" value={d.stats.nSessions} icon={<ClipboardList className="h-4 w-4" />} />
        <StatCard label="Kelompok" value={d.stats.nGroups} icon={<Users className="h-4 w-4" />} />
        <StatCard label="Pending" value={d.stats.nPending} icon={<Hourglass className="h-4 w-4" />} />
        <StatCard label="Disetujui" value={d.stats.nApproved} icon={<CalendarCheck2 className="h-4 w-4" />} />
        <StatCard label="Selesai" value={d.stats.nCompleted} icon={<CheckCircle2 className="h-4 w-4" />} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Status Pengajuan" desc="Distribusi pengajuan jadwal pada seluruh sesi Anda." />
          <CardContent><StatusBarChart data={chartData} /></CardContent>
        </Card>
        <NotificationsPanel
          items={d.notifs.map((n) => ({ id: n.id, title: n.title, body: n.body, link: n.link, read: !!n.readAt, createdAt: n.createdAt.toISOString() }))}
        />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Pengajuan Terbaru"
            action={<Link href="/dashboard/requests"><Button variant="ghost" size="sm">Semua <ArrowRight className="h-3.5 w-3.5" /></Button></Link>}
          />
          {d.recent.length === 0 ? (
            <EmptyState title="Belum ada pengajuan" desc="Bagikan tautan sesi ujian kepada mahasiswa." />
          ) : (
            <TableWrap>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr><Th>Kelompok</Th><Th>Mata Kuliah</Th><Th>Status</Th><Th>Waktu</Th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {d.recent.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/60">
                    <Td>
                      <Link href={`/dashboard/requests/${r.id}`} className="font-semibold text-slate-900 hover:text-blue-600">{r.groupName}</Link>
                      <p className="max-w-44 truncate text-xs text-slate-400">{r.projectTitle}</p>
                    </Td>
                    <Td className="text-xs">{r.courseName}</Td>
                    <Td><Badge tone={requestStatusTone[r.status]}>{requestStatusLabel[r.status]}</Badge></Td>
                    <Td className="whitespace-nowrap text-xs text-slate-500">{fmtDateTime(r.createdAt)}</Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Card>
        <Card>
          <CardHeader
            title="Jadwal Ujian Terdekat"
            action={<Link href="/dashboard/calendar"><Button variant="ghost" size="sm">Kalender <ArrowRight className="h-3.5 w-3.5" /></Button></Link>}
          />
          <CardContent className="space-y-2.5">
            {d.upcoming.length === 0 && <EmptyState title="Belum ada jadwal terkonfirmasi" />}
            {d.upcoming.map((u) => (
              <div key={u.id} className="flex items-center gap-3 rounded-lg border border-slate-100 bg-slate-50/50 p-3">
                <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-lg bg-blue-600 text-white">
                  <span className="text-[9px] font-bold uppercase leading-none">{new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", month: "short" }).format(u.startAt)}</span>
                  <span className="text-sm font-extrabold leading-tight">{new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit" }).format(u.startAt)}</span>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">{u.groupName} — {u.courseName}</p>
                  <p className="text-xs text-slate-500">{fmtRange(u.startAt, u.endAt)} · {u.location}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}