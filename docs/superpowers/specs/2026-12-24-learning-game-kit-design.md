# Learning Game Kit — Design Document

**Date:** 2026-12-24  
**Repository:** `game-chef`

---

## 1. Intent and Why

Parents of children aged 3 to 6 want to make personalized learning games tailored to their child's exact interests and current skill level—without coding, accounts, servers, ads, or letting an AI generate executable code that runs in front of a child.

The kit separates the **engine** (screens, lessons, teaching rules, illustrations, game loops, mastery tracking, active-play time limit, checker) from the **content** (a single JSON block written by any AI chat and reviewed question-by-question by the parent). To ensure games actually teach well *and* stay exciting over time, the kit combines:
1. **Research-backed early-childhood pedagogy** baked into both the engine (mastery learning, scaffolding, fading helpers, spaced review, real letter-sound phonics audio) and the AI creator instructions (`MAKE_A_GAME.md` + `docs/PEDAGOGY.md`),
2. **Three genuinely different game modes** (`boss-quest`, `build-grow`, `story-mode`),
3. **A warm storybook illustrated visual system** that works 100% offline, and
4. **True parent control** (PIN-gated Grown-ups area, per-child profiles tied to game creation, parent-edit review, and one-tap `.json` file export/import).

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Preserve all core teaching rules** from `learning-game-kit.zip` without simplifying them.
- **Pedagogically sound course design:** Ground `MAKE_A_GAME.md` (and `docs/PEDAGOGY.md`) in evidence-based early-childhood frameworks (Clements & Sarama Early Math Learning Trajectories, NELP / Science of Reading for ages 3–6, Bruner's Concrete → Pictorial → Abstract progression, Vygotsky scaffolding, NAEYC Developmentally Appropriate Practice, Bloom's Mastery Learning) so AI-generated courses follow real developmental progressions.
- **Real letter-sound audio:** Include offline phoneme audio support so spelling/literacy levels speak true letter sounds (`/b/`, `/s/`, `/a/`) rather than letter names (`"bee"`).
- **Clear parent mastery tracking:** Show each level's skill goal, mastery bar toward 13/15 first tries, status, today's interactive play minutes, and most-missed items in the Grown-ups area.
- **Prettier, picture-book look (Option 1):** Built-in storybook SVG illustration library that automatically upgrades common emoji in any JSON game, paired with five true illustrated worlds, a reactive hero buddy, and an illustrated Sticker Book.
- **Three distinct game modes** (chosen per game in the JSON):
  1. **Boss Quest** (`boss-quest`, default): Mario-style illustrated World Map across phases, animated hero travel when new areas unlock, silly mini-bosses & big phase bosses, and replayable unlocked areas from Home.
  2. **Build & Grow** (`build-grow`): No villains or hearts; right answers and cleared levels add illustrated pieces to an interactive scene that comes alive at each phase finale.
  3. **Story Mode** (`story-mode`): Interactive read-along picture book for Mom/Dad and child; a short story beat appears with every question, and answering turns the page through AI-written phase chapters.
- **True parent control & co-play:**
  - Press-and-hold + **4-digit Parent PIN** for the Grown-ups area (optional setup, protects time limits and settings).
  - **Local Child Profiles** (nickname, age band `3-4`/`4-5`/`5-6`, daily play cap, own progress) integrated into the game creation flow ("Which child is this game for?") without ever sending real names to an AI.
  - **Parent Read-Aloud / Co-Play mode** (mutes auto-TTS and pauses the 6s idle nudge while parent and child talk) + tap-to-hear on choices/bins + offline voice check.
  - **Visual Parent Review + Inline Edit:** Review screen renders actual illustrations/emoji and lets parents edit a question or story beat (or toggle off non-story items) right in the app before saving.
  - **One-tap `.json` file export/import** for both full backups and individual games.
- **Offline-first & Play Store ready:** Zero server, zero build step, works offline via Service Worker + Web App Manifest, no external Google Fonts dependency.
- **Automated tests** for scoring, the daily time limit, and the checker.

### Non-Goals (Later, Not Now)
- Native Android / Play Store packaging wrapper (keep the web app clean and simple to package later).
- Payments, user accounts, cloud sync, or built-in AI API calls.
- Parent voice recording / AI voice cloning (keep `js/audio.js` modular so recorded parent voice clips can plug in later).
- Parent-uploaded custom photos from the device, or runtime switching of a game's `mode` in the UI.

### Anti-Goals (Would Make This a Failure)
- Running any code from a game file, or showing unescaped text from JSON.
- Showing or highlighting an answer before the child has tried.
- Countdown timers on questions, scary bosses, shame, ads, or tracking.
- Counting idle / Home / Grown-ups time toward the daily play cap (strictly interactive play only).
- Scrolling during a question on Android tablets (portrait or landscape) or phones.
- Breaking compatibility with the `learning-game-kit-v1` storage key or existing JSON games (like *Garden Explorers*).

---

## 3. Constraints

