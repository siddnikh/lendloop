// Relative imports on purpose: vitest has no "@/" alias, and tests/node/search.test.ts imports this file.
import type { Category } from "./convex-api";
import { RULES } from "./stock-photos";

// Browse search. A tool matches directly when every word of the query appears in its name or
// description, allowing for word forms ("driller" finds "drill", "washing" finds "washer").
// When it doesn't, it can still match as "related": through the keyword groups the listing
// form uses to pick a category and photo (lib/stock-photos.ts), a few hand-picked links
// between those groups, and the category names.

export type SearchMatch = "name" | "description" | "related";

export type Searchable = { name: string; description: string; category: Category };

const SUFFIXES = ["ings", "ing", "ers", "er", "es", "s", "ed"];
const MIN_STEM = 3;

export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function stem(word: string): string {
  for (const suffix of SUFFIXES) {
    if (word.endsWith(suffix) && word.length - suffix.length >= MIN_STEM) return word.slice(0, -suffix.length);
  }
  return word;
}

function stems(text: string): string[] {
  const n = normalize(text);
  return n ? n.split(" ").map(stem) : [];
}

// "drill" and "drilling" are the same word; so are "screw" and "screws". Short words must
// match exactly, or "pa" would find everything starting with "pa".
const MIN_PREFIX = 4;

function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  // A prefix only counts from four letters, so "ten" doesn't find a tent.
  if (Math.min(a.length, b.length) < MIN_PREFIX) return false;
  return a.startsWith(b) || b.startsWith(a);
}

function hasWord(haystack: string[], word: string): boolean {
  return haystack.some((w) => sameWord(w, word));
}

function hasPhrase(haystack: string[], phrase: string[]): boolean {
  return phrase.length > 0 && phrase.every((w) => hasWord(haystack, w));
}

// Turns `/\b(hand ?saw|hacksaw|screwdriver)/` into ["hand saw", "hacksaw", "screwdriver"].
// Alternatives with nested groups are left out rather than guessed at.
export function termsFromPattern(pattern: RegExp): string[] {
  const body = pattern.source.replace(/^\\b\(/, "").replace(/\)$/, "");
  return body
    .split("|")
    .filter((alt) => !/[()[\]]/.test(alt))
    .map((alt) => alt.replace(/\\b/g, "").replace(/ \?/g, " ").replace(/-\?/g, "").replace(/\?/g, "").trim())
    .filter(Boolean);
}

// Links between keyword groups that the photo rules keep apart on purpose (a screwdriver is
// a hand tool, a drill a power tool), but that someone searching would expect together.
const LINKS: string[][] = [
  ["drill", "impact driver", "screwdriver", "drill bits", "driver"],
  ["washer", "washing machine", "pressure washer", "power washer", "jet wash", "dishwasher"],
  ["mower", "lawn mower", "strimmer", "hedge trimmer", "edger"],
  ["saw", "circular saw", "mitre saw", "jigsaw", "hand saw", "hacksaw"],
  ["ladder", "step ladder", "step stool"],
  ["speaker", "bluetooth speaker", "pa system", "karaoke", "microphone"],
  ["chair", "folding chairs", "camping chair", "stacking chairs"],
  ["cooker", "pressure cooker", "slow cooker", "camping stove", "stove"],
  ["vacuum", "wet and dry vacuum", "carpet cleaner", "hoover"],
  ["bike", "bicycle", "bike rack", "roof box"],
];

const GROUPS: string[][] = [...RULES.map((r) => termsFromPattern(r.pattern)), ...LINKS];
const GROUP_STEMS: string[][][] = GROUPS.map((g) => g.map(stems));
const LINK_STEMS: string[][][] = LINKS.map((g) => g.map(stems));

/** Phrases related to one query word, as stemmed word lists. */
function relatedPhrases(word: string, groups: string[][][] = GROUP_STEMS): string[][] {
  const out: string[][] = [];
  for (const group of groups) {
    if (group.some((phrase) => phrase.some((w) => sameWord(w, word)))) out.push(...group);
  }
  return out;
}

// The words in each category's label (lib/labels.ts), plus a few people use instead. "Other"
// is left out: it says nothing about what's in it.
const CATEGORY_WORDS: Record<Category, string> = {
  power_tools: "power tools",
  hand_tools: "hand tools",
  garden: "garden gardening",
  kitchen: "kitchen cooking baking",
  camping: "camping outdoors",
  cleaning: "cleaning",
  appliances: "home appliances",
  events: "party events",
  sports: "sports outdoors",
  other: "",
};

function relatedCategories(word: string): Set<Category> {
  const out = new Set<Category>();
  for (const [category, label] of Object.entries(CATEGORY_WORDS) as [Category, string][]) {
    if (stems(label).some((w) => sameWord(w, word))) out.add(category);
  }
  return out;
}

export type Matcher = (item: Searchable) => SearchMatch | null;

/** Builds the matcher once per query; `null` from the matcher means no match. */
export function createMatcher(query: string): Matcher {
  const words = stems(query);
  if (words.length === 0) return () => "name";
  // Plain substring first, so partly typed words ("dr") and compounds ("board" in
  // Paddleboard) behave as they did before word matching existed.
  const raw = normalize(query);
  // Descriptions are only checked against the hand-picked links: the photo rules are broad
  // enough that "tent" would otherwise find any description mentioning a box or a canopy.
  const related = words.map((w) => ({
    phrases: relatedPhrases(w),
    linked: relatedPhrases(w, LINK_STEMS),
    categories: relatedCategories(w),
  }));
  return (item) => {
    if (normalize(item.name).includes(raw)) return "name";
    const name = stems(item.name);
    const description = stems(item.description);
    const all = [...name, ...description];
    if (words.every((w) => hasWord(name, w))) return "name";
    if (normalize(item.description).includes(raw) || words.every((w) => hasWord(all, w))) return "description";
    const viaRelated = words.every(
      (w, i) =>
        hasWord(all, w) ||
        related[i].phrases.some((p) => hasPhrase(name, p)) ||
        related[i].linked.some((p) => hasPhrase(description, p)) ||
        related[i].categories.has(item.category),
    );
    return viaRelated ? "related" : null;
  };
}

const RANK: Record<SearchMatch, number> = { name: 0, description: 1, related: 2 };

/**
 * Tools matching the query, direct matches first. The incoming order is kept within each
 * group, so callers can sort (for example, tools that are out last) before searching.
 */
export function searchTools<T extends Searchable>(items: T[], query: string): { item: T; match: SearchMatch }[] {
  const matcher = createMatcher(query);
  const out: { item: T; match: SearchMatch; index: number }[] = [];
  items.forEach((item, index) => {
    const match = matcher(item);
    if (match) out.push({ item, match, index });
  });
  return out
    .sort((a, b) => RANK[a.match] - RANK[b.match] || a.index - b.index)
    .map(({ item, match }) => ({ item, match }));
}

// Kept short: the placeholder has about 160px in the desktop sidebar.
export const SEARCH_EXAMPLES = ["drill", "ladder", "tent", "washer", "projector", "kayak", "gazebo"];
