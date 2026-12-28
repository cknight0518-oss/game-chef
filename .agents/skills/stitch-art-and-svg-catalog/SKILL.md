---
name: stitch-art-and-svg-catalog
description: Use when building world theme packs, Starter Picture Catalog entries, styled emoji sticker backups, Stitch storybook art drop-ins, or programmatic SVG geometry shapes for early math.
---

# Stitch Art & SVG Catalog

**Core principle:** Layouts stay decoupled from final art so Stitch storybook illustrations drop straight in without rewriting CSS or JS—while pre-readers always get a clear picture (or styled emoji backup), never a word card.

## Stitch Option A Sequencing (`SPEC.md` §9.3)

1. **Step 1 — Layouts & frames first:** Build screens with clean illustration-ready frame containers, fixed aspect ratios (`bg` 16:9, `buddy` 1:1, `boss` 1:1, `card` 1:1, `sticker` 1:1, `scenePiece`), and CSS custom properties loaded from `assets/worlds/<world>/theme.json`.
2. **Step 2 — Verify geometry:** Confirm zero-scroll tablet portrait/landscape & phone layouts (see `tablet-zero-scroll-qa`).
3. **Step 3 — Drop in Stitch art:** Export optimized **transparent** WebP/PNG/SVG assets to deterministic, **non-hashed** paths (`assets/worlds/<world>/...`, `assets/catalog.json`, `assets/stickers/...`) with zero layout rewrite, and add every new file to `sw.js` `PRECACHE`.
- **Phase scope:** `jungle` in Phase 1a; `tracks` & `space` in Phase 1b; remaining 7 worlds in Phase 2.

## Picture Fallback Order (`SPEC.md` §5.6)

**Catalog `artKey` → `emoji` in a styled sticker frame → blocking `MISSING_PICTURE` error.**

- **Never substitute a word card for a missing picture.** Pre-readers cannot use word cards; word/number cards are only for reading or numeral items.
- **`pictureOnly: true` decoding items:** Show the word **under the picture in Parent Review (`P8`) only**—hide it (do not render it) during child play (`C5`).
- **Styled emoji frames:** Wrap backup emoji in a rounded pastel sticker frame (`min-width/height: 64px`, `font-size: clamp(2.5rem, 8vw, 4rem)`, `line-height: 1.15` so tall emoji never clip). Use `object-fit: contain` on `<img>` inside fixed square containers (zero CLS).

## World Scene Standards (More Than a Color)

Every world theme (`jungle`, Phase 1b `tracks`/`space`, and Phase 2's 7 worlds) must feel like a real illustrated place:

- **Explicit recognizable scenery:** Include landmarks, vegetation/terrain, sky features, and friendly local creatures or objects—never a washed-out single-color tint.
- **Vivid backdrop layer:** Display `.gc-world-bg` vividly (`opacity >= 0.85`) behind solid `var(--world-surface)` cards so child UI stays crisp and readable.
- **Portrait-safe + landscape wing composition:** Because `.gc-world-bg` uses `object-fit: cover` on a `1600×900` canvas, portrait tablets crop the left and right edges. Place signature landmarks inside **both** the portrait-safe center band (`x = 480..1120`) and the landscape wings (`0..480`, `1120..1600`), while keeping the central card zone calm and uncluttered.

## Programmatic SVG Geometry Shapes (`js/ui/shapes.js` — `MATH.md` Step 7)

Support `{ kind, rotation = 0, scaleX = 1, scaleY = 1, color = '#2f6f4e' }` for:
`triangle`, `square`, `rectangle`, `circle`, `oval`, `pentagon`, `hexagon`, `curved-slice`, `open-shape`.

- **CRITICAL `MATH.md` rule:** A rotated square is still a **square**—**never label a rotated square a "diamond."** Include skinny/tilted triangles and explicit **non-examples** (`curved-slice` pizza slice that is *not* a triangle, `open-shape` with unclosed sides).
- **SVG safety & geometry rules:**
  - Always use `<svg viewBox="0 0 100 100" aria-hidden="true">` with `stroke-width="6"`, `stroke-linejoin="round"`, and **padded base coordinates (`18–82`)** so thick strokes never clip—even at `rotation: 45`!
  - Put `pointer-events="none"` on SVGs/children inside `<button>` tap targets.
  - **Never** hardcode duplicate `<defs>` or `id` attributes across multiple inline SVGs on screen.

```js
const PATHS = {
  square: 'M26 26 H74 V74 H26 Z', // corner radius ~34px from center -> safe at 45° inside 0..100
  rectangle: 'M18 35 H82 V65 H18 Z',
  triangle: 'M50 22 L79 74 H21 Z',
  pentagon: 'M50 20 L78 40 L67 74 H33 L22 40 Z',
  hexagon: 'M50 18 L78 34 V66 L50 82 L22 66 V34 Z',
  'curved-slice': 'M50 20 L77 68 Q50 84 23 68 Z', // non-triangle: curved bottom!
  'open-shape': 'M24 72 L50 24 L76 72',             // non-closed shape!
};

export function resolveVisual(item, catalog) {
  if (item.shape) return { kind: 'shape', shape: item.shape };
  if (item.artKey && catalog[item.artKey]) return { kind: 'image', src: catalog[item.artKey] };
  if (item.emoji) return { kind: 'emoji', emoji: item.emoji };
  return { kind: 'error', code: 'MISSING_PICTURE' }; // never fall back to a word card
}

export function createShapeSvg({ kind, rotation = 0, scaleX = 1, scaleY = 1, color = '#2f6f4e' }) {
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    return n;
  };
  const safeColor = /^#[0-9a-f]{3,8}$/i.test(color) ? color : '#2f6f4e';
  const svg = el('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true', 'pointer-events': 'none' });
  const g = el('g', {
    transform: `translate(50 50) rotate(${rotation}) scale(${scaleX} ${scaleY}) translate(-50 -50)`,
    fill: kind === 'open-shape' ? 'none' : safeColor,
    stroke: '#1f2933', 'stroke-width': 6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
  });
  const shape = kind === 'circle' ? el('circle', { cx: 50, cy: 50, r: 26 })
    : kind === 'oval' ? el('ellipse', { cx: 50, cy: 50, rx: 31, ry: 19 })
    : el('path', { d: PATHS[kind] || PATHS.square });
  g.append(shape); svg.append(g);
  return svg; // append DOM node directly — no innerHTML needed
}
```

## Common Mistakes

- Calling a `45°`-rotated square a `"diamond"` → violates `MATH.md` Step 7.
- Drawing `0..100` coordinates → clips `stroke-width="6"` edges, especially when rotated.
- Falling back to a printed word card when `artKey` is missing → spoils decoding or blocks pre-readers.
- Leaving word labels visible on `C5` for `pictureOnly: true` items.
- Forgetting to add newly dropped Stitch art files to `sw.js` `PRECACHE`.
- Non-transparent PNG backgrounds leaving white boxes on themed worlds.
