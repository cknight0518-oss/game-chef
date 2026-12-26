# Learning Game Kit (`game-chef`) — Full Product & Technical Specification

> **Status:** Draft v1.1 (Updated after Neon review — ready for Claude review)
> **Primary Backbone:** [`docs/VISION.md`](docs/VISION.md)
> **Verified Research Sources:** [`docs/TEACHING_GUIDE_GENERAL.md`](docs/TEACHING_GUIDE_GENERAL.md), [`docs/TEACHING_GUIDE_READING.md`](docs/TEACHING_GUIDE_READING.md), [`docs/TEACHING_GUIDE_MATH.md`](docs/TEACHING_GUIDE_MATH.md)
> **AI Consultant Guide & Cheat Sheets:** [`docs/AI_CONSULTANT_GUIDE.md`](docs/AI_CONSULTANT_GUIDE.md), [`docs/cheatsheets/GENERAL.md`](docs/cheatsheets/GENERAL.md), [`docs/cheatsheets/READING.md`](docs/cheatsheets/READING.md), [`docs/cheatsheets/MATH.md`](docs/cheatsheets/MATH.md)
> **Superseded Reference:** `docs/old spec - outdated.md` (reference only), `BUILD_PLAN.md` and `docs/superpowers/specs/2026-12-25-vision-build-plan.md` (early drafts — will be rebuilt *after* this spec is locked).

**Scope Note:** This is the **complete specification for the entire app**—all **3 game modes**, **10 illustrated worlds**, **7 level types**, **Parent Voice Studio**, **AI Consultant (Copy/Paste-first + optional swappable API)**, **Checker**, **Adaptive Teaching Engine**, **Offline PWA**, and **Android packaging path**. It includes a **Phased Rollout (Section 11)** marking what ships in **Phase 1 (the Demo)** vs. **Phase 2 (the Full App)** vs. **Later**, so we never need to write a second spec.

---

## 0. The One Test & Guiding Rule

> **One-line vision:** Parents make learning games for their own kid, just by talking, with an AI partner that knows the research on how young children learn.

Every feature, screen, and technical decision in this spec must pass **both** sides of the vision:

1. **Both people matter equally.** The child gets a game tailored to where they are, full of what they love, made by someone who loves them. The parent gets the joy of making it and watching their child play it. *An app that makes good games but drains the joy out of making them has failed.*
2. **The test for every feature:** *"Would the child still say, 'My mom or dad made this for me'?"* If not, leave it out.

| The app does | The parent does |
|---|---|
| The code & offline storage | Their own voice (hello, cheers, gentle encouragement, silly boss/surprise lines) |
| Research-backed teaching steps | What the child loves (dinosaurs, trucks, bugs, space...) |
| Questions, answers, hints & `why` lines | The characters, silly villains, and family jokes |
| Checking for mistakes & unsafe content | Saying what the child has learned and where they're stuck |
| Saving, mastery tracking & active-play time cap | The final OK on every question, and playing it together |

**Core invariants:**
- **Follow the child, not the age.** Ages 3–6 are rough guides only.
- **Teach before testing.** Small steps, building in phases, moving on only when learned.
- **Keep the child in control of the screen** as much as reasonable—never tap them through to the answer.
- **Parent-side AI only.** Children never talk to an AI or help build games.
- **Honest claims & no diagnosing.** "Based on research" means the design follows verified early-childhood guides, not that the app is clinically proven. Never promise a child will read or do math by a certain age. Always distinguish **research-backed rules** from **our own design choices** (marked `[Design Choice]` below).

---

## 1. Product Goals, Non-Goals & Success Test

### 1.1 Goals
1. **Make creation joyful and effortless** for a tired, non-technical parent—from zero to a playable first level in minutes using Copy/Paste with any AI chat they already have.
2. **Make the game unmistakably personal** via the **Parent Voice Studio**, local child nicknames, favorite themes/characters, and parent-approved questions.
3. **Honor verified early-childhood research** on every question, hint, lesson, wrong answer, and progression step.
4. **Keep family data private and local**—profiles, progress, games, and voice recordings stay on the device in IndexedDB.
5. **Run cleanly offline on tablets** (Android portrait & landscape first, phones second) with zero build step and a straightforward path to Play Store packaging later.

### 1.2 Explicit Non-Goals ("Not Building Yet")
- User accounts, login walls, or authentication servers
- Backend servers, databases, or cloud sync
- Ads, analytics, telemetry, or third-party trackers
- Streaks, daily nagging, push notifications, or "come back!" dark patterns
- Payments, subscriptions, or paywalls
- Public game libraries or marketplaces of other people's games
- School/classroom/teacher dashboards
- AI chatting directly with children
- Open-ended AI-generated code running inside the player (the player runs **data only**)

### 1.3 Anti-Goals (Would Mean Failure Even If the Code Works)
- A one-tap "generate game" button with nothing of the parent in it
- A babysitter app that encourages longer solo screen time
- An API key setup wall that scares away non-technical parents before they make a single game
- Emoji-only visuals that look like a developer prototype (final look uses illustrated storybook art via Stitch)
- Showing mock child games up front before the parent has designed one

### 1.4 The Biggest Unknown & Success Test
> *"I loved making a game. Will other parents? Build whatever lets us find that out soonest."*

**Early validation sequence:** Creator's own family → a few trusted friends → families at the creator's son's daycare.

**What counts as success (qualitative, no tracking code):**
- Friends/daycare parents complete **at least one game** using the Copy/Paste consult without asking for tech support.
- At least some parents **record their own voice** unprompted and describe enjoying the process.
- At least some parents **come back to tweak or grow** a game after playing it with their child.
- Children recognize and react to their parent's voice/jokes (*"Mom/Dad made this!"*).

---

## 2. End-to-End User Flows

### Flow A: First-Time Setup (Zero Mock Child Game Up Front)
1. Parent opens the app (web link or installed PWA on tablet/phone).
2. **Welcome Screen** explains the gift model in 2–3 warm sentences (*"You make the game. Your child plays it."*), with a plain-English **Privacy Promise** (*"Names, recordings, and progress stay on this device."*).
3. Parent sets a **4-digit Parent PIN** (a kid-gate keeping 3–6-year-olds out of Parent Studio) plus an optional local **recovery question**. If a parent ever forgets their PIN, a kid-proof **"Forgot PIN?"** flow (press-and-hold 5 seconds + grown-up math check like `17 + 26` or their recovery answer) resets the PIN **without wiping games or voice recordings**.
4. App prompts: **Create your first Child Profile** (saved local nickname, rough age band as a guide only, optional favorite buddy avatar, daily active-play time limit defaulting to `30 min`).
5. App lands directly on **Parent Studio Home** (NOT a mock child game screen) with one clear primary action: **Make a Game**.
   - *Design note:* If a child tries to enter Play Mode before any approved game exists, a friendly locked card says *"A grown-up is building your game!"* with the press-and-hold Grown-ups button.

### Flow B: Create a Game — AI Consultant (Copy/Paste-First)
1. Parent taps **Make a Game** and selects **which child** the game is for (*"Which child are you designing this game for—your 3-year-old or 6-year-old?"*).
2. Parent picks subject focus: **Early Reading**, **Early Math**, or **Both**.
3. App shows the **Consult Method** screen:
   - **Default (Primary): Copy & Paste with Any AI** — zero setup, works with ChatGPT, Claude, Gemini, etc.
   - **Secondary (Optional Upgrade in Settings): Built-In AI Chat** — bring-your-own key, subject to the Gemini under-18 terms gate (Section 4.3).
4. App displays the **Plain-English Privacy Disclosure** before copying or sending:
   - Explains that whatever the parent types in their AI chat goes to that AI provider.
   - Reminds them **not to share their child's real name, school, or personal details** (*"You can add a nickname privately on your device later"*).
   - For the built-in chat path, clearly notes that the child's saved nickname is **automatically replaced with `[the child]`** before sending.
5. Parent taps **Copy Consultant Instructions**. The app assembles a single clipboard bundle containing:
   - `AI_CONSULTANT_GUIDE.md`
   - `cheatsheets/GENERAL.md` (always)
   - `cheatsheets/READING.md` and/or `cheatsheets/MATH.md` (selected subjects only)
   - **Build Availability Block** (injected at both the top and bottom in Phase 1 Demo — explicitly lists which game modes, worlds, and level types are playable right now and tells the AI to explain this kindly to the parent!)
   - **v1 JSON Game Schema, Starter Picture Catalog & Programmatic Shapes Guide** (bundled directly as the schema section below)
   - **Start-Small & Organic Growth Rule:** Start with **one short playable level** (e.g., 1 phase × 1 level of 8–12 items) so the child can play right away without overwhelming the parent during review; consult the relevant cheat sheets—not an artificial phase/level cap—to decide how big later expansions should be.
