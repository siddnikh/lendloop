const DAY_MS = 86_400_000;

export function todayUtc(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function isoToDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

export function dateToIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isoToLocalDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDaysIso(iso: string, days: number): string {
  return new Date(isoToDate(iso).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((isoToDate(toIso).getTime() - isoToDate(fromIso).getTime()) / DAY_MS);
}

export function loanDays(startIso: string, endIso: string): number {
  return daysBetween(startIso, endIso) + 1;
}

const dayMonth = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", timeZone: "UTC" });
const weekdayDayMonth = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const fullDateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const fullDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

export function formatDay(iso: string, withWeekday = false): string {
  return (withWeekday ? weekdayDayMonth : dayMonth).format(isoToDate(iso));
}

export function formatRange(startIso: string, endIso: string, withWeekday = false): string {
  const formatter = withWeekday ? weekdayDayMonth : dayMonth;
  if (startIso === endIso) return formatter.format(isoToDate(startIso));
  return formatter.formatRange(isoToDate(startIso), isoToDate(endIso));
}

export function formatTimestamp(ms: number): string {
  return fullDateTime.format(ms);
}

export function formatDate(ms: number): string {
  return fullDate.format(ms);
}

const monthYear = new Intl.DateTimeFormat(undefined, { month: "short", year: "numeric", timeZone: "UTC" });
const monthShortYear = new Intl.DateTimeFormat(undefined, { month: "short", year: "2-digit", timeZone: "UTC" });

/** "Member since Mar 2025", or "since Mar ’25" for dense rows. */
export function formatMemberSince(ms: number, compact = false): string {
  if (!compact) return `Member since ${monthYear.format(ms)}`;
  const parts = monthShortYear.formatToParts(ms);
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const year = parts.find((p) => p.type === "year")?.value ?? "";
  return `since ${month} ’${year}`;
}

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * DAY_MS],
  ["month", 30 * DAY_MS],
  ["week", 7 * DAY_MS],
  ["day", DAY_MS],
  ["hour", 3_600_000],
  ["minute", 60_000],
];

export function formatRelative(ms: number, now = Date.now()): string {
  const diff = ms - now;
  for (const [unit, size] of UNITS) {
    if (Math.abs(diff) >= size) return relative.format(Math.round(diff / size), unit);
  }
  return "just now";
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function localTodayIso(now = Date.now()): string {
  return dateToIso(new Date(now));
}

/** The server validates in UTC; users ahead of UTC must not be offered their local yesterday. */
export function firstBookableIso(now = Date.now()): string {
  const utc = todayUtc(now);
  const local = localTodayIso(now);
  return local > utc ? local : utc;
}
