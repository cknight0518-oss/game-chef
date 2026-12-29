import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createRunInstructionGate,
  getPostLessonSuppressedPrompt,
  getPromptBarDisplay,
  getRepeatedInstructionPrompts,
  runWalkthroughSequence,
} from '../js/ui/child/shared.js';

test('createRunInstructionGate ignores empty, whitespace, null, and undefined prompts', () => {
  const pickGate = createRunInstructionGate('pick');
  assert.equal(pickGate.shouldAutoSpeak(''), false);
  assert.equal(pickGate.shouldAutoSpeak('   \t\n  '), false);
  assert.equal(pickGate.shouldAutoSpeak(null), false);
  assert.equal(pickGate.shouldAutoSpeak(undefined), false);

  const countGate = createRunInstructionGate('count');
  assert.equal(countGate.shouldAutoSpeak(''), false);
  assert.equal(countGate.shouldAutoSpeak('   '), false);
  assert.equal(countGate.shouldAutoSpeak(null), false);
  assert.equal(countGate.shouldAutoSpeak(undefined), false);
});

test('createRunInstructionGate for pick stays quiet on consecutive repeats and speaks whenever the prompt changes', () => {
  const gate = createRunInstructionGate('pick');

  // Uniform CVC prompt spoken once across consecutive questions
  assert.equal(gate.shouldAutoSpeak('Sound out this word and tap the matching picture!'), true);
  assert.equal(gate.shouldAutoSpeak('Sound out this word and tap the matching picture!'), false);
  assert.equal(
    gate.shouldAutoSpeak('  SOUND out   this word and tap the matching picture! '),
    false,
  );

  // s, s, m, s -> spoken on 1, 3, and 4
  gate.reset();
  assert.equal(gate.shouldAutoSpeak('Which picture starts with [sound:s]?'), true);
  assert.equal(gate.shouldAutoSpeak('Which picture starts with [sound:s]?'), false);
  assert.equal(gate.shouldAutoSpeak('Which picture starts with [sound:m]?'), true);
  assert.equal(gate.shouldAutoSpeak('Which picture starts with [sound:s]?'), true);

  // reset() allows the same prompt to speak again on a fresh round/rematch
  gate.reset();
  assert.equal(gate.shouldAutoSpeak('Which picture starts with [sound:s]?'), true);
  assert.equal(gate.shouldAutoSpeak('Which picture starts with [sound:s]?'), false);
});

test('createRunInstructionGate for count speaks only the first non-empty prompt even when nouns change', () => {
  const gate = createRunInstructionGate('count');

  assert.equal(gate.shouldAutoSpeak('How many dino eggs do you see?'), true);
  assert.equal(gate.shouldAutoSpeak('How many leaves do you see?'), false);
  assert.equal(gate.shouldAutoSpeak('How many dino eggs do you see?'), false);

  gate.reset();
  assert.equal(gate.shouldAutoSpeak('How many bananas do you see?'), true);
  assert.equal(gate.shouldAutoSpeak('How many frogs do you see?'), false);
});

test('createRunInstructionGate.markSpoken suppresses only an immediately matching pick prompt and clears on change or reset', () => {
  const gate = createRunInstructionGate('pick');

  // Empty/whitespace/nullish markSpoken calls are no-ops
  gate.markSpoken('');
  gate.markSpoken('   \t\n  ');
  gate.markSpoken(null);
  gate.markSpoken(undefined);

  gate.markSpoken('Which picture starts with [sound:s]?');

  assert.equal(gate.shouldAutoSpeak('Which picture starts with [sound:s]?'), false);
  assert.equal(
    gate.shouldAutoSpeak('  which   PICTURE starts with   [SOUND:S]?  '),
    false,
  );
  // Different prompt speaks right away
  assert.equal(gate.shouldAutoSpeak('Which picture starts with [sound:m]?'), true);
  // Returning to /s/ speaks again because the question changed
  assert.equal(gate.shouldAutoSpeak('Which picture starts with [sound:s]?'), true);

  // reset() clears pre-marked prompt
  gate.reset();
  assert.equal(gate.shouldAutoSpeak('Which picture starts with [sound:s]?'), true);
});

