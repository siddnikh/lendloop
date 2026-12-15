// Builds every logo lockup as outlined SVG geometry (strokes on paths, no <text>), so files render
// identically everywhere without fonts. Run: bun design/scripts/build-logo.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const out = join(import.meta.dir, "..", "assets");
const C = {
  yellow: "#FDCD1D",
  ink: "#1B1914",
  paper: "#FDFDFA",
  cream: "#F5F3EE",
  black: "#000000",
  white: "#FFFFFF",
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const pt = (cx: number, cy: number, R: number, a: number) => `${r2(cx + R * Math.cos(a))} ${r2(cy + R * Math.sin(a))}`;

// Two interlocking rings. The left ring passes over at the top crossing and under at the bottom one.
// Each under-crossing is cut by a mask shaped like the over-ring's own arc, widened by the clearance,
// so the cut follows the over-ring's edge like a real chain link instead of a perpendicular slash.
let maskSeq = 0;
function rings(ax: number, bx: number, cy: number, R: number, w: number, c: number) {
  const half = (bx - ax) / 2;
  const h = Math.sqrt(R * R - half * half);
  const span = Math.min(0.9, (2.2 * w) / R);
  const seg = (cx: number, theta: number) =>
    `M${pt(cx, cy, R, theta - span)}A${R} ${R} 0 0 1 ${pt(cx, cy, R, theta + span)}`;
  const box = `x="${r2(ax - 2 * R)}" y="${r2(cy - 2 * R)}" width="${r2(bx - ax + 4 * R)}" height="${r2(4 * R)}"`;
  const mA = `m${++maskSeq}`, mB = `m${++maskSeq}`;
  const cut = (id: string, overCx: number, theta: number) =>
    `<mask id="${id}" maskUnits="userSpaceOnUse" ${box}><rect ${box} fill="#fff" stroke="none"/>` +
    `<path d="${seg(overCx, theta)}" fill="none" stroke="#000" stroke-width="${r2(w + 2 * c)}"/></mask>`;
  // Bottom crossing as seen from B (the over-ring there), top crossing as seen from A.
  const bBottom = Math.atan2(h, -half);
  const aTop = Math.atan2(-h, half);
  return (
    `<defs>${cut(mA, bx, bBottom)}${cut(mB, ax, aTop)}</defs>` +
    `<circle cx="${ax}" cy="${cy}" r="${R}" mask="url(#${mA})"/>` +
    `<circle cx="${bx}" cy="${cy}" r="${R}" mask="url(#${mB})"/>`
  );
}

const group = (color: string, w: number, body: string, cap = "round") =>
  `<g fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="${cap}" stroke-linejoin="round">${body}</g>`;
const ringGroup = (color: string, w: number, body: string) =>
  `<g fill="none" stroke="${color}" stroke-width="${w}">${body}</g>`;

// Wordmark geometry on a centreline grid: stroke 14, bowl radius 24, x-height band 38–100, ascender 0, descender 138.
const W = 14, R = 24, cy = 69, top = 7, base = 93, desc = 131, xh = 45;
const bowl = (cx: number) => `<circle cx="${cx}" cy="${cy}" r="${R}"/>`;
const e = (cx: number) => {
  const end = (62 * Math.PI) / 180;
  return `<path d="M${cx - R} ${cy}H${cx + R}A${R} ${R} 0 1 0 ${pt(cx, cy, R, end)}"/>`;
};
const wordLetters = () => {
  const parts: string[] = [];
  parts.push(`<path d="M7 ${top}V${base}"/>`);
  parts.push(e(55));
  parts.push(`<path d="M103 ${xh}V${base}M103 ${cy}A${R} ${R} 0 0 1 151 ${cy}V${base}"/>`);
  parts.push(bowl(199), `<path d="M223 ${top}V${base}"/>`);
  parts.push(`<path d="M247 ${top}V${base}"/>`);
  parts.push(bowl(399), `<path d="M375 ${xh}V${desc}"/>`);
  return parts.join("");
};
const wordRings = () => rings(295, 327, cy, R, W, 3.2);
const WORD_W = 430, WORD_H = 138;

function wordmark(color: string, ringColor = color) {
  return group(color, W, wordLetters()) + ringGroup(ringColor, W, wordRings());
}

// Submark: the same rings on a yellow tile, on a 512 grid.
const TILE = 512, TILE_R = 116;
const markRings = (color: string, w = 42) => ringGroup(color, w, rings(201, 311, 256, 86, w, 10));
const tile = (fill: string) => `<rect width="${TILE}" height="${TILE}" rx="${TILE_R}" fill="${fill}"/>`;

const svg = (vb: string, body: string, title: string, extra = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"${extra} role="img" aria-labelledby="t"><title id="t">${title}</title>${body}</svg>\n`;

const write = (rel: string, content: string) => {
  const p = join(out, rel);
  mkdirSync(join(p, ".."), { recursive: true });
  writeFileSync(p, content);
};

// Primary: tile + wordmark, horizontal. The tile is scaled to the wordmark's ascender-to-descender height.
function primary(word: string, ringColor: string | null, tileFill: string, markColor: string) {
  const s = WORD_H / TILE;
  const gap = 34;
  const w = WORD_H + gap + WORD_W;
  const body =
    `<g transform="scale(${r2(s * 1000) / 1000})">${tile(tileFill)}${markRings(markColor)}</g>` +
    `<g transform="translate(${WORD_H + gap} 0)">${wordmark(word, ringColor ?? word)}</g>`;
  return { w, h: WORD_H, body };
}

function stacked(word: string, tileFill: string, markColor: string) {
  const markSize = 200;
  const gap = 40;
  const w = WORD_W;
  const h = markSize + gap + WORD_H;
  const body =
    `<g transform="translate(${(w - markSize) / 2} 0) scale(${markSize / TILE})">${tile(tileFill)}${markRings(markColor)}</g>` +
    `<g transform="translate(0 ${markSize + gap})">${wordmark(word)}</g>`;
  return { w, h, body };
}

const pad = (x: { w: number; h: number; body: string }, p: number) => ({
  vb: `${-p} ${-p} ${x.w + 2 * p} ${x.h + 2 * p}`,
  body: x.body,
});

// Primary lockup (logo.svg) and variants.
const prim = (word: string, tileFill: string, mark: string) => pad(primary(word, null, tileFill, mark), 8);
const p1 = prim(C.ink, C.yellow, C.ink);
write("logo.svg", svg(p1.vb, p1.body, "LendLoop"));
const p2 = prim(C.cream, C.yellow, C.ink);
write("logo/primary/logo-on-dark.svg", svg(p2.vb, p2.body, "LendLoop"));
const p3 = prim(C.black, C.black, C.white);
write("logo/primary/logo-black.svg", svg(p3.vb, p3.body, "LendLoop"));
const p4 = prim(C.white, C.white, C.black);
write("logo/primary/logo-white.svg", svg(p4.vb, p4.body, "LendLoop"));
write("logo/primary/logo.svg", svg(p1.vb, p1.body, "LendLoop"));

// Secondary: stacked.
for (const [name, word, t, m] of [
  ["logo-stacked.svg", C.ink, C.yellow, C.ink],
  ["logo-stacked-on-dark.svg", C.cream, C.yellow, C.ink],
  ["logo-stacked-black.svg", C.black, C.black, C.white],
  ["logo-stacked-white.svg", C.white, C.white, C.black],
] as const) {
  const s = pad(stacked(word, t, m), 8);
  write(`logo/secondary/${name}`, svg(s.vb, s.body, "LendLoop"));
}

// Simplified: wordmark only.
for (const [name, color] of [
  ["wordmark.svg", C.ink],
  ["wordmark-on-dark.svg", C.cream],
  ["wordmark-black.svg", C.black],
  ["wordmark-white.svg", C.white],
] as const) {
  write(`logo/simplified/${name}`, svg(`-8 -8 ${WORD_W + 16} ${WORD_H + 16}`, wordmark(color), "LendLoop"));
}

// Submark: tile with rings (logo-mark.svg), plus bare rings for one-colour use.
const markTile = tile(C.yellow) + markRings(C.ink);
write("logo-mark.svg", svg(`0 0 ${TILE} ${TILE}`, markTile, "LendLoop"));
write("logo/submark/mark.svg", svg(`0 0 ${TILE} ${TILE}`, markTile, "LendLoop"));
write("logo/submark/mark-black.svg", svg(`0 0 ${TILE} ${TILE}`, tile(C.black) + markRings(C.white), "LendLoop"));
write("logo/submark/mark-white.svg", svg(`0 0 ${TILE} ${TILE}`, tile(C.white) + markRings(C.black), "LendLoop"));
const ringsOnly = (c: string) => svg("90 150 332 212", markRings(c), "LendLoop");
write("logo/submark/rings-ink.svg", ringsOnly(C.ink));
write("logo/submark/rings-black.svg", ringsOnly(C.black));
write("logo/submark/rings-white.svg", ringsOnly(C.white));
write("logo/submark/rings-yellow.svg", ringsOnly(C.yellow));

// App icon: full-bleed tile, rings sized for the home screen.
write("icon-512.svg", svg(`0 0 ${TILE} ${TILE}`, tile(C.yellow) + markRings(C.ink), "LendLoop"));
// Maskable: square, no rounding (the OS applies the mask); rings kept inside the 80% safe zone.
write(
  "favicon/icon-maskable.svg",
  svg(`0 0 ${TILE} ${TILE}`, `<rect width="${TILE}" height="${TILE}" fill="${C.yellow}"/><g transform="translate(51.2 51.2) scale(0.8)">${markRings(C.ink)}</g>`, "LendLoop"),
);

// Favicon: redrawn for 16–32px. Heavier rings, tighter tile, wider weave gap so the crossing survives.
const fav =
  `<rect width="32" height="32" rx="7.5" fill="${C.yellow}"/>` +
  ringGroup(C.ink, 3.2, rings(11.6, 20.4, 16, 6.6, 3.2, 0.8));
write("favicon.svg", svg("0 0 32 32", fav, "LendLoop"));
write("favicon/favicon.svg", svg("0 0 32 32", fav, "LendLoop"));

console.log("logo suite written");
