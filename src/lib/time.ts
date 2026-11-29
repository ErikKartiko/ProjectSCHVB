// Semua timestamp disimpan UTC (timestamptz); tampilan & input memakai Asia/Jakarta (WIB, UTC+7, tanpa DST).
export const APP_TZ = "Asia/Jakarta";

const partsFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: APP_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function jktParts(d: Date): { date: string; time: string } {
  const parts: Record<string, string> = {};
  for (const p of partsFmt.formatToParts(d)) parts[p.type] = p.value;
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

/** Input form (tanggal + jam WIB) -> Date UTC */
export function jktToUtc(dateStr: string, timeStr: string): Date {
  return new Date(`${dateStr}T${timeStr}:00+07:00`);
}

export function todayJkt(): string {
  return jktParts(new Date()).date;
}

export function addDaysInput(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function addMinutes(d: Date, minutes: number): Date {
  return new Date(d.getTime() + minutes * 60_000);
}

/** Overlap interval setengah terbuka [aS, aE) vs [bS, bE) */
export function overlaps(aS: Date, aE: Date, bS: Date, bE: Date): boolean {
  return aS < bE && bS < aE;
}

const dateFmt = new Intl.DateTimeFormat("id-ID", {
  timeZone: APP_TZ,
  day: "2-digit",
  month: "long",
  year: "numeric",
});
const dateShortFmt = new Intl.DateTimeFormat("id-ID", { timeZone: APP_TZ, day: "2-digit", month: "short", year: "numeric" });
const weekdayFmt = new Intl.DateTimeFormat("id-ID", { timeZone: APP_TZ, weekday: "long" });

export function fmtDate(d: Date): string {
  return dateFmt.format(d);
}
export function fmtDateShort(d: Date): string {
  return dateShortFmt.format(d);
}
export function fmtWeekday(d: Date): string {
  return weekdayFmt.format(d);
}
export function fmtTime(d: Date): string {
  return jktParts(d).time;
}
export function fmtDateTime(d: Date): string {
  return `${fmtDate(d)} ${fmtTime(d)}`;
}
export function fmtRange(s: Date, e: Date): string {
  const a = jktParts(s);
  const b = jktParts(e);
  if (a.date === b.date) return `${fmtDate(s)}, ${a.time}–${b.time} WIB`;
  return `${fmtDateTime(s)} – ${fmtDateTime(e)} WIB`;
}

/** String lokal WIB untuk FullCalendar (timeZone: 'local') */
export function fcLocal(d: Date): string {
  const p = jktParts(d);
  return `${p.date}T${p.time}:00`;
}

export function fmtDateInput(dateStr: string): string {
  return fmtDate(new Date(`${dateStr}T00:00:00+07:00`));
}