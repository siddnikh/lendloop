import { describe, expect, test } from "vitest";
import { TOUR_STEPS, placeCard, spotlightRect, stepsFor } from "../../components/onboarding/tour-steps";

const CARD = { width: 320, height: 180 };
const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

describe("tour steps", () => {
  test("everyone gets the shared steps; admins also get the admin ones", () => {
    const user = stepsFor({ isAdmin: false, hasTarget: () => true }).map((s) => s.id);
    const admin = stepsFor({ isAdmin: true, hasTarget: () => true }).map((s) => s.id);
    expect(user).not.toContain("admin-attention");
    expect(admin.slice(-3)).toEqual(["admin-attention", "admin-health", "admin-stats"]);
    expect(admin.length - user.length).toBe(3);
  });

  test("optional steps drop out when their target isn't on the page", () => {
    const ids = stepsFor({ isAdmin: false, hasTarget: () => false }).map((s) => s.id);
    expect(ids).not.toContain("first-steps");
    expect(ids).not.toContain("notify");
    expect(ids).toContain("browse");
    expect(ids).toContain("bell");
  });

  test("every step has a route, a title and a body, and ids are unique", () => {
    expect(new Set(TOUR_STEPS.map((s) => s.id)).size).toBe(TOUR_STEPS.length);
    for (const s of TOUR_STEPS) {
      expect(s.route.startsWith("/")).toBe(true);
      expect(s.title.length).toBeGreaterThan(0);
      expect(s.body).not.toMatch(/!/);
    }
  });
});

describe("placing the step card", () => {
  test("below the target when there is room", () => {
    const target = { top: 100, left: 200, width: 120, height: 40 };
    const spot = spotlightRect(target);
    const pos = placeCard(target, CARD, DESKTOP);
    expect(pos.top).toBe(spot.top + spot.height + 12);
    expect(pos.left).toBe(spot.left + spot.width / 2 - CARD.width / 2);
  });

  test("above the phone tab bar when the target is in it", () => {
    const tab = { top: 780, left: 156, width: 78, height: 64 };
    const pos = placeCard(tab, CARD, PHONE, 64);
    expect(pos.top + CARD.height).toBeLessThanOrEqual(tab.top);
  });

  test("never off the side of the screen", () => {
    const bell = { top: 12, left: 340, width: 40, height: 40 };
    const pos = placeCard(bell, CARD, PHONE);
    expect(pos.left).toBeGreaterThanOrEqual(16);
    expect(pos.left + CARD.width).toBeLessThanOrEqual(PHONE.width - 16);
  });

  test("centred without a target, docked above the tab bar on a phone", () => {
    expect(placeCard(null, CARD, DESKTOP)).toEqual({ top: (800 - 180) / 2, left: (1280 - 320) / 2 });
    const phone = placeCard(null, CARD, PHONE, 64);
    expect(phone.top).toBe(844 - 64 - 16 - 180);
  });

  test("a target taller than the screen docks the card at the bottom", () => {
    const pos = placeCard({ top: 0, left: 0, width: 300, height: 2000 }, CARD, DESKTOP);
    expect(pos.top).toBe(800 - 16 - 180);
  });
});
