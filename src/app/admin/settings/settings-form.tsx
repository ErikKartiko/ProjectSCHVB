"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Save } from "lucide-react";
import { Card, CardContent, CardHeader, Field, Input, Button, useToast } from "@/components/ui";
import { saveSettingsAction } from "@/lib/actions/admin";

export function SettingsForm({ institutionName, reminderHours }: { institutionName: string; reminderHours: number }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [name, setName] = useState(institutionName);
  const [hours, setHours] = useState(String(reminderHours));

  function save(e: React.FormEvent) {
    e.preventDefault();
    const fd = new FormData();
    fd.set("institutionName", name);
    fd.set("reminderHoursBefore", hours);
    startTransition(async () => {
      const res = await saveSettingsAction(fd);
      if (res.ok) { toast.push(res.message ?? "Tersimpan.", "success"); router.refresh(); }
      else toast.push(res.error, "error");
    });
  }

  return (
    <Card>
      <CardHeader title="Konfigurasi Umum" desc="Nama institusi tampil pada halaman publik dan template email." />
      <CardContent>
        <form onSubmit={save} className="space-y-4">
          <Field label="Nama Perguruan Tinggi" required>
            <Input value={name} onChange={(e) => setName(e.target.value)} required />
          </Field>
          <Field label="Pengingat Jadwal (jam sebelum pelaksanaan)" required help="Email pengingat dikirim oleh cron harian dengan dedupe agar tidak ganda.">
            <Input type="number" min={1} max={168} value={hours} onChange={(e) => setHours(e.target.value)} required />
          </Field>
          <Button type="submit" loading={pending}><Save className="h-4 w-4" /> Simpan Pengaturan</Button>
        </form>
      </CardContent>
    </Card>
  );
}