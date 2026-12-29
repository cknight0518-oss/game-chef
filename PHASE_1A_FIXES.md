# Phase 1a Fixes (from an outside review)

Reviewed: `phase-1a` at commit `7657a7e`, by running the app in a desktop browser and reading the code.
Line numbers refer to that commit.

**Already working, please don't change:** mastery and boss unlock, painless boss losses with instant Try Again, backup and restore, the time limit, and recorded cheers followed by the spoken hint or `why`.

Work top to bottom. For each fix, write a failing test first where the logic can be tested.

---

## Fix first

### 1. Different questions are not read aloud

**Please look at this one and say whether you agree before changing it.** The parent asked for the instruction not to repeat after the first question. That rule is right and should stay. The concern is that it also silences questions that are *different* from the one before.

**How to see it.** Paste one `pick` game titled "First Sounds: s, m, f", with a lesson on /s/ and 16 questions worded "Which picture starts with [sound:s]?" (or `m`, or `f`).

| Run | Questions read aloud |
|---|---|
| After doing the lesson | 0 of 10. The /m/ and /f/ questions had never been spoken at all. |
| After tapping "Skip lesson" | 3 of 10: the first /s/, the first /m/ and the first /f/ |

This happens inside a single game. The "Repeat" button still works, but a child who can't read won't know what is being asked.

**Cause**
- `createRunInstructionGate` (`js/ui/child/shared.js:29`) speaks each prompt once per run, so /s/ is silent when it comes back after /m/.
- After a lesson, `js/ui/child/play.js:59-66` marks every prompt used two or more times as already spoken, even if the lesson never said it.

**Suggested fix for `pick`**
- Stay quiet only when the prompt is the same as the question just before it. Speak whenever it changes.
- After a lesson, mark only the prompt the child just heard in "Your turn", not every repeated prompt.
- `js/ui/child/boss.js:71` uses the same gate, so boss battles should follow the same rule.
- Leave `count` as it is.

**Done when**
- "Sound out this word and tap the matching picture!" on every question is still spoken only once. This is what the parent asked for.
- s, s, m, s is spoken on questions 1, 3 and 4.
- After a lesson on /s/, the first /m/ question is spoken.
- `test/play-instructions.test.js` is updated. Its current tests lock in the once-per-run behavior.

### 2. The second-miss walkthrough talks over itself

**How to see it.** Miss "4 + 4" twice. "Let's count the first group: 1, 2, 3, 4." is cut off after 0.8 seconds, and so is the next line. The test used a simulated voice, so exact timing will differ on a tablet.

**Cause.** `runWalkthrough` (`js/ui/child/play.js:249`) moves on every 800-850 ms whether or not the line has finished, and each new line cancels the last. It also starts 1.4 seconds after the second miss (`play.js:342`), which can cut off the encouragement.

**Fix**
- Wait for each line to finish, then pause briefly, then go to the next step.
- Let the encouragement finish before the walkthrough starts.
- When there is no sound (Parent Reads, or no voice available), keep a timer long enough to read each line.
- If the child answers, leaves, or the screen closes partway through, stop cleanly.

**Done when** every walkthrough line plays to the end, for both `pick` and `count`.

---

## Fix before sharing with anyone

### 3. The Checker passes broken lessons

**How to see it.** These all pass with no errors or warnings:
- a "Together" item with no right answer
- a lesson picture that isn't in the catalog and has no emoji
- a "Together" step with no item at all

With no right answer, the child is stuck until someone taps "Skip lesson".

**Cause.** `checkLessonItemShapes` (`js/engine/checker.js:494`) only looks for shapes.

**Fix.** Check lesson items the way level questions are checked: exactly one right answer, pictures that resolve, and valid `count` numbers. Require an item for "Together" and "Your turn".

**Done when** all three cases above are blocked with a plain-English message, and both sample games still pass.

### 4. Sounds with no clip pass the Checker

**How to see it.** `[sound:sh]` and `[sound:igh]` both pass. In the app, "Ship starts with [sound:sh]" plays as "Ship starts with" and then nothing. Only the 26 single letters have clips.

**Fix**
- Block any `[sound:x]` where `x` isn't a single letter a-z, anywhere in the game. Say that only single letter sounds work right now.
- Tell the AI the same thing in the consultant prompt.
- Also tell the AI not to split letter teams into single sounds. The real game's hint for "fish" was `[sound:f] [sound:i] [sound:s] [sound:h]`, which plays /s/ then /h/ instead of "sh". "Sock" was `[sound:c] [sound:k]`, which plays the same sound twice. Until those clips exist, hints for these words should skip sound tags or avoid the letter team.

**Done when** `[sound:sh]` and `[sound:igh]` are blocked and `[sound:s]` passes.

### 5. There is nowhere to paste replacement questions

**How to see it.** With 15 questions, "Remove question" is refused and the parent is told to ask the AI for replacements. The AI is told to send `{ "items": [...] }`, but the review screen has no place to paste that. Pasting it under Make a Game gives 6 errors.

