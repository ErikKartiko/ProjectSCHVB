import Link from "next/link";
import { CalendarCheck2, MapPin, Clock3, User, CalendarRange, Video } from "lucide-react";
import { getSessionByToken } from "@/lib/services/submissions";
import { getSetting } from "@/lib/email";
import { fmtRange, fmtDateInput } from "@/lib/time";
import { SubmitForm } from "@/components/submit-form";
import { Card, CardContent, Badge, Alert } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function SubmitPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const info = await getSessionByToken(token);
  const institution = await getSetting("institution_name", "Perguruan Tinggi");

  if (!info) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
        <Card className="max-w-md">
          <CardContent className="text-center">
            <h1 className="text-lg font-extrabold text-slate-900">Tautan Tidak Valid</h1>
            <p className="mt-2 text-sm text-slate-500">
              Tautan pengajuan tidak ditemukan atau sudah dinonaktifkan oleh dosen. Minta tautan terbaru kepada dosen penanggung jawab.
            </p>
            <Link href="/" className="mt-4 inline-block text-sm font-semibold text-blue-600 hover:underline">← Ke beranda</Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const now = new Date();
  let closedReason: string | undefined;
  if (info.status !== "open") closedReason = "Sesi ujian ini belum dibuka atau sudah ditutup oleh dosen.";
  else if (now < info.submissionStart) closedReason = `Periode pengajuan baru dibuka pada ${fmtRange(info.submissionStart, info.submissionEnd)}.`;
  else if (now > info.submissionEnd) closedReason = "Periode pengajuan sudah berakhir.";
  else if (info.groupCount >= info.maxGroups) closedReason = "Kapasitas kelompok untuk sesi ini sudah penuh.";
  const open = !closedReason;

  return (
    <div className="min-h-screen bg-slate-100 pb-16">
      <header className="bg-[#0f2a52]">
        <div className="mx-auto max-w-3xl px-4 py-8">
          <div className="flex items-center gap-2 text-blue-300">
            <CalendarCheck2 className="h-5 w-5" />
            <span className="text-sm font-extrabold text-white">Project Scheduler</span>
            <span className="text-xs text-slate-400">· {institution}</span>
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-white">{info.sessionName}</h1>
          <p className="mt-1 text-sm text-slate-300">
            {info.courseCode} — {info.courseName} · Kelas {info.className} · {info.periodLabel}
          </p>
          <p className="text-xs text-slate-400">{info.facultyName} · {info.programName}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge tone={open ? "green" : "red"}>{open ? "Menerima Pengajuan" : "Tutup"}</Badge>
            <Badge tone="blue">{info.groupCount}/{info.maxGroups} kelompok</Badge>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-4 pt-5">
        <Card>
          <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
            <div className="flex items-start gap-2.5">
              <User className="mt-0.5 h-4 w-4 text-blue-600" />
              <div>
                <p className="text-xs font-semibold text-slate-400">Dosen Penanggung Jawab</p>
                <p className="font-semibold text-slate-800">{info.lecturerName}</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 text-blue-600" />
              <div>
                <p className="text-xs font-semibold text-slate-400">Lokasi Ujian</p>
                <p className="font-semibold text-slate-800">{info.location}</p>
                {info.meetingUrl && (
                  <a href={info.meetingUrl} target="_blank" className="flex items-center gap-1 text-xs text-blue-600 underline"><Video className="h-3 w-3" /> Link meeting online</a>
                )}
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <CalendarRange className="mt-0.5 h-4 w-4 text-blue-600" />
              <div>
                <p className="text-xs font-semibold text-slate-400">Periode Pengajuan</p>
                <p className="font-semibold text-slate-800">{fmtRange(info.submissionStart, info.submissionEnd)}</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Clock3 className="mt-0.5 h-4 w-4 text-blue-600" />
              <div>
                <p className="text-xs font-semibold text-slate-400">Periode Pelaksanaan</p>
                <p className="font-semibold text-slate-800">{fmtDateInput(info.examStartDate)} – {fmtDateInput(info.examEndDate)}</p>
                <p className="text-xs text-slate-500">Jam {info.dailyStartTime}–{info.dailyEndTime} WIB · durasi {info.durationMinutes} menit · buffer {info.bufferMinutes} menit</p>
              </div>
            </div>
            {info.description && (
              <div className="sm:col-span-2">
                <p className="text-xs font-semibold text-slate-400">Deskripsi Ujian</p>
                <p className="mt-0.5 text-slate-600">{info.description}</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Alert tone="info">
          Satu kelompok hanya dapat mengajukan <strong>satu kali</strong> untuk sesi ini. Pastikan nama kelompok konsisten dan email ketua aktif untuk menerima notifikasi.
        </Alert>

        <SubmitForm
          token={token}
          info={{
            sessionName: info.sessionName,
            examStartDate: info.examStartDate,
            examEndDate: info.examEndDate,
            dailyStartTime: info.dailyStartTime,
            dailyEndTime: info.dailyEndTime,
            durationMinutes: info.durationMinutes,
            open,
            closedReason,
          }}
        />
      </main>
    </div>
  );
}