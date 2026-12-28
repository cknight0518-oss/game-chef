import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  countGeneratedQuestions,
  expandGeneratedItems,
  getEffectiveLevelItems,
} from '../js/engine/generator.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG_PATH = path.join(ROOT_DIR, 'assets', 'catalog.json');
const EXPECTED_HINT = 'Touch each one slowly—the last number tells how many!';

function readCatalog() {
  return JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
}

test('countGeneratedQuestions counts unique valid ranges and rejects invalid inputs', () => {
  assert.equal(countGeneratedQuestions({ from: 3, to: 10, artKeys: ['egg', 'leaf'] }), 16);
  assert.equal(countGeneratedQuestions({ from: 1, to: 20, artKeys: ['star'] }), 20);
  assert.equal(countGeneratedQuestions({ from: 5, to: 5, artKeys: ['egg'] }), 1);

  const invalidCases = [
    null,
    undefined,
    'bad',
    {},
    { from: 0, to: 10, artKeys: ['egg'] },
    { from: -2, to: 5, artKeys: ['egg'] },
    { from: 1, to: 21, artKeys: ['egg'] },
    { from: 8, to: 5, artKeys: ['egg'] },
    { from: 1.5, to: 5, artKeys: ['egg'] },
    { from: 1, to: 5.5, artKeys: ['egg'] },
    { from: NaN, to: 5, artKeys: ['egg'] },
    { from: 1, to: Infinity, artKeys: ['egg'] },
    { from: 1, to: 10 },
    { from: 1, to: 10, artKeys: [] },
    { from: 1, to: 10, artKeys: 'egg' },
    { from: 1, to: 10, artKeys: ['', '   ', null, 42] },
  ];

  for (const input of invalidCases) {
    assert.equal(countGeneratedQuestions(input), 0, `expected 0 for ${JSON.stringify(input)}`);
  }
});

test('countGeneratedQuestions and expandGeneratedItems deduplicate and trim artKeys', () => {
  const generate = {
    from: 1,
    to: 7,
    artKeys: ['egg', ' egg ', '', null, 12, 'leaf', 'egg', '   ', 'leaf'],
  };

  // Unique artKeys are ['egg', 'leaf'] => 7 * 2 = 14 (cannot inflate past 15 via duplicates)
  assert.equal(countGeneratedQuestions(generate), 14);

  const items = expandGeneratedItems({ id: 'lvl-dup', type: 'count', generate });
  assert.equal(items.length, 14);
  assert.deepEqual(
    items.map((item) => item.id),
    [
      'gen-count-egg-1',
      'gen-count-egg-2',
      'gen-count-egg-3',
      'gen-count-egg-4',
      'gen-count-egg-5',
      'gen-count-egg-6',
      'gen-count-egg-7',
      'gen-count-leaf-1',
      'gen-count-leaf-2',
      'gen-count-leaf-3',
      'gen-count-leaf-4',
      'gen-count-leaf-5',
      'gen-count-leaf-6',
      'gen-count-leaf-7',
    ]
  );
});

test('expandGeneratedItems creates deterministic IDs, exact fields, and no walkthrough', () => {
  const catalog = readCatalog();
  const level = {
    id: 'lvl-1',
    type: 'count',
    generate: { from: 3, to: 10, artKeys: ['egg', 'leaf'] },
  };

  const items = expandGeneratedItems(level, catalog);
  assert.equal(items.length, 16);

  const egg7 = items.find((item) => item.id === 'gen-count-egg-7');
  const leaf3 = items.find((item) => item.id === 'gen-count-leaf-3');
  assert.ok(egg7, 'expected gen-count-egg-7');
  assert.ok(leaf3, 'expected gen-count-leaf-3');

  assert.equal(egg7.speak, 'How many eggs do you see?');
  assert.equal(egg7.hint, EXPECTED_HINT);
  assert.equal(egg7.why, 'There are 7 eggs!');
  assert.equal(egg7.data.artKey, 'egg');
  assert.equal(egg7.data.emoji, '🥚');
  assert.equal(egg7.data.targetCount, 7);
  assert.equal(egg7.data.layout, 'line');

  assert.equal(leaf3.speak, 'How many leaves do you see?');
  assert.equal(leaf3.hint, EXPECTED_HINT);
  assert.equal(leaf3.why, 'There are 3 leaves!');
  assert.equal(leaf3.data.artKey, 'leaf');
  assert.equal(leaf3.data.emoji, '🍃');
  assert.equal(leaf3.data.targetCount, 3);
  assert.equal(leaf3.data.layout, 'scattered');

  for (const item of items) {
    assert.equal('walkthrough' in item, false, `${item.id}: must not include walkthrough`);
    assert.equal('walkthrough' in item.data, false, `${item.id}: data must not include walkthrough`);
    assert.equal(item.hint, EXPECTED_HINT);
  }
});

