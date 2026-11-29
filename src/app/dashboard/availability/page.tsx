import { requireLecturer } from "@/lib/auth";
import { getAvailabilityList } from "@/lib/services/data";
import { jktParts } from "@/lib/time";
import { AvailabilityManager, type AvailabilityRow } from "@/components/availability-manager";

export const dynamic = "force-dynamic";

export default async function AvailabilityPage() {
  const user = await requireLecturer();
  const items = await getAvailabilityList(user.id);
  const rows: AvailabilityRow[] = items.map((a) => {
    const s = jktParts(a.startAt);
    const e = jktParts(a.endAt);
    return { id: a.id, title: a.title, kind: a.kind, date: s.date, startTime: s.time, endTime: e.time, note: a.note ?? "" };
  });
  return <AvailabilityManager items={rows} />;
}