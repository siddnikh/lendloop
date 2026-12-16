"use client";

import { Collapsible } from "@base-ui/react/collapsible";
import { Bell, CalendarDays, ChevronDown, CircleCheck, HandHelping, Package, PackageCheck, Undo2, UserRoundCheck } from "lucide-react";
import { useSyncExternalStore, type ComponentType } from "react";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "lendloop:how-it-works-collapsed";
const CHANGE_EVENT = "lendloop:how-it-works";

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeCollapsed(collapsed: boolean) {
  try {
    if (collapsed) window.localStorage.setItem(STORAGE_KEY, "1");
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Private mode or blocked storage: the panel still toggles, it just won't be remembered.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

type Step = { Icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>; title: string; body: string };

const BORROWING: Step[] = [
  { Icon: CalendarDays, title: "Pick dates", body: "Tap Borrow on any tool, choose up to 14 days and add a note." },
  { Icon: UserRoundCheck, title: "The lender says yes", body: "They get a ping and say yes or no. You’ll see the answer in Borrowing." },
  { Icon: HandHelping, title: "Pick it up", body: "Say when suits you in your request note, then pop round. Borrowing is always free." },
  { Icon: Undo2, title: "Bring it back", body: "Return it by the last day. We send a friendly reminder if it’s late." },
];

const LENDING: Step[] = [
  { Icon: Package, title: "List it", body: "A photo, a name and a line about it. Takes a minute." },
  { Icon: CircleCheck, title: "Say yes or no", body: "You choose who borrows and when. No reason needed to decline." },
  { Icon: PackageCheck, title: "Get it back", body: "Mark it returned when it’s home and the loop closes." },
];

function Steps({ heading, steps }: { heading: string; steps: Step[] }) {
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold">{heading}</h3>
      <ol className="grid grid-cols-2 gap-x-3 gap-y-2.5 sm:grid-cols-1 sm:gap-3">
        {steps.map((step, i) => (
          <li key={step.title} className="flex items-center gap-2.5 sm:items-start sm:gap-3">
            <span className="relative inline-flex size-8 shrink-0 sm:size-9 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <step.Icon aria-hidden className="size-4" />
              <span className="absolute -right-1 -bottom-1 inline-flex size-4 items-center justify-center rounded-full bg-card text-[0.625rem] font-semibold text-foreground tabular-nums shadow-xs">
                {i + 1}
              </span>
            </span>
            <p className="min-w-0 text-sm leading-5 text-pretty">
              <span className="font-medium">
                {step.title}
                <span className="max-sm:hidden">.</span>
              </span>
              <span className="text-muted-foreground max-sm:hidden"> {step.body}</span>
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The steps on their own: `stacked` for a narrow column such as the Browse sidebar or a sheet. */
function HowItWorksSteps({ layout = "wide" }: { layout?: "wide" | "stacked" }) {
  return (
    <div className={cn("grid gap-5 sm:gap-6", layout === "wide" && "md:grid-cols-[1.25fr_1fr] md:gap-10")}>
      <Steps heading="Borrowing" steps={BORROWING} />
      <Steps heading="Lending" steps={LENDING} />
      <p className={cn("flex items-start gap-2 text-sm text-pretty", layout === "wide" && "md:col-span-2")}>
        <Bell aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span>
          Lenders hear about new requests on Discord, and borrowers hear the answer there too. Tap Notify me on a tool that’s out and we’ll let you know when it’s free.
        </span>
      </p>
    </div>
  );
}

export function HowItWorks({ className, layout = "wide" }: { className?: string; layout?: "wide" | "stacked" }) {
  const collapsed = useSyncExternalStore(subscribe, readCollapsed, () => false);
  return (
    <Collapsible.Root
      open={!collapsed}
      onOpenChange={(open) => writeCollapsed(!open)}
      className={cn("rounded-2xl bg-secondary", className)}
    >
      <Collapsible.Trigger className="group flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 py-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:px-5">
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold">
            How <span translate="no">LendLoop</span> works
          </span>
          <span className="block text-sm text-muted-foreground group-data-[panel-open]:hidden">
            Borrow in four steps, lend in three.
          </span>
        </span>
        <span className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-card px-3 text-sm font-medium shadow-xs transition-[scale] duration-[120ms] group-active:scale-[0.96]">
          <span className="group-data-[panel-open]:hidden">Show</span>
          <span className="hidden group-data-[panel-open]:inline">Hide</span>
          <ChevronDown
            aria-hidden="true"
            className="size-4 transition-transform duration-200 ease-out-soft group-data-[panel-open]:rotate-180"
          />
        </span>
      </Collapsible.Trigger>
      <Collapsible.Panel className="h-(--collapsible-panel-height) overflow-hidden transition-[height,opacity] duration-200 ease-out-soft data-[ending-style]:h-0 data-[ending-style]:opacity-0 data-[starting-style]:h-0 data-[starting-style]:opacity-0">
        <div className="px-4 pt-1 pb-4 sm:px-5 sm:pb-5">
          <HowItWorksSteps layout={layout} />
        </div>
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}
