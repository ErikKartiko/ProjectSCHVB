import { requireLecturer } from "@/lib/auth";
import { CalendarView } from "@/components/calendar-view";
import { PageHeader, Alert } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function LecturerCalendarPage() {
  await requireLecturer();
  return (
    <div>
      <PageHeader title="Kalender Ujian Saya" desc="Biru: ujian terkonfirmasi · Merah: waktu tidak tersedia (agenda) · Abu-abu: selesai. Slot kosong belum tentu tersedia — persetujuan tetap divalidasi ulang." />
      <Alert tone="info">Kelola waktu tidak tersedia melalui menu <strong>Agenda Saya</strong>. Integrasi Google Calendar dapat ditambahkan pada pengembangan berikutnya (kolom sumber agenda sudah disiapkan).</Alert>
      <div className="mt-4">
        <CalendarView src="/api/lecturer/events" />
      </div>
    </div>
  );
}