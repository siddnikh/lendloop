# LendLoop image prompts

Image-generation credits are 0 right now, so every image below already has an SVG fallback in `assets/illustrations/` (or `assets/og-image.svg`), and the app looks complete without them. When credits are available, generate these with Higgsfield or treg (GPT Image, Gemini Image or Seedream), and swap each in one for one.

## Shared style block

Every prompt below already contains this block and the negatives, so each one can be pasted as-is. They're kept here as the reference for writing new prompts in the same style:

> Flat editorial illustration, monoline ink drawing with even 3px rounded strokes in warm near-black #1B1914, on a plain off-white #FDFDFA background. A single flat shape of marigold yellow #FDCD1D sits behind part of the drawing, slightly offset from the line work, like a screen-printed spot colour. Optional very sparing details in ochre #845500. No shading, no gradients, no texture, no 3D, no drop shadows. Generous empty space, calm and friendly, drawn like a modern picture-book for adults. Objects are simple and recognisable, everyday household tools.

**Negatives** (written into each prompt as an "Avoid:" sentence, because GPT Image and Gemini Image have no separate negative field; on models that have one, paste this list there too): text, letters, numbers, logos, watermarks, signatures, photorealism, 3D render, gradients, purple, magenta, blue, neon, glow, glassmorphism, faces with detailed features, hands with extra fingers, clutter, busy background, isometric tech style.

People, if any, are shown from behind or as simple silhouettes with no facial features. That avoids uncanny faces and keeps the set inclusive.

## Prompts

| # | Asset | Size / aspect | Replaces fallback | Where it's used |
|---|---|---|---|---|
| 1 | Hero | 1600x1200 (4:3) | `illustrations/hero-fallback.svg` | Landing hero, right column |
| 2 | Empty: no tools | 960x720 (4:3) | `illustrations/empty-tools.svg` | Browse, nothing listed |
| 3 | Empty: my listings | 960x720 | `illustrations/empty-listings.svg` | My Listings |
| 4 | Empty: my requests | 960x720 | `illustrations/empty-requests.svg` | My Requests |
| 5 | Empty: incoming | 960x720 | `illustrations/empty-incoming.svg` | Incoming Requests |
| 6 | No results | 960x720 | `illustrations/no-results.svg` | Browse with filters, 404 |
| 7 | Error | 960x720 | `illustrations/error.svg` | Error boundary, failed lists |
| 8 | OG background | 1200x630 (1.91:1) | `og-image.svg` (art only) | Social card; logo and tagline are added in code |

### 1. Hero

Flat editorial illustration, monoline ink drawing with even 3px rounded strokes in warm near-black #1B1914, on a plain off-white #FDFDFA background. A single flat shape of marigold yellow #FDCD1D sits behind part of the drawing, slightly offset from the line work, like a screen-printed spot colour. Optional very sparing details in ochre #845500. No shading, no gradients, no texture, no 3D, no drop shadows. Generous empty space, calm and friendly, drawn like a modern picture-book for adults. Objects are simple and recognisable, everyday household tools. Two small neighbouring houses side by side on a single ground line, simple pitched roofs, one door and two windows each. A dotted looping path arcs from one house's door to the other's and back underneath, forming a loop. Halfway along the upper arc floats a cordless drill. A big marigold circle sits behind the two houses like a low sun. Wide composition with the subject centred and lots of off-white space at the top. Avoid: text, letters, numbers, logos, watermarks, signatures, photorealism, 3D render, gradients, purple, magenta, blue, neon, glow, glassmorphism, faces with detailed features, extra fingers, clutter, busy background, isometric tech style.

### 2. Empty state: no tools yet

Flat editorial illustration, monoline ink drawing with even 3px rounded strokes in warm near-black #1B1914, on a plain off-white #FDFDFA background. A single flat shape of marigold yellow #FDCD1D sits behind part of the drawing, slightly offset from the line work, like a screen-printed spot colour. Optional very sparing details in ochre #845500. No shading, no gradients, no texture, no 3D, no drop shadows. Generous empty space, calm and friendly, drawn like a modern picture-book for adults. Objects are simple and recognisable, everyday household tools. An empty pegboard on a wall with neat rows of holes and two bare metal hooks, nothing hanging on them. A marigold circle is offset behind the top-right corner of the board. A short floor line below. Centred, lots of space around. Avoid: text, letters, numbers, logos, watermarks, signatures, photorealism, 3D render, gradients, purple, magenta, blue, neon, glow, glassmorphism, faces with detailed features, extra fingers, clutter, busy background, isometric tech style.

### 3. Empty state: you haven't listed anything

Flat editorial illustration, monoline ink drawing with even 3px rounded strokes in warm near-black #1B1914, on a plain off-white #FDFDFA background. A single flat shape of marigold yellow #FDCD1D sits behind part of the drawing, slightly offset from the line work, like a screen-printed spot colour. Optional very sparing details in ochre #845500. No shading, no gradients, no texture, no 3D, no drop shadows. Generous empty space, calm and friendly, drawn like a modern picture-book for adults. Objects are simple and recognisable, everyday household tools. A closed metal toolbox with a carry handle and a single latch, sitting alone. A small circle with a plus sign floats near its top-right corner. A marigold rounded rectangle is offset behind the right half of the toolbox. Centred, lots of space around. Avoid: text, letters, numbers, logos, watermarks, signatures, photorealism, 3D render, gradients, purple, magenta, blue, neon, glow, glassmorphism, faces with detailed features, extra fingers, clutter, busy background, isometric tech style.

