"use client";

import { ChevronRight, Info, Plus, Search, X } from "lucide-react";
import Link from "next/link";
import { Fragment, useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ActionButton } from "@/components/app/action-button";
import { PageHeader } from "@/components/app/page-header";
import { Retryable } from "@/components/app/retryable";
import { EmptyState, ErrorState, LinkButton } from "@/components/app/states";
import { StatusBadge } from "@/components/app/status-badge";
import { ToolPhoto } from "@/components/brand/tool-photo";
import { CategoryIcon } from "@/components/brand/category-icon";
import { FirstSteps, FirstStepsButton } from "@/components/onboarding/first-steps";
import { BROWSE_GRID_LARGE, BrowseToolCard, BrowseToolCardSkeleton } from "@/components/tools/browse-tool-card";
import { HowItWorks } from "@/components/tools/how-it-works";
import { ToolQuickView, type QuickViewIntent } from "@/components/tools/tool-quick-view";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { api, type Category, type LoanView, type ToolCard as ToolCardData } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { daysBetween, plural, todayUtc } from "@/lib/format";
import { CATEGORIES, categoryLabel, isCategory, loanDisplayStatus } from "@/lib/labels";
import { personName } from "@/lib/people";
import { SEARCH_EXAMPLES, searchTools, type SearchMatch } from "@/lib/search";
import { useMediaQuery } from "@/lib/use-media-query";
import { useUrlParams } from "@/lib/use-url-param";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 48;

