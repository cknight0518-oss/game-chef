# Learning Game Kit (game-chef) — Phase 1a (First Test) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Also follow `AGENTS.md` and load the matching skills in `.agents/skills/` plus `modern-web-guidance`, `test-driven-development`, and `verification-before-completion`.

**Goal:** Build Phase 1a (First Test) of `game-chef`: a zero-build, offline-first tablet PWA where one non-technical parent can set a PIN, copy research-backed AI consultant instructions, paste and visually approve a single-level Jungle Boss Quest (`pick` or `count`) game, record their own voice lines and tap-by-tap letter sounds, and hand the tablet to their child to play with 3-step lessons, `13/15` mastery, an earned boss battle, daily active-play time limits, and JSON backups.

**Architecture:** Static HTML/CSS/vanilla ES modules with strict player-vs-JSON separation: pure, browser-free engine modules under `js/engine/` and `js/ai/` tested via `node --test`, IndexedDB (`game-chef-db`) with `ArrayBuffer` audio storage and `navigator.storage.persist()`, a decoupled `jungle` world + SVG catalog/shape visual layer ready for Stitch art drop-ins in Phase 1b, and a relative-path Service Worker (`sw.js`) for full offline play.

**Tech Stack:** Plain HTML5, modular CSS3 (`100dvh` zero-scroll grid), native ES Modules (`"type": "module"`), Node 22 built-in test runner (`node --test`), IndexedDB, Web Audio API + `MediaRecorder` + Web Speech API, Service Worker + Web App Manifest. Zero npm dependencies and zero build step.

**Spec:** `SPEC.md` (Draft v1.2) and `docs/VISION.md` (north-star test: *"Would the child still say, 'My mom or dad made this for me'?"*).

## Global Constraints

- **Vision test:** Both the child's learning and the parent's joy of making the game matter equally; every feature must pass *"Would the child still say, 'My mom or dad made this for me'?"* (`docs/VISION.md`, `SPEC.md` §0).
- **Zero-build static stack:** Plain HTML, CSS, vanilla ES modules (`js/`), `node --test`, IndexedDB, Service Worker; zero frameworks, zero build tools, zero npm runtime packages, zero backend servers, zero accounts, zero external runtime requests (no CDN scripts, no Google Fonts `<link>`).
- **Phase 1a scope lock (`js/capabilities.js`):** 1 child profile, `jungle` world only, `boss-quest` mode only, 1 phase & 1 level per game, `pick` & `count` (with `generate`) only, 1 earned phase boss (no world map, no mini-bosses), Copy/Paste testing consult (Built-In AI Chat switched off until under-18 terms gate clears), Voice Studio without batch sound splitter, no `sort`/`spell`/`order`/`give`/`missing`, no `tracks`/`space`/other 7 worlds, no sibling switcher, no placement warm-up, no `4/5` helper fading, no `20%` review mix, no `P9` progress dashboard, no `kind: "update"` delta loop, no `C9` Sticker Book, no `Build & Grow`, no `Story Mode`.
- **Plain-text safety everywhere:** Render all game-supplied text strictly with `textContent` / escaping via `js/ui/safe-text.js` — never `innerHTML` or `insertAdjacentHTML` — across `P7`, `P8`, and all child screens (`SPEC.md` §5.1, §8.1).
- **No mock child game up front:** First-time launch flows Welcome → 4-digit PIN (+ optional recovery question) → Create Child Profile → `P1. Parent Studio Home` (`SPEC.md` §2 Flow A, §3.1).
- **Level sizing & deduplication:** Minimum `15` unique questions per level (prompt asks AI for `~18`); two questions are identical if they share normalized prompt, right answer, and choice set; `count` `generate` requires `(to - from + 1) * artKeys.length >= 15` (`SPEC.md` §5.4, §8.1).
- **Pictures & shapes:** Fallback order is catalog `artKey` → `emoji` in a styled pastel sticker frame → blocking `MISSING_PICTURE` error; never fall back to word cards for pre-readers; `pictureOnly: true` hides the word on `C5` and shows it under the picture in `P8` Parent Review only; never call a rotated square a `"diamond"` (`SPEC.md` §5.6, `MATH.md`).
- **Walkthroughs & Boss Battle exception:** App writes 2nd-miss walkthroughs for lessons & practice only (`js/engine/walkthrough.js`); AI never outputs a `walkthrough` field. Boss battles unlock at `13/15` first-try mastery, require `10` right (`3` hearts), have **zero hints and zero walkthroughs**, never lower difficulty after losses, never pollute `13/15`, and end on 3rd miss with a painless silly loss + big **Try Again** and smaller **Practice First** (`SPEC.md` §7.3–§7.4).
- **Counting & touch ergonomics:** Highlight tapped items only with **no running total** on screen; allow direct choice taps (subitizing); choices max `2–3` in random order; zero countdown timers; `C5` locked to `height: 100dvh; overflow: hidden; overscroll-behavior: none;` with `>= 56px × 56px` controls (`>= 72px` choices) and `>= 12–16px` gaps (`SPEC.md` §7.6, §9.1).
- **Audio & IndexedDB Safari safety:** Store voice clips in IDB as `{ data: ArrayBuffer, mimeType, durationMs }` (not raw `Blob`, per `browser-audio-and-phonics` & `offline-pwa-and-indexeddb`); record `audio/mp4`-first with `recorder.start()` (no timeslice), 12 s cap, `<150 ms` reject, stop mic tracks in `onstop`/`onerror`; play precached audio via `fetch()` + shared `AudioContext.decodeAudioData()` (never `<audio src>`).
- **Voice scopes & offline phonemes:** Everyday lines (`greeting`, `cheer:0..2`, `encourage`, `goodbye`) = `child` scope (reused across games, playback order `game override → child everyday → app voice`); boss lines = `boss:<bossId>:intro | win | kindLoss` (`win` = child wins) with `scriptHash` staleness; letter sounds = `family` (`phoneme:<key>`) → shipped `assets/audio/phonemes/<key>.mp3` (never live device TTS for single letters; mandatory human listening check on all 26 clips before sharing).
- **Storage, backups & imports:** Call `navigator.storage.persist()` only after saving the first game or recording; show quiet **Back up now** card strictly on `P1` (never pop-ups, never on `C1`); full backups include voice clips ON by default (warn `> 5 MB`); single imported games enter as `needs-review` without clearing stores and remain hidden/unplayable to children until approved.
- **Active-play timer:** Default `30` min/day + `+10` min behind PIN; counts only on active child screens (`C3–C8`, including `Parent Reads`) while tab visible and idle `< 90 s`; never counts on `C1`/`C2`/`C9`/`C10`/`P1–P10`; soft-stops after finishing the current question (`SPEC.md` §10.1).

## Review Focus

