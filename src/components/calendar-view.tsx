"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import listPlugin from "@fullcalendar/react/list";
import interactionPlugin from "@fullcalendar/react/interaction";
import idLocale from "@fullcalendar/react/locales/id";
import type { EventClickInfo, EventInput } from "@fullcalendar/react";
import "@fullcalendar/react/themes/classic/theme.css";
import { Dialog, Badge } from "./ui";
import { fmtRange } from "@/lib/time";

const FullCalendar = dynamic(() => import("@fullcalendar/react"), { ssr: false });

interface Detail {
  title: string;
  start: Date | null;
  end: Date | null;
  detail: string;
  kind: string;
}

export function CalendarView({ src, publicDetail }: { src: string; publicDetail?: boolean }) {
  const router = useRouter();
  const [detail, setDetail] = useState<Detail | null>(null);

  async function loadEvents(
    info: { startStr: string; endStr: string },
    success: (e: EventInput[]) => void,
    failure: (e: Error) => void,
  ) {
    try {
      const sep = src.includes("?") ? "&" : "?";
      const res = await fetch(`${src}${sep}from=${encodeURIComponent(info.startStr)}&to=${encodeURIComponent(info.endStr)}`);
      if (!res.ok) throw new Error("Gagal memuat kalender");
      const data = (await res.json()) as { events: EventInput[] };
      success(data.events);
    } catch (e) {
      failure(e instanceof Error ? e : new Error("Gagal memuat kalender"));
    }
  }

  function onClick(arg: EventClickInfo) {
    arg.jsEvent.preventDefault();
    const publicId = arg.event.extendedProps.publicId as string | undefined;
    if (publicDetail && publicId) {
      router.push(`/calendar/${publicId}`);
      return;
    }
    setDetail({
      title: arg.event.title,
      start: arg.event.start,
      end: arg.event.end,
      detail: (arg.event.extendedProps.detail as string) ?? "",
      kind: (arg.event.extendedProps.kind as string) ?? "exam",
    });
  }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-600">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> Ujian terkonfirmasi</span>
        {!publicDetail && <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Waktu tidak tersedia</span>}
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-slate-500" /> Selesai</span>
        <span className="ml-auto text-slate-400">Zona waktu: WIB (Asia/Jakarta)</span>
      </div>
      <div className="ps-calendar rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
        <FullCalendar
          plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
          initialView="dayGridMonth"
          locale={idLocale}
          headerToolbar={{ left: "prev,next today", center: "title", right: "dayGridMonth,timeGridWeek,listWeek" }}
          height="auto"
          firstDay={1}
          nowIndicator
          allDaySlot={false}
          slotMinTime="07:00:00"
          slotMaxTime="21:00:00"
          eventTimeFormat={{ hour: "2-digit", minute: "2-digit", hour12: false }}
          dayMaxEvents={4}
          events={loadEvents}
          eventClick={onClick}
        />
      </div>
      <Dialog open={!!detail} onClose={() => setDetail(null)} title="Detail Agenda">
        {detail && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Badge tone={detail.kind === "agenda" ? "red" : "blue"}>{detail.kind === "agenda" ? "Tidak Tersedia" : "Ujian"}</Badge>
            </div>
            <p className="text-sm font-bold text-slate-900">{detail.title}</p>
            {detail.start && detail.end && <p className="text-sm text-slate-600">{fmtRange(detail.start, detail.end)}</p>}
            {detail.detail && <p className="text-xs text-slate-500">{detail.detail}</p>}
          </div>
        )}
      </Dialog>
    </div>
  );
}