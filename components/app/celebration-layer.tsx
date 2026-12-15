"use client";

import { useEffect, useRef, useState } from "react";
import { LoopRings } from "@/components/brand/loop-rings";
import { CELEBRATE_EVENT, type CelebrationDetail } from "@/lib/celebrate";

type Burst = CelebrationDetail & { id: number };

// Longest keyframe in globals.css (.celebrate-*) is 850ms; the timeout covers tabs where animationend never fires.
const MAX_MS = 900;
const DOT_COUNT = 8;
const DOT_DISTANCE = 56;

export function CelebrationLayer() {
  const [bursts, setBursts] = useState<Burst[]>([]);
  const nextId = useRef(0);

  useEffect(() => {
    const timers = new Set<number>();
    const onCelebrate = (event: Event) => {
      const detail = (event as CustomEvent<CelebrationDetail>).detail;
      const id = nextId.current++;
      setBursts((current) => [...current, { ...detail, id }]);
      const timer = window.setTimeout(() => {
        timers.delete(timer);
        setBursts((current) => current.filter((b) => b.id !== id));
      }, MAX_MS);
      timers.add(timer);
    };
    window.addEventListener(CELEBRATE_EVENT, onCelebrate);
    return () => {
      window.removeEventListener(CELEBRATE_EVENT, onCelebrate);
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  if (bursts.length === 0) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[100] overflow-hidden">
      {bursts.map((burst) => (
        <div
          key={burst.id}
          data-celebration={burst.kind}
          className="celebrate absolute"
          style={{ left: burst.x, top: burst.y }}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget) {
              setBursts((current) => current.filter((b) => b.id !== burst.id));
            }
          }}
        >
          {burst.kind === "approved" ? null : <Dots />}
          <span className="celebrate-badge flex size-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg">
            <LoopRings state="linked" animate size={40} className={burst.kind === "approved" ? undefined : "celebrate-spin"} />
          </span>
        </div>
      ))}
    </div>
  );
}

function Dots() {
  return (
    <>
      {Array.from({ length: DOT_COUNT }, (_, i) => {
        const angle = (i / DOT_COUNT) * Math.PI * 2 - Math.PI / 2;
        return (
          <span
            key={i}
            className={i % 2 === 0 ? "celebrate-dot bg-primary" : "celebrate-dot bg-foreground"}
            style={
              {
                "--dx": `${Math.round(Math.cos(angle) * DOT_DISTANCE)}px`,
                "--dy": `${Math.round(Math.sin(angle) * DOT_DISTANCE)}px`,
              } as React.CSSProperties
            }
          />
        );
      })}
    </>
  );
}
