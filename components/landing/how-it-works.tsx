import { StatusBadge } from "@/components/app/status-badge";
import styles from "@/components/landing/landing.module.css";
import { StepArt, type StepArtName } from "@/components/landing/step-art";
import type { DisplayStatus } from "@/lib/labels";
import { cn } from "@/lib/utils";

const STEPS: { title: string; art: StepArtName; status: DisplayStatus; body: string; tilt: string }[] = [
  { title: "List", art: "list", status: "available", body: "Add a tool you’d lend. Takes a minute.", tilt: "md:-rotate-2" },
  {
    title: "Request",
    art: "request",
    status: "requested",
    body: "Pick the days you need it. The owner gets a ping.",
    tilt: "md:rotate-1",
  },
  {
    title: "Approve",
    art: "approve",
    status: "on_loan",
    body: "The owner says yes. Pop round and collect it.",
    tilt: "md:-rotate-1",
  },
  {
    title: "Return",
    art: "return",
    status: "returned",
    body: "Bring it back. We send a friendly reminder if it’s late.",
    tilt: "md:rotate-2",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-heading" className="py-16 sm:py-24">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <h2
          id="how-heading"
          className="font-display text-[1.75rem] leading-[2.125rem] font-bold tracking-[-0.02em] sm:text-[2.5rem] sm:leading-[2.75rem]"
        >
          How It Works
        </h2>
        <p className="max-w-[36ch] text-base text-muted-foreground">Four steps, and the tool comes home.</p>
      </div>

      <div className="relative mt-10">
        <div aria-hidden="true" className={cn(styles.dashedRule, "absolute inset-x-0 top-1/2 hidden md:block")} />
        <ol className="relative grid gap-5 sm:grid-cols-2 md:gap-6 lg:grid-cols-4">
          {STEPS.map((step, i) => (
            <li
              key={step.title}
              className={cn(
                styles.diecut,
                styles.lift,
                step.tilt,
                "flex min-w-0 flex-col gap-3 rounded-[22px] bg-card p-5",
                i % 2 === 0 ? "max-sm:-rotate-1" : "max-sm:rotate-1",
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <span
                  aria-hidden="true"
                  className="inline-flex size-11 items-center justify-center rounded-full bg-primary font-display text-xl font-bold text-primary-foreground tabular-nums"
                >
                  {i + 1}
                </span>
                <StepArt name={step.art} className="-mt-1 -mr-2" />
              </div>
              <h3 className="font-display text-2xl leading-8 font-bold tracking-[-0.01em]">
                <span className="sr-only">Step {i + 1}: </span>
                {step.title}
              </h3>
              <p className="text-base text-muted-foreground text-pretty">{step.body}</p>
              <StatusBadge status={step.status} className="mt-auto" />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