test('expandGeneratedItems balances targetCount across low, mid, and high choice ranks', () => {
  const level = {
    id: 'lvl-1',
    type: 'count',
    generate: { from: 3, to: 10, artKeys: ['egg', 'leaf'] },
  };
  const items = expandGeneratedItems(level);
  assert.equal(items.length, 16);

  const rankCounts = [0, 0, 0];
  for (const item of items) {
    const { targetCount, choices } = item.data;
    assert.equal(Array.isArray(choices), true);
    assert.equal(choices.length, 3);
    assert.equal(new Set(choices).size, 3, `${item.id}: choices must be unique`);

    const sorted = [...choices].sort((a, b) => a - b);
    assert.equal(sorted[0] >= 1 && sorted[2] <= 20, true, `${item.id}: choices out of 1..20`);
    assert.equal(sorted[1], sorted[0] + 1, `${item.id}: choices must be consecutive`);
    assert.equal(sorted[2], sorted[1] + 1, `${item.id}: choices must be consecutive`);

    const rank = sorted.indexOf(targetCount);
    assert.notEqual(rank, -1, `${item.id}: choices must include targetCount ${targetCount}`);
    rankCounts[rank] += 1;
  }

  assert.ok(rankCounts[0] >= 4, `rank 0 (low) too rare: ${JSON.stringify(rankCounts)}`);
  assert.ok(rankCounts[1] >= 4, `rank 1 (mid) too rare: ${JSON.stringify(rankCounts)}`);
  assert.ok(rankCounts[2] >= 4, `rank 2 (high) too rare: ${JSON.stringify(rankCounts)}`);
});

test('expandGeneratedItems clamps choice triples at boundaries 1, 2, 19, and 20', () => {
  // Use 3 artKeys with from===to so every boundary is tested at idx % 3 === 0, 1, and 2.
  const oneItems = expandGeneratedItems({
    id: 'edge-1',
    type: 'count',
    generate: { from: 1, to: 1, artKeys: ['egg', 'leaf', 'rock'] },
  });
  for (const item of oneItems) {
    assert.deepEqual([...item.data.choices].sort((a, b) => a - b), [1, 2, 3]);
  }

  const twoItems = expandGeneratedItems({
    id: 'edge-2',
    type: 'count',
    generate: { from: 2, to: 2, artKeys: ['egg', 'leaf', 'rock'] },
  });
  for (const item of twoItems) {
    const sorted = [...item.data.choices].sort((a, b) => a - b);
    assert.ok(
      (sorted[0] === 1 && sorted[1] === 2 && sorted[2] === 3) ||
        (sorted[0] === 2 && sorted[1] === 3 && sorted[2] === 4),
      `unexpected choices for targetCount=2: ${JSON.stringify(sorted)}`
    );
  }

  const nineteenItems = expandGeneratedItems({
    id: 'edge-19',
    type: 'count',
    generate: { from: 19, to: 19, artKeys: ['egg', 'leaf', 'rock'] },
  });
  for (const item of nineteenItems) {
    const sorted = [...item.data.choices].sort((a, b) => a - b);
    assert.ok(
      (sorted[0] === 17 && sorted[1] === 18 && sorted[2] === 19) ||
        (sorted[0] === 18 && sorted[1] === 19 && sorted[2] === 20),
      `unexpected choices for targetCount=19: ${JSON.stringify(sorted)}`
    );
  }

  const twentyItems = expandGeneratedItems({
    id: 'edge-20',
    type: 'count',
    generate: { from: 20, to: 20, artKeys: ['egg', 'leaf', 'rock'] },
  });
  for (const item of twentyItems) {
    assert.deepEqual([...item.data.choices].sort((a, b) => a - b), [18, 19, 20]);
  }
});

