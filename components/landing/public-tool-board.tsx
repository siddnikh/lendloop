"use client";

import { EmptyState, ErrorState } from "@/components/app/states";
import { Retryable } from "@/components/app/retryable";
import { ToolPhoto } from "@/components/brand/tool-photo";
import { BrowseToolsLink } from "@/components/landing/browse-tools-link";
import styles from "@/components/landing/landing.module.css";
import { SignInCta } from "@/components/landing/sign-in-cta";
import { Skeleton } from "@/components/ui/skeleton";
import { api, type PublicTool } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { isConfigured } from "@/lib/env";
import { plural } from "@/lib/format";
import { categoryLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";

const PREVIEW_LIMIT = 12;
// Phones get fewer stickers so "How It Works" isn't three screens down.
const MOBILE_LIMIT = 8;
const GRID = "grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 sm:gap-x-5 sm:gap-y-6 lg:grid-cols-4";
const BOARD = "space-y-8 sm:space-y-10";
const STICKER = cn(
  styles.diecut,
  "flex min-w-0 flex-col gap-3 rounded-[20px] bg-card p-3 sm:flex-row sm:items-center",
);
const TILTS = ["-rotate-2", "rotate-1", "rotate-2", "-rotate-1"];

export function PublicToolBoard() {
  return (
    <section id="board" aria-labelledby="board-heading" className="bg-secondary py-16 sm:py-24">
      <div className="mx-auto w-full max-w-6xl space-y-8 px-4 sm:px-6">
      {isConfigured ? (
        <Retryable>
          <LiveBoard />
        </Retryable>
      ) : (
        <>
          <BoardHeading />
          <EmptyState
            illustration="empty-tools"
            title="The tool board isn’t connected yet"
            body="Once LendLoop is linked to its Convex deployment, every tool your neighbours list shows up here."
          />
        </>
      )}
      </div>
    </section>
  );
}

function BoardHeading({ count }: { count?: number }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
      <h2
        id="board-heading"
        className="font-display text-[1.75rem] leading-[2.125rem] font-bold tracking-[-0.02em] sm:text-[2.5rem] sm:leading-[2.75rem]"
      >
        In the Loop Right Now
      </h2>
      <p aria-live="polite" className="min-h-6 text-base text-muted-foreground tabular-nums">
        {count === undefined ? "" : `${plural(count, "tool")} ready to borrow`}
      </p>
    </div>
  );
}

function LiveBoard() {
  const tools = useAppQuery(api.tools.listPublic, {});

  if (tools.status === "pending") {
    return (
      <>
        <BoardHeading />
        <div className={BOARD}>
          <ul className={GRID} aria-busy="true" aria-label="Loading tools">
            {Array.from({ length: MOBILE_LIMIT }, (_, i) => (
              <li key={i} className={cn(STICKER, TILTS[i % TILTS.length], "max-sm:rotate-0")}>
                <Skeleton className="aspect-[4/3] w-full shrink-0 rounded-[14px] sm:size-16 sm:aspect-square" />
                <div className="min-w-0 flex-1 space-y-2 py-0.5">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3.5 w-1/2" />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </>
    );
  }

  if (tools.status === "error") {
    return (
      <>
        <BoardHeading />
        <ErrorState
          title="Couldn’t load the tool board"
          body="The rest of LendLoop works fine; try again in a moment."
        />
      </>
    );
  }

  const all = tools.data;
  if (all.length === 0) {
    return (
      <>
        <BoardHeading count={0} />
        <EmptyState
          illustration="empty-tools"
          title="No tools in the loop yet"
          body="Sign in and list the first one."
          action={<SignInCta />}
        />
      </>
    );
  }

  return (
    <>
      <BoardHeading count={all.length} />
      <div className={BOARD}>
        <ul className={GRID}>
          {all.slice(0, PREVIEW_LIMIT).map((tool, i) => (
            <PublicToolCard
              key={`${i}-${tool.name}`}
              tool={tool}
              tilt={TILTS[i % TILTS.length]}
              hideOnMobile={i >= MOBILE_LIMIT}
            />
          ))}
        </ul>
        <div className={cn(styles.dashedRule, "flex flex-col items-center gap-4 pt-6 text-center sm:flex-row sm:justify-between sm:text-left")}>
          <p className="text-base text-pretty">
            Sign in to see all {plural(all.length, "tool")}, who’s lending them and when they’re free.
          </p>
          <BrowseToolsLink className="max-sm:w-full" />
        </div>
      </div>
    </>
  );
}

function PublicToolCard({
  tool,
  tilt,
  hideOnMobile,
}: {
  tool: PublicTool;
  tilt: string;
  hideOnMobile: boolean;
}) {
  return (
    <li className={cn(STICKER, styles.lift, tilt, hideOnMobile && "max-sm:hidden")}>
      <ToolPhoto
        photoUrl={tool.photoUrl}
        category={tool.category}
        name={tool.name}
        sizes="(min-width: 640px) 64px, 45vw"
        className="aspect-[4/3] rounded-[14px] sm:size-16 sm:aspect-square"
      />
      <div className="min-w-0">
        <h3 className="line-clamp-2 text-sm leading-5 font-semibold break-words sm:text-base sm:leading-6">{tool.name}</h3>
        <p className="text-sm text-muted-foreground">{categoryLabel(tool.category)}</p>
      </div>
    </li>
  );
}
