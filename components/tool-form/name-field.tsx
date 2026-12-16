import { Check, Sparkles } from "lucide-react";
import Image from "next/image";
import type { Ref } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Category } from "@/lib/convex-api";
import { categoryLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { QUICK_PICKS, stockThumb } from "@/lib/stock-photos";

export const NAME_MIN = 2;
export const NAME_MAX = 60;

export type Suggestion =
  | { kind: "none" }
  | { kind: "applied"; category: Category }
  | { kind: "offer"; category: Category };

export function NameField({
  inputRef,
  value,
  error,
  suggestion,
  showQuickPicks,
  onChange,
  onAcceptSuggestion,
}: {
  inputRef: Ref<HTMLInputElement>;
  value: string;
  error?: string;
  suggestion: Suggestion;
  showQuickPicks: boolean;
  onChange: (name: string) => void;
  onAcceptSuggestion: (category: Category) => void;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor="tool-name">Name</Label>
      <Input
        ref={inputRef}
        id="tool-name"
        name="name"
        autoComplete="off"
        maxLength={NAME_MAX}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="e.g. Bosch cordless drill…"
        aria-invalid={Boolean(error) || undefined}
        aria-describedby="tool-name-help tool-name-suggestion"
        className="h-11 text-base md:text-sm"
      />
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p id="tool-name-help" className={cn("text-sm", error ? "text-destructive" : "text-muted-foreground")}>
          {error ?? `${NAME_MIN}–${NAME_MAX} characters.`}
        </p>
        <div id="tool-name-suggestion" aria-live="polite" className="min-h-0">
          {suggestion.kind === "applied" ? (
            <p className="inline-flex items-center gap-1.5 rounded-full bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground">
              <Check aria-hidden="true" className="size-3.5" />
              Category set to {categoryLabel(suggestion.category)} from the name
            </p>
          ) : suggestion.kind === "offer" ? (
            <button
              type="button"
              onClick={() => onAcceptSuggestion(suggestion.category)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground shadow-xs transition-[scale] duration-[120ms] active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Sparkles aria-hidden="true" className="size-3.5" />
              Looks like {categoryLabel(suggestion.category)}. Use it?
            </button>
          ) : null}
        </div>
      </div>
      {showQuickPicks ? (
        <div className="space-y-1.5 pt-1">
          <p className="text-xs font-medium text-muted-foreground">Popular to lend</p>
          <ul className="flex flex-wrap gap-1.5">
            {QUICK_PICKS.map((pick) => (
              <li key={pick.name}>
                <button
                  type="button"
                  onClick={() => onChange(pick.name)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-card pr-3 pl-1 text-sm shadow-xs transition-[background-color,scale] duration-[120ms] hover:bg-accent active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="relative size-7 overflow-hidden rounded-full">
                    <Image unoptimized src={stockThumb(pick.photo)} alt="" fill sizes="28px" className="object-cover" />
                  </span>
                  {pick.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
