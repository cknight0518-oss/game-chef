---
name: ai-prompt-reliability-qa
description: Use when writing, editing, or testing AI consultant prompts, Copy/Paste prompt bundles, JSON extraction, or delta-update prompts for ChatGPT, Claude, or Gemini in game-chef.
---

# AI Prompt Reliability QA

**Core principle:** Prompts must guide a warm, parent-friendly conversation first and reliably yield Checker-clean JSON across ChatGPT, Claude, and Gemini—never truncated, premature, or out of phase scope.

## Prompt Assembly Contract (`js/ai/prompt-builder.js`)

- **Build Availability Block at both top and bottom — and filter `AI_CONSULTANT_GUIDE.md` §3 ("Kit Building Blocks")** to list only active capabilities so models never receive conflicting world/mode/level lists:
  - **Phase 1a:** `Boss Quest`, `jungle` world, `pick` & `count` only, **1 level per game**, single subject (`reading` or `math` — hide `both` in 1a), no `shape` geometry yet.
  - **Phase 1b:** adds `tracks`/`space`, `sort`/`spell`, `shapes.js`, `"Both"` subject, and multi-level games (no artificial `2–4` phase/level cap).
- **Selective cheat sheets only:** Always include `docs/AI_CONSULTANT_GUIDE.md` (with §3 filtered to active capabilities) + `docs/cheatsheets/GENERAL.md`, plus **only** `READING.md` and/or `MATH.md` for chosen subject(s). Never load the 3 full research guides.
- Reference the schema inline as *"the schema section below"*—never reference a missing `MAKE_A_GAME.md`.

## Rules to Enforce & Verify in AI Output

| Rule | Exact Requirement |
|---|---|
| Conversation gating | 2–3 warm questions/turn; Red-Flag Triage (privacy & diagnosis immediately, 1–2 biggest learning tweaks Turn 1, no lecturing); plain-English plan in Step 2; **NO JSON until parent says OK**. |
| Privacy & `{name}` | Remind parent not to share real name/school. Put `{name}` inside JSON only—**never show `{name}` code syntax to parents in conversation**. |
| Level sizing | **≥ 15 different questions** per level (ask for **~18** so parents can delete a few; duplicate = same prompt + right answer + choice set). No `2–4` phase/level ceiling in Phase 1b+. |
| Number `generate` | For `count`/`give`/`missing`, use `{ from, to, artKeys }` with `(to - from + 1) * artKeys.length >= 15` (e.g., `1–5` needs **≥ 3 `artKeys`**). |
| No `walkthrough` | App writes 2nd-miss walkthroughs. Prompt tells AI not to output `walkthrough`; if the AI includes one anyway, Checker strips it silently rather than blocking the parent. |
| Sound tags | Use `[sound:s]` for spoken letter sounds (e.g., `"Listen: [sound:s]. Sun starts with [sound:s]."`). Never write raw `/s/` or `"Sss-un!"`. |
| Spoilers & math | Set `answerSpoken: true` when intentionally speaking the answer aloud (e.g., *"Tap said"*); never flag `spell`; require `mathCheck` on arithmetic `pick` items. |
| Pictures & bosses | Catalog `artKey` or backup `emoji` (never word cards for pre-readers). Each boss's `introLine`, `winLine` (**child wins**), and `kindLossLine` must match **that boss's own name**. |

## Phase 1b Delta Updates (`kind: "update"`)

- Send a **short game outline** + full JSON **only for levels being changed** + mastery/missed-items summary scrubbed to **`[the child]`**.
- Require **only new or changed levels**:
  `{ "schemaVersion": 1, "kind": "update", "gameId": "...", "phases": [...], "removeLevelIds": [] }`
- App merges by level ID and **always keeps the saved game's own `id`**, whatever the AI sends.

## Cross-Model QA Checklist & Extraction

Test fresh sessions in **ChatGPT, Claude, and Gemini** right after building the prompt builder (before UI screens) and paste every output straight through `js/engine/checker.js`:
1. **Vague opener test** (*"make a math game for my 5yo"*): asks 2–3 warm questions, does **not** dump JSON prematurely.
2. **Forgiving fence & syntax extractor:** Pull the first fenced ```` ```json ```` block even with chatty surrounding prose; auto-clean harmless AI slips (trailing commas, `//` line comments, smart quotes, Gemini escaped `\_`) before parsing, and reject genuinely broken or truncated JSON cleanly with a plain-English `INVALID_JSON` message.
3. **Model-specific quirks:** Watch for Gemini escaping underscores (`\_`) or omitting fences, Claude over-explaining before JSON, and ChatGPT truncating long arrays (why `generate` and `~18` items matter).
4. **Update test (Phase 1b):** *"Add one harder level; fix question 2 in Level 1"* → returns `kind: "update"` with stable IDs and no full-game re-dump.

## Common Mistakes

- Putting the Build Availability Block only once (at the top) → models forget Phase 1a limits by Step 3.
- Allowing `generate: { from: 1, to: 5, artKeys: ["apple"] }` → only 5 questions, rejected by Checker (`< 15`).
- Leaving `"Sss-un!"` or raw `/s/` in prompt examples → models copy it and TTS mispronounces it.
- Passing all 3 full teaching guides → bloats tokens and triggers premature truncation.
- Re-sending the whole game on Follow-Up edits → causes ID collisions and truncated JSON.
