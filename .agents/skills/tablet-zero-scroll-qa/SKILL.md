---
name: tablet-zero-scroll-qa
description: Use when building, styling, or testing child play screens, tablet portrait or landscape layouts, touch targets, typography, or zero-scroll question viewports in game-chef.
---

# Tablet Zero-Scroll QA

**Core principle:** Young children (ages 3–6) must never scroll mid-question, hunt for tiny buttons, or squint at cramped text. Every active question (`C5`) locks calmly to one viewport across Android tablets and phones.

## Viewport & Zero-Scroll CSS (`C5`)

- Lock the play shell with `height: 100dvh; overflow: hidden;` (never bare `100vh`, which overflows behind Android Chrome's dynamic URL bar).
- Add `overscroll-behavior: none;` to block pull-to-refresh and accidental bounce scrolling.
- Enforce `box-sizing: border-box;` with `padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);` so nav bars and rounded corners never clip controls.
- Put `min-height: 0; min-width: 0;` on **all** CSS Grid and Flex children (`main`, stage, card grids) so images or wrapped prompts never blow out past `100dvh`.
- Avoid rigid pixel spacers/heights; allocate space via `grid-template-rows: auto minmax(0, 1fr) auto;` so short landscape tablets (`1024×600`) keep every choice and button visible.

## Touch Targets & Preschool Ergonomics

- **Minimum `56px × 56px`** on all child controls (`SPEC.md` §9.1 — never 48px). Aim for **`72px+`** on answer choices and letter tiles.
- Keep **`≥ 12–16px` gaps** between tappable choices to prevent accidental double-taps.
- Apply `touch-action: manipulation;` (disables double-tap zoom delay), `user-select: none;`, and `-webkit-touch-callout: none;` (blocks long-press menus).
- Put `pointer-events: none;` on decorative icons/SVGs inside `<button>` so the entire button registers cleanly.
- Never gate instructions or feedback on `:hover`.

## Typography & Zero External Fonts

- Use self-hosted rounded sans-serif files in `assets/fonts/` (or a local rounded system fallback stack)—**never** add a Google Fonts `<link>` or external CDN.
- Confirm distinct preschool letterforms: `a`, `g`, `b`/`d`, `p`/`q`, `I`/`l`/`1`.
- Use bounded `clamp()` sizing (e.g., `clamp(1.125rem, 2.5vmin, 2rem)`) so prompts stay **`≥ 18px`** on phones without overflowing short tablets.
- Keep `line-height: 1.25+` under `overflow: hidden` so ascenders/descenders (`g`, `y`, `d`) never clip, with **`≥ 4.5:1` contrast**.

## Required Viewports & Game Chef QA Gates

| Viewport Class | Test Sizes | Pass Criteria |
|---|---|---|
| Tablet landscape (primary) | `1024×600`, `1280×800` | `scrollHeight <= innerHeight`, `scrollWidth <= innerWidth` |
| Tablet portrait (primary) | `768×1024`, `800×1280` | All controls ≥ `56×56px` inside viewport, zero overlapping boxes |
| Phone portrait (secondary) | `360×640`, `430×932` | Worst-case `count` (**20 items**) fits cleanly with zero scroll |

Also test **mid-question rotation**, Android Chrome **URL bar expanded vs. collapsed**, and **game-chef UI invariants**:
- Inject `<b><img src=x onerror=alert(1)></b>` in question text → renders **literally as plain text**.
- `pictureOnly: true` decoding card → word is **hidden on `C5`** and shown under the picture **in `P8` Parent Review only**.
- `count` screen → tapped items highlight only; **no running total badge**; direct choice tap works.
- No countdown timers anywhere; **no backup prompts or sibling switchers** on `C1`.
- Check `sort`/`spell` in Phase 1b and `order`/`give`/`missing` in Phase 2 when enabled.

## Common Mistakes

- Using `height: 100vh` → clips the bottom footer behind Android Chrome's toolbar.
- Forgetting `min-height: 0` on a flex/grid stage → pushes choices below the fold on `1024×600`.
- Shipping `48px` buttons → fails `SPEC.md` §9.1 (`56px` minimum, `72px+` ideal).
- Loading Google Fonts `<link>` → violates zero external requests and breaks offline mode.
- Testing `count` with only 5 items → breaks when a real level generates 20 items.
