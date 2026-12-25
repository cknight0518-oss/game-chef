# Fresh-Start Spec Handoff — Learning Game Kit (`game-chef`)

> **Paste this into a fresh chat to create the new, full product & technical SPEC for the app.**

## What we need to do now

We are starting **fresh** on the full app specification (**`SPEC.md`**).

- **`docs/VISION.md` is the primary backbone.** Every section, flow, and decision in the new spec must align with it—especially the single test: *"Would the child still say, 'My mom or dad made this for me'?"* and the fact that **both** the child's learning and the parent's joy of making the game matter equally.
- **Incorporate the features we have decided on in prior chats** (listed in Section 3 below).
- **`docs/old spec - outdated.md` is reference-only.** You may look through it for any useful categories that still need to be written (player/JSON separation, game structure, 7 level types, teaching rules, checker, offline/tablet layout, testing), **but do not feel bound to its structure or categories.** This is a fresh start, and we need a complete, coherent spec for the real app.
- **`BUILD_PLAN.md` and `docs/superpowers/specs/2026-12-25-vision-build-plan.md` are early drafts written *before* this full spec.** Ignore them as anything final—we will rebuild the build plan *after* the new spec is locked in.
- **Before writing code or locking the spec**, read `docs/VISION.md`, `docs/AI_CONSULTANT_GUIDE.md`, and `docs/cheatsheets/`, then ask a few plain-English questions at a time to settle anything unclear or missing. (The owner is not a programmer—keep everything in plain English.)

---

## 1. What already exists in the `game-chef` repo

No app code is in the repo right now (an earlier player-first prototype was intentionally scrapped). What we kept and pushed:

- **`docs/VISION.md`** — North-star vision (references to the old `KIT_BRIEF` have been removed).
- **Verified Early-Childhood Research Guides (Sources of Truth)** — written from full, cover-to-cover reads of five authoritative reports (Hirsh-Pasek et al. 2015, WWC Preschool 2022, WWC Early Math 2013, WWC Foundational Reading K–3 2016, NELP 2008), with links, printed page numbers, evidence strength, and caveats:
  - `docs/TEACHING_GUIDE_GENERAL.md`
  - `docs/TEACHING_GUIDE_READING.md`
  - `docs/TEACHING_GUIDE_MATH.md`
- **Standalone AI Consultant Guide** — stress-tested and live-roleplayed with two AI agents playing parent and consultant:
  - `docs/AI_CONSULTANT_GUIDE.md`
  - Covers the consultant role, Kit Building Blocks, Step 1–4 conversation flow, Red-Flag Triage (no lecturing), privacy handling, automatic comfort-zone placement warm-up, Boss Quest 3-miss kindness rule, auto-save / active-play timer note, plain-language naming, and non-negotiable boundaries (never diagnose, honest claims, parent-side only).
