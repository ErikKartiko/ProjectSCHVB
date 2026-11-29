"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Copy, RefreshCw, Trash2, ExternalLink, CheckCircle2, Pencil } from "lucide-react";
import { Button, Card, CardContent, CardHeader, Badge, Dialog, EmptyState, Field, Input, Select, TableWrap, Td, Th, PageHeader, useToast, Alert, Textarea } from "./ui";
import { sessionStatusLabel, sessionStatusTone, requestStatusLabel, requestStatusTone } from "@/lib/labels";
import { fmtDateInput, fmtRange, jktParts } from "@/lib/time";
import {
  createSessionAction, updateSessionAction, setSessionStatusAction, regenerateLinkAction,
  deleteSessionAction, setGroupDurationAction,
} from "@/lib/actions/sessions";
import { completeScheduleAction } from "@/lib/actions/decisions";

export interface SessionRow {
  id: string;
  name: string;
  description: string;
  offeringId: string;
  courseName: string;
  courseCode: string;
  className: string;
  periodLabel: string;
  status: string;
  token: string | null;
  groupCount: number;
  pendingCount: number;
  maxGroups: number;
  submissionStart: string;
  submissionEnd: string;
  examStartDate: string;
  examEndDate: string;
  dailyStartTime: string;
  dailyEndTime: string;
  durationMinutes: number | null;
  bufferMinutes: number | null;
  effectiveDuration: number;
  effectiveBuffer: number;
  location: string;
  meetingUrl: string;
}

interface FormState {
  offeringId: string;
  name: string;
  description: string;
  submissionStartDate: string;
  submissionStartTime: string;
  submissionEndDate: string;
  submissionEndTime: string;
  examStartDate: string;
  examEndDate: string;
  dailyStartTime: string;
  dailyEndTime: string;
  durationMinutes: string;
  bufferMinutes: string;
  maxGroups: string;
  location: string;
  meetingUrl: string;
  status: "draft" | "open";
}

function emptyForm(offeringId: string): FormState {
  return {
    offeringId, name: "", description: "",
    submissionStartDate: "", submissionStartTime: "08:00", submissionEndDate: "", submissionEndTime: "17:00",
    examStartDate: "", examEndDate: "", dailyStartTime: "08:00", dailyEndTime: "17:00",
    durationMinutes: "", bufferMinutes: "", maxGroups: "20", location: "", meetingUrl: "", status: "draft",
  };
}

function rowToForm(r: SessionRow): FormState {
  const ss = jktParts(new Date(r.submissionStart));
  const se = jktParts(new Date(r.submissionEnd));
  return {
    offeringId: r.offeringId, name: r.name, description: r.description,
    submissionStartDate: ss.date, submissionStartTime: ss.time, submissionEndDate: se.date, submissionEndTime: se.time,
    examStartDate: r.examStartDate, examEndDate: r.examEndDate, dailyStartTime: r.dailyStartTime, dailyEndTime: r.dailyEndTime,
    durationMinutes: r.durationMinutes?.toString() ?? "", bufferMinutes: r.bufferMinutes?.toString() ?? "",
    maxGroups: String(r.maxGroups), location: r.location, meetingUrl: r.meetingUrl,
    status: r.status === "open" ? "open" : "draft",
  };
}

function toPayload(f: FormState) {
  return {
    ...f,
    durationMinutes: f.durationMinutes === "" ? null : Number(f.durationMinutes),
    bufferMinutes: f.bufferMinutes === "" ? null : Number(f.bufferMinutes),
    maxGroups: Number(f.maxGroups),
  };
}

