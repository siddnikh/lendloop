"use client";

import { Check } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Category } from "@/lib/convex-api";
import { CATEGORIES, categoryExamples, categoryLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { CATEGORY_STOCK, stockThumb } from "@/lib/stock-photos";

export function categoryRadioId(category: Category) {
  return `category-${category}`;
}

export function CategoryPicker({
  value,
  suggested,
  error,
  onChange,
}: {
  value: Category | null;
  suggested: Category | null;
  error?: string;
  onChange: (category: Category) => void;
}) {
  const shown = value ?? suggested;
  // Focus lands on the visually hidden radio, not the label the tooltip is attached to, so
  // keyboard focus opens the tooltip by hand.
  const [open, setOpen] = useState<Category | null>(null);
  return (
    <fieldset className="space-y-2" aria-describedby={error ? "tool-category-help" : undefined}>
      <legend className="mb-2 text-sm font-medium">Category</legend>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        {CATEGORIES.map((c) => {
          const checked = value === c.value;
          const hint = !checked && suggested === c.value;
          return (
            <Tooltip
              key={c.value}
              open={open === c.value}
              onOpenChange={(next) => setOpen((prev) => (next ? c.value : prev === c.value ? null : prev))}
            >
              <TooltipTrigger
                render={<label />}
                className={cn(
                  "group relative flex cursor-pointer flex-col gap-1.5 rounded-2xl bg-card p-1.5 shadow-xs",
                  "transition-[box-shadow,scale] duration-150 ease-[var(--ease-out-soft)] active:scale-[0.97] hover:shadow-md",
                  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
                  checked && "shadow-none ring-[3px] ring-primary hover:shadow-none",
                  hint && "ring-2 ring-primary/50",
                )}
              >
                <input
                  type="radio"
                  id={categoryRadioId(c.value)}
                  name="category"
                  value={c.value}
                  checked={checked}
                  onChange={() => onChange(c.value)}
                  onFocus={(e) => {
                    if (e.currentTarget.matches(":focus-visible")) setOpen(c.value);
                  }}
                  onBlur={() => setOpen((prev) => (prev === c.value ? null : prev))}
                  aria-describedby={`${categoryRadioId(c.value)}-examples`}
                  className="sr-only"
                />
                <span className="relative block h-20 overflow-hidden rounded-xl bg-muted sm:h-24">
                  <Image
                    unoptimized
                    src={stockThumb(CATEGORY_STOCK[c.value])}
                    alt=""
                    fill
                    loading="eager"
                    sizes="(min-width: 640px) 128px, 45vw"
                    className={cn(
                      "img-outline rounded-[inherit] object-cover transition-[opacity] duration-150",
                      value && !checked && "opacity-75 group-hover:opacity-100",
                    )}
                  />
                  {checked ? (
                    <span className="absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-primary text-primary-foreground shadow-sm ring-2 ring-card">
                      <Check aria-hidden="true" className="size-3.5" strokeWidth={3} />
                    </span>
                  ) : null}
                  {hint ? (
                    <span className="absolute top-1.5 left-1.5 rounded-full bg-card px-2 py-0.5 text-[0.6875rem] font-semibold shadow-sm">
                      Suggested
                    </span>
                  ) : null}
                </span>
                <span className={cn("px-1.5 pb-1 text-sm leading-tight", checked ? "font-semibold" : "font-medium")}>
                  {c.label}
                </span>
                <span id={`${categoryRadioId(c.value)}-examples`} className="sr-only">
                  For example: {c.examples}
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-56 text-pretty">
                {c.examples}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>
      <p className="min-h-5 text-xs text-muted-foreground text-pretty" aria-hidden="true">
        {shown ? (
          <>
            <span className="font-medium text-foreground">{categoryLabel(shown)}:</span> {categoryExamples(shown)}
          </>
        ) : (
          "Hover over a category, or pick one, to see what goes in it."
        )}
      </p>
      {error ? (
        <p id="tool-category-help" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