- **Compact AI Cheat Sheets** (loaded selectively per game conversation so the AI doesn't drown in all three full guides):
  - `docs/cheatsheets/GENERAL.md` (always loaded)
  - `docs/cheatsheets/READING.md` (for early reading / phonics / letters / words)
  - `docs/cheatsheets/MATH.md` (for early math / counting / shapes / patterns)
- **`docs/old spec - outdated.md`** — the old `KIT_BRIEF.md`, kept strictly for reference.
- **`package.json`** — `"type": "module"` with `"test": "node --test"`.

---

## 2. Core vision summary (full text in `docs/VISION.md`)

- **One line:** Parents make learning games for their own kid, just by talking, with an AI partner that knows the research on how young children learn.
- **Who does what:**
  - *The app does:* code, research-backed teaching steps, questions/answers/hints, mistake checking, saving, and progress.
  - *The parent does:* their own voice (hello, cheers, gentle encouragement, silly boss/surprise lines), what the child loves, characters/villains/family jokes, saying what the child has learned and where they're stuck, the final OK on every question, and playing together.
- **Follow the child, not the age.** Ages are only rough guides.
- **Teach before testing.** Small steps, building in phases, moving on only when learned.
- **Keep the child in control of the screen as much as reasonable.**
- **Biggest unknown:** *"I loved making a game. Will other parents? Build whatever lets us find that out soonest."*
- **Not building yet:** accounts, backend servers, cloud sync, ads, tracking, streaks/nagging, payments, subscriptions, or school features.

---

## 3. Features & decisions agreed on so far (to weave into the new spec)

### Platform, Privacy & AI
- **Offline-first static web app** (HTML, CSS, vanilla ES modules, zero build step, PWA-ready and straightforward to package for Android / Play Store later). Tablet-first (Android portrait & landscape) and phone-friendly; big buttons, few words, no scrolling during a question.
- **Built-in AI Consultant (parent side only):**
  - Strictly behind the **Parent PIN**—children never talk to an AI.
  - Uses `docs/AI_CONSULTANT_GUIDE.md` + only the relevant compact cheat sheets.
  - **Free Gemini API** (bring-your-own key, stored locally) behind a swappable provider module so we can switch providers later if needed (and check Gemini's under-18 terms before wider sharing).
  - Include a **Copy/Paste fallback** for parents without an API key.
- **Automatic name scrubber:** Always scrub the child's saved nickname to **`[the child]`** before anything goes to the AI, with a plain-English disclosure explaining what leaves the device.
- **Everything else stays on the device:** local progress, child profiles, games, and recorded parent voice clips (IndexedDB).

### Parent Studio, Voice & Control
- **Parent Voice Studio (core feature, not an extra):** Parents record their own voice locally for greetings/hello, cheers, gentle encouragement, and silly boss/surprise lines. Instant playback, re-record, playful line prompts, and crisp app-voice fallback.
- **4-digit Parent PIN** (+ press-and-hold lock from the child screen) protecting the Grown-ups area and AI tools.
- **Local Child Profiles** tied to game creation (*"Which child are you designing this game for—your 3-year-old or 6-year-old?"*), each with their own games, progress, and time cap.
- **Parent Reads / Co-Play mode** (pauses auto-voice and idle nudges while parent and child read/talk together) + gentle **parent confirmation/override** for spoken/read-aloud exercises where only the parent can hear if the child read it correctly.
- **Visual Parent Review + Inline Edit:** Parents read every question (with actual art), can tweak wording or remove non-story items inline, and must tick an approval box before saving.
- **Strictly interactive daily play time:** Default 30 minutes + `+10 minutes` button; tied to *active interactive play*, never just time spent with the app open or on Home/Grown-ups.
- **Mastery & missed-items tracking + `.json` export/import** for backups and sharing games.
- **No mock child game screen up front**—game creation happens through the consult with the parent *before* handing the finished game to the child.

### Game Variety & Visuals
- **3 distinct game modes** (to prevent re-skins and keep games fresh):
  1. **Boss Quest:** Mario-style illustrated World Map across phases; beating a phase boss unlocks a new area and the buddy travels there; map reachable from Home to replay old areas; silly mini-bosses (6 right / 3 kind misses) and big phase bosses (10 right / 3 kind misses).
  2. **Build & Grow:** No villains or hearts; right answers and cleared levels add animated pieces to a scene (`garden`, `rocket`, `treehouse`, `aquarium`).
  3. **Story Mode:** Read-along picture book (`storybook`, `adventure`, `bedtime`); a short story beat appears with each question and answering turns the page.
- **10 themed worlds:** `meadow`, `ocean`, `space`, `city`, `snow`, `jungle` (dinosaurs & jungle animals), `farm`, `castle`, `tracks` (trucks & trains), `night`.
- **Visual direction:** Move away from emoji-only visuals. Plan to build proper storybook/illustrated screens and worlds with **Stitch** once the spec and core flows are settled, plus illustrated Sticker Book rewards.

### Audio & Teaching Rules
- **Crisp offline letter-sound phonics audio** (e.g., `/m/`, `/s/`, `/a/`—never `"muh"` or `"buh"`).
- **Comfort-zone start + unscored placement warm-up** (the parent interview is a *predicted* starting point, never set in stone).
- **Keep the core teaching contract** (also summarized in `docs/old spec - outdated.md`): 3-step unscored/skippable lessons (`Watch` → `Together` with delayed nudge → `Your turn`), 1st-miss hint / 2nd-miss walkthrough, right answer + short `why`, `13/15` first-try mastery (our design choice), `4/5` helper-picture fading, touch-to-count with no running total, close random-order wrong choices, no countdown timers, read-aloud + repeat button.
- **7 level types** (`pick`, `sort`, `order`, `spell`, `count`, `give`, `missing`)—feel free to refine or validate how each fits the 3 game modes.

---

## 4. Suggested topics the new `SPEC.md` should cover (not limited to these)

1. **Product goals, non-goals & success test** (how we test *"Will other parents actually enjoy making games?"* soonest).
2. **End-to-end user flows:** First-time setup → Child profile → Parent consult with AI → Parent Voice Studio → Safety check & visual review/edit → Child play → *"Tweak or grow this game"* follow-up loop.
3. **Exact screen map** (Parent Studio screens vs. Child Game screens, including the 3 game modes and Grown-ups controls).
4. **AI integration & privacy spec** (Free Gemini API client-side setup, swappable adapter, Copy/Paste fallback, prompt assembly from `AI_CONSULTANT_GUIDE.md` + cheat sheets, `[the child]` scrubbing + user nudges, Gemini under-18 terms check).
5. **Data model & v1 JSON game schema** (stable from day one across all 7 level types, 3 game modes, voice slots, placement warm-up, mastery history, backups).
6. **Parent Voice Studio & audio spec** (recording slots, IndexedDB storage, browser codec reliability, backup/export plan, crisp offline letter-sound phoneme audio).
7. **Teaching rules & adaptive engine spec** (lessons, error ladder, placement warm-up, `13/15` mastery, review mix, helper fading, parent read-aloud confirmation).
8. **Checker & parent safety gate spec** (blocking errors, warnings, plain-English fix messages, inline editing, approval flow).
9. **Visual system & Stitch integration plan** (10 worlds, Sticker Book, layout rules for tablet portrait/landscape & phone, no scrolling during a question).
10. **Active-play time limit, offline PWA & testing strategy** (what gets automated tests, manual tablet test checklist, future Android packaging path).
11. **Phased v1 vs. later breakdown** (smallest slice that proves parents love making games first).
