# The learning game kit, explained

Use this to explain the kit to Gemini, or to anyone else. Part 1 is the short version, in your words. Part 2 is a prompt you can paste. Part 3 is how to test what Gemini builds.

## Part 1: What it is

**In one sentence:** a kit that lets a parent make a learning game for their own child by describing what the child needs, with no coding.

**The main idea:** the *game* and the *content* are separate. The kit already has everything that's the same in every game: screens, lessons, scoring, boss battles and the time limit. The AI only writes the content, such as the questions, answers, hints and explanations. That makes games quicker and cheaper to make, and safer, because the AI never writes code that runs in front of a child.

**The four parts**

| Part | What it does |
|---|---|
| Player | Runs any game. It's the only thing the child sees. |
| Game file | One game's content: phases, levels, questions, hints and bosses. |
| Instructions for the AI | Tell any AI chat what to ask the parent, how to teach, and how to write a game file. |
| Checker | Catches broken games and wrong sums, then shows the parent every question to approve. |

**What the parent does:** copies the instructions into an AI chat, answers three questions, approves a short plan, pastes the finished game into the kit, reads every question, and plays it with their child.

**What makes it different:** it teaches before it tests, moves on only when the child has learned the step, is meant to be played together, and stops when time is up.

## Part 2: Paste this into Gemini

> I want to build a learning game kit for parents of children aged 3 to 6. Before writing any code, read this, tell me your plan in plain English, and ask me about anything unclear. Then build it one piece at a time and stop after each piece so I can try it.
>
> **What it is.** A web app with a player that can run any game, and games that are only data (JSON). A parent gets the data from any AI chat by pasting in a set of instructions. The kit itself never calls an AI, has no accounts, and has no server.
>
> **How a game is organized**
> - A game has 2 to 4 phases. A phase has 2 to 4 levels. Each level teaches one thing.
> - After each level except the last in a phase, there's a mini-boss on that level: 6 right answers to win.
> - Each phase ends with a big boss that covers every level in the phase: 10 right answers to win.
> - In both battles, 3 misses means the boss wins, kindly, and the child can try again. Beaten bosses can be replayed.
>
> **Seven kinds of levels**
> 1. Pick one of three answers
> 2. Sort things into 2 or 3 groups
> 3. Tap pictures in order
> 4. Spell a short word from letter tiles
> 5. Count a group of things
> 6. Put out a given number of things, then tap Done
> 7. Find the missing number in a row
>
> **Teaching rules. These matter most, so don't simplify them.**
> - The child does the thinking. Never show the answer or highlight it before they've tried.
> - Every level starts with a short lesson: watch one, do one together, then try one alone. Lessons aren't scored, and a parent can skip them.
> - During the "together" step, show where to tap only after several seconds without a tap.
> - First miss: give a hint that makes them look again. Second miss: show how it works, then let them finish it. Every question ends with a right answer and a short reason why.
> - A level is learned at 13 right out of the last 15, counting first tries only.
> - Practice rounds are 10 questions, mostly the current level, with some review of earlier ones.
> - If a question has helper pictures, take them away about half the time once the child gets 4 of the last 5 right.
> - Counting is up to the child. They touch each thing and it highlights, but the game doesn't show a running total.
> - Wrong choices should be close to the right one, on both sides of it, and in random order.
> - No countdown on questions. Every question is read out loud, with a button to hear it again.
>
> **Parent area.** Opened by pressing and holding a button. It has:
> - A daily play limit (30 minutes to start) that counts only while a game is being played, plus a button to add 10 minutes. When time is up, the child finishes the question and the game stops.
> - Progress for each level, a short check that finds the right starting level, and a way to set it by hand.
> - Copy the AI instructions, paste in a new game, check it, read every question, tick a box, then save.
> - A backup I can copy and restore.
>
> **Checker.** Block a game that's missing something, has two identical choices, contains links or code, or has a wrong sum. Warn when a question may give away its answer. Explain problems in plain words I can paste back to the AI. The checker can't tell if facts are true, so the parent must read every question.
>
> **Privacy.** Everything stays on the device. A nickname is optional and filled in on the device, never sent to an AI. No ads, tracking or accounts.
>
> **Design.** Made first for an Android tablet, upright and sideways, and it should also work on phones. Big buttons, few words, no scrolling during a question. Bosses are silly, not scary.
>
> **Later, not now.** It may become an Android app on the Play Store, so keep it simple to package and make it work offline. Don't add payments, accounts or built-in AI yet.
>
> Build it in this order: (1) the player with one level type and one small sample game, (2) lessons, hints and scoring, (3) the other level types, (4) bosses, (5) the parent area and time limit, (6) the instructions and the checker. Write tests for the scoring, the time limit and the checker.

**If you're giving Gemini this kit's files too,** add: "Read README.md, MAKE_A_GAME.md and js/engine.js first. Keep how it behaves, and tell me what you'd change and why before changing it."

## Part 3: How to tell if it's right

Try these yourself:

1. Tap a wrong answer. You should get a hint, not the answer.
2. Tap wrong again. It should show how it works, then let you finish.
3. Get 13 of 15 right. The level should clear and a mini-boss should appear.
4. Miss 3 in a battle. The boss should win, with a way to try again.
5. Set the time limit low and play past it. It should stop after the question you're on.
6. Paste in a game with a wrong sum. The checker should refuse it.
7. Close it and open it again. Progress should still be there.
8. Turn off the internet. It should still open and play. **This version can't do that yet**, because it's a web page.

## What this version doesn't do yet

- **The voice is the device's own computer voice,** so it varies. Some browsers have none, and then a grown-up reads aloud.
- **Pictures are emoji only.** No custom art or recorded voices.
- **It needs the internet to open,** and fonts load from Google.
- **Saved games and progress live in one browser.** They don't move between devices without the backup.
- **It hasn't been tried with a child, or on a real tablet.**
