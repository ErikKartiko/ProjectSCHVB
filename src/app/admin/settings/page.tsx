import { requireAdmin } from "@/lib/auth";
import { getSetting } from "@/lib/email";
import { SettingsForm } from "./settings-form";
import { Card, CardContent, CardHeader, PageHeader, Badge } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function SystemSettingsPage() {
  await requireAdmin();
  const institutionName = await getSetting("institution_name", "Perguruan Tinggi");
  const reminderHours = await getSetting("reminder_hours_before", "24");
  return (
    <div>
      <PageHeader title="Pengaturan Sistem" desc="Identitas institusi, pengingat jadwal, dan status integrasi." />
      <div className="grid gap-5 lg:grid-cols-2">
        <SettingsForm institutionName={institutionName} reminderHours={Number(reminderHours)} />
        <Card>
          <CardHeader title="Status Integrasi" desc="Status dibaca dari environment variable server (tidak pernah dibocorkan ke frontend)." />
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700">Database PostgreSQL</span>
              <Badge tone="green">Terhubung (DATABASE_URL)</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700">Resend (email)</span>
              <Badge tone={process.env.RESEND_API_KEY ? "green" : "amber"}>{process.env.RESEND_API_KEY ? "Terkonfigurasi" : "Mode demo (belum ada API key)"}</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700">Cron pengingat & retry</span>
              <Badge tone={process.env.CRON_SECRET ? "green" : "amber"}>{process.env.CRON_SECRET ? "CRON_SECRET aktif" : "Set CRON_SECRET di Vercel"}</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-700">Mode demo login</span>
              <Badge tone={process.env.DEMO_MODE === "true" ? "amber" : "green"}>{process.env.DEMO_MODE === "true" ? "Aktif — matikan di production" : "Nonaktif"}</Badge>
            </div>
            <p className="text-xs text-slate-400">
              Pengingat jadwal & retry email berjalan melalui endpoint <code>/api/cron/maintenance</code> yang dipanggil Vercel Cron (vercel.json).
              Zona waktu aplikasi: Asia/Jakarta (WIB).
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}