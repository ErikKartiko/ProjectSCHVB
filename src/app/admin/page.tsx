import { Building2, GraduationCap, Users, Library, ClipboardList, UsersRound, CalendarCheck2, CheckCircle2, Hourglass, Mail } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { getAdminDashboard } from "@/lib/services/data";
import { emailStatusLabel, emailStatusTone } from "@/lib/labels";
import { fmtDateTime } from "@/lib/time";
import { Card, CardContent, CardHeader, StatCard, PageHeader, Badge, TableWrap, Td, Th, EmptyState } from "@/components/ui";
import { FacultyBarChart, ActivityLineChart } from "@/components/charts";

export const dynamic = "force-dynamic";

export default async function AdminDashboard() {
  await requireAdmin();
  const d = await getAdminDashboard();
  const s = d.stats;

  return (
    <div>
      <PageHeader title="Dashboard Institusi" desc="Statistik lintas fakultas, aktivitas penjadwalan, dan monitoring sistem." />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Fakultas" value={s.nFac} icon={<Building2 className="h-4 w-4" />} />
        <StatCard label="Program Studi" value={s.nProg} icon={<GraduationCap className="h-4 w-4" />} />
        <StatCard label="Dosen" value={s.nLect} icon={<Users className="h-4 w-4" />} />
        <StatCard label="Mata Kuliah" value={s.nCourses} icon={<Library className="h-4 w-4" />} />
        <StatCard label="Sesi Ujian" value={s.nSessions} icon={<ClipboardList className="h-4 w-4" />} />
        <StatCard label="Kelompok" value={s.nGroups} icon={<UsersRound className="h-4 w-4" />} />
        <StatCard label="Terkonfirmasi" value={s.nConfirmed} icon={<CalendarCheck2 className="h-4 w-4" />} />
        <StatCard label="Selesai" value={s.nCompleted} icon={<CheckCircle2 className="h-4 w-4" />} />
        <StatCard label="Pending" value={s.nPending} icon={<Hourglass className="h-4 w-4" />} />
        <Card className="p-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500"><Mail className="h-4 w-4 text-blue-600" /> Status Email</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {d.emailSummary.length === 0 && <span className="text-xs text-slate-400">Belum ada email</span>}
            {d.emailSummary.map((e) => (
              <Badge key={e.status} tone={emailStatusTone[e.status]}>{emailStatusLabel[e.status]}: {e.n}</Badge>
            ))}
          </div>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Jadwal Terkonfirmasi per Fakultas" />
          <CardContent><FacultyBarChart data={d.perFaculty.map((f) => ({ label: f.label, value: f.n }))} /></CardContent>
        </Card>
        <Card>
          <CardHeader title="Aktivitas Sistem (14 hari terakhir)" />
          <CardContent><ActivityLineChart data={d.activitySeries.map((a) => ({ day: a.day, value: a.n }))} /></CardContent>
        </Card>
      </div>

      <Card className="mt-5">
        <CardHeader title="Aktivitas Terbaru" desc="Audit trail operasi penting dalam sistem." />
        {d.recentActivity.length === 0 ? (
          <EmptyState title="Belum ada aktivitas" />
        ) : (
          <TableWrap>
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr><Th>Waktu</Th><Th>Aktor</Th><Th>Aksi</Th><Th>Entitas</Th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {d.recentActivity.map((a) => (
                <tr key={a.id}>
                  <Td className="whitespace-nowrap text-xs text-slate-500">{fmtDateTime(a.createdAt)} WIB</Td>
                  <Td className="text-xs font-semibold">{a.actorLabel}</Td>
                  <Td><Badge tone="blue">{a.action}</Badge></Td>
                  <Td className="text-xs text-slate-500">{a.entityType}</Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>
    </div>
  );
}