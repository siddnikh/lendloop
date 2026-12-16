import type { Category } from "@/lib/convex-api";

const stock = (slug: string) => `/images/stock/${slug}.jpg`;

export const CATEGORY_STOCK: Record<Category, string> = {
  power_tools: stock("cordless-drill"),
  hand_tools: stock("hand-tools"),
  garden: stock("garden"),
  kitchen: stock("kitchen"),
  camping: stock("tent"),
  cleaning: stock("cleaning"),
  appliances: stock("appliances"),
  events: stock("events"),
  sports: stock("sports"),
  other: stock("toolbox"),
};

export type NameMatch = { category: Category; photo: string };

// First match wins, so multi-word and more specific names sit above the single words they
// contain ("hand saw" before "saw", "cement mixer" before "mixer"). Patterns match word
// starts, so "driller" and "drills" still find "drill".
export const RULES: { pattern: RegExp; category: Category; photo: string }[] = [
  { pattern: /\b(hand ?saw|hacksaw|screwdriver|allen key)/, category: "hand_tools", photo: stock("hand-tools") },
  { pattern: /\b(cement mixer|concrete mixer)/, category: "other", photo: stock("toolbox") },
  { pattern: /\b(pressure washer|power washer|jet ?wash)/, category: "cleaning", photo: stock("pressure-washer") },
  { pattern: /\b(carpet cleaner|carpet washer|steam cleaner|upholstery|wet ?vac|shop ?vac)/, category: "cleaning", photo: stock("carpet-cleaner") },
  { pattern: /\b(vacuum|hoover|dyson)/, category: "cleaning", photo: stock("vacuum") },
  { pattern: /\b(mop|bucket|squeegee|window cleaner|cleaning)/, category: "cleaning", photo: stock("cleaning") },
  { pattern: /\b(washing machine|washer|tumble ?dryer|dryer|dishwasher)/, category: "appliances", photo: stock("washing-machine") },
  { pattern: /\b(microwave)/, category: "appliances", photo: stock("microwave") },
  { pattern: /\b(sewing machine|overlocker|serger)/, category: "appliances", photo: stock("sewing-machine") },
  { pattern: /\b(air ?fryer)/, category: "appliances", photo: stock("air-fryer") },
  { pattern: /\b(steam iron|clothes iron|ironing|clothes steamer|garment steamer)/, category: "appliances", photo: stock("steam-iron") },
  { pattern: /\b(dehumidifier|humidifier|heater|radiator|air purifier|air con|portable ac|electric fan|desk fan|tower fan)/, category: "appliances", photo: stock("appliances") },
  { pattern: /\b(projector|projection screen)/, category: "events", photo: stock("projector") },
  { pattern: /\b(karaoke|microphone|mic\b)/, category: "events", photo: stock("karaoke-mic") },
  { pattern: /\b(speaker|bluetooth|pa system|sound system|subwoofer|dj (deck|controller|mixer))/, category: "events", photo: stock("bluetooth-speaker") },
  { pattern: /\b(fairy lights|string lights|festoon|party lights|disco|bunting)/, category: "events", photo: stock("fairy-lights") },
  { pattern: /\b(gazebo|marquee|canopy|party tent)/, category: "events", photo: stock("gazebo") },
  { pattern: /\b(roof ?box|roof rack|bike rack|cargo box)/, category: "sports", photo: stock("roof-box") },
  { pattern: /\b(camping chair|camp chair|deck ?chair|beach chair)/, category: "camping", photo: stock("camping-chairs") },
  { pattern: /\b((folding|stacking|party|plastic) (chair|table)s?|trestle table|banquet table)/, category: "events", photo: stock("folding-chairs") },
  { pattern: /\b(chocolate fountain|popcorn machine|candy ?floss|bouncy castle|photo booth|smoke machine|party)/, category: "events", photo: stock("events") },
  { pattern: /\b(badminton|shuttlecock)/, category: "sports", photo: stock("badminton-set") },
  { pattern: /\b(tennis|racket|racquet|squash|padel|pickleball|ping ?pong)/, category: "sports", photo: stock("tennis-rackets") },
  { pattern: /\b(golf)/, category: "sports", photo: stock("golf-clubs") },
  { pattern: /\b(kayak|canoe)/, category: "sports", photo: stock("kayak") },
  { pattern: /\b(paddle ?board|sup\b|surf ?board|body ?board|wetsuit)/, category: "sports", photo: stock("paddleboard") },
  { pattern: /\b(bike|bicycle|cycle|e-?bike|tandem|tricycle)/, category: "sports", photo: stock("bicycle") },
  { pattern: /\b(football|basketball|cricket|skateboard|scooter|roller ?skates|rollerblades|skis|snowboard|frisbee|croquet|swingball|trampoline|dumbbell|kettlebell|weights|yoga mat)/, category: "sports", photo: stock("sports") },
  { pattern: /\b(pram|stroller|pushchair|buggy|travel cot|baby carrier|high ?chair)/, category: "other", photo: stock("pram") },
  { pattern: /\b(impact driver)/, category: "power_tools", photo: stock("impact-driver") },
  { pattern: /\b(drill|hammer drill|sds)/, category: "power_tools", photo: stock("cordless-drill") },
  { pattern: /\b(circular saw|mitre saw|miter saw|jig ?saw|table saw|chain ?saw|reciprocating saw|saw)/, category: "power_tools", photo: stock("circular-saw") },
  { pattern: /\b(sander|sanding|polisher)/, category: "power_tools", photo: stock("sander") },
  { pattern: /\b(grinder|router|nail gun|heat gun|multi ?tool|planer|glue gun|soldering)/, category: "power_tools", photo: stock("cordless-drill") },
  { pattern: /\b(step ?ladder|ladder|step stool)/, category: "other", photo: stock("step-ladder") },
  { pattern: /\b(lawn ?mower|mower|lawnmower)/, category: "garden", photo: stock("lawn-mower") },
  { pattern: /\b(hedge|trimmer|strimmer|edger)/, category: "garden", photo: stock("hedge-trimmer") },
  { pattern: /\b(wheelbarrow|barrow)/, category: "garden", photo: stock("wheelbarrow") },
  { pattern: /\b(rake|spade|shovel|hoe|shears|pruner|secateur|loppers|leaf blower|blower|fork|trowel|hose|garden)/, category: "garden", photo: stock("garden") },
  { pattern: /\b(cooler|cool ?box|ice ?box)/, category: "camping", photo: stock("cool-box") },
  { pattern: /\b(camping stove|camp stove|gas stove|stove|burner)/, category: "camping", photo: stock("camping-stove") },
  { pattern: /\b(tent|sleeping bag|sleeping mat|camping|lantern|hammock|backpack|rucksack)/, category: "camping", photo: stock("tent") },
  { pattern: /\b(stand mixer|mixer|kitchenaid|blender|food processor|juicer)/, category: "kitchen", photo: stock("stand-mixer") },
  { pattern: /\b(pasta|bread maker|slow cooker|pressure cooker|instant pot|waffle|dehydrator|skillet|pan|pot|kitchen|baking|cake)/, category: "kitchen", photo: stock("kitchen") },
  { pattern: /\b(hammer|wrench|spanner|pliers|socket|clamp|chisel|spirit level|level|tape measure|crowbar|mallet|stud finder)/, category: "hand_tools", photo: stock("hand-tools") },
  { pattern: /\b(toolbox|tool box|tool ?kit|tool set)/, category: "hand_tools", photo: stock("toolbox") },
];

