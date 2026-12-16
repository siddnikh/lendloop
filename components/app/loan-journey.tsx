import { Check, X } from "lucide-react";
import type { LoanView } from "@/lib/convex-api";
import { loanDisplayStatus } from "@/lib/labels";
import { cn } from "@/lib/utils";

type JourneyLoan = Pick<LoanView, "status" | "startDate" | "endDate" | "isOverdue">;

const STEPS = ["Requested", "Approved", "With Borrower", "Returned"] as const;
const SHORT: Record<(typeof STEPS)[number], string> = {
  Requested: "Requested",
  Approved: "Approved",
  "With Borrower": "Borrowed",
  Returned: "Returned",
};

/** Index of the current step, or -1 for a loan that ended without being lent (declined or cancelled). */
export function journeyStep(loan: JourneyLoan): number {
  switch (loanDisplayStatus(loan)) {
    case "requested":
      return 0;
    case "approved":
      return 1;
    case "on_loan":
    case "overdue":
      return 2;
    case "returned":
      return 3;
    default:
      return -1;
  }
}

type DotState = "done" | "current" | "next" | "todo";

function Dot({ state, overdue, mini }: { state: DotState; overdue: boolean; mini: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative z-10 inline-flex shrink-0 items-center justify-center rounded-full border-2",
        mini ? "size-3.5" : "size-5",
        state === "done" && "border-foreground bg-foreground text-background",
        state === "current" &&
          (overdue
            ? "border-status-overdue-foreground bg-status-overdue"
            : "border-foreground bg-primary shadow-[0_0_0_3px_var(--card)]"),
        state === "next" && "border-ring bg-card",
        state === "todo" && "border-border bg-card",
      )}
    >
      {state === "done" ? <Check className={mini ? "size-2" : "size-3"} strokeWidth={3.5} /> : null}
      {state === "next" ? (
        <>
          <span className="absolute -inset-1.5 -z-10 rounded-full bg-primary/45 motion-safe:animate-pulse motion-reduce:opacity-60" />
          <span className="size-1.5 rounded-full bg-ring" />
        </>
      ) : null}
    </span>
  );
}

export function LoanJourney({
  loan,
  size = "full",
  hints,
}: {
  loan: JourneyLoan;
  size?: "mini" | "full";
  /** One "what happens here" line per step; shown under upcoming steps on the full-size journey. */
  hints?: readonly string[];
}) {
  const current = journeyStep(loan);
  const ended = current === -1;
  const overdue = loanDisplayStatus(loan) === "overdue";
  const mini = size === "mini";
  // A finished loan has no "current" step: Returned is shown as done.
  const isDone = (index: number) => !ended && (index < current || (current === STEPS.length - 1 && index === current));
  const finished = isDone(STEPS.length - 1);
  const nextIndex = !mini && !ended && !finished ? current + 1 : -1;

  return (
    <ol aria-label="Loan progress" className={cn("flex items-start", mini ? "gap-0" : "w-full")}>
      {STEPS.map((label, index) => {
        const done = isDone(index);
        const isCurrent = !ended && index === current && !done;
        const isNext = index === nextIndex;
        const state: DotState = done ? "done" : isCurrent ? "current" : isNext ? "next" : "todo";
        const last = index === STEPS.length - 1;
        const hint = !mini && !done && !isCurrent ? hints?.[index] : undefined;
        const leadsToNext = index + 1 === nextIndex;
        return (
          <li
            key={label}
            aria-current={isCurrent || (done && index === current) ? "step" : undefined}
            className={cn("relative flex items-center", mini ? "" : "flex-1 flex-col gap-1.5", last && !mini && "flex-none")}
          >
            <span className={cn("flex items-center", !mini && "w-full")}>
              <Dot state={state} overdue={overdue && isCurrent} mini={mini} />
              {!last ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "relative h-0.5 overflow-hidden rounded-full",
                    mini ? "w-2.5" : "mx-1 flex-1",
                    isDone(index + 1) || (index + 1 === current && !ended) ? "bg-foreground" : "bg-border",
                  )}
                >
                  {leadsToNext ? <span className="absolute inset-y-0 left-0 w-2/5 rounded-full bg-foreground" /> : null}
                </span>
              ) : null}
            </span>
            <span
              className={cn(
                mini
                  ? "sr-only"
                  : "w-full pr-1 text-xs leading-4 font-medium whitespace-nowrap text-muted-foreground",
                !mini && (isCurrent || done) && "text-foreground",
                !mini && last && "pr-0",
              )}
            >
              {mini ? (
                label
              ) : (
                <>
                  <span className="sm:hidden">{SHORT[label]}</span>
                  <span className="max-sm:hidden">{label}</span>
                </>
              )}
              {done ? <span className="sr-only"> (done)</span> : null}
              {isNext ? <span className="sr-only"> (next)</span> : null}
            </span>
            {hint ? (
              <span
                className={cn(
                  "w-full pr-1 text-[0.6875rem] leading-4 text-pretty",
                  isNext ? "font-medium text-foreground" : "text-muted-foreground max-sm:sr-only",
                  last && "w-max max-w-[8rem] pr-0",
                )}
              >
                {hint}
              </span>
            ) : null}
          </li>
        );
      })}
      {ended ? (
        <li className={cn("flex items-center gap-1 text-xs font-medium text-muted-foreground", mini ? "ml-1.5" : "ml-2 self-start")}>
          <span aria-hidden="true" className="inline-flex size-3.5 items-center justify-center rounded-full bg-muted">
            <X className="size-2.5" strokeWidth={3} />
          </span>
          Ended
        </li>
      ) : null}
    </ol>
  );
}