test('expandGeneratedItems assigns layout defaults across 1..20', () => {
  const items = expandGeneratedItems({
    id: 'layouts',
    type: 'count',
    generate: { from: 1, to: 20, artKeys: ['star'] },
  });
  assert.equal(items.length, 20);

  for (const item of items) {
    const n = item.data.targetCount;
    const expected = n <= 5 ? 'scattered' : n <= 10 ? 'line' : 'grid';
    assert.equal(item.data.layout, expected, `unexpected layout for n=${n}`);
  }
});

test('expandGeneratedItems pluralizes speak and singularizes why for n = 1', () => {
  const catalog = readCatalog();
  const cases = [
    ['egg', 'How many eggs do you see?', 'There is 1 egg!', 'There are 2 eggs!'],
    ['leaf', 'How many leaves do you see?', 'There is 1 leaf!', 'There are 2 leaves!'],
    ['berry', 'How many berries do you see?', 'There is 1 berry!', 'There are 2 berries!'],
    ['bus', 'How many buses do you see?', 'There is 1 bus!', 'There are 2 buses!'],
    ['fish', 'How many fish do you see?', 'There is 1 fish!', 'There are 2 fish!'],
    ['fox', 'How many foxes do you see?', 'There is 1 fox!', 'There are 2 foxes!'],
    ['trex', 'How many T-Rexes do you see?', 'There is 1 T-Rex!', 'There are 2 T-Rexes!'],
    [
      'triceratops',
      'How many triceratops do you see?',
      'There is 1 triceratops!',
      'There are 2 triceratops!',
    ],
    ['monkey', 'How many monkeys do you see?', 'There is 1 monkey!', 'There are 2 monkeys!'],
    ['cherry', 'How many cherries do you see?', 'There is 1 cherry!', 'There are 2 cherries!'],
    ['watch', 'How many watches do you see?', 'There is 1 watch!', 'There are 2 watches!'],
    ['brush', 'How many brushes do you see?', 'There is 1 brush!', 'There are 2 brushes!'],
    ['buzz', 'How many buzzes do you see?', 'There is 1 buzz!', 'There are 2 buzzes!'],
    ['volcano', 'How many volcanoes do you see?', 'There is 1 volcano!', 'There are 2 volcanoes!'],
  ];

  for (const [artKey, expectedSpeak, expectedWhyOne, expectedWhyTwo] of cases) {
    const items = expandGeneratedItems(
      { id: `pl-${artKey}`, type: 'count', generate: { from: 1, to: 2, artKeys: [artKey] } },
      catalog
    );
    assert.equal(items.length, 2);
    assert.equal(items[0].speak, expectedSpeak, `${artKey} n=1 speak`);
    assert.equal(items[0].why, expectedWhyOne, `${artKey} n=1 why`);
    assert.equal(items[1].speak, expectedSpeak, `${artKey} n=2 speak`);
    assert.equal(items[1].why, expectedWhyTwo, `${artKey} n=2 why`);
  }

  const volcanoItems = expandGeneratedItems(
    { id: 'pl-volcano-4', type: 'count', generate: { from: 1, to: 4, artKeys: ['volcano'] } },
    catalog
  );
  assert.equal(volcanoItems[0].speak, 'How many volcanoes do you see?');
  assert.equal(volcanoItems[0].why, 'There is 1 volcano!');
  assert.equal(volcanoItems[3].speak, 'How many volcanoes do you see?');
  assert.equal(volcanoItems[3].why, 'There are 4 volcanoes!');
});