6. Parent pastes into their AI chat and walks through the guide's **4-step conversation**:
   - **Step 1 (Discover):** 2–3 warm questions about what the child loves and a predicted starting point (with kind Red-Flag Triage, no lecturing).
   - **Step 2 (Plan & OK):** Plain-English plan (world, game mode, starting level/phase, and *why* that order) starting 1 step inside the child's comfort zone; waits for parent's yes.
   - **Step 3 (Build):** AI outputs **one valid v1 JSON game block** (with `{name}` placeholder where the child's nickname belongs).
7. Parent copies the AI's JSON response, returns to the app, and taps **Paste Game**.

### Flow C: Automated Checker + Visual Parent Review + Approval Gate
Runs **immediately on paste**—before recording voices—so a parent never spends time recording lines for a broken game file:
1. App runs the **Game Checker** (Section 8) right away:
   - **Blocking Errors:** Refuses to save. Shows plain-English explanation + a **Copy Fix Message** button the parent can paste right back to the AI.
   - **Warnings:** Allows review, highlights the exact item with a gentle amber banner.
2. **Visual Parent Review Screen** renders **every single question** with the actual world frame, Starter Picture Catalog art or SVG shape, choices, hint, `why` line, and parent `tip` (plus resolved local nickname replacing `{name}`).
3. **Inline Edit:** Parent can tweak wording (`prompt`, `speak`, `hint`, `walkthrough`, `why`, `tip`, boss/story lines) or **remove non-story items** right inside the review screen. Edits re-run the Checker automatically.
4. **Mandatory Approval Checkbox:** *"I read every question and made sure the facts and wording fit my child."* Save button remains disabled until ticked.
5. Parent taps **Save Game**. It is saved locally (IndexedDB) under the selected Child Profile and immediately invites the parent into the **Parent Voice Studio** (Flow D).

### Flow D: Parent Voice Studio (Core Feature — Celebratory Final Touch)
Right after approving and saving a game (and editable anytime from the game's card—recordings are keyed by `gameId` so tweaking/re-pasting a game later never wipes them):
1. App invites the parent warmly into the **Voice Studio** (*"Your voice is the part your child will notice most! Record a few lines before handing over the tablet."*).
2. Shows playful, ready-to-read line prompts organized by `camelCase` slot:
   - **Core slots:** `greeting` (hello), `cheer` (1–3 rotating clips), `encourage` (kind miss/hint warm-up), `goodbye` (warm time's-up stop)
   - **Mode-specific slots:**
     - `boss-quest`: `bossIntro`, `bossWin`, `bossKindLoss` (shared per game, with optional per-boss overrides)
     - `build-grow`: `pieceAdded`, `sceneComplete`
     - `story-mode`: `pageTurn`, `storyEnd`
   - **Optional Phonics Tab ("My Voice for Letter Sounds"):** Parents are also shown they can easily record their own crisp letter sounds (tap-by-tap or via a guided short recording that the app's local silence-splicer automatically splits into individual letter-sound clips—Section 6.3).
3. For each slot: big **Record**, **Stop**, **Play**, **Re-record**, and **Use App Voice** buttons.
4. Recording is **encouraged, never forced**—any unrecorded slot falls back cleanly to crisp app/device speech (or bundled offline phoneme clips for letter sounds).
5. Parent taps **Ready to Play!** (or **Skip for Now**) to hand the tablet to their child.

### Flow E: Child Play Session (Co-Play First)
1. Parent hands tablet to child on **Child Home** (shows *only* that active child's approved games, Sticker Book button, active-play time indicator, and a small **press-and-hold Grown-ups** button).
2. If the game has multiple levels and hasn't started yet (or parent triggers it), it opens with the **Comfort-Zone Placement Warm-Up** (unscored, up to 3 questions per level, stops at the first miss). Single-level starter games skip warm-up automatically and start straight in Level 1's lesson.
3. Playing a level follows the **Teaching Rules** (Section 7):
   - Unscored, skippable 3-step lesson (`Watch` → `Together` → `Your turn`)
   - Active practice round (10 questions, mixed with light review of mastered earlier levels)
   - Gentle error ladder (1st miss → hint; 2nd miss → walkthrough + let child finish; every question ends with right answer + short `why`)
   - **Parent Reads / Co-Play toggle** available quietly in the corner (pauses auto-voice and idle nudges so parent and child can read and talk together; the daily active-play timer keeps running during active questions while the 90-second idle pause stops it whenever they pause to chat).
   - **Parent Confirm / Override control** appears on spoken/read-aloud prompts where only the parent can hear the child.
4. **Mode-specific progression & celebration** (Boss Quest map + bosses / Build & Grow animated scene / Story Mode page-turn book) + **Sticker Book** milestones.
5. Progress saves **automatically after every answer**.
6. When **active-play daily limit** reaches zero: child calmly finishes the current question, a warm goodbye screen plays (parent's recorded `goodbye` clip if set), and play stops until the next day or a parent adds `+10 minutes`.

### Flow F: "Tweak or Grow This Game" Follow-Up Loop (Step 4)
1. Parent unlocks **Grown-ups** with their 4-digit PIN (or press-and-hold lock + PIN from Child Home).
2. Opens the child's **Progress & Missed Items** summary (shows mastered levels, tricky levels, and the specific items missed most—never exposing raw code).
3. Parent taps **Tweak or Grow This Game**.
4. App builds a **compact Follow-Up Prompt** (scrubbing nickname to `[the child]`) summarizing:
   - The current game JSON (or level outline)
   - Which levels are mastered (`13/15`), which are still tricky, and top missed item examples
   - A prompt telling the AI to follow **Step 4** of `AI_CONSULTANT_GUIDE.md` and **consult the relevant cheat sheets to decide how big the next expansion should be** (adjusting one notch at a time, with no artificial 2–4 phase/level limit, and preserving existing level IDs so earned progress stays intact).
5. Parent pastes into their AI chat, discusses (*"He mastered `s/m/a`, but `b/d` is tricky"*), and pastes back the updated JSON.
6. The Visual Parent Review screen **highlights changed and newly added questions at the top** (while keeping unchanged, previously-approved questions collapsed but expandable) before the parent ticks the approval checkbox and saves. **Prior mastery and recorded parent voices for unchanged IDs are preserved.**

---

## 3. Complete Screen Map

### 3.1 App Entry & Mode Split
```
[Launch]
   ├── No profiles/PIN yet → First-Time Welcome → Set 4-Digit PIN → Create Child Profile → Parent Studio Home
   └── Setup complete → Child Home (default on relaunch for quick play)
                           └── Press-and-Hold "Grown-ups" (2s) + 4-Digit PIN → Parent Studio Home
```
*Rule:* First-time launch lands in **Parent Studio** (never a mock child game). Once a child has at least one approved game, relaunching lands cleanly on **Child Home** for that last-active child.

### 3.2 Parent Studio Screens (All Behind 4-Digit PIN)

| Screen | Purpose & Key Controls |
|---|---|
| **P1. Parent Studio Home** | **Quick Child Profile Switcher** at the top (intentional co-play design: switching siblings happens here behind the Parent PIN so a younger sibling cannot accidentally play on an older sibling's profile; parent unlocks PIN, taps sibling's name, taps **Hand to Child**), primary **Make a Game** button, list of this child's games (status: *Approved*, *Needs Review*, *Voice Ready*), quick links to **Progress**, **Settings & Backups**, and **Hand to Child**. |
| **P2. Child Profile Manager** | Add/edit local child profiles (nickname, rough age band, buddy avatar, default daily active-play limit). No real-name requirement. |
| **P3. Make a Game — Setup** | Choose child profile → choose subject (`Reading`, `Math`, `Both`) → plain-English privacy disclosure → choose **Copy & Paste (Default)** or **Built-In AI Chat (Optional)** if enabled. |
| **P4. Copy/Paste Consultant Hub** | One-tap **Copy Consultant Instructions** (bundles guide + relevant cheat sheets + build availability notice + schema & picture catalog), short 4-step checklist, **Paste Game JSON** box, **Check Game** button. |
| **P5. Built-In AI Chat** *(Optional upgrade)* | Clean parent-only chat UI wired through the swappable AI adapter (Section 4.3). Shows active `[the child]` privacy scrubber badge, demo availability banner, and **Send JSON to Checker** action when the AI finishes. |
| **P6. Parent Voice Studio** | Slot list grouped by Core + Mode-specific prompts (with optional per-boss overrides) plus an optional **"My Voice for Letter Sounds"** tab with pronunciation tips and local silence-slicing for custom phoneme clips. Each row: playful script suggestion, **Record / Stop / Play / Re-record / Reset to App Voice**, duration meter, local storage size indicator. |
| **P7. Checker Report** | Lists **Blocking Errors** (must fix — red) and **Warnings** (review carefully — amber) in plain English with one-tap **Copy Fix Message** for the AI, or **Continue to Review** when zero blocking errors remain. |
| **P8. Visual Parent Review & Edit** | Card-by-card visual preview of every phase, level, lesson, question, choice, hint, `why`, and `tip` rendered with actual world framing and Starter Picture Catalog art / SVG shapes. On Follow-Up updates, changed/new items appear highlighted at the top (unchanged items collapsed but expandable). Inline text editing, delete non-story item, mandatory approval checkbox, **Save Game**. |
| **P9. Progress, Placement & Missed Items** | Per-level status (*Not started*, *Warm-up*, *Learning*, *Mastered*), first-try accuracy out of last 15, top missed items, manual **Start Here** override, **Re-run Warm-Up**, **Tweak or Grow This Game** button. |
| **P10. Settings, Time Limit & Backups** | Today's active-play minutes remaining + **`+10 minutes`** button; edit default daily cap (default 30 min); **Change PIN** & **Forgot PIN Recovery** setup; **Export Game / Full Backup (`.json`)** with **`Include voice recordings`** toggle; **Import Backup/Game**; **AI Provider Settings** (BYO key, disabled by default until terms gate clears); **Clear Device Data**. |

### 3.3 Child Game Screens (No AI, No PIN Controls, Zero Scrolling During Questions)

| Screen | Purpose & Key Controls |
|---|---|
| **C1. Child Home** | Active child's avatar & local greeting (parent's voice if recorded!), big cards for this child's approved games, **Sticker Book** button, subtle remaining-time ring, small press-and-hold **Grown-ups** button. **No sibling switcher here** (switching happens behind the PIN in Parent Studio to support co-play and protect sibling progress). If zero games exist, shows *"A grown-up is making your game!"*. |
| **C2. Mode Hub** | Adapts to the game's `mode`: **World Map** (`boss-quest`), **Growing Scene** (`build-grow`), or **Book Cover / Page Map** (`story-mode`). Allows replaying any unlocked level or beaten boss/page. |
| **C3. Placement Warm-Up** | Seamless, friendly intro (*"Let's play a quick warm-up to find the just-right spot!"*). Unscored, up to 3 items per level, stops at first miss. Automatically skipped on single-level games. |
| **C4. Level Lesson (3 Steps)** | Unscored, parent-skippable (`Skip lesson` icon). Steps: **Watch** → **Together** (delayed tap nudge after several seconds idle) → **Your turn**. |
| **C5. Active Question Play** | Full-screen, zero-scroll play area with big touch targets, **Read Aloud / Repeat** button, quiet **Parent Reads** toggle, visual world frame, **level-type stage** (`pick`, `sort`, `order`, `spell`, `count`, `give`, `missing`), kind hint/walkthrough banner on misses, `why` celebration strip on completion, and optional **Parent Confirm** buttons on read-aloud items. |
| **C6. Boss Battle (`boss-quest`)** | Silly animated boss character (never scary), 3 gentle hearts, progress bar (`6` mini-boss / `10` phase boss), parent's silly boss intro/win/kind-loss voice clips. 3 misses = silly boss win + kind *"Want to practice or try again?"* button. |
| **C7. Scene Piece Reveal (`build-grow`)** | Plays right after a right-answer milestone or cleared level: animated piece flies onto `garden` / `rocket` / `treehouse` / `aquarium` with joyful sound / parent cheer clip. No villains, no hearts. |
| **C8. Story Page Turn (`story-mode`)** | Read-along picture-book spread (`storybook`, `adventure`, `bedtime`): short story beat + illustration + embedded question. Answering turns the page with a crisp page-turn animation. |
| **C9. Sticker Book** | Illustrated collectible shelf per child profile. Stickers unlock on big milestones (clearing a level, beating a boss, finishing a scene/story) — never on every tap. |
| **C10. Time's Up (Warm Stop)** | Appears *after* the current question finishes. Plays parent `goodbye` clip (if recorded). Friendly illustration + *"Great playing! Time for a break."* + press-and-hold **Grown-ups** button (`+10 minutes` available behind PIN). |

---

## 4. AI Consultant Integration, Copy/Paste-First & Privacy Spec

### 4.1 Prompt Assembly (Single Source of Truth)
Whenever the app generates a prompt (for **Copy/Paste** OR the **optional built-in adapter**), it deterministically builds the context from the repo's verified docs:

1. **Build Availability Block (Top & Bottom in Demo):**
   - Tells the AI **exactly** which modes, worlds, and level types are active in the current app version—placed at **both the top and bottom** of the prompt so the AI never forgets.
   - **In Phase 1 (Demo):** Instructs the AI to warmly inform the parent at the start of Step 2 (or if they ask for something unavailable) that **this demo currently runs `Boss Quest`, 3 worlds (`jungle`, `tracks`, `space`), and 4 level types (`pick`, `sort`, `spell`, `count`)**, and that `Build & Grow`, `Story Mode`, the other 7 worlds, and `order` / `give` / `missing` are coming after the demo.
2. **System Role & Conversation Rules:** `docs/AI_CONSULTANT_GUIDE.md`
3. **Core Cheat Sheet (always loaded):** `docs/cheatsheets/GENERAL.md`
4. **Subject Cheat Sheet(s) (selective — never bloat):**
   - Reading selected → add `docs/cheatsheets/READING.md`
   - Math selected → add `docs/cheatsheets/MATH.md`
   - Both selected → add both
5. **Start-Small & Organic Growth Guidance:**
   - For a **brand-new game**, start small—**as little as 1 phase with 1 short level (8–12 items)** so the child gets a playable level right away (`VISION.md`) and parent review stays joyful.
   - For **later expansions**, do **not** restrict the game to an artificial `2–4 phases` / `2–4 levels` ceiling—consult the relevant cheat sheets and the child's progress to decide how big the next expansion should be.
6. **Schema, Sound Tags, Picture Catalog & Shapes Section:**
   - Compact summary of Section 5 (referred to directly as *"the schema section below"*—no external `MAKE_A_GAME.md` file required)
   - Strict output rules: single fenced JSON block, `{name}` placeholder, `[sound:s]` tags for spoken letter sounds (never raw `/s/` for TTS), required `mathCheck` on arithmetic `pick` items, no URLs/HTML/code, close distractors
   - Named **Starter Picture Catalog** (`artKey` list) and **Programmatic SVG Shapes** guide (`shape` object)
7. **Follow-Up Context (Step 4 only):** Current game JSON + summarized mastery & top missed items (nickname scrubbed).

> *Why compact cheat sheets?* Prevents token overflow and keeps the AI focused on the right child's subject without contradicting itself across the three long research guides.

### 4.2 Copy/Paste-First Flow (Default)
- Zero API key, zero account, zero cost to the app owner.
- Works with **any** AI chat the parent already trusts (ChatGPT, Claude, Gemini, etc.).
- UI provides:
  - One-tap **Copy Consultant Instructions** (with fallback text area if clipboard API is blocked).
  - Plain-English **3-bullet "What to do next"** strip (*1. Paste into your AI chat → 2. Answer 2–3 quick questions & say OK → 3. Copy the game code back here*).
  - **Paste Response** box that smartly extracts the first fenced `json` block even if the AI included chatty text around it.

### 4.3 Optional Built-In AI Adapter & Gemini Terms Gate
- Behind a **swappable provider interface** (`js/ai/provider.js`):
  ```js
  // Contract every provider adapter must satisfy
  // sendMessage({ systemPrompt, messages, signal }) -> Promise<{ text: string }>
  ```
- Planned initial adapter: **Free Gemini API** (`js/ai/gemini-adapter.js`) using a **bring-your-own key** stored only in the parent's local IndexedDB/localStorage—never committed, never proxied through a server.
- **Swappable by design:** Future adapters (e.g., Anthropic, OpenAI, or a hosted proxy if the app ever moves past hobby stage) implement the same single `sendMessage` contract.

> **LEGAL / TERMS GATE (MUST CHECK BEFORE ENABLING):**
> Google's Gemini API terms restrict apps aimed at, or likely to be used by, under-18s. Before enabling the built-in Gemini adapter by default **or** sharing the app beyond personal testing, the owner must verify current Gemini API terms (specifically whether strict **parent-side-only** AI behind a PIN satisfies them). Until cleared, **Copy/Paste remains the default** and the built-in adapter stays **off / opt-in in Settings**.

### 4.4 Privacy & Automatic Name Scrubber (`js/ai/privacy.js`)
- **Rule:** Real child names, nicknames, schools, birthdays, and locations never need to leave the device.
- **Automatic scrubber:** Before **any** text leaves the device via the built-in adapter (or gets bundled into a Follow-Up prompt for Copy/Paste):
  - Replaces every case-insensitive whole-word occurrence of the child profile's saved `nickname` (and optional `extraScrubWords` if the parent adds sibling names) with **`[the child]`**.
  - Runs as a pure, unit-tested function.
- **Plain-English disclosure (shown every time):**
  - Copy/Paste screen: *"Don't type your child's real name or school into your AI chat. You'll add their nickname privately right here on your device."*
  - Built-in chat screen: *"Messages you type here go to your chosen AI provider. We automatically swap [nickname] to '[the child]' before sending—please still avoid sharing other names, schools, or personal details."*
- **Local-only data:** Profiles, progress logs, game JSON, and recorded parent voice clips stay 100% in browser storage (IndexedDB).

---

## 5. Data Model & v1 JSON Game Schema

### 5.1 Design Principle: Separation of Player & Game Data
The **Player** owns all code, animations, lessons, hints, scoring, boss logic, timers, and safety. A **Game File** is pure, validated JSON data—AI never writes executable code that runs in front of a child.

Every valid v1 game file passes the **same schema** across both Phase 1 (Demo) and Phase 2 (Full App). The `capabilities` check in the Checker flags features not yet active in the current build without rejecting them as malformed schema.

### 5.2 Top-Level Game Schema (`schemaVersion: 1`)

```json
{
  "schemaVersion": 1,
  "id": "dino-sounds-2026-12",
  "title": "Dino Sound Rescue",
  "subject": "reading",
  "mode": "boss-quest",
  "modeConfig": {
    "scene": null,
    "storyStyle": null
  },
  "world": "jungle",
  "createdAt": "2026-12-25T16:00:00Z",
  "updatedAt": "2026-12-25T16:00:00Z",
  "meta": {
    "targetAgeNote": "Roughly 4 — follows the child, not the age",
    "interests": ["dinosaurs", "monster trucks"],
    "consultantSummary": "Starts with first sounds (s, m, f) before short CVC words.",
    "parentNotes": "Built after our bedtime chat about T-Rex."
  },
  "voiceSlots": {
    "greeting": { "prompt": "Hi {name}! Ready to help the dinos today?" },
    "cheer": [
      { "prompt": "Roar-some thinking!" },
      { "prompt": "You listened so closely!" }
    ],
    "encourage": { "prompt": "Ooh, good try! Let's look one more time." },
    "goodbye": { "prompt": "Great playing today, {name}! Time for a break." },
    "bossIntro": { "prompt": "I'm Captain Stomp! Bet you can't find these sounds!" },
    "bossWin": { "prompt": "Whoa, you outsmarted me! Great job!" },
    "bossKindLoss": { "prompt": "Tee-hee, I snuck away! Want to try again?" },
    "pieceAdded": null,
    "sceneComplete": null,
    "pageTurn": null,
    "storyEnd": null
  },
  "placementWarmup": {
    "enabled": true,
    "maxPerLevel": 3,
    "stopOnFirstMiss": true
  },
  "phases": [
    {
      "id": "phase-1",
      "title": "Whispering Volcano",
      "world": "jungle",
      "levels": [ "...1+ Level objects (start with 1 short level; grow organically per cheat sheets)..." ],
      "boss": {
        "id": "boss-p1",
        "name": "Professor Wobble-Rex",
        "archetype": "silly-dino",
        "targetRight": 10,
        "maxMisses": 3,
        "introLine": "I'm Professor Wobble-Rex! Ready for my sound challenge?",
        "winLine": "My socks fell off! You did it, {name}!",
        "kindLossLine": "Good try! I'm hiding in the ferns—come back anytime!"
      }
    }
  ]
}
```

### 5.3 Enumerations (Locked in v1)
- **`subject`:** `"reading"` | `"math"` | `"both"`
- **`mode`:** `"boss-quest"` | `"build-grow"` | `"story-mode"`
- **`modeConfig.scene`** (when `mode === "build-grow"`): `"garden"` | `"rocket"` | `"treehouse"` | `"aquarium"`
- **`modeConfig.storyStyle`** (when `mode === "story-mode"`): `"storybook"` | `"adventure"` | `"bedtime"`
- **`world`:** `"meadow"` | `"ocean"` | `"space"` | `"city"` | `"snow"` | `"jungle"` | `"farm"` | `"castle"` | `"tracks"` | `"night"`
  *(Individual phases may override `world` for Boss Quest map variety.)*
- **`level.type`:** `"pick"` | `"sort"` | `"order"` | `"spell"` | `"count"` | `"give"` | `"missing"`

### 5.4 Level Object (Start Small, Grow Organically via Cheat Sheets)
- **Minimum to play right away:** **1 phase with 1 short level** (8–12 items recommended; minimum 3 items) so the child can play immediately (`VISION.md`) and parent review stays light and joyful.
- **No artificial phase or level cap:** When building or expanding a game via Flow F, the AI consults the relevant research cheat sheets (`GENERAL.md`, `READING.md`, `MATH.md`) and the child's progress to decide how big the next step or expansion should be.

```json
{
  "id": "p1-first-sounds",
  "title": "First Sounds: s, m, f",
  "type": "pick",
  "skillTag": "reading.first-sound",
  "promptSpeak": "Which picture starts with the [sound:s] sound?",
  "tip": "Stretch the first sound together like a rubber band. Try spotting /s/ words at snack time!",
  "miniBoss": {
    "id": "miniboss-p1-1",
    "name": "Silly Raptor",
    "archetype": "silly-dino",
    "targetRight": 6,
    "maxMisses": 3,
    "introLine": "Squawk! Show me your listening ears!",
    "winLine": "Whoa, super ears!",
    "kindLossLine": "Almost! One quick practice and you'll get me!"
  },
  "storyBeat": {
    "text": "The little dino stepped into the sunny fern valley...",
    "illustrationKey": "jungle-valley-1"
  },
  "buildReward": {
    "pieceKey": "garden-flower-patch",
    "label": "Sunny Flowers"
  },
  "lesson": {
    "watch": {
      "speak": "Listen: sun starts with [sound:s]. Sss-un!",
      "item": { "...matches level type payload..." },
      "highlightSteps": ["sun"]
    },
    "together": {
      "speak": "Now let's find [sound:s] together. Tap the one that starts with [sound:s]!",
      "item": { "...matches level type payload..." }
    },
    "yourTurn": {
      "speak": "Your turn! Which one starts with [sound:s]?",
      "item": { "...matches level type payload..." }
    }
  },
  "items": [ "...Item objects (8–12+ recommended per level; minimum 3)..." ]
}
```
*Rules:*
- `miniBoss` appears after every level **except the last** in a phase (when `mode === "boss-quest"` and the phase has 2+ levels).
- `storyBeat` is required when `mode === "story-mode"`, optional otherwise.
- `buildReward` is used when `mode === "build-grow"`, optional otherwise.
- A level teaches **1 clear rule** only (never mixing unrelated skills in one round).

### 5.5 Item Payloads for All 7 Level Types

Every item shares these common fields:
- `id` (string, unique within level)
- `speak` (string — exact text read aloud; supports `{name}` and `[sound:<key>]` phoneme tags)
- `hint` (string — 1st-miss nudge that makes the child look again without giving the answer)
- `walkthrough` (string — 2nd-miss step-by-step demonstration before letting the child finish)
- `why` (string — short reason shown/spoken after *every* completed question)
- `helperVisual` (optional object — fades out about half the time once child hits `4/5` right)
- `parentConfirm` (optional boolean — for spoken/read-aloud items where the parent taps *"Yes, they got it!"* or *"Let's try again"*)
- `storyBeat` (optional object for `story-mode` page turns)

Type-specific `data` payload:

| Type | `data` shape | Rules & Teaching Fit |
|---|---|---|
| **`pick`** | `{ promptDisplay?, pictureOnly?, audioSequence?, choices: [{ id, label?, artKey?, shape?, audioKey?, isCorrect }], mathCheck? }` | **2–3 choices max** (close, on both sides of the answer when numeric, shuffled randomly each render). Set `pictureOnly: true` on decoding items (e.g., `bug`/`bus`/`rug`) so labels never spoil the answer. `mathCheck` (`{ op: "+" \| "-", a, b, answer }`) is **required** on arithmetic items so the Checker verifies sums automatically. |
| **`sort`** | `{ bins: [{ id, label, artKey?, shape? }], card: { id, label?, artKey?, shape?, audioSequence?, binId } }` | **1 card per question item** sorted into **2–3 bins max** (keeps `13/15` mastery, 1st-miss hints, Boss Battle hearts, and zero-scroll layout clean). Great for *"Triangles"* vs. *"Not triangles"*, first sounds, or *3* vs. *Not 3*. |
| **`order`** | `{ cards: [{ id, label?, artKey?, shape?, position }] }` | **3–5 items** tapped in sequence (story events, numbers `1–5`, size smallest→biggest, word sentences). |
| **`spell`** | `{ targetWord, tiles: [string], audioHintWord?, letterSoundKeys: [string] }` | **2–5 letter words** built from shuffled letter tiles. Uses **crisp offline or parent-recorded letter-sound audio** (never `"muh"`/`"buh"`). |
| **`count`** | `{ artKey, targetCount, layout: "scattered" \| "line" \| "grid", choices: [number] }` | **Up to 20 items**. Touching an item highlights it with **no running total shown on screen**; child may also tap an answer choice directly without being forced to tap every item (supports subitizing 1–3). |
| **`give`** | `{ artKey, targetCount, traySize }` | Child taps/moves **exact `targetCount`** items onto the mat, then taps **Done**. Practices stopping at the target number (executive function). |
| **`missing`** | `{ sequence: [number \| null], answer: number, choices: [number], skipBy?: number }` | Linear number path (starts at `1` for early math, never `0` unless explicitly playful story). **1 gap**, 2–3 close choices. |

### 5.6 Art Catalog (`artKey`) & Programmatic SVG Shapes
To avoid broken pictures or emoji-only cards while letting the AI create games about anything a child loves:
1. **Starter Picture Catalog (`assets/catalog.json`):**
   - Ships a curated set of named, illustrated `artKey` IDs covering core early-reading words (CVC & first-sound staples like `sun`, `cat`, `dog`, `bug`, `bus`, `rug`, `mop`, `hat`, `pig`, `fin`), favorite kid themes (`t-rex`, `triceratops`, `monster-truck`, `garbage-truck`, `train`, `rocket`, `planet`, `star`, `astronaut`), and countable everyday objects (`apple`, `berry`, `cracker`, `block`, `egg`, `leaf`).
   - The active catalog list is injected into the AI prompt so the AI chooses guaranteed illustrations.
   - **Fallback behavior:** On `pictureOnly: true` decoding items, an unknown `artKey` is a **blocking Checker error** (since printing the word would spoil the answer). On non-decoding items, an unknown `artKey` triggers an amber Checker warning and renders a clean, stylized word-badge card rather than a broken image.
2. **Programmatic SVG Shapes (`js/ui/shapes.js`):**
   - Any choice, bin, or card can pass a `shape` object: `{ kind: "triangle" | "square" | "rectangle" | "circle" | "oval" | "pentagon" | "hexagon" | "curved-slice" | "open-shape", rotation?: number, scaleX?: number, scaleY?: number, color?: string }`.
   - Allows accurate **rotated, skinny, and non-example shapes** for `MATH.md` Step 7 (e.g., tilted squares that are still squares, skinny triangles, curved pizza slices that are *not* triangles) without separate image files.

### 5.7 Device-Local Data Structures (IndexedDB)
Stored in IndexedDB database `game-chef-db` (versioned schema):

- **`settings`**: `{ id: "app", pinHash, recoveryQuestion?, recoveryAnswerHash?, lastActiveChildId, aiProvider: "none" | "gemini", aiKeyEncryptedOrLocal, aiTermsClearedAck, demoMode: boolean, createdAt }`
- **`profiles`**: `{ id, nickname, scrubWords: [string], roughAgeBand, avatarKey, dailyLimitMinutes (default 30), stickerIds: [string], createdAt }`
- **`games`**: `{ id, profileId, gameJson, status: "draft" | "approved", approvedAt, approvedHash, voicePackId }`
- **`voiceClips`**: `{ id, scope: "game" | "phoneme", gameId?, profileId?, slotKey, mimeType, blob, durationMs, updatedAt }`
  - `slotKey` uses consistent `camelCase` (`greeting`, `cheer:0`, `bossIntro`, optional per-boss override `boss:<bossId>:intro`, or custom parent phoneme `phoneme:s`). Keying by `gameId` ensures tweaking/re-pasting a game preserves existing recordings.
- **`progress`**: `{ id: "${profileId}:${gameId}", currentPhaseId, currentLevelId, placementDone, levelStats: { [levelId]: { status, firstTryWindow: [boolean] (max 15), helperWindow: [boolean] (max 5), totalAttempts, missedItems: { [itemId]: count }, bossCleared, miniBossCleared, lastPlayedAt } }, builtPieces: [string], storyPageIndex }`
- **`playSessions`**: `{ id: "${profileId}:${YYYY-MM-DD}", activePlaySeconds, bonusMinutesGranted }`

### 5.8 Backup & Export Format (`.json`)
- **Single-game export** OR **Full family backup** (all profiles, games, progress, sticker books).
- **Optional toggle:** **`Include voice recordings`** (checked ON or OFF per export, per owner decision).
  - When **OFF**: lightweight `.json` file (KB range).
  - When **ON**: embeds voice clips (game lines + custom parent phoneme clips) as base64 data URIs with `mimeType` and `slotKey` inside a `"voiceClips"` section of the same `.json` bundle (with a friendly estimated file-size label shown before saving, e.g., *"~1.4 MB with your voice recordings"*).
- Import always validates via the schema Checker before writing, tests imported audio clip compatibility on the receiving device, and **asks before overwriting** an existing profile/game ID.

---

## 6. Parent Voice Studio & Phonics Audio Spec

### 6.1 Recording Slots (Core Feature — Consistent `camelCase`)
| Slot Key | Required? | Purpose | Playful Line Prompt Example |
|---|---|---|---|
| `greeting` | Optional | Child Home / game start | *"Hi {name}! Ready to play our dino game?"* |
| `cheer` (`cheer:0..2`) | Optional | Rotating cheers on right answers / milestones | *"Roar-some thinking!"* / *"You cracked it!"* |
| `encourage` | Optional | Soft tone on 1st/2nd miss | *"Ooh, so close! Let's look one more time."* |
| `goodbye` | Optional | Daily time's-up warm stop | *"Great playing today, {name}! Time for a break."* |
| `bossIntro` *(or `boss:<id>:intro`)* | Optional | `boss-quest` battle start | *"I'm Captain Wobble! Can you beat my challenge?"* |
| `bossWin` *(or `boss:<id>:win`)* | Optional | `boss-quest` victory | *"Whoa, you got me! High five!"* |
| `bossKindLoss` *(or `boss:<id>:kindLoss`)* | Optional | `boss-quest` 3-miss kind ending | *"Tee-hee, I snuck away! Try again anytime!"* |
| `pieceAdded` | Optional | `build-grow` reward added | *"Look! You added a shiny new piece!"* |
| `sceneComplete` | Optional | `build-grow` full scene finished | *"You built the whole rocket! Blast off!"* |
| `pageTurn` | Optional | `story-mode` page turn chime/line | *"Ooh, let's turn the page!"* |
| `storyEnd` | Optional | `story-mode` book finish | *"The end! I loved reading with you."* |

### 6.2 Browser Codec & Cross-Device Reliability Strategy
- Use `MediaRecorder` with cross-device capability detection in order:
  1. `audio/mp4` (broadest cross-device playback between Android Chrome and Apple Safari/iPad)
  2. `audio/webm;codecs=opus` (Android Chrome / Desktop Chrome & Firefox fallback)
  3. Plain `audio/webm` fallback
- Store the **exact detected `mimeType`** alongside each Blob in IndexedDB.
- **Cross-device import check:** When importing a `.json` backup with voice clips onto a different device, check `MediaSource` / `<audio>.canPlayType(mimeType)` (or decode test). If a specific clip cannot be played on the receiving browser, show a clear, friendly notice (*"Some recordings from another tablet couldn't play here—we'll use the app voice for those until you re-record"*) and fall back cleanly instead of failing silently.
- Cap single clip duration gently at **12 seconds** (plenty for greetings/cheers/boss lines, keeps exports compact).
- Request microphone permission **only when the parent taps Record** (never on page load). Show clear plain-English error states if mic permission is denied or unavailable.
- **Fallback chain on every audio cue:** Parent recorded clip → bundled local audio asset (if applicable) → crisp Web Speech API voice → quiet visual text banner (if device has no voices).

### 6.3 Crisp Offline Letter-Sound Phonics, Sound Tags & Parent-Recorded Sounds
- **Rule from reading research:** Early reading requires **crisp, pure phonemes** (e.g., `/m/`, `/s/`, `/a/`, `/p/`, `/t/`), **never** adding an `"uh"` (schwa) like `"muh"` or `"buh"` (and never relying on inconsistent device TTS to pronounce single letters!).
- **Sound-Tag Parsing (`[sound:<key>]`):**
  - Because browser TTS will misread `"/s/"` as *"slash ess slash"* or *"ess"*, the game JSON uses **`[sound:s]`** (and the audio engine also auto-normalizes accidental `/s/` tokens).
  - The audio player (`js/audio/player.js`) splits `speak` text around `[sound:...]` tokens, speaks the surrounding words via TTS, and **splices in the exact phoneme audio clip** in sequence—supporting both single sounds (*"Which picture starts with `[sound:s]`?"*) and oral blending (*"`[sound:s]` `[sound:u]` `[sound:n]` — which picture?"*).
- **Default Bundled Offline Phoneme Clips (`assets/audio/phonemes/`):**
  - 26 single-letter sounds (short vowels + crisp consonants; continuous sounds stretch cleanly)
  - Common digraphs for Phase 2 (`sh`, `ch`, `th`)
  - Pre-cached by the Service Worker so phonics work **100% offline** with identical crisp pronunciation on every tablet.
- **Parent-Recorded Letter Sounds ("My Voice for Letter Sounds"):**
  - Parents are clearly shown inside **Voice Studio** (and mentioned warmly by the AI consultant) that they can easily record their **own** crisp letter sounds so their child hears Mom or Dad's voice sounding out every letter!
  - Includes plain-English pronunciation coaching (*"For `/p/`, make just the quick puff of air—not 'puh'; for `/s/`, stretch it like a snake"*) and **two effortless capture options**—both running **100% locally on the device** so family voice recordings never leave the device (`VISION.md`):
    1. **Tap-by-tap:** Record just the 4–6 letters used in the current game, one quick tap each.
    2. **Guided Batch Recording + Local Auto-Splicer (`js/audio/phoneme-splicer.js`):** Record one short audio take (or import a local audio file recorded on your phone) saying each prompted sound with a brief pause in between. The app's **local Web Audio silence-detector** automatically splits the audio into individual trimmed phoneme clips, shows one-tap preview & re-record buttons for each sound, and saves them directly into IndexedDB!
  - **Phoneme playback priority:** Parent-recorded phoneme clip (`phoneme:<key>`) → Bundled offline phoneme clip (`assets/audio/phonemes/<key>`).
- *Audio verification check:* Before wider sharing, a parent/educator listens to each bundled default phoneme file—especially stop sounds (`b, d, p, t, k, g`).

---

## 7. Teaching Rules & Adaptive Engine Spec

Every rule below marks whether it comes from the **verified research guides** or is **`[Design Choice]`** (our own design choice, per `VISION.md`).

### 7.1 Comfort-Zone Start & Unscored Placement Warm-Up
- **Source:** `AI_CONSULTANT_GUIDE.md` & `GENERAL.md` (follow the child, not the age).
- The parent interview produces a *predicted* starting point, **never set in stone**.
- Multi-level games start with an **unscored placement warm-up**:
  - Tests up to **3 items per level** in order (using items from each level's `items` list).
  - **Stops at the first miss** and places the child at that level (one step inside their comfort zone).
  - Warm-up answers **do not** count toward `13/15` mastery or boss hearts.
  - Parent can skip warm-up or manually tap **"Start Here"** on any level in **P9. Progress**.
- **Edge cases:**
  - **Single-level starter game:** Automatically skips placement warm-up and starts straight in Level 1's 3-step lesson.
  - **First-item miss on Level 1:** Starts kindly at Level 1 with its full 3-step lesson—zero shame.
  - **Aces every level in warm-up:** Celebrates warmly, unlocks all levels for replay/boss play, and shows a quiet note for the parent suggesting **"Tweak or Grow This Game."**

### 7.2 Three-Step Unscored Lesson (`Watch → Together → Your turn`)
- **Source:** `GENERAL.md` (guided play, model before independent practice).
- Every level starts with a short 3-step lesson (unscored, skippable via a clear parent icon):
  1. **Watch:** Player demonstrates one example with spoken narration and clear visual highlighting.
  2. **Together:** Child tries a guided example; **only after ~5 seconds of idle time** `[Design Choice]` does a gentle visual nudge point where to tap.
  3. **Your turn:** Child solves one practice example independently before the scored round begins.

### 7.3 Error Ladder (Kind, Thinking-First)
- **Source:** `GENERAL.md`, `READING.md`, `MATH.md` (Siegler 1995 — explain *why* on right answers; avoid asking young kids to explain *wrong* answers).
- **1st miss:** Calm, shame-free encouragement + **item's `hint`** (directs attention to look again; never reveals the answer).
- **2nd miss:** **Item's `walkthrough`** demonstrates how to solve it step by step, then lets the child **finish the tap themselves** (never auto-advances past them).
- **Every completed question** ends with the **right answer + short `why`**.
- **First-try tracking:** Only a clean first-try right answer pushes `true` into the mastery window; getting it right after a hint/walkthrough pushes `false` (still celebrated kindly!).
- **No countdown timers** on any question—calm "think time" prevents impulsive guessing.

### 7.4 Mastery, Practice Rounds, Small-Pool Repeat & Boss Battles
- **Level Mastery:** **`13` first-try right out of the last `15`** `[Design Choice]` — tracked as a sliding window of booleans (`firstTryWindow`, max length 15).
- **Practice Round Length:** **`10` questions** `[Design Choice]` per round—mostly the current level, blended with **~20% review** (2 questions) from previously mastered levels when available, to reinforce retention without topic-switching chaos.
- **Smart Repeat for Small Item Pools:** When a practice round (`10`) or Boss Battle (`6` / `10`) needs more questions than a level contains, the engine shuffles and repeats items **without back-to-back duplicates**, slightly favoring previously missed items.
- **Boss Battle Rules (`boss-quest`):**
  - **Mini-boss** (after every level except the last in a multi-level phase): **`6` right to win** `[Design Choice]`.
  - **Big Phase Boss** (end of phase, draws from all levels in the phase): **`10` right to win** `[Design Choice]`.
  - **Hearts & Mastery:** In a Boss Battle, a **1st miss immediately costs 1 of the 3 hearts** (showing a gentle hint + right-answer `why` before moving to the next question). Boss Battle answers **do not** count toward `13/15` level mastery (keeping boss play separate from level practice).
  - **3-Miss Kindness Rule:** `3` misses = boss wins kindly with a silly line (*"Tee-hee, I snuck away!"*), zero shame, instant option to practice or try again. Beaten bosses stay replayable from the World Map.

### 7.5 Helper-Picture Fading
- **Source:** `MATH.md` & `GENERAL.md` (fade scaffolds as understanding grows).
- When a question includes `helperVisual` (e.g., countable dots next to a numeral):
  - Track the last **`5`** attempts on that level (`helperWindow`).
  - Once the child gets **`4` of the last `5` right** `[Design Choice]`, hide `helperVisual` on **about 50% of questions** so the child builds independent mental skill.
  - If accuracy drops below `3/5`, automatically bring helper visuals back.

### 7.6 Touch-to-Count, Subitizing & Wrong-Choice Rules
- **Counting (`count` & `give`):** Touching each item highlights it with a soft chime/pulse. **Never show a running total on screen** (`MATH.md` — the child does the counting). In `count`, the child may also **tap an answer choice directly** without being forced to tap every item (supports instant subitizing for 1–3 items). If they miss twice, the walkthrough counts aloud slowly.
- **Wrong choices:** **Max 3 choices** (`GENERAL.md`). Distractors must be **close to the right answer** and **on both sides** when numeric (e.g., for `5`, offer `4, 5, 6`), displayed in **random order** every time.
- **Number lists:** Linear paths starting at **`1`** (not `0`, `MATH.md`).

### 7.7 Parent Reads / Co-Play Mode & Parent Confirmation
- Quiet **Parent Reads** toggle in the question corner:
  - Pauses **automatic read-aloud TTS and delayed idle nudges only** so parent and child can read, pause, and talk together at their own pace. *(The daily active-play timer continues counting during active questions; the 90-second idle auto-pause stops the clock naturally whenever they pause to talk or take a break.)*
  - Parent can still tap the **Repeat** speaker button anytime.
- **Parent Confirm / Override** (for items marked `parentConfirm: true`, e.g., reading a word/sentence aloud):
  - Shows two calm, parent-sized buttons (*"They read it!"* / *"Let's practice it again"*) because only the parent can hear whether the child read it accurately.

---

## 8. Checker & Parent Safety Gate Spec

The **Checker** (`js/engine/checker.js`) is a pure, deterministic, unit-tested module that validates every game JSON before review and before saving. It catches structural bugs and wrong math—**and never claims to verify real-world facts**, which is why the parent reads and approves every question.

### 8.1 Blocking Errors (Refuse to Save)
| Code | What it catches | Plain-English Message Example |
|---|---|---|
| `INVALID_JSON` | Broken/unparseable JSON | *"That didn't paste as clean game code. Try copying the whole code block again."* |
| `MISSING_REQUIRED` | Missing `schemaVersion`, `id`, `title`, `mode`, `world`, `phases` (min 1), `levels` (min 1), `items`, `speak`, `hint`, `why`, or `lesson` (no upper cap on phases/levels) | *"Level 'First Sounds' is missing its hint for question 3."* |
| `BAD_ENUM` | Unknown `mode`, `world`, `scene`, `storyStyle`, `subject`, or `level.type` | *"This game uses world 'volcano', which isn't in the kit. Pick one of the 10 worlds."* |
| `UNSUPPORTED_IN_BUILD` | Valid v1 feature not yet active in current build (e.g., `story-mode` in Phase 1 Demo) | *"Story Mode is coming after the demo! Ask the AI to rebuild this one as Boss Quest."* |
| `UNKNOWN_PICTURE_ONLY_ART` | Unknown `artKey` (and no `shape`) on a `pictureOnly: true` decoding item where showing the word label would spoil the answer | *"Question 'Read bug' uses picture 'beetle-green' which isn't in the picture list. Pick one from the catalog."* |
| `DUPLICATE_ID` | Duplicate phase, level, item, or choice IDs | *"Two questions share the same ID ('q1'). Each needs its own name."* |
| `DUPLICATE_CHOICES` | Two identical choices in a `pick` or `missing` question | *"Question 'Count Apples' has the answer '4' twice."* |
| `WRONG_CHOICE_COUNT` | `pick`/`missing` not 2–3 choices; `sort` not 2–3 bins (or missing single `card`); `order` not 3–5 cards | *"Keep choices to 2 or 3 per question so young kids aren't overwhelmed."* |
| `UNSAFE_CONTENT` | Contains `<script>`, HTML tags, `javascript:`, `http://`, `https://`, or event handlers | *"We found a link or code inside this question. Games must be plain words only."* |
| `BAD_MATH` | Missing or wrong `mathCheck` on arithmetic `pick` items, simple `+`/`-` pattern mismatch detected in `speak`/`promptDisplay`, `count`/`give` `targetCount` invalid (`<1` or `>20` or `> traySize`), OR `missing` answer doesn't fit sequence | *"The sum says 3 + 1, which is 4, not 5."* |
| `TOO_FEW_ITEMS` | Less than 3 items in a level (or invalid boss target) | *"Level 1 only has 1 question—add at least 3 so your child can practice."* |

### 8.2 Warnings (Allow Review, Highlight Clearly in Amber)
- **Possible spoiler:** `speak` text contains the exact answer word/number inside a `pick` or `spell` prompt.
- **Unknown fallback art:** Non-decoding item uses an `artKey` outside `assets/catalog.json` (renders cleanly as a stylized word-badge card).
- **Unusual phonics cue:** `spell` word uses irregular spelling or exceeds 5 letters for a beginner level.
- **Missing tip:** Level has no parent `tip` line.
- **Small level pool:** Level has fewer than `8` items (still playable via smart repeat, but warns parent).
- **Large export warning:** Embedded voice clips exceed ~5 MB.

### 8.3 Plain-English Fix Export
When blocking errors appear, the Checker generates a **single Copy Fix Message** string in plain English listing every error so the parent can paste it straight back into their AI chat without understanding JSON.

### 8.4 Visual Parent Review & Mandatory Approval Gate
- Renders **every question** with actual world framing, Starter Picture Catalog art or SVG shape, resolved local nickname (replacing `{name}`), choices, hint, walkthrough, `why`, and `tip`.
- On **Follow-Up expansions (Flow F)**, highlights changed and newly added questions at the top while keeping unchanged previously-approved questions collapsed (yet expandable).
- Supports **inline editing** of text fields (`prompt`, `speak`, `hint`, `walkthrough`, `why`, `tip`, boss/story lines) and **removing non-story items** (refuses deletion if it would drop a level below 3 items).
- Any edit immediately re-runs the Checker and **clears the approval checkbox** until the parent ticks it again.
- Save computes a simple content hash (`approvedHash`) so the app can verify the saved version matches what the parent approved.

---

## 9. Visual System & Stitch Integration Plan

### 9.1 Design Principles (Tablet-First, Zero-Scroll Questions)
- **Target viewports:**
  - Primary: Android tablet **landscape** (`1024×600` to `1280×800`) and **portrait** (`768×1024` to `800×1280`).
  - Secondary: Phone **portrait** (`360×640` to `430×932`).
- **Zero scrolling during a question (`C5`):** Every active question uses a locked CSS Grid viewport (`height: 100dvh; overflow: hidden;`) allocating calm breathing room to prompt bar, play stage, and action footer.
- **Touch targets:** Minimum **`56px × 56px`** on child controls (ideal `72px+` for choices and tiles); generous spacing to prevent accidental double-taps.
- **Low text, calm palette:** No pop-ups, no flashing backgrounds, no distracting sidebars or animated ads (`GENERAL.md` — Engaged pillar).
- **Typography:** Large, high-legibility rounded sans-serif with clear letterform distinction (distinct `a`, `g`, `b`/`d`, `p`/`q`, `I`/`l`/`1`). Self-hosted fonts bundled locally so zero Google Fonts calls are needed offline.

### 9.2 The 10 Illustrated Worlds
Each world shares a standardized **World Theme Pack** (`assets/worlds/<world>/theme.json` + images + CSS custom properties):

| World ID | Plain Name | Mood & Palette | Phase |
|---|---|---|---|
| `jungle` | Dinosaurs & Jungle | Warm fern greens, sunny volcano amber | **Phase 1 (Demo)** |
| `tracks` | Trucks & Trains | Bright sky blue, terracotta rail, cheerful yellow | **Phase 1 (Demo)** |
| `space` | Outer Space | Soft indigo dusk, friendly starlight gold, coral planets | **Phase 1 (Demo)** |
| `meadow` | Sunny Meadow | Soft clover green, daisy cream, sky blue | Phase 2 |
| `ocean` | Friendly Ocean | Aqua teal, sandy peach, warm coral | Phase 2 |
| `city` | Cozy City | Soft slate blue, brick coral, park green | Phase 2 |
| `snow` | Snowy Peaks | Crisp ice blue, pine green, warm berry scarf red | Phase 2 |
| `farm` | Happy Farm | Barn red, hay gold, grassy green | Phase 2 |
| `castle` | Storybook Castle | Lavender stone, banner gold, meadow teal | Phase 2 |
| `night` | Bedtime Night | Deep twilight blue, soft moon cream, firefly gold | Phase 2 |

### 9.3 Stitch Integration Plan (Option A Sequencing — Approved)
1. **Step 1 (Build functional layout first):** Build all Demo screens with clean, **illustration-ready frame containers**, standardized aspect-ratio slots (`bg`, `buddy`, `boss`, `card`, `sticker`, `scenePiece`), and CSS theme variables—no reliance on raw emoji as the final visual language.
2. **Step 2 (Verify flow & zero-scroll geometry):** Test the full parent-to-child flow on tablet portrait, tablet landscape, and phone sizes to lock down exact spacing and touch targets.
3. **Step 3 (Drop in Stitch storybook art):** Generate cohesive storybook/illustrated screens, world backgrounds, friendly buddies, silly bosses, Sticker Book badges, and `build-grow` scene pieces in **Stitch**. Export optimized WebP/PNG/SVG assets directly into the standardized `assets/worlds/` and `assets/stickers/` slots—**zero layout rewrite needed**.

---

## 10. Active-Play Time Limit, Offline PWA, Testing & Android Path

### 10.1 Strictly Interactive Daily Play Time (`js/engine/timer.js`)
- **Default cap:** **`30 minutes`** per child profile per calendar day `[Design Choice]`.
- **What counts:** *Only* seconds spent in **active interactive child play** (`C3`–`C8` screens while the tab/app is visible and active—including while **Parent Reads** is on, since parent and child are actively playing together).
- **What does NOT count:**
  - App open on Home (`C1`), Mode Hub (`C2`), or Sticker Book (`C9`)
  - Any Parent Studio screen (`P1`–`P10`)
  - Screen locked, tab backgrounded, or idle > **90 seconds** without a tap `[Design Choice]` (auto-pauses timer gracefully until next tap, e.g., when pausing to talk or grab a snack)
- **Soft stop:** When `activePlaySeconds >= dailyLimitSeconds`, **never interrupt mid-question**. Set `timeUpPending = true`, let the child finish and hear the `why`, then transition calmly to `C10. Time's Up`.
- **Parent override:** **`+10 minutes`** button inside **P10** (behind PIN) immediately adds 10 bonus minutes to today's `playSessions` record.

### 10.2 Offline-First PWA Architecture
- **Zero build step:** Pure HTML (`index.html`), modular CSS (`css/`), and native ES modules (`js/`).
- **Service Worker (`sw.js`):** Pre-caches app shell (`index.html`, `css/*`, `js/*`, bundled fonts, `assets/catalog.json`, `assets/audio/phonemes/*`, active world art, and `docs/` prompt files needed for Copy/Paste assembly) using a **versioned cache name** for clean offline updates.
- **Web App Manifest (`manifest.webmanifest`):** Fullscreen/standalone display, orientation `any`, app icons, theme colors—clean **"Add to Home Screen"** install on Android Chrome and Safari.
- **Zero external runtime requests:** No CDN scripts, no Google Fonts requests, no analytics.

### 10.3 Zero-Build Module Map (Proposed Structure)
```text
game-chef/
├── index.html
├── manifest.webmanifest
├── sw.js
├── SPEC.md
├── package.json              # "type": "module", "test": "node --test"
├── css/
│   ├── tokens.css            # Spacing, touch targets, typography, world themes
│   ├── app.css               # Shared layout & Parent Studio
│   └── play.css              # Zero-scroll tablet play viewport & animations
├── js/
│   ├── main.js               # App bootstrap & view router
│   ├── db.js                 # IndexedDB wrapper (profiles, games, voiceClips, progress, playSessions)
│   ├── capabilities.js       # Declares active Demo vs. Full App features
│   ├── engine/
│   │   ├── checker.js        # Pure validation, math checks, catalog check, unsafe-content scan, fix message builder
│   │   ├── mastery.js        # Pure 13/15 window, 4/5 helper fading, review mix, small-pool repeat, placement warm-up
│   │   ├── timer.js          # Pure active-play timer logic & 90s idle pause
│   │   └── backup.js         # Export/import JSON + optional base64 voice clips & codec compatibility check
│   ├── ai/
│   │   ├── privacy.js        # Pure [the child] nickname scrubber
│   │   ├── prompt-builder.js # Assembles guide + cheat sheets + top/bottom availability block + schema & catalog
│   │   ├── provider.js       # Swappable adapter interface
│   │   └── gemini-adapter.js # Optional BYO-key Gemini adapter (gated by terms check)
│   ├── audio/
│   │   ├── voice-studio.js   # MediaRecorder capture (mp4-first), preview, IndexedDB persistence
│   │   ├── phoneme-splicer.js# Pure/Web Audio silence-detector to auto-slice parent phoneme recordings locally
│   │   └── player.js         # [sound:...] parser & playback chain (parent clip -> phoneme asset -> TTS -> text)
│   └── ui/
│       ├── shapes.js         # Programmatic SVG renderer for rotated/less-typical geometry shapes
│       ├── parent/           # P1–P10 Parent Studio screens
│       └── child/            # C1–C10 Child Game screens + level renderers
├── assets/
│   ├── catalog.json          # Starter Picture Catalog (guaranteed artKey list)
│   ├── fonts/                # Self-hosted rounded sans-serif
│   ├── audio/phonemes/       # Crisp offline letter-sound clips
│   ├── worlds/               # World theme packs (jungle, tracks, space in Phase 1; +7 in Phase 2)
│   └── stickers/             # Illustrated Sticker Book assets
├── docs/                     # Existing vision, verified research guides, AI guide & cheat sheets
└── test/                     # node --test unit tests
```

### 10.4 Testing Strategy
1. **Automated Unit Tests (`node --test` — pure ES modules, zero browser needed):**
   - `checker.test.js`: valid v1 games across all 3 modes & 7 level types (including 1-phase/1-level starter games and large multi-phase expansions), missing fields, duplicate choices, required `mathCheck` + arithmetic text scan, `UNKNOWN_PICTURE_ONLY_ART`, 1-card `sort` payload, unsafe HTML/URLs, spoiler warnings, `UNSUPPORTED_IN_BUILD` demo flag, plain-English fix output.
   - `mastery.test.js`: `13/15` sliding window (first tries only), `4/5` helper-picture fading & restore, `20%` review mix, small-pool repeat without back-to-back duplicates, placement warm-up edge cases (1-level auto-skip, Level 1 miss, all-passed celebration), boss 1st-miss heart loss & mastery separation, 3-miss-kind-loss transitions.
   - `timer.test.js`: counts active play (including with `Parent Reads` enabled), pauses on Home/Grown-ups/background/90s-idle, soft-stop finishes current question, `+10 min` bonus, midnight day rollover.
   - `privacy.test.js`: case-insensitive whole-word `[the child]` scrubbing, punctuation boundaries, extra scrub words, no partial-word mangling (e.g., nickname `"Al"` doesn't corrupt `"all"`).
   - `audio.test.js`: `[sound:s]` and `/s/` tag parsing & sequence splicing, silence-boundary detection in `phoneme-splicer.js`.
   - `backup.test.js`: round-trip export/import with and without voice clips (including parent phoneme clips).
   - `prompt-builder.test.js`: selective cheat-sheet loading (`GENERAL` + `READING` only vs. `MATH` only vs. both), Starter Picture Catalog inclusion, start-small / organic-growth instructions, and top+bottom Demo availability notice injection.
2. **Manual Tablet Verification Checklist (Real Android Tablet + Phone):**
   - Zero scrolling during every level type in portrait **and** landscape.
   - Recording, playing back, re-recording, auto-splicing parent letter sounds, and exporting/importing voice clips (including Android ↔ iPad codec check).
   - Airplane mode test: open app offline, play a level, hear crisp phonics sounds (never `"slash ess slash"`), close & reopen, confirm progress persisted.
   - Time limit test: set low cap, play past it (including with `Parent Reads` on), verify soft-stop finishes the question and stops cleanly.
   - Wrong-answer ladder: 1st miss hint → 2nd miss walkthrough → finish → `why`.
   - Parent Review test: edit wording inline, verify approval checkbox resets, paste broken JSON with wrong sum (with and without `mathCheck`) and verify refusal.
   - Forgot PIN recovery test: reset PIN via grown-up math/recovery check without losing games or voice recordings.
   - Real-child co-play observation with a 3–6-year-old: note where they smile, hesitate, or need a parent hint.

### 10.5 Future Android / Play Store Packaging Path
Because the app is a **100% static, offline-first web bundle with zero build step**:
- Wrap the exact static folder later with **Capacitor** (preferred for native mic permissions, clean Android back-button handling, and reliable IndexedDB storage) or **Trusted Web Activity (TWA)**.
- No architecture rewrite required; `js/audio/voice-studio.js` and `sw.js` stay clean behind small platform guards.

---

## 11. Phased Rollout (Demo → Full App → Later)

Everything above is specified once for the **full app**. We build and release it in three clear stages:

### Phase 1: The Demo *(Answers: "Do other parents actually love making games?")*
- **Full v1 JSON schema & Checker** (all 3 modes, 10 worlds, 7 level types recognized; starts as small as 1 phase × 1 short level with no artificial expansion cap; Checker politely flags Phase 2 features with `UNSUPPORTED_IN_BUILD` in the Demo).
- **Playable Demo Slice:**
  - **Game mode:** `Boss Quest` (World Map, mini-bosses `6/3`, big phase bosses `10/3`, replayable)
  - **Worlds:** `jungle`, `tracks`, `space` (illustration-ready frames + Starter Picture Catalog + programmatic SVG shapes first, then Stitch art dropped in per Option A)
  - **Level types:** `pick`, `sort`, `spell`, `count`
- **Parent Studio & Core Magic:**
  - First-time setup (no mock child game up front), 4-digit PIN + kid-proof Forgot PIN recovery, press-and-hold Grown-ups lock
  - Local Child Profiles with quick sibling switching behind PIN in Parent Studio
  - **Copy/Paste-first AI Consultant** (with top+bottom Demo availability notice & Starter Picture Catalog inside the prompt!)
  - **Checker + Visual Parent Review + Inline Edit + Approval Gate** (runs *before* Voice Studio)
  - **Parent Voice Studio** (recording slots, IndexedDB keyed by `gameId`, playback, re-record, app-voice fallback, plus **"My Voice for Letter Sounds"** tap-by-tap & local silence-splicer)
  - **Export/Import `.json` with optional `Include voice recordings` toggle** & cross-device codec check
  - **Progress & Missed Items + `Tweak or Grow This Game` Follow-Up Prompt** (diff-highlighted review)
- **Child Play Essentials:**
  - Comfort-zone placement warm-up (auto-skipped on 1-level games), 3-step unscored lessons, error ladder, `13/15` mastery, `4/5` helper fading, review mix, small-pool smart repeat, no countdown timers, Parent Reads toggle, Parent Confirm/Override, active-play `30 min` cap + `+10 min`
  - Crisp offline letter-sound phonics audio (`assets/audio/phonemes/`) with `[sound:...]` splicing
  - Basic Sticker Book shelf
  - Offline PWA (`manifest.webmanifest` + `sw.js`) + full `node --test` suite

### Phase 2: The Full App *(Same spec, zero schema rewrite)*
- **Additional game modes:** `Build & Grow` (`garden`, `rocket`, `treehouse`, `aquarium`) and `Story Mode` (`storybook`, `adventure`, `bedtime`).
- **Remaining 7 worlds:** `meadow`, `ocean`, `city`, `snow`, `farm`, `castle`, `night` with Stitch storybook art packs.
- **Remaining 3 level types:** `order`, `give`, `missing` (+ digraph phonics `sh`, `ch`, `th`).
- **Expanded Sticker Book** illustrations across all 10 worlds.
- **Optional Built-In AI Chat** (`gemini-adapter.js` + `[the child]` live scrubber), **only after** clearing the Gemini under-18 terms check.
- **Educator review** of the teaching guides and phoneme clips (per `VISION.md` "Still to decide").

### Later (Only If Parents Keep Making Games Unprompted)
- Android / Play Store packaging (Capacitor or TWA)
- Official app name & branding
- Decide whether/how to cover AI costs if moving beyond Copy/Paste & bring-your-own key
- Evaluate whether any cloud sync/accounts are ever needed (not before real demand)

---

## 12. Open Decisions & Pre-Sharing Checklists

Track these alongside building Phase 1—none block starting the Demo build:

1. **Gemini API under-18 terms check:** Confirm whether parent-side-only AI behind a PIN complies with Google's current Gemini API terms before enabling `gemini-adapter.js` by default or sharing widely.
2. **App name:** Currently working title `game-chef` / Learning Game Kit. Pick the family-friendly name before wider sharing / Play Store listing.
3. **Teaching-guide educator review:** Have someone with early-childhood education expertise review `docs/TEACHING_GUIDE_*.md` and the phoneme recordings before sharing outside close friends.
4. **Cost model (only if adding hosted AI later):** Measure what one full game costs in tokens before ever offering a hosted/included AI option.
5. **Stitch art pass (Option A):** Schedule right after the Phase 1 Demo layout and zero-scroll tablet tests pass.
