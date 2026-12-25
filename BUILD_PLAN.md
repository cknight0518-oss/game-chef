# Learning Game Kit (`game-chef`) — Build Plan for Review

**Date:** 2026-12-25  
**Purpose of this document:** A self-contained summary of what we're building, what's already done, our architecture and teaching rules, the 6-piece build plan, and the specific risks/questions we want sharp feedback on before writing code.

---

## 1. Context & North Star

**One-line vision:**  
> Parents make learning games for their own kid, just by talking, with an AI partner that knows the research on how young children learn.

**The single test for every feature:**  
> **"Would the child still say, 'My mom or dad made this for me'?"**

If not, leave it out. Both the **child's learning** and the **parent's joy of making the game** matter equally. An app that makes good games but takes the joy out of making them has failed.

### Who does what

| The app does | The parent does |
|---|---|
| The code | Their own voice (hello, cheers, gentle encouragement, silly boss/surprise lines) |
| The teaching steps, grounded in research | What the child loves (themes, jokes, characters, villain) |
| Questions, answers, and hints | Telling the AI what the child has learned and where they're stuck |
| Checking for mistakes | The final OK on every question before the child sees it |
| Saving and progress | Playing the game together |

### Current stage & non-goals

- **Hobby project first.** The owner built a phonics game by hand for their son (dinosaurs, monster trucks, family voices) and watched him start reading sentences at age 4. The goal is to share that experience with a few friends and daycare families first.
- **Biggest unknown:** *"I loved making a game. Will other parents? Build whatever lets us find that out soonest."*
- **Non-goals (do NOT build yet):** User accounts, backend servers, cloud sync, ads, tracking, streaks/nagging, payments, subscriptions, or school features.

---

## 2. What's Already Built (Kept)

An earlier player-first Piece 1 prototype was intentionally **scrapped** because putting a world-switcher and level-picker buttons on the child's screen made it feel like a sandbox rather than a finished gift made by a parent.

What remains in the repo (`game-chef`) is our verified research and consultant foundation:

- **North-Star Vision:** `docs/VISION.md`
- **Full Research Sources of Truth** (written from full, cover-to-cover reads of the actual PDFs—Hirsh-Pasek et al. 2015, WWC Preschool 2022, WWC Early Math 2013, WWC Foundational Reading K–3 2016, and NELP 2008—with links, printed page numbers, evidence strength, and K–3/mixed-evidence caveats):
  - `docs/TEACHING_GUIDE_GENERAL.md`
  - `docs/TEACHING_GUIDE_READING.md`
  - `docs/TEACHING_GUIDE_MATH.md`
- **Standalone AI Consultant Guide** (already stress-tested and live-roleplayed with two AI agents playing parent and consultant):
  - `docs/AI_CONSULTANT_GUIDE.md`
