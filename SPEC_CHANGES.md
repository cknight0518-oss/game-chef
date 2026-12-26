# Changes to make to SPEC.md

**For Gemini:** Update `SPEC.md` (Draft v1.1) with the changes below and call it v1.2. Line numbers refer to v1.1. Section 1 settles things that were open, so don't reopen them. Items marked **(suggested)** are details Claude filled in to make a decision buildable. If you disagree with one, ask the owner before changing it. Don't write app code yet. When you're done, list what you changed, and list anything in the spec that still contradicts this file.

`docs/VISION.md` still wins if anything here conflicts with it.

---

## 1. The owner's decisions

| Topic | Decision |
|---|---|
| Phase 1 | Split it. Build a much smaller first test (1a) before the rest (1b). |
| Parent's everyday voice lines | Record once per child and reuse in every game. Only boss lines are per game. |
| Boss | The child has to earn it. No hints in a boss battle. Losses should happen, but be painless, with easy and encouraged retries. |
| Boss names | The recorded line must always match the boss's name. |
| Level size | Levels need to be bigger, so a child can't pass by memorizing. |
| Missing pictures | Use emoji as the backup. |
| Copy/paste | For testing only. The goal is for everything to happen inside the app once the AI provider question is settled. |
| Letter sounds | Parents should record them. Until they do, use computer-generated sounds. |
| Imported games | The parent must approve them before a child can play. |
| Saved data | Add persistent storage and backups. |
| Updating a game | The AI sends only what changed. |
| Walkthroughs | The app writes them, not the AI. |
| Success test | Leave Section 1.4 as it is. The owner will survey daycare parents later. |
| Art | Try Stitch and see how it goes. Leave Section 9.3 as it is. |

---

## 2. Split Phase 1 (Section 11, lines 725–743)

### Phase 1a: First Test
The smallest thing a parent can make and a child can play.

