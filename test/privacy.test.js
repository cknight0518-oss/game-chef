import test from 'node:test';
import assert from 'node:assert/strict';

import { scrubChildNames } from '../js/ai/privacy.js';

test('replaces case-insensitive whole-word nickname occurrences with [the child]', () => {
  assert.equal(scrubChildNames('Sam loves dinosaurs.', { nickname: 'Sam' }), '[the child] loves dinosaurs.');
  assert.equal(scrubChildNames('sam and SAM played well.', { nickname: 'Sam' }), '[the child] and [the child] played well.');
  assert.equal(scrubChildNames("Sam's favorite is T-Rex.", { nickname: 'Sam' }), "[the child]'s favorite is T-Rex.");
  assert.equal(scrubChildNames('Hi, Sam!', { nickname: 'Sam' }), 'Hi, [the child]!');
  assert.equal(scrubChildNames('(sam)', { nickname: 'Sam' }), '([the child])');
});

test('does not mangle partial words or identifier-like tokens', () => {
  const input = 'Use a sample of the same sesame seed with sam123 and my_sam.';
  assert.equal(scrubChildNames(input, { nickname: 'Sam' }), input);
});

test('matches longest names before shorter prefixes to avoid partial leftovers', () => {
  assert.equal(
    scrubChildNames('Sam Jr played with Sam and sam jr!', {
      nickname: 'Sam',
      extraScrubWords: ['Sam Jr'],
    }),
    '[the child] played with [the child] and [the child]!',
  );
  assert.equal(
    scrubChildNames('Mia Lou and Mia read a book.', {
      nickname: 'Mia Lou',
      scrubWords: ['Mia'],
    }),
    '[the child] and [the child] read a book.',
  );
});

test('escapes regex metacharacters safely in nicknames and scrub words', () => {
  assert.equal(
    scrubChildNames('Ask J.J. and avoid JaJb or J X J.', { nickname: 'J.J.' }),
    'Ask [the child] and avoid JaJb or J X J.',
  );
  assert.equal(
    scrubChildNames('Sam+ loves (Dino) [Star] $1 and Sam?', {
      scrubWords: ['Sam+', '(Dino)', '[Star]', '$1'],
      extraScrubWords: ['Sam?'],
    }),
    '[the child] loves [the child] [the child] [the child] and [the child]',
  );
});

test('combines nickname, scrubWords, and extraScrubWords with case-insensitive deduplication', () => {
  const result = scrubChildNames('Leo, Maya, and Ben went with LEO and ben.', {
    nickname: 'Leo',
    scrubWords: ['Maya', 'leo', '  ', null],
    extraScrubWords: ['Ben', 'MAYA', undefined, 42],
  });
  assert.equal(result, '[the child], [the child], and [the child] went with [the child] and [the child].');
});

test('handles replacement-pattern characters like $& without corruption', () => {
  assert.equal(
    scrubChildNames('Tell A$&B hello.', { nickname: 'A$&B' }),
    'Tell [the child] hello.',
  );
});

test('does not double-replace inside the [the child] replacement token', () => {
  assert.equal(
    scrubChildNames('Sam met child and the teacher.', {
      nickname: 'Sam',
      scrubWords: ['child', 'the'],
    }),
    '[the child] met [the child] and [the child] teacher.',
  );
});

test('returns empty string for non-string input and unchanged text when no terms exist', () => {
  assert.equal(scrubChildNames(null, { nickname: 'Sam' }), '');
  assert.equal(scrubChildNames(undefined, { nickname: 'Sam' }), '');
  assert.equal(scrubChildNames(123, { nickname: 'Sam' }), '');
  assert.equal(scrubChildNames('No names here.', {}), 'No names here.');
  assert.equal(scrubChildNames('No names here.'), 'No names here.');
  assert.equal(scrubChildNames('No names here.', { nickname: '   ', scrubWords: [''], extraScrubWords: [] }), 'No names here.');
});
