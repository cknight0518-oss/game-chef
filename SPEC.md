# Learning Game Kit (`game-chef`) — Full Product & Technical Specification

> **Status:** Draft v1.2 (Updated with Claude's review)
> **Primary Backbone:** [`docs/VISION.md`](docs/VISION.md)
> **Verified Research Sources:** [`docs/TEACHING_GUIDE_GENERAL.md`](docs/TEACHING_GUIDE_GENERAL.md), [`docs/TEACHING_GUIDE_READING.md`](docs/TEACHING_GUIDE_READING.md), [`docs/TEACHING_GUIDE_MATH.md`](docs/TEACHING_GUIDE_MATH.md)
> **AI Consultant Guide & Cheat Sheets:** [`docs/AI_CONSULTANT_GUIDE.md`](docs/AI_CONSULTANT_GUIDE.md), [`docs/cheatsheets/GENERAL.md`](docs/cheatsheets/GENERAL.md), [`docs/cheatsheets/READING.md`](docs/cheatsheets/READING.md), [`docs/cheatsheets/MATH.md`](docs/cheatsheets/MATH.md)
> **Superseded Reference:** `docs/old spec - outdated.md` (reference only), `BUILD_PLAN.md` and `docs/superpowers/specs/2026-12-25-vision-build-plan.md` (early drafts — will be rebuilt *after* this spec is locked).

**Scope Note:** This is the **complete specification for the entire app**—all **3 game modes**, **10 illustrated worlds**, **7 level types**, **Parent Voice Studio**, **AI Consultant (built-in in-app chat as the goal; Copy/Paste as the testing method until AI provider terms are settled)**, **Checker**, **Adaptive Teaching Engine**, **Offline PWA**, and **Android packaging path**. It includes a **Phased Rollout (Section 11)** marking what ships in **Phase 1a (First Test)** → **Phase 1b (The Demo)** → **Phase 2 (The Full App)** → **Later**, so we never need to write a second spec.

---

## 0. The One Test & Guiding Rule

> **One-line vision:** Parents make learning games for their own kid, just by talking, with an AI partner that knows the research on how young children learn.

Every feature, screen, and technical decision in this spec must pass **both** sides of the vision:

1. **Both people matter equally.** The child gets a game tailored to where they are, full of what they love, made by someone who loves them. The parent gets the joy of making it and watching their child play it. *An app that makes good games but drains the joy out of making them has failed.*
2. **The test for every feature:** *"Would the child still say, 'My mom or dad made this for me'?"* If not, leave it out.

| The app does | The parent does |
|---|---|
| The code, walkthroughs & offline storage | Their own voice (hello, cheers, gentle encouragement, silly boss/surprise lines, and optional letter sounds) |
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
1. **Make creation joyful and effortless** for a tired, non-technical parent—from zero to a playable first level in minutes. **The goal is for everything to happen inside the app** (talking, planning, building, fixing, and updating without ever seeing game code); **Copy/Paste is the testing method** until the AI provider terms question is settled.
2. **Make the game unmistakably personal** via the **Parent Voice Studio** (record everyday lines once per child and reuse them across every game), local child nicknames, favorite themes/characters, and parent-approved questions.
3. **Honor verified early-childhood research** on every question, hint, lesson, wrong answer, and progression step.
4. **Keep family data private and local**—profiles, progress, games, and voice recordings stay on the device in persistent IndexedDB storage with easy backups.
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
- Open-ended AI-generated code running inside the player (the player runs **data only**, and renders all game text strictly as plain text)

### 1.3 Anti-Goals (Would Mean Failure Even If the Code Works)
- A one-tap "generate game" button with nothing of the parent in it
- A babysitter app that encourages longer solo screen time
- An API key setup wall that scares away non-technical parents before they make a single game
- Emoji as the main visual look (emoji are an allowed backup for missing pictures inside a styled sticker frame, while the main look uses illustrated storybook art via Stitch)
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
4. App prompts: **Create your first Child Profile** (saved local nickname, rough age band as a guide only, optional favorite buddy avatar, daily active-play time limit defaulting to `30 min`). *(Phase 1a supports one child profile; sibling profiles unlock in Phase 1b.)*
5. App lands directly on **Parent Studio Home** (NOT a mock child game screen) with one clear primary action: **Make a Game**.
   - *Design note:* If a child tries to enter Play Mode before any approved game exists, a friendly locked card says *"A grown-up is building your game!"* with the press-and-hold Grown-ups button.

### Flow B: Create a Game — AI Consultant (In-App Goal; Copy/Paste for Testing)
1. Parent taps **Make a Game** and selects **which child** the game is for (*"Which child are you designing this game for—your 3-year-old or 6-year-old?"*; auto-selected in Phase 1a).
2. Parent picks subject focus: **Early Reading**, **Early Math**, or **Both**.
3. App displays the **Plain-English Privacy Disclosure** before copying or sending:
   - Explains that whatever the parent types goes to the AI provider.
   - Reminds them **not to share their child's real name, school, or personal details** (*"You can add a nickname privately on your device later"*).
   - For the built-in chat path, clearly notes that the child's saved nickname is **automatically replaced with `[the child]`** before sending.
4. **Consult Method:**
   - **Testing Method (Active Now): Copy & Paste with Any AI** — zero setup, works with ChatGPT, Claude, Gemini, etc. while the AI provider terms question is settled.
   - **The Goal (Built-In AI Chat):** Once AI provider terms are cleared, the parent talks, plans, builds, fixes, and updates **entirely inside the app** without copying, pasting, or seeing game code, and Checker errors are routed back to the AI automatically. Both methods share the exact same prompt builder, Checker, review, and update code.
5. In the Copy/Paste testing flow, parent taps **Copy Consultant Instructions**. The app assembles a single bundle containing:
   - **Build Availability Block** (top and bottom — in Phase 1a, tells the AI only `Boss Quest`, `jungle`, `pick`, `count`, and **one level per game** are available; in Phase 1b, expands to `tracks`/`space`, `sort`/`spell`, and multi-level games)
   - `AI_CONSULTANT_GUIDE.md`
   - `cheatsheets/GENERAL.md` (always) + `cheatsheets/READING.md` and/or `cheatsheets/MATH.md` (selected subjects only)
   - **v1 JSON Game Schema, Starter Picture Catalog (`artKey`), Emoji Backup & Programmatic Shapes Guide** (bundled directly as the schema section below; AI does **not** write walkthroughs)
   - **Level Sizing & Growth Rule:** Start with one level containing **at least 15 different questions** (ask for ~18 so the parent can delete a few during review, or use app-generated `generate` ranges for number levels like `count`). In Phase 1b+, consult the relevant cheat sheets—never an artificial phase/level cap—to decide how big later expansions should be.
6. Parent walks through the guide's **4-step conversation**:
   - **Step 1 (Discover):** 2–3 warm questions about what the child loves and a predicted starting point (with kind Red-Flag Triage, no lecturing).
   - **Step 2 (Plan & OK):** Plain-English plan (world, game mode, starting level/phase, and *why* that order) starting 1 step inside the child's comfort zone; waits for parent's yes.
   - **Step 3 (Build):** AI outputs **one valid v1 JSON game block** (with `{name}` placeholder where the child's nickname belongs).
7. Parent copies the AI's JSON response, returns to the app, and taps **Paste Game** (in the built-in chat goal, this happens automatically).

### Flow C: Automated Checker + Visual Parent Review + Approval Gate
Runs **immediately on paste** (or automatically in built-in chat)—before recording voices—so a parent never spends time recording lines for a broken game file. All game-supplied text is rendered strictly as plain text (`textContent` / proper escaping, never raw HTML):
1. App runs the **Game Checker** (Section 8) right away:
   - **Blocking Errors:** Refuses to save. In Copy/Paste mode, shows plain-English explanations + a **Copy Fix Message** button; in Built-In AI Chat, sends errors back to the AI automatically.
   - **Warnings:** Allows review, highlights the exact item with a gentle amber banner.
2. **Visual Parent Review Screen** renders **every single question** with the actual world frame, Starter Picture Catalog art / styled emoji sticker / SVG shape, choices, hint, `why` line, and parent `tip` (plus resolved local nickname replacing `{name}`).
   - On `pictureOnly` decoding questions, shows the word **under the picture in parent review only** so the parent can verify the picture is clear.
   - On app-generated number levels (`generate`), shows the number range, pictures, and a few sample questions.
3. **Inline Edit:** Parent can tweak wording (`prompt`, `speak`, `hint`, `why`, `tip`, boss/story lines—**not** walkthroughs, which the app writes) or **remove non-story items**. If deleting an item would drop a level below **15 different questions**, the app blocks the delete and offers a ready-to-send message asking the AI for replacements. Edits re-run the Checker automatically.
4. **Mandatory Approval Checkbox:** *"I read every question and made sure the facts and wording fit my child."* Save button remains disabled until ticked.
5. Parent taps **Save Game**. It is saved locally (IndexedDB) under the selected Child Profile, requests persistent browser storage (`navigator.storage.persist()`) if not already granted, and invites the parent into the **Parent Voice Studio** (Flow D).

### Flow D: Parent Voice Studio (Core Feature — Celebratory Final Touch)
Right after approving and saving a game (and editable anytime from Parent Studio or the game's card):
1. App invites the parent warmly into the **Voice Studio** (*"Your voice is the part your child will notice most!"*).
2. Recordings are organized by **who/what they belong to**, so parents never have to re-record everything for a second game:
   - **Child's Everyday Lines (record once per child, reused in every game; optional per-game override):** `greeting`, `cheer` (`cheer:0..2`), `encourage`, `goodbye`.
   - **This Game's Bosses (per game & specific boss):** Each boss displays its own `introLine`, `winLine` (*plays when the child wins*), and `kindLossLine` right beside **that boss's name and picture**, saved under `boss:<bossId>:intro`, `:win`, and `:kindLoss`. If a boss's name or line changes later, the app offers a re-record.
   - **Later-Mode Lines (per game, Phase 2):** `pieceAdded`, `sceneComplete`, `pageTurn`, `storyEnd`.
   - **Family Letter Sounds (shared across all children):** Encourages parents to record the letter sounds used in their game **one tap per sound** (never required; falls back to pre-generated computer clips shipped with the app).
3. **Playback order:** This game's special recording → the child's everyday recording → app voice. (For letter sounds: parent's family recording → shipped computer-generated phoneme clip.)
4. For each slot: big **Record**, **Stop**, **Play**, **Re-record**, and **Use App Voice** buttons.
5. Parent taps **Ready to Play!** (or **Skip for Now**) to hand the tablet to their child.

### Flow E: Child Play Session (Co-Play First)
1. Parent hands tablet to child on **Child Home** (shows *only* that active child's approved games, active-play time indicator, Sticker Book button in Phase 1b+, and a small **press-and-hold Grown-ups** button).
2. In Phase 1a, tapping a game opens straight into its single level (and its boss once mastered—no world map yet). In Phase 1b+, multi-level games open with the **Comfort-Zone Placement Warm-Up** (unscored, up to 3 questions per level, stops at the first miss and places the child **one level before** the first miss, or at Level 1 if they miss there).
3. Playing a level follows the **Teaching Rules** (Section 7):
   - Unscored, skippable 3-step lesson (`Watch` → `Together` → `Your turn`)
   - Active practice round (10 questions, using every question once before repeating any; in Phase 1b+, blended with light review of mastered earlier levels)
   - Gentle error ladder for lessons and practice: 1st miss → hint; 2nd miss → **app-written walkthrough** + let child finish; every question ends with right answer + short `why`
   - **Boss Battles** unlock only after mastering the level (`13/15` first tries) and use **no hints and no walkthroughs**—losses are painless and retries are instant and encouraged (Section 7.4).
   - **Parent Reads / Co-Play toggle** available quietly in the corner (pauses auto-voice and idle nudges; daily active-play timer continues during active questions while the 90-second idle pause stops it whenever they pause to chat).
   - **Parent Confirm / Override control** appears on spoken/read-aloud prompts where only the parent can hear the child.
4. Progress saves **automatically after every answer**.
5. When **active-play daily limit** reaches zero: child calmly finishes the current question, a warm goodbye screen plays (child's recorded `goodbye` clip if set), and play stops until the next day or a parent adds `+10 minutes`.

### Flow F: "Tweak or Grow This Game" Follow-Up Loop (Step 4 — Phase 1b)
1. Parent unlocks **Grown-ups** with their 4-digit PIN (or press-and-hold lock + PIN from Child Home).
2. Opens the child's **Progress & Missed Items** summary (shows mastered levels, tricky levels, and the specific items missed most—never exposing raw code).
3. Parent taps **Tweak or Grow This Game** and picks which levels (if any) they want to tweak or whether to add new ones.
4. App builds a **compact Follow-Up Prompt** (scrubbing nickname to `[the child]`) containing:
   - A **short outline** of the current game, plus the **full JSON only for the levels being changed**
   - Which levels are mastered (`13/15`), which are still tricky, and top missed item examples
   - Instructions telling the AI to follow **Step 4** of `AI_CONSULTANT_GUIDE.md`, **consult the relevant cheat sheets** to decide how big the next expansion should be, and return a **delta update (`kind: "update"`)** containing **only new or changed levels** (Section 5.7).
5. Parent consults with the AI and pastes back the update block (automatic in built-in chat).
6. App merges levels by ID (replacing existing IDs, adding new ones, applying `removeLevelIds`, always keeping the saved game's own ID whatever the AI sends) and runs the Checker on the **whole merged game**.
7. The Visual Parent Review screen **highlights changed and newly added questions at the top** (unchanged previously-approved questions collapsed but expandable). **Nothing changes for the child until the parent approves.**
8. On save: unchanged levels keep all progress; if a level's questions changed, its `13/15` count restarts *unless* it was already mastered; if a boss's name or line changed, Voice Studio offers a re-record.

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
| **P1. Parent Studio Home** | **Quick Child Profile Switcher** at the top in Phase 1b+ (intentional co-play design: switching siblings happens here behind the Parent PIN so a younger sibling cannot accidentally play on an older sibling's profile), primary **Make a Game** button, quiet **Back up now** card whenever data has changed since the last backup (no pop-ups, never on child screens), list of this child's games (status: *Approved*, *Needs Review*, *Voice Ready*), quick links to **Progress** (1b+), **Voice Studio**, **Settings & Backups**, and **Hand to Child**. |
| **P2. Child Profile Manager** | Add/edit local child profiles (nickname, rough age band, buddy avatar, default daily active-play limit). No real-name requirement. *(Single profile in 1a; multi-child in 1b.)* |
| **P3. Make a Game — Setup** | Choose child profile (1b+) → choose subject (`Reading`, `Math`, `Both`) → plain-English privacy disclosure → launches active consult method (**Copy/Paste testing method** now; **Built-In AI Chat** once provider terms are cleared). |
| **P4. Copy/Paste Consultant Hub** *(Testing Method)* | One-tap **Copy Consultant Instructions** (bundles build availability notice + guide + relevant cheat sheets + schema & picture catalog), short 4-step checklist, **Paste Game JSON** box, **Check Game** button. |
| **P5. Built-In AI Chat** *(The Goal — gated by terms)* | Clean parent-only chat UI wired through the swappable AI adapter (Section 4.3). Shows active `[the child]` privacy scrubber badge, build availability banner, automatic Checker error loop-back, and direct transition to Visual Parent Review—parent never copies, pastes, or sees raw JSON. |
| **P6. Parent Voice Studio** | Organized into **Child's Everyday Lines** (reused in every game, optional per-game override), **This Game's Bosses** (each boss's `introLine`, `winLine`, `kindLossLine` shown right beside that boss's name & picture, with re-record prompt if lines change), **Mode Lines** (Phase 2), and **Family Letter Sounds** (tap-by-tap recording with pronunciation tips; splitter deferred/undecided for 1b). Each row: **Record / Stop / Play / Re-record / Reset to App Voice**, duration meter, local storage size indicator. |
| **P7. Checker Report** | Lists **Blocking Errors** (must fix — red) and **Warnings** (review carefully — amber) in plain English (rendered as plain text). Copy/Paste mode provides one-tap **Copy Fix Message**; Built-In AI Chat sends fixes back automatically. **Continue to Review** unlocks when zero blocking errors remain. |
| **P8. Visual Parent Review & Edit** | Card-by-card visual preview of every phase, level, lesson, question, choice, hint, `why`, and `tip` rendered with actual world framing and Starter Picture Catalog art / styled emoji / SVG shapes (all text escaped as plain text). Shows word under picture on `pictureOnly` items (**parent review only**); shows range, pictures, and samples for `generate` number levels. On Follow-Up updates (1b+), changed/new items appear highlighted at the top. Inline text editing (no `walkthrough` field), delete non-story item (offers AI replacement request if deleting would drop below 15), mandatory approval checkbox, **Save Game**. |
| **P9. Progress, Placement & Missed Items** *(Phase 1b)* | Per-level status (*Not started*, *Warm-up*, *Learning*, *Mastered*), first-try accuracy out of last 15, top missed items, manual **Start Here** override, **Re-run Warm-Up**, **Tweak or Grow This Game** button. |
| **P10. Settings, Time Limit & Backups** | Today's active-play minutes remaining + **`+10 minutes`** button; edit default daily cap (default 30 min); **Change PIN** & **Forgot PIN Recovery** setup; persistent storage status; **Export Game / Full Backup (`.json`)** (voice recordings included **by default** in full backups, toggleable); **Import Backup/Game** (single imported games enter as *Needs Review*); **AI Provider Settings** (switched off until terms gate clears); **Clear Device Data**. |

### 3.3 Child Game Screens (No AI, No PIN Controls, Zero Scrolling During Questions)

| Screen | Purpose & Key Controls |
|---|---|
| **C1. Child Home** | Active child's avatar & local greeting (child's everyday voice clip or game override!), big cards for this child's **approved** games, **Sticker Book** button (1b+), subtle remaining-time ring, small press-and-hold **Grown-ups** button. **No sibling switcher here** and **never any backup prompts**. If zero approved games exist, shows *"A grown-up is making your game!"*. |
| **C2. Mode Hub** | In Phase 1a: simple single-level launch screen showing the level + locked/unlocked Boss card (no world map). In Phase 1b+: adapts to `mode` — **World Map** (`boss-quest`), **Growing Scene** (`build-grow`), or **Book Cover / Page Map** (`story-mode`), allowing replay of any unlocked level or beaten boss/page. |
| **C3. Placement Warm-Up** *(Phase 1b)* | Seamless, friendly intro (*"Let's play a quick warm-up to find the just-right spot!"*). Unscored, up to 3 items per level, stops at first miss and places child **one level before** that miss (or Level 1). Automatically skipped on single-level games. |
| **C4. Level Lesson (3 Steps)** | Unscored, parent-skippable (`Skip lesson` icon). Steps: **Watch** → **Together** (delayed tap nudge after several seconds idle) → **Your turn**. |
| **C5. Active Question Play** | Full-screen, zero-scroll play area with big touch targets, **Read Aloud / Repeat** button, quiet **Parent Reads** toggle, visual world frame, **level-type stage** (`pick`, `count` in 1a; +`sort`, `spell` in 1b; +`order`, `give`, `missing` in Phase 2), kind hint / app-written walkthrough banner on misses, `why` celebration strip on completion, and optional **Parent Confirm** buttons on read-aloud items. |
| **C6. Boss Battle (`boss-quest`)** | Unlocked only by mastering the level (mini-boss / 1a boss) or every level in the phase (phase boss). Silly animated boss character (never scary), 3 gentle hearts, progress bar (`6` mini-boss / `10` phase boss), **that specific boss's** voice clips (`boss:<bossId>:*`). **No hints and no walkthroughs.** On miss: boss giggles, 1 heart goes, shows right answer + short `why`, moves on. On 3rd miss: boss wins with silly `kindLossLine`, no sad sounds or lost progress, big **Try Again** button (instant full-heart rematch) + smaller **Practice First** button beside it. |
| **C7. Scene Piece Reveal (`build-grow`)** *(Phase 2)* | Plays right after a right-answer milestone or cleared level: animated piece flies onto `garden` / `rocket` / `treehouse` / `aquarium` with joyful sound / parent cheer clip. No villains, no hearts. |
| **C8. Story Page Turn (`story-mode`)** *(Phase 2)* | Read-along picture-book spread (`storybook`, `adventure`, `bedtime`): short story beat + illustration + embedded question. Answering turns the page with a crisp page-turn animation. |
| **C9. Sticker Book** *(Phase 1b+)* | Illustrated collectible shelf per child profile. Stickers unlock on big milestones (clearing a level, beating a boss, finishing a scene/story) — never on every tap, and never lost after a boss loss. |
| **C10. Time's Up (Warm Stop)** | Appears *after* the current question finishes. Plays child's recorded `goodbye` clip (if set). Friendly illustration + *"Great playing! Time for a break."* + press-and-hold **Grown-ups** button (`+10 minutes` available behind PIN). |

---

## 4. AI Consultant Integration, Testing Method & Privacy Spec

### 4.1 Prompt Assembly (Single Source of Truth)
Both the **Copy/Paste testing method** and the **Built-In AI Chat goal** use the exact same prompt builder (`js/ai/prompt-builder.js`), deterministically assembled from the repo's verified docs:

1. **Build Availability Block (Top & Bottom):**
   - Tells the AI **exactly** which modes, worlds, level types, and game structure are active in the current build—placed at **both the top and bottom** of the prompt so the AI never forgets.
   - **In Phase 1a (First Test):** Instructs the AI to warmly tell the parent that this first test supports **Boss Quest, `jungle` world, `pick` and `count` levels, and one level per game** (parents can still make as many separate games as they like).
   - **In Phase 1b (Demo):** Expands to **Boss Quest, 3 worlds (`jungle`, `tracks`, `space`), 4 level types (`pick`, `sort`, `spell`, `count`), and multi-level games**, while noting `Build & Grow`, `Story Mode`, the other 7 worlds, and `order` / `give` / `missing` are coming in Phase 2.
2. **System Role & Conversation Rules:** `docs/AI_CONSULTANT_GUIDE.md`
3. **Core Cheat Sheet (always loaded):** `docs/cheatsheets/GENERAL.md`
4. **Subject Cheat Sheet(s) (selective — never bloat):**
   - Reading selected → add `docs/cheatsheets/READING.md`
   - Math selected → add `docs/cheatsheets/MATH.md`
   - Both selected → add both
5. **Level Sizing & Organic Growth Guidance:**
   - Every level must have **at least 15 different questions** (ask the AI for **~18** so the parent can delete a few in review without dropping below 15) so a child cannot pass `13/15` by memorizing.
   - For number levels (`count` in 1a+; `give` & `missing` in Phase 2), instruct the AI to use the compact **`generate`** range + pictures format instead of listing every question by hand.
   - For **later expansions (Phase 1b+)**, do **not** impose an artificial `2–4 phases` / `2–4 levels` ceiling—consult the relevant cheat sheets and the child's progress to decide how big the next expansion should be.
6. **Schema, Sound Tags, Picture Catalog & Shapes Section:**
   - Compact summary of Section 5 (referred to directly as *"the schema section below"*—no external `MAKE_A_GAME.md` file required)
   - Strict output rules: single fenced JSON block, `{name}` placeholder, `[sound:s]` tags for spoken letter sounds (never raw `/s/` or `"Sss-un!"` for TTS), **no `walkthrough` field** (app writes walkthroughs), `answerSpoken: true` when intentionally speaking the answer aloud, required `mathCheck` on arithmetic `pick` items, no URLs/HTML/code, close distractors
   - Named **Starter Picture Catalog** (`artKey` list), optional `emoji` backup rule, and **Programmatic SVG Shapes** guide (`shape` object)
7. **Follow-Up Context (Step 4 — Phase 1b):** Short outline of the game + full JSON **only for the levels being changed** + summarized mastery & top missed items (nickname scrubbed), instructing the AI to return a **`kind: "update"`** delta JSON block containing only new or changed levels.

> *Why compact cheat sheets?* Prevents token overflow and keeps the AI focused on the right child's subject without contradicting itself across the three long research guides.

### 4.2 Copy/Paste (Testing Method)
- **Purpose:** Temporary testing workflow so non-technical friends and daycare parents can try making games immediately while AI provider terms are settled—zero API key, zero account, zero cost to the owner.
- Works with **any** AI chat the parent already uses (ChatGPT, Claude, Gemini, etc.).
- UI provides:
  - One-tap **Copy Consultant Instructions** (with fallback text area if clipboard API is blocked).
  - Plain-English **3-bullet "What to do next"** strip (*1. Paste into your AI chat → 2. Answer 2–3 quick questions & say OK → 3. Copy the game code back here*).
  - **Paste Response** box that smartly extracts the first fenced `json` block even if the AI included chatty text around it.
- Shares the **exact same** prompt builder, Checker, Visual Review, and update merge code as Built-In AI Chat.

### 4.3 Built-In AI Chat (The Goal) & Provider Terms Gate
- **The goal for the finished app:** Everything happens cleanly inside the app—the parent talks, plans, builds, fixes, and updates games without ever copying, pasting, or seeing game code. When the Checker finds a blocking error, the app sends the plain-English fix back to the AI automatically before presenting the game to the parent for review.
- Behind a **swappable provider interface** (`js/ai/provider.js`) so we can switch providers cleanly if Gemini's terms do not allow this app:
  ```js
  // Contract every provider adapter must satisfy
  // sendMessage({ systemPrompt, messages, signal }) -> Promise<{ text: string }>
  ```
- Planned initial adapter (`js/ai/gemini-adapter.js`) or alternative provider adapter plugs into the same contract without touching the UI, prompt builder, Checker, or review screens.

> **LEGAL / TERMS GATE (MUST CHECK BEFORE ENABLING):**
> Google's Gemini API terms restrict apps aimed at, or likely to be used by, under-18s. Keep Built-In AI Chat **switched off** until the AI provider terms question is settled (either confirming parent-side-only AI behind a PIN complies, or swapping to a provider whose terms permit it). During testing, **Copy/Paste** runs on the same shared pipeline.

### 4.4 Privacy & Automatic Name Scrubber (`js/ai/privacy.js`)
- **Rule:** Real child names, nicknames, schools, birthdays, and locations never need to leave the device.
- **Automatic scrubber:** Before **any** text leaves the device via Built-In AI Chat (or gets bundled into a Follow-Up prompt for Copy/Paste):
  - Replaces every case-insensitive whole-word occurrence of the child profile's saved `nickname` (and optional `extraScrubWords` if the parent adds sibling names) with **`[the child]`**.
  - Runs as a pure, unit-tested function.
- **Plain-English disclosure (shown every time):**
  - Copy/Paste screen: *"Don't type your child's real name or school into your AI chat. You'll add their nickname privately right here on your device."*
  - Built-In AI Chat screen: *"Messages you type here go to the AI provider. We automatically swap [nickname] to '[the child]' before sending—please still avoid sharing other names, schools, or personal details."*
- **Local-only data:** Profiles, progress logs, game JSON, and recorded parent voice clips stay 100% in browser storage (IndexedDB).

---

## 5. Data Model & v1 JSON Game Schema

### 5.1 Design Principle: Separation of Player & Game Data + Plain-Text Safety
The **Player** owns all code, animations, lessons, walkthroughs, hints, scoring, boss logic, timers, and safety. A **Game File** is pure, validated JSON data—AI never writes executable code that runs in front of a child.

- **Show game text as plain text:** Games come from an AI or another person, so their text is never trusted. Even though the Checker looks for code, the app **always renders all game-supplied text with `textContent` or proper escaping, never as raw HTML**—across Parent Review, the Checker report, and all child screens. Anything that slips through appears harmlessly as odd-looking plain text and does nothing.
- Every valid v1 game file passes the **same schema** across Phase 1a (First Test), Phase 1b (Demo), and Phase 2 (Full App). The `capabilities` check in the Checker flags features not yet active in the current build without rejecting them as malformed schema.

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
      "levels": [ "...1+ Level objects (1 level per game in Phase 1a; grow organically per cheat sheets in Phase 1b+)..." ],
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
*Boss line notes:*
- `bossIntro`, `bossWin`, and `bossKindLoss` are **not** in `voiceSlots`. Each boss uses its **own** `introLine`, `winLine` (**plays when the child wins**), and `kindLossLine` as the Voice Studio script shown beside that boss's name and picture, saved under `boss:<bossId>:intro`, `:win`, and `:kindLoss`.
- Everyday lines (`greeting`, `cheer`, `encourage`, `goodbye`) belong to the **child** (recorded once and reused in every game, with an optional per-game special recording). Later-mode lines (`pieceAdded`, `sceneComplete`, `pageTurn`, `storyEnd`) belong to the **game**.

### 5.3 Enumerations (Locked in v1)
- **`subject`:** `"reading"` | `"math"` | `"both"`
- **`mode`:** `"boss-quest"` | `"build-grow"` | `"story-mode"`
- **`modeConfig.scene`** (when `mode === "build-grow"`): `"garden"` | `"rocket"` | `"treehouse"` | `"aquarium"`
- **`modeConfig.storyStyle`** (when `mode === "story-mode"`): `"storybook"` | `"adventure"` | `"bedtime"`
- **`world`:** `"meadow"` | `"ocean"` | `"space"` | `"city"` | `"snow"` | `"jungle"` | `"farm"` | `"castle"` | `"tracks"` | `"night"`
  *(Individual phases may override `world` for Boss Quest map variety.)*
- **`level.type`:** `"pick"` | `"sort"` | `"order"` | `"spell"` | `"count"` | `"give"` | `"missing"`

### 5.4 Level Object (Bigger Levels to Prevent Memorization; Organic Growth)
- **Minimum 15 different questions per level** `[Design Choice]` (ask the AI for **~18** so a parent can delete a few during review without dropping below 15). Two questions count as the **same** if they have the same prompt, the same right answer, and the same set of choices.
- **Let the app make number questions (`generate`):** For `count` (Phase 1a+), and `give` and `missing` (Phase 2), the AI can send a range and pictures instead of listing every question by hand:
  ```json
  "generate": { "from": 3, "to": 10, "artKeys": ["egg", "leaf"] }
  ```
  - The range and pictures must allow **at least 15 different questions** (e.g., `8 numbers × 2 pictures = 16`).
  - The app gives generated questions **stable deterministic IDs** (e.g., `gen-count-egg-7`) so missed items can still be tracked cleanly.
  - Parent review shows the range, the pictures, and a few sample questions.
- **No artificial phase or level cap:** Phase 1a runs **1 level per game** (parents can make as many separate games as they like). In Phase 1b+, when expanding a game via Flow F, the AI consults the relevant research cheat sheets (`GENERAL.md`, `READING.md`, `MATH.md`) and the child's progress to decide how big the next expansion should be.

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
      "speak": "Listen: [sound:s]. Sun starts with [sound:s].",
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
  "items": [ "...15+ different Item objects (ask AI for ~18) — OR use generate for count/give/missing..." ]
}
```
*Rules:*
- `miniBoss` appears after every level **except the last** in a phase (when `mode === "boss-quest"` and the phase has 2+ levels; Phase 1b+).
- `storyBeat` is required when `mode === "story-mode"`, optional otherwise.
- `buildReward` is used when `mode === "build-grow"`, optional otherwise.
- A level teaches **1 clear rule** only (never mixing unrelated skills in one round).

### 5.5 Item Payloads for All 7 Level Types

Every item shares these common fields (note: **no `walkthrough` field**—the app writes walkthroughs itself in Section 7.3):
- `id` (string, unique within level)
- `speak` (string — exact text read aloud; supports `{name}` and `[sound:<key>]` phoneme tags)
- `answerSpoken` (optional boolean — set `true` when the question intentionally says the answer aloud, e.g., *"Tap the word said"*, so the Checker doesn't flag a false spoiler warning)
- `hint` (string — 1st-miss nudge that makes the child look again without giving the answer)
- `why` (string — short reason shown/spoken after *every* completed question)
- `helperVisual` (optional object — fades out about half the time once child hits `4/5` right; Phase 1b+)
- `parentConfirm` (optional boolean — for spoken/read-aloud items where the parent taps *"Yes, they got it!"* or *"Let's try again"*)
- `storyBeat` (optional object for `story-mode` page turns)

Type-specific `data` payload:

| Type | `data` shape | Rules & Teaching Fit |
|---|---|---|
| **`pick`** | `{ promptDisplay?, pictureOnly?, audioSequence?, choices: [{ id, label?, artKey?, emoji?, shape?, audioKey?, isCorrect }], mathCheck? }` | **2–3 choices max** (close to the right answer, varied across lowest/middle/highest when numeric so the answer isn't always the middle number, shuffled randomly each render). Set `pictureOnly: true` on decoding items (e.g., `bug`/`bus`/`rug`) so labels never spoil the answer. `mathCheck` (`{ op: "+" \| "-", a, b, answer }`) is **required** on arithmetic items so the Checker verifies sums automatically. |
| **`sort`** | `{ bins: [{ id, label, artKey?, emoji?, shape? }], card: { id, label?, artKey?, emoji?, shape?, audioSequence?, binId } }` | **1 card per question item** sorted into **2–3 bins max** (keeps `13/15` mastery, 1st-miss hints, Boss Battle hearts, and zero-scroll layout clean). Great for *"Triangles"* vs. *"Not triangles"*, first sounds, or *3* vs. *Not 3*. |
| **`order`** | `{ cards: [{ id, label?, artKey?, emoji?, shape?, position }] }` | **3–5 items** tapped in sequence (story events, numbers `1–5`, size smallest→biggest, word sentences). |
| **`spell`** | `{ targetWord, tiles: [string], audioHintWord?, letterSoundKeys: [string] }` | **2–5 letter words** built from shuffled letter tiles. Uses **parent-recorded or shipped computer-generated letter-sound audio** (never `"muh"`/`"buh"`). |
| **`count`** | `{ artKey?, emoji?, targetCount, layout: "scattered" \| "line" \| "grid", choices: [number] }` *(or level-level `generate`)* | **Up to 20 items**. Touching an item highlights it with **no running total shown on screen**; child may also tap an answer choice directly without being forced to tap every item (supports subitizing 1–3). |
| **`give`** | `{ artKey?, emoji?, targetCount, traySize }` *(or level-level `generate`)* | Child taps/moves **exact `targetCount`** items onto the mat, then taps **Done**. Practices stopping at the target number (executive function). |
| **`missing`** | `{ sequence: [number \| null], answer: number, choices: [number], skipBy?: number }` *(or level-level `generate`)* | Linear number path (starts at `1` for early math, never `0` unless explicitly playful story). **1 gap**, 2–3 close choices. |

### 5.6 Pictures (`artKey` + Emoji Backup) & Programmatic SVG Shapes
1. **Picture Fallback Order:** **Catalog picture (`artKey`) → `emoji` (in a styled sticker frame) → blocking Checker error.**
   - **Starter Picture Catalog (`assets/catalog.json`):** Ships a curated set of named, illustrated `artKey` IDs covering core early-reading words, favorite kid themes, and countable objects. The active catalog list is injected into the AI prompt.
   - **Emoji backup (`emoji` field):** Any choice, bin, or card can include an `emoji` field (e.g., `"🦭"`, `"🧼"`, `"🧦"` when a level needs 15–18 words starting with `/s/` that aren't all in the starter catalog). Backup emoji always render inside a **styled sticker frame** so they match the storybook look.
   - **Never replace a missing picture with a word card.** A pre-reader cannot use a word card! Word and number cards are **only** for questions where reading the word or number is the point. If a picture item has no valid catalog `artKey`, no `shape`, and no `emoji`, the Checker blocks it.
   - **Parent Review label for `pictureOnly` items:** On `pictureOnly: true` questions, show the word **under the picture in Parent Review only**, so the parent can verify the picture or emoji clearly represents the intended word (hidden during child play).
2. **Programmatic SVG Shapes (`js/ui/shapes.js`):**
   - Any choice, bin, or card can pass a `shape` object: `{ kind: "triangle" | "square" | "rectangle" | "circle" | "oval" | "pentagon" | "hexagon" | "curved-slice" | "open-shape", rotation?: number, scaleX?: number, scaleY?: number, color?: string }`.
   - Allows accurate **rotated, skinny, and non-example shapes** for `MATH.md` Step 7 without separate image files.

### 5.7 Delta Update Schema (`kind: "update"` — Phase 1b)
When tweaking or growing an existing game (Flow F), the app sends a **short outline of the game + full JSON only for the levels being changed**, and the AI returns **only new or changed levels**:

```json
{
  "schemaVersion": 1,
  "kind": "update",
  "gameId": "dino-sounds-2026-12",
  "phases": [
    {
      "id": "phase-1",
      "levels": [ "...full level objects, new or changed only..." ]
    }
  ],
  "removeLevelIds": []
}
```
*Merge rules:*
- Match levels by ID: replace if the ID exists, add if it is new, remove any IDs in `removeLevelIds`.
- **Always keep the saved game's own `id`**, whatever the AI sends.
- Run the **Checker on the whole merged game** before review.
- **Unchanged levels keep all progress.** If a level's questions changed, its `13/15` mastery window restarts **unless it was already mastered** `[Design Choice]`.
- **Nothing changes for the child until the parent reviews and approves.**

### 5.8 Device-Local Data Structures (IndexedDB) & Persistent Storage
Stored in IndexedDB database `game-chef-db` (versioned schema):

- **`settings`**: `{ id: "app", pinHash, recoveryQuestion?, recoveryAnswerHash?, lastActiveChildId, aiProvider: "none" | "gemini", aiKeyEncryptedOrLocal, aiTermsClearedAck, lastBackupAt?, hasUnsavedBackupChanges: boolean, createdAt }`
- **`profiles`**: `{ id, nickname, scrubWords: [string], roughAgeBand, avatarKey, dailyLimitMinutes (default 30), stickerIds: [string], createdAt }`
- **`games`**: `{ id, profileId, gameJson, status: "draft" | "needs-review" | "approved", approvedAt, approvedHash }`
- **`voiceClips`**: `{ id, scope: "child" | "game" | "family", profileId?, gameId?, bossId?, slotKey, scriptHash?, mimeType, blob, durationMs, updatedAt }`
  - `scope: "child"` — everyday lines (`greeting`, `cheer:0..2`, `encourage`, `goodbye`), recorded once per child and reused in every game.
  - `scope: "game"` — per-boss lines (`boss:<bossId>:intro`, `:win`, `:kindLoss`), optional per-game overrides of everyday lines, and later-mode lines (`pieceAdded`, `sceneComplete`, `pageTurn`, `storyEnd`). `scriptHash` detects when a boss's name or line changed so Voice Studio can offer a re-record.
  - `scope: "family"` — shared letter sounds (`phoneme:<key>`) available for every child.
- **`progress`**: `{ id: "${profileId}:${gameId}", currentPhaseId, currentLevelId, placementDone, levelStats: { [levelId]: { status, firstTryWindow: [boolean] (max 15), helperWindow: [boolean] (max 5), totalAttempts, missedItems: { [itemId]: count }, bossCleared, miniBossCleared, lastPlayedAt } }, builtPieces: [string], storyPageIndex }`
- **`playSessions`**: `{ id: "${profileId}:${YYYY-MM-DD}", activePlaySeconds, bonusMinutesGranted }`

**Persistent storage protection:**
- Browsers can evict saved site data (including games and recordings) if storage isn't marked persistent.
- After the parent saves their **first game or voice recording**, call `navigator.storage.persist()` where supported.
- If the browser declines persistent storage, tell the parent plainly and suggest **adding the app to the Home Screen** and **making a backup**.
- Whenever games, profiles, progress, or voice recordings change since `lastBackupAt`, show a quiet **Back up now** card on **P1. Parent Studio Home** (no pop-ups, and **never** on child screens).

### 5.9 Backup, Export & Import Approval Rules (`.json`)
- **Single-game export** OR **Full family backup** (all profiles, games, progress, sticker books, and voice clips).
- **Voice recordings toggle:** Included **by default** in full family backups (`OFF` by default for single-game exports so families don't accidentally share their voices when sending a game to a friend — still toggleable ON/OFF for both) `[Design Choice]`.
  - When **OFF**: lightweight `.json` file (KB range).
  - When **ON**: embeds voice clips (child everyday lines, game/boss lines, and family phoneme clips) as base64 data URIs with `mimeType`, `scope`, and `slotKey` inside `"voiceClips"` (showing an estimated file size before saving, e.g., *"~1.4 MB with your voice recordings"*).
- **Import approval gate:**
  - **Single imported game:** Always enters Parent Studio as **Needs Review** and opens in Visual Parent Review. A child **cannot see or play it** until the parent reads and approves it.
  - **Restoring the family's own full backup:** Can preserve earlier approvals after asking the parent to confirm *"This is my own family backup"* `[Design Choice]`.
- Import always validates via the Checker before writing, tests imported audio clip compatibility on the receiving device, and asks before overwriting existing IDs.

---

## 6. Parent Voice Studio & Phonics Audio Spec

### 6.1 Recording Slots, Ownership Scopes & Playback Order
| Scope | Slot Key | Required? | Purpose | Script Source |
|---|---|---|---|---|
| **Child** *(record once, reuse in every game; optional per-game override)* | `greeting` | Optional | Child Home / game start | *"Hi {name}! Ready to play?"* (or game's `voiceSlots.greeting`) |
| **Child** *(reusable + optional override)* | `cheer` (`cheer:0..2`) | Optional | Rotating cheers on right answers / milestones | *"Great thinking!"* / *"You got it!"* |
| **Child** *(reusable + optional override)* | `encourage` | Optional | Soft tone on 1st/2nd miss (practice only) | *"Ooh, good try! Let's look one more time."* |
| **Child** *(reusable + optional override)* | `goodbye` | Optional | Daily time's-up warm stop | *"Great playing today, {name}! Time for a break."* |
| **Game + Specific Boss** | `boss:<bossId>:intro` | Optional | That boss's battle start | Shown beside **that boss's name & picture** using `boss.introLine` |
| **Game + Specific Boss** | `boss:<bossId>:win` | Optional | Played when **the child wins** | Shown beside that boss using `boss.winLine` |
| **Game + Specific Boss** | `boss:<bossId>:kindLoss` | Optional | Played on 3rd miss (boss wins kindly) | Shown beside that boss using `boss.kindLossLine` |
| **Game** *(Phase 2)* | `pieceAdded` / `sceneComplete` | Optional | `build-grow` piece added / scene finished | `voiceSlots.pieceAdded` / `sceneComplete` |
| **Game** *(Phase 2)* | `pageTurn` / `storyEnd` | Optional | `story-mode` page turn / book finish | `voiceSlots.pageTurn` / `storyEnd` |
| **Family** *(all children)* | `phoneme:<key>` | Optional | Crisp letter sounds (`a–z`, `sh`, `ch`, `th`) | One-tap prompt + crisp sound coaching |

- **Everyday line playback order:** **This game's special recording → the child's everyday recording → app voice.**
- **Boss line guarantee:** The boss line played **always belongs to the specific boss on screen** (`boss:<bossId>:*`). If a boss's name or line changes after recording (detected via `scriptHash`), Voice Studio prompts the parent to re-record so the spoken name never mismatches the boss on screen.

### 6.2 Browser Codec & Cross-Device Reliability Strategy
- Use `MediaRecorder` with cross-device capability detection in order:
  1. `audio/mp4` (broadest cross-device playback between Android Chrome and Apple Safari/iPad)
  2. `audio/webm;codecs=opus` (Android Chrome / Desktop Chrome & Firefox fallback)
  3. Plain `audio/webm` fallback
- Store the **exact detected `mimeType`** alongside each Blob in IndexedDB.
- **Cross-device import check:** When importing a `.json` backup with voice clips onto a different device, check `<audio>.canPlayType(mimeType)` (or decode test). If a specific clip cannot be played on the receiving browser, show a clear, friendly notice (*"Some recordings from another tablet couldn't play here—we'll use the app voice for those until you re-record"*) and fall back cleanly instead of failing silently.
- Cap single clip duration gently at **12 seconds** (plenty for greetings/cheers/boss lines, keeps exports compact).
- Request microphone permission **only when the parent taps Record** (never on page load). Show clear plain-English error states if mic permission is denied or unavailable.
- **Fallback chain on every audio cue:** Parent recording (per scope order above) → shipped local audio asset (for phonemes) → crisp Web Speech API voice → quiet visual text banner (if device has no voices).

### 6.3 Letter Sounds: Parent Recordings & Shipped Computer-Generated Clips
- **Rule from reading research:** Early reading requires **crisp, pure phonemes** (e.g., `/m/`, `/s/`, `/a/`, `/p/`, `/t/`), **never** adding an `"uh"` (schwa) like `"muh"` or `"buh"`.
- **Playback order:** **Parent's family recording (`phoneme:<key>`) → pre-generated computer clip shipped with the app (`assets/audio/phonemes/<key>`).**
  - **Never use the device's live TTS for single letters:** live device voices vary across tablets and routinely say the letter's name (`"ess"`) or add `"uh"` (`"buh"`).
- **Sound-Tag Parsing (`[sound:<key>]`):**
  - Because browser TTS misreads `"/s/"` or `"Sss-un!"`, game JSON uses **`[sound:s]`** (e.g., `"Listen: [sound:s]. Sun starts with [sound:s]."`), and the audio engine also auto-normalizes accidental `/s/` tokens.
  - The audio player (`js/audio/player.js`) splits `speak` text around `[sound:...]` tokens, speaks the surrounding words via TTS, and **splices in the exact phoneme audio clip** in sequence—supporting both single sounds and oral blending (`[sound:s] [sound:u] [sound:n]`).
- **Pre-generated Computer Clips Shipped with App (`assets/audio/phonemes/`):**
  - Generated ahead of time and bundled offline (26 single-letter sounds for Phase 1a; digraphs `sh`, `ch`, `th` for Phase 2), pre-cached by the Service Worker.
  - **Mandatory listening check before shipping:** Someone must listen to every shipped clip—especially stop sounds (`b, d, p, t, k, g`). If any clip sounds wrong, replace it with a cleanly recorded one before release.
- **Parent-Recorded Letter Sounds (Encouraged, One Tap Per Sound):**
  - Voice Studio encourages parents to record the letter sounds used in their child's game **one tap per sound** (never required), with short pronunciation coaching (*"For `/p/`, make just the quick puff of air—not 'puh'"*). Recordings belong to the **family** and work across all children and games.
  - **Sound splitter — undecided (left out of Phase 1a):** Quiet stop sounds like `/p/` and `/t/` are easy for an automated silence-splitter to miss, and tap-by-tap already handles a game's 4–6 sounds simply. Leave any batch sound-splitter **out of Phase 1a** and mark it **"decide later" in Phase 1b** based on whether parents actually find tap-by-tap annoying.

---

## 7. Teaching Rules & Adaptive Engine Spec

Every rule below marks whether it comes from the **verified research guides** or is **`[Design Choice]`** (our own design choice, per `VISION.md`).

### 7.1 Comfort-Zone Start & Unscored Placement Warm-Up *(Phase 1b)*
- **Source:** `AI_CONSULTANT_GUIDE.md` & `GENERAL.md` (follow the child, not the age).
- The parent interview produces a *predicted* starting point, **never set in stone**.
- Multi-level games start with an **unscored placement warm-up**:
  - Tests up to **3 items per level** in order (using items from each level's `items` list or generated pool).
  - **Stops at the first miss** and places the child **one level before the first miss** (or at **Level 1** if they miss on Level 1), so they truly start inside their comfort zone.
  - **Skipped levels count toward unlocking the phase boss** `[Design Choice]`.
  - Warm-up answers **do not** count toward `13/15` mastery or boss hearts.
  - Parent can skip warm-up or manually tap **"Start Here"** on any level in **P9. Progress**.
- **Edge cases:**
  - **Single-level game (all of Phase 1a):** Automatically skips placement warm-up and starts straight in Level 1's 3-step lesson.
  - **First-item miss on Level 1:** Starts kindly at Level 1 with its full 3-step lesson—zero shame.
  - **Aces every level in warm-up:** Celebrates warmly, unlocks all levels for replay/boss play, and shows a quiet note for the parent suggesting **"Tweak or Grow This Game."**

### 7.2 Three-Step Unscored Lesson (`Watch → Together → Your turn`)
- **Source:** `GENERAL.md` (guided play, model before independent practice).
- Every level starts with a short 3-step lesson (unscored, skippable via a clear parent icon):
  1. **Watch:** Player demonstrates one example with spoken narration and clear visual highlighting.
  2. **Together:** Child tries a guided example; **only after ~5 seconds of idle time** `[Design Choice]` does a gentle visual nudge point where to tap.
  3. **Your turn:** Child solves one practice example independently before the scored round begins.

### 7.3 Error Ladder & App-Written Walkthroughs *(Lessons & Practice Only)*
- **Source:** `GENERAL.md`, `READING.md`, `MATH.md` (Siegler 1995 — explain *why* on right answers; avoid asking young kids to explain *wrong* answers).
- *Scope note:* This error ladder covers **lessons and practice rounds**. **Boss Battles (Section 7.4) are a deliberate exception**—no hints or walkthroughs during a boss battle.
- **1st miss:** Calm, shame-free encouragement + **item's `hint`** (directs attention to look again; never reveals the answer).
- **2nd miss (App-Written Walkthrough):** The **app** (not the AI) demonstrates how the question works, then lets the child **finish the tap themselves** (never auto-advances past them):

| Type | What the app does on a 2nd miss |
|---|---|
| `pick` | Reads the `why`, gently highlights the right answer, and waits for the child to tap it. For sums with pictures, counts both groups aloud first. |
| `count` | Counts each item aloud, slowly. |
| `sort` | Repeats what each bin is for, then points to the right one. |
| `spell` | Plays each letter sound in order and points to the next tile. |
| `order` | Points to the next card, one at a time. |
| `give` | Counts aloud as items are added and stops at the target. |
| `missing` | Counts along the row up to the gap. |

- **Every completed question** ends with the **right answer + short `why`**.
- **First-try tracking:** Only a clean first-try right answer pushes `true` into the mastery window; getting it right after a hint/walkthrough pushes `false` (still celebrated kindly!).
- **No countdown timers** on any question—calm "think time" prevents impulsive guessing.

### 7.4 Mastery, Practice Rounds, No-Repeat Deck & Earned Boss Battles
- **Level Mastery:** **`13` first-try right out of the last `15`** `[Design Choice]` — tracked as a sliding window of booleans (`firstTryWindow`, max length 15). **Once a level is mastered, it stays mastered and its boss stays permanently unlocked**—even if the child later taps **Practice First** and misses several questions.
- **Practice Round Length:** **`10` questions** `[Design Choice]` per round—mostly the current level; in Phase 1b+, blended with **~20% review** (2 questions) from previously mastered levels when available, to reinforce retention without topic-switching chaos.
- **Use every question once before repeating any:** Every level has **at least 15 different questions** (or generated equivalents). The engine deals through every unused question in the level before repeating any—preventing a child from passing `13/15` by memorizing a tiny pool. Once all questions have been seen, the next shuffle avoids back-to-back duplicates and slightly favors previously missed items.
- **Boss Battle Rules (`boss-quest`) — Deliberate Exception to Section 7.3:**
  - **Earning the boss:**
    - A **mini-boss** (Phase 1b+) unlocks when its level is mastered (`13` of the last `15` first tries).
    - A **phase boss** (and the single boss in Phase 1a) unlocks when **every level in the phase is mastered** (including any levels skipped via placement warm-up in Phase 1b+).
  - **Targets:** Mini-boss = **`6` right to win** `[Design Choice]`; Big Phase Boss = **`10` right to win** `[Design Choice]`; **`3` hearts** in both.
  - **No hints and no walkthroughs** in a boss battle. (This is a deliberate exception to the hint and walkthrough rules in Section 7.3, which cover lessons and practice.)
  - **On a miss:** The boss giggles, 1 heart goes, the game shows the right answer with its short `why`, and play moves on.
  - **On the 3rd miss:** The boss wins with a silly line (`kindLossLine`). **No sad sounds, no lost progress, no lost stickers.** The level stays mastered and the boss stays unlocked.
  - **Easy, encouraged retries:** Show one big **Try Again** button (starts a new battle right away with full hearts) and a smaller **Practice First** button beside it. No waiting, and no need to earn the boss again.
  - **Never quietly make the boss easier after losses.** Losing is allowed and painless. *(At exactly a 13/15 answer rate, a child beats a 10-right, 3-miss boss about 4 times in 5—so losses happen occasionally without feeling unfair.)*
  - **Winning & Mastery:** `winLine` plays when **the child wins**. Boss Battle answers **do not** count toward `13/15` level mastery. Beaten bosses stay replayable anytime.

### 7.5 Helper-Picture Fading *(Phase 1b)*
- **Source:** `MATH.md` & `GENERAL.md` (fade scaffolds as understanding grows).
- When a question includes `helperVisual` (e.g., countable dots next to a numeral):
  - Track the last **`5`** attempts on that level (`helperWindow`).
  - Once the child gets **`4` of the last `5` right** `[Design Choice]`, hide `helperVisual` on **about 50% of questions** so the child builds independent mental skill.
  - If accuracy drops below `3/5`, automatically bring helper visuals back.

### 7.6 Touch-to-Count, Subitizing & Wrong-Choice Rules
- **Counting (`count` & `give`):** Touching each item highlights it with a soft chime/pulse. **Never show a running total on screen** (`MATH.md` — the child does the counting). In `count`, the child may also **tap an answer choice directly** without being forced to tap every item (supports instant subitizing for 1–3 items). On a 2nd miss in lessons/practice, the app-written walkthrough counts each item aloud slowly.
- **Wrong choices:** **Max 3 choices** (`GENERAL.md`). Numeric distractors must be **close to the right answer** and **varied across lowest, middle, and highest roughly equally** across a level (e.g., for `5`, mix `[3, 4, 5]`, `[4, 5, 6]`, and `[5, 6, 7]` so a child can't guess the middle number without counting), displayed in **random order** every time.
- **Number lists:** Linear paths starting at **`1`** (not `0`, `MATH.md`).

### 7.7 Parent Reads / Co-Play Mode & Parent Confirmation
- Quiet **Parent Reads** toggle in the question corner:
  - Pauses **automatic read-aloud TTS and delayed idle nudges only** so parent and child can read, pause, and talk together at their own pace. *(The daily active-play timer continues counting during active questions; the 90-second idle auto-pause stops the clock naturally whenever they pause to talk or take a break.)*
  - Parent can still tap the **Repeat** speaker button anytime.
- **Parent Confirm / Override** (for items marked `parentConfirm: true`, e.g., reading a word/sentence aloud):
  - Shows two calm, parent-sized buttons (*"They read it!"* / *"Let's practice it again"*) because only the parent can hear whether the child read it accurately.

---

## 8. Checker & Parent Safety Gate Spec

The **Checker** (`js/engine/checker.js`) is a pure, deterministic, unit-tested module that validates every game JSON (and every merged `kind: "update"` game) before review and before saving. It catches structural bugs and wrong math—**and never claims to verify real-world facts**, which is why the parent reads and approves every question.

### 8.1 Blocking Errors (Refuse to Save)
*Defense in depth:* Even though `UNSAFE_CONTENT` blocks HTML and links, the app **always renders all game-supplied text with `textContent` or proper escaping, never as raw HTML**—across Parent Review, the Checker report, and all child screens.

| Code | What it catches | Plain-English Message Example |
|---|---|---|
| `INVALID_JSON` | Broken/unparseable JSON | *"That didn't paste as clean game code. Try copying the whole code block again."* |
| `MISSING_REQUIRED` | Missing `schemaVersion`, `id`, `title`, `mode`, `world`, `phases` (min 1), `levels` (min 1), `items` (or `generate` on supported number levels), `speak`, `hint`, `why`, or `lesson` (no upper cap on phases/levels; if the AI accidentally includes a `walkthrough` field, strip it silently rather than blocking—the app writes all walkthroughs itself) | *"Level 'First Sounds' is missing its hint for question 3."* |
| `BAD_ENUM` | Unknown `mode`, `world`, `scene`, `storyStyle`, `subject`, or `level.type` | *"This game uses world 'volcano', which isn't in the kit. Pick one of the 10 worlds."* |
| `UNSUPPORTED_IN_BUILD` | Valid v1 feature not yet active in the current build (e.g., in Phase 1a: anything outside `Boss Quest`, `jungle`, `pick`, `count`, or more than 1 level per game; in Phase 1b: Phase 2 modes, worlds, or level types) | *"Story Mode isn't available yet in this test! Ask the AI to rebuild this one as Boss Quest in Jungle world."* |
| `MISSING_PICTURE` | A picture item/choice has neither a valid catalog `artKey`, a valid `shape`, nor a backup `emoji` (never fall back to a word card for a pre-reader!) | *"Question 'First Sound /s/' uses picture 'muddy-seal' which isn't in the picture list and has no backup emoji."* |
| `DUPLICATE_ID` | Duplicate phase, level, item, or choice IDs | *"Two questions share the same ID ('q1'). Each needs its own name."* |
| `DUPLICATE_CHOICES` | Two identical choices in a `pick` or `missing` question | *"Question 'Count Apples' has the answer '4' twice."* |
| `WRONG_CHOICE_COUNT` | `pick`/`missing` not 2–3 choices; `sort` not 2–3 bins (or missing single `card`); `order` not 3–5 cards | *"Keep choices to 2 or 3 per question so young kids aren't overwhelmed."* |
| `UNSAFE_CONTENT` | Contains `<script>`, HTML tags, `javascript:`, `http://`, `https://`, or event handlers | *"We found a link or code inside this question. Games must be plain words only."* |
| `BAD_MATH` | Missing or wrong `mathCheck` on arithmetic `pick` items, simple `+`/`-` pattern mismatch detected in `speak`/`promptDisplay`, `count`/`give` `targetCount` invalid (`<1` or `>20` or `> traySize`), OR `missing` answer doesn't fit sequence | *"The sum says 3 + 1, which is 4, not 5."* |
| `TOO_FEW_ITEMS` | Fewer than **15 different questions** in a level (where two questions are the same if they share the same prompt, right answer, and set of choices), OR a `generate` range × pictures yielding fewer than 15 different questions, OR invalid boss target | *"Level 1 only has 14 different questions—add at least 1 more so your child can't pass just by memorizing."* |

### 8.2 Warnings (Allow Review, Highlight Clearly in Amber)
- **Possible spoiler:**
  - Warn when `speak` says the exact answer word/number **without `answerSpoken: true`**.
  - **Never** warn on `spell` for saying its target word.
  - **Always** warn if `hint` gives away the answer!
- **Boss name mismatch:** Warn when a boss's `introLine`, `winLine`, or `kindLossLine` mentions a **different boss's name**.
- **Unusual phonics cue:** `spell` word uses irregular spelling or exceeds 5 letters for a beginner level.
- **Missing tip:** Level has no parent `tip` line.
- **Large export warning:** Embedded voice clips exceed ~5 MB.

### 8.3 Plain-English Fix Export (Testing) & Auto-Fix Loop (Goal)
When blocking errors appear, the Checker generates a **single plain-English Fix Message** listing every error. In Copy/Paste testing mode, the parent taps **Copy Fix Message** to paste back into their AI chat; in the Built-In AI Chat goal, the app sends it back to the AI automatically.

### 8.4 Visual Parent Review & Mandatory Approval Gate
- Renders **every question** as plain text (`textContent` / proper escaping) with actual world framing, Starter Picture Catalog art / styled emoji sticker / SVG shape, resolved local nickname (replacing `{name}`), choices, hint, `why`, and `tip`.
- On `pictureOnly: true` questions, displays the word **under the picture in Parent Review only** so the parent can check picture clarity.
- On `generate` number levels, displays the range, chosen pictures, and a few sample generated questions.
- On **Follow-Up expansions (Flow F, Phase 1b)**, highlights changed and newly added questions at the top while keeping unchanged previously-approved questions collapsed (yet expandable).
- Supports **inline editing** of text fields (`prompt`, `speak`, `hint`, `why`, `tip`, boss/story lines—no `walkthrough` field) and **removing non-story items**. If deleting an item would drop a level **below 15 different questions**, the app refuses deletion and offers a ready-to-send message asking the AI for replacements.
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
| `jungle` | Dinosaurs & Jungle | Warm fern greens, sunny volcano amber | **Phase 1a (First Test)** |
| `tracks` | Trucks & Trains | Bright sky blue, terracotta rail, cheerful yellow | **Phase 1b (Demo)** |
| `space` | Outer Space | Soft indigo dusk, friendly starlight gold, coral planets | **Phase 1b (Demo)** |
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
- **Default cap:** **`30 minutes`** per child profile per calendar day `[Design Choice]`. *(Included as a simple daily limit right in Phase 1a, since `VISION.md` lists a parent-set time limit under "What has to stay true.")*
- **What counts:** *Only* seconds spent in **active interactive child play** (`C3`–`C8` screens while the tab/app is visible and active—including while **Parent Reads** is on, since parent and child are actively playing together).
- **What does NOT count:**
  - App open on Home (`C1`), Mode Hub (`C2`), or Sticker Book (`C9`)
  - Any Parent Studio screen (`P1`–`P10`)
  - Screen locked, tab backgrounded, or idle > **90 seconds** without a tap `[Design Choice]` (auto-pauses timer gracefully until next tap, e.g., when pausing to talk or grab a snack)
- **Soft stop:** When `activePlaySeconds >= dailyLimitSeconds`, **never interrupt mid-question**. Set `timeUpPending = true`, let the child finish and hear the `why`, then transition calmly to `C10. Time's Up`.
- **Parent override:** **`+10 minutes`** button inside **P10** (behind PIN) immediately adds 10 bonus minutes to today's `playSessions` record.

### 10.2 Offline-First PWA Architecture & Persistent Storage
- **Zero build step:** Pure HTML (`index.html`), modular CSS (`css/`), and native ES modules (`js/`).
- **Service Worker (`sw.js`):** Pre-caches app shell (`index.html`, `css/*`, `js/*`, bundled fonts, `assets/catalog.json`, `assets/audio/phonemes/*`, active world art, and `docs/` prompt files needed for prompt assembly) using a **versioned cache name** for clean offline updates.
- **Persistent storage:** Calls `navigator.storage.persist()` after the parent saves their first game or recording. If declined, warns plainly and recommends Add to Home Screen + making a backup. Quiet **Back up now** card in Parent Studio whenever data has changed since the last backup.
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
│   ├── db.js                 # IndexedDB wrapper + navigator.storage.persist()
│   ├── capabilities.js       # Declares active Phase 1a / 1b / 2 features
│   ├── engine/
│   │   ├── checker.js        # Pure validation, 15+ unique check, math checks, picture/emoji check, boss-name warning
│   │   ├── generator.js      # Pure deterministic number-question generator (count, give, missing) with stable IDs
│   │   ├── merge.js          # Pure kind:"update" delta merger (Phase 1b)
│   │   ├── mastery.js        # Pure 13/15 window, no-repeat deck, earned bosses, 4/5 helper fading, placement warm-up
│   │   ├── walkthrough.js    # App-written 2nd-miss walkthrough driver for all 7 level types (lessons & practice only)
│   │   ├── timer.js          # Pure active-play timer logic & 90s idle pause
│   │   └── backup.js         # Export/import JSON + voice clips (default ON for full backup) + approval gating
│   ├── ai/
│   │   ├── privacy.js        # Pure [the child] nickname scrubber
│   │   ├── prompt-builder.js # Assembles top/bottom availability block + guide + cheat sheets + schema & catalog
│   │   ├── provider.js       # Swappable adapter interface (used by Built-In AI Chat goal)
│   │   └── gemini-adapter.js # Swappable provider adapter (switched off until terms gate clears)
│   ├── audio/
│   │   ├── voice-studio.js   # MediaRecorder capture (mp4-first), child/game/boss/family scopes, IndexedDB persistence
│   │   └── player.js         # [sound:...] parser & playback chain (game override -> child everyday -> shipped/TTS)
│   └── ui/
│       ├── safe-text.js      # Plain-text DOM helper (textContent / escaping; never raw HTML for game strings)
│       ├── shapes.js         # Programmatic SVG renderer for rotated/less-typical geometry shapes
│       ├── parent/           # P1–P10 Parent Studio screens
│       └── child/            # C1–C10 Child Game screens + level renderers
├── assets/
│   ├── catalog.json          # Starter Picture Catalog (guaranteed artKey list)
│   ├── fonts/                # Self-hosted rounded sans-serif
│   ├── audio/phonemes/       # Pre-generated computer letter-sound clips (listened to before shipping)
│   ├── worlds/               # World theme packs (jungle in 1a; tracks, space in 1b; +7 in Phase 2)
│   └── stickers/             # Illustrated Sticker Book assets (Phase 1b+)
├── docs/                     # Existing vision, verified research guides, AI guide & cheat sheets
└── test/                     # node --test unit tests
```
*(Note: No `phoneme-splicer.js` in Phase 1a; batch sound-splitting is marked "decide later" in Phase 1b.)*

### 10.4 Testing Strategy
1. **Automated Unit Tests (`node --test` — pure ES modules, zero browser needed):**
   - `checker.test.js`:
     - Valid v1 games across all 3 modes & 7 level types; `UNSUPPORTED_IN_BUILD` for Phase 1a vs. 1b vs. 2.
     - **A level with 14 different questions is refused; 15 is accepted** (including duplicate detection by same prompt + right answer + choice set, and `generate` range × pictures ≥15).
     - `MISSING_PICTURE` blocks picture items with no catalog `artKey`, no `shape`, and no `emoji`; allows styled `emoji` backup.
     - Required `mathCheck` + arithmetic text scan; `DUPLICATE_CHOICES`; `UNSAFE_CONTENT`.
     - Spoiler warnings: warns on unspoken flag, respects `answerSpoken: true`, **never** warns on `spell` for saying its word, **does** warn when `hint` gives away the answer.
     - Boss name mismatch warning when a boss's lines mention a different boss's name.
   - `mastery.test.js`:
     - **`13/15` sliding window** (first tries only) & **no question repeats until all have been used**.
     - **Boss stays locked until the level (or all phase levels) is mastered, and stays unlocked after a loss.**
     - **Boss battle never shows a hint or a walkthrough** (1st miss costs 1 heart, shows right answer + `why`; 3rd miss ends kindly with zero lost progress/stickers).
     - **Placement starts one level before the first miss** (or Level 1 if missed there), skipped levels count toward phase boss, single-level games skip warm-up, all-passed celebration.
     - `4/5` helper-picture fading & restore, `20%` review mix (Phase 1b).
   - `merge.test.js`: **An update (`kind: "update"`) changes only the levels it includes**, preserves saved game's own `id`, preserves unchanged level progress, restarts `13/15` on changed non-mastered levels, and preserves mastered status.
   - `voice.test.js` & `audio.test.js`:
     - **Everyday recordings play in a second game without re-recording** (playback order: game override → child everyday → app voice).
     - **The boss line played always belongs to the boss on screen** (`boss:<bossId>:*`), and `scriptHash` flags a re-record if the boss's name/line changes.
     - `[sound:s]` and `/s/` tag parsing & sequence splicing; family phoneme priority over shipped clips.
   - `backup.test.js`:
     - **An imported single game cannot be played before parent approval** (lands in `needs-review`).
     - **Restore onto an empty device, with and without voice recordings** (full backup includes recordings by default and preserves earlier approvals after parent confirms it is their backup).
   - `safe-text.test.js`: **Game text containing HTML (`<script>`, `<img onerror=...>`, `<b>`) appears as plain text**, never interpreted as HTML, across Parent Review, Checker report, and child screens.
   - `timer.test.js`: counts active play (including with `Parent Reads` enabled), pauses on Home/Grown-ups/background/90s-idle, soft-stop finishes current question, `+10 min` bonus, midnight day rollover.
   - `privacy.test.js`: case-insensitive whole-word `[the child]` scrubbing, punctuation boundaries, extra scrub words, no partial-word mangling.
   - `prompt-builder.test.js`: selective cheat-sheet loading, Starter Picture Catalog + emoji backup rules, 15+/~18 sizing, `generate` guidance, no `walkthrough` field, and top+bottom Phase 1a / 1b availability notices.
2. **Manual Tablet Verification Checklist (Real Android Tablet + Phone):**
   - Zero scrolling during every level type in portrait **and** landscape.
   - Recording everyday child lines once and confirming they play automatically in a second game; recording boss lines beside the matching boss's name/picture; tap-by-tap family letter sounds.
   - Airplane mode test: open app offline, play a level, hear crisp phonics sounds (never `"slash ess slash"` or `"Sss-un"`), close & reopen, confirm persistent storage & progress.
   - Time limit test: set low cap, play past it (including with `Parent Reads` on), verify soft-stop finishes the question and stops cleanly.
   - Practice vs. Boss test: verify 1st-miss hint + 2nd-miss app-written walkthrough in practice; verify **no hints or walkthroughs** in boss battle, painless 3-miss loss, and instant **Try Again**.
   - Parent Review & Safety test: verify `pictureOnly` shows word under picture in review only, edit inline, attempt deleting below 15, import a single game and confirm child cannot see it until approved, paste HTML in text and verify it renders as plain text.
   - Backup/restore test: restore full backup onto a clean browser/device with and without recordings.
   - Forgot PIN recovery test: reset PIN via grown-up math/recovery check without losing games or voice recordings.
   - Real-child co-play observation with a 3–6-year-old: note where they smile, hesitate, or need a parent hint.

### 10.5 Future Android / Play Store Packaging Path
Because the app is a **100% static, offline-first web bundle with zero build step**:
- Wrap the exact static folder later with **Capacitor** (preferred for native mic permissions, clean Android back-button handling, and reliable IndexedDB storage) or **Trusted Web Activity (TWA)**.
- No architecture rewrite required; `js/audio/voice-studio.js` and `sw.js` stay clean behind small platform guards.

---

## 11. Phased Rollout (First Test → Demo → Full App → Later)

Everything above is specified once for the **full app**. We build and release it in four clear stages—keeping the first test as small as possible so we learn whether parents love making games right away:

### Phase 1a: First Test *(Smallest thing a parent can make and a child can play)*
- **Scope:** One child profile, one world (`jungle`), **Boss Quest** only, **one level per game** (parents can make as many separate games as they like; hide the `"Both"` subject option in 1a since one level teaches one skill), hosted on a permanent HTTPS URL (**GitHub Pages**) so tablet mic recording and device storage stay stable.
- **Two level types:** `pick` and `count` (with `generate` support for `count` so levels easily have 15+ different questions).
- **Full v1 schema & Checker** (flags features outside 1a—including programmatic `shape` geometry—with `UNSUPPORTED_IN_BUILD`, enforces ≥15 different questions, picture → emoji → block rule, math checks, forgiving JSON cleanup for harmless slips, plain-text rendering everywhere).
- **Testing consult flow:** Copy instructions (filtering the guide's Building Blocks section so the AI sees only Boss Quest, `jungle`, `pick`, `count`, and 1 level per game), paste game JSON, Checker, Visual Parent Review & mandatory approval gate (including approval gate on imported games).
- **Voice Studio:** Child everyday lines (reused across games), per-boss lines shown beside that boss's name & picture, and family letter sounds recorded **one tap at a time** (with pre-generated computer phoneme clips shipped as default; **no sound splitter in 1a**).
- **Core teaching & boss loop:** 3-step lesson, 1st-miss hints, 2nd-miss **app-written walkthroughs**, 10-question no-repeat rounds, sticky `13/15` mastery, and **one boss unlocked by mastering the level** (no world map; no hints/walkthroughs in boss battle; painless 3-miss loss + instant **Try Again**).
- **Safety, storage & time:** Parent PIN with kid-proof Forgot PIN, `navigator.storage.persist()`, basic backup & restore (voice clips **ON** by default in full backups, **OFF** by default in single-game exports) + quiet **Back up now** card, and a **simple daily time limit** (per `VISION.md`), plus offline PWA (PNG + SVG icons) and `node --test` suite.

### Phase 1b: The Demo *(Build only if parents want to make a second game)*
- Everything else from the demo vision:
  - Sibling child profiles (quick switcher behind PIN in Parent Studio) and `"Both"` subject option for multi-level games
  - Games with multiple levels & phases, **Placement Warm-Up** (starting one level before the first miss), **mini-bosses**, and the **World Map**
  - Two more level types: **`sort`** and **`spell`**
  - Two more worlds: **`tracks`** and **`space`** (plus Stitch art pass per Section 9.3 and programmatic SVG geometry shapes `js/ui/shapes.js`)
  - Review questions from earlier mastered levels (~20%) and **`4/5` helper-picture fading**
  - **Progress & Missed Items screen (`P9`)** and **Tweak or Grow (`kind: "update"` delta loop)**
  - **Sticker Book (`C9`)**
  - *Decide later:* Whether to add a batch sound-splitter for parent letter sounds, only if parents find tap-by-tap annoying.

### Phase 2: The Full App *(Same spec, zero schema rewrite)*
- **Built-In AI Chat (The Goal):** Turn on in-app chat (parent talks, plans, builds, fixes, and updates without copying, pasting, or seeing game code; automatic Checker loop-back) **once AI provider terms are settled**—using the swappable provider interface in case Gemini's terms do not allow this app.
- **Additional game modes:** `Build & Grow` (`garden`, `rocket`, `treehouse`, `aquarium`) and `Story Mode` (`storybook`, `adventure`, `bedtime`).
- **Remaining 7 worlds:** `meadow`, `ocean`, `city`, `snow`, `farm`, `castle`, `night` with Stitch storybook art packs.
- **Remaining 3 level types:** `order`, `give` (with `generate`), `missing` (with `generate`), plus digraph phonics (`sh`, `ch`, `th`).
- **Expanded Sticker Book** illustrations across all 10 worlds.
- **Educator review** of the teaching guides and shipped phoneme clips (per `VISION.md` "Still to decide").

### Later (Only If Parents Keep Making Games Unprompted)
- Android / Play Store packaging (Capacitor or TWA)
- Official app name & branding
- Decide whether/how to cover AI costs if moving beyond bring-your-own-key / personal testing
- Evaluate whether any cloud sync/accounts are ever needed (not before real demand)

---

## 12. Open Decisions & Pre-Sharing Checklists

Track these alongside building Phase 1a—none block starting the First Test build:

1. **AI provider under-18 terms check (gate for Built-In AI Chat goal):** Confirm whether parent-side-only AI behind a PIN complies with Google's Gemini API terms—or pick another provider behind `js/ai/provider.js`—before turning on Built-In AI Chat.
2. **Shipped phoneme clip listening check:** Listen to every pre-generated computer phoneme clip (especially stop sounds `b, d, p, t, k, g`) before shipping Phase 1a, replacing any off-sounding clip with a cleanly recorded one.
3. **Batch sound-splitter (decide later in Phase 1b):** Only build if parents actually find tap-by-tap letter-sound recording annoying.
4. **App name:** Currently working title `game-chef` / Learning Game Kit. Pick the family-friendly name before wider sharing / Play Store listing.
5. **Teaching-guide educator review:** Have someone with early-childhood education expertise review `docs/TEACHING_GUIDE_*.md` and the phoneme clips before sharing outside close friends.
6. **Cost model (only if adding hosted AI later):** Measure what one full game costs in tokens before ever offering a hosted/included AI option.
7. **Stitch art pass (Option A):** Try Stitch right after layout and zero-scroll tablet tests pass (Section 9.3).
