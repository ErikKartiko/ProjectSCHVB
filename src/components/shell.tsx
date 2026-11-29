"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarCheck2, LayoutDashboard, BookOpen, ClipboardList, CalendarDays, CalendarRange,
  FileBarChart2, Settings, Building2, GraduationCap, Users, Library, CalendarClock,
  ActivitySquare, Menu, X, Bell, LogOut, ChevronLeft, ExternalLink, Layers, UserCircle, Clock3,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { logoutAction } from "@/lib/actions/auth";

interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
}

const lecturerNav: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: <LayoutDashboard className="h-4 w-4" /> },
  { href: "/dashboard/courses", label: "Mata Kuliah", icon: <BookOpen className="h-4 w-4" /> },
  { href: "/dashboard/assessment-sessions", label: "Sesi Ujian", icon: <ClipboardList className="h-4 w-4" /> },
  { href: "/dashboard/requests", label: "Pengajuan Jadwal", icon: <CalendarClock className="h-4 w-4" /> },
  { href: "/dashboard/calendar", label: "Kalender", icon: <CalendarDays className="h-4 w-4" /> },
  { href: "/dashboard/availability", label: "Agenda Saya", icon: <Clock3 className="h-4 w-4" /> },
  { href: "/dashboard/reports", label: "Laporan", icon: <FileBarChart2 className="h-4 w-4" /> },
  { href: "/dashboard/settings", label: "Pengaturan Akun", icon: <UserCircle className="h-4 w-4" /> },
];

const adminNav: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: <LayoutDashboard className="h-4 w-4" /> },
  { href: "/admin/faculties", label: "Fakultas", icon: <Building2 className="h-4 w-4" /> },
  { href: "/admin/study-programs", label: "Program Studi", icon: <GraduationCap className="h-4 w-4" /> },
  { href: "/admin/lecturers", label: "Dosen", icon: <Users className="h-4 w-4" /> },
  { href: "/admin/courses", label: "Mata Kuliah", icon: <Library className="h-4 w-4" /> },
  { href: "/admin/academic-periods", label: "Tahun Akademik", icon: <CalendarRange className="h-4 w-4" /> },
  { href: "/admin/offerings", label: "Penawaran MK", icon: <Layers className="h-4 w-4" /> },
  { href: "/admin/calendar", label: "Kalender Institusi", icon: <CalendarDays className="h-4 w-4" /> },
  { href: "/admin/reports", label: "Laporan", icon: <FileBarChart2 className="h-4 w-4" /> },
  { href: "/admin/monitoring", label: "Monitoring", icon: <ActivitySquare className="h-4 w-4" /> },
  { href: "/admin/settings", label: "Pengaturan Sistem", icon: <Settings className="h-4 w-4" /> },
];

export function DashboardShell({
  role,
  userName,
  userEmail,
  notifCount,
  children,
}: {
  role: "admin" | "lecturer";
  userName: string;
  userEmail: string;
  notifCount: number;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const nav = role === "admin" ? adminNav : lecturerNav;
  const home = role === "admin" ? "/admin" : "/dashboard";
  const isActive = (href: string) => (href === home ? pathname === href : pathname.startsWith(href));
  const initials = userName.split(" ").slice(0, 2).map((s) => s[0]?.toUpperCase()).join("");

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-4 py-5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/20 text-blue-300">
          <CalendarCheck2 className="h-5 w-5" />
        </div>
        {!collapsed && (
          <div className="min-w-0">
            <p className="truncate text-sm font-extrabold text-white">Project Scheduler</p>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-300">{role === "admin" ? "Administrator" : "Dosen"}</p>
          </div>
        )}
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 pb-4">
        {nav.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-semibold transition-colors",
              isActive(item.href) ? "bg-blue-600 text-white shadow-sm" : "text-slate-300 hover:bg-white/10 hover:text-white",
              collapsed && "justify-center px-2",
            )}
            title={item.label}
          >
            {item.icon}
            {!collapsed && <span className="truncate">{item.label}</span>}
          </Link>
        ))}
      </nav>
      <div className="border-t border-white/10 p-3">
        {!collapsed && (
          <div className="mb-2 flex items-center gap-2.5 px-1">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-500 text-xs font-bold text-white">{initials}</div>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">{userName}</p>
              <p className="truncate text-[10px] text-slate-400">{userEmail}</p>
            </div>
          </div>
        )}
        <form action={logoutAction}>
          <button className={cn("flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10 hover:text-white", collapsed && "justify-center px-2")} title="Keluar">
            <LogOut className="h-4 w-4" />
            {!collapsed && "Keluar"}
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-100">
      {/* Sidebar desktop */}
      <aside className={cn("fixed inset-y-0 left-0 z-40 hidden bg-[#0f2a52] transition-all lg:block", collapsed ? "w-[68px]" : "w-64")}>
        {sidebar}
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="absolute -right-3 top-16 flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow hover:text-blue-600"
          aria-label="Ciutkan sidebar"
        >
          <ChevronLeft className={cn("h-3.5 w-3.5 transition-transform", collapsed && "rotate-180")} />
        </button>
      </aside>

      {/* Sidebar mobile */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/60" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-[#0f2a52] shadow-2xl">{sidebar}</aside>
          <button className="absolute left-[19rem] top-4 rounded-full bg-white/10 p-2 text-white" onClick={() => setMobileOpen(false)} aria-label="Tutup menu">
            <X className="h-5 w-5" />
          </button>
        </div>
      )}

      <div className={cn("transition-all", collapsed ? "lg:pl-[68px]" : "lg:pl-64")}>
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Buka menu">
              <Menu className="h-5 w-5" />
            </button>
            <p className="text-sm font-bold text-slate-700">
              {nav.find((n) => isActive(n.href))?.label ?? "Dashboard"}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <Link href="/calendar" target="_blank" className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-blue-600" title="Kalender publik">
              <ExternalLink className="h-4 w-4" />
              <span className="hidden sm:inline">Kalender Publik</span>
            </Link>
            <Link href={role === "admin" ? "/admin/monitoring" : "/dashboard#notifikasi"} className="relative rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-blue-600" aria-label="Notifikasi">
              <Bell className="h-4.5 w-4.5" />
              {notifCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
                  {notifCount > 9 ? "9+" : notifCount}
                </span>
              )}
            </Link>
            <div className="ml-1 flex h-8 w-8 items-center justify-center rounded-full bg-[#0f2a52] text-xs font-bold text-white">{initials}</div>
          </div>
        </header>
        <main className="mx-auto max-w-7xl p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}