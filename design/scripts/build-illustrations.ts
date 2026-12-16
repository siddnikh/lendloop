// Empty-state illustrations, hero fallback and OG image. Style: monoline drawing in currentColor
// (2.5px at 240 wide) over one offset brand-yellow shape. currentColor lets the same file follow the
// theme when inlined (SVGR); the yellow is fixed because it reads on both light and dark surfaces.
// Run: bun design/scripts/build-illustrations.ts
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { categoryIcons } from "./build-icons";

const assets = join(import.meta.dir, "..", "assets");
const Y = "#FDCD1D";
const INK = "#1B1914";

const wrap = (vb: string, title: string, accent: string, line: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img" aria-labelledby="t"><title id="t">${title}</title>` +
  `<g fill="${Y}">${accent}</g>` +
  `<g fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${line}</g></svg>\n`;

const dots = (xs: number[], ys: number[], r = 2) =>
  ys.flatMap((y) => xs.map((x) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`)).join("");

const iconAt = (name: keyof typeof categoryIcons, x: number, y: number, s: number) =>
  `<g transform="translate(${x} ${y}) scale(${s})" stroke-width="${(2.5 / s).toFixed(3)}">${categoryIcons[name].d
    .map((d) => `<path d="${d}"/>`)
    .join("")}</g>`;

const empties: Record<string, [string, string, string]> = {
  "empty-tools": [
    "An empty pegboard with two bare hooks",
    `<circle cx="164" cy="58" r="38"/>`,
    `<rect x="50" y="30" width="140" height="112" rx="14"/>${dots([74, 98, 122, 146, 170], [52, 76, 100, 124])}` +
      `<path d="M98 52v18a7 7 0 0 0 14 0"/><path d="M146 76v18a7 7 0 0 0 14 0"/><path d="M64 160h112"/>`,
  ],
  "empty-listings": [
    "A toolbox waiting for its first tool",
    `<rect x="100" y="60" width="100" height="78" rx="12"/>`,
    `<rect x="40" y="72" width="140" height="78" rx="12"/><path d="M40 98h140"/>` +
      `<path d="M90 72V60a6 6 0 0 1 6-6h28a6 6 0 0 1 6 6v12"/><rect x="102" y="91" width="16" height="14" rx="3"/>` +
      `<circle cx="190" cy="44" r="16"/><path d="M190 37v14M183 44h14"/>`,
  ],
  "empty-requests": [
    "A calendar with no dates booked yet",
    `<circle cx="154" cy="112" r="36"/>`,
    `<rect x="56" y="40" width="128" height="110" rx="14"/><path d="M56 72h128"/><path d="M88 30v20M152 30v20"/>` +
      dots([78, 99, 120, 141, 162], [92, 112, 132]),
  ],
  "empty-incoming": [
    "An empty inbox tray",
    `<circle cx="92" cy="62" r="34"/>`,
    `<path d="M40 112 60 62h120l20 50v28a10 10 0 0 1-10 10H50a10 10 0 0 1-10-10z"/>` +
      `<path d="M40 112h42l8 14h60l8-14h42"/>`,
  ],
  "no-results": [
    "A magnifying glass over an empty tag",
    `<circle cx="108" cy="86" r="30"/>`,
    `<circle cx="100" cy="78" r="40"/><rect x="128" y="104" width="14" height="48" rx="7" transform="rotate(-45 135 128)"/>` +
      `<path d="M80 68h26l9 10-9 10H80a4 4 0 0 1-4-4V72a4 4 0 0 1 4-4z"/><circle cx="86" cy="78" r="2.5"/>`,
  ],
  error: [
    "A plug pulled out of its socket",
    `<circle cx="120" cy="90" r="42"/>`,
    `<path d="M20 100h38"/><rect x="58" y="84" width="32" height="32" rx="7"/><path d="M90 93h12M90 107h12"/>` +
      `<rect x="146" y="80" width="32" height="40" rx="8"/><path d="M156 94v5M168 94v5"/><path d="M178 100h42"/>` +
      `<path d="M120 70l5-8M126 84l9-3M120 130l5 8M126 116l9 3"/>`,
  ],
};

mkdirSync(join(assets, "illustrations"), { recursive: true });
for (const [name, [title, accent, line]] of Object.entries(empties)) {
  writeFileSync(join(assets, "illustrations", `${name}.svg`), wrap("0 0 240 180", title, accent, line));
}

// Hero fallback: two neighbours' houses joined by a lending loop, a drill travelling along it.
const hero = wrap(
  "0 0 480 360",
  "Two houses joined by a loop, with a drill passing between them",
  `<circle cx="240" cy="176" r="118"/>`,
  `<path d="M36 300h408"/>` +
    `<path d="M70 300V196l58-48 58 48v104"/><path d="M112 300v-44h32v44"/><rect x="88" y="200" width="22" height="22" rx="3"/><rect x="146" y="200" width="22" height="22" rx="3"/>` +
    `<path d="M298 300V206l52-42 52 42v94"/><path d="M336 300v-40h28v40"/><rect x="316" y="212" width="20" height="20" rx="3"/><rect x="364" y="212" width="20" height="20" rx="3"/>` +
    `<path d="M168 138c30-56 114-56 144 0" stroke-dasharray="0.5 11"/><path d="M301.8 131.7 312 138l.4-12"/>` +
    `<path d="M300 262c-30 26-90 26-120 0" stroke-dasharray="0.5 11"/><path d="M184 273.3 180 262l11.8 2.3"/>` +
    iconAt("power-tools", 208, 66, 2.7),
);
writeFileSync(join(assets, "illustrations", "hero-fallback.svg"), hero);

// Category spots: one per category, drawn on a 96x72 canvas so the stroke stays near 2.5px at card size.
// The first <g> is the marigold shape; components/brand/category-art.tsx dims it slightly in dark mode.
export const categorySpots: Record<string, [string, string, string]> = {
  "power-tools": [
    "A cordless drill",
    `<circle cx="60" cy="28" r="21"/>`,
    `<path d="M22 20a4 4 0 0 1 4-4h32a4 4 0 0 1 4 4v12a4 4 0 0 1-4 4H26a4 4 0 0 1-4-4z"/><path d="M62 21h8v10h-8"/><path d="M70 26h14"/>` +
      `<path d="M34 36l-4 18h14l2-18"/><rect x="26" y="54" width="22" height="8" rx="3"/><path d="M45 40v4"/><path d="M28 22h10"/>`,
  ],
  "hand-tools": [
    "A claw hammer and a nail",
    `<circle cx="36" cy="28" r="20"/>`,
    `<g transform="rotate(-18 44 40)"><rect x="18" y="14" width="15" height="15" rx="3"/><path d="M33 17h12c9 0 15 4 18 11"/>` +
      `<path d="M33 26h11c6 0 10 2 13 6"/><rect x="36" y="29" width="10" height="36" rx="5"/></g>` +
      `<path d="M76 46v16"/><path d="M72 46h8"/><path d="M64 64h22"/>`,
  ],
  garden: [
    "A watering can with a few drops",
    `<circle cx="64" cy="46" r="19"/>`,
    `<path d="M26 34h32v22a5 5 0 0 1-5 5H31a5 5 0 0 1-5-5z"/><path d="M58 42l18-14"/><path d="M73 24l6 7"/>` +
      `<path d="M32 34c0-12 20-12 20 0"/><path d="M82 36v3M86 42v3M79 44v3"/><path d="M14 63h68"/>`,
  ],
  kitchen: [
    "A lidded pot with steam",
    `<circle cx="60" cy="48" r="19"/>`,
    `<path d="M24 38h48v12a12 12 0 0 1-12 12H36a12 12 0 0 1-12-12z"/><path d="M24 42h-6M72 42h6"/><path d="M27 38c2-7 40-7 42 0"/>` +
      `<path d="M45 31a3 3 0 0 1 6 0"/><path d="M40 22c-3-3 3-6 0-10M56 22c-3-3 3-6 0-10"/>`,
  ],
  camping: [
    "A tent beside a pine tree",
    `<circle cx="58" cy="22" r="16"/>`,
    `<path d="M14 62h70"/><path d="M18 62 40 24l22 38"/><path d="M40 24v38"/><path d="M40 62l8-14"/>` +
      `<path d="M76 62v-8"/><path d="M76 30l-9 14h4l-6 10h22l-6-10h4z"/>`,
  ],
  cleaning: [
    "A spray bottle with bubbles",
    `<circle cx="44" cy="46" r="20"/>`,
    `<rect x="32" y="34" width="26" height="28" rx="7"/><path d="M38 34v-8h14v8"/><path d="M34 26V16h22l8 5v5z"/>` +
      `<path d="M44 26l-7 9"/><circle cx="74" cy="18" r="4"/><circle cx="82" cy="30" r="3"/><circle cx="71" cy="34" r="2"/>`,
  ],
  appliances: [
    "A front-loading washing machine",
    `<circle cx="60" cy="42" r="19"/>`,
    `<rect x="30" y="10" width="36" height="50" rx="5"/><path d="M30 21h36"/><circle cx="58" cy="15.5" r="2"/><path d="M36 15.5h8"/>` +
      `<circle cx="48" cy="41" r="12"/><path d="M40 38a9 9 0 0 1 6-5"/><path d="M35 60v3M61 60v3"/><path d="M16 63h64"/>`,
  ],
  events: [
    "A party popper under string lights",
    `<circle cx="54" cy="44" r="18"/>`,
    `<path d="M8 14c20 12 60 12 80 0"/><path d="M26 21v3M48 23v3M70 21v3"/>` +
      `<circle cx="26" cy="27" r="2.5"/><circle cx="48" cy="29" r="2.5"/><circle cx="70" cy="27" r="2.5"/>` +
      `<path d="M24 62l10-26 16 16z"/><path d="M29 49l8 8"/><path d="M54 40l5-5M58 48l6-2M37 30l-2-4"/><circle cx="66" cy="38" r="1.5"/>`,
  ],
  sports: [
    "A bicycle",
    `<circle cx="50" cy="28" r="18"/>`,
    `<circle cx="26" cy="50" r="12"/><circle cx="70" cy="50" r="12"/><path d="M26 50h20L40 30z"/><path d="M40 30h22L46 50"/>` +
      `<path d="M62 30l8 20"/><path d="M40 30v-4M35 26h9"/><path d="M62 30l-2-6h6"/><path d="M10 63h76"/>`,
  ],
  other: [
    "An open cardboard box",
    `<circle cx="62" cy="24" r="17"/>`,
    `<path d="M26 36 48 28l22 8v24l-22 8-22-8z"/><path d="M26 36l22 8 22-8"/><path d="M48 44v24"/>` +
      `<path d="M26 36l-8-10 22-6 8 8"/><path d="M70 36l8-10-22-6-8 8"/><path d="M36 52l6 2"/>`,
  ],
};

mkdirSync(join(assets, "illustrations", "category"), { recursive: true });
const spotSvg = ([title, accent, line]: [string, string, string]) => wrap("0 0 96 72", title, accent, line);
for (const [name, spot] of Object.entries(categorySpots)) {
  writeFileSync(join(assets, "illustrations", "category", `${name}.svg`), spotSvg(spot));
}

// Keep the app's inlined copy in step with the files above.
const svgAssets = join(import.meta.dir, "..", "..", "components", "brand", "svg-assets.ts");
const spotEntries = Object.entries(categorySpots)
  .map(
    ([name, [, accent, line]]) =>
      `  ${JSON.stringify(name)}: { viewBox: "0 0 96 72", markup: ${JSON.stringify(
        `<g fill="${Y}" class="art-accent">${accent}</g><g fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${line}</g>`,
      )} },`,
  )
  .join("\n");
const spotBlock = `// categoryArt:start (generated by design/scripts/build-illustrations.ts)\nexport const categoryArt = {\n${spotEntries}\n} satisfies Record<string, SvgAsset>;\n// categoryArt:end`;
const current = readFileSync(svgAssets, "utf8");
writeFileSync(
  svgAssets,
  current.includes("// categoryArt:start")
    ? current.replace(/\/\/ categoryArt:start[\s\S]*?\/\/ categoryArt:end/, spotBlock)
    : `${current.trimEnd()}\n\n${spotBlock}\n`,
);

// OG image 1200x630. Fixed pixel size on purpose: crawlers need the exact card size.
// The logo is pulled from the outlined primary-on-yellow lockup so no logo font is needed; only the tagline is live text.
const logoBlack = readFileSync(join(assets, "logo", "primary", "logo-black.svg"), "utf8");
const inner = logoBlack.replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "").replace(/<title[^>]*>.*?<\/title>/, "");
const vb = logoBlack.match(/viewBox="([^"]+)"/)![1].split(" ").map(Number);
const scale = 640 / vb[2];
const icons = (["power-tools", "garden", "kitchen", "camping", "cleaning", "other"] as const)
  .map(
    (n, i) =>
      `<g transform="translate(${96 + i * 76} 498)"><rect width="56" height="56" rx="14" fill="${INK}" opacity="0.08"/>` +
      `<g transform="translate(14 14) scale(1.1667)" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${categoryIcons[n].d
        .map((d) => `<path d="${d}"/>`)
        .join("")}</g></g>`,
  )
  .join("");
const og =
  `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-labelledby="t"><title id="t">LendLoop: Borrow what you need. Lend what you don’t.</title>` +
  `<rect width="1200" height="630" fill="${Y}"/>` +
  `<g fill="none" stroke="${INK}" stroke-opacity="0.12" stroke-width="40"><circle cx="1010" cy="250" r="190"/><circle cx="1150" cy="250" r="190"/></g>` +
  `<g transform="translate(${96 - vb[0] * scale} ${110 - vb[1] * scale}) scale(${scale.toFixed(4)})">${inner.replace(/#000000/g, INK).replace(/#FFFFFF/g, Y)}</g>` +
  `<text x="96" y="372" fill="${INK}" font-family="Bricolage Grotesque, Geist, Helvetica Neue, Helvetica, Arial, sans-serif" font-size="58" font-weight="700" letter-spacing="-1.2">Borrow what you need.</text>` +
  `<text x="96" y="440" fill="${INK}" font-family="Bricolage Grotesque, Geist, Helvetica Neue, Helvetica, Arial, sans-serif" font-size="58" font-weight="700" letter-spacing="-1.2">Lend what you don’t.</text>` +
  icons +
  `</svg>\n`;
writeFileSync(join(assets, "og-image.svg"), og);
console.log("illustrations and og-image written");
