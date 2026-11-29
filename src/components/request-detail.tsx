"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, XCircle, RotateCcw, CalendarPlus, AlertTriangle, History, Users } from "lucide-react";
import { Button, Card, CardContent, CardHeader, Badge, Dialog, Field, Input, Textarea, Alert, useToast, TableWrap, Td, Th } from "./ui";
import { requestStatusLabel, requestStatusTone, changeStatusLabel, changeStatusTone, decisionActionLabel } from "@/lib/labels";
import { fmtDateTime, fmtRange } from "@/lib/time";
import { approveOptionAction, rejectRequestAction, requestRevisionAction, offerTimeAction, completeScheduleAction, resolveChangeAction } from "@/lib/actions/decisions";

export interface RequestDetailData {
  id: string;
  referenceCode: string;
  status: string;
  lecturerNote: string | null;
  createdAt: string;
  proposedStart: string | null;
  proposedEnd: string | null;
  group: { name: string; projectTitle: string; projectDescription: string | null; leaderName: string; leaderEmail: string; leaderPhone: string | null };
  members: { nim: string; name: string; isLeader: boolean }[];
  courseName: string;
  sessionName: string;
  sessionId: string;
  duration: number;
  buffer: number;
  examStartDate: string;
  examEndDate: string;
  dailyStartTime: string;
  dailyEndTime: string;
  options: { id: string; priority: number; startAt: string; endAt: string; conflicts: { type: string; title: string }[] }[];
  activeSchedule: { id: string; startAt: string; endAt: string; status: string } | null;
  changes: { id: string; type: string; reason: string; status: string; proposedStart: string | null; proposedEnd: string | null; offeredStart: string | null; offeredEnd: string | null; lecturerNote: string | null; createdAt: string }[];
  decisions: { action: string; note: string | null; actorLabel: string; createdAt: string; startAt: string | null }[];
}

