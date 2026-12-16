"use client";

import { useMutation } from "convex/react";
import type { OptimisticLocalStore } from "convex/browser";
import { Check, ListChecks, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ActionButton } from "@/components/app/action-button";
import { NeighbourAvatar } from "@/components/app/neighbour-avatar";
import { useRetry } from "@/components/app/retryable";
import { useMe, useMyImageUrl } from "@/components/app/session";
import { useTour } from "@/components/onboarding/tour";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import type { OnboardingStatus, OnboardingStepKey } from "@/convex/users";
import { celebrate } from "@/lib/celebrate";
import { api } from "@/lib/convex-api";
import { useAppMutation, useAppQuery } from "@/lib/convex-hooks";
import { cn } from "@/lib/utils";

const COPY: Record<OnboardingStepKey, { title: string; hint: string }> = {
  name: { title: "Add your first name", hint: "So neighbours know who’s asking." },
  list: { title: "List something you’re happy to lend", hint: "A photo and a line about it. Takes a minute." },
  borrow: { title: "Ask to borrow something", hint: "Pick a tool, choose your dates and add a note." },
  watch: { title: "Turn on Notify me for something that’s out", hint: "We’ll tell you here when it’s free." },
  tour: { title: "Take the tour", hint: "A one-minute look around." },
};

function setDismissedLocally(store: OptimisticLocalStore, dismissed: boolean) {
  const status = store.getQuery(api.users.onboarding, {});
  if (status) store.setQuery(api.users.onboarding, {}, { ...status, checklistDismissed: dismissed });
}

function useOnboarding() {
  return useAppQuery(api.users.onboarding, {});
}

function useDismiss() {
  const mutate = useMutation(api.users.setChecklistDismissed).withOptimisticUpdate((store, { dismissed }) =>
    setDismissedLocally(store, dismissed),
  );
  return (dismissed: boolean) =>
    mutate({ dismissed }).catch((error: unknown) => {
      console.error(error);
      toast.error(dismissed ? "Couldn’t hide your first steps. Try again in a moment." : "Couldn’t show your first steps. Try again in a moment.");
    });
}

function spotlight(selector: string) {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) return false;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
  (el.querySelector<HTMLElement>("a, button") ?? el).focus({ preventScroll: true });
  return true;
}

/**
 * The first steps checklist. On a wide screen it sits in the Browse sidebar and collapses to a
 * pill when hidden; on a phone it lives in a sheet behind `FirstStepsButton`.
 */
export function FirstSteps({ className, onAction }: { className?: string; onAction?: () => void }) {
  const status = useOnboarding();
  const dismiss = useDismiss();
  const retry = useRetry();

  if (status.status === "pending") {
    return <Skeleton aria-label="Loading your first steps" className={cn("h-48 rounded-2xl", className)} />;
  }
  if (status.status === "error") {
    return (
      <div role="alert" className={cn("rounded-2xl bg-card p-4 text-sm shadow-xs", className)}>
        <p className="font-medium">Couldn’t load your first steps</p>
        <p className="mt-1 text-muted-foreground">This is usually a brief connection issue.</p>
        {retry ? (
          <Button variant="outline" size="sm" className="mt-3" onClick={retry}>
            <RotateCcw aria-hidden="true" />
            Try again
          </Button>
        ) : null}
      </div>
    );
  }
  const data = status.data;
  if (data.complete && data.checklistDismissed) return null;
  if (data.checklistDismissed && !onAction) {
    return (
      <button
        type="button"
        data-tour="first-steps"
        onClick={() => void dismiss(false)}
        className={cn(
          "inline-flex h-9 items-center gap-2 rounded-full bg-card px-3.5 text-sm font-medium shadow-xs ring-1 ring-border transition-[background-color,scale] duration-[120ms] hover:bg-accent active:scale-[0.96]",
          className,
        )}
      >
        <ListChecks aria-hidden="true" className="size-4" />
        First steps
        <span className="text-muted-foreground tabular-nums">
          {data.doneCount} of {data.total}
        </span>
        <span className="sr-only">, show them</span>
      </button>
    );
  }
  return (
    <ChecklistCard
      data={data}
      className={className}
      onAction={onAction}
      onHide={() => {
        void dismiss(true);
        onAction?.();
      }}
    />
  );
}

