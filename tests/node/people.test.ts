import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { FALLBACK_FIRST_NAME, hasRealName, initials, personName } from "../../lib/people";

describe("personName", () => {
  test("returns the first name when it is real", () => {
    expect(personName({ firstName: "Lena" }, "lender")).toBe("Lena");
    expect(personName({ firstName: "  Sam " }, "borrower")).toBe("Sam");
  });

  test("falls back to a role phrase for the placeholder name", () => {
    expect(personName({ firstName: FALLBACK_FIRST_NAME }, "lender")).toBe("the lender");
    expect(personName({ firstName: FALLBACK_FIRST_NAME }, "borrower")).toBe("the borrower");
    expect(personName({ firstName: FALLBACK_FIRST_NAME }, "neighbour")).toBe("your neighbour");
  });

  test("falls back for an empty name and can capitalise the phrase", () => {
    expect(personName({ firstName: "" }, "lender", { capitalize: true })).toBe("The lender");
  });

  test("the fallback matches the name convex/users.ts writes", () => {
    const source = readFileSync(join(__dirname, "../../convex/users.ts"), "utf8");
    expect(source).toContain(`"${FALLBACK_FIRST_NAME}"`);
  });
});

describe("initials", () => {
  test("uses first and last word", () => {
    expect(initials("Maya Fernandes")).toBe("MF");
    expect(initials("arjun")).toBe("A");
  });

  test("returns nothing for the placeholder so the avatar shows an icon, not a fake letter", () => {
    expect(initials(FALLBACK_FIRST_NAME)).toBe("");
    expect(hasRealName({ firstName: FALLBACK_FIRST_NAME })).toBe(false);
  });
});
