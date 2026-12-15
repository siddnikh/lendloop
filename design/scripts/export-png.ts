// Rasterises the SVG masters: transparent PNG @1x/@2x/@3x for every lockup, the favicon/app-icon set,
// and og-image.png (social crawlers don't accept SVG). Needs `bun install` in this folder (resvg) and
// ImageMagick's `magick` on PATH for favicon.ico. Run: bun design/scripts/export-png.ts
import { Resvg } from "@resvg/resvg-js";
import { $ } from "bun";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const assets = join(import.meta.dir, "..", "assets");
const render = (svgPath: string, outPath: string, width: number, background?: string) =>
  writeFileSync(
    outPath,
    new Resvg(readFileSync(svgPath, "utf8"), { fitTo: { mode: "width", value: width }, background, font: { loadSystemFonts: true } })
      .render()
      .asPng(),
  );

for (const lockup of ["primary", "secondary", "simplified", "submark"]) {
  const dir = join(assets, "logo", lockup);
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".svg"))) {
    const base = join(dir, f.replace(/\.svg$/, ""));
    render(join(dir, f), `${base}.png`, 512);
    render(join(dir, f), `${base}@2x.png`, 1024);
    render(join(dir, f), `${base}@3x.png`, 2048);
  }
}

const fav = join(assets, "favicon");
for (const s of [16, 32, 48]) render(join(assets, "favicon.svg"), join(fav, `favicon-${s}.png`), s);
await $`magick ${join(fav, "favicon-16.png")} ${join(fav, "favicon-32.png")} ${join(fav, "favicon-48.png")} ${join(fav, "favicon.ico")}`;
render(join(assets, "icon-512.svg"), join(fav, "icon-192.png"), 192);
render(join(assets, "icon-512.svg"), join(fav, "icon-512.png"), 512);
render(join(fav, "icon-maskable.svg"), join(fav, "icon-maskable-512.png"), 512);
// iOS rounds the corners itself and shows black behind transparency, so use the square full-bleed art.
render(join(fav, "icon-maskable.svg"), join(fav, "apple-touch-icon.png"), 180);
render(join(assets, "og-image.svg"), join(assets, "og-image.png"), 1200);
console.log("PNG exports written");
