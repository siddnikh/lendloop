import { Plus } from "lucide-react";
import { useRef } from "react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export const DESCRIPTION_MAX = 500;

const PROMPTS = [
  { label: "What’s included?", starter: "Comes with " },
  { label: "Any quirks?", starter: "Good to know: " },
  { label: "Pickup notes", starter: "Pickup: " },
];

export function DescriptionField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const remaining = DESCRIPTION_MAX - value.length;

  const addPrompt = (starter: string) => {
    const base = value.trimEnd();
    const next = (base ? `${base}\n` : "") + starter;
    if (next.length > DESCRIPTION_MAX) return;
    onChange(next);
    requestAnimationFrame(() => {
      const el = ref.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(next.length, next.length);
    });
  };

  return (
    <div className="space-y-2">
      <Label htmlFor="tool-description">
        Description <span className="font-normal text-muted-foreground">(optional)</span>
      </Label>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Add a line about">
        {PROMPTS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => addPrompt(p.starter)}
            className="inline-flex h-8 items-center gap-1 rounded-full bg-card px-3 text-xs font-medium shadow-xs transition-[background-color,scale] duration-[120ms] hover:bg-accent active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Plus aria-hidden="true" className="size-3.5" />
            {p.label}
          </button>
        ))}
      </div>
      <Textarea
        ref={ref}
        id="tool-description"
        name="description"
        autoComplete="off"
        maxLength={DESCRIPTION_MAX}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={"What’s included? Any quirks? e.g. “Comes with two batteries and a charger. The chuck sticks a little, give it a firm twist.”"}
        aria-describedby="tool-description-count"
        className="min-h-32 text-base md:text-sm"
      />
      <p className="flex justify-between gap-3 text-xs text-muted-foreground">
        <span>Borrowers read this before they ask.</span>
        <span
          id="tool-description-count"
          className={cn("tabular-nums", remaining <= 50 && "font-semibold text-foreground")}
        >
          {value.length}/{DESCRIPTION_MAX}
          <span className="sr-only"> characters used</span>
        </span>
      </p>
    </div>
  );
}
