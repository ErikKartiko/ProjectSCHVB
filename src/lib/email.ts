import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { emailLogs, appSettings, type EmailLog } from "@/db/schema";
import { escapeHtml } from "./utils";

export function appBaseUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || "http://localhost:3000";
}

export async function getSetting(key: string, fallback: string): Promise<string> {
  const rows = await db.select().from(appSettings).where(eq(appSettings.key, key)).limit(1);
  return rows[0]?.value ?? fallback;
}

export type EmailStatus = "sent" | "failed" | "skipped" | "duplicate" | "busy";

interface SendInput {
  recipient: string;
  subject: string;
  kind: string;
  html: string;
  requestId?: string | null;
  dedupeKey?: string | null;
}

/**
 * Kirim email via Resend REST API dan catat di email_logs.
 * Pengiriman di-await sampai provider mengonfirmasi (kompatibel serverless).
 * Tanpa API key => status "skipped" (mode demo, TIDAK diklaim terkirim).
 */
export async function sendEmail(input: SendInput): Promise<EmailStatus> {
  const inserted = await db
    .insert(emailLogs)
    .values({
      recipient: input.recipient,
      subject: input.subject,
      kind: input.kind,
      payload: { html: input.html },
      requestId: input.requestId ?? null,
      dedupeKey: input.dedupeKey ?? null,
      status: "queued",
    })
    .onConflictDoNothing({ target: emailLogs.dedupeKey })
    .returning();
  const log = inserted[0];
  if (!log) return "duplicate";
  return deliver(log);
}

async function deliver(log: EmailLog): Promise<EmailStatus> {
  // Klaim atomik agar retry tidak mengirim ganda (idempotent per percobaan).
  const claimed = await db
    .update(emailLogs)
    .set({ status: "sending", attempts: sql`${emailLogs.attempts} + 1`, error: null })
    .where(and(eq(emailLogs.id, log.id), inArray(emailLogs.status, ["queued", "failed", "skipped"])))
    .returning();
  if (!claimed[0]) return "busy";

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || "Project Scheduler <onboarding@resend.dev>";
  if (!apiKey) {
    await db
      .update(emailLogs)
      .set({ status: "skipped", error: "Mode demo: RESEND_API_KEY belum dikonfigurasi. Email tidak dikirim." })
      .where(eq(emailLogs.id, log.id));
    return "skipped";
  }
  try {
    const payload = log.payload as { html?: string };
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [log.recipient], subject: log.subject, html: payload.html ?? "" }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) {
      const body = (await res.json()) as { id?: string };
      await db
        .update(emailLogs)
        .set({ status: "sent", providerId: body.id ?? null, sentAt: new Date(), error: null })
        .where(eq(emailLogs.id, log.id));
      return "sent";
    }
    const text = (await res.text()).slice(0, 400);
    await db.update(emailLogs).set({ status: "failed", error: `Resend ${res.status}: ${text}` }).where(eq(emailLogs.id, log.id));
    return "failed";
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Kesalahan jaringan";
    await db.update(emailLogs).set({ status: "failed", error: msg.slice(0, 400) }).where(eq(emailLogs.id, log.id));
    return "failed";
  }
}

/** Retry manual (admin) / cron; aman & idempotent */
export async function retryEmail(logId: string): Promise<EmailStatus | "not_found" | "already_sent" | "max_attempts"> {
  const rows = await db.select().from(emailLogs).where(eq(emailLogs.id, logId)).limit(1);
  const log = rows[0];
  if (!log) return "not_found";
  if (log.status === "sent") return "already_sent";
  if (log.attempts >= 5) return "max_attempts";
  return deliver(log);
}

export async function retryFailedEmails(limit = 10): Promise<number> {
  const rows = await db
    .select({ id: emailLogs.id })
    .from(emailLogs)
    .where(and(inArray(emailLogs.status, ["failed", "queued"]), lt(emailLogs.attempts, 5)))
    .orderBy(emailLogs.createdAt)
    .limit(limit);
  let n = 0;
  for (const r of rows) {
    const s = await retryEmail(r.id);
    if (s === "sent") n++;
  }
  return n;
}

// ===== Template HTML profesional =====
export interface EmailContent {
  intro: string;
  statusLabel: string;
  statusColor: string;
  groupName: string;
  courseName: string;
  sessionName: string;
  projectTitle: string;
  referenceCode: string;
  scheduleText?: string;
  note?: string;
  trackingUrl: string;
}

export async function buildEmailHtml(c: EmailContent): Promise<string> {
  const institution = await getSetting("institution_name", "Project Scheduler");
  const row = (label: string, value: string) =>
    `<tr><td style="padding:6px 0;color:#64748b;font-size:13px;width:140px;vertical-align:top">${label}</td><td style="padding:6px 0;color:#0f172a;font-size:13px;font-weight:600">${escapeHtml(value)}</td></tr>`;
  return `<!doctype html><html lang="id"><body style="margin:0;background:#f1f5f9;font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0">
<tr><td style="background:#0f2a52;padding:20px 28px">
  <div style="color:#ffffff;font-size:18px;font-weight:700">📅 Project Scheduler</div>
  <div style="color:#93c5fd;font-size:12px;margin-top:2px">${escapeHtml(institution)}</div>
</td></tr>
<tr><td style="padding:28px">
  <p style="margin:0 0 16px;color:#0f172a;font-size:14px;line-height:1.6">${escapeHtml(c.intro)}</p>
  <div style="margin:0 0 18px"><span style="display:inline-block;background:${c.statusColor};color:#fff;font-size:12px;font-weight:700;padding:5px 12px;border-radius:999px">${escapeHtml(c.statusLabel)}</span></div>
  <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;padding:8px 0">
    ${row("Kode Referensi", c.referenceCode)}
    ${row("Kelompok", c.groupName)}
    ${row("Mata Kuliah", c.courseName)}
    ${row("Sesi Ujian", c.sessionName)}
    ${row("Judul Project", c.projectTitle)}
    ${c.scheduleText ? row("Jadwal", c.scheduleText) : ""}
    ${c.note ? row("Catatan Dosen", c.note) : ""}
  </table>
  <div style="text-align:center;margin:24px 0 8px">
    <a href="${escapeHtml(c.trackingUrl)}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 28px;border-radius:8px">Lacak Pengajuan</a>
  </div>
  <p style="color:#64748b;font-size:12px;line-height:1.6;margin:16px 0 0">Simpan kode referensi dan token pelacakan Anda. Token pelacakan bersifat rahasia — jangan bagikan kepada pihak lain.</p>
</td></tr>
<tr><td style="background:#f8fafc;padding:16px 28px;border-top:1px solid #e2e8f0">
  <p style="margin:0;color:#94a3b8;font-size:11px">Email otomatis dari Project Scheduler — ${escapeHtml(institution)}. Jangan membalas email ini.</p>
</td></tr>
</table></td></tr></table></body></html>`;
}