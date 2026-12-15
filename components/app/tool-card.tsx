import Link from "next/link";
import { StatusBadge } from "@/components/app/status-badge";
import { TrustedBadge } from "@/components/app/trusted-badge";
import { CategoryTile } from "@/components/brand/category-icon";
import { Skeleton } from "@/components/ui/skeleton";
import type { Availability, ToolCard as ToolCardData } from "@/lib/convex-api";
import { categoryLabel, conditionLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";

export function AvailabilityBadge({ availability }: { availability: Availability }) {
  if (availability === "on_loan") return <StatusBadge status="on_loan" />;
  if (availability === "booked") return <StatusBadge status="available" label="Available · Booked Later" />;
  return <StatusBadge status="available" />;
}

type CardTool = Pick<ToolCardData, "name" | "category" | "condition" | "availability" | "owner" | "isMine">;

export function ToolCardBody({ tool }: { tool: CardTool }) {
  return (
    <>
      <CategoryTile category={tool.category} className="sm:size-12 sm:[&_svg]:size-6" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="min-w-0">
          <h3 className="line-clamp-2 text-base leading-6 font-semibold break-words">{tool.name || "Untitled tool"}</h3>
          <p className="text-sm text-muted-foreground">
            {categoryLabel(tool.category)} · {conditionLabel(tool.condition)} condition
          </p>
        </div>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
          <AvailabilityBadge availability={tool.availability} />
          {tool.isMine ? (
            <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium">Yours</span>
          ) : (
            <span className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
              <span className="truncate">{tool.owner.firstName}</span>
              {tool.owner.trustedLender ? <TrustedBadge compact /> : null}
            </span>
          )}
        </div>
      </div>
    </>
  );
}

const CARD = "flex gap-3 rounded-xl bg-card p-4 shadow-sm sm:flex-col sm:gap-4 sm:p-5";

export function ToolCard({ tool, className }: { tool: ToolCardData; className?: string }) {
  return (
    <Link
      href={`/tools/${tool.id}`}
      className={cn(CARD, "transition-shadow duration-200 hover:shadow-md focus-visible:shadow-md", className)}
    >
      <ToolCardBody tool={tool} />
    </Link>
  );
}

export function ToolCardPreview({ tool }: { tool: CardTool }) {
  return (
    <div className={CARD}>
      <ToolCardBody tool={tool} />
    </div>
  );
}

export function ToolCardSkeleton() {
  return (
    <div className={CARD} aria-hidden="true">
      <Skeleton className="size-10 shrink-0 rounded-sm sm:size-12" />
      <div className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <div className="mt-2 flex justify-between">
          <Skeleton className="h-6 w-20 rounded-full" />
          <Skeleton className="h-4 w-12" />
        </div>
      </div>
    </div>
  );
}

export const TOOL_GRID = "grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4";
