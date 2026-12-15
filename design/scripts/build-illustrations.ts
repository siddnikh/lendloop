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
