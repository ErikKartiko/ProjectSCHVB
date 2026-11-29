"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, UserCircle } from "lucide-react";
import { Card, CardContent, CardHeader, Field, Input, Button, PageHeader, useToast, Alert } from "./ui";
import { changePasswordAction, updateProfileAction } from "@/lib/actions/auth";

export function AccountSettings({ name, email, roleLabel, nidn }: { name: string; email: string; roleLabel: string; nidn?: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [newName, setNewName] = useState(name);
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");

  function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    const fd = new FormData();
    fd.set("name", newName);
    startTransition(async () => {
      const res = await updateProfileAction(fd);
      if (res.ok) { toast.push(res.message ?? "Tersimpan.", "success"); router.refresh(); }
      else toast.push(res.error, "error");
    });
  }

  function savePassword(e: React.FormEvent) {
    e.preventDefault();
    if (next !== confirm) { toast.push("Konfirmasi password baru tidak sama.", "error"); return; }
    const fd = new FormData();
    fd.set("currentPassword", cur);
    fd.set("newPassword", next);
    startTransition(async () => {
      const res = await changePasswordAction(fd);
      if (res.ok) { toast.push(res.message ?? "Tersimpan.", "success"); setCur(""); setNext(""); setConfirm(""); }
      else toast.push(res.error, "error");
    });
  }

  return (
    <div>
      <PageHeader title="Pengaturan Akun" desc="Kelola profil dan keamanan akun Anda." />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title={<span className="flex items-center gap-1.5"><UserCircle className="h-4 w-4" /> Profil</span>} desc={`${roleLabel}${nidn ? ` · NIDN ${nidn}` : ""}`} />
          <CardContent>
            <form onSubmit={saveProfile} className="space-y-4">
              <Field label="Email (tidak dapat diubah)"><Input value={email} disabled /></Field>
              <Field label="Nama Lengkap" required><Input value={newName} onChange={(e) => setNewName(e.target.value)} required /></Field>
              <Button type="submit" loading={pending}>Simpan Profil</Button>
            </form>
          </CardContent>
        </Card>
        <Card>
          <CardHeader title={<span className="flex items-center gap-1.5"><KeyRound className="h-4 w-4" /> Ganti Password</span>} desc="Gunakan password kuat minimal 8 karakter." />
          <CardContent>
            <form onSubmit={savePassword} className="space-y-4">
              <Field label="Password Saat Ini" required><Input type="password" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" required /></Field>
              <Field label="Password Baru" required><Input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" required minLength={8} /></Field>
              <Field label="Konfirmasi Password Baru" required><Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required /></Field>
              <Button type="submit" variant="navy" loading={pending}>Ganti Password</Button>
            </form>
            <Alert tone="warning">Jika Anda masih memakai password demo, segera ganti sebelum aplikasi digunakan secara production.</Alert>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}