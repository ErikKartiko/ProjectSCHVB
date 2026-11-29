import Link from "next/link";
import { headers } from "next/headers";
import { CalendarCheck2, History } from "lucide-react";
import { getTrackingBundle } from "@/lib/services/submissions";
import { clientIpFrom } from "@/lib/rate-limit";
import { effectiveDuration } from "@/lib/services/scheduling";
import { fmtDateTime, fmtRange } from "@/lib/time";
import { requestStatusLabel, requestStatusTone, decisionActionLabel } from "@/lib/labels";
import { Card, CardContent, CardHeader, Badge, Alert, Button } from "@/components/ui";
import { TrackingActions } from "@/components/tracking-actions";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ t?: string }>;
}

export default async function TrackingDetailPage({ params, searchParams }: Props) {
  const { code } = await params;
  const { t } = await searchParams;
  const ip = clientIpFrom(await headers());
  const bundle = t ? await getTrackingBundle(code, t, ip) : null;

  if (!bundle) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
        <Card className="max-w-md">
          <CardContent className="text-center">
            <h1 className="text-lg font-extrabold text-slate-900">Akses Tidak Valid</h1>
            <p className="mt-2 text-sm text-slate-500">
              Kode referensi atau token pelacakan tidak valid. Demi keamanan, data pengajuan hanya dapat diakses dengan kombinasi kode referensi <strong>dan</strong> token rahasia.
            </p>
            <Link href="/tracking"><Button variant="navy" className="mt-4">Coba Lagi</Button></Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { request, group, session, course, lecturer } = bundle;
  const duration = effectiveDuration(group, session, bundle.offering, course);
  const active = bundle.activeSchedule;

  return (
    <div className="min-h-screen bg-slate-100 pb-16">
      <header className="bg-[#0f2a52]">
        <div className="mx-auto max-w-3xl px-4 py-7">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-blue-300">
              <CalendarCheck2 className="h-5 w-5" />
              <span className="text-sm font-extrabold text-white">Project Scheduler</span>
            </div>
            <Link href="/calendar" className="text-xs font-semibold text-slate-300 hover:text-white">Kalender Publik →</Link>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-extrabold text-white">{group.name}</h1>
            <Badge tone={requestStatusTone[request.status]}>{requestStatusLabel[request.status]}</Badge>
          </div>
          <p className="mt-1 font-mono text-sm text-blue-200">{request.referenceCode}</p>
          <p className="text-xs text-slate-400">{course.name} · {session.name} · Dosen: {lecturer.name}</p>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-4 pt-5">
        {active && active.status !== "cancelled" && (
          <Alert tone={active.status === "completed" ? "success" : "info"}>
            <strong>{active.status === "completed" ? "Ujian telah selesai:" : "Jadwal terkonfirmasi:"}</strong>{" "}
            {fmtRange(active.startAt, active.endAt)} · {active.location}
          </Alert>
        )}
        {request.status === "cancelled" && <Alert tone="warning">Pengajuan ini telah dibatalkan. Riwayat tetap tersimpan.</Alert>}
        {request.lecturerNote && <Alert tone="warning"><strong>Catatan dosen:</strong> {request.lecturerNote}</Alert>}

        <Card>
          <CardHeader title="Ringkasan Pengajuan" desc={`Diajukan ${fmtDateTime(request.createdAt)} WIB · durasi ${duration} menit`} />
          <CardContent className="space-y-4">
            <div>
              <p className="text-xs font-semibold text-slate-400">Judul Project</p>
              <p className="text-sm font-bold text-slate-900">{group.projectTitle}</p>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold text-slate-400">Alternatif Waktu yang Diajukan</p>
              <div className="space-y-1.5">
                {bundle.options.map((o) => (
                  <div key={o.id} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
                    <Badge tone="gray">Alt {o.priority}</Badge>
                    <span className="font-medium text-slate-700">{fmtRange(o.startAt, o.endAt)}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold text-slate-400">Anggota Kelompok</p>
              <ul className="grid gap-1 text-sm text-slate-700 sm:grid-cols-2">
                {bundle.members.map((m) => (
                  <li key={m.nim} className="flex items-center gap-2">
                    <span className="font-mono text-xs text-slate-400">{m.nim}</span> {m.name}
                    {m.isLeader && <Badge tone="blue">Ketua</Badge>}
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>

        <TrackingActions
          d={{
            code: request.referenceCode,
            token: t!,
            status: request.status,
            duration,
            examStartDate: session.examStartDate,
            examEndDate: session.examEndDate,
            dailyStartTime: session.dailyStartTime,
            dailyEndTime: session.dailyEndTime,
            proposedStart: request.proposedStartAt?.toISOString() ?? null,
            proposedEnd: request.proposedEndAt?.toISOString() ?? null,
            hasActiveSchedule: !!active && active.status === "scheduled",
            changes: bundle.changes.map((c) => ({
              id: c.id,
              type: c.type,
              reason: c.reason,
              status: c.status,
              proposedStart: c.proposedStartAt?.toISOString() ?? null,
              offeredStart: c.offeredStartAt?.toISOString() ?? null,
              offeredEnd: c.offeredEndAt?.toISOString() ?? null,
              lecturerNote: c.lecturerNote,
            })),
          }}
        />

        <Card>
          <CardHeader title={<span className="flex items-center gap-1.5"><History className="h-4 w-4" /> Riwayat Status</span>} />
          <CardContent>
            <ol className="space-y-3">
              {bundle.decisions.map((d, i) => (
                <li key={i} className="flex gap-3 text-sm">
                  <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-500" />
                  <div>
                    <p className="font-semibold text-slate-800">{decisionActionLabel[d.action] ?? d.action}</p>
                    <p className="text-xs text-slate-500">{d.actorLabel} · {fmtDateTime(d.createdAt)} WIB{d.startAt ? ` · ${fmtDateTime(d.startAt)} WIB` : ""}</p>
                    {d.note && <p className="mt-0.5 text-xs text-slate-600">{d.note}</p>}
                  </div>
                </li>
              ))}
              {bundle.decisions.length === 0 && <p className="text-xs text-slate-400">Belum ada keputusan dosen.</p>}
            </ol>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}