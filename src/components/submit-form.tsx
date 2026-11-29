"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Plus, Trash2, Copy, CheckCircle2, ExternalLink, Clock3 } from "lucide-react";
import { Button, Card, CardContent, CardHeader, Input, Field, Alert, useToast, Badge } from "./ui";
import { submitAction } from "@/lib/actions/submissions";
import { addMinutes, fmtTime, jktToUtc } from "@/lib/time";

export interface OptionInput {
  date: string;
  time: string;
}

export function OptionRows({
  options,
  setOptions,
  minDate,
  maxDate,
  duration,
  max = 3,
}: {
  options: OptionInput[];
  setOptions: (o: OptionInput[]) => void;
  minDate: string;
  maxDate: string;
  duration: number;
  max?: number;
}) {
  return (
    <div className="space-y-3">
      {options.map((o, i) => (
        <div key={i} className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-slate-50/50 p-3">
          <div className="flex-1 min-w-36">
            <Field label={`Alternatif ${i + 1} — Tanggal`} required>
              <Input type="date" min={minDate} max={maxDate} value={o.date} onChange={(e) => setOptions(options.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)))} />
            </Field>
          </div>
          <div className="w-32">
            <Field label="Jam Mulai (WIB)" required>
              <Input type="time" value={o.time} onChange={(e) => setOptions(options.map((x, j) => (j === i ? { ...x, time: e.target.value } : x)))} />
            </Field>
          </div>
          <div className="pb-2 text-xs text-slate-500">
            {o.date && o.time ? (
              <span className="flex items-center gap-1"><Clock3 className="h-3.5 w-3.5" /> s.d. {fmtTime(addMinutes(jktToUtc(o.date, o.time), duration))} ({duration} mnt)</span>
            ) : (
              <span>Durasi {duration} menit</span>
            )}
          </div>
          {options.length > 1 && (
            <Button variant="ghost" size="icon" className="text-red-500" onClick={() => setOptions(options.filter((_, j) => j !== i))} aria-label="Hapus alternatif">
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      ))}
      {options.length < max && (
        <Button variant="outline" size="sm" onClick={() => setOptions([...options, { date: "", time: "" }])}>
          <Plus className="h-3.5 w-3.5" /> Tambah Alternatif ({options.length}/{max})
        </Button>
      )}
    </div>
  );
}

export interface SubmitInfo {
  sessionName: string;
  examStartDate: string;
  examEndDate: string;
  dailyStartTime: string;
  dailyEndTime: string;
  durationMinutes: number;
  open: boolean;
  closedReason?: string;
}

