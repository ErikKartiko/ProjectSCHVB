"use server";

import { revalidatePath } from "next/cache";
import { requireLecturer } from "@/lib/auth";
import { availabilitySchema, firstIssue } from "@/lib/validators";
import { saveAvailability, deleteAvailability } from "@/lib/services/scheduling";
import { err, type ActionResult } from "@/lib/utils";

export async function saveAvailabilityAction(raw: unknown, existingId?: string): Promise<ActionResult> {
  const user = await requireLecturer();
  const parsed = availabilitySchema.safeParse(raw);
  if (!parsed.success) return err(firstIssue(parsed.error));
  const res = await saveAvailability({ id: user.id, label: user.name }, parsed.data, existingId);
  revalidatePath("/dashboard", "layout");
  return res;
}

export async function deleteAvailabilityAction(id: string): Promise<ActionResult> {
  const user = await requireLecturer();
  const res = await deleteAvailability({ id: user.id, label: user.name }, id);
  revalidatePath("/dashboard", "layout");
  return res;
}