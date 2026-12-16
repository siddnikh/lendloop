import { InlineSvg } from "@/components/brand/inline-svg";
import { categoryArt } from "@/components/brand/svg-assets";
import type { Category } from "@/lib/convex-api";
import { cn } from "@/lib/utils";

const ART_FOR: Record<Category, keyof typeof categoryArt> = {
  power_tools: "power-tools",
  hand_tools: "hand-tools",
  garden: "garden",
  kitchen: "kitchen",
  camping: "camping",
  cleaning: "cleaning",
  appliances: "appliances",
  events: "events",
  sports: "sports",
  other: "other",
};

const SIZES = {
  thumb: "size-12 rounded-[14px] p-0.5",
  card: "h-[88px] w-full rounded-xl py-1.5",
  hero: "h-40 w-full rounded-2xl py-3",
} as const;

export type CategoryArtSize = keyof typeof SIZES;

/** Decorative spot illustration for a category. Pass `null` for a neutral placeholder. */
export function CategoryArt({
  category,
  size = "card",
  className,
}: {
  category: Category | null;
  size?: CategoryArtSize;
  className?: string;
}) {
  const asset = categoryArt[category ? (ART_FOR[category] ?? "other") : "other"];
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden bg-secondary text-foreground dark:bg-muted",
        SIZES[size],
        className,
      )}
    >
      <InlineSvg
        asset={asset}
        className={cn(
          "h-full w-auto max-w-full dark:[&_.art-accent]:opacity-90",
          !category && "text-muted-foreground opacity-60 [&_.art-accent]:hidden",
        )}
      />
    </span>
  );
}
