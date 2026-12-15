"use client";

import { useEffect, useState } from "react";

export type ExitingRow<T> = { item: T; exiting: boolean };

/** Matches `duration-150` in EXITING_ROW_CLASS, plus a frame of slack. */
const EXIT_MS = 170;

export const EXITING_ROW_CLASS =
  "pointer-events-none animate-out fade-out slide-out-to-bottom-2 duration-150 fill-mode-forwards";

function sameItems<T>(a: readonly T[] | null, b: readonly T[] | null) {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  return a.every((item, i) => item === b[i]);
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Keeps rows that just left the list (say, after Approve) on screen for one short exit animation.
 * Nothing animates on first paint, on a tab switch (`resetKey`), or under reduced motion.
 * Relies on Convex returning the same object for an unchanged row, so a re-render doesn't count as a change.
 */
export function useExitingRows<T extends { id: string }>(items: readonly T[] | null, resetKey: string): ExitingRow<T>[] {
  const [state, setState] = useState(() => ({
    items,
    resetKey,
    rows: (items ?? []).map((item) => ({ item, exiting: false })),
  }));

  if (!sameItems(state.items, items) || state.resetKey !== resetKey) {
    const next = (items ?? []).map((item) => ({ item, exiting: false }));
    if (state.resetKey === resetKey && state.items !== null && items !== null && !prefersReducedMotion()) {
      const kept = new Set(items.map((item) => item.id));
      state.rows.forEach((row, index) => {
        if (!row.exiting && !kept.has(row.item.id)) {
          next.splice(Math.min(index, next.length), 0, { item: row.item, exiting: true });
        }
      });
    }
    setState({ items, resetKey, rows: next });
  }

  const hasExiting = state.rows.some((row) => row.exiting);
  useEffect(() => {
    if (!hasExiting) return;
    const timer = setTimeout(
      () => setState((s) => ({ ...s, rows: s.rows.filter((row) => !row.exiting) })),
      EXIT_MS,
    );
    return () => clearTimeout(timer);
  }, [hasExiting]);

  return state.rows;
}
