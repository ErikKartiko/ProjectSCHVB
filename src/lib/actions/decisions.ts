"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { scheduleChangeRequests, scheduleOptions } from "@/db/schema";
import { requireLecturer } from "@/lib/auth";
import { loadRequestBundle, approveRequest, rejectRequest, requestRevision, offerTime, completeSchedule, resolveChangeRequest } from "@/lib/services/scheduling";
import { noteSchema, dateStr, timeStr } from "@/lib/validators";
import { jktToUtc } from "@/lib/time";
import { err, type ActionResult } from "@/lib/utils";
import type { User } from "@/db/schema";

async function ownedBundle(requestId: string, user: User) {
  const bundle = await loadRequestBundle(db, requestId);
  if (!bundle || bundle.session.lecturerId !== user.id) return null;
  return bundle;
}

function afterDecision() {
  revalidatePath("/dashboard", "layout");
  revalidatePath("/calendar");
}

export async function approveOptionAction(requestId: string, optionId: string): Promise<ActionResult> {
  const user = await requireLecturer();
  const bundle = await ownedBundle(requestId, user);
  if (!bundle) return err("Pengajuan tidak ditemukan atau bukan milik Anda.");
  const option = await db.select().from(scheduleOptions).where(eq(scheduleOptions.id, optionId)).limit(1);
  if (!option[0] || option[0].requestId !== requestId) return err("Alternatif waktu tidak ditemukan.");
  const res = await approveRequest({
    actor: { id: user.id, label: user.name },
    requestId,
    startAt: option[0].startAt,
    source: "option",
    decision: "approve",
  });
  afterDecision();
  return res;
}

export async function rejectRequestAction(requestId: string, note: string): Promise<ActionResult> {
  const user = await requireLecturer();
  const bundle = await ownedBundle(requestId, user);
  if (!bundle) return err("Pengajuan tidak ditemukan atau bukan milik Anda.");
  const parsed = noteSchema.safeParse(note);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? "Alasan wajib diisi.");
  const res = await rejectRequest({ id: user.id, label: user.name }, requestId, parsed.data);
  afterDecision();
  return res;
}

export async function requestRevisionAction(requestId: string, note: string): Promise<ActionResult> {
  const user = await requireLecturer();
  const bundle = await ownedBundle(requestId, user);
  if (!bundle) return err("Pengajuan tidak ditemukan atau bukan milik Anda.");
  const parsed = noteSchema.safeParse(note);
  if (!parsed.success) return err(parsed.error.issues[0]?.message ?? "Catatan revisi wajib diisi.");
  const res = await requestRevision({ id: user.id, label: user.name }, requestId, parsed.data);
  afterDecision();
  return res;
}

export async function offerTimeAction(requestId: string, date: string, time: string): Promise<ActionResult> {
  const user = await requireLecturer();
  const bundle = await ownedBundle(requestId, user);
  if (!bundle) return err("Pengajuan tidak ditemukan atau bukan milik Anda.");
  if (!dateStr.safeParse(date).success || !timeStr.safeParse(time).success) return err("Tanggal/jam penawaran tidak valid.");
  const res = await offerTime({ id: user.id, label: user.name }, requestId, jktToUtc(date, time));
  afterDecision();
  return res;
}

export async function completeScheduleAction(scheduleId: string): Promise<ActionResult> {
  const user = await requireLecturer();
  const res = await completeSchedule({ id: user.id, label: user.name }, scheduleId);
  afterDecision();
  return res;
}

export async function resolveChangeAction(
  changeId: string,
  action: "approve" | "reject" | "offer",
  opts?: { note?: string; date?: string; time?: string },
): Promise<ActionResult> {
  const user = await requireLecturer();
  const rows = await db.select().from(scheduleChangeRequests).where(eq(scheduleChangeRequests.id, changeId)).limit(1);
  const change = rows[0];
  if (!change) return err("Permintaan tidak ditemukan.");
  const bundle = await ownedBundle(change.requestId, user);
  if (!bundle) return err("Permintaan bukan milik Anda.");
  let offerStart: Date | undefined;
  if (action === "offer") {
    if (!opts?.date || !opts?.time || !dateStr.safeParse(opts.date).success || !timeStr.safeParse(opts.time).success) {
      return err("Waktu penawaran tidak valid.");
    }
    offerStart = jktToUtc(opts.date, opts.time);
  }
  const res = await resolveChangeRequest({ id: user.id, label: user.name }, changeId, action, { note: opts?.note, offerStart });
  afterDecision();
  return res;
}