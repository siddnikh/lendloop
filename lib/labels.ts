import type { Category, Condition, LoanView } from "@/lib/convex-api";
import { daysBetween, todayUtc } from "@/lib/format";

export const CATEGORIES: { value: Category; label: string }[] = [
  { value: "power_tools", label: "Power Tools" },
  { value: "hand_tools", label: "Hand Tools" },
  { value: "garden", label: "Garden" },
  { value: "kitchen", label: "Kitchen" },
  { value: "camping", label: "Camping" },
  { value: "cleaning", label: "Cleaning" },
  { value: "appliances", label: "Home Appliances" },
  { value: "events", label: "Party & Events" },
  { value: "sports", label: "Sports & Outdoors" },
  { value: "other", label: "Other" },
];

const CATEGORY_LABELS = Object.fromEntries(CATEGORIES.map((c) => [c.value, c.label])) as Record<
  Category,
  string
>;

export function categoryLabel(category: Category): string {
  return CATEGORY_LABELS[category] ?? "Other";
}

export function isCategory(value: string | null | undefined): value is Category {
  return Boolean(value && value in CATEGORY_LABELS);
}

export const CONDITIONS: { value: Condition; label: string }[] = [
  { value: "like_new", label: "Like new" },
  { value: "good", label: "Good" },
  { value: "fair", label: "Fair" },
  { value: "worn", label: "Well used" },
];

export function conditionLabel(condition: Condition): string {
  return CONDITIONS.find((c) => c.value === condition)?.label ?? condition;
}

export type DisplayStatus =
  | "available"
  | "requested"
  | "approved"
  | "on_loan"
  | "overdue"
  | "returned"
  | "declined"
  | "cancelled";

export function loanDisplayStatus(loan: Pick<LoanView, "status" | "startDate" | "isOverdue">, today = todayUtc()): DisplayStatus {
  if (loan.status === "approved") {
    if (loan.isOverdue) return "overdue";
    return loan.startDate > today ? "approved" : "on_loan";
  }
  return loan.status;
}

export function daysOverdue(endDate: string, today = todayUtc()): number {
  return Math.max(0, daysBetween(endDate, today));
}

export function isActiveLoan(loan: Pick<LoanView, "status">): boolean {
  return loan.status === "requested" || loan.status === "approved";
}
