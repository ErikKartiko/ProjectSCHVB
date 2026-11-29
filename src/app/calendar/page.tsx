import Link from "next/link";
import { CalendarCheck2, Filter } from "lucide-react";
import { CalendarView } from "@/components/calendar-view";
import { getFilterOptions } from "@/lib/services/data";
import { Card, CardContent, Input, Select, Button } from "@/components/ui";

export const dynamic = "force-dynamic";

interface Props {
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function PublicCalendarPage({ searchParams }: Props) {
  const sp = await searchParams;
  const options = await getFilterOptions();
  const params = new URLSearchParams();
  for (const k of ["facultyId", "programId", "courseId", "lecturerId", "q", "dateFrom", "dateTo"]) {
    if (sp[k]) params.set(k, sp[k]!);
  }
  const src = `/api/public/schedules${params.toString() ? `?${params.toString()}` : ""}`;
  const hasFilter = params.toString().length > 0;

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0f2a52] text-blue-300">
              <CalendarCheck2 className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-sm font-extrabold text-slate-900">Kalender Ujian Publik</span>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">Project Scheduler</span>
            </div>
          </Link>
          <nav className="flex items-center gap-2 text-sm font-semibold">
            <Link href="/tracking" className="rounded-lg px-3 py-2 text-slate-600 hover:bg-slate-100">Lacak Pengajuan</Link>
            <Link href="/login" className="rounded-lg bg-[#0f2a52] px-4 py-2 text-white hover:bg-[#16386e]">Masuk</Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl p-4 sm:p-6">
        <Card className="mb-5">
          <CardContent className="py-4">
            <form method="GET" action="/calendar" className="grid gap-3 sm:grid-cols-3 lg:grid-cols-7">
              <div className="lg:col-span-2">
                <Input name="q" placeholder="Cari kelompok / judul project..." defaultValue={sp.q ?? ""} />
              </div>
              <Select name="facultyId" defaultValue={sp.facultyId ?? ""}>
                <option value="">Semua Fakultas</option>
                {options.faculties.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </Select>
              <Select name="programId" defaultValue={sp.programId ?? ""}>
                <option value="">Semua Prodi</option>
                {options.programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </Select>
              <Select name="courseId" defaultValue={sp.courseId ?? ""}>
                <option value="">Semua Mata Kuliah</option>
                {options.courses.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
              </Select>
              <Select name="lecturerId" defaultValue={sp.lecturerId ?? ""}>
                <option value="">Semua Dosen</option>
                {options.lecturers.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </Select>
              <div className="flex gap-2">
                <Button type="submit" className="flex-1"><Filter className="h-4 w-4" /> Filter</Button>
                {hasFilter && (
                  <Link href="/calendar"><Button type="button" variant="outline">Reset</Button></Link>
                )}
              </div>
              <div className="flex items-center gap-2 sm:col-span-3 lg:col-span-7">
                <span className="text-xs font-semibold text-slate-500">Rentang tanggal:</span>
                <Input type="date" name="dateFrom" className="h-8 w-40 text-xs" defaultValue={sp.dateFrom ?? ""} />
                <span className="text-xs text-slate-400">s.d.</span>
                <Input type="date" name="dateTo" className="h-8 w-40 text-xs" defaultValue={sp.dateTo ?? ""} />
                <span className="ml-auto hidden text-[11px] text-slate-400 sm:block">Hanya jadwal terkonfirmasi & selesai yang ditampilkan. Data pribadi mahasiswa tidak dipublikasikan.</span>
              </div>
            </form>
          </CardContent>
        </Card>
        <CalendarView key={src} src={src} publicDetail />
      </main>
    </div>
  );
}