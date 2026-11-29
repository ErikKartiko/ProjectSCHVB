import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { scryptSync, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { users, userSessions, type User } from "@/db/schema";
import { randomToken, hashToken } from "./tokens";

const COOKIE = "ps_session";
const SESSION_DAYS = 7;

// Hash password dengan scrypt (salt unik per password). Supabase Auth dapat
// menjadi pengganti di deployment lanjutan (lihat README) tanpa perubahan skema.
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const key = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${key}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [algo, salt, key] = stored.split("$");
  if (algo !== "scrypt" || !salt || !key) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(key, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

export async function createSession(userId: string): Promise<void> {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.insert(userSessions).values({ tokenHash: hashToken(token), userId, expiresAt });
  const store = await cookies();
  store.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax", // proteksi CSRF dasar; Server Actions Next.js juga memvalidasi origin
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
    secure: process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://") ?? false,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) {
    await db.delete(userSessions).where(eq(userSessions.tokenHash, hashToken(token)));
    store.delete(COOKIE);
  }
}

export const getCurrentUser = cache(async (): Promise<User | null> => {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (!token) return null;
  const rows = await db
    .select({ u: users })
    .from(userSessions)
    .innerJoin(users, eq(userSessions.userId, users.id))
    .where(and(eq(userSessions.tokenHash, hashToken(token)), gt(userSessions.expiresAt, new Date()), eq(users.isActive, true)))
    .limit(1);
  return rows[0]?.u ?? null;
});

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireLecturer(): Promise<User> {
  const user = await requireUser();
  if (user.role !== "lecturer") redirect("/admin");
  return user;
}

export async function requireAdmin(): Promise<User> {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/dashboard");
  return user;
}