- **Platform:** Static HTML, CSS, and vanilla ES Modules. No build step required to run locally (`python3 -m http.server` or any static host).
- **Devices:** Designed first for Android tablets in both portrait and landscape, and responsive on phones. Big touch targets, few words, no vertical scrolling during a question.
- **Privacy:** Everything stays on the device. Optional child nickname (`{name}`) is filled in locally and never sent to an AI. Explicit privacy reminder in both `MAKE_A_GAME.md` and the Create screen.
- **Backward Compatibility:** Keep storage key `learning-game-kit-v1` and migrate/extend state cleanly (supporting both legacy single-child saves and multi-child profiles). Games without `"mode"` default to `"boss-quest"`.

---

## 4. Detailed Design

### 4.1 Core Teaching Rules (Unchanged Behavioral Contract)
- **Constants:** `ROUND = 10` (optionally `6–8` for `targetAge: "3-4"`), `CLEAR = 13`, `LAST = 15`, `MINI = 6`, `BOSS = 10`, `LIVES = 3`, `HOT = 4` (of last 5), `IDLE = 6000` ms.
- **No premature hints:** Never show or highlight the answer before the child tries.
- **Lessons (unscored, skippable, replayable):** Every new level starts with 3 steps: **Watch** (narrated demonstration, controls non-interactive, ends with "Let's try!"), **Together** (child answers, pulsing nudge appears only after 6 seconds without a tap—paused in Co-Play mode), **Your turn** (child answers independently). Grown-up `tip` shown during Together and Your turn.
- **Error handling:** First miss plays a gentle tone and speaks `hint` (makes them look again). Second miss walks through how it works (counting aloud for `count`/`give`, explaining `why` and pulsing the next target for others) and lets the child finish. Every question ends with a right answer and `why`.
- **Mastery & Scoring:** First tries only. Level clears when the last up-to-15 first-try history has at least 13 right answers (including 13/13). Replaying an already-cleared level never revokes `done: true`. Track per-item miss counts so Grown-ups can see most-missed items.
- **Practice rounds:** Mostly current level (~70%), with ~20% review from completed (non-skipped) levels in the same phase and ~10% from earlier completed phases. Avoids repeating recent questions (last 5 keys).
- **Helper fading:** On `pick` questions with `help` pictures, hide `help` ~50% of the time once the child has ≥ 4 right out of the last 5 on that level (never hidden during lessons).
- **Counting (`count`):** Child taps each item to toggle its highlight; no running numeric total is displayed.
- **Wrong choices (`near`):** Numeric distractors are close to the answer, drawn from both sides when possible, never duplicating numbers already shown on screen, in random order.
- **Audio:** No countdowns. Every question is read aloud via Web Speech API (with safe timeout fallback), plus tap-to-hear on choices/bins, a prominent repeat button, a quick **Parent Read-Aloud (Co-Play)** toggle, and offline letter-sound phonics audio for `spell`.

### 4.2 The Seven Level Types
1. `pick`: Choose 1 of 3 answers (optional `show`, optional `help`).
2. `sort`: Sort an item into 2 or 3 labeled bins.
3. `order`: Tap 3–5 pictures in the single right order.
4. `spell`: Build a 2–5 letter word from letter tiles (word letters + 2 extra distractors, never shuffled into the solved order), using letter-sound phoneme audio.
5. `count`: Count `from`–`to` items (up to 20), tap to highlight, pick from 3 close numbers.
6. `give`: Add/remove items in a tray up to `from`–`to` (up to 20), then tap Done.
7. `missing`: Find the missing number in a sequence (`from`–`to` up to 200, optional `step` 1–10).

Optional `"goal"` string on any level (up to 80 chars) and optional `"targetAge": "3-4" | "4-5" | "5-6"` on the game.

### 4.3 The Three Game Modes & JSON Schema
A game JSON may include `"mode": "boss-quest" | "build-grow" | "story-mode"` (omitting it defaults to `"boss-quest"`).

1. **Boss Quest (`boss-quest`):**
   - Requires `phase.boss: { name, show }`.
   - **Mario-style World Map:** Illustrated winding path across phases and their levels + phase boss. Beating a phase boss returns to the map, unlocks the next region, and animates the hero traveling along the path when tapped. Reachable anytime from Home for non-destructive replay.
   - **Battles:** Mini-boss (6 right, 3 misses) and Big Boss (10 right, 3 misses) with kind try-again screens.

2. **Build & Grow (`build-grow`):**
   - `phase.boss` optional. Optional `"build": { "scene": "garden" | "rocket" | "treehouse" | "aquarium" }` and optional per-phase `"milestone": { "name", "show" }`.
   - No villains or hearts. Right answers and cleared levels add visible illustrated pieces to an interactive scene.
   - Level milestones (6 first-try right) and phase finales (10 first-try right) have **no lose state**, kindly capped at 15 questions max so a struggling child exits gently (*"Great effort! Let's practice a little more and finish this part!"*). Completing a phase makes the finished scene tappable and animated.

