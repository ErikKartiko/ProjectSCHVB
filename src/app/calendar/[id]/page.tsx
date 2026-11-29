import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarCheck2, MapPin, Clock3, User, Building2 } from "lucide-react";
import { getPublicScheduleById } from "@/lib/services/data";
import { getSetting } from "@/lib/email";
import { fmtRange } from "@/lib/time";
import { scheduleStatusLabel, scheduleStatusTone } from "@/lib/labels";
import { Card, CardContent, Badge } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function PublicScheduleDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getPublicScheduleById(id);
  if (!s) notFound();
  const institution = await getSetting("institution_name", "Perguruan Tinggi");

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4">
          <Link href="/calendar" className="flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-blue-600">
            <ArrowLeft className="h-4 w-4" /> Kembali ke Kalender
          </Link>
          <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <CalendarCheck2 className="h-4 w-4 text-blue-600" /> Project Scheduler
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl p-4 sm:p-6">
        <Card>
          <CardContent className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{institution}</p>
                <h1 className="mt-1 text-xl font-extrabold text-slate-900">{s.groupName}</h1>
                <p className="mt-0.5 text-sm text-slate-500">{s.sessionName}</p>
              </div>
              <Badge tone={scheduleStatusTone[s.status]}>{scheduleStatusLabel[s.status]}</Badge>
            </div>
            <div className="rounded-xl bg-blue-50 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-blue-500">Judul Project</p>
              <p className="mt-1 text-base font-bold text-slate-900">{s.projectTitle}</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex items-start gap-3">
                <Clock3 className="mt-0.5 h-4 w-4 text-blue-600" />
                <div>
                  <p className="text-xs font-semibold text-slate-400">Waktu Pelaksanaan</p>
                  <p className="text-sm font-semibold text-slate-800">{fmtRange(s.startAt, s.endAt)}</p>
                  <p className="text-xs text-slate-500">Durasi {s.durationMinutes} menit</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-4 w-4 text-blue-600" />
                <div>
                  <p className="text-xs font-semibold text-slate-400">Lokasi</p>
                  <p className="text-sm font-semibold text-slate-800">{s.location}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <User className="mt-0.5 h-4 w-4 text-blue-600" />
                <div>
                  <p className="text-xs font-semibold text-slate-400">Dosen Penanggung Jawab</p>
                  <p className="text-sm font-semibold text-slate-800">{s.lecturerName}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Building2 className="mt-0.5 h-4 w-4 text-blue-600" />
                <div>
                  <p className="text-xs font-semibold text-slate-400">Fakultas / Program Studi</p>
                  <p className="text-sm font-semibold text-slate-800">{s.facultyName}</p>
                  <p className="text-xs text-slate-500">{s.programName}</p>
                </div>
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs font-semibold text-slate-400">Mata Kuliah</p>
              <p className="text-sm font-bold text-slate-800">{s.courseCode} — {s.courseName}</p>
            </div>
            <p className="text-[11px] text-slate-400">
              Informasi kontak dan identitas anggota kelompok tidak dipublikasikan demi perlindungan data pribadi mahasiswa.
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}