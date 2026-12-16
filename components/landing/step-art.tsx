import { LoopRings } from "@/components/brand/loop-rings";
import { cn } from "@/lib/utils";

export type StepArtName = "list" | "request" | "approve" | "return";

// Same recipe as the brand illustrations: one offset marigold shape under a monoline ink drawing.
const MARIGOLD = "var(--primary)";

export function StepArt({ name, className }: { name: StepArtName; className?: string }) {
  if (name === "return" || name === "approve") {
    return (
      <span aria-hidden="true" className={cn("relative inline-flex h-16 w-24 items-center justify-center", className)}>
        <svg viewBox="0 0 96 64" className="absolute inset-0 size-full">
          {name === "return" ? (
            <ellipse cx="58" cy="38" rx="26" ry="22" fill={MARIGOLD} />
          ) : (
            <rect x="40" y="14" width="44" height="40" rx="20" fill={MARIGOLD} />
          )}
        </svg>
        <LoopRings state={name === "return" ? "linked" : "half"} size={60} className="relative text-foreground" />
      </span>
    );
  }
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 96 64"
      className={cn("h-16 w-24 text-foreground", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {name === "list" ? (
        <>
          <circle cx="60" cy="26" r="20" fill={MARIGOLD} stroke="none" />
          <path d="M28 34h36v20a3 3 0 0 1-3 3H31a3 3 0 0 1-3-3z" />
          <path d="M28 34l6-8h24l6 8" />
          <path d="M40 34v6h12v-6" />
          <path d="M72 30V12" />
          <path d="M66 18l6-6 6 6" />
        </>
      ) : (
        <>
          <rect x="44" y="18" width="34" height="30" rx="8" fill={MARIGOLD} stroke="none" />
          <rect x="22" y="12" width="44" height="42" rx="6" />
          <path d="M22 24h44" />
          <path d="M33 7v9" />
          <path d="M55 7v9" />
          <path d="M32 34h4M42 34h4M52 34h4M32 44h4" />
          <path d="M41 44l3 3 6-7" />
        </>
      )}
    </svg>
  );
}