test('createRunInstructionGate.markSpoken suppresses count run prompts only for non-empty input and clears on reset', () => {
  const gate = createRunInstructionGate('count');

  gate.markSpoken('');
  gate.markSpoken('   ');
  gate.markSpoken(null);
  gate.markSpoken(undefined);
  assert.equal(gate.shouldAutoSpeak('How many dino eggs do you see?'), true);

  gate.reset();
  gate.markSpoken('How many eggs do you see?');
  assert.equal(gate.shouldAutoSpeak('How many leaves do you see?'), false);
  assert.equal(gate.shouldAutoSpeak('How many bananas do you see?'), false);

  gate.reset();
  assert.equal(gate.shouldAutoSpeak('How many leaves do you see?'), true);
});

test('getPostLessonSuppressedPrompt keeps uniform CVC quiet after lesson but never silences unheard prompts in mixed levels', () => {
  // Uniform CVC level (all items share one prompt)
  const uniformLevel = {
    type: 'pick',
    promptSpeak: 'Sound out the word and tap its picture!',
    lesson: {
      yourTurn: {
        speak: 'Your turn, {name}! Sound out the word and tap its picture.',
        item: { speak: 'Sound out the word and tap its picture.' },
      },
    },
  };
  const uniformItems = [
    { speak: 'Sound out this word and tap the matching picture!' },
    { speak: 'Sound out this word and tap the matching picture!' },
  ];
  assert.equal(
    getPostLessonSuppressedPrompt(uniformLevel, uniformItems),
    'sound out this word and tap the matching picture!',
  );

  // Mixed s/m/f level with /s/ lesson: only suppresses /s/ from yourTurn.item.speak, never /m/ or /f/
  const mixedLevel = {
    type: 'pick',
    promptSpeak: 'Which picture starts with [sound:s]?',
    lesson: {
      yourTurn: {
        speak: 'Your turn! Which picture starts with [sound:s]?',
        item: { speak: 'Which picture starts with [sound:s]?' },
      },
    },
  };
  const mixedItems = [
    { speak: 'Which picture starts with [sound:s]?' },
    { speak: 'Which picture starts with [sound:s]?' },
    { speak: 'Which picture starts with [sound:m]?' },
    { speak: 'Which picture starts with [sound:m]?' },
    { speak: 'Which picture starts with [sound:f]?' },
  ];
  const suppressed = getPostLessonSuppressedPrompt(mixedLevel, mixedItems);
  assert.equal(suppressed, 'Which picture starts with [sound:s]?');

  const gate = createRunInstructionGate('pick');
  gate.markSpoken(suppressed);
  assert.equal(gate.shouldAutoSpeak('Which picture starts with [sound:m]?'), true);
  assert.equal(gate.shouldAutoSpeak('Which picture starts with [sound:f]?'), true);
  assert.equal(gate.shouldAutoSpeak('Which picture starts with [sound:s]?'), true);

  // Count level suppresses via promptSpeak or fallback
  assert.equal(
    getPostLessonSuppressedPrompt({ type: 'count', promptSpeak: 'How many eggs?' }, []),
    'How many eggs?',
  );
  assert.equal(getPostLessonSuppressedPrompt({ type: 'count' }, []), 'count');
});

test('getRepeatedInstructionPrompts finds normalized prompts appearing 2+ times including fallbackPrompt', () => {
  const repeated = getRepeatedInstructionPrompts([
    { speak: 'Sound out this word and tap the matching picture!' },
    { speak: '  SOUND out this   word and tap the matching picture! ' },
    { speak: 'Which picture rhymes with cat?' },
  ]);
  assert.deepEqual(repeated, ['sound out this word and tap the matching picture!']);

  const withFallback = getRepeatedInstructionPrompts(
    [
      { id: '1' },
      { id: '2', speak: '' },
      { id: '3', speak: 'Which picture rhymes with dog?' },
    ],
    'Tap the matching picture!',
  );
  assert.deepEqual(withFallback, ['tap the matching picture!']);

  assert.deepEqual(getRepeatedInstructionPrompts([]), []);
  assert.deepEqual(getRepeatedInstructionPrompts(null), []);
  assert.deepEqual(getRepeatedInstructionPrompts(undefined), []);
});

