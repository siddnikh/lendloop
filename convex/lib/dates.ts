import { appError } from "./errors";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

export const MAX_LOAN_DAYS = 14;
export const MAX_DAYS_AHEAD = 60;

export function todayUtc(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function parseIsoDate(value: string, field: string): string {
  if (!isValidIsoDate(value)) {
    throw appError("INVALID_INPUT", `${field} must be a real date in YYYY-MM-DD format.`);
  }
  return value;
}

export function addDays(isoDate: string, days: number): string {
  const ms = Date.parse(`${isoDate}T00:00:00.000Z`) + days * DAY_MS;
  return new Date(ms).toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round(
    (Date.parse(`${toIso}T00:00:00.000Z`) - Date.parse(`${fromIso}T00:00:00.000Z`)) / DAY_MS,
  );
}

export function rangesOverlap(
  a: { startDate: string; endDate: string },
  b: { startDate: string; endDate: string },
): boolean {
  return a.startDate <= b.endDate && b.startDate <= a.endDate;
}

// An approved loan that is past its end date but not returned still holds the tool today.
export function heldRange(
  loan: { startDate: string; endDate: string },
  today: string,
): { startDate: string; endDate: string } {
  return { startDate: loan.startDate, endDate: loan.endDate < today ? today : loan.endDate };
}

export function isExpiredRequest(loan: { status: string; startDate: string }, today: string): boolean {
  return loan.status === "requested" && loan.startDate < today;
}
