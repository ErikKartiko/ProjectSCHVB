"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { createSubmission, type SubmitSuccess } from "@/lib/services/submissions";
import { clientIpFrom } from "@/lib/rate-limit";
import type { ActionResult } from "@/lib/utils";

export async function submitAction(token: string, payload: unknown): Promise<ActionResult<SubmitSuccess>> {
  const ip = clientIpFrom(await headers());
  const res = await createSubmission(token, payload, ip);
  if (res.ok) revalidatePath("/dashboard", "layout");
  return res;
}