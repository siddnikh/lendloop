"use client";

import { useMutation } from "convex/react";
import type { OptimisticLocalStore } from "convex/browser";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { useMe } from "@/components/app/session";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/convex-api";
import { useAppQuery } from "@/lib/convex-hooks";
import { cn } from "@/lib/utils";
import {
  TOUR_START_ROUTE,
  placeCard,
  spotlightRect,
  stepsFor,
  type Rect,
  type TourStep,
} from "./tour-steps";

const LOCATE_TIMEOUT_MS = 2_500;
const START_TIMEOUT_MS = 4_000;
const AUTO_START_DELAY_MS = 700;

type TourContextValue = { start: () => void; active: boolean };

const TourContext = createContext<TourContextValue>({ start: () => {}, active: false });

export function useTour(): TourContextValue {
  return useContext(TourContext);
}

/** The visible element for a `data-tour` value: desktop nav and phone tab bar both carry one. */
export function findTourTarget(target: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

function markFinished(store: OptimisticLocalStore, outcome: "completed" | "skipped") {
  const status = store.getQuery(api.users.onboarding, {});
  if (!status) return;
  if (outcome === "skipped") {
    store.setQuery(api.users.onboarding, {}, { ...status, autoStartTour: false });
    return;
  }
  const steps = status.steps.map((s) => (s.key === "tour" ? { ...s, done: true } : s));
  const doneCount = steps.filter((s) => s.done).length;
  store.setQuery(api.users.onboarding, {}, {
    ...status,
    steps,
    doneCount,
    complete: doneCount === steps.length,
    tourCompleted: true,
    autoStartTour: false,
  });
}

type Tour = { steps: TourStep[]; index: number };

export function TourProvider({ children }: { children: ReactNode }) {
  const me = useMe();
  const router = useRouter();
  const pathname = usePathname();
  const status = useAppQuery(api.users.onboarding, {});
  const finishTour = useMutation(api.users.finishTour).withOptimisticUpdate((store, { outcome }) => markFinished(store, outcome));
  const [tour, setTour] = useState<Tour | null>(null);
  const [starting, setStarting] = useState(false);
  const autoStarted = useRef(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  const isAdmin = me?.role === "admin";

  const start = useCallback(() => {
    if (tour || starting) return;
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setStarting(true);
    if (window.location.pathname !== TOUR_START_ROUTE) router.push(TOUR_START_ROUTE);
  }, [tour, starting, router]);

  // Waits for Browse to render, then decides which optional steps have something to point at.
  useEffect(() => {
    if (!starting) return;
    const began = performance.now();
    let frame = 0;
    const check = () => {
      const ready = window.location.pathname === TOUR_START_ROUTE && findTourTarget("browse-filters");
      if (ready || performance.now() - began > START_TIMEOUT_MS) {
        setTour({ steps: stepsFor({ isAdmin, hasTarget: (t) => findTourTarget(t) !== null }), index: 0 });
        setStarting(false);
        return;
      }
      frame = requestAnimationFrame(check);
    };
    frame = requestAnimationFrame(check);
    return () => cancelAnimationFrame(frame);
  }, [starting, isAdmin]);

  // New accounts get the tour once, on Browse, shortly after the welcome.
  const autoStart = status.status === "success" && status.data.autoStartTour;
  useEffect(() => {
    if (!autoStart || autoStarted.current || tour || pathname !== TOUR_START_ROUTE) return;
    autoStarted.current = true;
    const timer = window.setTimeout(start, AUTO_START_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [autoStart, tour, pathname, start]);

  const step = tour ? tour.steps[tour.index] : null;
  useEffect(() => {
    if (step && pathname !== step.route) router.push(step.route);
  }, [step, pathname, router]);

  const end = useCallback(
    (outcome: "completed" | "skipped") => {
      setTour(null);
      finishTour({ outcome }).catch((error: unknown) => {
        console.error(error);
        toast.error("Couldn’t save your tour progress. It may start again next time you visit.");
      });
      const back = returnFocus.current;
      requestAnimationFrame(() => {
        if (back?.isConnected) back.focus();
        else document.getElementById("main")?.focus();
      });
    },
    [finishTour],
  );

  const go = useCallback(
    (delta: 1 | -1) => {
      if (!tour) return;
      const index = tour.index + delta;
      if (index < 0) return;
      if (index >= tour.steps.length) end("completed");
      else setTour({ ...tour, index });
    },
    [tour, end],
  );

  const value = useMemo(() => ({ start, active: tour !== null || starting }), [start, tour, starting]);

  return (
    <TourContext.Provider value={value}>
      {children}
      {tour && step ? (
        <TourStepView
          key={step.id}
          step={step}
          index={tour.index}
          total={tour.steps.length}
          onRoute={pathname === step.route}
          onNext={() => go(1)}
          onBack={() => go(-1)}
          onSkip={() => end("skipped")}
        />
      ) : null}
    </TourContext.Provider>
  );
}

function sameRect(a: Rect | null, b: Rect | null) {
  if (!a || !b) return a === b;
  return a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height;
}

function bottomInset(): number {
  const tabs = document.querySelector<HTMLElement>('nav[aria-label="Tabs"]');
  const r = tabs?.getBoundingClientRect();
  return r && r.height > 0 ? window.innerHeight - r.top : 0;
}

type Layout = { target: Rect | null; card: { top: number; left: number } };

function TourStepView({
  step,
  index,
  total,
  onRoute,
  onNext,
  onBack,
  onSkip,
}: {
  step: TourStep;
  index: number;
  total: number;
  onRoute: boolean;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const titleId = useId();
  const bodyId = useId();
  const last = index === total - 1;

  // Measured every frame: the target can move as data loads, the page scrolls or the
  // keyboard opens. State only changes when something actually moved.
  useEffect(() => {
    if (!onRoute) return;
    const began = performance.now();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let scrolled = false;
    let gaveUp = !step.target;
    let frame = 0;
    let previous: Layout | null = null;
    const tick = () => {
      const el = step.target && !gaveUp ? findTourTarget(step.target) : null;
      if (step.target && !el && !gaveUp && performance.now() - began > LOCATE_TIMEOUT_MS) gaveUp = true;
      if (el && !scrolled) {
        scrolled = true;
        el.scrollIntoView({ block: "center", inline: "nearest", behavior: reduce ? "auto" : "smooth" });
      }
      const card = cardRef.current;
      if (card && (el || gaveUp)) {
        const r = el?.getBoundingClientRect();
        const target = r ? { top: r.top, left: r.left, width: r.width, height: r.height } : null;
        const next: Layout = {
          target,
          card: placeCard(
            target,
            { width: card.offsetWidth, height: card.offsetHeight },
            { width: window.innerWidth, height: window.innerHeight },
            bottomInset(),
          ),
        };
        if (!previous || !sameRect(previous.target, next.target) || previous.card.top !== next.card.top || previous.card.left !== next.card.left) {
          previous = next;
          setLayout(next);
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [onRoute, step.target]);

  const placed = layout !== null;
  useEffect(() => {
    if (placed) titleRef.current?.focus({ preventScroll: true });
  }, [placed]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onSkip();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        onNext();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        onBack();
      } else if (event.key === "Tab") {
        const card = cardRef.current;
        if (!card) return;
        const focusable = [...card.querySelectorAll<HTMLElement>("button:not([disabled])")];
        if (focusable.length === 0) return;
        const first = focusable[0];
        const lastEl = focusable[focusable.length - 1];
        const inside = card.contains(document.activeElement);
        if (event.shiftKey && (!inside || document.activeElement === first || document.activeElement === titleRef.current)) {
          event.preventDefault();
          lastEl.focus();
        } else if (!event.shiftKey && (!inside || document.activeElement === lastEl)) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onNext, onBack, onSkip]);

  const spot = layout?.target ? spotlightRect(layout.target) : null;

  return createPortal(
    <div className="fixed inset-0 z-[80]" data-tour-overlay="">
      {spot ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-2xl ring-2 ring-primary transition-[top,left,width,height] duration-200 ease-[var(--ease-out-soft)] motion-reduce:transition-none"
          style={{ top: spot.top, left: spot.left, width: spot.width, height: spot.height, boxShadow: "0 0 0 200vmax rgb(0 0 0 / 0.55)" }}
        />
      ) : (
        <div aria-hidden="true" className="absolute inset-0 bg-black/55" />
      )}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        className={cn(
          "absolute w-[min(22rem,calc(100vw-2rem))] rounded-2xl bg-popover p-4 text-popover-foreground shadow-xl ring-1 ring-border transition-[top,left,opacity] duration-200 ease-[var(--ease-out-soft)] motion-reduce:transition-none sm:p-5",
          placed ? "opacity-100" : "opacity-0",
        )}
        style={layout ? { top: layout.card.top, left: layout.card.left } : { top: 0, left: 0 }}
      >
        <p className="text-xs font-medium text-muted-foreground tabular-nums">
          Step {index + 1} of {total}
        </p>
        <h2 ref={titleRef} id={titleId} tabIndex={-1} className="mt-1 text-base font-semibold text-balance outline-none">
          {step.title}
        </h2>
        <p id={bodyId} className="mt-1.5 text-sm text-pretty text-muted-foreground">
          {step.body}
        </p>
        <div aria-hidden="true" className="mt-4 flex gap-1">
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={cn("h-1 flex-1 rounded-full", i <= index ? "bg-primary" : "bg-muted")} />
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between gap-2">
          {last ? (
            <span />
          ) : (
            <Button variant="ghost" size="sm" onClick={onSkip} className="-ml-2">
              Skip tour
            </Button>
          )}
          <div className="flex gap-2">
            {index > 0 ? (
              <Button variant="outline" size="sm" onClick={onBack}>
                Back
              </Button>
            ) : null}
            <Button size="sm" onClick={onNext}>
              {last ? "Done" : index === 0 ? "Show me around" : "Next"}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
