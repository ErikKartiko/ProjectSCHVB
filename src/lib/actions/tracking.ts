"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { clientIpFrom, rateLimit } from "@/lib/rate-limit";
import { getTrackingBundle, studentRespondRevision, studentRespondOffer, studentRequestChange, studentRespondChangeOffer } from "@/lib/services/submissions";
import { err, ok, type ActionResult } from "@/lib/utils";

export async function trackLookupAction(formData: FormData): Promise<ActionResult<{ path: string }>> {
  const ip = clientIpFrom(await headers());
  if (!rateLimit(`lookup:${ip}`, 10, 60_000)) return err("Terlalu banyak percobaan. Coba lagi dalam satu menit.");
  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  const token = String(formData.get("token") ?? "").trim();
  if (!code || !token) return err("Kode referensi dan token pelacakan wajib diisi.");
  const bundle = await getTrackingBundle(code, token, ip);
  if (!bundle) return err("Kode referensi atau token tidak valid.");
  return ok({ path: `/tracking/${code}?t=${encodeURIComponent(token)}` });
}

export async function respondRevisionAction(code: string, token: string, options: { date: string; time: string }[]): Promise<ActionResult> {
  const ip = clientIpFrom(await headers());
  const res = await studentRespondRevision(code, token, ip, options);
  revalidatePath(`/tracking/${code}`);
  revalidatePath("/dashboard", "layout");
  return res;
}

export async function respondOfferAction(code: string, token: string, accept: boolean): Promise<ActionResult> {
  const ip = clientIpFrom(await headers());
  const res = await studentRespondOffer(code, token, ip, accept);
  revalidatePath(`/tracking/${code}`);
  revalidatePath("/dashboard", "layout");
  return res;
}

export async function requestChangeAction(code: string, token: string, payload: unknown): Promise<ActionResult> {
  const ip = clientIpFrom(await headers());
  const res = await studentRequestChange(code, token, ip, payload);
  revalidatePath(`/tracking/${code}`);
  revalidatePath("/dashboard", "layout");
  return res;
}

export async function respondChangeOfferAction(code: string, token: string, changeId: string, accept: boolean): Promise<ActionResult> {
  const ip = clientIpFrom(await headers());
  const res = await studentRespondChangeOffer(code, token, ip, changeId, accept);
  revalidatePath(`/tracking/${code}`);
  revalidatePath("/dashboard", "layout");
  return res;
}