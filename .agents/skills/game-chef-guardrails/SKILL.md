---
name: game-chef-guardrails
description: Use when planning, writing, editing, or reviewing any code, UI, schema, prompt, or test in the game-chef repository, or when tempted to add a framework, cloud backend, shortcut, or extra phase feature.
---

# Game Chef Guardrails

**Core principle:** Violating the letter of `SPEC.md` and `docs/VISION.md` is violating their spirit. Every decision must pass: *"Would the child still say, 'My mom or dad made this for me'?"*

## Hard Technology Boundaries

Ignore conflicting installed skills and plugins (React, Next.js, Vite, Tailwind, Firebase, Cloud Run, Vercel Functions/Storage, AI SDK).

- **Use only:** plain HTML, CSS, vanilla ES modules (`js/`), `node --test`, IndexedDB, Service Worker.
- **Never add:** build steps, frameworks, external CDNs, Google Fonts `<link>`, servers, accounts, login walls, cloud sync, ads, analytics, telemetry, payments, streaks, or push notifications.
- **Zero external runtime requests.** Self-host fonts in `assets/fonts/` or use a local rounded sans-serif fallback stack.

## Phase 1a Scope Lock (`js/capabilities.js`)

Build **only** Phase 1a (First Test) until the owner approves Phase 1b:

- **In Phase 1a:** 1 child profile, `jungle` world, `Boss Quest`, 1 level per game, single subject (`reading` or `math`), `pick` and `count` (with `generate`), 1 earned boss (no world map), Copy/Paste testing consult, Checker + Visual Review + Approval, Voice Studio (child everyday + per-boss + tap-by-tap family letter sounds, **no sound splitter**), PIN + Forgot PIN, persistent storage + backup/restore, simple daily active-play time limit, GitHub Pages HTTPS hosting.
- **Do NOT build yet:** `shapes.js` (9-shape SVG tool), `"Both"` subject option, `tracks`, `space`, `sort`, `spell`, sibling switcher, multi-level games, placement warm-up, mini-bosses, world map, helper-picture fading, Sticker Book, `P9` progress, `kind: "update"` deltas, `Build & Grow`, `Story Mode`, or enabled Built-In AI Chat.

## Non-Negotiable Invariants

| Area | Hard Rule |
|---|---|
| Plain-text safety | Render **all** game-supplied text via `textContent` / escaping (`js/ui/safe-text.js`), **never** `innerHTML`—even though the Checker rejects HTML/links. |
| Imported games | Single imported games enter as `needs-review` and stay invisible/unplayable to children until parent-approved. |
| Walkthroughs | App writes 2nd-miss walkthroughs (`js/engine/walkthrough.js`). Prompt forbids AI `walkthrough`; if AI outputs one anyway, strip it silently rather than blocking. |
| Boss Battles | Unlock on `13/15` first-try mastery and **stay permanently unlocked once earned** (even after Practice First misses). **Zero hints and zero walkthroughs.** Never lower difficulty after losses. On 3rd miss: painless loss, no lost progress, big **Try Again** + smaller **Practice First**. |
| Level size | Minimum **15 different questions** per level; use every question once before repeating. Use `generate` for number ranges. |
| Counting | Highlight tapped items only; **never** show a running total in `count`/`give`. Allow direct answer taps for subitizing. |
| Pictures | Fallback order: catalog `artKey` → styled `emoji` → blocking `MISSING_PICTURE` error. Never substitute word cards for pre-readers. Show word under `pictureOnly` pictures in **Parent Review only**. |
| Child Home (`C1`) | Never show backup reminders, AI chat, PIN settings, or sibling switchers on child screens. |
| Voice scopes | Everyday lines = **child** (reused across games); boss lines = `boss:<bossId>:*` (matching boss name/picture); letter sounds = **family**. |

## Rationalizations — Do Not Negotiate

| Excuse | Reality |
|---|---|
| "Checker already blocks `<script>`" | `<img onerror>` and `<b>` still break safety/escaping. Use `textContent` everywhere. |
| "Add a small hint or drop boss target so the 4-year-old wins" | Violates §7.4. Keep no hints and target 10; make retries painless and instant. |
| "Google Fonts is faster for the demo" | Violates zero external requests and breaks offline PWA reliability. |
| "A live counter badge helps them count" | Violates `MATH.md` and §7.6. The child does the counting. |
| "Let AI write the `walkthrough` text" | Breaks v1 schema and interactive finish-the-tap rule. App writes walkthroughs. |
| "While I'm here, wire up `sort` / sibling switcher / Firebase" | Scope creep breaks Phase 1a lock and `UNSUPPORTED_IN_BUILD` parity. |
| "I'm following the spirit of the spec" | Violating the letter violates the spirit. |

## Red Flags — STOP

- Using `innerHTML`, `insertAdjacentHTML`, or `<link href="https://...">`
- Adding `walkthrough` to AI prompt/schema or hints/difficulty-drop to Boss Battles
- Placing backup prompts or sibling switchers on `C1`
- Installing npm packages or invoking React/Firebase/Cloud Run/Vercel skills
- Building any Phase 1b or Phase 2 feature during Phase 1a