1. **Chatty / malformed AI output from ChatGPT, Claude, or Gemini** (surrounding prose around fenced ```` ```json ````, Gemini escaped `\_`, smart quotes, or truncated JSON) → `extractJsonFromText` extracts cleanly from prose and returns a plain-English `INVALID_JSON` error without throwing uncaught exceptions (**Task 4**, `test/checker.test.js`).
2. **Duplicate-disguised questions or undersized `generate` pools** (15 items containing 2 identical questions with reordered choices, or `generate: { from: 1, to: 5, artKeys: ['apple', 'egg'] }` yielding only 10 unique items) → `checkGame` catches order-independent duplicates and blocks with `TOO_FEW_ITEMS` (**Task 4**, `test/checker.test.js`).
3. **Rapid child double-taps, re-tapping Repeat mid-speech, and repeated `[sound:x]` parsing** → `parsePrompt` uses a fresh regex per call (no alternating-token skip), `playPrompt` cancels stale generations cleanly without Chrome `cancel→speak` drops, and engine state transitions remain pure and idempotent (**Task 6**, `test/mastery.test.js` & **Task 9**, `test/audio.test.js`).
4. **Cross-device backup restore & single-game sharing** (Android `webm/opus` imported onto a browser that cannot decode it, or importing a single game onto a tablet with existing games/voices) → single-game import never clears stores and forces `needs-review`; full backup requires explicit confirmation to keep approvals; undecodable clips warn plainly and fall back to app voice (**Task 8**, `test/backup.test.js`).
5. **Worst-case tablet/phone viewport geometry & hostile HTML in game strings** (`20`-item `count` question on `1024×600` landscape tablet & `360×640` phone, and `<b><img src=x onerror=alert(1)></b>` in prompt/hint/why/boss lines) → zero scroll (`scrollHeight <= innerHeight`, `scrollWidth <= innerWidth`), all touch targets `>= 56px`, `pictureOnly` word hidden on `C5` & shown on `P8`, and HTML rendered strictly as literal plain text (**Task 1**, `test/safe-text.test.js` & **Task 12**, viewport QA).

---

## File Structure (Phase 1a Only)

```text
game-chef/
├── index.html                        # App shell & relative module entrypoint
├── manifest.webmanifest              # Relative ./ PWA manifest (standalone, orientation: any)
├── sw.js                             # Versioned offline cache (game-chef-v1) & controlled update
├── css/
│   ├── tokens.css                    # Spacing, >=56px targets, local font stack, world CSS vars
│   ├── app.css                       # Shared frames & Parent Studio (P1–P4, P6–P8, P10)
│   └── play.css                      # Locked 100dvh zero-scroll child play layout (C1–C2, C4–C6, C10)
├── js/
│   ├── main.js                       # Bootstrap, routing, SW update banner, timer & audio wiring
│   ├── capabilities.js               # Frozen Phase 1a feature flags + full v1 schema enums
│   ├── db.js                         # game-chef-db (6 stores, ArrayBuffer clips, storage.persist)
│   ├── engine/
│   │   ├── generator.js              # Deterministic count `generate` expander (stable IDs)
│   │   ├── checker.js                # JSON extractor, validator, math/picture/HTML checks, hash
│   │   ├── mastery.js                # 13/15 window, no-repeat deck, earned boss battle state
│   │   ├── walkthrough.js            # App-written 2nd-miss walkthrough steps (pick, count)
│   │   ├── timer.js                  # Active-play daily timer, 90s idle pause, +10m bonus
│   │   ├── pin.js                    # PIN hashing/verify & kid-proof Forgot PIN math/recovery
│   │   └── backup.js                 # Pure chunked data-URI codec, export, import & approval gate
│   ├── ai/
│   │   ├── privacy.js                # Whole-word [the child] nickname & scrubWords scrubber
│   │   └── prompt-builder.js         # Top/bottom availability block + guide + cheat sheets + schema
│   ├── audio/
│   │   ├── voice-studio.js           # Scoped clip resolution, scriptHash, MediaRecorder capture
│   │   └── player.js                 # [sound:x] / /x/ parser, AudioContext + TTS hybrid playback
│   └── ui/
│       ├── safe-text.js              # textContent / HTML escaping & {name} replacement
│       ├── shapes.js                 # Visual fallback resolver + DOM-safe SVG geometry shapes
│       ├── parent/                   # setup.js, pin-gate.js, home.js, create.js, review.js,
│       │                             # voice-studio-ui.js, settings.js
│       └── child/                    # home.js, hub.js, lesson.js, play.js, pick-stage.js,
│                                     # count-stage.js, boss.js, times-up.js
├── assets/
│   ├── catalog.json                  # ~36 curated Starter Picture Catalog entries
│   ├── catalog/*.svg                 # Local transparent SVG pictures
│   ├── icons/                        # icon-192.svg, icon-512.svg
│   ├── audio/phonemes/a.mp3..z.mp3   # 26 offline pure-phoneme MP3 clips
│   └── worlds/jungle/                # theme.json, bg.svg, buddy.svg, boss-dino.svg
└── test/                             # node --test suites + test/fixtures/ sample JSON games
```

*(Intentionally omitted until Phase 1b/2: `merge.js`, `provider.js`, `gemini-adapter.js`, `phoneme-splicer.js`, `tracks`/`space`/other 7 worlds, `stickers/`, `P5`, `P9`, `C3`, `C7`, `C8`, `C9`.)*

---

### Task 1: Phase 1a Capabilities, Plain-Text Safety & Programmatic SVG Shapes

**Skills to load:** `game-chef-guardrails`, `test-driven-development`, `stitch-art-and-svg-catalog`

**Files:**
- Create: `js/capabilities.js`
- Create: `js/ui/safe-text.js`
- Create: `js/ui/shapes.js`
- Test: `test/safe-text.test.js`
- Test: `test/shapes.test.js`

**Interfaces:**
- Consumes: none.
- Produces:
  - `js/capabilities.js`:
    - `ALL_V1_ENUMS`: frozen `{ subjects: ['reading', 'math', 'both'], modes: ['boss-quest', 'build-grow', 'story-mode'], scenes: ['garden', 'rocket', 'treehouse', 'aquarium'], storyStyles: ['storybook', 'adventure', 'bedtime'], worlds: ['meadow', 'ocean', 'space', 'city', 'snow', 'jungle', 'farm', 'castle', 'tracks', 'night'], levelTypes: ['pick', 'sort', 'order', 'spell', 'count', 'give', 'missing'] }`
    - `CAPABILITIES`: frozen `{ phase: '1a', maxProfiles: 1, modes: ['boss-quest'], worlds: ['jungle'], levelTypes: ['pick', 'count'], generateTypes: ['count'], maxPhasesPerGame: 1, maxLevelsPerGame: 1, minItemsPerLevel: 15, targetItemsForAi: 18, miniBossesEnabled: false, worldMapEnabled: false, placementWarmupEnabled: false, helperFadingEnabled: false, reviewMixEnabled: false, stickerBookEnabled: false, progressDashboardEnabled: false, deltaUpdatesEnabled: false, builtInAiChatEnabled: false, soundSplitterEnabled: false }`
  - `js/ui/safe-text.js`:
    - `escapeHtml(value: unknown) -> string`
    - `setSafeText(el: { textContent: string }, value: unknown) -> typeof el`
    - `createSafeEl(doc: Document, tag: string, opts?: { className?: string, text?: unknown, attrs?: Record<string, string> }) -> Element`
    - `resolveNickname(template: string, nickname?: string) -> string`
  - `js/ui/shapes.js`:
    - `SHAPE_KINDS`: `['triangle', 'square', 'rectangle', 'circle', 'oval', 'pentagon', 'hexagon', 'curved-slice', 'open-shape']`
    - `resolveVisual(item: { shape?: object, artKey?: string, emoji?: string }, catalog: Record<string, string | { src: string }>) -> { kind: 'shape', shape: object } | { kind: 'image', src: string } | { kind: 'emoji', emoji: string } | { kind: 'error', code: 'MISSING_PICTURE' }`
    - `createShapeSvg(shape: { kind: string, rotation?: number, scaleX?: number, scaleY?: number, color?: string }, doc?: Document) -> SVGSVGElement`

- [ ] **Step 1: Write failing tests in `test/safe-text.test.js` and `test/shapes.test.js`**
  - `safe-text.test.js`:
    - Assert `CAPABILITIES.phase === '1a'`, `CAPABILITIES.worlds` is `['jungle']`, `CAPABILITIES.levelTypes` is `['pick', 'count']`, `CAPABILITIES.maxLevelsPerGame === 1`, `CAPABILITIES.minItemsPerLevel === 15`, `Object.isFrozen(CAPABILITIES)` is `true`, and `ALL_V1_ENUMS.worlds.length === 10` & `ALL_V1_ENUMS.levelTypes.length === 7`.
    - Assert `escapeHtml('<b><img src=x onerror=alert(1)></b> & "hi"')` escapes `<`, `>`, `&`, `"`, `'`.
    - Assert `setSafeText(mockEl, '<b><img src=x onerror=alert(1)></b>')` sets `mockEl.textContent` verbatim and never touches `innerHTML` (throw if `innerHTML` setter is invoked on mock).
    - Assert `createSafeEl` sets `className`, `attrs`, and literal `textContent`.
    - Assert `resolveNickname('Hi {name}! Go {NAME}!', 'Sam') === 'Hi Sam! Go Sam!'` and falls back to `'friend'` when `nickname` is empty/whitespace.
  - `shapes.test.js`:
    - Assert `resolveVisual` priority order: `shape` beats `artKey` beats `emoji`.
    - Assert `resolveVisual({ artKey: 'sun' }, { sun: { src: 'assets/catalog/sun.svg' } })` returns `{ kind: 'image', src: 'assets/catalog/sun.svg' }` AND works when catalog value is a plain string path.
    - Assert `resolveVisual({ artKey: 'missing', emoji: '🦭' }, {})` returns `{ kind: 'emoji', emoji: '🦭' }`.
    - Assert `resolveVisual({ label: 'sun', artKey: 'missing' }, {})` returns `{ kind: 'error', code: 'MISSING_PICTURE' }` (never falls back to word card).
    - Assert `createShapeSvg` (with lightweight fake `createElementNS` doc) renders all 9 `SHAPE_KINDS` with `viewBox="0 0 100 100"`, `aria-hidden="true"`, `pointer-events="none"`, `stroke-width="6"`, `stroke-linejoin="round"`, padded coordinates staying inside `18..82`, rejects unsafe colors like `'url(#x)'` back to `'#2f6f4e'`, sets `fill="none"` on `'open-shape'`, keeps `rotation: 45` on `'square'` without renaming to `'diamond'`, and emits zero duplicate `id` or `<defs>` attributes.
- [ ] **Step 2: Run tests to verify they fail**
  - Run: `node --test test/safe-text.test.js test/shapes.test.js`
  - Expected: FAIL (`ERR_MODULE_NOT_FOUND` for `js/capabilities.js`, `js/ui/safe-text.js`, `js/ui/shapes.js`).
- [ ] **Step 3: Implement `js/capabilities.js`, `js/ui/safe-text.js`, and `js/ui/shapes.js`**
  - Freeze `ALL_V1_ENUMS`, `CAPABILITIES`, and nested arrays with `Object.freeze`.
  - `createSafeEl` must never use `innerHTML`; skip `on*` attribute keys defensively.
  - Use `createElementNS('http://www.w3.org/2000/svg', ...)` and hex allowlist `/^#[0-9a-f]{3,8}$/i` in `createShapeSvg`.
- [ ] **Step 4: Run tests to verify they pass**
  - Run: `node --test test/safe-text.test.js test/shapes.test.js`
  - Expected: PASS (all assertions green).
- [ ] **Step 5: Commit**
  - Run: `git add js/capabilities.js js/ui/safe-text.js js/ui/shapes.js test/safe-text.test.js test/shapes.test.js && git commit -m "feat: add Phase 1a capabilities, safe text helpers, and SVG shapes"`

---

### Task 2: Starter Picture Catalog & Jungle World Theme Pack

**Skills to load:** `game-chef-guardrails`, `stitch-art-and-svg-catalog`

**Files:**
- Create: `assets/catalog.json`
- Create: `assets/catalog/*.svg` (~36 curated local SVGs)
- Create: `assets/worlds/jungle/theme.json`
- Create: `assets/worlds/jungle/bg.svg`
- Create: `assets/worlds/jungle/buddy.svg`
- Create: `assets/worlds/jungle/boss-dino.svg`
- Test: `test/catalog.test.js`

**Interfaces:**
- Consumes: none (file assets + JSON contracts read by Tasks 4, 5, 10, 11, 12).
- Produces:
  - `assets/catalog.json`: `{ version: 1, items: { [artKey]: { id: string, label: string, emoji: string, src: string, categories: string[] } } }` covering ~36 keys:
    - First-sound continuous starters (`s`, `m`, `f`): `sun`, `snake`, `sock`, `soap`, `star`, `seal`, `moon`, `mug`, `mouse`, `map`, `milk`, `mat`, `fish`, `fan`, `frog`, `flower`, `fork`, `feather`
    - Core CVC pairs: `bug`, `bus`, `rug`, `cat`, `hat`, `pig`, `dog`
    - Countable items: `egg`, `leaf`, `apple`, `berry`, `rock`, `acorn`
    - Jungle/favorite items: `dino`, `trex`, `triceratops`, `volcano`, `fern`, `banana`, `truck`
  - `assets/worlds/jungle/theme.json`: `{ id: 'jungle', name: 'Dinosaurs & Jungle', phase: '1a', tokens: { '--world-bg': ..., '--world-surface': ..., '--world-accent': ..., '--world-ink': ..., '--world-sun': ... }, slots: { bg: 'assets/worlds/jungle/bg.svg', buddy: 'assets/worlds/jungle/buddy.svg', bossDefault: 'assets/worlds/jungle/boss-dino.svg' } }`

- [ ] **Step 1: Write failing test in `test/catalog.test.js`**
  - Assert `assets/catalog.json` parses, `version === 1`, has `>= 30` entries, every entry has `id === key`, non-empty `label`, `emoji`, relative `src` starting with `assets/catalog/`, and `categories` array.
  - Assert every `src` file exists on disk, starts with `<svg` and includes `viewBox=`, contains zero `http://`, `https://`, `<script`, or `onload=`/`onerror=` attributes.
  - Assert `assets/worlds/jungle/theme.json` has `id === 'jungle'`, `tokens` object, and all 3 `slots` paths exist on disk as clean local SVGs with `viewBox`.
- [ ] **Step 2: Run test to verify it fails**
  - Run: `node --test test/catalog.test.js`
  - Expected: FAIL (`ENOENT` on `assets/catalog.json`).
- [ ] **Step 3: Create `assets/catalog.json`, the curated `assets/catalog/*.svg` illustrations, and `assets/worlds/jungle/{theme.json,bg.svg,buddy.svg,boss-dino.svg}`**
  - Style SVGs as warm, friendly storybook placeholders (ferns, sunny volcano amber, rounded silhouettes, transparent backgrounds on cards/buddy/boss so Stitch WebP/PNG drop-ins swap directly onto the same paths in Phase 1b).
  - Include distinct non-scary silhouettes (`boss-dino.svg` smiling goofy dino with socks/wobbly posture).
- [ ] **Step 4: Run test to verify it passes**
  - Run: `node --test test/catalog.test.js`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - Run: `git add assets/catalog.json assets/catalog assets/worlds/jungle test/catalog.test.js && git commit -m "feat: add starter picture catalog and jungle world theme pack"`

---

### Task 3: Deterministic Number-Question Generator (`generate` for `count`)

**Skills to load:** `game-chef-guardrails`, `test-driven-development`

**Files:**
- Create: `js/engine/generator.js`
- Test: `test/generator.test.js`

**Interfaces:**
- Consumes: `level` object shape from `SPEC.md` §5.4 (`{ id, type, generate?, items? }`) and optional `catalog` map (for backup `emoji` lookup).
- Produces:
  - `countGeneratedQuestions(generate: { from: number, to: number, artKeys?: string[] } | null | undefined) -> number`
  - `expandGeneratedItems(level: object, catalog?: Record<string, { emoji?: string, label?: string }>) -> Array<object>`
  - `getEffectiveLevelItems(level: object, catalog?: Record<string, { emoji?: string, label?: string }>) -> Array<object>`

- [ ] **Step 1: Write failing test in `test/generator.test.js`**
  - Assert `countGeneratedQuestions({ from: 3, to: 10, artKeys: ['egg', 'leaf'] }) === 16`.
  - Assert `countGeneratedQuestions({ from: 1, to: 5, artKeys: ['apple'] }) === 5` and returns `0` for invalid ranges (`from < 1`, `to > 20`, `from > to`, empty `artKeys`).
  - Assert `expandGeneratedItems` on `{ id: 'lvl-1', type: 'count', generate: { from: 3, to: 10, artKeys: ['egg', 'leaf'] } }` returns `16` items with deterministic IDs including `'gen-count-egg-7'` and `'gen-count-leaf-3'`.
  - Assert each generated item has `speak`, `hint`, `why`, zero `walkthrough` property, `data.artKey`, `data.targetCount`, `data.layout` (`<= 5` → `'scattered'`, `6..10` → `'line'`, `> 10` → `'grid'`), and `data.choices` containing `3` unique integers inside `1..20` including `targetCount`.
  - Assert edge clamping: `targetCount = 1` → sorted choices `[1, 2, 3]`; `targetCount = 20` → sorted choices `[18, 19, 20]`; `targetCount = 5` → `[4, 5, 6]` (both sides of answer).
  - Assert `getEffectiveLevelItems` returns explicit `level.items` untouched when `level.generate` is absent.
- [ ] **Step 2: Run test to verify it fails**
  - Run: `node --test test/generator.test.js`
  - Expected: FAIL (`ERR_MODULE_NOT_FOUND` for `js/engine/generator.js`).
- [ ] **Step 3: Implement `js/engine/generator.js`**
  - Keep deterministic iteration order (`artKeys` outer or inner consistently; deterministic IDs `gen-${level.type}-${artKey}-${n}`).
  - Reject/return `[]` for unsupported `generate` types outside `'count'` in Phase 1a (leaving clean extension switch for Phase 2 `'give'`/`'missing'`).
- [ ] **Step 4: Run test to verify it passes**
  - Run: `node --test test/generator.test.js`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - Run: `git add js/engine/generator.js test/generator.test.js && git commit -m "feat: add deterministic count question generator"`

---

### Task 4: Pure Game Checker, JSON Extractor & Fix-Message Formatter

**Skills to load:** `game-chef-guardrails`, `test-driven-development`, `ai-prompt-reliability-qa`

**Files:**
- Create: `js/engine/checker.js`
- Test: `test/checker.test.js`

**Interfaces:**
- Consumes: `ALL_V1_ENUMS`, `CAPABILITIES` from `js/capabilities.js`; `countGeneratedQuestions`, `expandGeneratedItems` from `js/engine/generator.js`; `resolveVisual`, `SHAPE_KINDS` from `js/ui/shapes.js`.
- Produces:
  - `extractJsonFromText(rawText: string) -> { ok: true, data: object } | { ok: false, error: { code: 'INVALID_JSON', path: '$', message: string } }`
  - `checkGame(input: string | object, opts?: { capabilities?: object, catalog?: Record<string, any> }) -> { ok: boolean, game: object | null, errors: Array<{ code: string, path: string, message: string }>, warnings: Array<{ code: string, path: string, message: string }> }`
  - `formatFixMessage(errors: Array<{ code: string, path: string, message: string }>, warnings?: Array<{ code: string, path: string, message: string }>) -> string`
  - `computeContentHash(gameJson: object) -> string` (deterministic pure-JS FNV-1a / SHA-like hex hash so it runs synchronously in both Node and browser without subtle async dependencies)

- [ ] **Step 1: Write failing tests in `test/checker.test.js`**
  - Valid Phase 1a `pick` game (15 unique items) and valid `count` game (`generate: { from: 3, to: 10, artKeys: ['egg', 'leaf'] }`) both return `ok: true, errors: []`.
  - **Review Focus #1:** `extractJsonFromText` extracts clean JSON from surrounding prose with ```` ```json ```` fence; handles smart quotes, trailing commas, `//` comments, Gemini escaped `\_`, and truncated JSON by returning `{ ok: false, error: { code: 'INVALID_JSON', ... } }` without throwing.
  - `MISSING_REQUIRED`: missing `schemaVersion`, `id`, `title`, `mode`, `world`, `phases`, `levels`, `speak`, `hint`, `why`, `lesson`, or AI-supplied `walkthrough` field anywhere in item/level.
  - `BAD_ENUM`: unknown `mode`, `world` (`'volcano'`), `subject`, `scene`, `storyStyle`, or `level.type`.
  - `UNSUPPORTED_IN_BUILD`: valid v1 features outside Phase 1a (`story-mode`, `build-grow`, `tracks`, `space`, `sort`, `spell`, 2 levels in a phase, `miniBoss`) return `UNSUPPORTED_IN_BUILD` (not `BAD_ENUM`).
  - `MISSING_PICTURE`: `pick` choice with unknown `artKey` and no `shape`/`emoji` blocks with `MISSING_PICTURE`; choice with backup `emoji` passes; choice with valid `shape` passes; word-only choice (e.g., `label: 'said'` with `pictureOnly` absent) passes.
  - `DUPLICATE_ID` (phase, level, item, choice), `DUPLICATE_CHOICES` (`[4, 4, 5]`), `WRONG_CHOICE_COUNT` (`pick`/`missing` not 2–3; `sort` not 2–3 bins; `order` not 3–5 cards).
  - `UNSAFE_CONTENT`: `<script>`, `<img onerror=alert(1)>`, `<b>hi</b>`, `https://example.com`, `javascript:void(0)` in any game text field.
  - `BAD_MATH`: arithmetic `pick` missing `mathCheck`; wrong `mathCheck` (`3 + 1 !== 5`); simple `+`/`-` expression mismatch detected in `speak`/`promptDisplay`; `count` `targetCount` `< 1` or `> 20` or missing from `choices`.
  - **Review Focus #2:** `TOO_FEW_ITEMS`: level with 14 unique items fails; 15 unique passes; 15 items where 2 share normalized `speak` + right answer + choice set regardless of choice order fails as 14 unique; `generate: { from: 1, to: 5, artKeys: ['apple', 'egg'] }` (10 items) fails; boss `targetRight` `< 1` or `> 20` fails.
  - Warnings (non-blocking, `ok` remains `true`):
    - `POSSIBLE_SPOILER`: `speak` contains exact answer word/number without `answerSpoken: true`; suppressed when `answerSpoken: true`; **never** fires on `spell` for targetWord; **always** fires when `hint` reveals the answer.
    - `BOSS_NAME_MISMATCH`: boss line mentions another boss's name in the game.
    - `MISSING_TIP`: level has empty/missing `tip`.
  - `formatFixMessage` returns a single plain-English copy-ready message listing every blocking error clearly.
  - `computeContentHash` returns identical hex for equal objects with different key order, and different hex when any question string changes.
- [ ] **Step 2: Run test to verify it fails**
  - Run: `node --test test/checker.test.js`
  - Expected: FAIL (`ERR_MODULE_NOT_FOUND` for `js/engine/checker.js`).
- [ ] **Step 3: Implement `js/engine/checker.js`**
  - Extract first fenced ```` ```json ```` (or ```` ``` ````) block; normalize nothing silently that masks broken syntax — return clean plain-English `INVALID_JSON`.
  - Note for `MISSING_PICTURE`: only require a picture when `pictureOnly === true` or when a choice declares an `artKey` or `shape` or `emoji` (pure numeral choices in `count` or printed-word choices when `pictureOnly` is false are allowed, per `SPEC.md` §5.6).
  - Run `checkGame` against full v1 schema first, then apply `capabilities` restrictions emitting `UNSUPPORTED_IN_BUILD`.
- [ ] **Step 4: Run test to verify it passes**
  - Run: `node --test test/checker.test.js`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - Run: `git add js/engine/checker.js test/checker.test.js && git commit -m "feat: add pure game checker, JSON extractor, and fix formatter"`

---

### Task 5: Privacy Name Scrubber & Copy/Paste Consultant Prompt Builder

**Skills to load:** `game-chef-guardrails`, `test-driven-development`, `ai-prompt-reliability-qa`

**Files:**
- Create: `js/ai/privacy.js`
- Create: `js/ai/prompt-builder.js`
- Test: `test/privacy.test.js`
- Test: `test/prompt-builder.test.js`

**Interfaces:**
- Consumes: `CAPABILITIES` from `js/capabilities.js`; `SHAPE_KINDS` from `js/ui/shapes.js`; repo docs (`docs/AI_CONSULTANT_GUIDE.md`, `docs/cheatsheets/GENERAL.md`, `READING.md`, `MATH.md`) passed in as strings (so Node tests read them from disk and the browser fetches them locally offline from `sw.js`).
- Produces:
  - `js/ai/privacy.js`:
    - `scrubChildNames(text: string, opts?: { nickname?: string, scrubWords?: string[], extraScrubWords?: string[] }) -> string`
  - `js/ai/prompt-builder.js`:
    - `buildConsultantPrompt({ subject, capabilities, docs, catalog }) -> string`
    - `buildReplacementPrompt({ levelTitle, currentCount, minCount, skillTag }) -> string`

- [ ] **Step 1: Write failing tests in `test/privacy.test.js` and `test/prompt-builder.test.js`**
  - `privacy.test.js`:
    - Replaces `"Sam"`, `"sam"`, `"SAM"` → `"[the child]"` with whole-word boundaries.
    - Preserves possessives (`"Sam's truck"` → `"[the child]'s truck"`) and punctuation (`"Hi, Sam!"` → `"Hi, [the child]!"`).
    - Does NOT mangle `"sample"`, `"same"`, or `"balsam"`.
    - Handles regex-special characters in nicknames, multi-word names (longest-first replacement), and merges both `scrubWords` and `extraScrubWords` (spec §4.4 vs §5.8 alias parity).
  - `prompt-builder.test.js`:
    - Load real `docs/AI_CONSULTANT_GUIDE.md` and `docs/cheatsheets/{GENERAL,READING,MATH}.md` + `assets/catalog.json` in the test.
    - Assert Phase 1a Build Availability Block (`Boss Quest`, `jungle`, `pick`, `count`, `one level per game`) appears **near the start (first 15%) AND near the end (last 15%)** of the prompt.
    - Subject `'reading'` includes `GENERAL.md` + `READING.md` and excludes `MATH.md` content.
    - Subject `'math'` includes `GENERAL.md` + `MATH.md` and excludes `READING.md` content.
    - Subject `'both'` includes all three cheat sheets.
    - Never references `'MAKE_A_GAME.md'`; references `'the schema section below'`.
    - Includes Starter Picture Catalog `artKey` list, backup `emoji` rule, `SHAPE_KINDS`, `~18` target / `>= 15` unique rule, `(to - from + 1) * artKeys.length >= 15` `generate` rule, `[sound:s]` tag rule (forbidding raw `/s/` and `"Sss-un!"`), explicit rule **never** to output a `walkthrough` field, `answerSpoken`, `mathCheck`, boss-name line consistency, `{name}` JSON-only rule (never shown to parents in conversation), and no-JSON-until-Step-2-OK gating.
    - `buildReplacementPrompt({ levelTitle: 'First Sounds', currentCount: 14, minCount: 15, skillTag: 'reading.first-sound' })` asks clearly for at least `1` replacement question (suggesting `3` spares) in plain JSON matching the level skill.
- [ ] **Step 2: Run tests to verify they fail**
  - Run: `node --test test/privacy.test.js test/prompt-builder.test.js`
  - Expected: FAIL (`ERR_MODULE_NOT_FOUND`).
- [ ] **Step 3: Implement `js/ai/privacy.js` and `js/ai/prompt-builder.js`**
  - Escape regex metacharacters and sort scrub terms longest-first before applying whole-word boundary matching (`(?<![A-Za-z0-9])term(?![A-Za-z0-9])`).
  - Keep the bundled schema section compact, crystal-clear, and free of any `walkthrough` example key.
- [ ] **Step 4: Run tests to verify they pass**
  - Run: `node --test test/privacy.test.js test/prompt-builder.test.js`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - Run: `git add js/ai/privacy.js js/ai/prompt-builder.js test/privacy.test.js test/prompt-builder.test.js && git commit -m "feat: add privacy name scrubber and consultant prompt builder"`

---

### Task 6: Mastery, No-Repeat Deck, Earned Boss Battle & App-Written Walkthrough Engine

**Skills to load:** `game-chef-guardrails`, `test-driven-development`

**Files:**
- Create: `js/engine/mastery.js`
- Create: `js/engine/walkthrough.js`
- Test: `test/mastery.test.js`
- Test: `test/walkthrough.test.js`

**Interfaces:**
- Consumes: `getEffectiveLevelItems` from `js/engine/generator.js`.
- Produces:
  - `js/engine/mastery.js`:
    - Constants: `MASTERY_WINDOW = 15`, `MASTERY_THRESHOLD = 13`, `ROUND_LENGTH = 10`, `BOSS_MAX_MISSES = 3`, `PHASE_BOSS_TARGET = 10`
    - `createInitialLevelStats() -> { status: 'not-started', firstTryWindow: boolean[], helperWindow: boolean[], totalAttempts: number, missedItems: Record<string, number>, seenItemIds: string[], bossCleared: boolean, miniBossCleared: boolean, lastPlayedAt: string | null }`
    - `isLevelMastered(levelStats) -> boolean`
    - `recordPracticeAnswer(levelStats, { itemId, firstTryCorrect, nowIso? }) -> levelStats` (pure, returns new object)
    - `isPhaseBossUnlocked(phase, levelStatsById) -> boolean`
    - `dealPracticeRound(items, levelStats, { roundLength?: number, rng?: () => number }) -> { roundItems: object[], nextSeenItemIds: string[] }`
    - `shuffleChoices(choices, rng?) -> object[]`
    - `createBossBattleState(boss, { rng? }) -> { bossId, name, targetRight, maxMisses, rightCount, misses, heartsLeft, status: 'active' | 'won' | 'kind-loss', lastFeedback: null, seenItemIds: [] }`
    - `answerBossQuestion(battleState, { isCorrect, rightAnswerText, why }) -> { state, feedback: { isCorrect, showHint: false, showWalkthrough: false, rightAnswerText, why } }`
  - `js/engine/walkthrough.js`:
    - `buildWalkthrough(levelType: string, item: object) -> { mode: 'guided-finish', steps: Array<{ speak: string, highlightTarget?: string, countIndex?: number }>, requireChildFinishTap: true }`

- [ ] **Step 1: Write failing tests in `test/mastery.test.js` and `test/walkthrough.test.js`**
  - `mastery.test.js`:
    - Sliding window caps at 15; `12` trues + `3` falses is NOT mastered; `13` trues + `2` falses IS mastered; second-try correct (`firstTryCorrect: false`) pushes `false` and increments `missedItems[itemId]`.
    - `dealPracticeRound` across 2 consecutive rounds of 10 on a 15-item level shows all 15 unique IDs before repeating any ID, avoids back-to-back duplicate IDs on reshuffle, and biases toward missed items after full cycle.
    - `isPhaseBossUnlocked` returns `false` at `12/15`, `true` at `13/15`, and stays `true` even after a boss `'kind-loss'`.
    - `createBossBattleState` enforces `targetRight = boss.targetRight || 10` and `maxMisses = boss.maxMisses || 3` (never reduces target after losses).
    - `answerBossQuestion` always emits `showHint: false, showWalkthrough: false`, reveals `rightAnswerText` + `why` on miss, transitions to `'kind-loss'` on 3rd miss and `'won'` on 10th right, and **ignores extra taps once `status !== 'active'`** (Review Focus #3). Never mutates `levelStats`.
  - `walkthrough.test.js`:
    - `pick` walkthrough includes `why` explanation, highlights the `isCorrect` choice ID, sets `requireChildFinishTap: true`, and adds group-counting narration when `item.data.mathCheck` is present with countable pictures.
    - `count` walkthrough builds `targetCount` sequential count steps (`1..targetCount`) with `countIndex` and ends with `requireChildFinishTap: true`.
- [ ] **Step 2: Run tests to verify they fail**
  - Run: `node --test test/mastery.test.js test/walkthrough.test.js`
  - Expected: FAIL (`ERR_MODULE_NOT_FOUND`).
- [ ] **Step 3: Implement `js/engine/mastery.js` and `js/engine/walkthrough.js`**
  - Keep every state transition pure (never mutate caller objects or arrays).
  - Never include hint/walkthrough text inside `boss.js` or `answerBossQuestion`.
- [ ] **Step 4: Run tests to verify they pass**
  - Run: `node --test test/mastery.test.js test/walkthrough.test.js`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - Run: `git add js/engine/mastery.js js/engine/walkthrough.js test/mastery.test.js test/walkthrough.test.js && git commit -m "feat: add mastery engine, boss battle state, and app walkthroughs"`

---

### Task 7: Active-Play Daily Timer & PIN / Kid-Proof Forgot-PIN Engine

**Skills to load:** `game-chef-guardrails`, `test-driven-development`

**Files:**
- Create: `js/engine/timer.js`
- Create: `js/engine/pin.js`
- Test: `test/timer.test.js`
- Test: `test/pin.test.js`

**Interfaces:**
- Consumes: none.
- Produces:
  - `js/engine/timer.js`:
    - Constants: `DEFAULT_DAILY_LIMIT_MINUTES = 30`, `IDLE_PAUSE_SECONDS = 90`, `BONUS_MINUTES = 10`, `ACTIVE_PLAY_SCREENS = ['C3', 'C4', 'C5', 'C6', 'C7', 'C8']`
    - `getLocalDateKey(date?: Date) -> string` (`YYYY-MM-DD`)
    - `createTimerState({ dateKey, dailyLimitMinutes?, activePlaySeconds?, bonusMinutesGranted? }) -> TimerState`
    - `tickTimer(state, { screenId, visible, elapsedSeconds, nowMs, lastInteractionMs, dateKey }) -> TimerState`
    - `grantBonusMinutes(state, minutes?: number) -> TimerState`
    - `getRemainingSeconds(state) -> number`
  - `js/engine/pin.js`:
    - `hashSecret(value: string) -> Promise<string>` (Web Crypto `SHA-256` with normalized lowercase trimmed input and deterministic salt prefix; works in Node 22 & browsers)
    - `verifyPin(pin: string, storedHash: string) -> Promise<boolean>`
    - `isValidPinFormat(pin: string) -> boolean` (exactly 4 ASCII digits)
    - `generateMathChallenge(rng?: () => number) -> { a: number, b: number, prompt: string, answer: number }` (two-digit addition requiring carry, e.g., `17 + 26 = 43`)
    - `verifyForgotPinChallenge({ mathChallenge, mathInput, recoveryAnswerHash, recoveryInput }) -> Promise<boolean>`

- [ ] **Step 1: Write failing tests in `test/timer.test.js` and `test/pin.test.js`**
  - `timer.test.js`:
    - Counts seconds on `'C4'`, `'C5'`, `'C6'` when `visible: true` and `nowMs - lastInteractionMs < 90_000` (including when a `parentReads` flag is active — timer ignores `parentReads` and pauses via 90s idle!).
    - Does NOT count on `'C1'`, `'C2'`, `'C9'`, `'C10'`, `'P1'..'P10'`, when `visible: false`, or when idle `>= 90_000` ms.
    - Sets `timeUpPending: true` at cap without clamping away overflow or interrupting question flag.
    - `grantBonusMinutes(state, 10)` adds `10` to `bonusMinutesGranted` and clears `timeUpPending` when remaining > 0.
    - Midnight rollover (`dateKey` changed) resets `activePlaySeconds = 0`, `bonusMinutesGranted = 0`, `timeUpPending = false`.
  - `pin.test.js`:
    - `isValidPinFormat('1234') === true`, `'123'`/`'12a4'` → `false`.
    - `hashSecret('1234')` does not return `'1234'`; `verifyPin('1234', hash)` is `true`, `'0000'` is `false`.
    - `generateMathChallenge` produces two-digit integers with `a % 10 + b % 10 >= 10` and exact `answer === a + b`.
    - `verifyForgotPinChallenge` passes on right math answer, or right case-insensitive recovery answer, and fails when wrong (never mutates/wipes data).
- [ ] **Step 2: Run tests to verify they fail**
  - Run: `node --test test/timer.test.js test/pin.test.js`
  - Expected: FAIL (`ERR_MODULE_NOT_FOUND`).
- [ ] **Step 3: Implement `js/engine/timer.js` and `js/engine/pin.js`**
  - Clamp `elapsedSeconds` to `[0, 10]` per tick to prevent sleep/wake jumps from consuming the daily cap in one burst.
  - Use `globalThis.crypto.subtle.digest('SHA-256', ...)` in `pin.js` (zero external deps, works in Node 22 and HTTPS/localhost browsers).
- [ ] **Step 4: Run tests to verify they pass**
  - Run: `node --test test/timer.test.js test/pin.test.js`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - Run: `git add js/engine/timer.js js/engine/pin.js test/timer.test.js test/pin.test.js && git commit -m "feat: add active-play daily timer and PIN recovery logic"`

---

### Task 8: IndexedDB Persistence Layer & Pure Backup/Export/Import Engine

**Skills to load:** `game-chef-guardrails`, `offline-pwa-and-indexeddb`, `test-driven-development`

**Files:**
- Create: `js/db.js`
- Create: `js/engine/backup.js`
- Test: `test/backup.test.js`

**Interfaces:**
- Consumes: `checkGame` from `js/engine/checker.js`.
- Produces:
  - `js/engine/backup.js`:
    - `LARGE_EXPORT_BYTES = 5 * 1024 * 1024`
    - `bytesToDataUri(buf: ArrayBuffer, mime?: string) -> string` (`0x8000` chunked `String.fromCharCode` + `btoa`)
    - `dataUriToBytes(uri: string, fallbackMime?: string) -> { data: ArrayBuffer, mimeType: string }` (regex `/^data:([^,]*);base64,(.+)$/`)
    - `estimateBackupSizeBytes({ games, profiles, progress, voiceClips, includeVoices }) -> number`
    - `isLargeExport(bytes: number) -> boolean`
    - `buildSingleGameExport({ game, voiceClips?, includeVoices? }) -> object` (default `includeVoices: true`)
    - `buildFullBackupExport({ settings, profiles, games, progress, playSessions, voiceClips, includeVoices? }) -> object` (default `includeVoices: true`, strips `aiKeyEncryptedOrLocal`)
    - `prepareImport(payload, { mode: 'single-game' | 'full-backup', confirmOwnBackup?: boolean, validateGame, decodeAudio? }) -> Promise<{ ok: boolean, games, profiles, progress, playSessions, settings, voiceClips, incompatibleClips: Array<{ id, slotKey, mimeType }>, errors: Array<object> }>`
    - `applyImport(adapter, prepared, { mode, overwriteIds? }) -> Promise<{ writtenGames: number, writtenClips: number }>` (single-game NEVER clears stores)
  - `js/db.js`:
    - Opens `game-chef-db` (version 1) with 6 `keyPath: 'id'` stores: `settings`, `profiles`, `games`, `voiceClips` (stores `data: ArrayBuffer` + `mimeType`), `progress`, `playSessions`.
    - Handles `db.onversionchange` (close & reset cached promise), `req.onblocked` (surface user message), and `QuotaExceededError`.
    - Methods: `get`, `getAll`, `put`, `delete`, `clearAll`, `markBackupDirty`, `markBackupClean`, `requestPersistentStorageIfNeeded(nav?)`, `createDbBackupAdapter()`.

- [ ] **Step 1: Write failing test in `test/backup.test.js`**
  - Round-trip a `120 KB` `ArrayBuffer` (exceeds 64 KB stack limit) with `mime = 'audio/mp4;codecs=mp4a.40.2'` through `bytesToDataUri` and `dataUriToBytes`; assert byte-for-byte equality and preserved `mimeType`.
  - Assert `buildFullBackupExport` defaults `includeVoices: true`, includes voice clips as data URIs, strips `settings.aiKeyEncryptedOrLocal`, and `isLargeExport` returns `true` above `5 MB`.
  - **Review Focus #4 (single-game import):** Adapter already contains existing game `g-existing` and clip `c-existing`. Importing a single game whose JSON says `status: 'approved', approvedHash: 'fake'` validates via `validateGame`, writes ONLY that game + its clips, preserves `g-existing`/`c-existing`, and **forces `status: 'needs-review', approvedAt: null, approvedHash: null`**.
  - **Review Focus #4 (full backup restore):** Restoring onto an empty adapter works both with and without voice clips; preserves `approved` ONLY when `confirmOwnBackup: true` (when `false`, demotes all games to `needs-review`).
  - **Review Focus #4 (cross-device incompatible audio):** Passing a `decodeAudio` mock that rejects `'audio/webm;codecs=opus'` on a clip yields `incompatibleClips.length === 1` with plain-English info, skips writing the broken clip, and still imports the valid game and compatible clips cleanly (tested on **both** `single-game` and `full-backup` modes).
  - Assert invalid game JSON aborts `prepareImport` with `ok: false` before any adapter write occurs.
- [ ] **Step 2: Run test to verify it fails**
  - Run: `node --test test/backup.test.js`
  - Expected: FAIL (`ERR_MODULE_NOT_FOUND` for `js/engine/backup.js`).
- [ ] **Step 3: Implement `js/engine/backup.js` and `js/db.js`**
  - In `backup.js`, decode all base64 URIs **synchronously before** calling adapter writes so `js/db.js` never awaits non-IDB calls inside a `readwrite` transaction.
  - Pass `ab.slice(0)` to `decodeAudio` so `decodeAudioData` never detaches the stored `ArrayBuffer`.
  - In `db.js`, call `navigator.storage.persist()` only inside `requestPersistentStorageIfNeeded()`, returning `{ persisted, supported, reason }`.
- [ ] **Step 4: Run test to verify it passes**
  - Run: `node --test test/backup.test.js`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - Run: `git add js/db.js js/engine/backup.js test/backup.test.js && git commit -m "feat: add IndexedDB wrapper and pure backup/import engine"`

---

### Task 9: Offline Phoneme Clips (`a–z`), Voice Studio Logic & Hybrid `[sound:x]` Audio Player

**Skills to load:** `game-chef-guardrails`, `browser-audio-and-phonics`, `test-driven-development`

**Files:**
- Create: `assets/audio/phonemes/a.mp3` .. `z.mp3` (26 mono 44.1 kHz 64 kbps CBR clips, `-16 LUFS`, 15 ms anti-click pad)
- Create: `js/audio/voice-studio.js`
- Create: `js/audio/player.js`
- Test: `test/voice.test.js`
- Test: `test/audio.test.js`

**Interfaces:**
- Consumes: `computeContentHash` (or shared hash helper) from `js/engine/checker.js` for `computeScriptHash`; `js/db.js` clip format `{ id, scope, profileId?, gameId?, bossId?, slotKey, scriptHash?, mimeType, data: ArrayBuffer, durationMs, updatedAt }`.
- Produces:
  - `js/audio/voice-studio.js`:
    - `MAX_CLIP_MS = 12000`, `MIN_CLIP_MS = 150`, `CODEC_PRIORITY = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm']`
    - `EVERYDAY_SLOTS = ['greeting', 'cheer:0', 'cheer:1', 'cheer:2', 'encourage', 'goodbye']`
    - `voiceClipId({ scope, profileId?, gameId?, slotKey }) -> string`
    - `computeScriptHash(text: string) -> string`
    - `pickMediaRecorderMimeType(isTypeSupported: (mime: string) => boolean) -> string`
    - `resolveEverydayClip(clips, { profileId, gameId, slotKey }) -> clip | null` (game override → child everyday → `null`)
    - `resolveBossClip(clips, { gameId, bossId, lineKind: 'intro' | 'win' | 'kindLoss', currentScript }) -> { clip: clip | null, stale: boolean }`
    - `resolvePhonemeClip(clips, key: string) -> { source: 'family', clip } | { source: 'shipped', src: string }`
    - `createVoiceRecorder({ onStop, onError }) -> { start(), stop(), isRecording() }` (requests mic on `start()` only, no timeslice, 12 s auto-stop, stops all mic tracks in both `onstop` and `onerror`, rejects `<150 ms` or 0 bytes, plain-English `NotAllowedError` / `NotFoundError` / insecure-context messages)
  - `js/audio/player.js`:
    - `parsePrompt(text: string) -> Array<{ type: 'tts', text: string } | { type: 'sound', id: string }>`
    - `unlockAudio(ctx?) -> AudioContext | null`
    - `verifyAudioDecodable(ctx, arrayBuffer) -> Promise<boolean>` (uses `arrayBuffer.slice(0)`)
    - `createAudioPlayer({ getClipBuffer, speakChunk, onNoTts }) -> { unlock(), playPrompt(text), playClipBuffer(buf), stop() }`

- [ ] **Step 1: Write failing tests in `test/voice.test.js` and `test/audio.test.js`**
  - `voice.test.js`:
    - Assert `pickMediaRecorderMimeType` prefers `audio/mp4;codecs=mp4a.40.2` → `audio/mp4` → `audio/webm;codecs=opus` → `audio/webm` → `''`.
    - Assert `resolveEverydayClip` returns game override first, then **child everyday clip when queried with a second `gameId` without re-recording**, then `null`.
    - Assert `resolveBossClip` returns only `boss:<bossId>:<lineKind>` (never mixes two bosses' clips!) and returns `stale: true` when `currentScript` hash differs from stored `scriptHash`.
    - Assert `resolvePhonemeClip` returns family recording when present, otherwise `{ source: 'shipped', src: 'assets/audio/phonemes/s.mp3' }`.
    - Assert all 26 files `assets/audio/phonemes/a.mp3` through `z.mp3` exist on disk and are non-empty (`> 500` bytes).
  - `audio.test.js`:
    - **Review Focus #3:** Calling `parsePrompt('Listen: [sound:s]. Sun starts with [sound:s].')` **twice in a row** returns identical token arrays both times (no stateful `/g` skip).
    - `parsePrompt` normalizes accidental raw `/s/` and blends `[sound:s] [sound:u] [sound:n]` into `[{type:'sound',id:'s'}, {type:'sound',id:'u'}, {type:'sound',id:'n'}]`.
    - `createAudioPlayer.playPrompt` cancels generation 1 cleanly when generation 2 starts mid-playback, awaits TTS→clip sequence in order, invokes `onNoTts` if `speakChunk` returns `'no-tts'` while **still playing `[sound:*]` clips**, and uses `50 ms` yield only when cancelling active speech.
- [ ] **Step 2: Run tests to verify they fail**
  - Run: `node --test test/voice.test.js test/audio.test.js`
  - Expected: FAIL (`ERR_MODULE_NOT_FOUND` and missing `.mp3` files).
- [ ] **Step 3: Implement `js/audio/voice-studio.js`, `js/audio/player.js`, and generate the 26 offline `assets/audio/phonemes/a.mp3..z.mp3` clips**
  - Note: Check if `espeak-ng` / `ffmpeg` are available; if absent in the build environment, install or generate clean offline mono 44.1 kHz 64 kbps CBR MP3 clips normalized to `-16 LUFS` with 15 ms anti-click padding, and flag all 26 clips (especially stop consonants `b, d, p, t, k, g`) for the mandatory owner human listening check before sharing with any other family (`SPEC.md` §6.3, §12.2).
  - In `player.js`, keep a strong module-level reference to the active `SpeechSynthesisUtterance`, wait once for `onvoiceschanged` with 500 ms timeout, prefer `v.localService && v.lang.startsWith('en')`, add watchdog timeout `Math.max(4000, text.length * 140)`, and call `speechSynthesis.cancel()` only when `speaking || pending`.
- [ ] **Step 4: Run tests to verify they pass**
  - Run: `node --test test/voice.test.js test/audio.test.js`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - Run: `git add assets/audio/phonemes js/audio/voice-studio.js js/audio/player.js test/voice.test.js test/audio.test.js && git commit -m "feat: add Voice Studio logic, hybrid phoneme audio player, and offline clips"`

---

### Task 10: App Shell, CSS Design System, Onboarding, PIN Gate & Parent Studio (`P1–P4, P6–P8, P10`)

**Skills to load:** `game-chef-guardrails`, `modern-web-guidance`, `tablet-zero-scroll-qa`, `browser-audio-and-phonics`, `offline-pwa-and-indexeddb`, `stitch-art-and-svg-catalog`

**Files:**
- Create: `index.html`
- Create: `css/tokens.css`
- Create: `css/app.css`
- Create: `css/play.css`
- Create: `js/main.js`
- Create: `js/ui/parent/setup.js`
- Create: `js/ui/parent/pin-gate.js`
- Create: `js/ui/parent/home.js`
- Create: `js/ui/parent/create.js`
- Create: `js/ui/parent/review.js`
- Create: `js/ui/parent/voice-studio-ui.js`
- Create: `js/ui/parent/settings.js`

**Interfaces:**
- Consumes: `CAPABILITIES` (`js/capabilities.js`), `db` (`js/db.js`), `checkGame`/`formatFixMessage`/`computeContentHash` (`js/engine/checker.js`), `getEffectiveLevelItems` (`js/engine/generator.js`), `buildConsultantPrompt`/`buildReplacementPrompt` (`js/ai/prompt-builder.js`), `scrubChildNames` (`js/ai/privacy.js`), `hashSecret`/`verifyPin`/`isValidPinFormat`/`generateMathChallenge`/`verifyForgotPinChallenge` (`js/engine/pin.js`), `buildSingleGameExport`/`buildFullBackupExport`/`estimateBackupSizeBytes`/`isLargeExport`/`prepareImport`/`applyImport` (`js/engine/backup.js`), `getLocalDateKey`/`grantBonusMinutes`/`getRemainingSeconds` (`js/engine/timer.js`), `EVERYDAY_SLOTS`/`voiceClipId`/`computeScriptHash`/`resolveEverydayClip`/`resolveBossClip`/`resolvePhonemeClip`/`createVoiceRecorder` (`js/audio/voice-studio.js`), `unlockAudio`/`verifyAudioDecodable`/`createAudioPlayer` (`js/audio/player.js`), `setSafeText`/`createSafeEl`/`resolveNickname` (`js/ui/safe-text.js`), `resolveVisual`/`createShapeSvg` (`js/ui/shapes.js`).
- Produces: Complete Parent Studio UX (`P1, P2, P3, P4, P6, P7, P8, P10`) wired to hash/state routing in `js/main.js`.

- [ ] **Step 1: Create `index.html`, `css/tokens.css`, `css/app.css`, and `css/play.css`**
  - Zero external URLs (no Google Fonts `<link>`, no CDN scripts). Local rounded sans-serif font stack ready for `assets/fonts/` drop-in, distinct `a/g/b/d/p/q/I/l/1`, `>= 4.5:1` contrast.
  - `css/play.css`: `height: 100dvh; overflow: hidden; overscroll-behavior: none; box-sizing: border-box;`, `env(safe-area-inset-*)` padding, `min-height: 0; min-width: 0;` on all grid/flex children, `grid-template-rows: auto minmax(0, 1fr) auto;`, `>= 56px × 56px` controls (`>= 72px` choices), `>= 12–16px` gaps, `touch-action: manipulation; user-select: none; -webkit-touch-callout: none;`, `pointer-events: none;` on decorative icons/SVGs inside buttons, styled pastel emoji sticker frame (`min-width/height: 64px`, `font-size: clamp(2.5rem, 8vw, 4rem)`, `line-height: 1.15`).
  - `index.html` links relative `./css/*`, `./manifest.webmanifest`, and `<script type="module" src="./js/main.js"></script>`.
- [ ] **Step 2: Build `js/main.js`, `js/ui/parent/setup.js`, `js/ui/parent/pin-gate.js`, and `js/ui/parent/home.js`**
  - First-time launch (no `settings.pinHash` / no profile) opens Welcome → 4-digit PIN (+ optional recovery question) → Create 1 Child Profile (nickname, rough age band, buddy avatar, daily cap default `30`) → `P1. Parent Studio Home`. Never shows a mock child game up front.
  - Relaunch with `>= 1` approved game lands on `C1. Child Home`; 2 s press-and-hold **Grown-ups** opens `pin-gate.js`.
  - `pin-gate.js` includes kid-proof **Forgot PIN?** (5 s press-and-hold + grown-up math check or recovery answer → resets `pinHash` without wiping games or voice recordings).
  - `P1` shows quiet **Back up now** card whenever `hasUnsavedBackupChanges` is `true` (never pop-ups), primary **Make a Game** button, game list with status badges (`Approved`, `Needs Review`), quick links to **Voice Studio**, **Settings & Backups**, **Hand to Child**, and **Update Ready** button when `sw.js` posts a waiting worker (`'SKIP_WAITING'`). No sibling switcher, no `P9` dashboard.
- [ ] **Step 3: Build `js/ui/parent/create.js` (`P3`, `P4`, `P7`) and `js/ui/parent/review.js` (`P8`)**
  - `P3`: choose subject (`Reading`, `Math`, `Both`) + plain-English privacy disclosure (do not enter real name/school; nickname added locally on device).
  - `P4`: fetches local `docs/AI_CONSULTANT_GUIDE.md`, required `docs/cheatsheets/*.md`, and `assets/catalog.json`, calls `buildConsultantPrompt`, provides one-tap Copy (with fallback selectable textarea), 3-bullet next steps, Paste Game JSON textarea, and Check Game button.
  - `P7`: plain-text Checker report (`setSafeText` everywhere) listing red blocking errors + amber warnings + one-tap **Copy Fix Message** button; unlocks **Continue to Review** only when `errors.length === 0`.
  - `P8`: renders every question with `jungle` framing, catalog SVG / styled emoji / programmatic shape, resolved local `{name}`, choices, hint, `why`, and parent `tip`. On `pictureOnly: true`, shows the word **under the picture in Parent Review only**. On `generate` levels, shows range, pictures, and sample questions. Inline editing of text fields (no `walkthrough` field) + delete non-story item (blocks deletion below 15 unique items and offers Copy AI Replacement Request using `buildReplacementPrompt`). Any edit re-runs `checkGame` and clears the mandatory approval checkbox. **Save Game** stores `approvedHash`, sets `status: 'approved'`, calls `requestPersistentStorageIfNeeded()`, marks backup dirty, and invites parent to Voice Studio.
- [ ] **Step 4: Build `js/ui/parent/voice-studio-ui.js` (`P6`) and `js/ui/parent/settings.js` (`P10`)**
  - `P6`: organized into **Child's Everyday Lines** (reused across all games; optional per-game override), **This Game's Boss** (boss's `introLine`, `winLine` *when child wins*, `kindLossLine` beside **that boss's name and picture** with stale re-record badge when `scriptHash` differs), and **Family Letter Sounds** (tap-by-tap per sound with pronunciation coaching, no sound splitter). Record / Stop / Play / Re-record / Use App Voice buttons, live duration indicator, local byte size, and friendly mic permission errors.
  - `P10`: today's remaining active-play minutes + **`+10 minutes`** button; default daily cap editor; Change PIN & recovery setup; persistent storage status (+ Add to Home Screen & backup tip if declined); Export single game or Full Family Backup (voice clips **ON by default**, estimated MB, amber warning `> 5 MB`, strips API key); Import `.json` (asks confirmation before overwriting existing IDs; asks *"This is my own family backup"* on full backup; routes single imported game straight to `needs-review` → `P8` and warns on incompatible clips); Clear Device Data (with confirmation); Built-In AI Chat placeholder clearly marked *Switched off until provider terms are settled*.
- [ ] **Step 5: Verify no external links or `innerHTML` slipped in**
  - Run: `rg -n "innerHTML|insertAdjacentHTML|https?://" index.html css js || true`
  - Expected: zero matches in app shell, CSS, and UI modules (only pure Checker test/regex patterns in `checker.js` if matched).
- [ ] **Step 6: Commit**
  - Run: `git add index.html css js/main.js js/ui/parent && git commit -m "feat: build app shell, zero-scroll styles, and Phase 1a Parent Studio"`

---

### Task 11: Child Play Experience (`C1, C2, C4, C5, C6, C10`)

**Skills to load:** `game-chef-guardrails`, `modern-web-guidance`, `tablet-zero-scroll-qa`, `browser-audio-and-phonics`, `stitch-art-and-svg-catalog`

**Files:**
- Create: `js/ui/child/home.js`
- Create: `js/ui/child/hub.js`
- Create: `js/ui/child/lesson.js`
- Create: `js/ui/child/play.js`
- Create: `js/ui/child/pick-stage.js`
- Create: `js/ui/child/count-stage.js`
- Create: `js/ui/child/boss.js`
- Create: `js/ui/child/times-up.js`

**Interfaces:**
- Consumes: `js/db.js`, `js/engine/{mastery,walkthrough,generator,timer}.js`, `js/audio/{voice-studio,player}.js`, `js/ui/{safe-text,shapes}.js`, and `js/main.js` router/timer callbacks.
- Produces: Complete Phase 1a Child Play screens (`C1, C2, C4, C5, C6, C10`), strictly rendering `status === 'approved'` games only.

- [ ] **Step 1: Build `C1` (`home.js`), `C2` (`hub.js`), and `C10` (`times-up.js`)**
  - `C1`: active child avatar + local nickname + everyday `greeting` clip playback on tap/entry, big cards for `approved` games only, subtle remaining-time ring, 2 s press-and-hold **Grown-ups** button. Zero backup cards, zero sibling switchers, zero AI controls. If 0 approved games exist, show *"A grown-up is building your game!"*.
  - `C2`: simple single-level `jungle` launch screen showing Level 1 status (`X / 15` first tries toward boss) + Play Level button + locked/unlocked Boss card (no world map).
  - `C10`: plays child's `goodbye` clip (game override → child everyday → app voice), friendly *"Great playing! Time for a break."* card, and press-and-hold **Grown-ups** button (`+10 minutes` behind PIN).
- [ ] **Step 2: Build `C4` (`lesson.js`), `pick-stage.js`, and `count-stage.js`**
  - `C4`: unscored, parent-skippable (`Skip lesson` icon) 3-step lesson (`Watch` → `Together` with **5 s idle nudge**, paused when `Parent Reads` is on → `Your turn`), displaying calm parent `tip` on `Together` and `Your turn`.
  - `pick-stage.js`: `2–3` randomly shuffled `>= 72px` choices (`>= 12–16px` gaps) using `resolveVisual`; **hide word label whenever `pictureOnly === true`**.
  - `count-stage.js`: renders up to `20` items (`scattered` / `line` / `grid` fitting cleanly inside `minmax(0, 1fr)` without scroll); tapping an item highlights it with a soft chime/pulse and **NEVER shows a running total**; tapping an answer choice directly works immediately (subitizing).
- [ ] **Step 3: Build `C5` (`play.js`) and `C6` (`boss.js`)**
  - `C5`: locked `100dvh` zero-scroll shell; Repeat speaker button; quiet `Parent Reads` toggle (pauses auto-TTS and idle nudges, timer keeps ticking while active/not 90s idle); `Parent Confirm` buttons (`"They read it!"` / `"Let's practice it again"`) when `item.parentConfirm === true`; 1st-miss calm encouragement + `item.hint`; 2nd-miss app-written walkthrough from `buildWalkthrough` waiting for child's finish tap; right answer + short `why` celebration strip; auto-saves progress after every answer; checks `timeUpPending` **after** finishing the current question to transition calmly to `C10`.
  - `C6`: silly jungle boss frame (`boss-dino.svg` / world art), `3` gentle hearts, progress bar (`10` right), plays `boss:<bossId>:intro | win | kindLoss` (with fallback to app voice). **Zero hints and zero walkthroughs.** Miss giggles, removes 1 heart, shows right answer + `why`, advances. 3rd miss plays `kindLossLine`, keeps level mastered and boss unlocked, shows big **Try Again** + smaller **Practice First**. Child win plays `winLine` and sets `bossCleared = true`.
- [ ] **Step 4: Wire `C1–C10` routes and timer hooks in `js/main.js`**
  - Unlock shared `AudioContext` on first `pointerdown`.
  - Notify timer on every `pointerdown` (`lastInteractionMs`), `visibilitychange`, and screen change (`C4/C5/C6` tick; `C1/C2/C10/P*` pause).
  - Run `node --test` to confirm zero regressions in existing tests.
- [ ] **Step 5: Commit**
  - Run: `git add js/ui/child js/main.js && git commit -m "feat: build Phase 1a child play screens and earned boss battle"`

---

### Task 12: Offline PWA (`manifest.webmanifest`, `sw.js`), Sample Fixtures & Tablet Browser QA

**Skills to load:** `game-chef-guardrails`, `offline-pwa-and-indexeddb`, `tablet-zero-scroll-qa`, `verification-before-completion`

**Files:**
- Create: `manifest.webmanifest`
- Create: `assets/icons/icon-192.svg`
- Create: `assets/icons/icon-512.svg`
- Create: `sw.js`
- Create: `test/fixtures/sample-jungle-reading.json`
- Create: `test/fixtures/sample-jungle-math-count.json`
- Create: `test/pwa.test.js`

**Interfaces:**
- Consumes: complete Phase 1a file tree + `checkGame` (`js/engine/checker.js`) + `CAPABILITIES` (`js/capabilities.js`) + `assets/catalog.json`.
- Produces: installable, offline-capable PWA with verified `PRECACHE` manifest and passing end-to-end QA across tablet/phone viewports.

- [ ] **Step 1: Create `manifest.webmanifest`, app icons (`assets/icons/icon-192.svg`, `icon-512.svg`), `sw.js`, and 2 realistic Phase 1a sample fixtures**
  - `manifest.webmanifest`: relative `start_url: "./"`, `scope: "./"`, `display: "standalone"`, `orientation: "any"`, theme/background colors matching `jungle`.
  - `sw.js`: versioned `CACHE_NAME = 'game-chef-v1'`; `PRECACHE` lists every app shell file, CSS, JS module, `assets/catalog.json`, `assets/catalog/*.svg`, `assets/worlds/jungle/*`, `assets/audio/phonemes/a.mp3..z.mp3`, `assets/icons/*`, `docs/AI_CONSULTANT_GUIDE.md`, and `docs/cheatsheets/{GENERAL,READING,MATH}.md` using relative `./` paths. `install` does NOT call `skipWaiting()` unconditionally; listen for `message` `{ type: 'SKIP_WAITING' }`; `activate` deletes old caches; `fetch` serves navigations via `caches.match('./index.html', { ignoreSearch: true }).then(r => r || fetch(e.request))` and cache-first for same-origin precached assets.
  - Fixtures: `sample-jungle-reading.json` (15 unique `pick` questions including `pictureOnly: true` CVC items and `[sound:s]` tags + silly jungle boss) and `sample-jungle-math-count.json` (`count` level using `generate: { from: 1, to: 20, artKeys: ['egg'] }` so worst-case `20`-item layout is testable directly!).
- [ ] **Step 2: Write failing test in `test/pwa.test.js`**
  - Parse `PRECACHE` array from `sw.js`: assert every entry starts with `./`, no absolute `/` or `http` URLs exist, and every file exists on disk.
  - Assert `manifest.webmanifest` uses relative `./` for `start_url`, `scope`, and icons, and every icon exists on disk.
  - Assert zero `http://` or `https://` runtime asset links exist in `index.html` or `css/*.css`.
  - Assert zero `innerHTML` / `insertAdjacentHTML` calls exist anywhere under `js/`.
  - Assert both `test/fixtures/sample-jungle-reading.json` and `test/fixtures/sample-jungle-math-count.json` pass `checkGame(..., { capabilities: CAPABILITIES, catalog })` with `ok: true, errors: []`.
- [ ] **Step 3: Run full automated test suite**
  - Run: `npm test`
  - Expected: PASS across all test files (`safe-text`, `shapes`, `catalog`, `generator`, `checker`, `privacy`, `prompt-builder`, `mastery`, `walkthrough`, `timer`, `pin`, `backup`, `voice`, `audio`, `pwa`), 0 failures.
- [ ] **Step 4: Run live local browser QA across all 6 required viewports (`tablet-zero-scroll-qa`)**
  - Serve repo statically (e.g., `python3 -m http.server 8080`), run interactive verification (delegated to the browser subagent or Playwright if installed):
    - Complete onboarding (Welcome → PIN → 1 Child Profile → `P1`, confirming no mock child game).
    - Import `sample-jungle-reading.json` & `sample-jungle-math-count.json`: confirm single-game import lands in `needs-review` (invisible on `C1` until approved), verify `pictureOnly` shows word under picture in `P8` and **hides it on `C5`**.
    - Inject `<b><img src=x onerror=alert(1)></b>` into a question prompt via `P8` inline edit → verify it renders literally as plain text in `P8` and `C5` (zero alert, zero bold/img element).
    - **Review Focus #5:** Verify `scrollHeight <= innerHeight`, `scrollWidth <= innerWidth`, zero overlapping boxes, and all child controls `>= 56px × 56px` on `1024×600`, `1280×800`, `768×1024`, `800×1280`, `360×640`, `430×932` — **including the worst-case `20`-item `count` screen** (no running total badge; direct choice tap works).
    - Confirm `C1` has zero backup prompts and zero sibling switchers; confirm `sw.js` registers cleanly and reloads offline with zero failed network requests.
- [ ] **Step 5: Commit**
  - Run: `git add manifest.webmanifest assets/icons sw.js test/fixtures test/pwa.test.js && git commit -m "feat: add offline PWA manifest, service worker, sample fixtures, and QA tests"`

---

## Pre-Sharing Manual Tablet & Human Gates (Owner Checklist)

Before handing Phase 1a to friends or daycare families (`SPEC.md` §10.4, §12):

- [ ] **Human phoneme listening check:** Listen to every shipped clip in `assets/audio/phonemes/a.mp3..z.mp3` — especially stop sounds `b, d, p, t, k, g` — replacing any clip that adds `"uh"` (`"buh"`/`"duh"`) or sounds robotic.
- [ ] **Cross-model Copy/Paste smoke test:** Run the generated Copy/Paste consultant prompt in fresh **ChatGPT, Claude, and Gemini** chats; verify 2–3 warm questions first (no premature JSON), then paste every final JSON block through `P4` → `P7` → `P8`.
- [ ] **Real Android tablet + phone test:** Test portrait & landscape zero-scroll, URL bar expanded vs. collapsed, mid-question rotation, recording everyday lines once and hearing them automatically in a 2nd game, recording boss lines beside the matching boss, tap-by-tap family letter sounds, Airplane Mode cold reopen, daily time cap soft-stop (`Parent Reads` ON & OFF), Forgot PIN recovery (preserving games & voices), and backup/restore with recordings ON/OFF.
- [ ] **Real-child co-play observation:** Sit with a 3–6-year-old for one game and note where they smile, hesitate, or react to your voice (*"Would they say, 'My mom or dad made this for me'?"*).
