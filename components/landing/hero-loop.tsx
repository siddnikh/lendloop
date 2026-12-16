import { NeighbourAvatar } from "@/components/app/neighbour-avatar";
import { StatusBadge } from "@/components/app/status-badge";
import { CategoryArt } from "@/components/brand/category-art";
import { LoopRings } from "@/components/brand/loop-rings";
import styles from "@/components/landing/landing.module.css";
import { cn } from "@/lib/utils";

/** The product's own cards, stuck down: a listed tool and a neighbour asking to borrow it. */
export function HeroLoop({ className }: { className?: string }) {
  return (
    <figure
      role="img"
      aria-label="A cordless drill listed as available, with a neighbour’s request to borrow it this weekend"
      className={cn("relative mx-auto aspect-[9/10] w-full sm:aspect-[10/9] max-w-[460px]", className)}
    >
      <div
        className={cn(
          styles.diecut,
          "absolute top-[2%] left-[2%] w-[62%] -rotate-3 rounded-[22px] bg-card p-2.5 sm:p-3",
        )}
      >
        <CategoryArt category="power_tools" size="hero" className="h-28 sm:h-40" />
        <div className="px-1 pt-3 pb-1">
          <p className="text-base leading-6 font-semibold">Cordless Drill</p>
          <p className="text-sm text-muted-foreground">Power Tools</p>
          <StatusBadge status="available" className="mt-2.5" />
        </div>
      </div>

      <div
        className={cn(
          styles.diecut,
          "absolute right-[1%] bottom-[3%] w-[60%] rotate-[3deg] sm:w-[64%] rounded-[22px] bg-card p-3.5 sm:p-4",
        )}
      >
        <div className="flex items-center gap-2.5">
          <NeighbourAvatar name="Priya Shah" size="md" />
          <div className="min-w-0">
            <p className="text-sm leading-5 font-semibold">Priya wants to borrow it</p>
            <p className="text-sm text-muted-foreground">Friday to Sunday</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <StatusBadge status="requested" />
          <span className="inline-flex h-8 items-center rounded-full bg-primary px-3.5 text-sm font-semibold text-primary-foreground">
            Approve
          </span>
        </div>
      </div>

      <div
        className={cn(
          styles.diecut,
          "absolute top-[6%] right-[4%] flex size-[clamp(4.5rem,16vw,6rem)] rotate-6 items-center justify-center rounded-full bg-primary text-primary-foreground",
        )}
      >
        <LoopRings state="linked" animate size={52} className="w-[62%]" />
      </div>
    </figure>
  );
}
