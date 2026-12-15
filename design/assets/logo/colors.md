# LendLoop logo: colours and usage

## Palette (four roles)

| Role | Name | Hex | RGB | Use | Share of a screen |
|---|---|---|---|---|---|
| Primary | Marigold | `#FDCD1D` | 253 205 29 | The tile behind the mark, primary buttons, selected states | ~15% |
| Neutral | Paper | `#FDFDFA` | 253 253 250 | Page and card surfaces | ~70% |
| Accent | Ochre | `#845500` | 132 85 0 | Links, active navigation, focus ring (light mode) | ~5% |
| Dark | Ink | `#1B1914` | 27 25 20 | Wordmark, rings, body text, dark theme base | ~10% |

Contrast: Ink on Marigold 11.65:1, Ink on Paper 17.23:1, Ochre on Paper 6.28:1. Marigold on Paper is 1.48:1, so yellow is never used for text or for the wordmark on light backgrounds; it is always a fill behind ink.

## Lockups

| Lockup | File | Use | Minimum size |
|---|---|---|---|
| Primary (tile + wordmark, horizontal) | `assets/logo.svg`, `logo/primary/*` | App header, landing hero, emails | 96 px wide / 25 mm |
| Secondary (stacked) | `logo/secondary/*` | Sign-in card, splash, square social slots | 64 px wide / 18 mm |
| Simplified (wordmark only) | `logo/simplified/*` | Footer, inline mentions, places the tile would clash | 72 px wide / 20 mm |
| Submark (rings on tile) | `assets/logo-mark.svg`, `logo/submark/*` | Avatar, app icon, favicon, watermark | 16 px (use `favicon.svg`, which is redrawn for small sizes) |

Each lockup has an `-on-dark` (cream wordmark), `-black` and `-white` one-colour version, plus PNG @1x (512), @2x (1024) and @3x (2048) with transparent backgrounds.

## Clear space

Keep clear space equal to the wordmark's x-height (the height of the "o") on every side. For the submark alone, keep a quarter of the tile width.

## Don'ts

- Don't stretch, rotate, outline or add shadows or gradients.
- Don't recolour outside the four roles. On yellow backgrounds, use the black one-colour version (black tile, white rings), or, as on the OG card, an ink tile whose rings knock out to the background yellow.
- Don't put the yellow tile on a yellow background, and don't set the wordmark in yellow on white.
- Don't retype the wordmark in a font. Use the outlined SVG.
