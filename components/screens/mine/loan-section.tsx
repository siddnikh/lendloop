"use client";

import { ChevronDown } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * One stacked group of loan rows with a heading and a count. An empty section shrinks to one line;
 * a collapsible one (History) starts closed behind a "Show N …" button.
 */
export function LoanSection({
  id,
  title,
  count,
  empty,
  collapsible = false,
  linked = false,
  showLabel,
  hideLabel,
  children,
}: {
  id: string;
  title: string;
  count: number;
  /** Rendered rows, including any still playing their exit animation. */
  children: ReactNode[];
  empty: string;
  collapsible?: boolean;
  /** The URL points at this section, so a collapsed one opens. */
  linked?: boolean;
  /** Collapsed button text, e.g. "Show 3 past loans". */
  showLabel?: string;
  hideLabel?: string;
}) {
  const headingId = useId();
  const listId = useId();
  const [open, setOpen] = useState(!collapsible || linked);
  const [wasLinked, setWasLinked] = useState(linked);
  if (linked !== wasLinked) {
    setWasLinked(linked);
    if (linked) setOpen(true);
  }
  const hasRows = children.length > 0;

  return (
    <section id={id} aria-labelledby={headingId} className="max-w-3xl scroll-mt-24 space-y-3">
      <h2 id={headingId} className="flex items-baseline gap-2 text-lg leading-7 font-semibold">
        {title}
        <span className="text-base font-medium text-muted-foreground tabular-nums">
          <span aria-hidden="true">· </span>
          {count}
        </span>
      </h2>
      {!hasRows ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <>
          {collapsible ? (
            <Button
              type="button"
              variant="outline"
              aria-expanded={open}
              aria-controls={listId}
              onClick={() => setOpen((o) => !o)}
              className="w-full sm:w-auto"
            >
              {open ? (hideLabel ?? "Hide") : (showLabel ?? "Show")}
              <ChevronDown aria-hidden="true" className={cn("size-4 motion-safe:transition-transform", open && "rotate-180")} />
            </Button>
          ) : null}
          <ul id={listId} hidden={!open} className="space-y-3">
            {children}
          </ul>
        </>
      )}
    </section>
  );
}

/**
 * Bring the section named in the URL into view once the rows exist: `#out` from links, or the
 * `?status=` value the old tabbed pages used. Returns that section id so a collapsed one can open.
 */
export function useLinkedSection(ready: boolean, legacy: Record<string, string>): string | null {
  const params = useSearchParams();
  const fromQuery = legacy[params.get("status") ?? ""] ?? null;
  const [target, setTarget] = useState<string | null>(fromQuery);

  useEffect(() => {
    const hash = window.location.hash.slice(1);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the hash only exists in the browser
    if (hash) setTarget(hash);
  }, []);

  useEffect(() => {
    if (!ready || !target) return;
    const el = document.getElementById(target);
    if (!el) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  }, [ready, target]);

  return target;
}
