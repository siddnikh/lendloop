import { InlineSvg } from "@/components/brand/inline-svg";
import { illustrations } from "@/components/brand/svg-assets";
import { cn } from "@/lib/utils";

export type IllustrationName = keyof typeof illustrations;

export function Illustration({ name, className }: { name: IllustrationName; className?: string }) {
  return (
    <InlineSvg
      asset={illustrations[name]}
      className={cn("h-auto w-44 text-foreground", className)}
    />
  );
}
