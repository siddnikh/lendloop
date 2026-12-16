// Writes design/preview.html: every lockup on light, dark, brand, black and white backgrounds at large
// and tiny sizes, the icon set, illustrations, status badges and palette swatches with contrast ratios.
// Run: bun design/scripts/build-preview.ts, then open design/preview.html.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { oklchToSrgb, toHex } from "./color";
import { categoryIcons, stateIcons } from "./build-icons";
import { dark, light } from "./tokens";

const hex = (v: [number, number, number]) => toHex(oklchToSrgb(v).rgb);
const bgs = [
  ["Paper", hex(light.background), "logo.svg", "logo/secondary/logo-stacked.svg", "logo/simplified/wordmark.svg"],
  ["Dark", hex(dark.background), "logo/primary/logo-on-dark.svg", "logo/secondary/logo-stacked-on-dark.svg", "logo/simplified/wordmark-on-dark.svg"],
  ["Yellow", hex(light.primary), "logo/primary/logo-black.svg", "logo/secondary/logo-stacked-black.svg", "logo/simplified/wordmark-black.svg"],
  ["White, one colour", "#FFFFFF", "logo/primary/logo-black.svg", "logo/secondary/logo-stacked-black.svg", "logo/simplified/wordmark-black.svg"],
  ["Black, one colour", "#000000", "logo/primary/logo-white.svg", "logo/secondary/logo-stacked-white.svg", "logo/simplified/wordmark-white.svg"],
];
const icon = (d: string[], size = 24) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d.map((p) => `<path d="${p}"/>`).join("")}</svg>`;

const roles: [string, string, string, string][] = [
  ["Primary", "Marigold", hex(light.primary), "The mark, primary buttons, selected states. About 15% of any screen."],
  ["Neutral", "Paper", hex(light.background), "Page and card surfaces. About 70%."],
  ["Accent", "Ochre", hex(light.link), "Links, active nav and focus ring in light mode. About 5%."],
  ["Dark", "Ink", hex(light.foreground), "Text, the dark theme and one-colour dark marks. About 10%."],
];
const statuses = ["available", "requested", "on-loan", "overdue", "returned", "declined"] as const;
const badge = (k: (typeof statuses)[number], t: typeof light) =>
  `<span class="badge" style="background:${hex(t[`status-${k}`])};color:${hex(t[`status-${k}-foreground`])}">${icon(stateIcons[k].d, 14)}${stateIcons[k].label}</span>`;

const spotNames = ["power-tools", "hand-tools", "garden", "kitchen", "camping", "cleaning", "appliances", "events", "sports", "other"];
const spot = (n: string, surface: string, ink: string, accentOpacity: number) =>
  `<figure style="color:${ink}"><div style="background:${surface};border-radius:16px;padding:8px;width:144px;height:108px;display:flex;align-items:center;justify-content:center">` +
  readFileSync(join(import.meta.dir, "..", "assets", "illustrations", "category", `${n}.svg`), "utf8")
    .replace(/<svg /, '<svg style="height:100%;width:auto" ')
    .replace(/<g fill="#FDCD1D">/, `<g fill="#FDCD1D" opacity="${accentOpacity}">`) +
  `</div>${n}</figure>`;

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>LendLoop brand preview</title>
<link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
<style>
  :root { color-scheme: light; font-family: -apple-system, "Helvetica Neue", Arial, sans-serif; color: ${hex(light.foreground)}; background: ${hex(light.background)}; -webkit-font-smoothing: antialiased; }
  body { margin: 0; padding: 40px; max-width: 1200px; }
  h1 { font-size: 28px; letter-spacing: -0.02em; margin: 0 0 4px; }
  h2 { font-size: 18px; margin: 48px 0 12px; }
  p { color: ${hex(light["muted-foreground"])}; margin: 0 0 16px; max-width: 70ch; }
  .row { display: grid; grid-template-columns: 140px 1fr 200px 1fr 120px; gap: 24px; align-items: center; padding: 24px; border-radius: 16px; margin-bottom: 12px; }
  .row img { max-width: 100%; height: auto; display: block; }
  .row .tiny { display: flex; gap: 12px; align-items: center; }
  .label { font-size: 13px; font-weight: 600; }
  .swatches { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
  .swatch { border-radius: 16px; padding: 16px; min-height: 120px; display: flex; flex-direction: column; justify-content: flex-end; box-shadow: 0 0 0 1px rgb(0 0 0 / 0.08); }
  .swatch b { font-size: 15px; } .swatch span { font-size: 12px; font-variant-numeric: tabular-nums; }
  .icons { display: flex; flex-wrap: wrap; gap: 12px; }
  .icons figure { margin: 0; width: 96px; text-align: center; font-size: 12px; }
  .icons .tile { width: 48px; height: 48px; border-radius: 12px; background: ${hex(light.accent)}; display: grid; place-items: center; margin: 0 auto 6px; }
  .ills { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
  .ills figure { margin: 0; padding: 16px; border-radius: 16px; box-shadow: 0 0 0 1px rgb(0 0 0 / 0.06); font-size: 12px; }
  .ills.dark figure { background: ${hex(dark.card)}; color: ${hex(dark.foreground)}; }
  .ills img, .ills svg { width: 100%; height: auto; }
  .badges { display: flex; flex-wrap: wrap; gap: 8px; padding: 16px; border-radius: 16px; }
  .badge { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px 4px 8px; border-radius: 999px; font-size: 13px; font-weight: 500; }
  table { border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; }
  td, th { padding: 6px 12px; text-align: left; border-bottom: 1px solid ${hex(light.border)}; }
</style></head>
<body>
<h1>LendLoop brand preview</h1>
<p>Every lockup on every background, at full size and at the smallest sizes it ships at. Generated by design/scripts/build-preview.ts.</p>

<h2>Lockups</h2>
${bgs
  .map(
    ([name, bg, prim, stack, word]) => `<div class="row" style="background:${bg};color:${name.startsWith("Black") || name === "Dark" ? "#F5F3EE" : "#1B1914"};box-shadow:0 0 0 1px rgb(0 0 0 / 0.08)">
  <span class="label">${name}</span>
  <img src="assets/${prim}" alt="Primary lockup on ${name}" width="320" height="73">
  <img src="assets/${stack}" alt="Secondary stacked lockup on ${name}" width="160" height="137">
  <img src="assets/${word}" alt="Simplified wordmark on ${name}" width="240" height="84">
  <div class="tiny">${[16, 32, 48].map((s) => `<img src="assets/${name === "Yellow" ? "logo/submark/mark-black.svg" : s < 48 ? "favicon.svg" : "logo-mark.svg"}" alt="Submark at ${s}px" width="${s}" height="${s}">`).join("")}</div>
