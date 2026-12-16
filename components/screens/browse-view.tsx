"use client";

import { Plus, Search } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { ActionButton } from "@/components/app/action-button";
import { PageHeader } from "@/components/app/page-header";
import { Retryable } from "@/components/app/retryable";
import { EmptyState, ErrorState, LinkButton } from "@/components/app/states";
import { CategoryIcon } from "@/components/brand/category-icon";
import { BROWSE_GRID, BrowseToolCard, BrowseToolCardSkeleton } from "@/components/tools/browse-tool-card";
import { HowItWorks } from "@/components/tools/how-it-works";
import { ToolQuickView, type QuickViewIntent } from "@/components/tools/tool-quick-view";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { api, type Category, type ToolCard as ToolCardData } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { plural } from "@/lib/format";
import { CATEGORIES, categoryLabel, isCategory } from "@/lib/labels";
import { useUrlParams } from "@/lib/use-url-param";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 48;

export function BrowseView() {
  const { searchParams, setParams } = useUrlParams();
  const rawCategory = searchParams.get("category");
  const category = isCategory(rawCategory) ? rawCategory : undefined;
  const availableOnly = searchParams.get("available") === "1";
  const q = searchParams.get("q") ?? "";

  return (
    <div className="space-y-6">
      <Retryable>
        <BrowseHeader />
      </Retryable>
      <HowItWorks />
      <div className="space-y-4">
        <SearchField initial={q} onCommit={(value) => setParams({ q: value || null })} />
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <CategoryFilter value={category} onChange={(value) => setParams({ category: value ?? null })} />
          <div className="flex shrink-0 items-center gap-3">
            <Switch
              id="available-only"
              checked={availableOnly}
              onCheckedChange={(checked) => setParams({ available: checked ? "1" : null })}
            />
            <Label htmlFor="available-only" className="text-sm font-normal">
              Available now only
            </Label>
          </div>
        </div>
      </div>
      <Retryable>
        <ToolResults
          category={category}
          availableOnly={availableOnly}
          query={q}
          onClear={() => setParams({ category: null, q: null, available: null })}
          onIncludeOnLoan={() => setParams({ available: null })}
        />
      </Retryable>
    </div>
  );
}

function BrowseHeader() {
  const all = useAppQuery(api.tools.list, {});
  const count = all.status === "success" ? all.data.length : undefined;
  return (
    <PageHeader
      title="Browse tools"
      description={count === undefined ? " " : `${plural(count, "tool")} from your neighbours`}
    />
  );
}

function SearchField({ initial, onCommit }: { initial: string; onCommit: (value: string) => void }) {
  const [value, setValue] = useState(initial);
  const [lastSeen, setLastSeen] = useState(initial);
  const [committed, setCommitted] = useState(initial);

  // Adopt URL changes we didn't make ourselves (Clear filters, back/forward).
  if (initial !== lastSeen) {
    setLastSeen(initial);
    if (initial !== committed) {
      setCommitted(initial);
      setValue(initial);
    }
  }

  useEffect(() => {
    const next = value.trim();
    if (next === committed) return;
    const timer = setTimeout(() => {
      setCommitted(next);
      onCommit(next);
    }, 250);
    return () => clearTimeout(timer);
  }, [value, committed, onCommit]);
  return (
    <div className="relative">
      <Label htmlFor="tool-search" className="sr-only">
        Search tools
      </Label>
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        id="tool-search"
        type="search"
        name="q"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
        placeholder="Search for a drill, ladder, tent…"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="h-11 pl-9 text-base shadow-xs md:max-w-md md:text-sm"
      />
    </div>
  );
}

