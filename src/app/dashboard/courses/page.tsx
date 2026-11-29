import { requireLecturer } from "@/lib/auth";
import { getLecturerOfferings } from "@/lib/services/data";
import { Card, EmptyState, TableWrap, Td, Th, PageHeader, Badge } from "@/components/ui";
import { OfferingDefaultsEditor } from "./offerings-editor";

export const dynamic = "force-dynamic";

export default async function LecturerCoursesPage() {
  const user = await requireLecturer();
  const offerings = await getLecturerOfferings(user.id);

  return (
    <div>
      <PageHeader
        title="Mata Kuliah yang Diampu"
        desc="Penawaran mata kuliah ditetapkan administrator. Anda dapat mengatur durasi ujian default dan buffer per kelas."
      />
      <Card>
        {offerings.length === 0 ? (
          <EmptyState title="Belum ada mata kuliah" desc="Hubungi administrator untuk menetapkan penawaran mata kuliah kepada Anda." />
        ) : (
          <TableWrap>
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr><Th>Mata Kuliah</Th><Th>Semester</Th><Th>Kelas</Th><Th>Durasi Default</Th><Th>Buffer</Th><Th>Status</Th><Th className="text-right">Aksi</Th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {offerings.map(({ o, courseName, courseCode, periodLabel }) => (
                <tr key={o.id} className="hover:bg-slate-50/60">
                  <Td>
                    <p className="font-semibold text-slate-900">{courseCode} — {courseName}</p>
                  </Td>
                  <Td className="capitalize">{periodLabel}</Td>
                  <Td>{o.className}</Td>
                  <Td>{o.durationMinutes} menit</Td>
                  <Td>{o.bufferMinutes} menit</Td>
                  <Td><Badge tone={o.isActive ? "green" : "gray"}>{o.isActive ? "Aktif" : "Nonaktif"}</Badge></Td>
                  <Td className="text-right">
                    <OfferingDefaultsEditor offering={{ id: o.id, label: `${courseCode} Kelas ${o.className}`, durationMinutes: o.durationMinutes, bufferMinutes: o.bufferMinutes }} />
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>
    </div>
  );
}