</div>`,
  )
  .join("\n")}

<h2>Submark and app icon</h2>
<div class="row" style="grid-template-columns: repeat(6, auto); justify-content: start; box-shadow:0 0 0 1px rgb(0 0 0 / 0.08)">
  <img src="assets/icon-512.svg" alt="App icon" width="120" height="120">
  <img src="assets/favicon/icon-maskable.svg" alt="Maskable icon (OS applies the mask)" width="120" height="120" style="border-radius:60px">
  <img src="assets/logo/submark/mark-black.svg" alt="Submark, black one colour" width="120" height="120">
  <img src="assets/logo/submark/mark-white.svg" alt="Submark, white one colour" width="120" height="120" style="box-shadow:0 0 0 1px rgb(0 0 0 / 0.1);border-radius:27px">
  <img src="assets/logo/submark/rings-ink.svg" alt="Rings only, ink" width="150" height="96">
  <div style="background:#000;padding:12px;border-radius:12px"><img src="assets/logo/submark/rings-yellow.svg" alt="Rings only, yellow on black" width="120" height="77"></div>
</div>

<h2>Colour roles</h2>
<div class="swatches">
${roles
  .map(
    ([role, name, h, use]) =>
      `<div class="swatch" style="background:${h};color:${h === hex(light.foreground) || h === hex(light.link) ? "#FDFDFA" : "#1B1914"}"><b>${role}: ${name}</b><span>${h}</span><span>${use}</span></div>`,
  )
  .join("\n")}
</div>

<h2>Status badges</h2>
<div class="badges" style="background:${hex(light.background)};box-shadow:0 0 0 1px rgb(0 0 0 / 0.08)">${statuses.map((s) => badge(s, light)).join("")}</div>
<div class="badges" style="background:${hex(dark.background)};margin-top:8px">${statuses.map((s) => badge(s, dark)).join("")}</div>

<h2>Category and state icons</h2>
<div class="icons">
${[...Object.entries(categoryIcons), ...Object.entries(stateIcons)].map(([, v]) => `<figure><div class="tile">${icon(v.d)}</div>${v.label}</figure>`).join("\n")}
</div>

<h2>Illustrations (fallbacks for generated art)</h2>
<div class="ills">
${["hero-fallback", "empty-tools", "empty-listings", "empty-requests", "empty-incoming", "no-results", "error"].map((n) => `<figure><img src="assets/illustrations/${n}.svg" alt="" width="240" height="180">${n}</figure>`).join("\n")}
</div>
<p style="margin-top:12px">On dark surfaces the line work follows currentColor when the SVG is inlined (SVGR); as an &lt;img&gt; it stays black, so inline them in the app.</p>

<h2>Category art (inlined, light and dark)</h2>
<div class="ills">
${spotNames.map((n) => spot(n, hex(light.secondary), hex(light.foreground), 1)).join("\n")}
</div>
<div class="ills" style="background:${hex(dark.background)};padding:16px;border-radius:20px;margin-top:12px">
${spotNames.map((n) => spot(n, hex(dark.muted), hex(dark.foreground), 0.9)).join("\n")}
</div>

<h2>Social card</h2>
<img src="assets/og-image.png" alt="Open Graph card" width="600" height="315" style="border-radius:12px;box-shadow:0 0 0 1px rgb(0 0 0 / 0.1)">
</body></html>
`;
writeFileSync(join(import.meta.dir, "..", "preview.html"), html);
console.log("wrote preview.html");
