import { Hammer } from "lucide-react";
import { InlineSvg } from "@/components/brand/inline-svg";
import { categoryIcons } from "@/components/brand/svg-assets";
import type { Category } from "@/lib/convex-api";
import { cn } from "@/lib/utils";

const ASSET_FOR: Record<Exclude<Category, "hand_tools">, keyof typeof categoryIcons> = {
  power_tools: "power-tools",
  garden: "garden",
  kitchen: "kitchen",
  camping: "camping",
  cleaning: "cleaning",
  appliances: "other",
  events: "other",
  sports: "other",
  other: "other",
};

export function CategoryIcon({ category, className }: { category: Category; className?: string }) {
  if (category === "hand_tools") {
    return <Hammer aria-hidden="true" className={cn("size-5", className)} />;
  }
  return (
    <InlineSvg strokeIcon asset={categoryIcons[ASSET_FOR[category] ?? "other"]} className={cn("size-5", className)} />
  );
}

const TILE_SIZES = {
  sm: "size-10 rounded-sm [&_svg]:size-5",
  md: "size-12 rounded-sm [&_svg]:size-6",
  lg: "size-16 rounded-md [&_svg]:size-8",
};

export function CategoryTile({
  category,
  size = "sm",
  className,
}: {
  category: Category;
  size?: keyof typeof TILE_SIZES;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center bg-accent text-foreground",
        TILE_SIZES[size],
        className,
      )}
    >
      <CategoryIcon category={category} />
    </span>
  );
}
