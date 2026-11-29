# 📅 Project Scheduler

**Sistem Informasi Penjadwalan Ujian dan Presentasi Project Mahasiswa Berbasis Web**

Dosen membuat sesi ujian dan membagikan tautan pengajuan. Kelompok mahasiswa mengajukan alternatif waktu **tanpa akun**. Dosen menyetujui/menolak/merevisi/menawarkan waktu dengan **validasi benturan jadwal tingkat database**, lalu jadwal terkonfirmasi tampil pada **kalender publik** tanpa data pribadi mahasiswa.

## Teknologi

| Lapisan | Teknologi |
|---|---|
| Frontend | Next.js App Router, React 19, TypeScript strict, Tailwind CSS 4, komponen gaya shadcn/ui (lokal), Lucide, FullCalendar 7, Recharts |
| Backend | Next.js Route Handlers + Server Actions, Zod |
| Database | PostgreSQL + **Drizzle ORM** (kompatibel Supabase Postgres) |
| Auth | Sesi cookie aman (scrypt password hashing, token sesi di-hash, RBAC admin/dosen) |
| Email | Resend REST API + `email_logs` + retry idempotent + Vercel Cron |
| Ekspor | CSV, Excel (exceljs), PDF (jspdf + autotable) — server-side |
| Testing | Vitest (unit + integration terhadap PostgreSQL) |

> **Catatan arsitektur (penting).** Lingkungan build ini mewajibkan **Drizzle ORM** (bukan Prisma); skema tabel tetap mengikuti rancangan yang diminta dan dapat dipakai langsung pada **Supabase PostgreSQL** cukup dengan mengganti `DATABASE_URL`. Autentikasi memakai sesi cookie bawaan aplikasi (portabel ke Vercel tanpa dependensi eksternal); variabel Supabase tetap disediakan di `.env.example` bila Anda ingin bermigrasi ke Supabase Auth/RLS nanti. Karena seluruh akses data melalui server (Drizzle), tidak ada Supabase client di frontend dan tidak ada service-role key yang bocor. Koneksi Supabase/Resend/Vercel **belum diklaim terhubung** sampai Anda mengisi kredensial dan mengujinya.

## Fitur Utama

- **Master data**: fakultas, prodi, dosen, mata kuliah, tahun akademik/semester, penawaran MK (kelas, durasi default, buffer).
- **Sesi ujian**: periode pengajuan & pelaksanaan, jam harian, durasi & buffer (pewarisan kelompok → sesi → kelas/MK), kapasitas, lokasi/link meeting, status draft/open/closed/completed, tautan token acak (bisa di-regenerate).
- **Pengajuan mahasiswa**: tanpa login, ketua + anggota (NIM unik), 1–3 alternatif, anti-duplikat per sesi, kode referensi + **token pelacakan (disimpan sebagai hash)**, rate limiting.
- **Persetujuan dosen**: approve / reject / minta revisi / tawarkan waktu; deteksi benturan dengan ujian lain **+ buffer** dan agenda sibuk; validasi ulang dalam **transaksi + `pg_advisory_xact_lock` + exclusion constraint `btree_gist`** sehingga dua persetujuan bersamaan tidak mungkin bentrok.
- **Perubahan & pembatalan**: diminta mahasiswa, diproses dosen (setujui/tolak/tawarkan pengganti); riwayat jadwal lama dipertahankan.
- **Kalender publik**: bulan/minggu/daftar (FullCalendar), filter fakultas/prodi/MK/dosen/tanggal + pencarian; hanya jadwal terkonfirmasi/selesai; **tanpa PII**.
- **Email**: template HTML profesional, log status (queued/sending/sent/failed/skipped), retry manual & cron, dedupe pengingat. Tanpa API key → mode demo jujur (`skipped`).
- **Laporan**: terkonfirmasi/pending/ditolak/selesai/belum terjadwal; filter lengkap; ekspor CSV/XLSX/PDF.
- **Dashboard**: statistik dosen & institusi, grafik Recharts, notifikasi in-app, monitoring email & log aktivitas.

## Menjalankan Secara Lokal

```bash
npm install
cp .env.example .env          # isi DATABASE_URL dll.
npx drizzle-kit push          # buat tabel dari src/db/schema.ts
npx tsx scripts/seed.ts       # constraint SQL + data demo (idempotent)
npm run dev
```

Akun demo (hanya development, `DEMO_MODE=true`; **wajib diganti sebelum production**):

| Peran | Email | Password |
|---|---|---|
| Admin | admin@demo.local | Admin123! |
| Dosen A | dosen.a@demo.local | Dosen123! |
| Dosen B | dosen.b@demo.local | Dosen123! |

