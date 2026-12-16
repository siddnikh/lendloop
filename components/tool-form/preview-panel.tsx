"use client";

import { BellRing, CalendarCheck, ChevronDown, Eye, Search } from "lucide-react";
import { useId, useState } from "react";
import { NeighbourAvatar } from "@/components/app/neighbour-avatar";
import { StatusBadge } from "@/components/app/status-badge";
import { TrustedBadge } from "@/components/app/trusted-badge";
import type { Category, Condition } from "@/lib/convex-api";
import { categoryLabel, conditionLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { ConditionMeter, CONDITION_FEEL } from "./condition-picker";
import { FormPhotoPreview } from "./form-photo-preview";

export type PreviewData = {
  name: string;
  category: Category | null;
  condition: Condition | null;
  photo: { src: string | null; source: "yours" | "stock" | "none" };
  owner: { firstName: string; trustedLender: boolean; imageUrl: string | null };
};

const PHOTO_NOTE: Record<PreviewData["photo"]["source"], string> = {
  yours: "Showing your photo.",
  stock: "An example photo until you add your own.",
  none: "Add a photo or pick a category to fill this in.",
};

function Placeholder({ children }: { children: string }) {
  return (
    <span className="inline-flex h-6 items-center rounded-full border border-dashed border-input px-2.5 text-xs text-muted-foreground">
      {children}
    </span>
  );
}

function PreviewCard({ data }: { data: PreviewData }) {
  return (
    <article aria-label="Preview of your listing card" className="rounded-2xl bg-card p-2 shadow-md">
      <div className="relative">
        <FormPhotoPreview
          src={data.photo.src}
          alt={data.name ? `Photo of ${data.name}` : "Tool photo"}
          sizes="320px"
          className="aspect-[4/3] w-full rounded-xl"
        />
        <StatusBadge status="available" className="absolute top-2 left-2" />
      </div>
      <div className="space-y-3 px-2 pt-3 pb-2">
        <div className="min-w-0 space-y-0.5">
          <h3
            className={cn(
              "line-clamp-2 text-base leading-6 font-semibold break-words",
              !data.name && "text-muted-foreground",
            )}
          >
            {data.name || "Your tool’s name"}
          </h3>
          {data.category ? (
            <p className="truncate text-sm text-muted-foreground">{categoryLabel(data.category)}</p>
          ) : (
            <p className="pt-1">
              <Placeholder>Pick a category</Placeholder>
            </p>
          )}
        </div>
        <div className="flex min-w-0 items-center justify-between gap-2">
          {data.condition ? (
            <span className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full bg-muted pr-2.5 pl-2 text-xs font-semibold shadow-xs ring-2 ring-card">
              <ConditionMeter level={CONDITION_FEEL[data.condition].level} className="scale-75" />
              {conditionLabel(data.condition)}
            </span>
          ) : (
            <Placeholder>Pick a condition</Placeholder>
          )}
          <span className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
            <NeighbourAvatar name={data.owner.firstName} imageUrl={data.owner.imageUrl} size="xs" />
            <span className="truncate">{data.owner.firstName}</span>
            {data.owner.trustedLender ? <TrustedBadge compact /> : null}
          </span>
        </div>
      </div>
    </article>
  );
}

const STEPS = [
  { icon: Search, text: "Neighbours find it on Browse straight away." },
  { icon: CalendarCheck, text: "They ask for dates. You say yes or no." },
  { icon: BellRing, text: "If it runs late, we send them a friendly reminder." },
];

function HowItWorks() {
  return (
    <div className="space-y-2.5 px-1">
      <p className="text-sm font-semibold">What happens after you list</p>
      <ol className="space-y-2">
        {STEPS.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-start gap-2.5 text-sm text-muted-foreground">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
              <Icon aria-hidden="true" className="size-3.5" />
            </span>
            <span className="pt-0.5">{text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

const DOTS = {
  backgroundImage: "radial-gradient(color-mix(in oklab, var(--foreground) 14%, transparent) 1px, transparent 1.5px)",
  backgroundSize: "14px 14px",
};

function Stage({ data }: { data: PreviewData }) {
  return (
    <div className="rounded-[28px] bg-secondary p-5 ring-1 ring-border sm:p-6" style={DOTS}>
      <div className="mx-auto max-w-[19rem] space-y-3">
        <PreviewCard data={data} />
        <p className="text-center text-xs text-muted-foreground">{PHOTO_NOTE[data.photo.source]}</p>
      </div>
    </div>
  );
}

function Chip() {
  return (
    <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-foreground px-3 text-xs font-semibold text-background">
      <Eye aria-hidden="true" className="size-3.5" />
      Preview: what neighbours will see
    </span>
  );
}

export function PreviewAside({ data, showHowItWorks }: { data: PreviewData; showHowItWorks: boolean }) {
  return (
    <section aria-label="Preview: what neighbours will see" className="space-y-4">
      <Chip />
      <Stage data={data} />
      {showHowItWorks ? <HowItWorks /> : null}
    </section>
  );
}

export function PreviewCollapsible({ data, showHowItWorks }: { data: PreviewData; showHowItWorks: boolean }) {
  const [open, setOpen] = useState(true);
  const panelId = useId();
  return (
    <section aria-label="Preview: what neighbours will see" className="space-y-3 border-t border-dashed pt-6">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-3 rounded-full outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <Chip />
        <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
          {open ? "Hide" : "Show"}
          <ChevronDown
            aria-hidden="true"
            className={cn("size-4 transition-transform duration-200", open && "rotate-180")}
          />
        </span>
      </button>
      <div id={panelId} hidden={!open} className="space-y-5">
        <Stage data={data} />
        {showHowItWorks ? <HowItWorks /> : null}
      </div>
    </section>
  );
}
