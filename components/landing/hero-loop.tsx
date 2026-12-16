import { NeighbourAvatar } from "@/components/app/neighbour-avatar";
import { StatusBadge } from "@/components/app/status-badge";
import { LoopRings } from "@/components/brand/loop-rings";
import styles from "@/components/landing/landing.module.css";
import type { DisplayStatus } from "@/lib/labels";
import { cn } from "@/lib/utils";

type Photo = {
  src: string;
  srcSet?: string;
  width: number;
  height: number;
  name: string;
  status: DisplayStatus;
  statusLabel?: string;
};

const BACK_CARDS: (Photo & { className: string; position?: string })[] = [
  {
    src: "/images/stock/thumb/tent.jpg",
    width: 480,
    height: 320,
    name: "Two-person tent",
    status: "on_loan",
    statusLabel: "Back Sunday",
    className: "top-[0%] right-[0%] w-[44%] rotate-[6deg]",
    position: "object-[70%_50%]",
  },
  {
    src: "/images/stock/thumb/stand-mixer.jpg",
    width: 480,
    height: 320,
    name: "Stand mixer",
    status: "available",
    className: "bottom-[0%] left-[2%] w-[40%] -rotate-[6deg]",
  },
];

function PhotoCard({
  photo,
  priority = false,
  sizes,
  position,
  className,
  titleClassName,
}: {
  photo: Photo;
  priority?: boolean;
  sizes: string;
  position?: string;
  className?: string;
  titleClassName?: string;
}) {
  return (
    <div className={cn(styles.diecut, "absolute rounded-[22px] bg-card p-2 sm:p-2.5", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- small local stock photos with fixed dimensions; no optimiser needed */}
      <img
        src={photo.src}
        srcSet={photo.srcSet}
        sizes={sizes}
        width={photo.width}
        height={photo.height}
        alt=""
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
        decoding="async"
        className={cn("img-outline aspect-[4/3] w-full rounded-[14px] bg-muted object-cover", position)}
      />
      <div className="px-1 pt-2 pb-0.5 sm:pt-2.5">
        <p className={cn("truncate text-sm leading-5 font-semibold", titleClassName)}>{photo.name}</p>
        <StatusBadge status={photo.status} label={photo.statusLabel} className="mt-1.5 sm:mt-2" />
      </div>
    </div>
  );
}

const DRILL: Photo = {
  src: "/images/stock/thumb/cordless-drill.jpg",
  srcSet: "/images/stock/thumb/cordless-drill.jpg 320w, /images/stock/cordless-drill.jpg 800w",
  width: 320,
  height: 480,
  name: "Cordless drill",
  status: "available",
};

/** Real tools stuck down like stickers: a listed drill, two neighbours' tools behind it, and a request to borrow it. */
export function HeroLoop({ className }: { className?: string }) {
  return (
    <figure
      role="img"
      aria-label="Photos of neighbours’ tools: a cordless drill marked available, a tent out on loan until Sunday and a stand mixer, with Priya asking to borrow the drill from Friday to Sunday"
      className={cn("relative mx-auto aspect-[4/5] w-full max-w-[500px] sm:aspect-square", className)}
    >
      {BACK_CARDS.map(({ className: place, position, ...photo }) => (
        <PhotoCard
          key={photo.name}
          photo={photo}
          position={position}
          sizes="(min-width: 1024px) 220px, 46vw"
          className={cn("max-sm:p-1.5", place)}
          titleClassName="max-sm:text-xs"
        />
      ))}

      <PhotoCard
        photo={DRILL}
        priority
        sizes="(min-width: 1024px) 270px, 56vw"
        position="object-[50%_62%]"
        className="top-[4%] left-[1%] z-10 w-[56%] -rotate-3"
        titleClassName="text-base leading-6"
      />

      <div
        className={cn(
          styles.diecut,
          "absolute right-[1%] bottom-[3%] z-20 w-[62%] rotate-[3deg] rounded-[22px] bg-card p-3 sm:w-[58%] sm:p-4",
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
          "absolute top-[45%] right-[2%] z-30 flex size-[clamp(3.75rem,14vw,5.25rem)] rotate-6 items-center justify-center rounded-full bg-primary text-primary-foreground",
        )}
      >
        <LoopRings state="linked" animate size={52} className="w-[62%]" />
      </div>
    </figure>
  );
}