test('expandGeneratedItems normalizes wrapped and flat catalog shapes and ignores prototype keys', () => {
  const level = { id: 'cat', type: 'count', generate: { from: 1, to: 1, artKeys: ['egg', 'toString'] } };

  const wrappedCatalog = {
    version: 1,
    items: {
      egg: { id: 'egg', label: 'Egg', emoji: '🥚', src: 'assets/catalog/egg.svg' },
    },
  };
  const flatCatalog = {
    egg: { id: 'egg', label: 'Egg', emoji: '🥚', src: 'assets/catalog/egg.svg' },
  };
  const singleEntryLikeObject = {
    src: 'assets/catalog/egg.svg',
    items: { egg: { label: 'Wrong', emoji: '❌' } },
    egg: { label: 'Egg', emoji: '🥚' },
  };

  for (const catalog of [wrappedCatalog, flatCatalog, singleEntryLikeObject]) {
    const [eggItem, protoItem] = expandGeneratedItems(level, catalog);
    assert.equal(eggItem.data.emoji, '🥚');
    assert.equal(eggItem.why, 'There is 1 egg!');
    assert.equal('emoji' in protoItem.data, false);
    assert.equal(protoItem.why, 'There is 1 tostring!');
  }

  const [noCatalogItem] = expandGeneratedItems(
    { id: 'nocat', type: 'count', generate: { from: 2, to: 2, artKeys: ['leaf'] } },
    null
  );
  assert.equal('emoji' in noCatalogItem.data, false);
  assert.equal(noCatalogItem.speak, 'How many leaves do you see?');
});

test('expandGeneratedItems returns [] for invalid levels or non-count types', () => {
  assert.deepEqual(expandGeneratedItems(null), []);
  assert.deepEqual(expandGeneratedItems(undefined), []);
  assert.deepEqual(
    expandGeneratedItems({ id: 'p', type: 'pick', generate: { from: 1, to: 5, artKeys: ['egg'] } }),
    []
  );
  assert.deepEqual(expandGeneratedItems({ id: 'c', type: 'count' }), []);
  assert.deepEqual(
    expandGeneratedItems({ id: 'c', type: 'count', generate: { from: 10, to: 3, artKeys: ['egg'] } }),
    []
  );
});

test('getEffectiveLevelItems preserves explicit items and falls back to generate', () => {
  const catalog = readCatalog();
  const explicitItems = [{ id: 'custom-1', speak: 'Hi', hint: 'Look', why: 'Because', data: {} }];

  const withBoth = {
    id: 'lvl-both',
    type: 'count',
    items: explicitItems,
    generate: { from: 3, to: 10, artKeys: ['egg', 'leaf'] },
  };
  assert.equal(getEffectiveLevelItems(withBoth, catalog), explicitItems);

  const withEmptyItemsAndGenerate = {
    id: 'lvl-gen',
    type: 'count',
    items: [],
    generate: { from: 3, to: 10, artKeys: ['egg', 'leaf'] },
  };
  const generated = getEffectiveLevelItems(withEmptyItemsAndGenerate, catalog);
  assert.equal(generated.length, 16);
  assert.equal(generated[0].id, 'gen-count-egg-3');

  const withOnlyGenerate = {
    id: 'lvl-gen-only',
    type: 'count',
    generate: { from: 3, to: 10, artKeys: ['egg', 'leaf'] },
  };
  assert.equal(getEffectiveLevelItems(withOnlyGenerate, catalog).length, 16);

  assert.deepEqual(getEffectiveLevelItems({ id: 'empty', type: 'count' }, catalog), []);
  assert.deepEqual(getEffectiveLevelItems(null, catalog), []);
  assert.deepEqual(getEffectiveLevelItems(undefined, catalog), []);
});
