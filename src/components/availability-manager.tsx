"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { Button, Card, Badge, Dialog, EmptyState, Field, Input, Select, Textarea, TableWrap, Td, Th, PageHeader, useToast } from "./ui";
import { availabilityKindLabel } from "@/lib/labels";
import { fmtDateInput } from "@/lib/time";
import { saveAvailabilityAction, deleteAvailabilityAction } from "@/lib/actions/availability";

export interface AvailabilityRow {
  id: string;
  title: string;
  kind: string;
  date: string;
  startTime: string;
  endTime: string;
  note: string;
}

const KINDS = ["mengajar", "rapat", "seminar", "penelitian", "tugas_fakultas", "luar_kampus", "pribadi", "lainnya"];

export function AvailabilityManager({ items }: { items: AvailabilityRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<AvailabilityRow | null>(null);
  const [deleting, setDeleting] = useState<AvailabilityRow | null>(null);
  const [f, setF] = useState({ title: "", kind: "rapat", date: "", startTime: "08:00", endTime: "10:00", note: "" });

  function openCreate() {
    setF({ title: "", kind: "rapat", date: "", startTime: "08:00", endTime: "10:00", note: "" });
    setEditing(null);
    setOpen(true);
  }
  function openEdit(r: AvailabilityRow) {
    setF({ title: r.title, kind: r.kind, date: r.date, startTime: r.startTime, endTime: r.endTime, note: r.note });
    setEditing(r);
    setOpen(true);
  }
  function run(fn: () => Promise<{ ok: boolean; error?: string; message?: string }>, close?: () => void) {
    startTransition(async () => {
      const res = await fn();
      if (res.ok) { toast.push(res.message ?? "Berhasil.", "success"); close?.(); router.refresh(); }
      else toast.push(res.error ?? "Gagal.", "error");
    });
  }

  return (
    <div>
      <PageHeader
        title="Agenda Saya"
        desc="Waktu tidak tersedia (mengajar, rapat, dll). Sistem menolak persetujuan ujian yang bentrok dengan agenda ini."
        actions={<Button onClick={openCreate}><Plus className="h-4 w-4" /> Tambah Agenda</Button>}
      />
      <Card>
        {items.length === 0 ? (
          <EmptyState title="Belum ada agenda" desc="Tambahkan agenda agar sistem dapat mencegah benturan jadwal ujian." />
        ) : (
          <TableWrap>
            <thead className="border-b border-slate-100 bg-slate-50/60">
              <tr><Th>Kegiatan</Th><Th>Jenis</Th><Th>Tanggal</Th><Th>Waktu (WIB)</Th><Th>Keterangan</Th><Th className="text-right">Aksi</Th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/60">
                  <Td className="font-semibold text-slate-900">{r.title}</Td>
                  <Td><Badge tone={r.kind === "pribadi" || r.kind === "lainnya" ? "gray" : "red"}>{availabilityKindLabel[r.kind]}</Badge></Td>
                  <Td className="whitespace-nowrap">{fmtDateInput(r.date)}</Td>
                  <Td>{r.startTime}–{r.endTime}</Td>
                  <Td className="max-w-56 truncate text-xs text-slate-500">{r.note || "—"}</Td>
                  <Td className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(r)} aria-label="Ubah"><Pencil className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" className="text-red-500" onClick={() => setDeleting(r)} aria-label="Hapus"><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Card>

      <Dialog open={open} onClose={() => setOpen(false)} title={editing ? "Ubah Agenda" : "Tambah Agenda"}>
        <div className="space-y-4">
          <Field label="Judul Kegiatan" required><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="cth: Rapat Senat Fakultas" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Jenis Kegiatan" required>
              <Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
                {KINDS.map((k) => <option key={k} value={k}>{availabilityKindLabel[k]}</option>)}
              </Select>
            </Field>
            <Field label="Tanggal" required><Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
            <Field label="Mulai (WIB)" required><Input type="time" value={f.startTime} onChange={(e) => setF({ ...f, startTime: e.target.value })} /></Field>
            <Field label="Selesai (WIB)" required><Input type="time" value={f.endTime} onChange={(e) => setF({ ...f, endTime: e.target.value })} /></Field>
          </div>
          <Field label="Keterangan"><Textarea rows={2} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>Batal</Button>
          <Button loading={pending} onClick={() => run(() => saveAvailabilityAction(f, editing?.id), () => setOpen(false))}>Simpan</Button>
        </div>
      </Dialog>

      <Dialog open={!!deleting} onClose={() => setDeleting(null)} title="Hapus Agenda">
        <p className="text-sm text-slate-600">Hapus agenda <strong>{deleting?.title}</strong>? Slot waktu tersebut kembali dipertimbangkan tersedia untuk ujian.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setDeleting(null)}>Batal</Button>
          <Button variant="danger" loading={pending} onClick={() => run(() => deleteAvailabilityAction(deleting!.id), () => setDeleting(null))}>Hapus</Button>
        </div>
      </Dialog>
    </div>
  );
}