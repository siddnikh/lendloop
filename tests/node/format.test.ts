import { afterEach, describe, expect, test } from "vitest";
import { firstBookableIso, localTodayIso, todayUtc } from "../../lib/format";

const originalTz = process.env.TZ;
afterEach(() => {
  process.env.TZ = originalTz;
});

describe("firstBookableIso", () => {
  test("ahead of UTC just after midnight, the local date wins so yesterday is not bookable", () => {
    process.env.TZ = "Asia/Kolkata";
    const now = Date.UTC(2026, 11, 15, 19, 0); // 00:30 on 16 Dec in India, still 15 Dec in UTC
    expect(todayUtc(now)).toBe("2026-12-15");
    expect(localTodayIso(now)).toBe("2026-12-16");
    expect(firstBookableIso(now)).toBe("2026-12-16");
  });

  test("behind UTC, the UTC date wins because the server validates in UTC", () => {
    process.env.TZ = "America/Los_Angeles";
    const now = Date.UTC(2026, 11, 16, 7, 30); // 23:30 on 15 Dec in California
    expect(localTodayIso(now)).toBe("2026-12-15");
    expect(firstBookableIso(now)).toBe("2026-12-16");
  });
});
