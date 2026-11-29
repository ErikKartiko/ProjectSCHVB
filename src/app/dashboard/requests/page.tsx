import Link from "next/link";
import { requireLecturer } from "@/lib/auth";
import { getRequestsList, getLecturerSessions } from "@/lib/services/data";
import { requestStatusLabel, requestStatusTone } from "@/lib/labels";
import { fmtDateTime } from "@/lib/time";
import { Card, EmptyState, TableWrap, Td, Th, PageHeader, Badge, Button, Select } from "@/components/ui";

export const dynamic = "force-dynamic";

interface Props {
  searchParams: Promise<{ status?: string; session?: string }>;
}

export default async function RequestsPage({ searchParams }: Props) {
  const user = await requireLecturer();
  const sp = await searchParams;
  const [requests, sessions] = await Promise.all([
    getRequestsList(user.id, sp.status, sp.session),
    getLecturerSessions(user.id),
  ]);

  return (
    <div>
      <PageHeader title="Pengajuan Jadwal" desc="Periksa alternatif waktu, deteksi benturan, lalu setujui, tolak, minta revisi, atau tawarkan waktu lain." />
      <Card className="mb-4">
        <form method="GET" className="flex flex-wrap items-center gap-2 p-3">
          <Select name="status" defaultValue={sp.status ?? "all"} className="w-44">
            <option value="all">Semua Status</option>
            {Object.entries(requestStatusLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          <Select name="session" defaultValue={sp.session ?? ""} className="w-64">
            <option value="">Semua Sesi Ujian</option>
            {sessions.map((s) => <option key={s.s.id} value={s.s.id}>{s.s.name}</option>)}
          </Select>
          <Button type="submit" variant="outline" size="sm">Terapkan</Button>
        </form>
      </Card>
      <Card>
        {requests.length === 0 ? (
          <EmptyState title="Tidak ada pengajuan" desc="Pengajuan dari mahasiswa akan muncul di sini setelah mereka mengisi tautan sesi ujian." />
        ) : (
          <TableWrap>
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr><Th>Kelompok / Project</Th><Th>Mata Kuliah</Th><Th>Ketua</Th><Th>Anggota</Th><Th>Status</Th><Th>Diajukan</Th><Th className="text-right">Aksi</Th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {requests.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/60">
                  <Td>
                    <p className="font-semibold text-slate-900">{r.groupName}</p>
                    <p className="max-w-56 truncate text-xs text-slate-400" title={r.projectTitle}>{r.projectTitle}</p>
                    <p className="font-mono text-[10px] text-slate-400">{r.referenceCode}</p>
                  </Td>
                  <Td className="text-xs">{r.courseName}<p className="text-slate-400">{r.sessionName}</p></Td>
                  <Td className="text-xs">{r.leaderName}</Td>
                  <Td>{r.memberCount}</Td>
                  <Td><Badge tone={requestStatusTone[r.status]}>{requestStatusLabel[r.status]}</Badge></Td>
                  <Td className="whitespace-nowrap text-xs text-slate-500">{fmtDateTime(r.createdAt)} WIB</Td>
                  <Td className="text-right">
                    <Link href={`/dashboard/requests/${r.id}`}><Button size="sm" variant={r.status === "pending" ? "primary" : "outline"}>Periksa</Button></Link>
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