function ChecklistCard({
  data,
  className,
  onAction,
  onHide,
}: {
  data: OnboardingStatus;
  className?: string;
  onAction?: () => void;
  onHide: () => void;
}) {
  const cardRef = useRef<HTMLElement>(null);
  const wasComplete = useRef<boolean | null>(null);
  const tour = useTour();
  const me = useMe();
  const myImageUrl = useMyImageUrl();
  const headingId = "first-steps-heading";

  // Celebrate only the moment the last step is done while the card is on screen.
  useEffect(() => {
    if (wasComplete.current === false && data.complete) celebrate("approved", { origin: cardRef.current });
    wasComplete.current = data.complete;
  }, [data.complete]);

  const pct = Math.round((data.doneCount / data.total) * 100);

  return (
    <section
      ref={cardRef}
      data-tour="first-steps"
      aria-labelledby={headingId}
      className={cn("rounded-2xl bg-card p-4 shadow-sm ring-1 ring-border/60", className)}
    >
      <div className="flex items-start justify-between gap-3">
        <NeighbourAvatar name={me?.firstName ?? "You"} you imageUrl={myImageUrl} size="md" />
        <div className="min-w-0 flex-1">
          <h2 id={headingId} className="text-base font-semibold">
            {data.complete ? "You’re all set" : "First steps"}
          </h2>
          <p className="text-sm text-muted-foreground tabular-nums">
            {data.complete ? "That’s everything. Happy lending and borrowing." : `${data.doneCount} of ${data.total} done`}
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onHide} className="-mt-1 -mr-2 shrink-0" aria-label="Hide first steps">
          Hide
        </Button>
      </div>
      <Progress value={pct} aria-label="First steps progress" className="mt-3" />
      {data.complete ? null : (
        <ol className="mt-3 space-y-1">
          {data.steps.map((step) => (
            <li key={step.key}>
              <StepRow
                stepKey={step.key}
                done={step.done}
                onAction={onAction}
                onTour={() => {
                  onAction?.();
                  tour.start();
                }}
              />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function StepRow({
  stepKey,
  done,
  onAction,
  onTour,
}: {
  stepKey: OnboardingStepKey;
  done: boolean;
  onAction?: () => void;
  onTour: () => void;
}) {
  const copy = COPY[stepKey];
  return (
    <div className="flex gap-3 rounded-xl px-1 py-2">
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full ring-1",
          done ? "bg-success text-success-foreground ring-success" : "ring-border",
        )}
      >
        {done ? <Check className="size-3.5" strokeWidth={3} /> : null}
      </span>
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm leading-5 font-medium text-pretty", done && "text-muted-foreground line-through decoration-muted-foreground/50")}>
          {copy.title}
          <span className="sr-only">{done ? " (done)" : " (to do)"}</span>
        </p>
        {done ? null : (
          <>
            <p className="text-sm text-pretty text-muted-foreground">{copy.hint}</p>
            <StepAction stepKey={stepKey} onAction={onAction} onTour={onTour} />
          </>
        )}
      </div>
    </div>
  );
}

const SMALL_LINK = cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-2 shadow-xs");

function StepAction({ stepKey, onAction, onTour }: { stepKey: OnboardingStepKey; onAction?: () => void; onTour: () => void }) {
  switch (stepKey) {
    case "name":
      return <NameForm />;
    case "list":
      return (
        <Link href="/tools/new" className={SMALL_LINK} onClick={onAction}>
          List a tool
        </Link>
      );
    case "borrow":
      return (
        <Button
          variant="outline"
          size="sm"
          className="mt-2 shadow-xs"
          onClick={() => {
            onAction?.();
            requestAnimationFrame(() => spotlight('[data-tour="browse-tool"]'));
          }}
        >
          Show me a tool
        </Button>
      );
    case "watch":
      return (
        <Button
          variant="outline"
          size="sm"
          className="mt-2 shadow-xs"
          onClick={() => {
            onAction?.();
            requestAnimationFrame(() => {
              if (!spotlight('[data-tour="browse-out-tool"]')) {
                toast("Nothing is out on loan right now. Notify me shows up on tools that are.");
              }
            });
          }}
        >
          Show me one that’s out
        </Button>
      );
    case "tour":
      return (
        <Button variant="outline" size="sm" className="mt-2 shadow-xs" onClick={onTour}>
          Start the tour
        </Button>
      );
  }
}

function NameForm() {
  const [name, setName] = useState("");
  const myImageUrl = useMyImageUrl();
  const save = useAppMutation(api.users.setFirstName, {
    success: () => `Thanks. Neighbours will see you as ${name.trim()}.`,
    failure: "Couldn’t save your name.",
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    void save.run({ firstName: name });
  };
  return (
    <form onSubmit={submit} className="mt-2 flex items-center gap-2">
      {/* Live preview of how neighbours will see you next to your listings. */}
      <NeighbourAvatar name={name.trim() || "You"} you imageUrl={myImageUrl} size="md" className="size-9" />
      <Label htmlFor="first-steps-name" className="sr-only">
        Your first name
      </Label>
      <Input
        id="first-steps-name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={40}
        autoComplete="given-name"
        placeholder="e.g. Riya"
        className="h-9 min-w-0 flex-1"
      />
      <ActionButton type="submit" size="sm" disabled={!name.trim()} pending={save.pending} pendingLabel="Saving…">
        Save
      </ActionButton>
    </form>
  );
}

/** Phone: a compact button above the tools that opens the checklist. Hidden once it's all done and hidden. */
export function FirstStepsButton({ onOpen, className }: { onOpen: () => void; className?: string }) {
  const status = useOnboarding();
  if (status.status !== "success") return null;
  const data = status.data;
  if (data.complete && data.checklistDismissed) return null;
  return (
    <button
      type="button"
      data-tour="first-steps"
      onClick={onOpen}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-2 rounded-full bg-card px-3.5 text-sm font-medium shadow-xs ring-1 ring-border transition-[background-color,scale] duration-[120ms] hover:bg-accent active:scale-[0.96]",
        className,
      )}
    >
      <ListChecks aria-hidden="true" className="size-4" />
      First steps
      <span className="text-muted-foreground tabular-nums">
        {data.doneCount} of {data.total}
      </span>
    </button>
  );
}