function SessionFormFields({ f, setF, offerings, isEdit }: { f: FormState; setF: (f: FormState) => void; offerings: { id: string; label: string }[]; isEdit: boolean }) {
  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {!isEdit && (
        <div className="sm:col-span-2">
          <Field label="Penawaran Mata Kuliah (kelas Anda)" required>
            <Select value={f.offeringId} onChange={set("offeringId")}>
              <option value="">— Pilih —</option>
              {offerings.map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </Select>
          </Field>
        </div>
      )}
      <Field label="Nama Sesi" required>
        <Input placeholder="cth: Ujian Project Akhir Semester" value={f.name} onChange={set("name")} />
      </Field>
      <Field label="Status Awal">
        <Select value={f.status} onChange={set("status")}>
          <option value="draft">Draf (belum menerima pengajuan)</option>
          <option value="open">Dibuka (menerima pengajuan)</option>
        </Select>
      </Field>
      <div className="sm:col-span-2">
        <Field label="Deskripsi">
          <Textarea rows={2} value={f.description} onChange={set("description")} />
        </Field>
      </div>
      <Field label="Mulai Pengajuan" required>
        <div className="flex gap-2">
          <Input type="date" value={f.submissionStartDate} onChange={set("submissionStartDate")} />
          <Input type="time" className="w-28" value={f.submissionStartTime} onChange={set("submissionStartTime")} />
        </div>
      </Field>
      <Field label="Batas Akhir Pengajuan" required>
        <div className="flex gap-2">
          <Input type="date" value={f.submissionEndDate} onChange={set("submissionEndDate")} />
          <Input type="time" className="w-28" value={f.submissionEndTime} onChange={set("submissionEndTime")} />
        </div>
      </Field>
      <Field label="Mulai Pelaksanaan Ujian" required>
        <Input type="date" value={f.examStartDate} onChange={set("examStartDate")} />
      </Field>
      <Field label="Akhir Pelaksanaan Ujian" required>
        <Input type="date" value={f.examEndDate} onChange={set("examEndDate")} />
      </Field>
      <Field label="Jam Mulai Harian (WIB)" required>
        <Input type="time" value={f.dailyStartTime} onChange={set("dailyStartTime")} />
      </Field>
      <Field label="Jam Selesai Harian (WIB)" required>
        <Input type="time" value={f.dailyEndTime} onChange={set("dailyEndTime")} />
      </Field>
      <Field label="Durasi Ujian (menit)" help="Kosongkan untuk mewarisi durasi kelas/mata kuliah.">
        <Input type="number" min={1} max={480} value={f.durationMinutes} onChange={set("durationMinutes")} placeholder="Warisi default" />
      </Field>
      <Field label="Buffer Antarujian (menit)" help="Kosongkan untuk mewarisi buffer kelas.">
        <Input type="number" min={0} max={120} value={f.bufferMinutes} onChange={set("bufferMinutes")} placeholder="Warisi default" />
      </Field>
      <Field label="Maksimal Kelompok" required>
        <Input type="number" min={1} max={200} value={f.maxGroups} onChange={set("maxGroups")} />
      </Field>
      <Field label="Lokasi Ujian" required>
        <Input placeholder="cth: Lab. Komputasi 2" value={f.location} onChange={set("location")} />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Link Meeting Online (opsional)">
          <Input placeholder="https://meet..." value={f.meetingUrl} onChange={set("meetingUrl")} />
        </Field>
      </div>
    </div>
  );
}

