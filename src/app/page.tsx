import Link from "next/link";
import {
  CalendarCheck2, CalendarDays, Link2, ShieldCheck, Timer, Mail, FileBarChart2, ArrowRight, Search, GraduationCap,
} from "lucide-react";

const features = [
  { icon: Link2, title: "Pengajuan Tanpa Akun", desc: "Mahasiswa membuka tautan dari dosen, mengisi identitas kelompok, dan memilih hingga tiga alternatif waktu." },
  { icon: ShieldCheck, title: "Validasi Benturan Otomatis", desc: "Persetujuan diperiksa ulang dalam transaksi database dengan locking — dua ujian tidak mungkin bertumpang tindih." },
  { icon: Timer, title: "Durasi & Buffer Fleksibel", desc: "Durasi diwariskan dari mata kuliah → sesi → kelompok, dengan buffer antarujian yang dihitung terpisah." },
  { icon: CalendarDays, title: "Kalender Publik", desc: "Jadwal terkonfirmasi tampil untuk seluruh civitas akademika tanpa membocorkan data pribadi mahasiswa." },
  { icon: Mail, title: "Notifikasi Email", desc: "Konfirmasi, persetujuan, revisi, hingga pengingat jadwal — tercatat lengkap dengan status pengiriman dan retry." },
  { icon: FileBarChart2, title: "Laporan & Ekspor", desc: "Rekap jadwal per dosen, mata kuliah, fakultas, dan semester. Ekspor CSV, Excel, dan PDF sekali klik." },
];

const steps = [
  { no: "01", title: "Dosen membuat sesi ujian", desc: "Tentukan periode pengajuan, periode pelaksanaan, durasi, kapasitas, lalu bagikan tautan pengajuan ke mahasiswa." },
  { no: "02", title: "Kelompok mengajukan jadwal", desc: "Tanpa login: isi identitas kelompok, judul project, dan 1–3 alternatif waktu. Kode referensi & token pelacakan diberikan." },
  { no: "03", title: "Dosen memutuskan, jadwal tayang", desc: "Setujui alternatif, minta revisi, atau tawarkan waktu lain. Jadwal yang disetujui otomatis tampil di kalender publik." },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white">
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0f2a52] text-blue-300">
              <CalendarCheck2 className="h-5 w-5" />
            </div>
            <span className="text-base font-extrabold tracking-tight text-slate-900">Project Scheduler</span>
          </Link>
          <nav className="flex items-center gap-1 sm:gap-2">
            <Link href="/calendar" className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Kalender Publik</Link>
            <Link href="/tracking" className="hidden rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 sm:block">Lacak Pengajuan</Link>
            <Link href="/login" className="rounded-lg bg-[#0f2a52] px-4 py-2 text-sm font-semibold text-white hover:bg-[#16386e]">Masuk</Link>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden bg-[#0f2a52]">
        <div
          className="absolute inset-0 opacity-40"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 20%, rgba(59,130,246,0.35) 0, transparent 45%), radial-gradient(circle at 80% 70%, rgba(37,99,235,0.3) 0, transparent 45%), linear-gradient(rgba(148,163,184,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.08) 1px, transparent 1px)",
            backgroundSize: "auto, auto, 44px 44px, 44px 44px",
          }}
        />
        <div className="relative mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/30 bg-blue-500/10 px-3 py-1 text-xs font-semibold text-blue-200">
              <GraduationCap className="h-3.5 w-3.5" /> Sistem Akademik Perguruan Tinggi
            </span>
            <h1 className="mt-5 text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">
              Penjadwalan Ujian Project Mahasiswa,{" "}
              <span className="bg-gradient-to-r from-blue-300 to-sky-200 bg-clip-text text-transparent">Tanpa Benturan.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300">
              Dosen membuat sesi ujian dan membagikan tautan. Kelompok mahasiswa mengajukan alternatif waktu tanpa perlu akun.
              Sistem memvalidasi benturan jadwal, agenda dosen, dan buffer antarujian — lalu mempublikasikan jadwal yang dikonfirmasi.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/calendar" className="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-blue-500/25 hover:bg-blue-400">
                <CalendarDays className="h-4 w-4" /> Lihat Kalender Publik
              </Link>
              <Link href="/tracking" className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-6 py-3 text-sm font-bold text-white hover:bg-white/10">
                <Search className="h-4 w-4" /> Lacak Pengajuan
              </Link>
            </div>
            <p className="mt-6 text-xs text-slate-400">Zona waktu aplikasi: WIB (Asia/Jakarta) · Data pribadi mahasiswa tidak ditampilkan di publik</p>
          </div>
        </div>
      </section>

      {/* Fitur */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="max-w-xl">
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Dirancang untuk proses akademik yang nyata</h2>
          <p className="mt-2 text-sm text-slate-500">Bukan sekadar kalender — setiap langkah pengajuan, persetujuan, dan perubahan jadwal tervalidasi dan tercatat.</p>
        </div>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <div key={f.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-sm font-bold text-slate-900">{f.title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Alur */}
      <section className="border-y border-slate-100 bg-slate-50">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Tiga langkah, jadwal beres</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {steps.map((s) => (
              <div key={s.no} className="relative rounded-2xl border border-slate-200 bg-white p-6">
                <span className="text-3xl font-extrabold text-blue-100">{s.no}</span>
                <h3 className="mt-2 text-sm font-bold text-slate-900">{s.title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500">{s.desc}</p>
              </div>
            ))}
          </div>
          <div className="mt-10 flex justify-center">
            <Link href="/login" className="inline-flex items-center gap-2 rounded-xl bg-[#0f2a52] px-6 py-3 text-sm font-bold text-white hover:bg-[#16386e]">
              Masuk sebagai Dosen / Administrator <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-8 sm:px-6">
        <p className="text-xs text-slate-400">© 2026 Project Scheduler — Sistem Informasi Penjadwalan Ujian Project Mahasiswa.</p>
        <div className="flex gap-4 text-xs font-semibold text-slate-500">
          <Link href="/calendar" className="hover:text-blue-600">Kalender</Link>
          <Link href="/tracking" className="hover:text-blue-600">Pelacakan</Link>
          <Link href="/login" className="hover:text-blue-600">Masuk</Link>
        </div>
      </footer>
    </div>
  );
}