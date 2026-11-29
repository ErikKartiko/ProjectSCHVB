import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function escapeHtml(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export type ActionResult<T = unknown> =
  | { ok: true; message?: string; data?: T }
  | { ok: false; error: string; code?: string; data?: unknown };

export function err(error: string, code?: string): ActionResult<never> {
  return { ok: false, error, code };
}

export function ok<T>(data?: T, message?: string): ActionResult<T> {
  return { ok: true, data, message };
}

/** Ubah error DB menjadi pesan aman tanpa membocorkan detail internal */
export function dbErrorMessage(e: unknown, fallback: string): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (msg.includes("duplicate key") || msg.includes("unique constraint")) {
    return "Data duplikat: nilai unik sudah digunakan.";
  }
  if (msg.includes("foreign key constraint")) {
    return "Data sedang digunakan oleh data lain dan tidak dapat dihapus/diubah.";
  }
  if (msg.includes("no_lecturer_overlap") || msg.includes("conflicting key value")) {
    return "Jadwal tidak dapat disetujui karena berbenturan dengan agenda atau jadwal ujian dosen.";
  }
  return fallback;
}