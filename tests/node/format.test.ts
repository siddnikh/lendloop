import { afterEach, describe, expect, test } from "vitest";
import { firstBookableIso, formatMemberSince, localTodayIso, todayUtc } from "../../lib/format";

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

describe("formatMemberSince", () => {
  const march2025 = Date.UTC(2025, 2, 15, 12);

  test("reads as month and year, and the compact form abbreviates the year", () => {
    expect(formatMemberSince(march2025)).toMatch(/^Member since Mar\.? 2025$/);
    expect(formatMemberSince(march2025, true)).toMatch(/^since Mar\.? ’25$/);
  });

  test("uses the UTC month, so the start of a month doesn't slip back a month in the Americas", () => {
    process.env.TZ = "America/Los_Angeles";
    expect(formatMemberSince(Date.UTC(2025, 2, 1, 1))).toMatch(/Mar/);
  });
});
