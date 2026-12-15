"use client";

import { EmptyState, ErrorState } from "@/components/app/states";
import { Retryable } from "@/components/app/retryable";
import { CategoryArt } from "@/components/brand/category-art";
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
const GRID = "grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4";
const BOARD = "space-y-3 rounded-[28px] bg-secondary p-3 sm:space-y-5 sm:rounded-[36px] sm:p-5";
const STICKER = "flex min-w-0 flex-col gap-3 rounded-2xl bg-card p-3 shadow-xs sm:flex-row sm:items-center";

export function PublicToolBoard() {
  return (
    <section aria-labelledby="board-heading" className="space-y-6">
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
    </section>
  );
}

function BoardHeading({ count }: { count?: number }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 id="board-heading" className="text-xl leading-7 font-semibold">
        In the Loop Right Now
      </h2>
      <p aria-live="polite" className="min-h-5 text-sm text-muted-foreground tabular-nums">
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
              <li key={i} className={STICKER}>
                <Skeleton className="size-12 rounded-[14px]" />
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
            <PublicToolCard key={`${i}-${tool.name}`} tool={tool} tilt={i % 2 === 0 ? "left" : "right"} hideOnMobile={i >= MOBILE_LIMIT} />
          ))}
        </ul>
        <div className="flex flex-col items-center gap-3 px-2 pt-1 pb-1 text-center sm:flex-row sm:justify-between sm:text-left">
          <p className="text-sm text-pretty">
            Sign in to see all {plural(all.length, "tool")}, who’s lending them and when they’re free.
          </p>
          <SignInCta variant="outline" className="max-sm:w-full" />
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
  tilt: "left" | "right";
  hideOnMobile: boolean;
}) {
  return (
    <li className={cn(STICKER, hideOnMobile && "max-sm:hidden")}>
      <CategoryArt
        category={tool.category}
        size="thumb"
        className={tilt === "left" ? "-rotate-3" : "rotate-2"}
      />
      <div className="min-w-0">
        <h3 className="line-clamp-2 text-sm leading-5 font-semibold break-words sm:text-base sm:leading-6">{tool.name}</h3>
        <p className="text-sm text-muted-foreground">{categoryLabel(tool.category)}</p>
      </div>
    </li>
  );
}
