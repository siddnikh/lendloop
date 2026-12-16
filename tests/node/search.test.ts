import { describe, expect, test } from "vitest";
import { SEED_TOOLS } from "../../convex/lib/seedWorld";
import { createMatcher, normalize, searchTools, stem, termsFromPattern, type Searchable } from "../../lib/search";

const tool = (name: string, category: Searchable["category"] = "other", description = ""): Searchable => ({
  name,
  category,
  description,
});

const TOOLS: Searchable[] = [
  tool("Cordless drill", "power_tools", "Bosch 18V combi drill with two batteries."),
  tool("Drill bits", "hand_tools", "Wood, metal and masonry bits in a case."),
  tool("Impact driver", "power_tools", "18V, takes the same batteries."),
  tool("Screwdriver set", "hand_tools", "Flat and Phillips heads."),
  tool("Portable washing machine", "appliances", "Twin-tub, 4.5 kg."),
  tool("Pressure washer", "cleaning", "Kärcher K4 with patio cleaner."),
  tool("Tent", "camping", "Sleeps four."),
  tool("Lawn mower", "garden", "Electric, 34 cm cut."),
];

const names = (query: string, items = TOOLS) => searchTools(items, query).map((r) => r.item.name);
const matchOf = (query: string, name: string) => searchTools(TOOLS, query).find((r) => r.item.name === name)?.match;

describe("search basics", () => {
  test("normalize lowercases and strips accents and punctuation", () => {
    expect(normalize("  Kärcher K4 — patio!  ")).toBe("karcher k4 patio");
  });

  test("stem removes common endings but keeps short words whole", () => {
    expect(stem("driller")).toBe("drill");
    expect(stem("drills")).toBe("drill");
    expect(stem("washing")).toBe("wash");
    expect(stem("bus")).toBe("bus");
  });

  test("case doesn't matter", () => {
    expect(names("CORDLESS")).toEqual(["Cordless drill"]);
  });

  test("a plain substring still matches", () => {
    expect(names("tent")).toContain("Tent");
    expect(matchOf("mower", "Lawn mower")).toBe("name");
  });

  test("an empty query matches nothing in particular", () => {
    expect(createMatcher("   ")(TOOLS[0])).toBe("name");
  });

  test("an unrelated word matches nothing", () => {
    expect(names("trampoline")).toEqual([]);
  });
});

describe("word forms and related things", () => {
  test("'driller' finds drills directly and drivers as related", () => {
    const results = searchTools(TOOLS, "driller");
    const direct = results.filter((r) => r.match !== "related").map((r) => r.item.name);
    const related = results.filter((r) => r.match === "related").map((r) => r.item.name);
    expect(direct).toEqual(["Cordless drill", "Drill bits"]);
    expect(related).toEqual(expect.arrayContaining(["Impact driver", "Screwdriver set"]));
    expect(related).not.toContain("Tent");
  });

  test("'washer' finds the washing machine and the pressure washer", () => {
    expect(names("washer")).toEqual(expect.arrayContaining(["Pressure washer", "Portable washing machine"]));
  });

  test("a description match ranks after a name match", () => {
    const results = searchTools([tool("Combi kit", "power_tools", "A drill and a driver"), TOOLS[0]], "drill");
    expect(results.map((r) => [r.item.name, r.match])).toEqual([
      ["Cordless drill", "name"],
      ["Combi kit", "description"],
    ]);
  });

  test("a category name finds what's in it, as related", () => {
    expect(matchOf("camping", "Tent")).toBe("related");
    expect(names("garden")).toEqual(["Lawn mower"]);
  });

  test("every word of a longer query has to match", () => {
    expect(names("cordless drill")).toEqual(["Cordless drill"]);
    expect(names("cordless tent")).toEqual([]);
  });

  test("keyword groups come from the listing form's photo rules", () => {
    expect(termsFromPattern(/\b(hand ?saw|hacksaw|screwdriver|allen key)/)).toEqual([
      "hand saw",
      "hacksaw",
      "screwdriver",
      "allen key",
    ]);
    expect(termsFromPattern(/\b(speaker|dj (deck|controller))/)).toEqual(["speaker"]);
  });

  test("works on the real demo listings", () => {
    const demo = SEED_TOOLS.map((t) => tool(t.name, t.category, t.description));
    expect(names("drilling", demo)[0]).toBe("Cordless drill");
    expect(names("washer", demo)).toEqual(expect.arrayContaining(["Pressure washer", "Portable washing machine"]));
    expect(names("chairs", demo)).toContain("Folding chairs (set of 6)");
  });
});

describe("partly typed words and compounds", () => {
  const demo: Searchable[] = SEED_TOOLS.filter((t) => !t.removed);
  const direct = (query: string, name: string) => searchTools(demo, query).find((r) => r.item.name === name)?.match;

  test("a word inside a compound name is a direct match", () => {
    expect(direct("board", "Paddleboard")).toBe("name");
    expect(direct("box", "Toolbox")).toBe("name");
  });

  test("the first letters of a word already find it", () => {
    expect(direct("dr", "Cordless drill")).toBe("name");
    expect(names("d", demo).length).toBeGreaterThan(0);
  });

  test("a short word is not taken as the start of a longer one", () => {
    expect(names("tent", demo)).not.toContain("Inflatable kayak");
  });

  test("related words reach descriptions through the hand-picked links", () => {
    expect(direct("driller", "Toolbox")).toBe("related");
    expect(names("driller", demo)[0]).toBe("Cordless drill");
  });
});

test("the demo listings back the search tip: 'driller' finds drills, impact drivers and screwdriver sets", () => {
  const found = names("driller", SEED_TOOLS);
  expect(found).toEqual(expect.arrayContaining(["Cordless drill", "Impact driver", "Screwdriver set"]));
});
