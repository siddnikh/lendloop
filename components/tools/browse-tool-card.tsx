"use client";

import { CalendarPlus } from "lucide-react";
import Link from "next/link";
import { ActionButton } from "@/components/app/action-button";
import { MemberSince } from "@/components/app/member-since";
import { NeighbourAvatar } from "@/components/app/neighbour-avatar";
import { TrustedBadge } from "@/components/app/trusted-badge";
import { ToolPhoto } from "@/components/brand/tool-photo";
import { AvailabilitySticker, isOut } from "@/components/tools/availability";
import { NotifyButton } from "@/components/tools/notify-button";
import type { QuickViewIntent } from "@/components/tools/tool-quick-view";
import { Skeleton } from "@/components/ui/skeleton";
import type { ToolCard } from "@/lib/convex-api";
import { conditionLabel } from "@/lib/labels";
import { personName } from "@/lib/people";
import { cn } from "@/lib/utils";

// Browse with its sidebar: fewer, bigger cards (about 330px at lg and 290px at xl).
export const BROWSE_GRID = "grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4";
export const BROWSE_GRID_LARGE = "grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 xl:grid-cols-3";

const CARD =
  "group/card relative flex h-full w-full min-w-0 flex-col rounded-2xl bg-card p-2 shadow-sm transition-shadow duration-200 hover:shadow-md has-[a:focus-visible]:shadow-md has-[a:focus-visible]:ring-3 has-[a:focus-visible]:ring-ring/50";
const BODY = "flex min-w-0 flex-1 flex-col gap-3 px-2 pt-3 pb-1";

function Owner({ tool }: { tool: ToolCard }) {
  if (tool.isMine) {
    return (
      <span className="inline-flex h-6 shrink-0 items-center rounded-full bg-primary px-2.5 text-xs font-semibold text-primary-foreground shadow-xs ring-2 ring-card">
        Yours
      </span>
    );
  }
  return (
    <span className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
      <NeighbourAvatar name={tool.owner.firstName} imageUrl={tool.owner.imageUrl} size="md" className="size-8 text-xs" />
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-foreground">{personName(tool.owner, "neighbour", { capitalize: true })}</span>
          {tool.owner.trustedLender ? <TrustedBadge compact /> : null}
        </span>
        <MemberSince ms={tool.owner.memberSince} compact className="leading-4" />
      </span>
    </span>
  );
}

export function BrowseToolCard({
  tool,
  onOpen,
  priority = false,
  large = false,
}: {
  tool: ToolCard;
  onOpen: (tool: ToolCard, intent: QuickViewIntent) => void;
  priority?: boolean;
  large?: boolean;
}) {
  const out = isOut(tool.availabilityDetail);
  return (
    <article className={CARD}>
      <div className="relative">
        <ToolPhoto
          photoUrl={tool.photoUrl}
          category={tool.category}
          name={tool.name}
          priority={priority}
          labelStock
          sizes={
            large
              ? "(min-width: 1280px) 300px, (min-width: 1024px) 340px, (min-width: 640px) 50vw, 100vw"
              : "(min-width: 1280px) 270px, (min-width: 1024px) 320px, (min-width: 480px) 50vw, 100vw"
          }
          className={cn("aspect-[4/3] transition-[filter] duration-200", out && "saturate-[0.35]")}
        />
        <AvailabilitySticker detail={tool.availabilityDetail} className="absolute top-2 left-2" />
      </div>
      <div className={BODY}>
        <div className="min-w-0 space-y-0.5">
          <h3 className={cn("line-clamp-2 font-semibold break-words", large ? "text-lg leading-7" : "text-base leading-6")}>
            {/* The title link covers the whole card; a plain click opens the quick view, while
                cmd/ctrl/middle-click still opens the full page in a new tab. */}
            <Link
              href={`/tools/${tool.id}`}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                onOpen(tool, "view");
              }}
              className="outline-none after:absolute after:inset-0 after:rounded-2xl after:content-['']"
            >
              {tool.name}
            </Link>
          </h3>
          <p className="truncate text-sm text-muted-foreground">{conditionLabel(tool.condition)} condition</p>
        </div>
        <div className="mt-auto flex min-w-0 items-center justify-between gap-2">
          <Owner tool={tool} />
          {tool.isMine ? null : out ? (
            <NotifyButton tool={tool} size="sm" className="relative z-10 shrink-0" />
          ) : (
            <ActionButton
              type="button"
              size="sm"
              className="relative z-10 shrink-0"
              onClick={() => onOpen(tool, "borrow")}
              aria-label={`Borrow ${tool.name}`}
            >
              <CalendarPlus aria-hidden="true" />
              Borrow
            </ActionButton>
          )}
        </div>
      </div>
    </article>
  );
}

export function BrowseToolCardSkeleton() {
  return (
    <div className={cn(CARD, "hover:shadow-sm")} aria-hidden="true">
      <Skeleton className="aspect-[4/3] w-full rounded-xl" />
      <div className={BODY}>
        <div className="space-y-1">
          <Skeleton className="h-5 w-3/4 rounded-md" />
          <Skeleton className="h-4 w-1/2 rounded-md" />
        </div>
        <div className="mt-auto flex items-center justify-between">
          <Skeleton className="h-6 w-24 rounded-full" />
          <Skeleton className="h-9 w-24 rounded-full" />
        </div>
      </div>
    </div>
  );
}
