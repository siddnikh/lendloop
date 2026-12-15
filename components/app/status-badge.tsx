import { InlineSvg } from "@/components/brand/inline-svg";
import { stateIcons } from "@/components/brand/svg-assets";
import type { DisplayStatus } from "@/lib/labels";
import { cn } from "@/lib/utils";

const META: Record<DisplayStatus, { icon: keyof typeof stateIcons; className: string; label: string }> = {
  available: { icon: "available", className: "bg-status-available text-status-available-foreground", label: "Available" },
  requested: { icon: "requested", className: "bg-status-requested text-status-requested-foreground", label: "Requested" },
  approved: { icon: "on-loan", className: "bg-status-on-loan text-status-on-loan-foreground", label: "Approved" },
  on_loan: { icon: "on-loan", className: "bg-status-on-loan text-status-on-loan-foreground", label: "On Loan" },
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
  return (
    <span
      className={cn(
        "inline-flex h-6 w-fit shrink-0 items-center gap-1.5 rounded-full pr-2.5 pl-2 text-xs font-medium whitespace-nowrap tabular-nums",
        meta.className,
        className,
      )}
    >
      <InlineSvg strokeIcon asset={stateIcons[meta.icon]} className="size-3.5" />
      {label ?? meta.label}
    </span>
  );
}
