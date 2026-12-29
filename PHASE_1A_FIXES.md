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

**Done when** `[sound:sh]` and `[sound:igh]` are blocked and `[sound:s]` passes.

### 5. There is nowhere to paste replacement questions

**How to see it.** With 15 questions, "Remove question" is refused and the parent is told to ask the AI for replacements. The AI is told to send `{ "items": [...] }`, but the review screen has no place to paste that. Pasting it under Make a Game gives 6 errors.

**Fix.** Add a paste box to the replacement card in `js/ui/parent/review.js` (near line 720). Add the new questions to the draft, run the Checker on the whole game, and then allow the removal. Approval must still be ticked again afterward.

**Done when** a parent can remove a question from a 15-question game without leaving the review screen.

### 6. "Back" on the review screen loses the parent's work

**How to see it.** Paste a new game, continue to review, change the title, and tap "← Back". There is no warning, and the whole game is gone.

**Fix.** Ask before leaving if there is a new game or an unsaved edit: "Keep editing" or "Leave without saving". Cover both exits (`js/ui/parent/review.js:332` and `:893`). Saving it as a Needs Review draft would also work.

**Done when** neither button can lose work without the parent confirming.

---

## Smaller fixes

7. **Harmless text gets blocked** (`js/engine/checker.js:28-29`). "One = 1!" is flagged as code, and "Count 1-10" as subtraction. Real event handlers such as `onclick=` must still be blocked, and real subtraction such as "5 - 2" must still need a `mathCheck`.
8. **The level screen is all text for a non-reader** ("0 / 15 first tries (need 13 to unlock boss)"). Speak a short line when it opens, and use pictures for play and for the locked boss.
9. **The boss progress bar is tiny.** It measured 27 x 14 pixels at 1280 x 800 (`css/play.css:791-805`). Give it a real width.
10. **Some letter sounds may be too short.** The /s/, /m/ and /f/ clips lasted 0.26 to 0.29 seconds. Listen to them on the tablet, and remake them longer if they're hard to hear.
11. **Counting 20 things on a 360 x 640 phone** clips the top and bottom rows by about 3 pixels.

---

## Not tested

- A real tablet, a real device voice, or the live GitHub Pages site
- A game freshly written by an AI
- Offline mode, since Task 12 isn't built yet

After fixes 1 and 2, please replay both by ear on the tablet with a game that mixes several letter sounds.