export function RequestDetail({ data }: { data: RequestDetailData }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [approveOpt, setApproveOpt] = useState<string | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reviseOpen, setReviseOpen] = useState(false);
  const [offerOpen, setOfferOpen] = useState(false);
  const [note, setNote] = useState("");
  const [offerDate, setOfferDate] = useState("");
  const [offerTime, setOfferTime] = useState("");
  const [changeOffer, setChangeOffer] = useState<string | null>(null);
  const [rejectChangeId, setRejectChangeId] = useState<string | null>(null);

  const actionable = ["pending", "revision_requested"].includes(data.status);

  function run(fn: () => Promise<{ ok: boolean; error?: string; message?: string }>, close?: () => void) {
    startTransition(async () => {
      const res = await fn();
      if (res.ok) {
        toast.push(res.message ?? "Berhasil.", "success");
        close?.();
        router.refresh();
      } else {
        toast.push(res.error ?? "Gagal.", "error");
        if (res.error?.includes("berbenturan")) router.refresh();
      }
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-extrabold text-slate-900">{data.group.name}</h1>
            <Badge tone={requestStatusTone[data.status]}>{requestStatusLabel[data.status]}</Badge>
          </div>
          <p className="mt-0.5 text-sm text-slate-500">
            <span className="font-mono font-semibold">{data.referenceCode}</span> · {data.courseName} · {data.sessionName} · diajukan {fmtDateTime(new Date(data.createdAt))} WIB
          </p>
        </div>
        {actionable && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => { setNote(""); setReviseOpen(true); }}><RotateCcw className="h-3.5 w-3.5" /> Minta Revisi</Button>
            <Button variant="danger" size="sm" onClick={() => { setNote(""); setRejectOpen(true); }}><XCircle className="h-3.5 w-3.5" /> Tolak</Button>
            <Button variant="navy" size="sm" onClick={() => { setOfferDate(""); setOfferTime(""); setOfferOpen(true); }}><CalendarPlus className="h-3.5 w-3.5" /> Tawarkan Waktu</Button>
          </div>
        )}
      </div>

      {data.status === "approved" && data.activeSchedule && (
        <Alert tone="success">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span><strong>Jadwal terkonfirmasi:</strong> {fmtRange(new Date(data.activeSchedule.startAt), new Date(data.activeSchedule.endAt))}</span>
            {data.activeSchedule.status === "scheduled" && (
              <Button variant="success" size="sm" onClick={() => run(() => completeScheduleAction(data.activeSchedule!.id))}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Tandai Selesai
              </Button>
            )}
            {data.activeSchedule.status === "completed" && <Badge tone="green">Ujian Selesai</Badge>}
          </div>
        </Alert>
      )}

      {data.proposedStart && data.proposedEnd && (
        <Alert tone="info">
          <strong>Penawaran waktu menunggu tanggapan mahasiswa:</strong> {fmtRange(new Date(data.proposedStart), new Date(data.proposedEnd))}. Kelompok akan menerima/menolak melalui halaman pelacakan.
        </Alert>
      )}

      {data.lecturerNote && <Alert tone="warning"><strong>Catatan dosen terakhir:</strong> {data.lecturerNote}</Alert>}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Project & Kelompok" desc={`${data.members.length} anggota · durasi ${data.duration} menit + buffer ${data.buffer} menit`} />
          <CardContent className="space-y-3">
            <div>
              <p className="text-sm font-bold text-slate-900">{data.group.projectTitle}</p>
              {data.group.projectDescription && <p className="mt-1 text-xs text-slate-500">{data.group.projectDescription}</p>}
            </div>
            <TableWrap>
              <thead><tr><Th>NIM</Th><Th>Nama</Th><Th>Peran</Th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.members.map((m) => (
                  <tr key={m.nim}>
                    <Td className="font-mono text-xs">{m.nim}</Td>
                    <Td>{m.name}</Td>
                    <Td>{m.isLeader ? <Badge tone="blue">Ketua</Badge> : <Badge tone="gray">Anggota</Badge>}</Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
            <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
              <p className="flex items-center gap-1.5 font-semibold"><Users className="h-3.5 w-3.5" /> Kontak ketua (privat)</p>
              <p className="mt-1">{data.group.leaderEmail}{data.group.leaderPhone ? ` · ${data.group.leaderPhone}` : ""}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Alternatif Waktu dari Mahasiswa" desc="Sistem memeriksa benturan dengan jadwal ujian lain, buffer, dan agenda Anda." />
          <CardContent className="space-y-3">
            {data.options.map((o) => (
              <div key={o.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-400">ALTERNATIF {o.priority}</p>
                    <p className="text-sm font-semibold text-slate-900">{fmtRange(new Date(o.startAt), new Date(o.endAt))}</p>
                  </div>
                  {actionable && (
                    <Button size="sm" variant={o.conflicts.length ? "outline" : "success"} onClick={() => setApproveOpt(o.id)}>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Setujui
                    </Button>
                  )}
                </div>
                {o.conflicts.length > 0 ? (
                  <div className="mt-2 space-y-1 rounded-md bg-red-50 p-2">
                    {o.conflicts.map((c, i) => (
                      <p key={i} className="flex items-start gap-1.5 text-[11px] font-medium text-red-700">
                        <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> {c.title}
                      </p>
                    ))}
                  </div>
                ) : (
                  actionable && <p className="mt-1.5 text-[11px] font-semibold text-emerald-600">✓ Tidak ada benturan terdeteksi (divalidasi ulang saat persetujuan)</p>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {data.changes.length > 0 && (
        <Card>
          <CardHeader title="Permintaan Perubahan / Pembatalan" desc="Jadwal publik hanya berubah setelah Anda menyetujui." />
          <CardContent className="space-y-3">
            {data.changes.map((c) => (
              <div key={c.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge tone={c.type === "cancel" ? "red" : "blue"}>{c.type === "cancel" ? "Pembatalan" : "Perubahan Jadwal"}</Badge>
                      <Badge tone={changeStatusTone[c.status]}>{changeStatusLabel[c.status]}</Badge>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600"><strong>Alasan:</strong> {c.reason}</p>
                    {c.proposedStart && <p className="text-xs text-slate-600"><strong>Usulan waktu:</strong> {fmtRange(new Date(c.proposedStart), new Date(c.proposedEnd ?? c.proposedStart))}</p>}
                    {c.offeredStart && <p className="text-xs text-blue-700"><strong>Waktu pengganti ditawarkan:</strong> {fmtRange(new Date(c.offeredStart), new Date(c.offeredEnd ?? c.offeredStart))}</p>}
                    {c.lecturerNote && <p className="text-xs text-slate-500"><strong>Catatan:</strong> {c.lecturerNote}</p>}
                  </div>
                  {["pending", "offered"].includes(c.status) && (
                    <div className="flex flex-wrap gap-1.5">
                      {c.type === "reschedule" && c.proposedStart && (
                        <Button size="sm" variant="success" onClick={() => run(() => resolveChangeAction(c.id, "approve"))}>Setujui</Button>
                      )}
                      {c.type === "cancel" && (
                        <Button size="sm" variant="warning" onClick={() => run(() => resolveChangeAction(c.id, "approve"))}>Setujui Pembatalan</Button>
                      )}
                      <Button size="sm" variant="outline" onClick={() => { setChangeOffer(c.id); setOfferDate(""); setOfferTime(""); setNote(""); }}>Tawarkan Waktu</Button>
                      <Button size="sm" variant="danger" onClick={() => { setChangeOffer(null); setNote(""); setRejectChangeId(c.id); }}>Tolak</Button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader title={<span className="flex items-center gap-1.5"><History className="h-4 w-4" /> Riwayat Keputusan (Audit)</span>} />
        <CardContent>
          <ol className="space-y-3">
            {data.decisions.map((d, i) => (
              <li key={i} className="flex gap-3 text-sm">
                <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-500" />
                <div>
                  <p className="font-semibold text-slate-800">{decisionActionLabel[d.action] ?? d.action}</p>
                  <p className="text-xs text-slate-500">
                    {d.actorLabel} · {fmtDateTime(new Date(d.createdAt))} WIB
                    {d.startAt ? ` · ${fmtDateTime(new Date(d.startAt))} WIB` : ""}
                  </p>
                  {d.note && <p className="mt-0.5 text-xs text-slate-600">{d.note}</p>}
                </div>
              </li>
            ))}
            {data.decisions.length === 0 && <p className="text-xs text-slate-400">Belum ada keputusan.</p>}
          </ol>
        </CardContent>
      </Card>

      {/* Dialog persetujuan alternatif */}
      <Dialog open={!!approveOpt} onClose={() => setApproveOpt(null)} title="Konfirmasi Persetujuan">
        <p className="text-sm text-slate-600">
          Setujui alternatif ini? Sistem akan <strong>memeriksa ulang</strong> benturan jadwal, buffer, kapasitas, dan agenda Anda di dalam transaksi database, lalu mengirim email ke ketua kelompok dan memperbarui kalender publik.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setApproveOpt(null)}>Batal</Button>
          <Button variant="success" loading={pending} onClick={() => run(() => approveOptionAction(data.id, approveOpt!), () => setApproveOpt(null))}>Ya, Setujui</Button>
        </div>
      </Dialog>

      <Dialog open={rejectOpen} onClose={() => setRejectOpen(false)} title="Tolak Pengajuan">
        <Field label="Alasan penolakan (wajib, dikirim ke mahasiswa)" required>
          <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="cth: Judul project belum sesuai cakupan mata kuliah." />
        </Field>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setRejectOpen(false)}>Batal</Button>
          <Button variant="danger" loading={pending} onClick={() => run(() => rejectRequestAction(data.id, note), () => setRejectOpen(false))}>Tolak Pengajuan</Button>
        </div>
      </Dialog>

      <Dialog open={reviseOpen} onClose={() => setReviseOpen(false)} title="Minta Revisi Alternatif Waktu">
        <Field label="Catatan revisi (wajib, dikirim ke mahasiswa)" required>
          <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="cth: Mohon pilih waktu pagi di hari Kamis, sesi siang sudah penuh." />
        </Field>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setReviseOpen(false)}>Batal</Button>
          <Button variant="warning" loading={pending} onClick={() => run(() => requestRevisionAction(data.id, note), () => setReviseOpen(false))}>Kirim Permintaan Revisi</Button>
        </div>
      </Dialog>

      <Dialog open={offerOpen} onClose={() => setOfferOpen(false)} title="Tawarkan Waktu Alternatif">
        <p className="mb-3 text-xs text-slate-500">Waktu di luar pilihan mahasiswa. Kelompok harus menerima penawaran ini melalui halaman pelacakan sebelum jadwal dikonfirmasi.</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tanggal" required><Input type="date" min={data.examStartDate} max={data.examEndDate} value={offerDate} onChange={(e) => setOfferDate(e.target.value)} /></Field>
          <Field label="Jam Mulai (WIB)" required><Input type="time" value={offerTime} onChange={(e) => setOfferTime(e.target.value)} /></Field>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOfferOpen(false)}>Batal</Button>
          <Button variant="navy" loading={pending} onClick={() => run(() => offerTimeAction(data.id, offerDate, offerTime), () => setOfferOpen(false))}>Kirim Penawaran</Button>
        </div>
      </Dialog>

      <Dialog open={!!changeOffer} onClose={() => setChangeOffer(null)} title="Tawarkan Waktu Pengganti">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Tanggal" required><Input type="date" min={data.examStartDate} max={data.examEndDate} value={offerDate} onChange={(e) => setOfferDate(e.target.value)} /></Field>
          <Field label="Jam Mulai (WIB)" required><Input type="time" value={offerTime} onChange={(e) => setOfferTime(e.target.value)} /></Field>
        </div>
        <div className="mt-3">
          <Field label="Catatan (opsional)"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setChangeOffer(null)}>Batal</Button>
          <Button variant="navy" loading={pending} onClick={() => run(() => resolveChangeAction(changeOffer!, "offer", { note, date: offerDate, time: offerTime }), () => setChangeOffer(null))}>Kirim Penawaran</Button>
        </div>
      </Dialog>

      <RejectChangeDialog
        id={rejectChangeId}
        onClose={() => setRejectChangeId(null)}
        run={run}
        pending={pending}
      />
    </div>
  );
}

function RejectChangeDialog({ id, onClose, run, pending }: { id: string | null; onClose: () => void; run: (fn: () => Promise<{ ok: boolean; error?: string; message?: string }>, close?: () => void) => void; pending: boolean }) {
  const [note, setNote] = useState("");
  return (
    <Dialog open={!!id} onClose={onClose} title="Tolak Permintaan Perubahan">
      <Field label="Catatan penolakan (wajib)" required>
        <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>Batal</Button>
        <Button variant="danger" loading={pending} onClick={() => run(() => resolveChangeAction(id!, "reject", { note }), onClose)}>Tolak Perubahan</Button>
      </div>
    </Dialog>
  );
}