export function BrowseView() {
  const { searchParams, setParams } = useUrlParams();
  const rawCategory = searchParams.get("category");
  const category = isCategory(rawCategory) ? rawCategory : undefined;
  const availableOnly = searchParams.get("available") === "1";
  const q = searchParams.get("q") ?? "";
  // Only one copy of the filters is mounted, so their ids stay unique. The page renders only
  // after sign-in on the client, so there is no server markup to mismatch.
  const wide = useMediaQuery("(min-width: 1024px)", true);
  const [sheet, setSheet] = useState(false);
  const { tools, results } = useBrowseResults(category, availableOnly, q);

  const search = (
    <SearchField
      initial={q}
      wide={wide}
      resultCount={q && tools.status === "success" ? results.length : undefined}
      onCommit={(value) => setParams({ q: value || null })}
    />
  );
  const categories = (
    <CategoryFilter value={category} stacked={wide} onChange={(value) => setParams({ category: value ?? null })} />
  );
  const availableToggle = (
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
  );

  return (
    <div data-wide-page="" className="lg:grid lg:grid-cols-[17.5rem_minmax(0,1fr)] lg:items-start lg:gap-8 xl:grid-cols-[18.75rem_minmax(0,1fr)]">
      {wide ? (
        <aside
          aria-label="Search and filters"
          className="sticky top-[5.5rem] max-h-[calc(100dvh-7rem)] space-y-5 overflow-y-auto overscroll-contain pr-1 pb-4 no-scrollbar"
        >
          <div data-tour="browse-filters" className="space-y-4">
            {search}
            {categories}
            {availableToggle}
          </div>
          <YourRequests layout="list" />
          <Retryable>
            <FirstSteps />
          </Retryable>
          <HowItWorks layout="stacked" />
        </aside>
      ) : null}
      <div className="min-w-0 space-y-5">
        <Retryable>
          <BrowseHeader />
        </Retryable>
        {wide ? null : (
          <div className="space-y-3">
            <div data-tour="browse-filters" className="space-y-3">
              {search}
              {categories}
            </div>
            <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 py-0.5 no-scrollbar">
              {availableToggle}
              <span className="flex-1" />
              <FirstStepsButton onOpen={() => setSheet(true)} />
            </div>
          </div>
        )}
        <Retryable>
          <ToolResults
            category={category}
            availableOnly={availableOnly}
            query={q}
            onClear={() => setParams({ category: null, q: null, available: null })}
            onIncludeOnLoan={() => setParams({ available: null })}
            afterFirstRow={wide ? null : <YourRequests layout="strip" />}
          />
        </Retryable>
        {/* On a phone the explainer goes after the tools, so it never pushes them off screen. */}
        {wide ? null : <HowItWorks layout="stacked" />}
      </div>
      {wide ? null : (
        <Sheet open={sheet} onOpenChange={setSheet}>
          <SheetContent side="bottom" className="max-h-[88dvh] gap-0 overflow-y-auto overscroll-contain pb-safe">
            <SheetHeader className="sr-only">
              <SheetTitle>First steps</SheetTitle>
              <SheetDescription>Things to try in LendLoop. They tick themselves off as you go.</SheetDescription>
            </SheetHeader>
            <div className="px-4 pt-12 pb-6">
              <Retryable>
                <FirstSteps onAction={() => setSheet(false)} className="p-0 shadow-none ring-0" />
              </Retryable>
            </div>
          </SheetContent>
        </Sheet>
      )}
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

type Result = { item: ToolCardData; match: SearchMatch };

// Out-on-loan tools stay listed (with Notify me) but sort after the ones you can borrow today;
// a search keeps that order within direct and related matches. Both the grid and the result
// count in the search box use this; Convex shares the one subscription between them.
function useBrowseResults(category: Category | undefined, availableOnly: boolean, query: string) {
  const tools = useAppQuery(api.tools.list, category ? { category } : {});
  const results = useMemo((): Result[] => {
    if (tools.status !== "success") return [];
    const base = tools.data
      .filter((tool) => !availableOnly || tool.availability !== "on_loan")
      .sort((a, b) => Number(a.availability === "on_loan") - Number(b.availability === "on_loan"));
    return query ? searchTools(base, query) : base.map((item) => ({ item, match: "name" }));
  }, [tools, availableOnly, query]);
  return { tools, results };
}

const EXAMPLE_EVERY_MS = 3_000;

function SearchField({
  initial,
  wide,
  resultCount,
  onCommit,
}: {
  initial: string;
  wide: boolean;
  resultCount?: number;
  onCommit: (value: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  const [example, setExample] = useState(0);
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

  // A new example in the placeholder every few seconds while the box is empty and idle.
  useEffect(() => {
    if (value || focused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => setExample((i) => (i + 1) % SEARCH_EXAMPLES.length), EXAMPLE_EVERY_MS);
    return () => clearInterval(timer);
  }, [value, focused]);

  // "/" jumps to search from anywhere on the page that isn't already a text field.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable=''], [contenteditable='true'], [role='dialog']")) return;
      if (document.querySelector("[data-tour-overlay]")) return;
      event.preventDefault();
      inputRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const clear = () => {
    setValue("");
    setCommitted("");
    onCommit("");
    inputRef.current?.focus();
  };

  const showCount = resultCount !== undefined && value.trim() !== "" && value.trim() === committed;

  return (
    <div className="flex items-center gap-1.5">
      <div className="group/search relative min-w-0 flex-1">
        <Label htmlFor="tool-search" className="sr-only">
          Search tools
        </Label>
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within/search:text-foreground"
        />
        <Input
          ref={inputRef}
          id="tool-search"
          type="search"
          name="q"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          placeholder={`Search for a ${SEARCH_EXAMPLES[example]}…`}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && value) {
              e.preventDefault();
              clear();
            }
          }}
          className={cn(
            "h-12 rounded-full bg-card pl-11 text-base shadow-sm [&::-webkit-search-cancel-button]:hidden",
            value ? "pr-24" : wide ? "pr-11" : "pr-4",
          )}
        />
        <span className="absolute inset-y-0 right-1.5 flex items-center gap-1">
          {showCount ? (
            <span aria-hidden="true" className="px-1 text-xs text-muted-foreground tabular-nums">
              {resultCount === 0 ? "None" : `${resultCount} found`}
            </span>
          ) : null}
          {value ? (
            <button
              type="button"
              onClick={clear}
              aria-label="Clear search"
              className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground transition-[background-color,color,scale] duration-[120ms] hover:bg-accent hover:text-foreground active:scale-[0.96]"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          ) : wide && !focused ? (
            <kbd
              aria-hidden="true"
              title="Press / to search"
              className="mr-2 inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-muted px-1.5 font-sans text-xs font-medium text-muted-foreground ring-1 ring-border"
            >
              /
            </kbd>
          ) : null}
        </span>
      </div>
      <SearchHelp />
    </div>
  );
}

function SearchHelp() {
  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        aria-label="How search works"
        className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none transition-[background-color,color,scale] duration-[120ms] hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.96]"
      >
        <Info aria-hidden="true" className="size-5" />
      </PopoverTrigger>
      <PopoverContent side="bottom" align="end" className="w-64">
        <p className="text-pretty">
          Search finds related things too. Try ‘driller’: you’ll see drills, impact drivers and screwdriver sets.
        </p>
      </PopoverContent>
    </Popover>
  );
}

