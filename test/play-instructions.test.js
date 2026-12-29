import test from 'node:test';
import assert from 'node:assert/strict';

import { createRunInstructionGate } from '../js/ui/child/shared.js';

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
