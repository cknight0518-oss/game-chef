import test from "node:test";
import assert from "node:assert/strict";
import { STORAGE_KEY, esc, named, createFreshState, loadState, saveState } from "../js/storage.js";
import { makePickQuestion, makeQuestion } from "../js/questions.js";

test("esc escapes HTML special characters to prevent XSS", () => {
  assert.equal(
    esc('<img src=x onerror="alert(1)">\'&'),
    "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&#39;&amp;"
  );
  assert.equal(esc(null), "");
  assert.equal(esc(42), "42");
});

test("named replaces {name} locally and defaults to friend", () => {
  assert.equal(named("Hi {name}, ready {name}?", ""), "Hi friend, ready friend?");
  assert.equal(named("Hi {name}!", "Leo"), "Hi Leo!");
});

test("createFreshState preserves learning-game-kit-v1 defaults", () => {
  assert.equal(STORAGE_KEY, "learning-game-kit-v1");
  const s = createFreshState();
  assert.equal(s.v, 1);
  assert.equal(s.name, "");
  assert.equal(s.minutes, 30);
  assert.equal(s.voice, true);
  assert.equal(s.sfx, true);
  assert.equal(s.coplay, false);
  assert.deepEqual(s.games, {});
  assert.deepEqual(s.progress, {});
});

test("loadState and saveState round-trip safely and recover from corrupt JSON", () => {
  const mem = new Map();
  const fakeStorage = {
    getItem: k => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, v)
  };
  const s = createFreshState();
  s.name = "Maya";
  assert.equal(saveState(s, fakeStorage), true);
  const loaded = loadState(fakeStorage);
  assert.equal(loaded.name, "Maya");
  assert.equal(loaded.minutes, 30);

  mem.set(STORAGE_KEY, "{not valid json");
  const recovered = loadState(fakeStorage);
  assert.equal(recovered.v, 1);
  assert.equal(recovered.name, "");
});

test("makePickQuestion returns 3 choices containing the right answer and 2 wrong choices", () => {
  const level = {
    id: "legs",
    type: "pick",
    questions: [
      {
        ask: "How many legs does a ladybug have?",
        show: "🐞",
        help: "🐾🐾🐾 🐾🐾🐾",
        answer: "6",
        wrong: ["2", "4", "8"],
        hint: "Count 3 on each side.",
        why: "Insects have 6 legs."
      }
    ]
  };
  const q = makePickQuestion(level, { easy: false, hot: false, rng: () => 0.1 });
  assert.equal(q.type, "pick");
  assert.equal(q.ans, "6");
  assert.equal(q.ch.length, 3);
  assert.ok(q.ch.some(c => c.v === "6"));
  assert.equal(new Set(q.ch.map(c => c.v)).size, 3);
  assert.equal(q.help, "🐾🐾🐾 🐾🐾🐾");
  assert.equal(q.key, "How many legs does a ladybug have?|🐞");
});

test("makeQuestion fades helper pictures when hot and rng < 0.5, but never during easy lesson mode", () => {
  const level = {
    id: "add",
    type: "pick",
    questions: [
      {
        ask: "What is 2 plus 1?",
        show: "2 + 1",
        help: "🍓🍓 🍓",
        answer: "3",
        wrong: ["2", "4", "5"],
        hint: "Count them all.",
        why: "2 and 1 makes 3."
      }
    ]
  };
  const faded = makeQuestion(level, { easy: false, hot: true, rng: () => 0.2 });
  assert.equal(faded.help, "");

  const keptInLesson = makeQuestion(level, { easy: true, hot: true, rng: () => 0.2 });
  assert.equal(keptInLesson.help, "🍓🍓 🍓");
});
