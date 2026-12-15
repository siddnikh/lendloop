import { InlineSvg } from "@/components/brand/inline-svg";
import { stateIcons } from "@/components/brand/svg-assets";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export function TrustedBadge({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<span tabIndex={0} />}
        className={cn(
          "inline-flex items-center gap-1 rounded-sm text-xs font-medium text-link",
          className,
        )}
      >
        <InlineSvg strokeIcon asset={stateIcons["trusted-lender"]} className="size-3.5" />
        {compact ? <span className="sr-only">Trusted Lender</span> : "Trusted Lender"}
      </TooltipTrigger>
      <TooltipContent>Verified by a LendLoop admin</TooltipContent>
    </Tooltip>
  );
}
