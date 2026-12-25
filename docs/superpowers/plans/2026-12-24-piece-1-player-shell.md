# Piece 1: Player Shell, Storybook Art, Offline Setup & Pick Level — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the runnable, offline-ready web app shell with the storybook SVG art library, illustrated themed worlds, reactive hero buddy, read-aloud + Co-Play toggle, the `pick` (1 of 3) level type, and a small built-in sample game so the owner can open and try Piece 1 immediately.

**Architecture:** Plain static HTML, CSS, and vanilla ES modules (`js/*.js`) with zero build step and a Service Worker + Web App Manifest for offline use. Pure question-building logic (`js/questions.js`) and safe text/storage helpers (`js/storage.js`) are separated from visuals (`js/art.js`, `js/worlds.js`, `js/audio.js`) and the player screen (`js/player.js`, `js/app.js`) so later pieces (lessons, scoring, other level types, modes, grown-ups, checker) plug in cleanly without rewriting Piece 1.

**Tech Stack:** HTML5, CSS3 (offline-safe rounded system typography, responsive portrait/landscape tablet-first layout), Vanilla ES Modules, Web Speech API + Web Audio API, Service Worker + Web App Manifest, Node `node --test` for pure-logic unit tests.

**Spec:** `docs/superpowers/specs/2026-12-24-learning-game-kit-design.md`

## Global Constraints
- Games are data only: never execute anything from a game object as code, and always escape all text before rendering into HTML.
- Storage key is `learning-game-kit-v1` with backward-compatible state shape (`v: 1`, `name`, `minutes`, `voice`, `sfx`, `coplay`, `cur`, `games`, `progress`, `day`).
- Never show or highlight the right answer before the child tries.
- No countdown timers on questions.
- Every question is read aloud with a prominent repeat button, plus tap-to-hear on choices and a quick Co-Play (Parent Read-Aloud) toggle.
- Designed first for Android tablets (portrait and landscape) and phones: big touch targets (≥ 48px), few words, no vertical scrolling during a question.
- Must work offline with no external font or CDN requests.

## Review Focus
- **XSS / unescaped JSON text:** Malicious or accidental HTML/script tags in `title`, `ask`, `show`, `answer`, `wrong`, `why` must render as escaped plain text, never execute.
- **Unmapped emoji fallback:** Any emoji not in `js/art.js` must still render cleanly inside a styled storybook medallion without crashing or showing broken markup.
- **No Web Speech API / offline voice:** Environments without `speechSynthesis` (or where voices fail offline) must fall back smoothly without stalling question flow.
- **Zero-scroll question viewport:** On both portrait tablet/phone and short landscape viewports (≤ 480px tall), the question bar, illustration, helper pictures, and 3 choice buttons must fit without scrolling.
- **Choice randomization & deduplication:** `pick` choices must always include the right answer plus 2 wrong choices in shuffled order, with `{name}` replaced locally (defaulting to `"friend"` when empty).

---

### Task 1: Storage, Escaping, and `pick` Question Builder (Pure Modules + Unit Tests)

**Files:**
- Create: `js/storage.js`
- Create: `js/questions.js`
- Test: `tests/questions.test.js`

**Interfaces:**
- Produces `js/storage.js`:
  - `STORAGE_KEY = "learning-game-kit-v1"`
  - `esc(text: unknown) -> string`
  - `named(text: unknown, nickname?: string) -> string`
  - `createFreshState() -> State`
  - `loadState(storage?: Storage) -> State`
  - `saveState(state: State, storage?: Storage) -> boolean`
- Produces `js/questions.js`:
  - `makePickQuestion(level, options?: { easy?: boolean, hot?: boolean, rng?: () => number }) -> Question`
  - `makeQuestion(level, options?: { easy?: boolean, hot?: boolean, rng?: () => number }) -> Question`

- [ ] **Step 1: Write failing tests in `tests/questions.test.js`**

```js
import test from "node:test";
import assert from "node:assert/strict";
import { esc, named, createFreshState } from "../js/storage.js";
import { makePickQuestion } from "../js/questions.js";

test("esc escapes HTML special characters", () => {
  assert.equal(esc('<img src=x onerror="alert(1)">'), "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
});

test("named replaces {name} locally and defaults to friend", () => {
  assert.equal(named("Hi {name}!", ""), "Hi friend!");
  assert.equal(named("Hi {name}!", "Leo"), "Hi Leo!");
});

test("makePickQuestion returns 3 choices containing the answer and never exposes unshuffled fixed order", () => {
  const level = {
    id: "legs",
    type: "pick",
    questions: [
      { ask: "How many legs?", show: "🐞", help: "🐾🐾🐾 🐾🐾🐾", answer: "6", wrong: ["2", "4", "8"], hint: "Count both sides.", why: "Insects have 6 legs." }
    ]
  };
  const q = makePickQuestion(level, { easy: false, hot: false, rng: () => 0.1 });
  assert.equal(q.type, "pick");
  assert.equal(q.ans, "6");
  assert.equal(q.ch.length, 3);
  assert.ok(q.ch.some(c => c.v === "6"));
  assert.equal(q.help, "🐾🐾🐾 🐾🐾🐾");
});

test("createFreshState preserves learning-game-kit-v1 defaults", () => {
  const s = createFreshState();
  assert.equal(s.v, 1);
  assert.equal(s.minutes, 30);
  assert.equal(s.voice, true);
  assert.equal(s.sfx, true);
  assert.equal(s.coplay, false);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/questions.test.js`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement `js/storage.js` and `js/questions.js`**