export function matchToolName(name: string): NameMatch | null {
  const text = name.toLowerCase().trim();
  if (text.length < 3) return null;
  const rule = RULES.find((r) => r.pattern.test(text));
  return rule ? { category: rule.category, photo: rule.photo } : null;
}

export const QUICK_PICKS: { name: string; photo: string }[] = [
  { name: "Cordless drill", photo: stock("cordless-drill") },
  { name: "Step ladder", photo: stock("step-ladder") },
  { name: "Lawn mower", photo: stock("lawn-mower") },
  { name: "Pressure washer", photo: stock("pressure-washer") },
  { name: "Tent", photo: stock("tent") },
  { name: "Sewing machine", photo: stock("sewing-machine") },
  { name: "Projector", photo: stock("projector") },
  { name: "Folding chairs", photo: stock("folding-chairs") },
  { name: "Kayak", photo: stock("kayak") },
];

export function stockPhotoFor(category: Category): string {
  return CATEGORY_STOCK[category] ?? CATEGORY_STOCK.other;
}

/** The stock photo that best matches a tool's name, or null when no keyword matches. */
export function stockPhotoForName(name: string): string | null {
  return matchToolName(name)?.photo ?? null;
}

/** A 480px copy of a stock photo, for tiles and chips that never show it large. */
export function stockThumb(photo: string): string {
  return photo.replace("/images/stock/", "/images/stock/thumb/");
}
