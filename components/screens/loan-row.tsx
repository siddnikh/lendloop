"use client";

import type { ReactNode } from "react";
import { LoanDates, LoanStatusBadge } from "@/components/app/loan-bits";
import { LoanJourney } from "@/components/app/loan-journey";
import { NeighbourAvatar } from "@/components/app/neighbour-avatar";
import { ToolPhoto } from "@/components/brand/tool-photo";
import { ROW_CARD, RowActions, RowLink, TrustedMark } from "@/components/screens/mine/row-bits";
import type { LoanView } from "@/lib/convex-api";
import { isActiveLoan, loanDisplayStatus } from "@/lib/labels";
import { personName } from "@/lib/people";
import { cn } from "@/lib/utils";

export function sortOverdueFirst(loans: LoanView[]): LoanView[] {
  const rank = (loan: LoanView) => (loanDisplayStatus(loan) === "overdue" ? 0 : 1);
  return [...loans].sort((a, b) => rank(a) - rank(b));
}

/**
 * One loan as a card. The tool name is the row's only link and stretches over the card;
 * `actions` render after it as siblings, so tab order is row link, then each action.
 * `nextStep` captions the mini journey on active loans, so the dots never stand alone.
 */
export function LoanRow({
  loan,
  counterpartRole,
  nextStep,
  urgent = false,
  children,
  actions,
  className,
  ...rest
}: {
  loan: LoanView;
  counterpartRole: "lender" | "borrower";
  nextStep?: ReactNode;
  urgent?: boolean;
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
} & Pick<React.HTMLAttributes<HTMLLIElement>, "aria-hidden" | "inert">) {
  const name = personName(loan.counterpart, counterpartRole);
  const prefix = counterpartRole === "lender" ? "From" : "For";
  return (
    <li className={cn(ROW_CARD, className)} {...rest}>
      <div className="flex gap-3 sm:gap-4">
        <ToolPhoto photoUrl={loan.tool.photoUrl} category={loan.tool.category} name={loan.tool.name} className="size-16 rounded-2xl" sizes="64px" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <h2 className="text-base leading-6 font-semibold text-pretty">
            <RowLink href={`/loans/${loan.id}`} className="line-clamp-2 break-words">
              {loan.tool.name}
            </RowLink>
          </h2>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <LoanStatusBadge loan={loan} />
            <LoanDates loan={loan} className="text-sm text-muted-foreground" />
          </div>
          <p className="flex min-w-0 items-center gap-2 pt-0.5 text-sm">
            <NeighbourAvatar name={loan.counterpart.firstName} size="sm" />
            <span className="truncate">
              <span className="text-muted-foreground">{prefix} </span>
              {name}
            </span>
            {loan.counterpart.trustedLender ? <TrustedMark /> : null}
          </p>
        </div>
      </div>
      {isActiveLoan(loan) || nextStep ? (
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          {isActiveLoan(loan) ? <LoanJourney loan={loan} size="mini" /> : null}
          {nextStep ? (
            <p className={cn("min-w-0 text-pretty", urgent && "font-medium text-status-overdue-foreground")}>{nextStep}</p>
          ) : null}
        </div>
      ) : null}
      {children ? <div className="mt-3 text-sm text-pretty">{children}</div> : null}
      {actions ? <RowActions>{actions}</RowActions> : null}
    </li>
  );
}