function CategoryFilter({ value, onChange }: { value?: Category; onChange: (value?: Category) => void }) {
  const chips: { value?: Category; label: string }[] = [{ label: "All" }, ...CATEGORIES];
  return (
    <div role="group" aria-label="Filter by category" className="-mx-4 min-w-0 overflow-x-auto px-4 no-scrollbar max-md:fade-x md:mx-0 md:overflow-visible md:px-0">
      <div className="flex w-max gap-2 pr-6 md:w-auto md:flex-wrap md:pr-0">
        {chips.map((chip) => {
          const pressed = chip.value === value;
          return (
            <button
              key={chip.label}
              type="button"
              aria-pressed={pressed}
              onClick={() => onChange(chip.value)}
              className={cn(
                "inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium transition-[background-color,color,box-shadow,scale] duration-150 active:scale-[0.96]",
                pressed
                  ? "bg-primary text-primary-foreground"
                  : "bg-card text-muted-foreground shadow-xs hover:bg-accent hover:text-foreground",
              )}
            >
              {chip.value ? <CategoryIcon category={chip.value} className="size-4" /> : null}
              {chip.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function matches(tool: ToolCardData, query: string) {
  const needle = query.toLowerCase();
  return tool.name.toLowerCase().includes(needle) || tool.description.toLowerCase().includes(needle);
}

function ToolResults({
  category,
  availableOnly,
  query,
  onClear,
  onIncludeOnLoan,
}: {
  category?: Category;
  availableOnly: boolean;
  query: string;
  onClear: () => void;
  onIncludeOnLoan: () => void;
}) {
  const tools = useAppQuery(api.tools.list, category ? { category } : {});
  const deferredQuery = useDeferredValue(query);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [quick, setQuick] = useState<{ id: ToolCardData["id"]; intent: QuickViewIntent } | null>(null);

  const visible = useMemo(() => {
    if (tools.status !== "success") return [];
    const filtered = tools.data.filter(
      (tool) => (!availableOnly || tool.availability !== "on_loan") && (!deferredQuery || matches(tool, deferredQuery)),
    );
    // Out-on-loan tools stay listed (with Notify me) but sort after the ones you can borrow today.
    return filtered.sort((a, b) => Number(a.availability === "on_loan") - Number(b.availability === "on_loan"));
  }, [tools, availableOnly, deferredQuery]);

  if (tools.status === "pending") {
    return (
      <div className={BROWSE_GRID} aria-busy="true" aria-label="Loading tools">
        {Array.from({ length: 6 }, (_, i) => (
          <BrowseToolCardSkeleton key={i} />
        ))}
      </div>
    );
  }

  if (tools.status === "error") {
    return <ErrorState title="Couldn’t load tools" />;
  }

  const filtersActive = Boolean(category || deferredQuery);
  const noun = category ? `${categoryLabel(category).toLowerCase()} tool` : "tool";

  if (tools.data.length === 0 && !category) {
    return (
      <EmptyState
        illustration="empty-tools"
        title="No tools in the loop yet"
        body="Be the first. List something you’d lend a neighbour."
        action={<LinkButton href="/tools/new">List a tool</LinkButton>}
      />
    );
  }

  if (visible.length === 0) {
    const categoryWord = category ? `${categoryLabel(category).toLowerCase()} ` : "";
    const title = deferredQuery
      ? `No matches for “${deferredQuery}”`
      : `No ${categoryWord}tools ${availableOnly ? "available" : "found"}`;
    const body = deferredQuery
      ? "Check the spelling, or try a broader word like ‘drill’."
      : availableOnly
        ? "Try another category, or include tools that are on loan right now."
        : "Nobody has listed one yet. If you own one, you could be the first.";
    return (
      <>
        <ResultsLine text={`No ${noun}s${availableOnly ? " available now" : ""}${deferredQuery ? ` matching “${deferredQuery}”` : ""}`} />
        <EmptyState
          illustration="no-results"
          title={title}
          body={body}
          action={
            <>
              {filtersActive ? (
                <ActionButton variant="outline" onClick={onClear}>
                  Clear filters
                </ActionButton>
              ) : null}
              {availableOnly ? (
                <ActionButton variant={filtersActive ? "ghost" : "outline"} onClick={onIncludeOnLoan}>
                  Show tools that are out
                </ActionButton>
              ) : null}
            </>
          }
          secondaryAction={
            category || !availableOnly ? (
              <LinkButton href={category ? `/tools/new?category=${category}` : "/tools/new"} variant="ghost">
                <Plus aria-hidden="true" />
                List a tool
              </LinkButton>
            ) : null
          }
        />
      </>
    );
  }

  const shown = visible.slice(0, limit);
  // Read the live row so the open quick view follows Notify me and availability changes.
  const quickTool = quick ? (tools.data.find((t) => t.id === quick.id) ?? null) : null;
  const outCount = visible.filter((t) => t.availability === "on_loan").length;
  return (
    <div className="space-y-4">
      <ResultsLine
        text={`Showing ${plural(visible.length, noun)}${availableOnly ? " available now" : ""}${deferredQuery ? ` matching “${deferredQuery}”` : ""}${!availableOnly && outCount > 0 ? `. ${outCount} out right now. Tap Notify me to hear when ${outCount === 1 ? "it’s" : "they’re"} free.` : ""}`}
      />
      <ul className={BROWSE_GRID}>
        {shown.map((tool, i) => (
          <li key={tool.id} className="flex">
            <BrowseToolCard
              tool={tool}
              priority={i < 4}
              onOpen={(t, intent) => setQuick({ id: t.id, intent })}
            />
          </li>
        ))}
      </ul>
      <ToolQuickView tool={quickTool} intent={quick?.intent ?? "view"} onClose={() => setQuick(null)} />
      <div className="flex justify-center pt-2">
        {visible.length > limit ? (
          <ActionButton variant="outline" onClick={() => setLimit((n) => n + PAGE_SIZE)}>
            Load more
          </ActionButton>
        ) : visible.length > PAGE_SIZE ? (
          <p className="text-sm text-muted-foreground">That’s every tool.</p>
        ) : null}
      </div>
    </div>
  );
}

function ResultsLine({ text }: { text: string }) {
  return (
    <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
      {text}
    </p>
  );
}
