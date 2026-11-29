"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, XOctagon, Check, X } from "lucide-react";
import { Button, Card, CardContent, CardHeader, Dialog, Field, Input, Textarea, Alert, useToast, Badge } from "./ui";
import { OptionRows, type OptionInput } from "./submit-form";
import { respondRevisionAction, respondOfferAction, requestChangeAction, respondChangeOfferAction } from "@/lib/actions/tracking";
import { fmtRange } from "@/lib/time";
import { changeStatusLabel, changeStatusTone } from "@/lib/labels";

export interface TrackingData {
  code: string;
  token: string;
  status: string;
  duration: number;
  examStartDate: string;
  examEndDate: string;
  dailyStartTime: string;
  dailyEndTime: string;
  proposedStart: string | null;
  proposedEnd: string | null;
  hasActiveSchedule: boolean;
  changes: { id: string; type: string; reason: string; status: string; proposedStart: string | null; offeredStart: string | null; offeredEnd: string | null; lecturerNote: string | null }[];
}

export function TrackingActions({ d }: { d: TrackingData }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [options, setOptions] = useState<OptionInput[]>([{ date: "", time: "" }]);
  const [changeOpen, setChangeOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [newDate, setNewDate] = useState("");
  const [newTime, setNewTime] = useState("");

  function run(fn: () => Promise<{ ok: boolean; error?: string; message?: string }>, close?: () => void) {
    startTransition(async () => {
      const res = await fn();
      if (res.ok) { toast.push(res.message ?? "Berhasil.", "success"); close?.(); router.refresh(); }
      else toast.push(res.error ?? "Gagal.", "error");
    });
  }

  const activeChanges = d.changes.filter((c) => ["pending", "offered"].includes(c.status));
  const canModify = d.status === "approved" && d.hasActiveSchedule && activeChanges.length === 0;

  return (
    <div className="space-y-5">
      {d.status === "revision_requested" && (
        <Card>
          <CardHeader title="Kirim Alternatif Waktu Baru" desc="Dosen meminta revisi. Pilih 1–3 alternatif waktu baru sesuai catatan dosen." />
          <CardContent className="space-y-4">
            <OptionRows options={options} setOptions={setOptions} minDate={d.examStartDate} maxDate={d.examEndDate} duration={d.duration} />
            <Button variant="navy" loading={pending} onClick={() => {
              if (options.some((o) => !o.date || !o.time)) { toast.push("Lengkapi semua alternatif waktu.", "error"); return; }
              run(() => respondRevisionAction(d.code, d.token, options));
            }}>
              Kirim Alternatif Baru
            </Button>
          </CardContent>
        </Card>
      )}

      {d.proposedStart && d.proposedEnd && (
        <Card>
          <CardHeader title="Penawaran Waktu dari Dosen" desc="Dosen menawarkan waktu di luar pilihan Anda. Tentukan tanggapan Anda." />
          <CardContent className="space-y-4">
            <Alert tone="info"><strong>Waktu ditawarkan:</strong> {fmtRange(new Date(d.proposedStart), new Date(d.proposedEnd))}</Alert>
            <div className="flex flex-wrap gap-2">
              <Button variant="success" loading={pending} onClick={() => run(() => respondOfferAction(d.code, d.token, true))}><Check className="h-4 w-4" /> Terima Waktu Ini</Button>
              <Button variant="outline" loading={pending} onClick={() => run(() => respondOfferAction(d.code, d.token, false))}><X className="h-4 w-4" /> Tolak</Button>
            </div>
          </CardContent>
        </Card>
      )}

      {activeChanges.length > 0 && (
        <Card>
          <CardHeader title="Permintaan Perubahan Anda" />
          <CardContent className="space-y-3">
            {activeChanges.map((c) => (
              <div key={c.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-center gap-2">
                  <Badge tone={c.type === "cancel" ? "red" : "blue"}>{c.type === "cancel" ? "Pembatalan" : "Perubahan Jadwal"}</Badge>
                  <Badge tone={changeStatusTone[c.status]}>{changeStatusLabel[c.status]}</Badge>
                </div>
                <p className="mt-1.5 text-xs text-slate-600">Alasan: {c.reason}</p>
                {c.status === "offered" && c.offeredStart && c.offeredEnd && (
                  <div className="mt-3 space-y-2">
                    <Alert tone="info"><strong>Dosen menawarkan waktu pengganti:</strong> {fmtRange(new Date(c.offeredStart), new Date(c.offeredEnd))}</Alert>
                    <div className="flex gap-2">
                      <Button size="sm" variant="success" loading={pending} onClick={() => run(() => respondChangeOfferAction(d.code, d.token, c.id, true))}><Check className="h-3.5 w-3.5" /> Terima</Button>
                      <Button size="sm" variant="outline" loading={pending} onClick={() => run(() => respondChangeOfferAction(d.code, d.token, c.id, false))}><X className="h-3.5 w-3.5" /> Tolak</Button>
                    </div>
                  </div>
                )}
                {c.status === "pending" && <p className="mt-2 text-xs text-amber-600">Menunggu keputusan dosen. Jadwal lama tetap berlaku.</p>}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {canModify && (
        <Card>
          <CardHeader title="Perubahan & Pembatalan" desc="Perubahan hanya berlaku setelah disetujui dosen; jadwal lama tetap tampil sampai persetujuan." />
          <CardContent className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => { setReason(""); setNewDate(""); setNewTime(""); setChangeOpen(true); }}><CalendarPlus className="h-4 w-4" /> Minta Perubahan Jadwal</Button>
            <Button variant="outline" className="text-red-600" onClick={() => { setReason(""); setCancelOpen(true); }}><XOctagon className="h-4 w-4" /> Ajukan Pembatalan</Button>
          </CardContent>
        </Card>
      )}

      <Dialog open={changeOpen} onClose={() => setChangeOpen(false)} title="Minta Perubahan Jadwal">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tanggal Baru" required><Input type="date" min={d.examStartDate} max={d.examEndDate} value={newDate} onChange={(e) => setNewDate(e.target.value)} /></Field>
            <Field label="Jam Mulai (WIB)" required><Input type="time" value={newTime} onChange={(e) => setNewTime(e.target.value)} /></Field>
          </div>
          <Field label="Alasan Perubahan" required><Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Jelaskan alasan permintaan perubahan jadwal" /></Field>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setChangeOpen(false)}>Batal</Button>
          <Button loading={pending} onClick={() => run(() => requestChangeAction(d.code, d.token, { type: "reschedule", reason, date: newDate, time: newTime }), () => setChangeOpen(false))}>Kirim Permintaan</Button>
        </div>
      </Dialog>

      <Dialog open={cancelOpen} onClose={() => setCancelOpen(false)} title="Ajukan Pembatalan">
        <Field label="Alasan Pembatalan" required>
          <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Jelaskan alasan pembatalan jadwal ujian" />
        </Field>
        <p className="mt-2 text-xs text-slate-500">Pembatalan harus disetujui dosen. Jadwal tetap berlaku sampai pembatalan disetujui.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setCancelOpen(false)}>Batal</Button>
          <Button variant="danger" loading={pending} onClick={() => run(() => requestChangeAction(d.code, d.token, { type: "cancel", reason }), () => setCancelOpen(false))}>Ajukan Pembatalan</Button>
        </div>
      </Dialog>
    </div>
  );
}