import { formatMemberSince } from "@/lib/format";
import { cn } from "@/lib/utils";

/** "Member since Mar 2025" under a name; `compact` gives "since Mar ’25" for dense rows. */
export function MemberSince({
  ms,
  compact = false,
  className,
}: {
  ms: number | null | undefined;
  compact?: boolean;
  className?: string;
}) {
  if (ms === null || ms === undefined) return null;
  return (
    <time
      dateTime={new Date(ms).toISOString().slice(0, 7)}
      className={cn("text-xs whitespace-nowrap text-muted-foreground tabular-nums", className)}
    >
      {compact ? <span className="sr-only">Member </span> : null}
      {formatMemberSince(ms, compact)}
    </time>
  );
}
