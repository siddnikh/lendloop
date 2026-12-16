import { Check } from "lucide-react";
import type { Condition } from "@/lib/convex-api";
import { CONDITIONS } from "@/lib/labels";
import { cn } from "@/lib/utils";

export const CONDITION_FEEL: Record<Condition, { level: number; feel: string }> = {
  like_new: { level: 4, feel: "Barely used, no marks. Works perfectly." },
  good: { level: 3, feel: "Some signs of use, works perfectly." },
  fair: { level: 2, feel: "Scuffed and well-loved, works fine. Might need a firm hand." },
  worn: { level: 1, feel: "Heavily used. Works, but has quirks: mention them in the description." },
};

export function conditionRadioId(condition: Condition) {
  return `condition-${condition}`;
}

export function ConditionMeter({ level, className }: { level: number; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("inline-flex items-end gap-[3px]", className)}>
      {[1, 2, 3, 4].map((step) => (
        <span
          key={step}
          className={cn(
            "w-[5px] rounded-full transition-[background-color] duration-150",
            step <= level ? "bg-foreground" : "bg-foreground/15",
          )}
          style={{ height: `${6 + step * 3}px` }}
        />
      ))}
    </span>
  );
}

export function ConditionPicker({
  value,
  error,
  onChange,
}: {
  value: Condition | null;
  error?: string;
  onChange: (condition: Condition) => void;
}) {
  return (
    <fieldset className="space-y-2" aria-describedby="tool-condition-help">
      <legend className="mb-2 text-sm font-medium">Condition</legend>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {CONDITIONS.map((c) => {
          const checked = value === c.value;
          const { level, feel } = CONDITION_FEEL[c.value];
          return (
            <label
              key={c.value}
              className={cn(
                "relative flex cursor-pointer items-start gap-3 rounded-2xl bg-card p-3.5 pr-10 shadow-xs",
                "transition-[background-color,box-shadow,scale] duration-150 ease-[var(--ease-out-soft)] active:scale-[0.98] hover:shadow-md",
                "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
                checked && "bg-accent shadow-none ring-[3px] ring-primary hover:shadow-none",
              )}
            >
              <input
                type="radio"
                id={conditionRadioId(c.value)}
                name="condition"
                value={c.value}
                checked={checked}
                onChange={() => onChange(c.value)}
                className="sr-only"
              />
              <span className="grid h-11 w-10 shrink-0 place-items-center rounded-xl bg-muted pb-0.5">
                <ConditionMeter level={level} />
              </span>
              <span className="min-w-0 space-y-0.5">
                <span className="block text-sm font-semibold">{c.label}</span>
                <span className="block text-sm leading-snug text-muted-foreground">{feel}</span>
              </span>
              {checked ? (
                <span className="absolute top-3 right-3 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground ring-2 ring-card">
                  <Check aria-hidden="true" className="size-3" strokeWidth={3} />
                </span>
              ) : null}
            </label>
          );
        })}
      </div>
      <p
        id="tool-condition-help"
        className={cn("text-sm", error ? "text-destructive" : "text-muted-foreground")}
      >
        {error ?? "Be honest. It saves awkward returns."}
      </p>
    </fieldset>
  );
}
