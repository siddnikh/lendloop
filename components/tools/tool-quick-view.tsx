"use client";

import { ArrowUpRight, CalendarDays, Pencil } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type RefObject } from "react";
import { MemberSince } from "@/components/app/member-since";
import { NeighbourAvatar } from "@/components/app/neighbour-avatar";
import { LinkButton } from "@/components/app/states";
import { TrustedBadge } from "@/components/app/trusted-badge";
import { ToolPhoto } from "@/components/brand/tool-photo";
import { useInView } from "@/components/screens/discover/use-in-view";
import { AvailabilitySticker, availabilitySentence, isOut } from "@/components/tools/availability";
import { NotifyButton } from "@/components/tools/notify-button";
import { BorrowPanel } from "@/components/tools/request-panel";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ActionButton } from "@/components/app/action-button";
import { api, type ToolCard, type ToolDetail } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { categoryLabel, conditionLabel } from "@/lib/labels";
import { personName } from "@/lib/people";
import { useMediaQuery } from "@/lib/use-media-query";

export type QuickViewIntent = "view" | "borrow";

export function ToolQuickView({
  tool,
  intent,
  onClose,
}: {
  tool: ToolCard | null;
  intent: QuickViewIntent;
  onClose: () => void;
}) {
  const desktop = useMediaQuery("(min-width: 768px)", true);
  const open = tool !== null;
  // Keep the last tool on screen while the window animates closed.
  const [shown, setShown] = useState(tool);
  if (tool && tool !== shown) setShown(tool);
  const onOpenChange = (next: boolean) => {
    if (!next) onClose();
  };

  if (desktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[min(92dvh,52rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
          {shown ? <QuickViewBody key={shown.id} card={shown} intent={intent} desktop /> : null}
        </DialogContent>
      </Dialog>
    );
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[94dvh] gap-0 overflow-y-auto overscroll-contain p-0">
        <span aria-hidden="true" className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-border" />
        {shown ? <QuickViewBody key={shown.id} card={shown} intent={intent} desktop={false} /> : null}
      </SheetContent>
    </Sheet>
  );
}

function QuickViewBody({ card, intent, desktop }: { card: ToolCard; intent: QuickViewIntent; desktop: boolean }) {
  const detail = useAppQuery(api.tools.get, { toolId: card.id });
  const tool: ToolCard = detail.status === "success" ? detail.data : card;
  const actionRef = useRef<HTMLDivElement>(null);
  const ready = detail.status === "success";

  // "Borrow" on a card should land on the dates, not on the photo.
  useEffect(() => {
    if (intent !== "borrow" || !ready) return;
    actionRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [intent, ready]);

  const details = (
    <div className="space-y-6">
      <ToolPhoto
        photoUrl={tool.photoUrl}
        category={tool.category}
        name={tool.name}
        priority
        labelStock
        sizes="(min-width: 768px) 440px, 100vw"
        className="aspect-[4/3] rounded-2xl"
      />
      <header className="space-y-3">
        <DialogTitle className="font-display text-2xl leading-8 font-[650] tracking-[-0.02em] break-words text-balance">
          {tool.name}
        </DialogTitle>
        <div className="flex flex-wrap items-center gap-2">
          <AvailabilitySticker detail={tool.availabilityDetail} />
          <span className="inline-flex h-6 items-center rounded-full bg-secondary px-2.5 text-xs font-medium">
            {conditionLabel(tool.condition)} condition
          </span>
          <span className="inline-flex h-6 items-center rounded-full bg-secondary px-2.5 text-xs font-medium">
            {categoryLabel(tool.category)}
          </span>
        </div>
        <DialogDescription className="text-sm text-pretty text-muted-foreground">
          {tool.isMine ? "This is your listing." : availabilitySentence(tool.availabilityDetail)}
        </DialogDescription>
      </header>

      <section aria-labelledby="qv-lender" className="space-y-2">
        <h3 id="qv-lender" className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Lender
        </h3>
        <div className="flex items-center gap-3">
          <NeighbourAvatar name={tool.owner.firstName} you={tool.isMine} imageUrl={tool.owner.imageUrl} size="md" />
          <div className="min-w-0">
            <p className="truncate font-medium">
              {tool.isMine ? "You" : personName(tool.owner, "neighbour", { capitalize: true })}
            </p>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              {tool.owner.trustedLender ? <TrustedBadge /> : null}
              {tool.owner.memberSince ? (
                <MemberSince ms={tool.owner.memberSince} />
              ) : tool.owner.trustedLender ? null : (
                <span className="text-sm text-muted-foreground">Your neighbour</span>
              )}
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="qv-about" className="space-y-2">
        <h3 id="qv-about" className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          About this tool
        </h3>
        {tool.description ? (
          <p className="whitespace-pre-line break-words text-pretty">{tool.description}</p>
        ) : (
          <p className="text-muted-foreground">No description yet. Ask the lender in your request message.</p>
        )}
      </section>

      <Link
        href={`/tools/${tool.id}`}
        className="-my-2.5 inline-flex items-center gap-1 py-2.5 text-sm font-medium text-link underline-offset-4 hover:underline"
      >
        Open full page
        <ArrowUpRight aria-hidden="true" className="size-4" />
      </Link>
    </div>
  );

  const action = (
    <div ref={actionRef} className="scroll-mt-4">
      {tool.isMine ? (
        <OwnerQuickPanel toolId={tool.id} />
      ) : detail.status === "success" ? (
        <BorrowPanel tool={detail.data as ToolDetail} placement="modal" />
      ) : detail.status === "error" ? (
        <div className="space-y-3 py-6 text-center">
          <p className="font-medium">Couldn’t load the booking calendar</p>
          <p className="text-sm text-muted-foreground">You can still ask to borrow from the tool’s full page.</p>
          <LinkButton href={`/tools/${tool.id}`} variant="outline">
            Open full page
          </LinkButton>
        </div>
      ) : (
        <BorrowPanelSkeleton />
      )}
    </div>
  );

  if (desktop) {
    return (
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-h-0 overflow-y-auto overscroll-contain p-6 pr-5">{details}</div>
        <div className="min-h-0 overflow-y-auto overscroll-contain border-l border-border/70 bg-card px-6 pt-14 pb-0 dark:bg-popover">
          {action}
          {tool.isMine || detail.status !== "success" ? <div className="h-6" /> : null}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 px-5 pt-9">
      {details}
      <div className="border-t border-border/70 pt-6">{action}</div>
      {tool.isMine || detail.status !== "success" ? <div className="h-6" /> : null}
      {tool.isMine ? null : <SheetJumpBar tool={tool} actionRef={actionRef} />}
    </div>
  );
}

// On a phone the request form sits below the details, so the sheet keeps its main action
// pinned at the bottom until the form itself scrolls into view.
function SheetJumpBar({ tool, actionRef }: { tool: ToolCard; actionRef: RefObject<HTMLDivElement | null> }) {
  const actionInView = useInView(actionRef);
  const out = isOut(tool.availabilityDetail);
  const jump = () => actionRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  return (
    <div
      inert={actionInView}
      data-visible={!actionInView}
      className="sticky bottom-0 z-20 -mx-5 flex gap-2 border-t border-border/70 bg-popover/95 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur transition-[opacity,translate] duration-200 ease-out-soft data-[visible=false]:pointer-events-none data-[visible=false]:translate-y-2 data-[visible=false]:opacity-0"
    >
      {out ? (
        <>
          <NotifyButton tool={tool} size="lg" className="flex-1" />
          <ActionButton type="button" size="lg" variant="outline" className="flex-1" onClick={jump}>
            <CalendarDays aria-hidden="true" />
            Pick later dates
          </ActionButton>
        </>
      ) : (
        <ActionButton type="button" size="lg" className="flex-1" onClick={jump}>
          <CalendarDays aria-hidden="true" />
          Pick dates
        </ActionButton>
      )}
    </div>
  );
}

function OwnerQuickPanel({ toolId }: { toolId: ToolCard["id"] }) {
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">This is your listing</h2>
        <p className="text-sm text-muted-foreground text-pretty">
          Neighbours see it here and can ask to borrow it. You answer each request in Lending.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <LinkButton href={`/tools/${toolId}/edit`} variant="outline">
          <Pencil aria-hidden="true" />
          Edit tool
        </LinkButton>
        <LinkButton href="/incoming" variant="ghost">
          See requests for your tools
        </LinkButton>
      </div>
    </div>
  );
}

function BorrowPanelSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading the booking calendar">
      <div className="space-y-2">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-4 w-full" />
      </div>
      <Skeleton className="h-[22rem] w-full rounded-2xl" />
      <Skeleton className="h-20 w-full rounded-[14px]" />
      <ActionButton size="lg" className="w-full" disabled>
        Ask to borrow
      </ActionButton>
    </div>
  );
}
