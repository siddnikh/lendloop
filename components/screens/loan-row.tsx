"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { TrustedBadge } from "@/components/app/trusted-badge";
import { LoanDates, LoanStatusBadge } from "@/components/app/loan-bits";
import { CategoryTile } from "@/components/brand/category-icon";
import type { LoanView } from "@/lib/convex-api";
import { loanDisplayStatus } from "@/lib/labels";

export function sortOverdueFirst(loans: LoanView[]): LoanView[] {
  const rank = (loan: LoanView) => (loanDisplayStatus(loan) === "overdue" ? 0 : 1);
  return [...loans].sort((a, b) => rank(a) - rank(b));
}

export function LoanRow({
  loan,
  counterpartRole,
  children,
  actions,
}: {
  loan: LoanView;
  counterpartRole: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <li className="flex gap-3 rounded-xl bg-card p-4 shadow-sm sm:p-5">
      <CategoryTile category={loan.tool.category} />
      <div className="min-w-0 flex-1 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <Link
              href={`/loans/${loan.id}`}
              className="block truncate text-base leading-6 font-semibold hover:underline"
            >
              {loan.tool.name}
            </Link>
            <p className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
              <span className="truncate">
                {counterpartRole}: {loan.counterpart.firstName}
              </span>
              {loan.counterpart.trustedLender ? <TrustedBadge compact /> : null}
            </p>
          </div>
          <LoanStatusBadge loan={loan} />
        </div>
        <p className="text-sm text-muted-foreground">
          <LoanDates loan={loan} />
        </p>
        {children}
        {actions ? <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">{actions}</div> : null}
      </div>
    </li>
  );
}
