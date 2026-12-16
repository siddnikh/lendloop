"use client";

import { useState } from "react";
import { InlineSvg } from "@/components/brand/inline-svg";
import { stateIcons } from "@/components/brand/svg-assets";
import type { DisplayStatus } from "@/lib/labels";
import { cn } from "@/lib/utils";

const META: Record<DisplayStatus, { icon: keyof typeof stateIcons; className: string; label: string }> = {
  available: { icon: "available", className: "bg-status-available text-status-available-foreground", label: "Available" },
  requested: { icon: "requested", className: "bg-status-requested text-status-requested-foreground", label: "Requested" },
  approved: { icon: "on-loan", className: "bg-status-on-loan text-status-on-loan-foreground", label: "Approved" },
  on_loan: { icon: "on-loan", className: "bg-status-on-loan text-status-on-loan-foreground", label: "On loan" },
  overdue: { icon: "overdue", className: "bg-status-overdue text-status-overdue-foreground", label: "Overdue" },
  returned: { icon: "returned", className: "bg-status-returned text-status-returned-foreground", label: "Returned" },
  declined: { icon: "declined", className: "bg-status-declined text-status-declined-foreground", label: "Declined" },
  cancelled: { icon: "declined", className: "bg-status-declined text-status-declined-foreground", label: "Cancelled" },
};

export function StatusBadge({
  status,
  label,
  className,
}: {
  status: DisplayStatus;
  label?: string;
  className?: string;
}) {
  const meta = META[status];
  // Only animate when the status changes in place, never on first paint.
  const [firstStatus] = useState(status);
  const changed = status !== firstStatus;
  return (
    <span
      className={cn(
        "inline-flex h-6 w-fit shrink-0 items-center gap-1.5 rounded-full pr-2.5 pl-2 text-xs font-semibold whitespace-nowrap tabular-nums shadow-xs ring-2 ring-card",
        "transition-[background-color,color] duration-300 ease-out-soft",
        meta.className,
        className,
      )}
    >
      <InlineSvg
        key={status}
        strokeIcon
        asset={stateIcons[meta.icon]}
        className={cn("size-3.5", changed && "status-icon-in")}
      />
      <span key={`${status}-label`} className={cn(changed && "status-label-in")}>
        {label ?? meta.label}
      </span>
    </span>
  );
}