- One child, one world (`jungle`), Boss Quest only, one level per game. A parent can make as many games as they like.
- Two level types: `pick` and `count`.
- Copy the instructions, paste the game, Checker, parent review and approval.
- Voice Studio: everyday lines, boss lines, and letter sounds recorded one at a time.
- The 3-step lesson, hints, walkthroughs, 10-question rounds and 13/15 mastery.
- One boss, unlocked by mastering the level. No world map.
- Parent PIN with Forgot PIN, persistent storage, and a basic backup and restore.
- A simple daily time limit. **(suggested:** `VISION.md` lists a parent-set limit under "What has to stay true," so it shouldn't wait.**)**

### Phase 1b: The Demo
Everything else now listed in Phase 1: sibling profiles, games with several levels, placement warm-up, mini-bosses, the World Map, `sort` and `spell`, the `tracks` and `space` worlds, review questions from earlier levels, helper-picture fading, the progress screen, Tweak or Grow, and the Sticker Book.

Build 1b only if parents want to make a second game.

**Also update:** the Build Availability Block (Section 4.1), `UNSUPPORTED_IN_BUILD`, the world table (Section 9.2), and any "Phase 1" label elsewhere. In 1a, the AI must be told that only Boss Quest, `jungle`, `pick`, `count` and one level per game are available.

---

## 3. Voice recordings (Flow D, Sections 5.2, 5.7, 6.1)

**Problem:** Clips are saved per game (line 436), so a second game would start with no parent voice.

- `greeting`, `cheer`, `encourage` and `goodbye` belong to the **child**. Record once, reuse everywhere. A parent can optionally record a special version for one game.
- Boss lines belong to the **game and that specific boss**. Later-mode lines (`pieceAdded`, `sceneComplete`, `pageTurn`, `storyEnd`) belong to the game.
- Letter sounds belong to the **family** and work for every child.
- Playback order: this game's special recording → the child's everyday recording → app voice.
- `voiceClips.scope` needs a child-level option. Remove the unused `voicePackId`.

### Boss names must match
**Problem:** In the example, the parent records "I'm Captain Stomp!" (line 299), but the boss is Professor Wobble-Rex (line 320).

- Remove `bossIntro`, `bossWin` and `bossKindLoss` from `voiceSlots`.
- Use each boss's own `introLine`, `winLine` and `kindLossLine` as the script. Show it beside that boss's name and picture. Save it under `boss:<bossId>:intro`, `:win` and `:kindLoss`.
- State that `winLine` plays when the **child** wins.
- If a boss's line or name changes after recording, offer a re-record.
- Checker warning: a boss's lines mention a different boss's name.

---

## 4. Bosses (Section 7.4, screen C6)

- **Earning it:** Say plainly what unlocks a boss, because v1.1 never does. A mini-boss unlocks when its level is mastered (13 of the last 15 first tries). A phase boss unlocks when every level in the phase is mastered.
- **No hints** and no walkthroughs in a boss battle.
- **On a miss (suggested):** The boss giggles, one heart goes, the game shows the right answer with its short `why`, and play moves on.
- **On the third miss:** The boss wins with a silly line. No sad sounds, no lost progress, no lost stickers. The level stays mastered and the boss stays unlocked.
- **Trying again:** One big **Try Again** button starts a new battle right away with full hearts. A smaller **Practice First** button sits beside it. No waiting, and no need to earn the boss again.
- Don't quietly make the boss easier after losses. Losing is allowed.
- State that this is a deliberate exception to the hint and walkthrough rules in Section 7.3, which cover lessons and practice.

*For reference: a child who answers at exactly the 13/15 rate would beat the 10-right, 3-miss boss about 4 times in 5. So losses will happen, but not constantly.*

---

## 5. Bigger levels (Sections 4.1, 5.4, 7.4, 8.1)

**Problem:** A level can have 3 questions, repeated until the child gets 13 of 15. That can measure memory instead of the skill.

- **Minimum 15 different questions per level.** Ask the AI for about 18, so a parent can delete a few in review. **(numbers suggested)**
- Two questions are the same if they have the same prompt, the same right answer and the same set of choices.
- Use every question once before repeating any.
- Replace every "8–12 items," "minimum 3" and "below 3 items," including the `TOO_FEW_ITEMS` error, the "Small level pool" warning and the delete rule in Section 8.4.
- If deleting would drop a level below 15, offer a message the parent can send to the AI asking for replacements.

**Let the app make number questions.** For `count` now, and `give` and `missing` later, the AI sends a range and pictures instead of writing each question:

```json
"generate": { "from": 3, "to": 10, "artKeys": ["egg", "leaf"] }
```

- The range and pictures must allow at least 15 different questions.
- The parent reviews the range, the pictures and a few samples.
- Give generated questions stable IDs so missed items can still be tracked.

---

## 6. Pictures (Section 5.6)

**Problem:** The example level "First Sounds: s, m, f" can't be built from the 25 listed pictures. Only about five start with those sounds. Missing pictures become word cards, which a child who can't read can't use.

- Order: catalog picture → emoji → blocking Checker error.
- Let a choice or card include an `emoji` field, shown inside a styled sticker frame so it fits the art.
- Never replace a missing picture with a word card. Word and number cards are only for questions where reading the word or number is the point.
- On `pictureOnly` questions, show the word under the picture in **parent review only**, so the parent can check that the picture is clear.
- Update the emoji line in Section 1.3: emoji are a backup, not the main look.

---

## 7. Placement (Section 7.1, line 506) — Phase 1b

The spec places the child at the level they just missed, but calls that "one step inside their comfort zone." Start them **one level before** the first miss, or at Level 1 if they miss there.

Levels they skip this way count toward unlocking the phase boss. **(suggested)**

---

## 8. Checker fixes (Section 8)

- **Spoiler warning:** "Spell cat" has to say the answer, so the current rule would warn on every spelling question. Add `answerSpoken: true` for questions that say the answer aloud on purpose, such as "Tap the word *said*." Warn only when the answer is spoken without that flag. Never warn on `spell` for saying its word. Do warn if the `hint` gives away the answer. **(suggested)**
- **Walkthroughs:** Remove `walkthrough` from what the AI writes, from the item fields (line 402) and from inline editing.

---

## 9. The app writes the walkthroughs (Section 7.3)

On a second miss in a lesson or practice, the app shows how it works and then lets the child finish. **(wording suggested)**

| Type | What the app does |
|---|---|
| `pick` | Reads the `why`, gently highlights the right answer, and waits for the child to tap it. For sums with pictures, counts both groups aloud first. |
| `count` | Counts each item aloud, slowly. |
| `sort` | Repeats what each bin is for, then points to the right one. |
| `spell` | Plays each letter sound in order and points to the next tile. |
| `order` | Points to the next card, one at a time. |
| `give` | Counts aloud as items are added and stops at the target. |
| `missing` | Counts along the row up to the gap. |

---

## 10. Updating a game (Flow F, Section 4.1) — Phase 1b

- The app sends the AI a short outline of the game, plus the full JSON for only the levels being changed.
- The AI sends back **only new or changed levels**:

```json
{
  "schemaVersion": 1,
  "kind": "update",
  "gameId": "dino-sounds-2026-12",
  "phases": [
    { "id": "phase-1", "levels": [ "...full level objects, new or changed only..." ] }
  ],
  "removeLevelIds": []
}
```

- The app matches levels by ID: replace if it exists, add if it's new. Then it runs the Checker on the whole merged game.
- The app always keeps the saved game's own ID, whatever the AI sends.
- Unchanged levels keep their progress. If a level's questions change, its 13/15 count restarts, unless it was already mastered. **(suggested)**
- Nothing changes for the child until the parent approves.

---

## 11. Safety and saved data

### Imported games need approval (Section 5.8)
- A single imported game opens in parent review as **Needs Review**. A child can't see or play it until the parent approves it.
- Restoring the family's own full backup can keep earlier approvals, after asking the parent to confirm it's their backup. **(suggested)**

### Show game text as plain text (Sections 5.1 and 8.1)
**In plain English:** Games come from an AI or another person, so their text shouldn't be trusted. The Checker already looks for code, but it could miss something. If the app always treats game text as words to display, never as instructions to run, then anything that slips through just appears as odd-looking text and does nothing.

**For the builder:** Render all game-supplied text with `textContent` or proper escaping, never as raw HTML. This applies to parent review, the Checker report and the child's screens. Add a test for it.

### Persistent storage and backups (Sections 5.7, 5.8, 10.2)
**Why:** Browsers can delete saved data, including games and recordings.
- Ask the browser for persistent storage (`navigator.storage.persist()`) where it's supported, after the parent saves their first game or recording.
- If the browser says no, tell the parent plainly and suggest adding the app to the home screen and making a backup.
- Show a quiet **Back up now** card in Parent Studio when something has changed since the last backup. No pop-ups, and never on the child's screens.
- Include voice recordings in full backups by default. **(suggested)**
- Add tests: restore onto an empty device, with and without recordings.

---

## 12. Letter sounds (Section 6.3)

- Order: the parent's recording → a computer-generated clip.
- **Make the computer-generated clips ahead of time and ship them with the app.** Don't use the device's live voice for single letters: it varies by device and often says the letter's name or "buh." **(suggested)**
- Someone must listen to every clip before it ships, especially `b, d, p, t, k, g`. If one sounds wrong, replace it with a recorded one.
- Encourage parents to record the sounds used in their game, one tap per sound. Never require it.
- Fix line 374: "Sss-un!" would be read badly by the app voice. Use the sound tag: "Listen: [sound:s]. Sun starts with [sound:s]."

### The sound splitter: still undecided
The splitter only cuts one long **parent** recording into separate sounds. It does nothing if a parent never records, because the computer-generated clips cover that. Tap-by-tap recording does the same job more simply, and quiet sounds like /p/ and /t/ are easy for a splitter to miss.

Leave it out of 1a. Mark it "decide later" in 1b, based on whether parents find tap-by-tap annoying.

---

## 13. Copy/paste now, in-app later (Sections 0–4, 11)

- Describe copy/paste as the **testing method**, not the preferred design.
- Describe built-in AI chat as **the goal**, not an "optional upgrade." In the finished app, the parent talks, plans, builds, fixes and updates without copying, pasting or seeing game code. Checker errors go back to the AI automatically.
- Keep it switched off until the AI provider's terms are settled. Keep the swappable provider design, in case Gemini's terms don't allow this app.
- Build the prompt, Checker, review and update steps so both methods use the same code.

---

## 14. Tests to add or change (Section 10.4)

- A level with 14 different questions is refused; 15 is accepted.
- No question repeats until all have been used.
- A boss stays locked until the level is mastered, and stays unlocked after a loss.
- A boss battle never shows a hint or a walkthrough.
- Everyday recordings play in a second game without re-recording.
- The boss line played always belongs to the boss on screen.
- An update changes only the levels it includes.
- An imported game can't be played before approval.
- Game text containing HTML appears as plain text.
- Placement starts one level before the first miss.

---

## 15. Leave these alone

The vision, the teaching guides, no countdown timers, no answer shown before the child tries, no running total when counting, 13/15 mastery, 10-question rounds, the 10-right and 3-miss boss numbers, parent approval of every game, and no accounts, ads or tracking.
