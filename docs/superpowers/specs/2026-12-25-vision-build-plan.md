# Learning Game Kit — Vision-Aligned Build Plan

**Date:** 2026-12-25  
**Repository:** `game-chef`

---

## 1. North Star (`docs/VISION.md`)

> Parents make learning games for their own kid, just by talking, with an AI partner that knows the research on how young children learn.

Every feature and design choice must pass one test:

> **"Would the child still say, 'My mom or dad made this for me'?"**

The joy of making the game and the child's learning matter equally. The app handles the hard parts (code, research-backed teaching steps, mistake checking, saving, progress), while the parent handles the parts the child notices (their own voice, what the child loves, characters, villains, family jokes, saying what's learned or stuck, the final OK on everything, and playing together).

---

## 2. Verified Research & Consultant Foundation (Already Complete)

These documents stay untouched as the foundation for the fresh build:

- **Full Sources of Truth (cover-to-cover verified references):**
  - `docs/TEACHING_GUIDE_GENERAL.md`
  - `docs/TEACHING_GUIDE_READING.md`
  - `docs/TEACHING_GUIDE_MATH.md`
- **Standalone AI Consultant Guide (roleplay-tested):**
  - `docs/AI_CONSULTANT_GUIDE.md`
- **Compact Cheat Sheets (loaded per conversation instead of all three full guides):**
  - `docs/cheatsheets/GENERAL.md`
  - `docs/cheatsheets/READING.md`
  - `docs/cheatsheets/MATH.md`
- **North-Star Vision:**
  - `docs/VISION.md`

---

## 3. Key Architecture & Product Decisions

- **Platform & Ownership:** Offline-first static web app (HTML, CSS, and vanilla ES Modules; zero build step; PWA-ready and straightforward to package for Android / Play Store later). No user accounts, no backend server, no ads, and no tracking.
- **AI Provider (Parent Side Only):** Free **Gemini API** (bring-your-own key, stored locally on the device) wrapped behind a small swappable provider module so another provider can be plugged in later if needed, plus a **no-key Copy/Paste fallback**. The AI lives strictly behind the Parent PIN—children never talk to an AI.
- **Privacy & Local Storage:** Local-only child profile(s), recorded parent voice clips (**IndexedDB**), and progress (`learning-game-kit-v1` compatible storage key). An **automatic scrubber** replaces the child's saved nickname with `[the child]` before anything leaves the device, accompanied by a plain-English disclosure explaining what is sent to the AI.
- **Visuals & Stitch Roadmap:** Keep UI/theme presentation cleanly decoupled from studio and game logic so level screens, the **10 themed worlds** (`meadow`, `ocean`, `space`, `city`, `snow`, `jungle`, `farm`, `castle`, `tracks`, `night`), the reactive hero buddy, and **Sticker Book** rewards can be rebuilt properly with **Stitch** once the core flows work—avoiding an emoji-only look.
- **Core Teaching Rules (Unchanged Contract):**
  - **The child does the thinking:** Never show or highlight the answer before the child tries. Keep the child in control of the screen as much as reasonable, with gentle parent confirmation where read-aloud exercises require it.
  - **3-step lessons (unscored, skippable, replayable):** Every new level starts with **Watch** → **Together** (gentle pulsing nudge only after `6s` without a tap; paused in Parent Reads mode) → **Your turn**, with the parent `tip` on screen.
  - **Kind error scaffolding:** First miss gives a look-again `hint`. Second miss walks through how it works and lets the child finish. Every question ends with a right answer and a short `why`.
  - **Comfort-zone start & placement:** Treat the parent interview as a predicted starting point, start one step inside the comfort zone, and offer a quick unscored placement warm-up (up to 3 tries per level, stopping at the first miss).
  - **Mastery, review & helper fading:** `10`-question rounds mixing the current level with gentle review of earlier completed levels; mastery at **13 right out of the last 15** first tries *(our design choice, not a research finding)*; hide helper pictures about **50%** of the time once the child gets **4 of the last 5** right on that level.
  - **Counting, distractors & audio:** Touch-to-count highlights each item with no running total; wrong choices are close to the right answer on both sides in random order; no countdown timers on questions; every question is read aloud with a repeat button and a **Parent Reads** toggle, plus crisp offline letter-sound phonics audio (`/m/`, `/s/`, `/a/`—never `"muh"`).
- **7 Level Types:** `pick` (choose 1 of 3), `sort` (2–3 bins), `order` (tap 3–5 pictures in sequence), `spell` (2–5 letter tiles with crisp letter-sound audio), `count` (touch to count up to 20, no running total), `give` (put out N items + Done), `missing` (find the missing number in a row).
- **3 Game Modes:**
  - `boss-quest` — Mario-style World Map across phases, animated buddy travel when new areas unlock, silly mini-bosses (6 right / 3 kind misses), big phase bosses (10 right / 3 kind misses), replayable anytime.
  - `build-grow` — No villains or hearts; right answers and cleared levels add animated pieces to tappable scenes (`garden`, `rocket`, `treehouse`, `aquarium`).
  - `story-mode` — Read-along picture book (`storybook`, `adventure`, `bedtime`); a short story beat appears with each question and answering turns the page.
