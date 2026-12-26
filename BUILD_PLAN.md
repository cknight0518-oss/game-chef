# Learning Game Kit (game-chef) — Phase 1a (First Test) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Also follow `AGENTS.md` and load the matching skills in `.agents/skills/` plus `modern-web-guidance`, `test-driven-development`, and `verification-before-completion`. **STOP at every `⏸️ HUMAN PAUSE GATE` below and wait for the owner's green light before continuing.**

**Goal:** Build Phase 1a (First Test) of `game-chef`: a zero-build, offline-first tablet PWA hosted at a permanent HTTPS address on **GitHub Pages** (`https://cknight0518-oss.github.io/game-chef/`), where one non-technical parent can set a PIN, copy research-backed AI consultant instructions, paste and visually approve a single-level Jungle Boss Quest (`pick` or `count`) game, record their own voice lines and tap-by-tap letter sounds, and hand the tablet to their child to play with 3-step lessons, sticky `13/15` mastery, an earned boss battle, daily active-play time limits, and JSON backups.

**Architecture:** Static HTML/CSS/vanilla ES modules with strict player-vs-JSON separation: pure, browser-free engine modules under `js/engine/` and `js/ai/` tested via `node --test`, IndexedDB (`game-chef-db`) with `ArrayBuffer` audio storage and `navigator.storage.persist()`, a decoupled `jungle` world + SVG catalog visual layer ready for Stitch art drop-ins and `shapes.js` in Phase 1b, and a relative-path Service Worker (`sw.js`) for full offline play. Ordered so the AI prompt is tested early (Task 5), a real playable child slice lands halfway through (Task 7), and all 26 shipped letter sounds are human-checked right after creation (Task 10).

**Tech Stack:** Plain HTML5, modular CSS3 (`100dvh` zero-scroll grid), native ES Modules (`"type": "module"`), Node 22 built-in test runner (`node --test`), IndexedDB, Web Audio API + `MediaRecorder` + Web Speech API, Service Worker + Web App Manifest (PNG + SVG icons), GitHub Pages HTTPS hosting. Zero npm dependencies and zero build step.

**Spec:** `SPEC.md` (Draft v1.2, aligned with plan review) and `docs/VISION.md` (north-star test: *"Would the child still say, 'My mom or dad made this for me'?"*).

## Global Constraints

- **Vision test:** Both the child's learning and the parent's joy of making the game matter equally; every feature must pass *"Would the child still say, 'My mom or dad made this for me'?"* (`docs/VISION.md`, `SPEC.md` §0).
- **Permanent HTTPS origin (GitHub Pages):** Tablet microphone recording (`getUserMedia`) and Service Workers require HTTPS, and IndexedDB storage is bound to the origin (`https://cknight0518-oss.github.io/game-chef/`). Set up and confirm this permanent address in Task 1 before any family saves games or recordings.
- **Zero-build static stack:** Plain HTML, CSS, vanilla ES modules (`js/`), `node --test`, IndexedDB, Service Worker; zero frameworks, zero build tools, zero npm runtime packages, zero backend servers, zero accounts, zero external runtime requests (no CDN scripts, no Google Fonts `<link>`).
- **Phase 1a scope lock (`js/capabilities.js`):** 1 child profile, `jungle` world only, `boss-quest` mode only, 1 phase & 1 level per game, single subject only (`reading` or `math` — hide `"Both"` until Phase 1b), `pick` & `count` (with `generate`) only, 1 earned phase boss (no world map, no mini-bosses), Copy/Paste testing consult (Built-In AI Chat switched off until under-18 terms gate clears), Voice Studio without batch sound splitter. **Deferred to Phase 1b+:** `shapes.js` (9-shape SVG tool), `sort`/`spell`/`order`/`give`/`missing`, `tracks`/`space`/other 7 worlds, `"Both"` subject, sibling switcher, placement warm-up, `4/5` helper fading, `20%` review mix, `P9` progress dashboard, `kind: "update"` delta loop, `C9` Sticker Book, `Build & Grow`, `Story Mode`.
- **Plain-text safety everywhere:** Render all game-supplied text strictly with `textContent` / escaping via `js/ui/safe-text.js` — never `innerHTML` or `insertAdjacentHTML` — across `P7`, `P8`, and all child screens (`SPEC.md` §5.1, §8.1).
- **No mock child game up front:** Production `index.html` flows Welcome → 4-digit PIN (+ optional recovery question) → Create Child Profile → `P1. Parent Studio Home` (`SPEC.md` §2 Flow A, §3.1). Early playtesting in Task 7 lives on a separate dev-only page `test/play-preview.html` excluded from `sw.js` `PRECACHE`.
- **Level sizing, deduplication & forgiving paste:** Minimum `15` unique questions per level (prompt asks AI for `~18`); two questions are identical if they share normalized prompt, right answer, and choice set; `count` `generate` requires `(to - from + 1) * artKeys.length >= 15`. Paste auto-cleans harmless AI slips (trailing commas, smart quotes, `//` line comments, Gemini `\_`, and silently strips an extra `walkthrough` field) while still blocking genuinely broken/truncated JSON with `INVALID_JSON`.
- **Pictures:** Fallback order is catalog `artKey` → `emoji` in a styled pastel sticker frame → blocking `MISSING_PICTURE` error; never fall back to word cards for pre-readers; `pictureOnly: true` hides the word on `C5` and shows it under the picture in `P8` Parent Review only (`SPEC.md` §5.6).
- **Walkthroughs, Sticky Mastery & Boss Battle exception:** App writes 2nd-miss walkthroughs for lessons & practice only (`js/engine/walkthrough.js`). Once a level reaches `13/15` first-try mastery, **`masteredOnce` stays `true` and the boss stays permanently unlocked** even if the child later taps **Practice First** and misses several questions. Boss battles require `10` right (`3` hearts), have **zero hints and zero walkthroughs**, never lower difficulty after losses, never pollute `13/15`, and end on 3rd miss with a painless silly loss + big **Try Again** and smaller **Practice First** (`SPEC.md` §7.3–§7.4).
- **Counting, balanced choices & touch ergonomics:** Highlight tapped items only with **no running total** on screen; allow direct choice taps (subitizing); numeric choices are close to the right answer and **varied across lowest, middle, and highest roughly equally** across a level (never always the middle number!), max `2–3` choices in random order; zero countdown timers; `C5` locked to `height: 100dvh; overflow: hidden; overscroll-behavior: none;` with `>= 56px × 56px` controls (`>= 72px` choices) and `>= 12–16px` gaps (`SPEC.md` §7.6, §9.1).
- **Audio, parent voices & IndexedDB Safari safety:** Store voice clips in IDB as `{ data: ArrayBuffer, mimeType, durationMs }` (not raw `Blob`); record `audio/mp4`-first with `recorder.start()` (no timeslice), 12 s cap, `<150 ms` reject, stop mic tracks in `onstop`/`onerror`; play precached audio via `fetch()` + shared `AudioContext.decodeAudioData()` (never `<audio src>`). Every recorded parent voice slot must actually play during child sessions: `greeting` (`C1`), rotating `cheer:0..2` (`C5` right answers/round clear), `encourage` (`C4`/`C5` practice misses only), `boss:<bossId>:intro | win | kindLoss` (`C6`), `goodbye` (`C10`), and `phoneme:<key>` → shipped `assets/audio/phonemes/<key>.mp3`.
- **Storage, backups & imports:** Call `navigator.storage.persist()` only after saving the first game or recording; show quiet **Back up now** card strictly on `P1` (never pop-ups, never on `C1`); **Full family backups** include voice clips **ON by default** (warn `> 5 MB`); **Single-game exports** default to voice clips **OFF** (toggleable) so families don't accidentally send their voices to a friend; single imported games enter as `needs-review` without clearing stores and remain hidden/unplayable to children until approved.
- **Active-play timer:** Default `30` min/day + `+10` min behind PIN; counts only on active child screens (`C3–C8`, including `Parent Reads`) while tab visible and idle `< 90 s`; never counts on `C1`/`C2`/`C9`/`C10`/`P1–P10`; soft-stops after finishing the current question (`SPEC.md` §10.1).

## Review Focus

