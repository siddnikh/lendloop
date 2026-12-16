import type { Category } from "@/lib/convex-api";

const DIR = "/images/stock";

const BY_CATEGORY: Record<Category, string> = {
  power_tools: `${DIR}/cordless-drill.jpg`,
  hand_tools: `${DIR}/hand-tools.jpg`,
  garden: `${DIR}/garden.jpg`,
  kitchen: `${DIR}/kitchen.jpg`,
  camping: `${DIR}/tent.jpg`,
  cleaning: `${DIR}/cleaning.jpg`,
  other: `${DIR}/toolbox.jpg`,
};

// Order matters: more specific phrases come before the single words they contain
// ("pressure washer" before anything that could match "washer", "circular saw" before "saw").
const BY_KEYWORD: [RegExp, string][] = [
  [/\bpressure[\s-]?washers?\b|\bjet[\s-]?wash/, "pressure-washer.jpg"],
  [/\bcarpet\b|\bvacuums?\b|\bhoover\b|\bsteam[\s-]?cleaners?\b/, "carpet-cleaner.jpg"],
  [/\bhedge\b|\btrimmers?\b|\bstrimmers?\b/, "hedge-trimmer.jpg"],
  [/\b(lawn[\s-]?)?mowers?\b/, "lawn-mower.jpg"],
  [/\bwheelbarrows?\b|\bbarrows?\b/, "wheelbarrow.jpg"],
  [/\b(circular|mitre|miter|jig|table|chain|band)?[\s-]?saws?\b/, "circular-saw.jpg"],
  [/\bsanders?\b/, "sander.jpg"],
  [/\bdrills?\b|\bdrivers?\b/, "cordless-drill.jpg"],
  [/\b(step[\s-]?)?ladders?\b/, "step-ladder.jpg"],
  [/\b(camping[\s-]?)?stoves?\b|\bburners?\b/, "camping-stove.jpg"],
  [/\bmixers?\b|\bwhisk\b/, "stand-mixer.jpg"],
  [/\btents?\b/, "tent.jpg"],
  [/\btool[\s-]?box(es)?\b|\btool[\s-]?kits?\b/, "toolbox.jpg"],
  [/\bhammers?\b|\bwrench(es)?\b|\bscrewdrivers?\b|\bspanners?\b|\bpliers\b|\bsockets?\b/, "hand-tools.jpg"],
];

export function stockPhotoFor(category: Category): string {
  return BY_CATEGORY[category] ?? BY_CATEGORY.other;
}

/** The stock photo that best matches a tool's name, or null when no keyword matches. */
export function stockPhotoForName(name: string): string | null {
  const text = name.toLowerCase();
  for (const [pattern, file] of BY_KEYWORD) {
    if (pattern.test(text)) return `${DIR}/${file}`;
  }
  return null;
}
