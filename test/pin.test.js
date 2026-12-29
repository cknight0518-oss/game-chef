import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

import {
  hashSecret,
  verifyPin,
  isValidPinFormat,
  generateMathChallenge,
  verifyForgotPinChallenge,
} from '../js/engine/pin.js';

function makeLcg(seed = 1234) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test('isValidPinFormat accepts exactly 4 ASCII digits and rejects all others', () => {
  assert.equal(isValidPinFormat('0000'), true);
  assert.equal(isValidPinFormat('1234'), true);
  assert.equal(isValidPinFormat('9999'), true);

  const invalid = [
    ' 1234',
    '1234 ',
    ' 1234 ',
    '123',
    '12345',
    '12a4',
    '12.4',
    'abcd',
    '١٢٣٤',
    '',
    '    ',
    1234,
    null,
    undefined,
  ];
  for (const candidate of invalid) {
    assert.equal(isValidPinFormat(candidate), false, `expected ${String(candidate)} to be invalid`);
  }
});

test('hashSecret normalizes trim and lowercase before SHA-256 hex digest', async () => {
  const expectedFluffy = createHash('sha256').update('fluffy', 'utf8').digest('hex');
  assert.equal(await hashSecret('fluffy'), expectedFluffy);
  assert.equal(await hashSecret('Fluffy'), expectedFluffy);
  assert.equal(await hashSecret('  Fluffy  '), expectedFluffy);
  assert.match(expectedFluffy, /^[0-9a-f]{64}$/);

  const expectedPin = createHash('sha256').update('1234', 'utf8').digest('hex');
  assert.equal(await hashSecret('1234'), expectedPin);
});

test('verifyPin validates format strictly before comparing SHA-256 digests', async () => {
  const storedHash = await hashSecret('1234');

  assert.equal(await verifyPin('1234', storedHash), true);
  assert.equal(await verifyPin('4321', storedHash), false);
  // Ruling 8: padded PIN strings must be rejected even though hashSecret trims
  assert.equal(await verifyPin(' 1234 ', storedHash), false);
  assert.equal(await verifyPin('1234 ', storedHash), false);
  assert.equal(await verifyPin(' 1234', storedHash), false);
  assert.equal(await verifyPin('123', storedHash), false);
  assert.equal(await verifyPin(1234, storedHash), false);
  assert.equal(await verifyPin('1234', ''), false);
  assert.equal(await verifyPin('1234', storedHash.slice(0, 32)), false);
  assert.equal(await verifyPin('1234', null), false);
});

test('generateMathChallenge produces two-digit carry addition and never loops on constant rng', () => {
  const stubValues = [0, 0.25, 0.5, 0.75, 0.999999, 1, -1, Number.NaN];
  for (const val of stubValues) {
    const challenge = generateMathChallenge(() => val);
    assert.equal(typeof challenge.a, 'number');
    assert.equal(typeof challenge.b, 'number');
    assert.equal(typeof challenge.prompt, 'string');
    assert.equal(typeof challenge.answer, 'number');

    assert.ok(Number.isInteger(challenge.a) && challenge.a >= 10 && challenge.a <= 99);
    assert.ok(Number.isInteger(challenge.b) && challenge.b >= 10 && challenge.b <= 99);
    assert.ok(
      (challenge.a % 10) + (challenge.b % 10) >= 10,
      `expected carry for ${challenge.a} + ${challenge.b} (rng=${val})`
    );
    assert.equal(challenge.answer, challenge.a + challenge.b);
    assert.ok(challenge.prompt.includes(`${challenge.a} + ${challenge.b}`));
  }

  const rng = makeLcg(99);
  for (let i = 0; i < 200; i += 1) {
    const c = generateMathChallenge(rng);
    assert.ok(c.a >= 10 && c.a <= 99);
    assert.ok(c.b >= 10 && c.b <= 99);
    assert.ok((c.a % 10) + (c.b % 10) >= 10);
    assert.equal(c.answer, c.a + c.b);
  }
});

test('verifyForgotPinChallenge strictly validates math input or normalized recovery answer', async () => {
  const mathChallenge = Object.freeze({ a: 17, b: 26, prompt: 'What is 17 + 26?', answer: 43 });
  const recoveryAnswerHash = await hashSecret('Fluffy');

  // Math succeeds (string, padded string, integer) even if recovery is wrong
  assert.equal(
    await verifyForgotPinChallenge({
      mathChallenge,
      mathInput: '43',
      recoveryAnswerHash,
      recoveryInput: 'wrong',
    }),
    true
  );
  assert.equal(
    await verifyForgotPinChallenge({
      mathChallenge,
      mathInput: '  43  ',
      recoveryAnswerHash,
      recoveryInput: '',
    }),
    true
  );
  assert.equal(
    await verifyForgotPinChallenge({
      mathChallenge,
      mathInput: 43,
      recoveryAnswerHash: null,
      recoveryInput: '',
    }),
    true
  );

  // Strict integer parsing rejects malformed math inputs
  for (const badMath of ['43abc', '43.0', '43.5', '+43', '0x2b', '1e2', '', '   ', '42', null, undefined]) {
    assert.equal(
      await verifyForgotPinChallenge({
        mathChallenge,
        mathInput: badMath,
        recoveryAnswerHash,
        recoveryInput: 'nope',
      }),
      false,
      `expected mathInput=${String(badMath)} to be rejected`
    );
  }

  // Recovery answer succeeds case/whitespace-insensitively even if math is wrong
  assert.equal(
    await verifyForgotPinChallenge({
      mathChallenge,
      mathInput: '99',
      recoveryAnswerHash,
      recoveryInput: '  Fluffy  ',
    }),
    true
  );
  assert.equal(
    await verifyForgotPinChallenge({
      mathChallenge: null,
      mathInput: '',
      recoveryAnswerHash,
      recoveryInput: 'fluffy',
    }),
    true
  );

  // Empty/whitespace recovery input never matches even against hash of empty string
  const emptyHash = await hashSecret('');
  assert.equal(
    await verifyForgotPinChallenge({
      mathChallenge,
      mathInput: '',
      recoveryAnswerHash: emptyHash,
      recoveryInput: '   ',
    }),
    false
  );
  assert.equal(
    await verifyForgotPinChallenge({
      mathChallenge,
      mathInput: '',
      recoveryAnswerHash: '',
      recoveryInput: 'fluffy',
    }),
    false
  );
});