- **Compact Cheat Sheets** (loaded selectively per game conversation so the AI doesn't drown in all three full guides at once):
  - `docs/cheatsheets/GENERAL.md` (always loaded)
  - `docs/cheatsheets/READING.md` (loaded for reading/phonics/letters/words)
  - `docs/cheatsheets/MATH.md` (loaded for math/counting/shapes/patterns)

*(Note: `package.json` is kept with `"type": "module"` and `"test": "node --test"`.)*

---

## 3. Architecture & Product Decisions

### Platform & Device Targets
- **Offline-first static web app:** Plain HTML, CSS, and vanilla ES Modules. Zero build step, zero backend server, PWA-ready (`manifest.webmanifest` + service worker), and simple to package for Android / Play Store later.
- **Tablet-first:** Designed first for Android tablets in both portrait and landscape, and responsive on phones. Big touch targets, few words, **no vertical scrolling during a question**.

### AI Setup & Privacy
- **Parent side only:** The AI lives strictly behind a **4-digit Parent PIN**. Children never interact with an AI.
- **Provider:** Free **Gemini API** (bring-your-own key, stored locally on the device) wrapped behind a small, swappable provider adapter so another provider can be plugged in later if needed.
- **No-key fallback:** Include a Copy/Paste fallback so parents without an API key can still copy the consultant instructions + cheat sheets into any external AI chat and paste the JSON game back in.
- **Automatic name scrubber:** Before any message leaves the device for the AI, replace the child's saved nickname with `[the child]`. Show a plain-English disclosure explaining that messages sent to the AI leave the device and telling parents not to include names, schools, or personal details.
- **Local storage:** Progress and settings use a `learning-game-kit-v1` compatible storage key in `localStorage`. Parent voice recordings are stored locally in **IndexedDB**.

### Visuals & Stitch Roadmap
- Avoid an emoji-only look. Keep UI and theme presentation cleanly decoupled from studio and game logic so level screens, the **10 themed worlds** (`meadow`, `ocean`, `space`, `city`, `snow`, `jungle`, `farm`, `castle`, `tracks`, `night`), the reactive hero buddy, and **Sticker Book** rewards can be rebuilt properly with **Stitch** once the core flows work.

### Core Teaching Rules (Unchanged Contract)
- **The child does the thinking:** Never show or highlight the answer before the child has tried. Keep the child in control of the screen as much as reasonable, with gentle parent confirmation where read-aloud exercises require it.
- **3-step lessons (unscored, skippable, replayable):** Every new level starts with:
  1. **Watch** (narrated demo, controls non-interactive)
  2. **Together** (child answers; gentle pulsing nudge appears only after **6 seconds** without a tap—paused in Parent Reads mode)
  3. **Your turn** (independent try), with the parent `tip` displayed during Together and Your turn.
- **Kind error scaffolding:**
  - 1st miss: gentle tone + look-again `hint`.
  - 2nd miss: walk through how it works and let the child finish.
  - Every question ends with the right answer and a short `why`.
- **Comfort-zone start & placement:** Treat the parent interview as a *predicted* starting point, never set in stone. Start one step inside the comfort zone and offer a quick, unscored placement warm-up (up to 3 tries per level, stopping at the first miss).
- **Mastery, review & helper fading:**
  - **10-question rounds** mixing mostly the current level with gentle review of earlier completed levels.
  - **Mastery:** **13 right out of the last 15** first tries *(explicitly marked as our own design choice, not a research finding)*.
  - **Helper fading:** On questions with helper pictures, hide the helper about **50%** of the time once the child gets **4 of the last 5** right on that level (never hidden during lessons).
- **Counting, distractors & audio:**
  - Touch-to-count highlights each item, with **no running total** shown on screen.
  - Wrong choices are close to the right answer, on both sides of it when numeric, and in random order.
  - **No countdown timers** on questions.
  - Every question is read aloud with a repeat button and a **Parent Reads** (Co-Play) toggle that pauses auto-voice and the 6-second nudge while the parent and child talk.
  - Crisp **offline letter-sound phonics audio** (`/m/`, `/s/`, `/a/`—never `"muh"` or `"buh"`).

### 7 Level Types
1. `pick` — Choose 1 of 3 answers (optional picture & fading helper)
2. `sort` — Sort items into 2 or 3 labeled bins
3. `order` — Tap 3–5 pictures in the single right order
4. `spell` — Build a 2–5 letter word from letter tiles (with crisp letter-sound audio)
5. `count` — Touch each item to highlight and count (up to 20, no running total)
6. `give` — Put out N items in a tray, then tap Done
7. `missing` — Find the missing number in a row

### 3 Game Modes
1. **`boss-quest`:** Mario-style World Map across phases, animated buddy travel when a new area unlocks, silly mini-bosses (6 right / 3 kind misses), big phase bosses (10 right / 3 kind misses). Bosses are silly, never scary; 3 misses means the boss wins kindly and the child can try again anytime. Beaten bosses and unlocked areas are replayable from Home.
2. **`build-grow`:** No villains or hearts. Right answers and cleared levels add animated pieces to tappable scenes (`garden`, `rocket`, `treehouse`, `aquarium`).
3. **`story-mode`:** Interactive read-along picture book (`storybook`, `adventure`, `bedtime`). A short story beat appears with each question and answering turns the page.

### Parent Control & Ownership
- Press-and-hold + **4-digit Parent PIN** protects the Grown-ups area and AI tools.
- Local **child profiles** tied to game creation (*"Which child is this game for?"*).
- **Strictly interactive daily play time:** 30 minutes default + a `"+10 minutes"` button. Counts *only* while actively playing (never on Home, Grown-ups, or when idle). When time is up, the child finishes the current question and the game stops kindly.
- **Visual parent review + inline edit:** Renders actual illustrations/questions, lets parents edit text inline, and requires ticking *"I read every question"* before saving.
- **One-tap `.json` export/import** for backups and sharing games.

---

## 4. The 6-Piece Build Plan (Stop After Each Piece to Try)

Ordered to match the real parent-to-child journey from `docs/VISION.md` (with no separate mock child game screen up front—game play follows real game creation).

### Piece 1 — Parent Studio Shell & Parent Voice Studio *(Asset First)*
- Fresh static scaffold (`index.html`, modular CSS, `localStorage` state + **IndexedDB** voice store, PWA manifest).
- 4-digit **Parent PIN** setup/lock + local **Child Profile** (nickname stays on device, rough age).
- **Parent Voice Studio** built as a first-class reusable asset:
  - Tap-to-record **Welcome Hello**, **2–3 Cheers**, **Gentle Encouragement**, and **Silly Boss/Surprise lines**.
  - Live mic level indicator, instant playback and re-record, playful line prompts so parents don't draw a blank.
  - Local IndexedDB persistence and a clean `playVoiceSlot` playback API with automatic app-voice fallback.
- Unit tests for storage and voice-slot logic.
- *No separate mock child game screen yet—game play comes right after game creation.*

### Piece 2 — AI Partner Chat (Free Gemini API) + Safety Checker + Visual Parent Review
- Built-in parent-side **AI Consultant Chat** loading `docs/AI_CONSULTANT_GUIDE.md` + only the relevant compact cheat sheets.
- Free **Gemini API** key setup wrapped behind a swappable provider adapter, plus a **Copy/Paste fallback**.
- **Automatic `[the child]` name scrubber** + plain-English privacy disclosure showing what goes to the AI.
- Guided Step 1 → Step 2 → Step 3 flow (producing **one short playable level right away** so parents don't wait for a huge game) plus a **"Tweak or grow this game"** follow-up loop for Step 4.
- Pure **Safety Checker** (`js/checker.js` + `tests/check.test.js`):
  - **Blocks:** missing required fields, duplicate choices/items, links/HTML/code, wrong simple sums, invalid ranges/modes.
  - **Warns:** self-revealing questions/hints, repetitive patterns, age mismatches.
  - Explains problems in plain words parents can paste back to the AI (and reminds parents the checker can't verify facts, so they must read every question).
- **Visual Parent Review** with inline editing, attaching Parent Voice Studio clips, and mandatory **"I read every question"** checkbox before saving.

### Piece 3 — The Game Player & Full Teaching Engine
- Clean, gift-style **Child Game Screen** (quiet press-and-hold Grown-ups lock in the corner) that plays the approved game using the parent's recorded voice clips.
- Full 3-step lessons (`Watch` → `Together` with 6s nudge → `Your turn` + parent `tip`).
- 1st-miss hints, 2nd-miss walkthroughs, every question ending with right answer + `why`.
- Unscored comfort-zone placement warm-up (up to 3 tries per level, stopping at first miss).
- 10-question rounds with review of earlier completed levels, `13/15` first-try mastery, `4/5` helper-picture fading, read-aloud + repeat + **Parent Reads** mode.
- Starts with `pick` questions + automated scoring tests (`tests/scoring.test.js`).

### Piece 4 — All 7 Level Types + Crisp Offline Letter-Sound Audio
- Add `sort`, `order`, `spell` (with offline crisp letter-sound phonics audio), `count`, `give`, and `missing`.
- Gentle **parent confirmation** for read-aloud exercises where only a parent can verify the spoken answer (keeping the child in control of the screen as much as reasonable).
- Expanded schema validation and checker tests.

### Piece 5 — Bosses, All 3 Game Modes & Stitch Visual Upgrade
- Full `boss-quest` (Mario-style World Map across phases + parent's recorded silly boss lines), `build-grow`, and `story-mode`, plus **Sticker Book** rewards.
- Rebuild level screens and the **10 themed worlds** properly with **Stitch** dropped cleanly onto the decoupled theme/layout layer.

### Piece 6 — Multi-Child Profiles, Active-Play Time Limit, Mastery Dashboard & Backups
- Multiple local child profiles tied to game creation and separate voice clip sets.
- Strictly interactive daily time limit (`30` min default + `"+10 minutes"` today; pauses on Home, Grown-ups, or idle) + automated tests (`tests/timer.test.js`).
- **Mastery & Missed-Items Dashboard** showing per-level progress toward `13/15`, today's active minutes, and most-missed items—feeding straight into **"Tweak or grow this game"**.
- Manual starting-level picker and re-run placement warm-up.
- One-tap `.json` export/import for backups and sharing, plus offline PWA packaging check for Android later.

---

## 5. Open Questions & Risks We Want Feedback On

1. **Piece ordering vs. testing our #1 hypothesis:**  
   In this plan, Piece 1 builds the Voice Studio and Piece 2 builds AI Chat + Checker + Review, which means a parent **can't actually play the game with their child until Piece 3**. Is building the full Voice Studio and AI Chat before any playable loop the right call, or would a thinner end-to-end slice get us to a real parent/child test sooner?
2. **Audio storage & cross-device reliability:**  
   Parent voice clips live as blobs in IndexedDB. `MediaRecorder` codecs/MIME types vary across Android Chrome, iOS Safari, and desktop browsers, and IndexedDB blobs don't automatically fit inside a simple JSON export. How should we handle format fallbacks, storage limits, and backing up/exporting voice clips alongside games?
3. **Free Gemini API from a static client-side app:**  
   Calling Gemini directly from the browser raises several practical questions: CORS behavior, free-tier rate limits and model name churn, non-technical parent UX for creating/pasting an API key into `localStorage`, and **Google's Gemini API under-18 terms** (even though the AI sits strictly behind a Parent PIN and scrubs nicknames to `[the child]`).
4. **JSON schema evolution across Pieces 2–5:**  
   Games created in Piece 2 only contain a single `pick` level, while later pieces add 6 more level types, 3 game modes, bosses, story beats, build scenes, voice-slot references, and Stitch theme assets. What should we lock in the v1 JSON schema *in Piece 2* so early games never break or need painful migrations?
5. **Scope & complexity:**  
   Does anything across these 6 pieces feel overbuilt before we answer the core question—*"Will other parents actually enjoy making games with this?"* What would you cut, combine, or reorder?
6. **Child-privacy scrubber limitations:**  
   Replacing the child's saved nickname with `[the child]` only catches exact matches of the saved nickname—it won't catch misspellings, middle names, sibling names, or school names typed freehand. Should we add any lightweight client-side nudges/warnings before sending a message?
7. **Playable offline letter-sound audio:**  
   Web Speech API voices often mangle single letter sounds (saying `"bee"` or `"buh"` instead of `/b/`). What's the lightest, cleanest way to ship crisp offline English phoneme clips in a zero-build static web app?