- **Parent Control & Ownership:** Press-and-hold + **4-digit Parent PIN**, local child profiles tied to game creation, strictly interactive daily play time (`30` min default + `+10` minutes button), visual parent review with inline editing and a mandatory parent-read checkbox, and one-tap `.json` export/import for backups and sharing.

---

## 4. Phased Delivery Plan (Stop After Each Piece to Try)

Ordered to match the real parent-to-child journey from `docs/VISION.md`—no mock child game screen up front; game play comes right after game creation.

1. **Piece 1 — Parent Studio Shell & Parent Voice Studio (Asset First)**
   - Fresh static scaffold (`index.html`, modular CSS, local storage + **IndexedDB** voice store, PWA manifest).
   - 4-digit **Parent PIN** + local **Child Profile** (nickname stays on device, rough age).
   - **Parent Voice Studio** built as a first-class reusable asset: tap-to-record **Welcome Hello**, **2–3 Cheers**, **Gentle Encouragement**, and **Silly Boss/Surprise lines**; live mic level indicator, instant playback & re-record, playful line prompts so parents don't draw a blank, local IndexedDB persistence, and a clean `playVoiceSlot` playback API with app-voice fallback.
   - Unit tests for storage and voice-slot logic. *(No separate mock child game screen yet—game play follows real game creation.)*

2. **Piece 2 — AI Partner Chat (Free Gemini API) + Safety Checker + Visual Parent Review**
   - Built-in parent-side **AI Consultant Chat** loading `docs/AI_CONSULTANT_GUIDE.md` + only the relevant compact cheat sheets.
   - Free **Gemini API** key setup behind a swappable provider adapter, plus a **Copy/Paste fallback**.
   - **Automatic `[the child]` name scrubber** + plain-English privacy disclosure showing what goes to the AI.
   - Guided Step 1 → Step 2 → Step 3 flow (producing **one short playable level right away**) plus a *"Tweak or grow this game"* follow-up loop.
   - Pure Safety Checker (`js/checker.js` + `tests/check.test.js`) blocking missing fields, duplicate choices, links/code, and wrong math while warning about spoilers and age mismatches.
   - **Visual Parent Review** with inline editing, attaching Parent Voice Studio clips, and mandatory *"I read every question"* approval.

3. **Piece 3 — The Game Player & Full Teaching Engine**
   - Clean, gift-style **Child Game Screen** (quiet press-and-hold Grown-ups lock in the corner) that plays the approved game using the parent's recorded voice clips.
   - Full 3-step lessons (`Watch` → `Together` with 6s nudge → `Your turn`), 1st-miss hints, 2nd-miss walkthroughs, unscored comfort-zone placement warm-up, 10-question rounds with review, `13/15` first-try mastery, `4/5` helper fading, and read-aloud + Parent Reads mode—starting with `pick` questions.
   - Automated scoring tests (`tests/scoring.test.js`).

4. **Piece 4 — All 7 Level Types + Crisp Offline Letter-Sound Audio**
   - Add `sort`, `order`, `spell` (with offline crisp letter-sound audio), `count`, `give`, and `missing`.
   - Gentle parent confirmation for read-aloud exercises where needed (keeping the child in control of the screen as much as reasonable).
   - Expanded schema and checker tests.

5. **Piece 5 — Bosses, All 3 Game Modes & Stitch Visual Upgrade**
   - Full `boss-quest` (Mario-style World Map + parent's silly boss lines), `build-grow`, and `story-mode`, plus **Sticker Book** rewards.
   - Rebuild level screens and the **10 themed worlds** properly with **Stitch** dropped cleanly onto the decoupled theme/layout layer.

6. **Piece 6 — Multi-Child Profiles, Active-Play Time Limit, Mastery Dashboard & Backups**
   - Multiple local child profiles tied to game creation and separate voice clip sets.
   - Strictly interactive daily time limit (`30` min default + `+10` minutes today; pauses on Home, Grown-ups, or idle) with automated tests (`tests/timer.test.js`).
   - **Mastery & Missed-Items Dashboard** feeding straight into *"Tweak or grow this game"*, manual starting-level picker, and re-run placement warm-up.
   - One-tap `.json` export/import and offline PWA packaging check for Android later.

---

## 5. Open Decisions to Revisit Later (From `docs/VISION.md`)

- Confirm Google's current Gemini API under-18 terms before sharing beyond personal/family testing (keeping AI strictly parent-side behind the PIN + swappable adapter protects against changes).
- What it costs per game and who pays if expanded beyond BYOK.
- First public release target (web browser vs. Android app) and final app name.
- Early-childhood educator review of the teaching guides before wider family sharing.
