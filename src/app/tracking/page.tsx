"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarCheck2, Search } from "lucide-react";
import { Button, Card, CardContent, Field, Input, Alert } from "@/components/ui";
import { trackLookupAction } from "@/lib/actions/tracking";

export default function TrackingLookupPage() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [code, setCode] = useState("");
  const [token, setToken] = useState("");
  const [error, setError] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const fd = new FormData();
    fd.set("code", code);
    fd.set("token", token);
    startTransition(async () => {
      const res = await trackLookupAction(fd);
      if (res.ok && res.data) router.push(res.data.path);
      else if (!res.ok) setError(res.error);
    });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0f2a52] text-blue-300">
            <CalendarCheck2 className="h-6 w-6" />
          </div>
          <h1 className="mt-3 text-xl font-extrabold text-slate-900">Lacak Pengajuan Jadwal</h1>
          <p className="mt-1 text-sm text-slate-500">Masukkan kode referensi dan token pelacakan rahasia dari email / halaman konfirmasi pengajuan.</p>
        </div>
        <Card>
          <CardContent>
            <form onSubmit={submit} className="space-y-4">
              {error && <Alert tone="error">{error}</Alert>}
              <Field label="Kode Referensi" required>
                <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="PS-XXXXXX" className="font-mono" required />
              </Field>
              <Field label="Token Pelacakan" required help="Token bersifat rahasia. Kode referensi saja tidak cukup untuk mengakses data pengajuan.">
                <Input value={token} onChange={(e) => setToken(e.target.value)} placeholder="Tempel token dari tautan pelacakan" required />
              </Field>
              <Button type="submit" variant="navy" className="w-full" loading={pending}>
                <Search className="h-4 w-4" /> Lacak Status
              </Button>
            </form>
          </CardContent>
        </Card>
        <p className="mt-4 text-center text-xs text-slate-400">
          <Link href="/" className="hover:text-blue-600">← Beranda</Link> · <Link href="/calendar" className="hover:text-blue-600">Kalender Publik</Link>
        </p>
      </div>
    </div>
  );
}