3. **Story Mode (`story-mode`):**
   - `phase.boss` optional. Optional `"story": { "template": "storybook" | "adventure" | "bedtime" }` and per-phase `"story": { "title", "beats": [...], "ending" }`.
   - Open-book spread: a short 1–2 sentence story beat appears with every question; answering turns the page. Phase milestones/finales are kindly capped at 15 questions max and reveal the illustrated Chapter Ending spread. Completed chapters can be re-read/replayed from Book Contents on Home.

### 4.4 Early-Childhood Pedagogy & AI Creator Context
- **`docs/PEDAGOGY.md`:** Plain-English parent & educator reference distilling Clements & Sarama (Early Math Learning Trajectories), NELP / Science of Reading (ages 3–6), Bruner's CPA, Vygotsky scaffolding, NAEYC DAP, and Bloom's Mastery Learning.
- **`MAKE_A_GAME.md`:** Actionable **How to Design a Learning Course** guide distilled from `docs/PEDAGOGY.md`, plus child-profile age targeting and privacy guardrails.

### 4.5 Visual System & Worlds
- **Built-in Storybook SVG Library (`js/art.js`):** Clean, bold-outlined, warm-shaded SVG illustrations mapped from common emoji, with illustrated sticker medallions as fallback.
- **Five True Illustrated Worlds (`js/worlds.js`):** Rich layered SVG scenes for `meadow`, `ocean`, `space`, `city`, and `snow`, respecting `prefers-reduced-motion`.
- **Reactive Buddy & Illustrated Sticker Book:** Hero reacts to answers; rewards display in an illustrated Sticker Book.

### 4.6 Parent Area, Profiles, Time Limit & Ownership
- **Gate:** Press-and-hold (`1.2s`) + **4-digit Parent PIN** (set on first Grown-ups visit or changed anytime in Grown-ups).
- **Child Profiles:** Local profiles (nickname, age band `3-4`/`4-5`/`5-6`, individual daily play cap, individual progress & game shelf). When creating a new game, parent picks which child profile it's for so the copied AI instructions include the right age context (never the child's name).
- **Interactive Daily Play Time:** Default 30 min (options: Off, 10, 15, 20, 30, 45, 60 min) + "+10 minutes today". Counts **strictly during interactive play** (active round/lesson/battle, tab visible, tapped within last 60s—never on Home or Grown-ups). Uses local calendar date for midnight reset. When time is up, child finishes the current question, then sees "All done for today!".
- **Mastery & Diagnostics:** Progress table per phase/level showing skill `goal`, visual mastery bar toward 13/15, status, today's interactive minutes played, and most-missed items; 3-question-per-level starting-level check; manual starting-level selector.
- **Visual Parent Review & Inline Edit:** Checker validates JSON, renders every question/story beat/milestone with actual illustrations, lets the parent edit text inline (or toggle off non-story questions), requires ticking the parent-read box, then saves.
- **Ownership & Backup:** One-tap `.json` file export/import for both full backups and single games, alongside clipboard copy/paste.

### 4.7 Checker
- Pure module runnable in both browser and Node (`tools/check-game.js` and tests).
- Blocks invalid JSON, missing required fields, duplicate IDs/choices/items/words/bins, links or HTML/code, wrong simple equations, invalid ranges/types/mode, damaged backups.
- Warns on self-revealing questions/hints, repetitive answer patterns, duplicate boss names, phase count outside 2–4 (allows 1–8), and `targetAge` mismatches (e.g. `count > 10` or `spell` > 3 letters for `3-4`).

---

## 5. Phased Delivery Plan (Stop After Each Piece to Try)

1. **Piece 1:** Core player shell, offline PWA setup (`manifest.webmanifest`, `sw.js`), storybook SVG art (`js/art.js`) + themed worlds (`js/worlds.js`), reactive buddy, read-aloud + Co-Play toggle, `pick` level type, and a small sample game.
2. **Piece 2:** Lessons (Watch → Together with 6s nudge → Your turn), first-miss hints, second-miss walkthroughs, 10-question rounds with review, 13/15 mastery, 4/5 helper fading, + automated scoring tests (`tests/scoring.test.js`).
3. **Piece 3:** The remaining 6 level types (`sort`, `order`, `spell` with offline letter-sound phoneme audio, `count`, `give`, `missing`) + full *Garden Explorers* sample game.
4. **Piece 4:** Bosses + all 3 Game Modes — Mini-bosses, Big Bosses, Mario-style World Map (`boss-quest`), `build-grow` interactive scene builder, and `story-mode` page-turning book (with sample games for all 3 modes).
5. **Piece 5:** PIN-gated Grown-ups area, local child profiles, strictly interactive daily time limit, enhanced mastery & missed-items table, placement check, manual level picker, one-tap `.json` file backup/export/import, + automated time-limit tests (`tests/timer.test.js`).
6. **Piece 6:** Built-in **BYOK Gemini Creator Chat** inside Grown-ups (using `AI_CONSULTANT_GUIDE.md` + compact subject cheat sheets, **automatically scrubbing the child's saved name to `[the child]` before anything is sent to the AI**), plus Copy/Paste fallback (`MAKE_A_GAME.md`), guide sync script, full Checker with `targetAge` guardrails, visual parent review + inline edit/approve flow, + automated checker tests (`tests/check.test.js`).
