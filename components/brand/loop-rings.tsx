"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

export type LoopRingsState = "apart" | "half" | "linked";

/**
 * The logo's two rings, drawn in currentColor. Geometry matches public/brand/logo-mark.svg.
 * With `animate`, the rings slide together once and the over-under weave appears as they meet.
 */
export function LoopRings({
  state = "linked",
  animate = false,
  size = 48,
  className,
}: {
  state?: LoopRingsState;
  animate?: boolean;
  size?: number;
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  const linked = state === "linked";
  const width = size;
  const height = Math.round((size * 214) / 344);
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 344 214"
      width={width}
      height={height}
      data-state={state}
      data-animate={animate || undefined}
      className={cn("loop-rings shrink-0 overflow-visible", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth={42}
    >
      {linked ? (
        <defs>
          <mask id={`${id}a`} maskUnits="userSpaceOnUse" x="-40" y="-40" width="424" height="294">
            <rect x="-40" y="-40" width="424" height="294" fill="#fff" stroke="none" />
            <path d="M234.6 191.18A86 86 0 0 1 131.02 105.01" stroke="#000" strokeWidth={62} />
          </mask>
          <mask id={`${id}b`} maskUnits="userSpaceOnUse" x="-40" y="-40" width="424" height="294">
            <rect x="-40" y="-40" width="424" height="294" fill="#fff" stroke="none" />
            <path d="M89.4 22.82A86 86 0 0 1 192.98 108.99" stroke="#000" strokeWidth={62} />
          </mask>
        </defs>
      ) : null}
      <g className="loop-rings-left">
        <circle cx="107" cy="107" r="86" mask={linked ? `url(#${id}a)` : undefined} />
      </g>
      <g className="loop-rings-right">
        <circle
          cx="237"
          cy="107"
          r="86"
          mask={linked ? `url(#${id}b)` : undefined}
          opacity={state === "half" ? 0.3 : undefined}
        />
      </g>
    </svg>
  );
}
