import type { Category, Condition, LoanView } from "@/lib/convex-api";
import { daysBetween, todayUtc } from "@/lib/format";

export const CATEGORIES: { value: Category; label: string; examples: string }[] = [
  { value: "power_tools", label: "Power tools", examples: "Drills, saws, sanders, pressure washers" },
  { value: "hand_tools", label: "Hand tools", examples: "Ladders, spanners, spirit levels, socket sets" },
  { value: "garden", label: "Garden", examples: "Lawn mowers, hedge trimmers, wheelbarrows, rakes" },
  { value: "kitchen", label: "Kitchen", examples: "Stand mixers, slow cookers, pasta makers, big stock pots" },
  { value: "camping", label: "Camping", examples: "Tents, sleeping bags, camping stoves, cool boxes" },
  { value: "cleaning", label: "Cleaning", examples: "Carpet cleaners, steam mops, wet vacs, window vacs" },
  { value: "appliances", label: "Home appliances", examples: "Microwave, washing machine, sewing machine, air fryer" },
  { value: "events", label: "Party & events", examples: "Projector, speaker, folding chairs, fairy lights, gazebo" },
  { value: "sports", label: "Sports & outdoors", examples: "Bikes, kayaks, paddleboards, roof box, rackets" },
  { value: "other", label: "Other", examples: "Anything useful that doesn’t fit above, like a luggage scale or a dog crate" },
];

const CATEGORY_LABELS = Object.fromEntries(CATEGORIES.map((c) => [c.value, c.label])) as Record<
  Category,
  string
>;

export function categoryLabel(category: Category): string {
  return CATEGORY_LABELS[category] ?? "Other";
}

const CATEGORY_EXAMPLES = Object.fromEntries(CATEGORIES.map((c) => [c.value, c.examples])) as Record<
  Category,
  string
>;

export function categoryExamples(category: Category): string {
  return CATEGORY_EXAMPLES[category] ?? "";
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
