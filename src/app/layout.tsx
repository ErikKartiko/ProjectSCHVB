import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { ToastProvider } from "@/components/ui";

export const metadata: Metadata = {
  title: { default: "Project Scheduler — Penjadwalan Ujian Project Mahasiswa", template: "%s | Project Scheduler" },
  description:
    "Sistem informasi penjadwalan ujian dan presentasi project mahasiswa: pengajuan tanpa akun, persetujuan dosen, deteksi benturan jadwal, dan kalender publik.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body className="bg-slate-100 text-slate-900 antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}