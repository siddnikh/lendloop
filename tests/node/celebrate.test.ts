import { afterEach, describe, expect, test, vi } from "vitest";
import { CELEBRATE_EVENT, celebrate } from "../../lib/celebrate";

function fakeWindow(reduce: boolean) {
  const target = new EventTarget();
  const win = Object.assign(target, {
    innerWidth: 1000,
    innerHeight: 800,
    matchMedia: (query: string) => ({ matches: reduce && query.includes("reduce") }),
  });
  vi.stubGlobal("window", win);
  vi.stubGlobal("CustomEvent", class<T> extends Event {
    detail: T;
    constructor(type: string, init?: { detail: T }) {
      super(type);
      this.detail = init?.detail as T;
    }
  });
  const seen: unknown[] = [];
  target.addEventListener(CELEBRATE_EVENT, (event) => seen.push((event as CustomEvent).detail));
  return seen;
}

afterEach(() => vi.unstubAllGlobals());

describe("celebrate", () => {
  test("is a no-op on the server", () => {
    expect(() => celebrate("approved")).not.toThrow();
  });

  test("creates nothing under prefers-reduced-motion", () => {
    const seen = fakeWindow(true);
    celebrate("loop-closed");
    expect(seen).toHaveLength(0);
  });

  test("dispatches from the centre when there is no origin", () => {
    const seen = fakeWindow(false);
    celebrate("first-listing");
    expect(seen).toEqual([{ kind: "first-listing", x: 500, y: 400 }]);
  });

  test("falls back to a measured rect when the origin has unmounted", () => {
    const seen = fakeWindow(false);
    const rect = { left: 10, top: 20, width: 100, height: 40 } as DOMRect;
    celebrate("approved", { origin: null, rect });
    expect(seen).toEqual([{ kind: "approved", x: 60, y: 40 }]);
  });
});
