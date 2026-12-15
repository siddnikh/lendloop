export type CelebrationKind = "approved" | "loop-closed" | "first-listing";

export type CelebrationDetail = {
  kind: CelebrationKind;
  x: number;
  y: number;
};

export const CELEBRATE_EVENT = "lendloop:celebrate";

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Call only after the server confirmed the milestone, never on click. */
export function celebrate(
  kind: CelebrationKind,
  opts?: { origin?: HTMLElement | null; rect?: DOMRect | null },
): void {
  if (typeof window === "undefined" || prefersReducedMotion()) return;
  // A connected origin gives the freshest position; `rect` is a fallback for origins that unmount on success.
  const rect = opts?.origin?.isConnected ? opts.origin.getBoundingClientRect() : (opts?.rect ?? null);
  const detail: CelebrationDetail = {
    kind,
    x: rect ? rect.left + rect.width / 2 : window.innerWidth / 2,
    y: rect ? rect.top + rect.height / 2 : window.innerHeight / 2,
  };
  window.dispatchEvent(new CustomEvent<CelebrationDetail>(CELEBRATE_EVENT, { detail }));
}