export function SessionsManager({ offerings, sessions }: { offerings: { id: string; label: string }[]; sessions: SessionRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [createOpen, setCreateOpen] = useState(false);
  const [f, setF] = useState<FormState>(emptyForm(offerings[0]?.id ?? ""));
  const [regen, setRegen] = useState<SessionRow | null>(null);
  const [del, setDel] = useState<SessionRow | null>(null);

  function run(fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) {
    startTransition(async () => {
      const res = await fn();
      if (res.ok) {
        toast.push(res.message ?? "Berhasil.", "success");
        router.refresh();
      } else toast.push(res.error ?? "Gagal.", "error");
    });
  }

  function copyLink(token: string) {
    const url = `${window.location.origin}/submit/${token}`;
    navigator.clipboard.writeText(url).then(() => toast.push("Tautan pengajuan disalin.", "success"));
  }

  return (
    <div>
      <PageHeader
        title="Sesi Ujian Project"
        desc="Buat sesi ujian, bagikan tautan pengajuan, dan kelola statusnya."
        actions={
          <Button onClick={() => { setF(emptyForm(offerings[0]?.id ?? "")); setCreateOpen(true); }} disabled={offerings.length === 0}>
            <Plus className="h-4 w-4" /> Buat Sesi
          </Button>
        }
      />
      {offerings.length === 0 && (
        <Alert tone="warning">Belum ada penawaran mata kuliah yang diampu ke Anda. Hubungi administrator untuk menetapkan penawaran mata kuliah.</Alert>
      )}
      <Card className="mt-4">
        {sessions.length === 0 ? (
          <EmptyState title="Belum ada sesi ujian" desc="Klik Buat Sesi untuk membuat sesi ujian project pertama Anda." />
        ) : (
          <TableWrap>
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr>
                <Th>Sesi</Th><Th>Mata Kuliah</Th><Th>Periode Ujian</Th><Th>Kelompok</Th><Th>Status</Th><Th className="text-right">Aksi</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sessions.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/60">
                  <Td>
                    <Link href={`/dashboard/assessment-sessions/${s.id}`} className="font-semibold text-slate-900 hover:text-blue-600">{s.name}</Link>
                    <p className="text-xs text-slate-400">{s.periodLabel}</p>
                  </Td>
                  <Td>{s.courseCode} — {s.courseName} <span className="text-xs text-slate-400">Kelas {s.className}</span></Td>
                  <Td className="whitespace-nowrap text-xs">{fmtDateInput(s.examStartDate)} – {fmtDateInput(s.examEndDate)}</Td>
                  <Td>
                    <span className="font-semibold">{s.groupCount}</span>
                    <span className="text-xs text-slate-400">/{s.maxGroups}</span>
                    {s.pendingCount > 0 && <Badge tone="amber" className="ml-2">{s.pendingCount} pending</Badge>}
                  </Td>
                  <Td><Badge tone={sessionStatusTone[s.status]}>{sessionStatusLabel[s.status]}</Badge></Td>
                  <Td className="text-right">
                    <div className="flex flex-wrap justify-end gap-1">
                      {s.token && (
                        <Button variant="outline" size="sm" onClick={() => copyLink(s.token!)} title="Salin tautan pengajuan">
                          <Copy className="h-3.5 w-3.5" /> Tautan
                        </Button>
                      )}
                      {s.status === "draft" && <Button variant="success" size="sm" onClick={() => run(() => setSessionStatusAction(s.id, "open"))}>Buka</Button>}
                      {s.status === "open" && <Button variant="warning" size="sm" onClick={() => run(() => setSessionStatusAction(s.id, "closed"))}>Tutup</Button>}
                      {s.status === "closed" && (
                        <>
                          <Button variant="outline" size="sm" onClick={() => run(() => setSessionStatusAction(s.id, "open"))}>Buka Lagi</Button>
                          <Button variant="navy" size="sm" onClick={() => run(() => setSessionStatusAction(s.id, "completed"))}>Selesai</Button>
                        </>
                      )}
                      <Button variant="ghost" size="icon" onClick={() => setRegen(s)} title="Buat ulang tautan"><RefreshCw className="h-4 w-4" /></Button>
                      {s.groupCount === 0 && (
                        <Button variant="ghost" size="icon" className="text-red-500" onClick={() => setDel(s)} title="Hapus sesi"><Trash2 className="h-4 w-4" /></Button>
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} title="Buat Sesi Ujian" wide>
        <SessionFormFields f={f} setF={setF} offerings={offerings} isEdit={false} />
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setCreateOpen(false)}>Batal</Button>
          <Button loading={pending} onClick={() => run(async () => { const r = await createSessionAction(toPayload(f)); if (r.ok) setCreateOpen(false); return r; })}>Simpan Sesi</Button>
        </div>
      </Dialog>

      <Dialog open={!!regen} onClose={() => setRegen(null)} title="Buat Ulang Tautan Pengajuan">
        <p className="text-sm text-slate-600">Tautan lama akan <strong>tidak berlaku</strong> dan tautan baru dibuat. Bagikan tautan baru kepada mahasiswa. Lanjutkan?</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setRegen(null)}>Batal</Button>
          <Button variant="warning" loading={pending} onClick={() => run(async () => { const r = await regenerateLinkAction(regen!.id); setRegen(null); return r; })}>Buat Ulang</Button>
        </div>
      </Dialog>

      <Dialog open={!!del} onClose={() => setDel(null)} title="Hapus Sesi Ujian">
        <p className="text-sm text-slate-600">Sesi <strong>{del?.name}</strong> akan dihapus permanen. Lanjutkan?</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setDel(null)}>Batal</Button>
          <Button variant="danger" loading={pending} onClick={() => run(async () => { const r = await deleteSessionAction(del!.id); setDel(null); return r; })}>Hapus</Button>
        </div>
      </Dialog>
    </div>
  );
}

export interface GroupRow {
  groupId: string;
  name: string;
  projectTitle: string;
  leaderName: string;
  memberCount: number;
  durationMinutes: number | null;
  requestId: string | null;
  requestStatus: string | null;
  referenceCode: string | null;
  scheduleId: string | null;
  scheduleStart: string | null;
  scheduleEnd: string | null;
  scheduleStatus: string | null;
}

export function SessionDetail({ session: s, groups }: { session: SessionRow; groups: GroupRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [editOpen, setEditOpen] = useState(false);
  const [f, setF] = useState<FormState>(rowToForm(s));
  const [durations, setDurations] = useState<Record<string, string>>({});

  function run(fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) {
    startTransition(async () => {
      const res = await fn();
      if (res.ok) { toast.push(res.message ?? "Berhasil.", "success"); router.refresh(); }
      else toast.push(res.error ?? "Gagal.", "error");
    });
  }

  const link = s.token ? `${typeof window !== "undefined" ? window.location.origin : ""}/submit/${s.token}` : "";

  return (
    <div className="space-y-5">
      <PageHeader
        title={s.name}
        desc={`${s.courseCode} — ${s.courseName} · Kelas ${s.className} · ${s.periodLabel}`}
        actions={
          <>
            <Badge tone={sessionStatusTone[s.status]}>{sessionStatusLabel[s.status]}</Badge>
            <Button variant="outline" size="sm" onClick={() => { setF(rowToForm(s)); setEditOpen(true); }}><Pencil className="h-3.5 w-3.5" /> Ubah</Button>
            {s.status === "draft" && <Button variant="success" size="sm" onClick={() => run(() => setSessionStatusAction(s.id, "open"))}>Buka Pengajuan</Button>}
            {s.status === "open" && <Button variant="warning" size="sm" onClick={() => run(() => setSessionStatusAction(s.id, "closed"))}>Tutup Pengajuan</Button>}
            {s.status === "closed" && <Button variant="navy" size="sm" onClick={() => run(() => setSessionStatusAction(s.id, "completed"))}>Tandai Selesai</Button>}
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardContent className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <div><p className="text-xs font-semibold text-slate-400">Periode Pengajuan</p><p className="font-semibold">{fmtRange(new Date(s.submissionStart), new Date(s.submissionEnd))}</p></div>
            <div><p className="text-xs font-semibold text-slate-400">Periode Pelaksanaan</p><p className="font-semibold">{fmtDateInput(s.examStartDate)} – {fmtDateInput(s.examEndDate)}</p><p className="text-xs text-slate-500">Jam {s.dailyStartTime}–{s.dailyEndTime} WIB</p></div>
            <div><p className="text-xs font-semibold text-slate-400">Durasi Efektif / Buffer</p><p className="font-semibold">{s.effectiveDuration} menit / {s.effectiveBuffer} menit</p><p className="text-xs text-slate-500">{s.durationMinutes === null ? "Mewarisi durasi kelas" : "Durasi khusus sesi"}{s.bufferMinutes === null ? " · buffer kelas" : " · buffer khusus sesi"}</p></div>
            <div><p className="text-xs font-semibold text-slate-400">Kapasitas & Lokasi</p><p className="font-semibold">{s.groupCount}/{s.maxGroups} kelompok · {s.location}</p>{s.meetingUrl && <a className="text-xs text-blue-600 underline" href={s.meetingUrl} target="_blank">Link meeting</a>}</div>
            {s.description && <div className="sm:col-span-2"><p className="text-xs font-semibold text-slate-400">Deskripsi</p><p className="text-slate-600">{s.description}</p></div>}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Tautan Pengajuan Mahasiswa</p>
            {link ? (
              <>
                <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                  <code className="flex-1 overflow-x-auto whitespace-nowrap text-[11px] text-slate-600">{link}</code>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" className="flex-1" onClick={() => navigator.clipboard.writeText(link).then(() => toast.push("Tautan disalin.", "success"))}><Copy className="h-3.5 w-3.5" /> Salin</Button>
                  <Link href={`/submit/${s.token}`} target="_blank" className="flex-1"><Button size="sm" variant="outline" className="w-full"><ExternalLink className="h-3.5 w-3.5" /> Buka</Button></Link>
                </div>
                <p className="text-[11px] text-slate-400">Bagikan tautan ini ke mahasiswa. Mahasiswa tidak perlu akun.</p>
              </>
            ) : (
              <p className="text-xs text-slate-500">Tautan belum dibuat.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader title={`Kelompok Terdaftar (${groups.length})`} desc="Atur durasi khusus per kelompok; berlaku untuk persetujuan berikutnya." />
        {groups.length === 0 ? (
          <EmptyState title="Belum ada kelompok" desc="Bagikan tautan pengajuan agar kelompok dapat mendaftar." />
        ) : (
          <TableWrap>
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr><Th>Kelompok</Th><Th>Anggota</Th><Th>Status</Th><Th>Jadwal</Th><Th>Durasi Khusus</Th><Th className="text-right">Aksi</Th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {groups.map((g) => (
                <tr key={g.groupId}>
                  <Td>
                    <p className="font-semibold text-slate-900">{g.name}</p>
                    <p className="max-w-52 truncate text-xs text-slate-400" title={g.projectTitle}>{g.projectTitle}</p>
                    {g.referenceCode && <p className="font-mono text-[10px] text-slate-400">{g.referenceCode}</p>}
                  </Td>
                  <Td>{g.memberCount} orang<p className="text-xs text-slate-400">Ketua: {g.leaderName}</p></Td>
                  <Td>{g.requestStatus ? <Badge tone={requestStatusTone[g.requestStatus]}>{requestStatusLabel[g.requestStatus]}</Badge> : <Badge tone="gray">—</Badge>}</Td>
                  <Td className="text-xs">{g.scheduleStart && g.scheduleEnd ? fmtRange(new Date(g.scheduleStart), new Date(g.scheduleEnd)) : "—"}</Td>
                  <Td>
                    <div className="flex items-center gap-1.5">
                      <Input
                        type="number" min={1} max={480} className="h-8 w-20 text-xs"
                        placeholder={`${s.effectiveDuration}`}
                        value={durations[g.groupId] ?? g.durationMinutes?.toString() ?? ""}
                        onChange={(e) => setDurations((d) => ({ ...d, [g.groupId]: e.target.value }))}
                      />
                      <Button variant="outline" size="sm" onClick={() => {
                        const v = durations[g.groupId] ?? g.durationMinutes?.toString() ?? "";
                        run(() => setGroupDurationAction(g.groupId, v === "" ? null : Number(v)));
                      }}>Set</Button>
                    </div>
                  </Td>
                  <Td className="text-right">
                    <div className="flex justify-end gap-1">
                      {g.requestId && <Link href={`/dashboard/requests/${g.requestId}`}><Button variant="outline" size="sm">Detail</Button></Link>}
                      {g.scheduleId && g.scheduleStatus === "scheduled" && (
                        <Button variant="success" size="sm" onClick={() => run(() => completeScheduleAction(g.scheduleId!))} title="Tandai ujian selesai">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Selesai
                        </Button>
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>

      <Dialog open={editOpen} onClose={() => setEditOpen(false)} title="Ubah Sesi Ujian" wide>
        <SessionFormFields f={f} setF={setF} offerings={[]} isEdit />
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setEditOpen(false)}>Batal</Button>
          <Button loading={pending} onClick={() => run(async () => { const r = await updateSessionAction(s.id, toPayload(f)); if (r.ok) setEditOpen(false); return r; })}>Simpan Perubahan</Button>
        </div>
      </Dialog>
    </div>
  );
}