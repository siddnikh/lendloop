"use client";

import { EmptyState, ErrorState } from "@/components/app/states";
import { Retryable } from "@/components/app/retryable";
import { CategoryTile } from "@/components/brand/category-icon";
import { SignInCta } from "@/components/landing/sign-in-cta";
import { Skeleton } from "@/components/ui/skeleton";
import { api, type PublicTool } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { isConfigured } from "@/lib/env";
import { plural } from "@/lib/format";
import { categoryLabel } from "@/lib/labels";

const PREVIEW_LIMIT = 12;
const GRID = "grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4";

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
        In the loop right now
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
        <ul className={GRID} aria-busy="true" aria-label="Loading tools">
          {Array.from({ length: 8 }, (_, i) => (
            <li key={i} className="flex items-center gap-3 rounded-xl bg-card p-3 shadow-sm">
              <Skeleton className="size-10 rounded-sm" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </li>
          ))}
        </ul>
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
      <ul className={GRID}>
        {all.slice(0, PREVIEW_LIMIT).map((tool, i) => (
          <PublicToolCard key={`${i}-${tool.name}`} tool={tool} />
        ))}
      </ul>
      {all.length > PREVIEW_LIMIT ? (
        <div className="flex flex-col items-center gap-3 rounded-xl bg-secondary px-4 py-6 text-center sm:flex-row sm:justify-between sm:text-left">
          <p className="text-sm text-pretty">
            Sign in to see all {plural(all.length, "tool")} and their availability.
          </p>
          <SignInCta />
        </div>
      ) : null}
    </>
  );
}

function PublicToolCard({ tool }: { tool: PublicTool }) {
  return (
    <li className="flex min-w-0 items-center gap-3 rounded-xl bg-card p-3 shadow-sm">
      <CategoryTile category={tool.category} />
      <div className="min-w-0">
        <h3 className="truncate text-base leading-6 font-semibold">{tool.name}</h3>
        <p className="text-sm text-muted-foreground">{categoryLabel(tool.category)}</p>
      </div>
    </li>
  );
}