**Fix.** Add a paste box to the replacement card in `js/ui/parent/review.js` (near line 720). Add the new questions to the draft, run the Checker on the whole game, and then allow the removal. Approval must still be ticked again afterward.

**Done when** a parent can remove a question from a 15-question game without leaving the review screen.

### 6. "Back" on the review screen loses the parent's work

**How to see it.** Paste a new game, continue to review, change the title, and tap "← Back". There is no warning, and the whole game is gone.

**Fix.** Ask before leaving if there is a new game or an unsaved edit: "Keep editing" or "Leave without saving". Cover both exits (`js/ui/parent/review.js:332` and `:893`). Saving it as a Needs Review draft would also work.

**Done when** neither button can lose work without the parent confirming.

### 7. Heart words are asked as picture questions

"Heart words" here means words like `was`, `the` and `said`. The cheat sheet calls them "Star Words".

**How it came up.** In a real game made with a chatbot ("Dino Jungle Sentence Quest"), 2 of the 18 questions were heart words with picture answers:

| Question | Word shown | "Right" picture | Other pictures |
|---|---|---|---|
| q14 | the | sun | bug, map |
| q17 | was | dino | leaf, bed |

The game passed the Checker with 0 errors and 0 warnings. A child who reads "was" perfectly can only guess. After two misses, the app makes the dino glow as the answer, which teaches something wrong. In the boss battle, these two questions could cost two of the three hearts.

**How to see it.** Each of these passes the Checker with no errors:
- 18 heart words, each with a random catalog picture marked as the right answer
- the same 18 words, each with a thinking-face emoji as the right answer
- the sample reading game, changed so the word "sun" has the dog picture as its right answer (no warning either)

**Likely cause.** The AI gets mixed instructions, and only one of them is right for heart words. In the real game, the AI labeled both as Star Words but still used the picture-match format.
- `docs/cheatsheets/READING.md` (Step 8) has the right format: hear the word, then tap it among 3 similar words, such as `said` / `sand` / `sad`.
- `js/ai/prompt-builder.js` (lines 407, 415 and 444) says to set `pictureOnly: true` on decoding and picture-match reading items, to add an emoji for any word not in the catalog, and to "Never substitute word cards for pre-readers". Its extra `pick` example for reading is also a picture match.

**The right format already works in this build.** A `pick` game with written word choices and no pictures passed the Checker and played correctly. No new game type is needed.

**Fix**
- **Instructions:** In the prompt builder, say that heart words always use written word choices, never pictures or emoji. Add one short example next to the picture-match one. Make "Never substitute word cards" an exception for heart words.
- **Checker, block:** a heart word in `promptDisplay` with `pictureOnly: true`. Use a short fixed list, such as `the, was, said, of, from, have, they, what, are, were, there, want`. The message should tell the AI which format to use instead.
- **Checker, warn:** the right answer is a catalog picture whose name doesn't match the word shown. On the real game, this rule flags q14 and q17 and none of the other 16. Keep it a warning, because a rhyming question can show "cat" and have "hat" as its answer.
- **Checker, warn:** the right answer is an emoji on a picture-match question. The Checker can't tell what an emoji means, so ask the parent to look at it.
- **Play screen:** the prompt bar currently shows "Tap the word of." right above the choices, so a child can match the letters without knowing the word. Speak the full line, but show something like "Tap the word you hear". In Parent Reads mode, the parent still needs a way to see the word.

**Done when** q14 and q17 are blocked, all three cases above are blocked or flagged, a word-choice heart word game passes, and the target word isn't printed in the prompt bar.

---

## Smaller fixes

8. **Harmless text gets blocked** (`js/engine/checker.js:28-29`). "One = 1!" is flagged as code, and "Count 1-10" as subtraction. Real event handlers such as `onclick=` must still be blocked, and real subtraction such as "5 - 2" must still need a `mathCheck`.
9. **The level screen is all text for a non-reader** ("0 / 15 first tries (need 13 to unlock boss)"). Speak a short line when it opens, and use pictures for play and for the locked boss.
10. **The boss progress bar is tiny.** It measured 27 x 14 pixels at 1280 x 800 (`css/play.css:791-805`). Give it a real width.
11. **Some letter sounds may be too short.** The /s/, /m/ and /f/ clips lasted 0.26 to 0.29 seconds. Listen to them on the tablet, and remake them longer if they're hard to hear.
12. **Counting 20 things on a 360 x 640 phone** clips the top and bottom rows by about 3 pixels.

---

## Not tested

- A real tablet, a real device voice, or the live GitHub Pages site
- More than one game written by an AI. The one described in item 7 was run through the Checker and partly played.
- Offline mode, since Task 12 isn't built yet

After fixes 1 and 2, please replay both by ear on the tablet with a game that mixes several letter sounds.
