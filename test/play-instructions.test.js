import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createRunInstructionGate,
  getRepeatedInstructionPrompts,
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

test('createRunInstructionGate for pick speaks each unique normalized instruction once per run', () => {
  const gate = createRunInstructionGate('pick');

  assert.equal(gate.shouldAutoSpeak('Which picture starts with [sound:m]?'), true);
  assert.equal(gate.shouldAutoSpeak('Which picture starts with [sound:m]?'), false);
  assert.equal(gate.shouldAutoSpeak('  which   PICTURE starts with   [SOUND:M]?  '), false);

  assert.equal(gate.shouldAutoSpeak('Which picture rhymes with cat?'), true);
  assert.equal(gate.shouldAutoSpeak('which picture rhymes with cat?'), false);

  gate.reset();
  assert.equal(gate.shouldAutoSpeak('Which picture starts with [sound:m]?'), true);
  assert.equal(gate.shouldAutoSpeak('Which picture starts with [sound:m]?'), false);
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

test('createRunInstructionGate.markSpoken suppresses marked pick prompts while keeping unique prompts and ignoring empty values', () => {
  const gate = createRunInstructionGate('pick');

  // Empty/whitespace/nullish markSpoken calls are no-ops
  gate.markSpoken('');
  gate.markSpoken('   \t\n  ');
  gate.markSpoken(null);
  gate.markSpoken(undefined);

  gate.markSpoken('Sound out this word and tap the matching picture!');

  assert.equal(gate.shouldAutoSpeak('Sound out this word and tap the matching picture!'), false);
  assert.equal(
    gate.shouldAutoSpeak('  sound   OUT this word and tap the matching picture!  '),
    false,
  );
  // Unique prompt still auto-speaks once
  assert.equal(gate.shouldAutoSpeak('Which picture rhymes with cat?'), true);
  assert.equal(gate.shouldAutoSpeak('Which picture rhymes with cat?'), false);

  // reset() clears pre-marked prompts
  gate.reset();
  assert.equal(gate.shouldAutoSpeak('Sound out this word and tap the matching picture!'), true);
});

test('createRunInstructionGate.markSpoken suppresses count run prompts only for non-empty input and clears on reset', () => {
  const gate = createRunInstructionGate('count');

  // Empty/whitespace markSpoken does NOT mark count as spoken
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

test('getRepeatedInstructionPrompts finds normalized prompts appearing 2+ times including fallbackPrompt', () => {
  const repeated = getRepeatedInstructionPrompts([
    { speak: 'Sound out this word and tap the matching picture!' },
    { speak: '  SOUND out this   word and tap the matching picture! ' },
    { speak: 'Which picture rhymes with cat?' },
  ]);
  assert.deepEqual(repeated, ['sound out this word and tap the matching picture!']);

  // Items omitting item.speak count fallbackPrompt
  const withFallback = getRepeatedInstructionPrompts(
    [
      { id: '1' },
      { id: '2', speak: '' },
      { id: '3', speak: 'Which picture rhymes with dog?' },
    ],
    'Tap the matching picture!',
  );
  assert.deepEqual(withFallback, ['tap the matching picture!']);

  // Empty, non-array, or all-unique prompts return []
  assert.deepEqual(getRepeatedInstructionPrompts([]), []);
  assert.deepEqual(getRepeatedInstructionPrompts(null), []);
  assert.deepEqual(getRepeatedInstructionPrompts(undefined), []);
  assert.deepEqual(
    getRepeatedInstructionPrompts([
      { speak: 'Question one' },
      { speak: 'Question two' },
    ]),
    [],
  );
});
