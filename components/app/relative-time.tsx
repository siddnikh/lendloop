"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatRelative, formatTimestamp } from "@/lib/format";
import { cn } from "@/lib/utils";

export function RelativeTime({ ms, className, prefix }: { ms: number; className?: string; prefix?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<time dateTime={new Date(ms).toISOString()} tabIndex={0} />}
        className={cn("tabular-nums underline decoration-dotted decoration-border underline-offset-4", className)}
      >
        {prefix ? `${prefix} ` : null}
        {formatRelative(ms)}
      </TooltipTrigger>
      <TooltipContent>{formatTimestamp(ms)}</TooltipContent>
    </Tooltip>
  );
}