### 4. Empty state: no requests yet

Flat editorial illustration, monoline ink drawing with even 3px rounded strokes in warm near-black #1B1914, on a plain off-white #FDFDFA background. A single flat shape of marigold yellow #FDCD1D sits behind part of the drawing, slightly offset from the line work, like a screen-printed spot colour. Optional very sparing details in ochre #845500. No shading, no gradients, no texture, no 3D, no drop shadows. Generous empty space, calm and friendly, drawn like a modern picture-book for adults. Objects are simple and recognisable, everyday household tools. A wall calendar page with two binder rings at the top and a grid of small dots for days, none marked. A marigold circle is offset behind the lower-right corner. Centred, lots of space around. Avoid: text, letters, numbers, logos, watermarks, signatures, photorealism, 3D render, gradients, purple, magenta, blue, neon, glow, glassmorphism, faces with detailed features, extra fingers, clutter, busy background, isometric tech style.

### 5. Empty state: no incoming requests

Flat editorial illustration, monoline ink drawing with even 3px rounded strokes in warm near-black #1B1914, on a plain off-white #FDFDFA background. A single flat shape of marigold yellow #FDCD1D sits behind part of the drawing, slightly offset from the line work, like a screen-printed spot colour. Optional very sparing details in ochre #845500. No shading, no gradients, no texture, no 3D, no drop shadows. Generous empty space, calm and friendly, drawn like a modern picture-book for adults. Objects are simple and recognisable, everyday household tools. An empty desk inbox tray seen at a slight angle, clean and tidy. A marigold circle is offset behind its upper-left corner. Centred, lots of space around. Avoid: text, letters, numbers, logos, watermarks, signatures, photorealism, 3D render, gradients, purple, magenta, blue, neon, glow, glassmorphism, faces with detailed features, extra fingers, clutter, busy background, isometric tech style.

### 6. No results

Flat editorial illustration, monoline ink drawing with even 3px rounded strokes in warm near-black #1B1914, on a plain off-white #FDFDFA background. A single flat shape of marigold yellow #FDCD1D sits behind part of the drawing, slightly offset from the line work, like a screen-printed spot colour. Optional very sparing details in ochre #845500. No shading, no gradients, no texture, no 3D, no drop shadows. Generous empty space, calm and friendly, drawn like a modern picture-book for adults. Objects are simple and recognisable, everyday household tools. A magnifying glass held at an angle over a blank luggage-style tag with a string hole. A marigold circle fills part of the lens area, offset. Centred, lots of space around. Avoid: text, letters, numbers, logos, watermarks, signatures, photorealism, 3D render, gradients, purple, magenta, blue, neon, glow, glassmorphism, faces with detailed features, extra fingers, clutter, busy background, isometric tech style.

### 7. Error

Flat editorial illustration, monoline ink drawing with even 3px rounded strokes in warm near-black #1B1914, on a plain off-white #FDFDFA background. A single flat shape of marigold yellow #FDCD1D sits behind part of the drawing, slightly offset from the line work, like a screen-printed spot colour. Optional very sparing details in ochre #845500. No shading, no gradients, no texture, no 3D, no drop shadows. Generous empty space, calm and friendly, drawn like a modern picture-book for adults. Objects are simple and recognisable, everyday household tools. A power plug pulled a short distance out of a wall socket, a cable trailing from each side, with four tiny spark dashes in the gap between them. A marigold circle sits behind the gap. Centred, horizontal composition, lots of space around. Avoid: text, letters, numbers, logos, watermarks, signatures, photorealism, 3D render, gradients, purple, magenta, blue, neon, glow, glassmorphism, faces with detailed features, extra fingers, clutter, busy background, isometric tech style.

### 8. OG background art

Flat editorial illustration, no shading, no gradients, no texture. Full-bleed marigold yellow #FDCD1D background. On the right third only, two large interlocking rings drawn as thick monoline strokes in #1B1914 at 12% opacity, like a watermark, slightly cropped by the right edge. The left two thirds are completely empty flat yellow, reserved for the logo and headline added later. Avoid: text, letters, numbers, logos, watermarks, signatures, photorealism, 3D render, gradients, purple, magenta, blue, neon, glow, glassmorphism, faces with detailed features, extra fingers, clutter, busy background, isometric tech style.

## After generating

1. Export PNG, then convert to WebP or AVIF (Next's `<Image>` handles this) and keep the original in `design/assets/generated/`.
2. Check each image on both the light (`#FDFDFA`) and dark (`#12100D`) backgrounds. On dark, place it on a `bg-card` rounded panel, because the off-white backgrounds won't blend.
3. Keep the SVG fallbacks in the repo. Render the generated image with `width` and `height` set and `alt=""` (the headings carry the meaning), with `priority` for the hero only.
4. For the OG card, composite the logo and tagline over the art in `app/opengraph-image.tsx` with `next/og`, using the outlined logo SVG, so the text stays crisp and editable.