1. **Forgiving paste vs. genuinely broken AI output** (chatty prose around ```` ```json ````, trailing commas, smart quotes, `//` comments, Gemini `\_`, or an extra `walkthrough` field vs. truncated JSON) → harmless slips auto-clean cleanly (and `walkthrough` is stripped silently), while truncated/broken JSON returns plain-English `INVALID_JSON` without throwing (**Task 4**, `test/checker.test.js`).
2. **Gameable counting choices & duplicate-disguised questions** (choices always putting the right answer in the middle, 15 items hiding 2 reordered-choice duplicates, or `generate` yielding `< 15` items) → `generator.js` distributes right answers across low/mid/high roughly equally (**Task 3**, `test/generator.test.js`) and `checker.js` catches order-independent duplicates and undersized pools (**Task 4**, `test/checker.test.js`).
3. **Sticky boss unlock, rapid taps & repeated `[sound:x]` parsing** → once earned, a boss stays unlocked even after Practice First misses; extra taps after boss win/loss are ignored (**Task 6**, `test/mastery.test.js`); `parsePrompt` uses a fresh regex per call and `playPrompt` cancels stale generations cleanly (**Task 10**, `test/audio.test.js`).
4. **Accidental voice sharing, cross-device restore & single-game import safety** → single-game export defaults `includeVoices: false` while full backup defaults `true`; single-game import never clears existing data and forces `needs-review`; undecodable cross-OS clips warn plainly and fall back to app voice (**Task 9**, `test/backup.test.js`).
5. **Two-way offline cache completeness, tablet zero-scroll & hostile HTML** → `test/pwa.test.js` proves *every* runtime app file is in `sw.js` `PRECACHE` AND every listed entry exists; 20-item `count` fits `1024×600` & `360×640` with zero scroll and `>= 56px` targets; `pictureOnly` hides words on `C5` & shows them on `P8`; injected HTML renders literally as plain text (**Task 1**, `test/safe-text.test.js` & **Task 12**, `test/pwa.test.js` + viewport QA).

---

## File Structure (Phase 1a Only)

```text
game-chef/
├── .nojekyll                         # Ensures GitHub Pages serves all static files as-is
├── index.html                        # Production app shell & relative module entrypoint
├── manifest.webmanifest              # Relative ./ PWA manifest (PNG + SVG icons, standalone)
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
│   │   ├── generator.js              # Deterministic count `generate` expander (low/mid/high balanced)
│   │   ├── checker.js                # Forgiving JSON extractor, validator, math/picture/HTML checks
│   │   ├── mastery.js                # Sticky 13/15 mastery, no-repeat deck, earned boss battle state
│   │   ├── walkthrough.js            # App-written 2nd-miss walkthrough steps (pick, count)
│   │   ├── timer.js                  # Active-play daily timer, 90s idle pause, +10m bonus
│   │   ├── pin.js                    # PIN hashing/verify & kid-proof Forgot PIN math/recovery
│   │   └── backup.js                 # Pure chunked data-URI codec, export, import & approval gate
│   ├── ai/
│   │   ├── privacy.js                # Whole-word [the child] nickname & scrubWords scrubber
│   │   └── prompt-builder.js         # Conflict-free Phase 1a guide filter + cheat sheets + schema
│   ├── audio/
│   │   ├── voice-studio.js           # Scoped clip resolution, scriptHash, MediaRecorder capture
│   │   └── player.js                 # [sound:x] / /x/ parser, AudioContext + TTS hybrid playback
│   └── ui/
│       ├── safe-text.js              # textContent / HTML escaping & {name} replacement
│       ├── visuals.js                # Picture fallback resolver (artKey -> emoji -> MISSING_PICTURE)
│       ├── parent/                   # setup.js, pin-gate.js, home.js, create.js, review.js,
│       │                             # voice-studio-ui.js, settings.js
│       └── child/                    # home.js, hub.js, lesson.js, play.js, pick-stage.js,
│                                     # count-stage.js, boss.js, times-up.js
├── assets/
│   ├── catalog.json                  # ~36 curated Starter Picture Catalog entries
│   ├── catalog/*.svg                 # Local transparent SVG pictures
│   ├── icons/                        # icon-192.png, icon-512.png, apple-touch-icon.png, *.svg
│   ├── audio/phonemes/a.mp3..z.mp3   # 26 offline pure-phoneme MP3 clips
│   └── worlds/jungle/                # theme.json, bg.svg, buddy.svg, boss-dino.svg
└── test/                             # node --test suites, fixtures/, dev play-preview.html,
                                      # dev phoneme-audition.html (all excluded from PRECACHE)
```

*(Intentionally omitted until Phase 1b/2: `js/ui/shapes.js`, `merge.js`, `provider.js`, `gemini-adapter.js`, `phoneme-splicer.js`, `tracks`/`space`/other 7 worlds, `stickers/`, `"Both"` subject, `P5`, `P9`, `C3`, `C7`, `C8`, `C9`.)*

---

### Task 1: Permanent HTTPS Hosting (GitHub Pages), Capabilities, Plain-Text Safety & Visual Resolver

**Skills to load:** `game-chef-guardrails`, `test-driven-development`, `stitch-art-and-svg-catalog`

**Files:**
- Create: `.nojekyll`
- Create: `js/capabilities.js`
- Create: `js/ui/safe-text.js`
- Create: `js/ui/visuals.js`
- Test: `test/safe-text.test.js`

**Interfaces:**
- Consumes: none.
- Produces:
  - `.nojekyll` (empty marker so GitHub Pages serves `https://cknight0518-oss.github.io/game-chef/` cleanly without Jekyll processing).
  - `js/capabilities.js`:
    - `ALL_V1_ENUMS`: frozen `{ subjects: ['reading', 'math', 'both'], modes: ['boss-quest', 'build-grow', 'story-mode'], scenes: ['garden', 'rocket', 'treehouse', 'aquarium'], storyStyles: ['storybook', 'adventure', 'bedtime'], worlds: ['meadow', 'ocean', 'space', 'city', 'snow', 'jungle', 'farm', 'castle', 'tracks', 'night'], levelTypes: ['pick', 'sort', 'order', 'spell', 'count', 'give', 'missing'] }`
    - `CAPABILITIES`: frozen `{ phase: '1a', maxProfiles: 1, subjects: ['reading', 'math'], modes: ['boss-quest'], worlds: ['jungle'], levelTypes: ['pick', 'count'], generateTypes: ['count'], shapesEnabled: false, maxPhasesPerGame: 1, maxLevelsPerGame: 1, minItemsPerLevel: 15, targetItemsForAi: 18, miniBossesEnabled: false, worldMapEnabled: false, placementWarmupEnabled: false, helperFadingEnabled: false, reviewMixEnabled: false, stickerBookEnabled: false, progressDashboardEnabled: false, deltaUpdatesEnabled: false, builtInAiChatEnabled: false, soundSplitterEnabled: false }`
  - `js/ui/safe-text.js`:
    - `escapeHtml(value: unknown) -> string`
    - `setSafeText(el: { textContent: string }, value: unknown) -> typeof el`
    - `createSafeEl(doc: Document, tag: string, opts?: { className?: string, text?: unknown, attrs?: Record<string, string> }) -> Element`
    - `resolveNickname(template: string, nickname?: string) -> string`
  - `js/ui/visuals.js`:
    - `resolveVisual(item: { artKey?: string, emoji?: string, shape?: object }, catalog: Record<string, string | { src: string }>) -> { kind: 'image', src: string } | { kind: 'emoji', emoji: string } | { kind: 'error', code: 'MISSING_PICTURE' }`

- [ ] **Step 1: Write failing test in `test/safe-text.test.js`**
  - Assert `CAPABILITIES.phase === '1a'`, `CAPABILITIES.subjects` is `['reading', 'math']` (no `'both'`), `CAPABILITIES.worlds` is `['jungle']`, `CAPABILITIES.levelTypes` is `['pick', 'count']`, `CAPABILITIES.shapesEnabled === false`, `CAPABILITIES.maxLevelsPerGame === 1`, `CAPABILITIES.minItemsPerLevel === 15`, `Object.isFrozen(CAPABILITIES) === true`, and `ALL_V1_ENUMS.worlds.length === 10` & `ALL_V1_ENUMS.levelTypes.length === 7`.
  - Assert `escapeHtml('<b><img src=x onerror=alert(1)></b> & "hi"')` escapes `<`, `>`, `&`, `"`, `'`.
  - Assert `setSafeText(mockEl, '<b><img src=x onerror=alert(1)></b>')` sets `mockEl.textContent` verbatim and throws if `innerHTML` is ever touched.
  - Assert `createSafeEl` sets `className`, safe `attrs` (ignoring `on*` keys), and literal `textContent`.
  - Assert `resolveNickname('Hi {name}! Go {NAME}!', 'Sam') === 'Hi Sam! Go Sam!'` and falls back to `'friend'` when empty/whitespace.
  - Assert `resolveVisual` priority: catalog `artKey` (both string path and `{ src }` entry) → `emoji` → `{ kind: 'error', code: 'MISSING_PICTURE' }` (never falls back to word card).
- [ ] **Step 2: Run test to verify it fails**
  - Run: `node --test test/safe-text.test.js`
  - Expected: FAIL (`ERR_MODULE_NOT_FOUND`).
- [ ] **Step 3: Implement `.nojekyll`, `js/capabilities.js`, `js/ui/safe-text.js`, and `js/ui/visuals.js`, and verify GitHub Pages hosting configuration**
  - Freeze `ALL_V1_ENUMS`, `CAPABILITIES`, and all nested arrays.
  - Confirm GitHub Pages settings for `cknight0518-oss/game-chef` (Settings → Pages → Deploy from branch `main` `/ (root)`, or document exact one-click Pages enablement step if `gh api` lacks admin permission) so the permanent HTTPS URL `https://cknight0518-oss.github.io/game-chef/` is locked before any family saves data.
- [ ] **Step 4: Run test to verify it passes**
  - Run: `node --test test/safe-text.test.js`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - Run: `git add .nojekyll js/capabilities.js js/ui/safe-text.js js/ui/visuals.js test/safe-text.test.js && git commit -m "feat: add GitHub Pages marker, Phase 1a capabilities, safe text, and visual resolver"`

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
- Consumes: none.
- Produces:
  - `assets/catalog.json`: `{ version: 1, items: { [artKey]: { id: string, label: string, emoji: string, src: string, categories: string[] } } }` (~36 keys covering continuous starters `s/m/f`, core CVC words `bug/bus/rug/cat/hat/sun/mug/fan/pig/dog`, countable items `egg/leaf/apple/berry/rock/acorn/star`, and jungle favorites `dino/trex/triceratops/volcano/fern/banana/truck`).
  - `assets/worlds/jungle/theme.json`: `{ id: 'jungle', name: 'Dinosaurs & Jungle', phase: '1a', tokens: { '--world-bg', '--world-surface', '--world-accent', '--world-ink', '--world-sun' }, slots: { bg: 'assets/worlds/jungle/bg.svg', buddy: 'assets/worlds/jungle/buddy.svg', bossDefault: 'assets/worlds/jungle/boss-dino.svg' } }`

- [ ] **Step 1: Write failing test in `test/catalog.test.js`**
  - Assert `assets/catalog.json` parses, `version === 1`, has `>= 30` entries, every entry has `id === key`, non-empty `label`, `emoji`, relative `src` starting with `assets/catalog/`, and `categories` array.
  - Assert every `src` file exists on disk, starts with `<svg`, includes `viewBox=`, and contains zero `http://`, `https://`, `<script`, or `on*=` attributes.
  - Assert `assets/worlds/jungle/theme.json` has `id === 'jungle'`, `tokens`, and all 3 `slots` paths exist on disk as clean local SVGs.
- [ ] **Step 2: Run test to verify it fails**
  - Run: `node --test test/catalog.test.js`
  - Expected: FAIL (`ENOENT` on `assets/catalog.json`).
- [ ] **Step 3: Create `assets/catalog.json`, the ~36 `assets/catalog/*.svg` illustrations, and `assets/worlds/jungle/{theme.json,bg.svg,buddy.svg,boss-dino.svg}`**
  - Warm storybook placeholder SVGs with transparent backgrounds on cards/buddy/boss so Stitch WebP/PNG drop-ins swap onto the same paths in Phase 1b with zero layout rewrite.
- [ ] **Step 4: Run test to verify it passes**
  - Run: `node --test test/catalog.test.js`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - Run: `git add assets/catalog.json assets/catalog assets/worlds/jungle test/catalog.test.js && git commit -m "feat: add starter picture catalog and jungle world theme pack"`

---

### Task 3: Deterministic Number-Question Generator (`generate` for `count`) — Balanced Choices

**Skills to load:** `game-chef-guardrails`, `test-driven-development`

**Files:**
- Create: `js/engine/generator.js`
- Test: `test/generator.test.js`

**Interfaces:**
- Consumes: `level` object shape from `SPEC.md` §5.4 and optional `catalog` map.
- Produces:
  - `countGeneratedQuestions(generate: { from: number, to: number, artKeys?: string[] } | null | undefined) -> number`
  - `expandGeneratedItems(level: object, catalog?: Record<string, { emoji?: string, label?: string }>) -> Array<object>`
  - `getEffectiveLevelItems(level: object, catalog?: Record<string, { emoji?: string, label?: string }>) -> Array<object>`

- [ ] **Step 1: Write failing test in `test/generator.test.js`**
  - Assert `countGeneratedQuestions({ from: 3, to: 10, artKeys: ['egg', 'leaf'] }) === 16`; invalid ranges (`from < 1`, `to > 20`, `from > to`, empty `artKeys`) return `0`.
  - Assert `expandGeneratedItems` on `{ id: 'lvl-1', type: 'count', generate: { from: 3, to: 10, artKeys: ['egg', 'leaf'] } }` returns `16` items with deterministic IDs including `'gen-count-egg-7'` and `'gen-count-leaf-3'`.
  - **Review Focus #2 (no middle-number giveaway):** Across those 16 generated items (`3..10`), sort each item's 3 numeric choices and record whether `targetCount` is rank `0` (lowest), `1` (middle), or `2` (highest). Assert **all three ranks (`0`, `1`, `2`) occur at least 4 times each** (roughly equal distribution—never always the middle number!), every choice triple spans consecutive close integers within `1..20`, and `targetCount` is always included.
  - Assert edge clamping: `targetCount = 1` → sorted choices `[1, 2, 3]`; `targetCount = 2` → `[1, 2, 3]` or `[2, 3, 4]`; `targetCount = 20` → `[18, 19, 20]`.
  - Assert `layout` defaults (`<= 5` `'scattered'`, `6..10` `'line'`, `> 10` `'grid'`), zero `walkthrough` property, and `getEffectiveLevelItems` passes explicit `level.items` through untouched.
- [ ] **Step 2: Run test to verify it fails**
  - Run: `node --test test/generator.test.js`
  - Expected: FAIL (`ERR_MODULE_NOT_FOUND`).
- [ ] **Step 3: Implement `js/engine/generator.js`**
  - Deterministic close-triple algorithm: for each `(artKey, n)` at sequential index `idx`, choose candidate offset `slot = idx % 3` (`0`: `[n, n+1, n+2]`, `1`: `[n-1, n, n+1]`, `2`: `[n-2, n-1, n]`), clamping the window start into `[1, 18]` so choices are always 3 unique consecutive integers inside `[1..20]` containing `n`.
- [ ] **Step 4: Run test to verify it passes**
  - Run: `node --test test/generator.test.js`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - Run: `git add js/engine/generator.js test/generator.test.js && git commit -m "feat: add deterministic count generator with balanced low/mid/high choices"`

---

### Task 4: Pure Game Checker, Forgiving JSON Extractor & Fix-Message Formatter

**Skills to load:** `game-chef-guardrails`, `test-driven-development`, `ai-prompt-reliability-qa`

**Files:**
- Create: `js/engine/checker.js`
- Test: `test/checker.test.js`

**Interfaces:**
- Consumes: `ALL_V1_ENUMS`, `CAPABILITIES` from `js/capabilities.js`; `countGeneratedQuestions`, `expandGeneratedItems` from `js/engine/generator.js`; `resolveVisual` from `js/ui/visuals.js`.
- Produces:
  - `extractJsonFromText(rawText: string) -> { ok: true, data: object, repaired: boolean } | { ok: false, error: { code: 'INVALID_JSON', path: '$', message: string } }`
  - `checkGame(input: string | object, opts?: { capabilities?: object, catalog?: Record<string, any> }) -> { ok: boolean, game: object | null, errors: Array<{ code: string, path: string, message: string }>, warnings: Array<{ code: string, path: string, message: string }> }`
  - `formatFixMessage(errors: Array<{ code: string, path: string, message: string }>, warnings?: Array<{ code: string, path: string, message: string }>) -> string`
  - `computeContentHash(gameJson: object) -> string`

- [ ] **Step 1: Write failing test in `test/checker.test.js`**
  - Valid Phase 1a `pick` (15 unique items) and `count` (`generate: { from: 3, to: 10, artKeys: ['egg', 'leaf'] }`) games return `ok: true, errors: []`.
  - **Review Focus #1 (forgiving paste):**
    - Prose-wrapped ```` ```json ```` block parses cleanly.
    - Harmless AI slips — trailing commas (`{"a": 1,}`), curly/smart quotes (`“title”`), `//` line comments outside strings, and Gemini escaped `\_` (`"boss\_quest"` / `"art\_key"`) — **auto-repair cleanly** and parse to `ok: true` with `repaired: true`.
    - Genuinely broken/truncated JSON (`{"schemaVersion": 1, "phases": [`) still returns `{ ok: false, error: { code: 'INVALID_JSON', ... } }` without throwing.
    - AI-included `walkthrough` field on any item or level is **silently stripped** from the returned `game` object (never blocks the parent, never preserved in `game`).
  - `MISSING_REQUIRED`: missing `schemaVersion`, `id`, `title`, `mode`, `world`, `phases`, `levels`, `speak`, `hint`, `why`, `lesson`.
  - `BAD_ENUM`: unknown `mode`, `world` (`'volcano'`), `subject`, `scene`, `storyStyle`, or `level.type`.
  - `UNSUPPORTED_IN_BUILD`: valid v1 features outside Phase 1a (`subject: 'both'`, `story-mode`, `build-grow`, `tracks`, `space`, `sort`, `spell`, `shape` object when `shapesEnabled: false`, 2 levels in a phase, `miniBoss`) return `UNSUPPORTED_IN_BUILD` (not `BAD_ENUM`).
  - `MISSING_PICTURE`: choice with unknown `artKey` and no backup `emoji` blocks; backup `emoji` passes; printed-word choice (`pictureOnly` falsy, no `artKey`/`emoji`) passes.
  - `DUPLICATE_ID`, `DUPLICATE_CHOICES`, `WRONG_CHOICE_COUNT`, `UNSAFE_CONTENT` (`<script>`, `<img onerror=alert(1)>`, `<b>`, `https://`, `javascript:`), `BAD_MATH` (missing/wrong `mathCheck`, simple `+`/`-` text mismatch, `count` `targetCount` `<1` or `>20` or absent from `choices`).
  - **Review Focus #2:** `TOO_FEW_ITEMS` refuses 14 unique items, accepts 15 unique, catches order-independent duplicates (same normalized `speak` + right answer + choice set), refuses `generate: { from: 1, to: 5, artKeys: ['apple', 'egg'] }` (10 items), refuses invalid boss `targetRight`.
  - Warnings (`ok` remains `true`): `POSSIBLE_SPOILER` (respects `answerSpoken: true`, exempts `spell`, ALWAYS warns when `hint` reveals answer), `BOSS_NAME_MISMATCH`, `MISSING_TIP`.
  - `formatFixMessage` returns a single plain-English copyable fix message; `computeContentHash` is deterministic across key ordering and changes on any text edit.
- [ ] **Step 2: Run test to verify it fails**
  - Run: `node --test test/checker.test.js`
  - Expected: FAIL (`ERR_MODULE_NOT_FOUND`).
- [ ] **Step 3: Implement `js/engine/checker.js`**
  - Implement string-aware repair helper inside `extractJsonFromText` (replaces curly quotes `“”`/`‘’` safely, strips `//` comments outside quoted strings, unescapes `\_`, removes trailing commas before `}`/`]`) before falling back to `INVALID_JSON`.
  - Deep-clone and strip any `walkthrough` keys before returning `game`.
  - Validate full v1 schema first, then apply `capabilities` checks emitting `UNSUPPORTED_IN_BUILD`.
- [ ] **Step 4: Run test to verify it passes**
  - Run: `node --test test/checker.test.js`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - Run: `git add js/engine/checker.js test/checker.test.js && git commit -m "feat: add forgiving JSON extractor, pure game checker, and fix formatter"`

---

### Task 5: Privacy Name Scrubber & Conflict-Free Copy/Paste Consultant Prompt Builder

**Skills to load:** `game-chef-guardrails`, `test-driven-development`, `ai-prompt-reliability-qa`

**Files:**
- Create: `js/ai/privacy.js`
- Create: `js/ai/prompt-builder.js`
- Test: `test/privacy.test.js`
- Test: `test/prompt-builder.test.js`

**Interfaces:**
- Consumes: `CAPABILITIES` from `js/capabilities.js`; repo docs (`docs/AI_CONSULTANT_GUIDE.md`, `docs/cheatsheets/GENERAL.md`, `READING.md`, `MATH.md`) and `assets/catalog.json` passed in as arguments.
- Produces:
  - `js/ai/privacy.js`:
    - `scrubChildNames(text: string, opts?: { nickname?: string, scrubWords?: string[], extraScrubWords?: string[] }) -> string`
  - `js/ai/prompt-builder.js`:
    - `filterGuideForCapabilities(guideMarkdown: string, capabilities: object) -> string` (replaces `## 3. Kit Building Blocks` in `AI_CONSULTANT_GUIDE.md` with only the active build's worlds, modes, level types, and level cap so the AI receives zero conflicting options!)
    - `buildConsultantPrompt({ subject: 'reading' | 'math', capabilities, docs, catalog }) -> string`
    - `buildReplacementPrompt({ levelTitle, currentCount, minCount, skillTag }) -> string`

- [ ] **Step 1: Write failing tests in `test/privacy.test.js` and `test/prompt-builder.test.js`**
  - `privacy.test.js`: replaces case-insensitive whole words (`"Sam"` → `"[the child]"`, `"Sam's"` → `"[the child]'s"`, `"Hi, Sam!"` → `"Hi, [the child]!"`), does NOT mangle `"sample"`/`"same"`, handles regex metacharacters, multi-word names, and both `scrubWords` + `extraScrubWords`.
  - `prompt-builder.test.js`:
    - Load real `docs/AI_CONSULTANT_GUIDE.md`, `docs/cheatsheets/{GENERAL,READING,MATH}.md`, and `assets/catalog.json`.
    - Assert Phase 1a Build Availability reminder appears in both **first 15% AND last 15%** of the prompt.
    - **Conflict-free guide check:** Assert the assembled Phase 1a prompt does **NOT** offer `build-grow`, `story-mode`, `meadow`, `ocean`, `tracks`, `space`, `sort`, `spell`, `order`, `give`, `missing`, or `shape` as available building blocks in Section 3 (lists ONLY `jungle`, `Boss Quest`, `pick`, `count`, and 1 level per game, plus 1 calm note telling the parent other modes/worlds/level types are coming later).
    - Subject `'reading'` includes `GENERAL.md` + `READING.md` and excludes `MATH.md`; subject `'math'` includes `GENERAL.md` + `MATH.md` and excludes `READING.md`.
    - Never references `'MAKE_A_GAME.md'`; references `'the schema section below'`; includes catalog `artKey` list, backup `emoji` rule, `~18` target / `>= 15` unique, `generate` `(to - from + 1) * artKeys.length >= 15`, balanced low/mid/high numeric distractors, `[sound:s]` tags (no raw `/s/` or `"Sss-un!"`), no `walkthrough`, `answerSpoken`, `mathCheck`, boss-name consistency, `{name}` JSON-only rule, and no-JSON-until-Step-2-OK gating.
    - `buildReplacementPrompt` asks clearly for the exact shortfall (plus spares) matching the level skill.
- [ ] **Step 2: Run tests to verify they fail**
  - Run: `node --test test/privacy.test.js test/prompt-builder.test.js`
  - Expected: FAIL (`ERR_MODULE_NOT_FOUND`).
- [ ] **Step 3: Implement `js/ai/privacy.js` and `js/ai/prompt-builder.js`**
  - In `filterGuideForCapabilities`, match heading `^## 3\. Kit Building Blocks[\s\S]*?(?=^## 4\.)` (multiline) and synthesize Section 3 strictly from `capabilities` (keeping `docs/AI_CONSULTANT_GUIDE.md` intact as the full-app doc on disk!).
- [ ] **Step 4: Run tests to verify they pass**
  - Run: `node --test test/privacy.test.js test/prompt-builder.test.js`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - Run: `git add js/ai/privacy.js js/ai/prompt-builder.js test/privacy.test.js test/prompt-builder.test.js && git commit -m "feat: add privacy scrubber and conflict-free consultant prompt builder"`

---

> ### ⏸️ HUMAN PAUSE GATE 1 — Real AI Prompt Smoke Test (STOP HERE!)
> **Before building any UI screens**, print or copy the prompt from `buildConsultantPrompt` for **Reading** and **Math** and run fresh conversations in **ChatGPT, Claude, and Gemini**:
> 1. Send a vague parent opener (*"Make a counting game for my 4-year-old who loves dinosaurs"*). Confirm the AI asks 2–3 warm questions first, explains Phase 1a limits kindly without offering unavailable modes/worlds, and does **not** dump JSON early.
> 2. Say OK to Step 2, copy the Step 3 JSON response, and run it through `checkGame(rawOutput, { capabilities: CAPABILITIES, catalog })`.
> 3. Confirm it passes cleanly (zero unexpected Checker failures or truncation). Tune `prompt-builder.js` now if any model trips, then ask the owner for the green light to continue to Task 6.

---

### Task 6: Sticky Mastery, No-Repeat Deck, Earned Boss Battle & App-Written Walkthrough Engine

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
    - `createInitialLevelStats() -> { status: 'not-started', masteredOnce: false, firstTryWindow: boolean[], helperWindow: boolean[], totalAttempts: number, missedItems: Record<string, number>, seenItemIds: string[], bossCleared: boolean, miniBossCleared: boolean, lastPlayedAt: string | null }`
    - `isLevelMastered(levelStats) -> boolean` (returns `true` if `levelStats.masteredOnce === true` OR `status === 'mastered'` OR last 15 window has `>= 13` trues)
    - `recordPracticeAnswer(levelStats, { itemId, firstTryCorrect, nowIso? }) -> levelStats` (pure; once `firstTryWindow` hits `13/15`, sets `masteredOnce: true` and sticky `status: 'mastered'` permanently!)
    - `isPhaseBossUnlocked(phase, levelStatsById) -> boolean`
    - `dealPracticeRound(items, levelStats, { roundLength?: number, rng?: () => number }) -> { roundItems: object[], nextSeenItemIds: string[] }`
    - `shuffleChoices(choices, rng?) -> object[]`
    - `createBossBattleState(boss, { rng? }) -> { bossId, name, targetRight, maxMisses, rightCount, misses, heartsLeft, status: 'active' | 'won' | 'kind-loss', lastFeedback: null, seenItemIds: [] }`
    - `answerBossQuestion(battleState, { isCorrect, rightAnswerText, why }) -> { state, feedback: { isCorrect, showHint: false, showWalkthrough: false, rightAnswerText, why } }`
  - `js/engine/walkthrough.js`:
    - `buildWalkthrough(levelType: string, item: object) -> { mode: 'guided-finish', steps: Array<{ speak: string, highlightTarget?: string, countIndex?: number }>, requireChildFinishTap: true }`

- [ ] **Step 1: Write failing tests in `test/mastery.test.js` and `test/walkthrough.test.js`**
  - `mastery.test.js`:
    - Sliding window caps at 15; `12/15` is NOT mastered; `13/15` IS mastered; second-try right pushes `false` and increments `missedItems[itemId]`.
    - **Review Focus #3 (Sticky Earned Boss):** Reach `13/15` → assert `isPhaseBossUnlocked` is `true` → lose boss (`3` misses) → record **5 consecutive misses** in Practice First (dropping live window to `10/15`) → assert `isLevelMastered` and `isPhaseBossUnlocked` **remain `true`**!
    - `dealPracticeRound` deals all 15 unique IDs before repeating any, avoids back-to-back duplicates on reshuffle, and biases toward missed items after full cycle.
    - `answerBossQuestion` always emits `showHint: false, showWalkthrough: false`, reveals `rightAnswerText` + `why` on miss, transitions to `'kind-loss'` on 3rd miss and `'won'` on 10th right, **ignores extra taps once `status !== 'active'`**, never reduces `targetRight`, and never mutates `levelStats`.
  - `walkthrough.test.js`:
    - `pick` walkthrough includes `why`, highlights `isCorrect` choice ID, sets `requireChildFinishTap: true`, and narrates picture-group counting when `mathCheck` is present.
    - `count` walkthrough builds `1..targetCount` slow count steps with `countIndex` and ends with `requireChildFinishTap: true`.
- [ ] **Step 2: Run tests to verify they fail**
  - Run: `node --test test/mastery.test.js test/walkthrough.test.js`
  - Expected: FAIL (`ERR_MODULE_NOT_FOUND`).
- [ ] **Step 3: Implement `js/engine/mastery.js` and `js/engine/walkthrough.js`**
  - Keep every function pure; never mutate caller inputs.
- [ ] **Step 4: Run tests to verify they pass**
  - Run: `node --test test/mastery.test.js test/walkthrough.test.js`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - Run: `git add js/engine/mastery.js js/engine/walkthrough.js test/mastery.test.js test/walkthrough.test.js && git commit -m "feat: add sticky mastery engine, boss battle state, and app walkthroughs"`

---

### Task 7: Core Playable Child Loop (`C2, C4, C5, C6`), Zero-Scroll Play CSS & Sample Fixtures *(Early Playable Slice)*

**Skills to load:** `game-chef-guardrails`, `modern-web-guidance`, `tablet-zero-scroll-qa`, `stitch-art-and-svg-catalog`

**Files:**
- Create: `css/tokens.css`
- Create: `css/play.css`
- Create: `js/ui/child/hub.js`
- Create: `js/ui/child/lesson.js`
- Create: `js/ui/child/play.js`
- Create: `js/ui/child/pick-stage.js`
- Create: `js/ui/child/count-stage.js`
- Create: `js/ui/child/boss.js`
- Create: `test/fixtures/sample-jungle-reading.json`
- Create: `test/fixtures/sample-jungle-math-count.json`
- Create: `test/play-preview.html` *(dev-only playtest harness — excluded from `sw.js` `PRECACHE` so production `index.html` never shows a mock child game)*

**Interfaces:**
- Consumes: `js/engine/{generator,mastery,walkthrough,checker}.js`, `js/ui/{safe-text,visuals}.js`, `assets/catalog.json`, `assets/worlds/jungle/theme.json`, and an injected `audio` controller (`{ playPrompt(text), playEveryday(slotKey, fallbackText), playBoss(bossId, lineKind, fallbackText), stop() }` — defaults to crisp browser TTS fallback in `play-preview.html`, then wired directly to Task 10's recorded parent clips in Task 11!).
- Produces: Real, production-ready `C2, C4, C5, C6` child play screens and zero-scroll tablet CSS (zero throwaway code).

- [ ] **Step 1: Create `css/tokens.css`, `css/play.css`, and the 2 sample fixtures (`sample-jungle-reading.json`, `sample-jungle-math-count.json`)**
  - `tokens.css`: zero external URLs; local rounded sans-serif stack (`>= 4.5:1` contrast, distinct `a/g/b/d/p/q/I/l/1`), jungle CSS tokens.
  - `play.css`: `height: 100dvh; overflow: hidden; overscroll-behavior: none; box-sizing: border-box;`, `env(safe-area-inset-*)` padding, `min-height: 0; min-width: 0;` on all grid/flex children, `grid-template-rows: auto minmax(0, 1fr) auto;`, `>= 56px × 56px` controls (`>= 72px` choices), `>= 12–16px` gaps, `touch-action: manipulation; user-select: none; -webkit-touch-callout: none;`, `pointer-events: none;` on decorative icons/SVGs inside buttons, styled pastel emoji sticker frame (`min-width/height: 64px`, `font-size: clamp(2.5rem, 8vw, 4rem)`, `line-height: 1.15`).
  - Fixtures: `sample-jungle-reading.json` (15 unique `pick` items with `pictureOnly: true` CVC items + `[sound:s]` tags + silly jungle boss) and `sample-jungle-math-count.json` (`count` level using `generate: { from: 1, to: 20, artKeys: ['egg'] }` so worst-case `20`-item layout is testable immediately). Verify both pass `checkGame` via a quick `node -e` or fixture test.
- [ ] **Step 2: Build `js/ui/child/pick-stage.js`, `count-stage.js`, `hub.js`, and `lesson.js`**
  - `pick-stage.js`: `2–3` randomly shuffled `>= 72px` choices using `resolveVisual`; **hide word label whenever `pictureOnly === true`**. All game text via `setSafeText`.
  - `count-stage.js`: renders up to `20` items fitting cleanly inside `minmax(0, 1fr)` with zero scroll; tapping an item highlights it with a soft pulse and **NEVER shows a running total**; tapping an answer choice directly works immediately (subitizing).
  - `hub.js` (`C2`): simple single-level jungle launch card showing progress (`X / 15` first tries toward boss) + Play Level + locked/unlocked Boss card (no world map).
  - `lesson.js` (`C4`): unscored, parent-skippable (`Skip lesson` icon) 3-step lesson (`Watch` → `Together` with 5 s idle nudge paused in `Parent Reads` → `Your turn`), displaying calm parent `tip` on `Together` and `Your turn`, and calling `audio.playEveryday('encourage', ...)` on lesson misses.
- [ ] **Step 3: Build `js/ui/child/play.js` (`C5`) and `js/ui/child/boss.js` (`C6`) with full parent voice hooks**
  - `play.js` (`C5`): locked `100dvh` zero-scroll shell; Repeat speaker button; quiet `Parent Reads` toggle (pauses auto-TTS and idle nudges); `Parent Confirm` buttons (`"They read it!"` / `"Let's practice it again"`) when `item.parentConfirm === true`.
  - **Parent voice hooks explicitly wired:**
    - On right answer & round clear: calls `audio.playEveryday('cheer', ...)` (rotating `cheer:0`, `cheer:1`, `cheer:2`) followed by the short `why` celebration strip!
    - On 1st miss: calls `audio.playEveryday('encourage', ...)` + `item.hint`.
    - On 2nd miss: calls `audio.playEveryday('encourage', ...)` + runs `buildWalkthrough` and waits for child's finish tap (`requireChildFinishTap: true`).
  - Auto-saves progress callback after every answer; checks optional `isTimeUpPending()` **after** finishing the current question to transition calmly to `C10`.
  - `boss.js` (`C6`): silly jungle boss frame (`boss-dino.svg`), `3` gentle hearts, progress bar (`10` right), calls `audio.playBoss(boss.id, 'intro' | 'win' | 'kindLoss', ...)`. **Zero hints and zero walkthroughs.** Miss giggles, removes 1 heart, shows right answer + `why`, advances. 3rd miss keeps level mastered & boss unlocked, plays `kindLoss`, shows big **Try Again** + smaller **Practice First**. Child win plays `win` and records `bossCleared = true`.
- [ ] **Step 4: Build dev-only `test/play-preview.html` and verify zero `innerHTML` / external URLs**
  - `test/play-preview.html` loads `sample-jungle-reading.json` or `sample-jungle-math-count.json` straight into `C2 → C4 → C5 → C6` with an in-memory progress stub and simple Web Speech fallback so the owner can play it on their tablet via GitHub Pages right away.
  - Run: `rg -n "innerHTML|insertAdjacentHTML|https?://" css js/ui/child test/play-preview.html || true`
  - Expected: zero matches.
- [ ] **Step 5: Commit**
  - Run: `git add css/tokens.css css/play.css js/ui/child test/fixtures test/play-preview.html && git commit -m "feat: build core zero-scroll child play screens, boss battle, and early play preview"`

---

> ### ⏸️ HUMAN PAUSE GATE 2 — Early Playable Tablet Check (STOP HERE!)
> Push to GitHub Pages and open `https://cknight0518-oss.github.io/game-chef/test/play-preview.html` on your tablet with your son!
> - Check portrait & landscape zero-scroll (including the 20-item counting game), big touch targets, counting without a running total, 3-step lesson feel, and silly boss battle.
> - Tell the builder any feel/layout tweaks right now before moving on to Task 8.

---

### Task 8: Active-Play Daily Timer & PIN / Kid-Proof Forgot-PIN Engine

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
    - `hashSecret(value: string) -> Promise<string>` (`crypto.subtle.digest('SHA-256', ...)`)
    - `verifyPin(pin: string, storedHash: string) -> Promise<boolean>`
    - `isValidPinFormat(pin: string) -> boolean` (exactly 4 ASCII digits)
    - `generateMathChallenge(rng?: () => number) -> { a: number, b: number, prompt: string, answer: number }`
    - `verifyForgotPinChallenge({ mathChallenge, mathInput, recoveryAnswerHash, recoveryInput }) -> Promise<boolean>`

- [ ] **Step 1: Write failing tests in `test/timer.test.js` and `test/pin.test.js`**
  - `timer.test.js`: counts on `C4`/`C5`/`C6` (including while `Parent Reads` is on); does NOT count on `C1`/`C2`/`C9`/`C10`/`P1–P10`, `visible: false`, or idle `>= 90_000` ms; clamps `elapsedSeconds` to `[0, 10]`; sets `timeUpPending: true` at cap without mid-question cutoff; `grantBonusMinutes(state, 10)` adds 600 s & clears `timeUpPending`; midnight `dateKey` rollover resets seconds & bonus.
  - `pin.test.js`: validates 4-digit format, hashes & verifies PIN, generates two-digit addition with carry (`a % 10 + b % 10 >= 10`), verifies math or recovery answer without wiping data.
- [ ] **Step 2: Run tests to verify they fail**
  - Run: `node --test test/timer.test.js test/pin.test.js`
  - Expected: FAIL (`ERR_MODULE_NOT_FOUND`).
- [ ] **Step 3: Implement `js/engine/timer.js` and `js/engine/pin.js`**
- [ ] **Step 4: Run tests to verify they pass**
  - Run: `node --test test/timer.test.js test/pin.test.js`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - Run: `git add js/engine/timer.js js/engine/pin.js test/timer.test.js test/pin.test.js && git commit -m "feat: add active-play daily timer and PIN recovery engine"`

---

### Task 9: IndexedDB Persistence Layer & Pure Backup/Export/Import Engine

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
    - `buildSingleGameExport({ game, voiceClips?, includeVoices? }) -> object` (**defaults `includeVoices: false`** so families don't accidentally share their voices when sending a game to a friend!)
    - `buildFullBackupExport({ settings, profiles, games, progress, playSessions, voiceClips, includeVoices? }) -> object` (**defaults `includeVoices: true`**, strips `aiKeyEncryptedOrLocal`)
    - `prepareImport(payload, { mode: 'single-game' | 'full-backup', confirmOwnBackup?: boolean, validateGame, decodeAudio? }) -> Promise<{ ok: boolean, games, profiles, progress, playSessions, settings, voiceClips, incompatibleClips: Array<{ id, slotKey, mimeType }>, errors: Array<object> }>`
    - `applyImport(adapter, prepared, { mode, overwriteIds? }) -> Promise<{ writtenGames: number, writtenClips: number }>` (single-game NEVER clears stores)
  - `js/db.js`:
    - Opens `game-chef-db` (version 1) with 6 `keyPath: 'id'` stores: `settings`, `profiles`, `games`, `voiceClips` (stores `data: ArrayBuffer` + `mimeType`), `progress`, `playSessions`.
    - Handles `db.onversionchange`, `req.onblocked`, `QuotaExceededError`, `requestPersistentStorageIfNeeded(nav?)`, `markBackupDirty()`, `markBackupClean()`, `createDbBackupAdapter()`.

- [ ] **Step 1: Write failing test in `test/backup.test.js`**
  - Round-trip a `120 KB` `ArrayBuffer` with `mime = 'audio/mp4;codecs=mp4a.40.2'` through `bytesToDataUri`/`dataUriToBytes`.
  - **Review Focus #4 (export defaults):**
    - `buildSingleGameExport({ game, voiceClips })` (no `includeVoices` option) returns `voiceClips: []` (**OFF by default**); passing `includeVoices: true` embeds the game's clips.
    - `buildFullBackupExport({ settings, profiles, games, progress, playSessions, voiceClips })` (no `includeVoices` option) embeds all voice clips (**ON by default**) and strips `settings.aiKeyEncryptedOrLocal`.
    - `isLargeExport` returns `true` above `5 MB`.
  - **Review Focus #4 (import safety & cross-device clips):**
    - Single-game import preserves existing games/clips in adapter, validates via `validateGame`, and forces `status: 'needs-review', approvedAt: null, approvedHash: null`.
    - Full backup restore onto empty adapter works with and without voices; keeps `approved` ONLY when `confirmOwnBackup: true` (else demotes all games to `needs-review`).
    - Undecodable cross-OS clip (mock `decodeAudio` rejecting `'audio/webm;codecs=opus'`) flags `incompatibleClips`, skips broken clip, and completes the rest cleanly on **both** `single-game` and `full-backup` imports.
    - Invalid game JSON aborts `prepareImport` with `ok: false` before any adapter write.
- [ ] **Step 2: Run test to verify it fails**
  - Run: `node --test test/backup.test.js`
  - Expected: FAIL (`ERR_MODULE_NOT_FOUND`).
- [ ] **Step 3: Implement `js/engine/backup.js` and `js/db.js`**
  - Decode all base64 URIs synchronously **before** opening any `readwrite` IDB transaction; pass `ab.slice(0)` to `decodeAudio`.
- [ ] **Step 4: Run test to verify it passes**
  - Run: `node --test test/backup.test.js`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - Run: `git add js/db.js js/engine/backup.js test/backup.test.js && git commit -m "feat: add IndexedDB wrapper and pure backup/import engine"`

---

### Task 10: Offline Phoneme Clips (`a–z`), Voice Studio Logic & Hybrid `[sound:x]` Audio Player

**Skills to load:** `game-chef-guardrails`, `browser-audio-and-phonics`, `test-driven-development`

**Files:**
- Create: `assets/audio/phonemes/a.mp3` .. `z.mp3` (26 mono 44.1 kHz 64 kbps CBR clips, `-16 LUFS`, 15 ms anti-click pad)
- Create: `js/audio/voice-studio.js`
- Create: `js/audio/player.js`
- Create: `test/phoneme-audition.html` *(dev-only 26-button tap-to-listen audition page — excluded from `PRECACHE`)*
- Test: `test/voice.test.js`
- Test: `test/audio.test.js`

**Interfaces:**
- Consumes: `computeContentHash` from `js/engine/checker.js`; `js/db.js` clip format `{ id, scope, profileId?, gameId?, bossId?, slotKey, scriptHash?, mimeType, data: ArrayBuffer, durationMs, updatedAt }`.
- Produces:
  - `js/audio/voice-studio.js`:
    - `MAX_CLIP_MS = 12000`, `MIN_CLIP_MS = 150`, `CODEC_PRIORITY = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm']`, `EVERYDAY_SLOTS = ['greeting', 'cheer:0', 'cheer:1', 'cheer:2', 'encourage', 'goodbye']`
    - `voiceClipId({ scope, profileId?, gameId?, slotKey }) -> string`
    - `computeScriptHash(text: string) -> string`
    - `pickMediaRecorderMimeType(isTypeSupported: (mime: string) => boolean) -> string`
    - `resolveEverydayClip(clips, { profileId, gameId, slotKey }) -> clip | null` (game override → child everyday → `null`)
    - `pickNextCheerSlot(clips, { profileId, gameId, lastIndex? }) -> { slotKey: string, clip: clip | null, nextIndex: number }` (rotates across recorded `cheer:0..2` clips!)
    - `resolveBossClip(clips, { gameId, bossId, lineKind: 'intro' | 'win' | 'kindLoss', currentScript }) -> { clip: clip | null, stale: boolean }`
    - `resolvePhonemeClip(clips, key: string) -> { source: 'family', clip } | { source: 'shipped', src: string }`
    - `createVoiceRecorder({ onStop, onError }) -> { start(), stop(), isRecording() }` (requests mic on `start()` only, no timeslice, 12 s cap, stops all mic tracks in both `onstop` and `onerror`, rejects `<150 ms` or 0 bytes, plain-English error states)
  - `js/audio/player.js`:
    - `parsePrompt(text: string) -> Array<{ type: 'tts', text: string } | { type: 'sound', id: string }>`
    - `unlockAudio(ctx?) -> AudioContext | null`
    - `verifyAudioDecodable(ctx, arrayBuffer) -> Promise<boolean>` (`arrayBuffer.slice(0)`)
    - `createAudioPlayer({ getClipBuffer, speakChunk, onNoTts }) -> { unlock(), playPrompt(text), playClipBuffer(buf), stop() }`

- [ ] **Step 1: Write failing tests in `test/voice.test.js` and `test/audio.test.js`**
  - `voice.test.js`:
    - `pickMediaRecorderMimeType` prefers `audio/mp4;codecs=mp4a.40.2` → `audio/mp4` → `audio/webm;codecs=opus` → `audio/webm` → `''`.
    - `resolveEverydayClip` returns game override first, then child everyday clip in a **second game without re-recording**, then `null`.
    - `pickNextCheerSlot` rotates across recorded `cheer:0..2` clips cleanly without repeating the same clip back-to-back when 2+ cheers exist.
    - `resolveBossClip` returns strictly `boss:<bossId>:<lineKind>` and flags `stale: true` when boss name/line hash changes.
    - `resolvePhonemeClip` prefers family recording over shipped `assets/audio/phonemes/<key>.mp3`.
    - All 26 files `assets/audio/phonemes/a.mp3`..`z.mp3` exist on disk and are non-empty (`> 500` bytes).
  - `audio.test.js`:
    - **Review Focus #3:** Calling `parsePrompt('Listen: [sound:s]. Sun starts with [sound:s].')` twice in a row returns identical arrays (no stateful `/g` bug); normalizes raw `/s/` and blends `[sound:s] [sound:u] [sound:n]`.
    - `createAudioPlayer.playPrompt` cancels stale generations cleanly, plays TTS + sound clips in order, invokes `onNoTts` when TTS unavailable while still playing `[sound:*]` clips, and yields `50 ms` only when cancelling active speech.
- [ ] **Step 2: Run tests to verify they fail**
  - Run: `node --test test/voice.test.js test/audio.test.js`
  - Expected: FAIL (`ERR_MODULE_NOT_FOUND` and missing `.mp3` files).
- [ ] **Step 3: Implement `js/audio/voice-studio.js`, `js/audio/player.js`, generate the 26 `assets/audio/phonemes/a.mp3..z.mp3` clips, and create `test/phoneme-audition.html`**
  - In `player.js`, hold a strong reference to active `SpeechSynthesisUtterance`, wait once for `onvoiceschanged` (500 ms timeout), prefer `v.localService && v.lang.startsWith('en')`, add watchdog timeout `Math.max(4000, text.length * 140)`, and call `speechSynthesis.cancel()` only when `speaking || pending`.
  - Generate crisp offline mono 44.1 kHz 64 kbps CBR MP3 clips (`-16 LUFS`, 15 ms pad) for all 26 letters (`a–z`).
- [ ] **Step 4: Run tests to verify they pass**
  - Run: `node --test test/voice.test.js test/audio.test.js`
  - Expected: PASS.
- [ ] **Step 5: Commit**
  - Run: `git add assets/audio/phonemes js/audio/voice-studio.js js/audio/player.js test/phoneme-audition.html test/voice.test.js test/audio.test.js && git commit -m "feat: add Voice Studio logic, hybrid phoneme audio player, and 26 offline clips"`

---

> ### ⏸️ HUMAN PAUSE GATE 3 — Listen to All 26 Shipped Letter Sounds (STOP HERE!)
> Automated tests can only confirm the files exist—they cannot hear whether `/b/` accidentally says `"buh"`!
> - Open `test/phoneme-audition.html` (locally or on GitHub Pages) and tap through all 26 letters **`a–z`**, paying special attention to stop sounds **`b, d, p, t, k, g`**.
> - Replace any clip that adds `"uh"` or sounds robotic before continuing to Task 11.

---

### Task 11: Production App Shell, Onboarding, PIN Gate, Parent Studio (`P1–P4, P6–P8, P10`) & Child Home / Time's Up (`C1, C10`)

**Skills to load:** `game-chef-guardrails`, `modern-web-guidance`, `tablet-zero-scroll-qa`, `browser-audio-and-phonics`, `offline-pwa-and-indexeddb`, `stitch-art-and-svg-catalog`

**Files:**
- Create: `index.html`
- Create: `css/app.css`
- Create: `js/main.js`
- Create: `js/ui/parent/setup.js`
- Create: `js/ui/parent/pin-gate.js`
- Create: `js/ui/parent/home.js`
- Create: `js/ui/parent/create.js`
- Create: `js/ui/parent/review.js`
- Create: `js/ui/parent/voice-studio-ui.js`
- Create: `js/ui/parent/settings.js`
- Create: `js/ui/child/home.js`
- Create: `js/ui/child/times-up.js`

**Interfaces:**
- Consumes: all modules from Tasks 1–10 (`capabilities`, `db`, `generator`, `checker`, `mastery`, `walkthrough`, `timer`, `pin`, `backup`, `privacy`, `prompt-builder`, `voice-studio`, `player`, `safe-text`, `visuals`, and `js/ui/child/{hub,lesson,play,pick-stage,count-stage,boss}.js`).
- Produces: Complete production Phase 1a app (`index.html` → `js/main.js`) connecting onboarding, Parent Studio, full Voice Studio playback, active-play daily timer, and Child Play.

- [ ] **Step 1: Create `index.html`, `css/app.css`, `js/main.js`, `js/ui/parent/setup.js`, `pin-gate.js`, and `home.js`**
  - `index.html`: links relative `./css/tokens.css`, `./css/app.css`, `./css/play.css`, `./manifest.webmanifest`, `<link rel="apple-touch-icon" href="./assets/icons/apple-touch-icon.png">`, and `<script type="module" src="./js/main.js"></script>`. Zero external URLs.
  - First-time launch flows Welcome → 4-digit PIN (+ optional recovery question) → Create 1 Child Profile (nickname, rough age band, buddy avatar, default `30` min daily cap) → `P1. Parent Studio Home` (never a mock child game).
  - Relaunch with `>= 1` approved game lands on `C1. Child Home`; 2 s press-and-hold **Grown-ups** opens `pin-gate.js` (with kid-proof 5 s hold **Forgot PIN?** math/recovery reset that preserves games & voice recordings).
  - `P1` shows quiet **Back up now** card when `hasUnsavedBackupChanges` is `true` (never pop-ups), primary **Make a Game**, game list (`Approved`, `Needs Review`), **Voice Studio**, **Settings & Backups**, **Hand to Child**, and **Update Ready** button when `sw.js` has a waiting worker (`'SKIP_WAITING'`). No sibling switcher, no `P9`.
- [ ] **Step 2: Build `create.js` (`P3`, `P4`, `P7`) and `review.js` (`P8`)**
  - `P3`: shows **Early Reading** and **Early Math** only (`"Both"` hidden in Phase 1a per `CAPABILITIES.subjects`) + plain-English privacy disclosure.
  - `P4`: fetches local `docs/AI_CONSULTANT_GUIDE.md`, selected cheat sheet(s), and `assets/catalog.json`, calls `buildConsultantPrompt`, provides Copy (with fallback selectable textarea), 3-bullet next steps, Paste Game JSON box, and Check Game button.
  - `P7`: plain-text Checker report (`setSafeText` everywhere) with red blocking errors, amber warnings, and one-tap **Copy Fix Message**. Unlocks **Continue to Review** when `errors.length === 0`.
  - `P8`: renders every question with `jungle` framing, catalog SVG / styled emoji, resolved `{name}`, choices, hint, `why`, and `tip`; shows word **under picture on `pictureOnly: true` items in Parent Review only**; shows range/pictures/samples on `generate` levels; inline text edit (no `walkthrough` field); delete non-story item blocked below 15 unique items with Copy AI Replacement Request (`buildReplacementPrompt`); any edit re-runs `checkGame` and clears the mandatory approval checkbox; **Save Game** stores `approvedHash`, sets `status: 'approved'`, calls `requestPersistentStorageIfNeeded()`, marks backup dirty, and invites parent to Voice Studio.
- [ ] **Step 3: Build `voice-studio-ui.js` (`P6`) and `settings.js` (`P10`)**
  - `P6`: **Child's Everyday Lines** (`greeting`, `cheer:0..2`, `encourage`, `goodbye` — reused across games + optional per-game override), **This Game's Boss** (`introLine`, `winLine` *when child wins*, `kindLossLine` beside that boss's name & picture + stale re-record prompt), and **Family Letter Sounds** (tap-by-tap with pronunciation tips, no sound splitter). Record / Stop / Play / Re-record / Use App Voice, live duration meter, byte size, plain-English mic errors.
  - `P10`: today's remaining active minutes + **`+10 minutes`** button; default daily cap editor; Change PIN & Forgot PIN recovery; persistent storage status; **Export Full Family Backup** (voices **ON by default**, estimated MB, amber warning `> 5 MB`) and **Share Single Game** (voices **OFF by default**, toggleable); **Import `.json`** (overwrite confirm, own-backup confirm, single-game forced to `needs-review` → `P8`, incompatible-clip warning); Clear Device Data; Built-In AI Chat placeholder (*Switched off until provider terms are settled*).
- [ ] **Step 4: Build `js/ui/child/home.js` (`C1`) and `times-up.js` (`C10`) and wire full audio + timer in `js/main.js`**
  - `C1`: approved games only, child avatar + local nickname + plays `greeting` clip, remaining-time ring, 2 s press-and-hold **Grown-ups**, zero backup cards/sibling switchers, friendly *"A grown-up is building your game!"* when 0 approved games exist.
  - `C10`: plays `goodbye` clip (game override → child everyday → app voice), friendly break card, press-and-hold **Grown-ups**.
  - Wire `js/main.js` audio controller into `C1`, `C2`, `C4`, `C5`, `C6`, `C10` so **every recorded parent voice slot plays live** (`greeting`, rotating `cheer:0..2`, `encourage`, `boss:<bossId>:*`, `goodbye`, and `phoneme:<key>`). Unlock shared `AudioContext` on first `pointerdown`. Wire active-play timer to `pointerdown`, `visibilitychange`, and active screens (`C4`/`C5`/`C6`).
- [ ] **Step 5: Verify no external links or `innerHTML` slipped in, and run tests**
  - Run: `rg -n "innerHTML|insertAdjacentHTML|https?://" index.html css js || true` and `npm test`
  - Expected: zero `innerHTML`/external links in app shell/CSS/UI (only Checker regex patterns in `checker.js`), all tests PASS.
- [ ] **Step 6: Commit**
  - Run: `git add index.html css/app.css js/main.js js/ui/parent js/ui/child/home.js js/ui/child/times-up.js && git commit -m "feat: build production app shell, Parent Studio, Child Home, and live voice/timer wiring"`

---

> ### ⏸️ HUMAN PAUSE GATE 4 — Full Parent-to-Child Flow on Your Tablet (STOP HERE!)
> Push to GitHub Pages (`https://cknight0518-oss.github.io/game-chef/`) and run the full real-parent flow on your tablet:
> - Set PIN → create child profile → copy prompt → make a game in ChatGPT/Claude/Gemini → paste → review & approve → record greeting, cheers, encourage, boss lines, and a few letter sounds → hand tablet to child and confirm you hear your cheers and encouragement during play!
> - Share any rough edges before we lock in the offline Service Worker & final QA in Task 12.

---

### Task 12: Offline PWA (`manifest.webmanifest`, PNG + SVG Icons, `sw.js`), Two-Way Cache Test & 6-Viewport Browser QA

**Skills to load:** `game-chef-guardrails`, `offline-pwa-and-indexeddb`, `tablet-zero-scroll-qa`, `verification-before-completion`

**Files:**
- Create: `manifest.webmanifest`
- Create: `assets/icons/icon-192.png`
- Create: `assets/icons/icon-512.png`
- Create: `assets/icons/apple-touch-icon.png`
- Create: `assets/icons/icon-192.svg`
- Create: `assets/icons/icon-512.svg`
- Create: `sw.js`
- Test: `test/pwa.test.js`

**Interfaces:**
- Consumes: complete Phase 1a runtime file tree + `checkGame` (`js/engine/checker.js`) + `CAPABILITIES` (`js/capabilities.js`) + `assets/catalog.json`.
- Produces: installable, Airplane-Mode-verified PWA with two-way `PRECACHE` completeness test and verified 6-viewport browser QA.

- [ ] **Step 1: Create PNG + SVG app icons, `manifest.webmanifest`, and `sw.js`**
  - Generate crisp local `192×192`, `512×512`, and `180×180` (`apple-touch-icon.png`) PNG icons alongside SVG icons in `assets/icons/` (MDN PWA compatibility for Android Chrome & iOS Safari).
  - `manifest.webmanifest`: relative `start_url: "./"`, `scope: "./"`, `display: "standalone"`, `orientation: "any"`, listing both PNG (`192×192`, `512×512`) and SVG icons.
  - `sw.js`: `CACHE_NAME = 'game-chef-v1'`; `PRECACHE` lists every runtime file (`./`, `./index.html`, `./manifest.webmanifest`, `./css/*`, `./js/**/*.js`, `./assets/catalog.json`, `./assets/catalog/*.svg`, `./assets/worlds/jungle/*`, `./assets/audio/phonemes/a.mp3..z.mp3`, `./assets/icons/*`, `./docs/AI_CONSULTANT_GUIDE.md`, `./docs/cheatsheets/{GENERAL,READING,MATH}.md`) using relative `./` paths. Never call `skipWaiting()` unconditionally in `install`; listen for `'SKIP_WAITING'` message; delete old caches on `activate`; serve navigations via `caches.match('./index.html', { ignoreSearch: true }).then(r => r || fetch(e.request))`.
- [ ] **Step 2: Write failing test in `test/pwa.test.js`**
  - **Review Focus #5 (two-way `PRECACHE` completeness):**
    1. Every entry in `sw.js` `PRECACHE` starts with `./`, has no `http`/`https`, and exists on disk.
    2. Walk `index.html`, `manifest.webmanifest`, `css/`, `js/`, `assets/`, `docs/AI_CONSULTANT_GUIDE.md`, and `docs/cheatsheets/*.md` on disk and assert **zero runtime app files are missing from `PRECACHE`** (so a forgotten file can never break Airplane Mode!).
  - Assert `manifest.webmanifest` uses relative `./`, includes both PNG (`192x192`, `512x512`) and SVG icons, and all referenced icon files exist on disk.
  - Assert zero `http://`/`https://` runtime asset links exist in `index.html` or `css/*.css`, and zero `innerHTML`/`insertAdjacentHTML` calls exist under `js/`.
  - Assert both sample fixtures in `test/fixtures/` pass `checkGame(..., { capabilities: CAPABILITIES, catalog })` with `ok: true, errors: []`.
- [ ] **Step 3: Run full automated test suite**
  - Run: `npm test`
  - Expected: PASS across every test file (`safe-text`, `catalog`, `generator`, `checker`, `privacy`, `prompt-builder`, `mastery`, `walkthrough`, `timer`, `pin`, `backup`, `voice`, `audio`, `pwa`), 0 failures.
- [ ] **Step 4: Run live local browser QA across all 6 required viewports (`tablet-zero-scroll-qa`)**
  - Serve repo statically (`python3 -m http.server 8080`) and verify via browser subagent:
    - First launch opens Welcome → PIN → 1 Child Profile → `P1` (zero mock child game).
    - Import both sample fixtures: confirm single-game import lands in `needs-review` (invisible on `C1` until approved); confirm `pictureOnly` shows word under picture in `P8` and **hides it on `C5`**.
    - Inject `<b><img src=x onerror=alert(1)></b>` via `P8` inline edit → verify literal plain-text rendering in `P8` and `C5` (zero alert, zero bold/img DOM node).
    - **Review Focus #5:** Verify `scrollHeight <= innerHeight`, `scrollWidth <= innerWidth`, zero overlapping boxes, and all child controls `>= 56px × 56px` on `1024×600`, `1280×800`, `768×1024`, `800×1280`, `360×640`, `430×932` — **including the worst-case `20`-item `count` screen** (no running total badge; direct choice tap works).
    - Confirm `C1` has zero backup prompts and zero sibling switchers; confirm `sw.js` registers cleanly and reloads offline with zero failed network requests.
- [ ] **Step 5: Commit**
  - Run: `git add manifest.webmanifest assets/icons sw.js test/pwa.test.js && git commit -m "feat: add offline PWA manifest, PNG+SVG icons, service worker, and two-way cache QA"`

---

## Final Pre-Sharing Real-Device Checklist (Before Sharing With Friends / Daycare)

- [ ] **Airplane Mode check on live GitHub Pages (`https://cknight0518-oss.github.io/game-chef/`):** Add to Home Screen on Android tablet, turn on Airplane Mode, cold-reopen app, play a full level + boss battle, hear recorded parent voices and crisp letter sounds, close & reopen, confirm progress & persistent storage held.
- [ ] **Time limit & Forgot PIN check:** Set a short daily cap, play past it (with `Parent Reads` ON and OFF), confirm soft-stop finishes the question and plays `goodbye`; test 5 s hold Forgot PIN reset and confirm zero games or voice clips are lost.
- [ ] **Backup & Share check:** Export a single game (confirm voices default **OFF**) and import on a clean browser (confirm it opens in `Needs Review`); export a Full Family Backup (confirm voices default **ON**) and restore onto a clean browser.
- [ ] **Real-child co-play test:** Play one game together with a 3–6-year-old and verify it passes the one test: *"Would the child still say, 'My mom or dad made this for me'?"*
