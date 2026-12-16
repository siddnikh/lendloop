import { CalendarClock } from "lucide-react";
import Link from "next/link";
import { NeighbourAvatar } from "@/components/app/neighbour-avatar";
import { StatusBadge } from "@/components/app/status-badge";
import { TrustedBadge } from "@/components/app/trusted-badge";
import { CategoryArt } from "@/components/brand/category-art";
import { Skeleton } from "@/components/ui/skeleton";
import type { Availability, Category, Condition, ToolCard as ToolCardData } from "@/lib/convex-api";
import { categoryLabel, conditionLabel } from "@/lib/labels";
import { personName } from "@/lib/people";
import { cn } from "@/lib/utils";

export function AvailabilityBadge({ availability }: { availability: Availability }) {
  if (availability === "on_loan") return <StatusBadge status="on_loan" />;
  if (availability === "booked") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5">
        <StatusBadge status="available" />
        <span title="Has upcoming bookings" className="inline-flex text-muted-foreground">
          <CalendarClock aria-hidden="true" className="size-4" />
          <span className="sr-only">Has upcoming bookings</span>
        </span>
      </span>
    );
  }
  return <StatusBadge status="available" />;
}

type CardTool = Pick<ToolCardData, "name" | "category" | "condition" | "availability" | "owner" | "isMine">;

export type PreviewTool = Omit<CardTool, "category" | "condition"> & {
  category: Category | null;
  condition: Condition | null;
};

// The art well is rounded-xl (12px) inside p-2, so the card is 12 + 8 = 20px (rounded-2xl).
const CARD =
  "flex gap-3 rounded-2xl bg-card p-2 shadow-sm max-[479px]:items-stretch min-[480px]:flex-col min-[480px]:gap-0";
const ART = "max-[479px]:h-auto max-[479px]:min-h-[88px] max-[479px]:w-[88px]";
const BODY = "flex min-w-0 flex-1 flex-col gap-3 py-1.5 pr-2 min-[480px]:px-2 min-[480px]:pt-3 min-[480px]:pb-2";

function Placeholder({ children }: { children: string }) {
  return (
    <span className="inline-flex h-6 items-center rounded-full border border-dashed border-input px-2.5 text-xs text-muted-foreground">
      {children}
    </span>
  );
}

function Owner({ tool }: { tool: CardTool }) {
  if (tool.isMine) {
    return (
      <span className="inline-flex h-6 shrink-0 items-center rounded-full bg-primary px-2.5 text-xs font-semibold text-primary-foreground shadow-xs ring-2 ring-card">
        Yours
      </span>
    );
  }
  const name = personName(tool.owner, "neighbour", { capitalize: true });
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
      <NeighbourAvatar name={tool.owner.firstName} imageUrl={tool.owner.imageUrl} size="xs" />
      <span className="truncate">{name}</span>
      {tool.owner.trustedLender ? <TrustedBadge compact /> : null}
    </span>
  );
}

function CardBody({
  tool,
  category,
  condition,
}: {
  tool: CardTool;
  category: Category | null;
  condition: Condition | null;
}) {
  return (
    <>
      <CategoryArt category={category} size="card" className={ART} />
      <div className={BODY}>
        <div className="min-w-0 space-y-0.5">
          <h3 className="line-clamp-2 text-base leading-6 font-semibold break-words">{tool.name || "Untitled tool"}</h3>
          {category && condition ? (
            <p className="truncate text-sm text-muted-foreground">
              {categoryLabel(category)} · {conditionLabel(condition)} condition
            </p>
          ) : (
            <p className="flex flex-wrap gap-1.5 pt-1">
              {category ? null : <Placeholder>Pick a category</Placeholder>}
              {condition ? null : <Placeholder>Pick a condition</Placeholder>}
            </p>
          )}
        </div>
        <div className="mt-auto flex min-w-0 items-center justify-between gap-2">
          <AvailabilityBadge availability={tool.availability} />
          <Owner tool={tool} />
        </div>
      </div>
    </>
  );
}

export function ToolCardBody({ tool }: { tool: CardTool }) {
  return <CardBody tool={tool} category={tool.category} condition={tool.condition} />;
}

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

export function ToolCardPreview({ tool }: { tool: PreviewTool }) {
  return (
    <div className={CARD}>
      <CardBody
        tool={{ ...tool, category: tool.category ?? "other", condition: tool.condition ?? "good" }}
        category={tool.category}
        condition={tool.condition}
      />
    </div>
  );
}

export function ToolCardSkeleton() {
  return (
    <div className={CARD} aria-hidden="true">
      <Skeleton className={cn("h-[88px] w-full shrink-0 rounded-xl", ART)} />
      <div className={BODY}>
        <div className="space-y-0.5">
          <Skeleton className="my-0.5 h-5 w-3/4 rounded-md" />
          <Skeleton className="my-0.5 h-4 w-1/2 rounded-md" />
        </div>
        <div className="mt-auto flex items-center justify-between">
          <Skeleton className="h-6 w-24 rounded-full" />
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
      </div>
    </div>
  );
}

export const TOOL_GRID = "grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4";
