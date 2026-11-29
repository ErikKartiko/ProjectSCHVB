"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, destroySession, getCurrentUser, hashPassword, verifyPassword } from "@/lib/auth";
import { loginSchema, passwordChangeSchema, firstIssue } from "@/lib/validators";
import { err, ok, type ActionResult } from "@/lib/utils";
import { rateLimit, clientIpFrom } from "@/lib/rate-limit";
import { logActivity } from "@/lib/activity";

export async function loginAction(formData: FormData): Promise<ActionResult<{ role: string }>> {
  const ip = clientIpFrom(await headers());
  if (!rateLimit(`login:${ip}`, 10, 60_000)) return err("Terlalu banyak percobaan login. Coba lagi dalam satu menit.");
  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return err(firstIssue(parsed.error));
  const rows = await db.select().from(users).where(eq(users.email, parsed.data.email.toLowerCase())).limit(1);
  const user = rows[0];
  if (!user || !user.isActive || !verifyPassword(parsed.data.password, user.passwordHash)) {
    return err("Email atau password salah.");
  }
  await createSession(user.id);
  await logActivity({ actorId: user.id, actorLabel: user.name, action: "login", entityType: "user", entityId: user.id });
  return ok({ role: user.role });
}

export async function logoutAction(): Promise<void> {
  const user = await getCurrentUser();
  if (user) await logActivity({ actorId: user.id, actorLabel: user.name, action: "logout", entityType: "user", entityId: user.id });
  await destroySession();
  redirect("/login");
}

export async function changePasswordAction(formData: FormData): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return err("Sesi berakhir. Silakan login ulang.");
  const parsed = passwordChangeSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
  });
  if (!parsed.success) return err(firstIssue(parsed.error));
  if (!verifyPassword(parsed.data.currentPassword, user.passwordHash)) return err("Password saat ini salah.");
  await db.update(users).set({ passwordHash: hashPassword(parsed.data.newPassword) }).where(eq(users.id, user.id));
  await logActivity({ actorId: user.id, actorLabel: user.name, action: "change_password", entityType: "user", entityId: user.id });
  return ok(undefined, "Password berhasil diubah.");
}

export async function updateProfileAction(formData: FormData): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return err("Sesi berakhir. Silakan login ulang.");
  const name = String(formData.get("name") ?? "").trim();
  if (name.length < 3 || name.length > 120) return err("Nama harus 3–120 karakter.");
  await db.update(users).set({ name }).where(eq(users.id, user.id));
  await logActivity({ actorId: user.id, actorLabel: name, action: "update_profile", entityType: "user", entityId: user.id });
  return ok(undefined, "Profil diperbarui.");
}