export function SubmitForm({ token, info }: { token: string; info: SubmitInfo }) {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [form, setForm] = useState({
    groupName: "",
    projectTitle: "",
    projectDescription: "",
    leaderName: "",
    leaderNim: "",
    leaderEmail: "",
    leaderPhone: "",
  });
  const [members, setMembers] = useState<{ nim: string; name: string }[]>([]);
  const [options, setOptions] = useState<OptionInput[]>([{ date: "", time: "" }]);
  const [success, setSuccess] = useState<{ referenceCode: string; trackingToken: string; trackingPath: string } | null>(null);
  const [duplicate, setDuplicate] = useState<{ message: string; referenceCode?: string } | null>(null);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  function submit() {
    if (options.some((o) => !o.date || !o.time)) {
      toast.push("Lengkapi tanggal dan jam untuk setiap alternatif waktu.", "error");
      return;
    }
    startTransition(async () => {
      const res = await submitAction(token, { ...form, members, options });
      if (res.ok && res.data) {
        setSuccess(res.data);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (!res.ok && res.code === "DUPLICATE") {
        const data = res.data as { referenceCode?: string } | undefined;
        setDuplicate({ message: res.error, referenceCode: data?.referenceCode });
      } else if (!res.ok) {
        toast.push(res.error, "error");
      }
    });
  }

  function copy(text: string, label: string) {
    navigator.clipboard.writeText(text).then(() => toast.push(`${label} disalin.`, "success"));
  }

  if (success) {
    const fullUrl = typeof window !== "undefined" ? `${window.location.origin}${success.trackingPath}` : success.trackingPath;
    return (
      <Card>
        <CardContent className="space-y-5 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100">
            <CheckCircle2 className="h-8 w-8 text-emerald-600" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900">Pengajuan Berhasil Dikirim!</h2>
            <p className="mt-1 text-sm text-slate-500">Pengajuan Anda menunggu persetujuan dosen. Email konfirmasi telah diproses ke email ketua kelompok.</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold text-slate-500">KODE REFERENSI</p>
            <div className="mt-1 flex items-center justify-center gap-2">
              <span className="font-mono text-2xl font-extrabold tracking-wider text-[#0f2a52]">{success.referenceCode}</span>
              <Button variant="ghost" size="icon" onClick={() => copy(success.referenceCode, "Kode referensi")} aria-label="Salin kode">
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <Alert tone="warning">
            <strong>Simpan tautan pelacakan rahasia ini sekarang.</strong> Token hanya ditampilkan satu kali dan tidak dapat dipulihkan. Gunakan untuk memantau status, menanggapi revisi, atau meminta perubahan jadwal.
          </Alert>
          <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-left">
            <code className="flex-1 overflow-x-auto whitespace-nowrap text-xs text-blue-800">{fullUrl}</code>
            <Button variant="outline" size="sm" onClick={() => copy(fullUrl, "Tautan pelacakan")}>
              <Copy className="h-3.5 w-3.5" /> Salin
            </Button>
          </div>
          <Link href={success.trackingPath}>
            <Button variant="navy" className="w-full">
              Buka Halaman Pelacakan <ExternalLink className="h-4 w-4" />
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {duplicate && (
        <Alert tone="warning">
          <p className="font-semibold">{duplicate.message}</p>
          {duplicate.referenceCode && (
            <Link href={`/tracking/${duplicate.referenceCode}`} className="mt-2 inline-block font-bold text-blue-700 underline">
              Buka halaman pelacakan ({duplicate.referenceCode}) →
            </Link>
          )}
        </Alert>
      )}
      {!info.open && <Alert tone="error">{info.closedReason ?? "Sesi ini sedang tidak menerima pengajuan."}</Alert>}

      <Card>
        <CardHeader title="Data Kelompok" desc="Identitas kelompok dan project yang akan diujikan." />
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama Kelompok" required>
            <Input placeholder="cth: Kelompok 4" value={form.groupName} onChange={set("groupName")} maxLength={80} />
          </Field>
          <Field label="Judul Project" required>
            <Input placeholder="Judul project akhir" value={form.projectTitle} onChange={set("projectTitle")} maxLength={200} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Deskripsi Project">
              <textarea
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                rows={3}
                placeholder="Ringkasan singkat project (opsional)"
                value={form.projectDescription}
                onChange={set("projectDescription")}
                maxLength={2000}
              />
            </Field>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader title="Ketua Kelompok" desc="Email ketua digunakan untuk seluruh notifikasi resmi." />
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama Ketua" required>
            <Input value={form.leaderName} onChange={set("leaderName")} maxLength={100} />
          </Field>
          <Field label="NIM Ketua" required>
            <Input value={form.leaderNim} onChange={set("leaderNim")} maxLength={20} />
          </Field>
          <Field label="Email Ketua" required>
            <Input type="email" value={form.leaderEmail} onChange={set("leaderEmail")} placeholder="nama@student.univ.ac.id" />
          </Field>
          <Field label="Nomor Telepon">
            <Input value={form.leaderPhone} onChange={set("leaderPhone")} placeholder="08xxxxxxxxxx" maxLength={20} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader
          title="Anggota Kelompok"
          desc="Ketua otomatis tercatat sebagai anggota. NIM tidak boleh duplikat."
          action={
            members.length < 19 ? (
              <Button variant="outline" size="sm" onClick={() => setMembers([...members, { nim: "", name: "" }])}>
                <Plus className="h-3.5 w-3.5" /> Anggota
              </Button>
            ) : undefined
          }
        />
        <CardContent className="space-y-3">
          <div className="flex items-center gap-2 rounded-lg bg-blue-50/60 px-3 py-2 text-xs text-blue-800">
            <Badge tone="blue">Ketua</Badge> {form.leaderName || "(isi nama ketua di atas)"} — {form.leaderNim || "NIM"}
          </div>
          {members.length === 0 && <p className="text-xs text-slate-400">Belum ada anggota tambahan. Kelompok minimal beranggotakan ketua.</p>}
          {members.map((m, i) => (
            <div key={i} className="flex flex-wrap items-end gap-2">
              <div className="w-40">
                <Field label={`NIM Anggota ${i + 1}`} required>
                  <Input value={m.nim} onChange={(e) => setMembers(members.map((x, j) => (j === i ? { ...x, nim: e.target.value } : x)))} maxLength={20} />
                </Field>
              </div>
              <div className="min-w-44 flex-1">
                <Field label="Nama" required>
                  <Input value={m.name} onChange={(e) => setMembers(members.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} maxLength={100} />
                </Field>
              </div>
              <Button variant="ghost" size="icon" className="text-red-500" onClick={() => setMembers(members.filter((_, j) => j !== i))} aria-label="Hapus anggota">
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader
          title="Alternatif Waktu Ujian"
          desc={`Pilih 1–3 alternatif dalam periode ujian, jam ${info.dailyStartTime}–${info.dailyEndTime} WIB. Durasi otomatis ${info.durationMinutes} menit.`}
        />
        <CardContent className="space-y-4">
          <OptionRows options={options} setOptions={setOptions} minDate={info.examStartDate} maxDate={info.examEndDate} duration={info.durationMinutes} />
          <Alert tone="info">
            Waktu yang Anda pilih <strong>belum tentu disetujui</strong>. Dosen akan memeriksa benturan jadwal dan menyetujui salah satu alternatif, meminta revisi, atau menawarkan waktu lain.
          </Alert>
          <Button variant="navy" size="lg" className="w-full" onClick={submit} loading={pending} disabled={!info.open}>
            Kirim Pengajuan Jadwal
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}