test('runWalkthroughSequence awaits intro and each spoken step sequentially without overlapping', async () => {
  const events = [];
  let speakingNow = false;
  let overlapped = false;

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  await runWalkthroughSequence({
    steps: [
      { speak: "Let's count the first group: 1, 2, 3, 4." },
      { speak: 'Now count 4 more: 5, 6, 7, 8. That makes 8!' },
      { speak: '4 + 4 is 8!', highlightTarget: 'c1' },
    ],
    levelType: 'pick',
    parentReads: false,
    stepGapMs: 15,
    introGapMs: 15,
    waitFn: wait,
    introPromise: (async () => {
      events.push('intro:start');
      await wait(40);
      events.push('intro:end');
    })(),
    onStep(step, idx) {
      events.push(`step:${idx}:show`);
    },
    async speakStep(text) {
      if (speakingNow) {
        overlapped = true;
      }
      speakingNow = true;
      events.push(`speak:start:${text.slice(0, 10)}`);
      await wait(45);
      events.push(`speak:end:${text.slice(0, 10)}`);
      speakingNow = false;
    },
  });

  assert.equal(overlapped, false);
  assert.deepEqual(events, [
    'intro:start',
    'intro:end',
    'step:0:show',
    "speak:start:Let's coun",
    "speak:end:Let's coun",
    'step:1:show',
    'speak:start:Now count ',
    'speak:end:Now count ',
    'step:2:show',
    'speak:start:4 + 4 is 8',
    'speak:end:4 + 4 is 8',
  ]);
});

test('runWalkthroughSequence uses readable wait timer in Parent Reads / silent mode and stops cleanly on cancel', async () => {
  const waits = [];
  const shown = [];
  await runWalkthroughSequence({
    steps: [
      { speak: '1', countIndex: 0 },
      { speak: '2', countIndex: 1 },
      { speak: 'That makes 2!', highlightTarget: '2' },
    ],
    levelType: 'count',
    parentReads: true,
    waitFn: async (ms) => {
      waits.push(ms);
    },
    onStep(_step, idx) {
      shown.push(idx);
    },
  });

  assert.deepEqual(shown, [0, 1, 2]);
  // Intro readable wait + waits after step 0 and step 1 (no wait needed after final step)
  assert.ok(waits.length >= 2);
  assert.ok(waits.every((ms) => ms >= 600), `Expected readable waits >= 600ms, got ${waits}`);

  // Cancellation stops before remaining steps run
  let cancelled = false;
  const shownBeforeCancel = [];
  await runWalkthroughSequence({
    steps: [
      { speak: 'Step one line here.' },
      { speak: 'Step two line here.' },
      { speak: 'Step three line here.' },
    ],
    levelType: 'pick',
    parentReads: false,
    stepGapMs: 5,
    introGapMs: 5,
    isCancelled: () => cancelled,
    waitFn: async () => {},
    onStep(_step, idx) {
      shownBeforeCancel.push(idx);
    },
    async speakStep() {
      cancelled = true;
    },
  });
  assert.deepEqual(shownBeforeCancel, [0]);
});

test('getPromptBarDisplay masks spoken target word on answerSpoken word-choice items while preserving spoken text and peek text (#7)', () => {
  const starWordItem = {
    id: 'sw-1',
    speak: 'Tap the word said.',
    answerSpoken: true,
    data: {
      choices: [
        { id: 'c1', label: 'said', isCorrect: true },
        { id: 'c2', label: 'sand', isCorrect: false },
        { id: 'c3', label: 'sad', isCorrect: false },
      ],
    },
  };
  const masked = getPromptBarDisplay(starWordItem, '', 'Sam');
  assert.equal(masked.isMasked, true);
  assert.equal(masked.displayText, 'Tap the word you hear!');
  assert.equal(masked.spokenText, 'Tap the word said.');
  assert.equal(masked.peekText, 'Tap the word said.');
  assert.ok(!masked.displayText.toLowerCase().includes('said'));

  // Picture-match item without answerSpoken is NOT masked
  const cvcItem = {
    id: 'q1',
    speak: 'Which picture starts with [sound:s]?',
    data: {
      pictureOnly: true,
      choices: [
        { id: 'c1', label: 'Sun', artKey: 'sun', isCorrect: true },
        { id: 'c2', label: 'Cat', artKey: 'cat', isCorrect: false },
      ],
    },
  };
  const unmasked = getPromptBarDisplay(cvcItem, '', 'Sam');
  assert.equal(unmasked.isMasked, false);
  assert.equal(unmasked.displayText, 'Which picture starts with /s/?');
  assert.equal(unmasked.spokenText, 'Which picture starts with [sound:s]?');
});


