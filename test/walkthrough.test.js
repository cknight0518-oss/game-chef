import test from 'node:test';
import assert from 'node:assert/strict';

import { getEffectiveLevelItems } from '../js/engine/generator.js';
import { buildWalkthrough } from '../js/engine/walkthrough.js';

test('pick walkthrough includes why, highlights isCorrect choice ID, and requires child finish tap', () => {
  const item = {
    id: 'pick-1',
    speak: 'Which picture starts with /m/?',
    hint: 'Listen to the first sound: mmm.',
    why: 'Monkey starts with /m/!',
    data: {
      pictureOnly: true,
      choices: [
        { id: 'c1', label: 'sun', artKey: 'sun', isCorrect: false },
        { id: 'c2', label: 'monkey', artKey: 'monkey', isCorrect: true },
        { id: 'c3', label: 'ball', artKey: 'ball', isCorrect: false },
      ],
    },
  };
  const snapshot = structuredClone(item);

  const walkthrough = buildWalkthrough('pick', item);

  assert.deepEqual(item, snapshot, 'must not mutate item');
  assert.equal(walkthrough.mode, 'guided-finish');
  assert.equal(walkthrough.requireChildFinishTap, true);
  assert.ok(Array.isArray(walkthrough.steps) && walkthrough.steps.length >= 1);

  const finalStep = walkthrough.steps.at(-1);
  assert.equal(finalStep.highlightTarget, 'c2');
  assert.match(finalStep.speak, /Monkey starts with \/m\/!/);
});

test('pick walkthrough with addition mathCheck narrates picture-group counting first', () => {
  const item = {
    id: 'pick-add',
    speak: 'What is 2 + 1?',
    hint: 'Count both groups together!',
    why: '2 and 1 more makes 3!',
    data: {
      promptDisplay: '2 + 1',
      mathCheck: { op: '+', a: 2, b: 1, answer: 3 },
      choices: [
        { id: 'c1', label: '2', isCorrect: false },
        { id: 'c2', label: '3', isCorrect: true },
        { id: 'c3', label: '4', isCorrect: false },
      ],
    },
  };

  const walkthrough = buildWalkthrough('pick', item);

  assert.equal(walkthrough.mode, 'guided-finish');
  assert.equal(walkthrough.requireChildFinishTap, true);
  assert.ok(
    walkthrough.steps.length >= 2,
    'expected counting narration step(s) before final highlight step'
  );

  const combinedNarration = walkthrough.steps
    .slice(0, -1)
    .map((s) => s.speak)
    .join(' ');
  assert.match(combinedNarration, /1.*2/);
  assert.match(combinedNarration, /3/);

  const finalStep = walkthrough.steps.at(-1);
  assert.equal(finalStep.highlightTarget, 'c2');
  assert.match(finalStep.speak, /2 and 1 more makes 3!/);
});

test('pick walkthrough with subtraction mathCheck narrates taking away first', () => {
  const item = {
    id: 'pick-sub',
    speak: 'What is 5 - 2?',
    hint: 'Start with 5 and take 2 away!',
    why: '5 take away 2 leaves 3!',
    data: {
      promptDisplay: '5 - 2',
      mathCheck: { op: '-', a: 5, b: 2, answer: 3 },
      choices: [
        { id: 'c1', label: '3', isCorrect: true },
        { id: 'c2', label: '4', isCorrect: false },
        { id: 'c3', label: '2', isCorrect: false },
      ],
    },
  };

  const walkthrough = buildWalkthrough('pick', item);

  assert.equal(walkthrough.mode, 'guided-finish');
  assert.equal(walkthrough.requireChildFinishTap, true);
  assert.ok(walkthrough.steps.length >= 2);

  const combinedNarration = walkthrough.steps
    .slice(0, -1)
    .map((s) => s.speak)
    .join(' ');
  assert.match(combinedNarration, /5/);
  assert.match(combinedNarration, /2/);
  assert.match(combinedNarration, /3/);

  const finalStep = walkthrough.steps.at(-1);
  assert.equal(finalStep.highlightTarget, 'c1');
  assert.match(finalStep.speak, /5 take away 2 leaves 3!/);
});

test('count walkthrough builds 1..targetCount slow count steps with 0-based countIndex and ends with requireChildFinishTap', () => {
  const items = getEffectiveLevelItems(
    { id: 'lvl-c', type: 'count', generate: { from: 4, to: 4, artKeys: ['egg'] } },
    { egg: { label: 'egg', emoji: '🥚' } }
  );
  const item = items[0];
  const snapshot = structuredClone(item);

  const walkthrough = buildWalkthrough('count', item);

  assert.deepEqual(item, snapshot, 'must not mutate item');
  assert.equal(walkthrough.mode, 'guided-finish');
  assert.equal(walkthrough.requireChildFinishTap, true);

  // 4 slow count steps + 1 final summary step
  assert.equal(walkthrough.steps.length, 5);
  assert.deepEqual(
    walkthrough.steps.slice(0, 4),
    [
      { speak: '1', countIndex: 0 },
      { speak: '2', countIndex: 1 },
      { speak: '3', countIndex: 2 },
      { speak: '4', countIndex: 3 },
    ]
  );

  const finalStep = walkthrough.steps[4];
  assert.equal(finalStep.highlightTarget, '4');
  assert.match(finalStep.speak, /4 eggs/);
});

test('unknown levelType falls back gracefully without throwing', () => {
  const walkthrough = buildWalkthrough('unknown-type', {
    id: 'x',
    why: 'Look carefully together!',
  });

  assert.equal(walkthrough.mode, 'guided-finish');
  assert.equal(walkthrough.requireChildFinishTap, true);
  assert.equal(walkthrough.steps.length, 1);
  assert.equal(walkthrough.steps[0].speak, 'Look carefully together!');
});
