"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarCheck2, LogIn, FlaskConical } from "lucide-react";
import { Button, Card, CardContent, Field, Input, Alert } from "@/components/ui";
import { loginAction } from "@/lib/actions/auth";

export function LoginForm({ demoMode }: { demoMode: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const fd = new FormData();
    fd.set("email", email);
    fd.set("password", password);
    startTransition(async () => {
      const res = await loginAction(fd);
      if (res.ok && res.data) {
        router.push(res.data.role === "admin" ? "/admin" : "/dashboard");
        router.refresh();
      } else if (!res.ok) {
        setError(res.error);
      }
    });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0f2a52] p-4">
      <div
        className="pointer-events-none fixed inset-0 opacity-40"
        style={{
          backgroundImage:
            "radial-gradient(circle at 25% 25%, rgba(59,130,246,0.3) 0, transparent 45%), radial-gradient(circle at 75% 75%, rgba(37,99,235,0.25) 0, transparent 45%)",
        }}
      />
      <div className="relative w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-500/20 text-blue-300">
            <CalendarCheck2 className="h-6 w-6" />
          </div>
          <h1 className="mt-3 text-xl font-extrabold text-white">Project Scheduler</h1>
          <p className="text-sm text-slate-400">Masuk sebagai Dosen atau Administrator</p>
        </div>
        <Card>
          <CardContent>
            <form onSubmit={submit} className="space-y-4">
              {error && <Alert tone="error">{error}</Alert>}
              <Field label="Email" required>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@univ.ac.id" autoComplete="email" required />
              </Field>
              <Field label="Password" required>
                <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
              </Field>
              <Button type="submit" variant="navy" className="w-full" loading={pending}>
                <LogIn className="h-4 w-4" /> Masuk
              </Button>
            </form>
            <p className="mt-4 text-center text-xs text-slate-400">
              Mahasiswa tidak perlu akun — gunakan tautan pengajuan dari dosen atau{" "}
              <Link href="/tracking" className="font-semibold text-blue-600 hover:underline">halaman pelacakan</Link>.
            </p>
          </CardContent>
        </Card>
        {demoMode && (
          <Card className="mt-4 border-blue-400/30 bg-white/95">
            <CardContent className="text-xs">
              <p className="flex items-center gap-1.5 font-bold text-slate-700"><FlaskConical className="h-3.5 w-3.5 text-blue-600" /> Mode Demo (development)</p>
              <div className="mt-2 grid gap-1.5 text-slate-600">
                <p><strong>Admin:</strong> admin@demo.local / Admin123!</p>
                <p><strong>Dosen A:</strong> dosen.a@demo.local / Dosen123!</p>
                <p><strong>Dosen B:</strong> dosen.b@demo.local / Dosen123!</p>
                <p><strong>Tautan pengajuan demo:</strong> <Link className="text-blue-600 underline" href="/submit/demo-pbo-2026">/submit/demo-pbo-2026</Link></p>
                <p><strong>Pelacakan demo:</strong> <Link className="text-blue-600 underline" href="/tracking/PS-DEMO02?t=demo-token-kelompok-2">PS-DEMO02 (pending)</Link></p>
              </div>
              <p className="mt-2 text-[10px] text-amber-600">Password demo wajib diganti sebelum production (DEMO_MODE=false).</p>
            </CardContent>
          </Card>
        )}
        <p className="mt-4 text-center text-xs text-slate-500">
          <Link href="/" className="hover:text-slate-300">← Kembali ke beranda</Link>
        </p>
      </div>
    </div>
  );
}