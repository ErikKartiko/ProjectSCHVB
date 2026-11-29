import { requireAdmin } from "@/lib/auth";
import { CalendarView } from "@/components/calendar-view";
import { PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function AdminCalendarPage() {
  await requireAdmin();
  return (
    <div>
      <PageHeader title="Kalender Institusi" desc="Seluruh jadwal ujian terkonfirmasi lintas fakultas (tampilan sama dengan kalender publik)." />
      <CalendarView src="/api/public/schedules" publicDetail />
    </div>
  );
}