Tautan demo: `/submit/demo-pbo-2026`, `/submit/demo-imk-2026`, pelacakan `/tracking/PS-DEMO02?t=demo-token-kelompok-2`.

## Pengujian

```bash
npx vitest run
```

- `tests/unit.test.ts` — logika interval buffer, zona waktu WIB, pewarisan durasi, token, validasi form.
- `tests/integration.test.ts` — terhadap DB nyata: pengajuan, duplikat, periode, keamanan pelacakan, approve, benturan, buffer, agenda, **dua persetujuan bersamaan**, privasi kalender publik, alur perubahan jadwal, email log. Data uji terisolasi & dibersihkan otomatis.

Validasi produksi: `npx next typegen && npm exec tsc -- --noEmit && npm run build`.

## Deployment: GitHub → Vercel + Supabase + Resend

1. **GitHub**: push repo ini ke repository privat Anda (`.env` sudah di-ignore; hanya `.env.example` yang masuk repo).
2. **Supabase**: buat project → *Settings → Database → Connection string*:
   - `DATABASE_URL` = pooler **transaction mode** (port 6543) untuk runtime serverless.
   - `DIRECT_URL` = koneksi langsung (5432) untuk tooling.
   - Jalankan dari mesin Anda: `DATABASE_URL=<direct> npx drizzle-kit push` lalu `psql <direct> -f scripts/constraints.sql` (atau `npx tsx scripts/seed.ts` untuk sekalian data demo — tidak disarankan di production; buat admin manual).
   - Supabase menyediakan extension `btree_gist` — aktifkan lewat file constraints tersebut.
3. **Resend**: verifikasi domain pengirim → isi `RESEND_API_KEY` dan `EMAIL_FROM`. Tanpa ini email berstatus *skipped* (mode demo).
4. **Vercel**: *Add New → Project → Import* repo GitHub. Set semua env dari `.env.example` (produksi: `DEMO_MODE=false`, `NEXT_PUBLIC_APP_URL=https://domain-anda`, `CRON_SECRET=<acak kuat>`). Branch `main` → production, branch lain → preview otomatis.
5. **Cron**: `vercel.json` mendaftarkan `/api/cron/maintenance` (harian 08:00 WIB) untuk pengingat jadwal + retry email gagal; Vercel mengirim `Authorization: Bearer CRON_SECRET`.
6. **Domain**: Vercel → Settings → Domains → tambahkan domain institusi, arahkan DNS sesuai instruksi Vercel.

## Keamanan

- Password scrypt + salt; token sesi & token pelacakan disimpan **hash SHA-256**; perbandingan timing-safe.
- Cookie `httpOnly` + `SameSite=Lax`; Server Actions Next.js memvalidasi origin (CSRF).
- RBAC server-side di setiap action/halaman; dosen hanya mengakses datanya; **admin tidak dapat menyetujui jadwal atas nama dosen**.
- Semua query parameterized (Drizzle) — aman SQL injection; output React ter-escape; template email meng-escape konten pengguna.
- Rate limiting endpoint publik (login, submit, tracking, kalender). *Catatan*: in-memory per instance — untuk multi-instance production gunakan Upstash Redis/Vercel Firewall.
- Kalender publik & API publik hanya memuat field non-PII; token tidak pernah muncul di endpoint publik.
- Audit trail (`activity_logs`, `schedule_decisions`) untuk seluruh operasi penting.

## Struktur Proyek

```
src/
  app/            # halaman publik, dashboard dosen, admin, API routes
  components/     # UI kit, shell, kalender, form, charts, CRUD generik
  db/             # schema Drizzle + klien pool
  lib/
    actions/      # server actions (auth, admin, sessions, decisions, tracking, ...)
    services/     # scheduling (konflik/approval), submissions, data, reports
    auth.ts email.ts tokens.ts time.ts validators.ts rate-limit.ts ...
scripts/          # seed.ts + constraints.sql (exclusion btree_gist + checks)
tests/            # unit + integration (Vitest)
```

## Keterbatasan yang Diketahui

- Email nyata memerlukan `RESEND_API_KEY` terverifikasi (sandbox berjalan dalam mode demo `skipped`).
- Rate limiter in-memory (single instance); ganti dengan Redis untuk skala horizontal.
- Integrasi Google Calendar belum aktif — kolom `source` pada agenda sudah disiapkan.
- Supabase Auth/RLS opsional; aplikasi memakai auth sesi bawaan yang sudah aman dan teruji.