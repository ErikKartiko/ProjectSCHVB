"use client";

import { useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { Card, CardHeader, CardContent, Button, EmptyState } from "./ui";
import { markNotificationReadAction } from "@/lib/actions/admin";
import { fmtDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";

export interface NotifItem {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  read: boolean;
  createdAt: string;
}

export function NotificationsPanel({ items }: { items: NotifItem[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Card id="notifikasi">
      <CardHeader title={<span className="flex items-center gap-1.5"><Bell className="h-4 w-4" /> Notifikasi</span>} desc="Pengajuan baru, tanggapan mahasiswa, dan permintaan perubahan." />
      <CardContent className="space-y-2 p-3">
        {items.length === 0 && <EmptyState title="Tidak ada notifikasi" />}
        {items.map((n) => (
          <div key={n.id} className={cn("rounded-lg border p-3", n.read ? "border-slate-100 bg-white" : "border-blue-200 bg-blue-50/50")}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                {n.link ? (
                  <Link href={n.link} className="text-sm font-semibold text-slate-900 hover:text-blue-600">{n.title}</Link>
                ) : (
                  <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                )}
                {n.body && <p className="truncate text-xs text-slate-500">{n.body}</p>}
                <p className="mt-0.5 text-[10px] text-slate-400">{fmtDateTime(new Date(n.createdAt))} WIB</p>
              </div>
              {!n.read && (
                <Button variant="ghost" size="sm" loading={pending} onClick={() => startTransition(async () => { await markNotificationReadAction(n.id); router.refresh(); })} title="Tandai dibaca">
                  <CheckCheck className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}