Implement the exact exported signatures in `js/storage.js` and `js/questions.js` using injectable `rng` (defaulting to `Math.random`) so tests are deterministic.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/questions.test.js`
Expected: PASS (4/4).

- [ ] **Step 5: Commit**

```bash
git add js/storage.js js/questions.js tests/questions.test.js
git commit -m "feat: add storage helpers and pick question builder with tests"
```

---

### Task 2: Storybook Art Library, Illustrated Worlds, Audio & Sample Game

**Files:**
- Create: `js/art.js`
- Create: `js/worlds.js`
- Create: `js/audio.js`
- Create: `games/garden-sample.js`

**Interfaces:**
- Consumes: `js/storage.js` (`esc`, `named`)
- Produces `js/art.js`:
  - `hasArt(symbol: string) -> boolean`
  - `renderArt(symbol: string, options?: { size?: "hero" | "card" | "small", label?: string }) -> string` (returns safe SVG HTML for mapped emoji like `🐞`, `🌻`, `🐜`, `🐝`, `🕷️`, `🐕`, `🐇`, `🦆`, `🐦`, `🐍`, `🐐`, `🦝`, `🐙`, `🐟`, `🐚`, `🚀`, `⭐`, or a styled illustrated sticker medallion fallback for unmapped symbols)
- Produces `js/worlds.js`:
  - `THEMES`: palette + illustrated layered SVG world scenes for `meadow`, `ocean`, `space`, `city`, `snow`
  - `applyWorld(themeName: string, containerEl: Element) -> void`
- Produces `js/audio.js`:
  - `createAudio(getState: () => State) -> { beep(...freqs), say(text), stop(), hasSpeech() }`
- Produces `games/garden-sample.js`:
  - Exports `GARDEN_SAMPLE_GAME` (a small, charming 1-phase `pick` sample game using meadow theme, helper pictures, and storybook-illustrated creatures so Piece 1 can be played right away)

- [ ] **Step 1: Implement `js/art.js` with bold-outlined, warm-shaded storybook SVGs and medallion fallback**
- [ ] **Step 2: Implement `js/worlds.js` with layered illustrated scenes for `meadow`, `ocean`, `space`, `city`, `snow`**
- [ ] **Step 3: Implement `js/audio.js` with gentle Web Audio tones, Web Speech read-aloud with safe timeout fallback, and Co-Play/Voice/SFX respect**
- [ ] **Step 4: Create `games/garden-sample.js` with a 2-level `pick` sample game (Garden Animals + Garden Adding with helper pictures)**
- [ ] **Step 5: Commit**

```bash
git add js/art.js js/worlds.js js/audio.js games/garden-sample.js
git commit -m "feat: add storybook SVG art library, themed worlds, audio, and sample game"
```

---

### Task 3: Offline-Ready Player Shell (`index.html`, `css/style.css`, `js/player.js`, `js/app.js`, PWA)

**Files:**
- Create: `index.html`
- Create: `css/style.css`
- Create: `js/player.js`
- Create: `js/app.js`
- Create: `manifest.webmanifest`
- Create: `sw.js`

**Interfaces:**
- Consumes: `js/storage.js`, `js/questions.js`, `js/art.js`, `js/worlds.js`, `js/audio.js`, `games/garden-sample.js`
- Produces `js/player.js`:
  - `playQuestion(containerEl, question, options) -> Promise<Question>` (renders question bar with repeat button, reactive buddy, illustrated `show`, optional `help`, 3 tactile choices with tap-to-hear in Co-Play or press, immediate gentle feedback on miss/right without revealing answers early)
- Produces `js/app.js`:
  - Boots the app, registers `sw.js`, renders Home (hero art, game title, current level card, Play button, quick Co-Play toggle), runs a Piece 1 practice round of `pick` questions, and returns to Home.

- [ ] **Step 1: Create `index.html`, `manifest.webmanifest`, and `sw.js` (caching all local assets for offline play, zero external CDN/font requests)**
- [ ] **Step 2: Create `css/style.css` with storybook styling, tactile chunky buttons, reactive buddy animations (`prefers-reduced-motion` safe), and zero-scroll responsive tablet/phone layouts (portrait + landscape)**
- [ ] **Step 3: Implement `js/player.js` and `js/app.js` wiring Home, `pick` questions, repeat-aloud, and Co-Play toggle**
- [ ] **Step 4: Run `node --test` and verify live in a local server + browser inspection (portrait & landscape)**
- [ ] **Step 5: Commit**

```bash
git add index.html css/style.css js/player.js js/app.js manifest.webmanifest sw.js
git commit -m "feat: add offline-ready player shell for Piece 1"
```
