import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  action,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0 space-y-1">
        <h1 className="font-display text-[1.75rem] leading-[2.125rem] font-[650] tracking-[-0.02em] text-balance md:text-[2rem] md:leading-[2.375rem]">
          {title}
        </h1>
        {description ? <div className="text-sm text-muted-foreground tabular-nums">{description}</div> : null}
      </div>
      {action ? <div className="flex shrink-0 gap-2">{action}</div> : null}
    </div>
  );
}
