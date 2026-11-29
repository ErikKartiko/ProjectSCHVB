"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { Button, Dialog, Field, Input, useToast } from "@/components/ui";
import { updateOfferingDefaultsAction } from "@/lib/actions/sessions";

export function OfferingDefaultsEditor({ offering }: { offering: { id: string; label: string; durationMinutes: number; bufferMinutes: number } }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [duration, setDuration] = useState(String(offering.durationMinutes));
  const [buffer, setBuffer] = useState(String(offering.bufferMinutes));

  function save() {
    startTransition(async () => {
      const res = await updateOfferingDefaultsAction(offering.id, Number(duration), Number(buffer));
      if (res.ok) {
        toast.push(res.message ?? "Tersimpan.", "success");
        setOpen(false);
        router.refresh();
      } else toast.push(res.error, "error");
    });
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => { setDuration(String(offering.durationMinutes)); setBuffer(String(offering.bufferMinutes)); setOpen(true); }}>
        <Pencil className="h-3.5 w-3.5" /> Durasi
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`Durasi Default — ${offering.label}`}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Durasi Ujian (menit)" required help="Berlaku bila sesi/kelompok tidak mengatur durasi khusus.">
            <Input type="number" min={1} max={480} value={duration} onChange={(e) => setDuration(e.target.value)} />
          </Field>
          <Field label="Buffer Antarujian (menit)" required>
            <Input type="number" min={0} max={120} value={buffer} onChange={(e) => setBuffer(e.target.value)} />
          </Field>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>Batal</Button>
          <Button onClick={save} loading={pending}>Simpan</Button>
        </div>
      </Dialog>
    </>
  );
}