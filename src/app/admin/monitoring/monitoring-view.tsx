"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RefreshCw, Mail, ActivitySquare } from "lucide-react";
import { Button, Card, Badge, EmptyState, TableWrap, Td, Th, PageHeader, useToast, Alert } from "@/components/ui";
import { emailStatusLabel, emailStatusTone, emailKindLabel } from "@/lib/labels";
import { fmtDateTime } from "@/lib/time";
import { retryEmailAction } from "@/lib/actions/admin";
import { cn } from "@/lib/utils";

interface EmailRow { id: string; recipient: string; subject: string; kind: string; status: string; attempts: number; error: string | null; createdAt: string; sentAt: string | null }
interface ActivityRow { id: string; actorLabel: string; action: string; entityType: string; entityId: string | null; createdAt: string }

export function MonitoringView({ emails, activities, status, resendConfigured }: { emails: EmailRow[]; activities: ActivityRow[]; status: string; resendConfigured: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [tab, setTab] = useState<"email" | "activity">("email");

  function retry(id: string) {
    startTransition(async () => {
      const res = await retryEmailAction(id);
      if (res.ok) toast.push(res.message ?? "Terkirim.", "success");
      else toast.push(res.error, "error");
      router.refresh();
    });
  }

  return (
    <div>
      <PageHeader title="Monitoring Sistem" desc="Status pengiriman email (dengan retry idempotent) dan log aktivitas pengguna." />
      {!resendConfigured && (
        <Alert tone="warning">
          <strong>Mode demo email:</strong> RESEND_API_KEY belum dikonfigurasi sehingga email dicatat berstatus <em>Dilewati</em> dan tidak dikirim.
          Isi environment variable RESEND_API_KEY dan EMAIL_FROM untuk mengaktifkan pengiriman nyata via Resend.
        </Alert>
      )}
      <div className="mt-4 flex gap-2">
        <Button variant={tab === "email" ? "navy" : "outline"} size="sm" onClick={() => setTab("email")}><Mail className="h-3.5 w-3.5" /> Email Log</Button>
        <Button variant={tab === "activity" ? "navy" : "outline"} size="sm" onClick={() => setTab("activity")}><ActivitySquare className="h-3.5 w-3.5" /> Log Aktivitas</Button>
      </div>

      {tab === "email" ? (
        <Card className="mt-4">
          <div className="flex flex-wrap gap-1.5 border-b border-slate-100 p-3">
            {["all", "sent", "failed", "skipped", "queued"].map((s) => (
              <Link key={s} href={s === "all" ? "/admin/monitoring" : `/admin/monitoring?status=${s}`}>
                <span className={cn("inline-block rounded-full px-3 py-1 text-xs font-semibold", status === s ? "bg-[#0f2a52] text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}>
                  {s === "all" ? "Semua" : emailStatusLabel[s]}
                </span>
              </Link>
            ))}
          </div>
          {emails.length === 0 ? (
            <EmptyState title="Tidak ada email pada filter ini" />
          ) : (
            <TableWrap>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr><Th>Waktu</Th><Th>Penerima</Th><Th>Jenis / Subjek</Th><Th>Status</Th><Th>Percobaan</Th><Th>Keterangan</Th><Th className="text-right">Aksi</Th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {emails.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50/60">
                    <Td className="whitespace-nowrap text-xs text-slate-500">{fmtDateTime(new Date(e.createdAt))} WIB</Td>
                    <Td className="text-xs">{e.recipient}</Td>
                    <Td>
                      <Badge tone="blue">{emailKindLabel[e.kind] ?? e.kind}</Badge>
                      <p className="mt-0.5 max-w-64 truncate text-xs text-slate-500" title={e.subject}>{e.subject}</p>
                    </Td>
                    <Td><Badge tone={emailStatusTone[e.status]}>{emailStatusLabel[e.status]}</Badge></Td>
                    <Td className="text-center text-xs">{e.attempts}/5</Td>
                    <Td className="max-w-56 truncate text-xs text-slate-400" title={e.error ?? ""}>{e.error ?? (e.sentAt ? `Terkirim ${fmtDateTime(new Date(e.sentAt))}` : "—")}</Td>
                    <Td className="text-right">
                      {["failed", "skipped", "queued"].includes(e.status) && e.attempts < 5 && (
                        <Button size="sm" variant="outline" loading={pending} onClick={() => retry(e.id)}><RefreshCw className="h-3.5 w-3.5" /> Retry</Button>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Card>
      ) : (
        <Card className="mt-4">
          {activities.length === 0 ? (
            <EmptyState title="Belum ada aktivitas" />
          ) : (
            <TableWrap>
              <thead className="border-b border-slate-100 bg-slate-50/60">
                <tr><Th>Waktu</Th><Th>Aktor</Th><Th>Aksi</Th><Th>Entitas</Th><Th>ID</Th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activities.map((a) => (
                  <tr key={a.id}>
                    <Td className="whitespace-nowrap text-xs text-slate-500">{fmtDateTime(new Date(a.createdAt))} WIB</Td>
                    <Td className="text-xs font-semibold">{a.actorLabel}</Td>
                    <Td><Badge tone="blue">{a.action}</Badge></Td>
                    <Td className="text-xs">{a.entityType}</Td>
                    <Td className="max-w-40 truncate font-mono text-[10px] text-slate-400">{a.entityId ?? "—"}</Td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Card>
      )}
    </div>
  );
}