function CategoryFilter({
  value,
  stacked = false,
  onChange,
}: {
  value?: Category;
  stacked?: boolean;
  onChange: (value?: Category) => void;
}) {
  const chips: { value?: Category; label: string }[] = [{ label: "All" }, ...CATEGORIES];
  return (
    <div
      role="group"
      aria-label="Filter by category"
      className={cn(
        "min-w-0",
        !stacked && "-mx-4 overflow-x-auto px-4 no-scrollbar max-md:fade-x md:mx-0 md:overflow-visible md:px-0",
      )}
    >
      <div className={cn("flex gap-2", stacked ? "flex-wrap" : "w-max pr-6 md:w-auto md:flex-wrap md:pr-0")}>
        {chips.map((chip) => {
          const pressed = chip.value === value;
          return (
            <button
              key={chip.label}
              type="button"
              aria-pressed={pressed}
              onClick={() => onChange(chip.value)}
              className={cn(
                "inline-flex shrink-0 items-center gap-2 rounded-full text-sm font-medium transition-[background-color,color,box-shadow,scale] duration-150 active:scale-[0.96]",
                stacked ? "h-9 px-3" : "h-10 px-4",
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


function ToolResults({
  category,
  availableOnly,
  query,
  onClear,
  onIncludeOnLoan,
  afterFirstRow,
}: {
  category?: Category;
  availableOnly: boolean;
  query: string;
  onClear: () => void;
  onIncludeOnLoan: () => void;
  afterFirstRow?: ReactNode;
}) {
  const deferredQuery = useDeferredValue(query);
  const { tools, results } = useBrowseResults(category, availableOnly, deferredQuery);
  const visible = results.map((r) => r.item);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [quick, setQuick] = useState<{ id: ToolCardData["id"]; intent: QuickViewIntent } | null>(null);
  const twoUp = useMediaQuery("(min-width: 640px)", false);

  if (tools.status === "pending") {
    return (
      <div className={BROWSE_GRID_LARGE} aria-busy="true" aria-label="Loading tools">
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

  const shownResults = results.slice(0, limit);
  const shown = shownResults.map((r) => r.item);
  const firstRow = twoUp ? 2 : 1;
  // Read the live row so the open quick view follows Notify me and availability changes.
  const quickTool = quick ? (tools.data.find((t) => t.id === quick.id) ?? null) : null;
  const outCount = visible.filter((t) => t.availability === "on_loan").length;
  const firstBorrowable = shown.findIndex((t) => !t.isMine && t.availability !== "on_loan");
  const firstOut = shown.findIndex((t) => !t.isMine && t.availability === "on_loan");
  return (
    <div className="space-y-4">
      <ResultsLine
        text={`Showing ${plural(visible.length, noun)}${availableOnly ? " available now" : ""}${deferredQuery ? ` matching “${deferredQuery}”` : ""}${!availableOnly && outCount > 0 ? `. ${outCount} out right now. Tap Notify me to hear when ${outCount === 1 ? "it’s" : "they’re"} free.` : ""}`}
      />
      <ul className={BROWSE_GRID_LARGE}>
        {shownResults.map(({ item: tool, match }, i) => (
          <Fragment key={tool.id}>
            <li
              className="relative flex"
              data-tour={i === firstBorrowable ? "browse-tool" : i === firstOut ? "browse-out-tool" : undefined}
            >
              <BrowseToolCard
                tool={tool}
                large
                priority={i < 4}
                onOpen={(t, intent) => setQuick({ id: t.id, intent })}
              />
              {match === "related" ? (
                <span className="pointer-events-none absolute top-4 right-4 z-10 inline-flex h-6 items-center rounded-full bg-card/90 px-2.5 text-xs font-medium text-muted-foreground shadow-xs backdrop-blur">
                  Related
                  <span className="sr-only"> to your search</span>
                </span>
              ) : null}
            </li>
            {afterFirstRow && i === Math.min(firstRow, shownResults.length) - 1 ? (
              <li className="col-span-full min-w-0">{afterFirstRow}</li>
            ) : null}
          </Fragment>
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

// Kept for screen readers, so filtering is announced; sighted people see the cards change.
function ResultsLine({ text }: { text: string }) {
  return (
    <p aria-live="polite" className="sr-only">
      {text}
    </p>
  );
}

const REQUESTS_SHOWN = 3;

type Timing = { text: string; urgent: boolean };

function requestTiming(loan: LoanView, today: string): Timing {
  if (loan.status === "approved" && loan.startDate <= today) {
    const left = daysBetween(today, loan.endDate);
    if (left < 0) return { text: `Was due back ${left === -1 ? "yesterday" : `${-left} days ago`}`, urgent: true };
    if (left === 0) return { text: "Due back today", urgent: true };
    if (left === 1) return { text: "Due back tomorrow", urgent: false };
    return { text: `${left} days left`, urgent: false };
  }
  const until = daysBetween(today, loan.startDate);
  const starts = until === 0 ? "Starts today" : until === 1 ? "Starts tomorrow" : `Starts in ${until} days`;
  return loan.status === "requested"
    ? { text: `${starts} if ${personName(loan.counterpart, "lender")} says yes`, urgent: false }
    : { text: starts, urgent: false };
}

// Out with you first (overdue at the top), then bookings and requests by start date.
function activeRequests(loans: LoanView[], today: string): LoanView[] {
  const rank = (l: LoanView) => (l.status === "approved" && l.startDate <= today ? (l.isOverdue ? 0 : 1) : l.status === "approved" ? 2 : 3);
  return loans
    .filter((l) => l.status === "approved" || (l.status === "requested" && l.startDate >= today))
    .sort((a, b) => rank(a) - rank(b) || a.startDate.localeCompare(b.startDate));
}

/** What you've asked to borrow and what's out with you. Hidden when there's nothing. */
function YourRequests({ layout }: { layout: "list" | "strip" }) {
  const loans = useAppQuery(api.loans.listMyRequests, {});
  const today = todayUtc();
  // Supplementary: Borrowing has the full list with its own loading and error states.
  if (loans.status !== "success") return null;
  const active = activeRequests(loans.data, today);
  if (active.length === 0) return null;
  const shown = active.slice(0, REQUESTS_SHOWN);
  const more = active.length - shown.length;
  const strip = layout === "strip";
  return (
    <section aria-labelledby={`your-requests-${layout}`} className={cn(strip ? "py-1" : "rounded-2xl bg-card p-3 shadow-sm ring-1 ring-border/60")}>
      <div className={cn("flex items-baseline justify-between gap-2", strip ? "mb-2" : "mb-1 px-1")}>
        <h2 id={`your-requests-${layout}`} className="text-base font-semibold">
          Your requests
        </h2>
        <Link href="/requests" className="inline-flex items-center gap-0.5 text-sm font-medium text-link hover:underline">
          {more > 0 ? `All ${active.length}` : "Borrowing"}
          <ChevronRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      <ul className={cn(strip ? "-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 no-scrollbar" : "space-y-0.5")}>
        {shown.map((loan) => {
          const timing = requestTiming(loan, today);
          return (
            <li key={loan.id} className={cn(strip && "w-64 shrink-0")}>
              <Link
                href={`/loans/${loan.id}`}
                className={cn(
                  "flex items-center gap-3 rounded-xl p-2 outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
                  strip && "bg-card shadow-sm ring-1 ring-border/60",
                )}
              >
                <ToolPhoto
                  photoUrl={loan.tool.photoUrl}
                  category={loan.tool.category}
                  name={loan.tool.name}
                  sizes="56px"
                  className="aspect-square w-12 rounded-lg"
                />
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="block truncate text-sm font-medium">{loan.tool.name}</span>
                  <StatusBadge status={loanDisplayStatus(loan, today)} className="h-5 text-[0.6875rem]" />
                  <span className={cn("block truncate text-xs tabular-nums", timing.urgent ? "font-medium text-foreground" : "text-muted-foreground")}>
                    {timing.text}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
