import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ALL_V1_ENUMS, CAPABILITIES } from '../js/capabilities.js';
import {
  extractJsonFromText,
  checkGame,
  formatFixMessage,
  computeContentHash,
  mergeReplacementItems,
} from '../js/engine/checker.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'assets', 'catalog.json'), 'utf8'));

const ALL_ART_KEYS = Object.keys(CATALOG.items);

function makeLesson(speakPrefix = 'Listen closely', type = 'pick') {
  if (type === 'count') {
    return {
      watch: {
        speak: `${speakPrefix}: watch first.`,
        item: {
          id: 'lesson-watch',
          speak: 'How many eggs do you see?',
          data: { artKey: 'egg', targetCount: 2, layout: 'scattered', choices: [1, 2, 3] },
        },
      },
      together: {
        speak: `${speakPrefix}: try together.`,
        item: {
          id: 'lesson-together',
          speak: 'How many leaves do you see?',
          data: { artKey: 'leaf', targetCount: 3, layout: 'scattered', choices: [2, 3, 4] },
        },
      },
      yourTurn: {
        speak: `${speakPrefix}: your turn.`,
        item: {
          id: 'lesson-turn',
          speak: 'How many berries do you see?',
          data: { artKey: 'berry', targetCount: 4, layout: 'scattered', choices: [3, 4, 5] },
        },
      },
    };
  }
  return {
    watch: {
      speak: `${speakPrefix}: watch first.`,
      item: {
        id: 'lesson-watch',
        speak: `${speakPrefix}: watch first.`,
        data: {
          pictureOnly: true,
          choices: [
            { id: 'lw1', artKey: 'sun', label: 'Sun', isCorrect: true },
            { id: 'lw2', artKey: 'mug', label: 'Mug', isCorrect: false },
          ],
        },
      },
    },
    together: {
      speak: `${speakPrefix}: try together.`,
      item: {
        id: 'lesson-together',
        speak: `${speakPrefix}: try together.`,
        data: {
          pictureOnly: true,
          choices: [
            { id: 'lt1', artKey: 'cat', label: 'Cat', isCorrect: true },
            { id: 'lt2', artKey: 'hat', label: 'Hat', isCorrect: false },
          ],
        },
      },
    },
    yourTurn: {
      speak: `${speakPrefix}: your turn.`,
      item: {
        id: 'lesson-turn',
        speak: `${speakPrefix}: your turn.`,
        data: {
          pictureOnly: true,
          choices: [
            { id: 'ly1', artKey: 'bug', label: 'Bug', isCorrect: true },
            { id: 'ly2', artKey: 'bus', label: 'Bus', isCorrect: false },
          ],
        },
      },
    },
  };
}

function makeBoss(overrides = {}) {
  return {
    id: 'boss-p1',
    name: 'Professor Wobble-Rex',
    archetype: 'silly-dino',
    targetRight: 10,
    maxMisses: 3,
    introLine: "I'm Professor Wobble-Rex! Ready to play?",
    winLine: 'My socks fell off! You did it, {name}!',
    kindLossLine: "Good try! I'm hiding in the ferns—come back anytime!",
    ...overrides,
  };
}

function makePickItems(count = 15) {
  const items = [];
  for (let i = 0; i < count; i += 1) {
    const a = ALL_ART_KEYS[i % ALL_ART_KEYS.length];
    const b = ALL_ART_KEYS[(i + 1) % ALL_ART_KEYS.length];
    const c = ALL_ART_KEYS[(i + 2) % ALL_ART_KEYS.length];
    items.push({
      id: `q-${i + 1}`,
      speak: `Round ${i + 1}: which picture matches clue #${i + 1}?`,
      hint: `Look carefully at card group ${i + 1}.`,
      why: `That is ${CATALOG.items[a].label}!`,
      data: {
        pictureOnly: true,
        choices: [
          { id: `q-${i + 1}-a`, artKey: a, label: CATALOG.items[a].label, isCorrect: true },
          { id: `q-${i + 1}-b`, artKey: b, label: CATALOG.items[b].label, isCorrect: false },
          { id: `q-${i + 1}-c`, artKey: c, label: CATALOG.items[c].label, isCorrect: false },
        ],
      },
    });
  }
  return items;
}

function makeValidPickGame(overrides = {}) {
  return {
    schemaVersion: 1,
    id: 'dino-sounds-2026-12',
    title: 'Dino Sound Rescue',
    subject: 'reading',
    mode: 'boss-quest',
    modeConfig: { scene: null, storyStyle: null },
    world: 'jungle',
    meta: { targetAgeNote: 'Roughly 4', interests: ['dinosaurs'] },
    voiceSlots: {
      greeting: { prompt: 'Hi {name}!' },
      cheer: [{ prompt: 'Great job!' }],
      encourage: { prompt: 'Try again!' },
      goodbye: { prompt: 'See you soon, {name}!' },
    },
    phases: [
      {
        id: 'phase-1',
        title: 'Fern Valley',
        world: 'jungle',
        boss: makeBoss(),
        levels: [
          {
            id: 'lvl-1',
            title: 'First Sounds',
            type: 'pick',
            tip: 'Stretch the first sound slowly together.',
            lesson: makeLesson('First sounds'),
            items: makePickItems(15),
          },
        ],
      },
    ],
    ...overrides,
  };
}

function makeValidCountGenerateGame(generateOverrides = {}) {
  return {
    schemaVersion: 1,
    id: 'dino-count-2026-12',
    title: 'Dino Egg Counting',
    subject: 'math',
    mode: 'boss-quest',
    modeConfig: { scene: null, storyStyle: null },
    world: 'jungle',
    phases: [
      {
        id: 'phase-1',
        title: 'Egg Nest',
        boss: makeBoss({ id: 'boss-count-1', name: 'Countasaurus', introLine: "I'm Countasaurus! Let's count!" }),
        levels: [
          {
            id: 'lvl-count-1',
            title: 'Count Eggs and Leaves',
            type: 'count',
            tip: 'Touch each item once as you count aloud.',
            lesson: makeLesson('Counting', 'count'),
            generate: {
              from: 3,
              to: 10,
              artKeys: ['egg', 'leaf'],
              ...generateOverrides,
            },
          },
        ],
      },
    ],
  };
}

function makeExpandedCapabilities(overrides = {}) {
  return {
    ...CAPABILITIES,
    subjects: [...ALL_V1_ENUMS.subjects],
    modes: [...ALL_V1_ENUMS.modes],
    worlds: [...ALL_V1_ENUMS.worlds],
    levelTypes: [...ALL_V1_ENUMS.levelTypes],
    generateTypes: ['count', 'give', 'missing'],
    shapesEnabled: true,
    maxPhasesPerGame: 10,
    maxLevelsPerGame: 20,
    miniBossesEnabled: true,
    ...overrides,
  };
}

function codes(list) {
  return list.map((entry) => entry.code);
}

test('valid Phase 1a pick game passes cleanly with zero errors and zero warnings', () => {
  const result = checkGame(makeValidPickGame(), { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(result.ok, true);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, []);
  assert.equal(result.game.id, 'dino-sounds-2026-12');
});

test('valid Phase 1a count generate game passes with both wrapped and flat catalogs', () => {
  const game = makeValidCountGenerateGame();
  const wrappedResult = checkGame(game, { capabilities: CAPABILITIES, catalog: CATALOG });
  const flatResult = checkGame(game, { capabilities: CAPABILITIES, catalog: CATALOG.items });

  assert.equal(wrappedResult.ok, true);
  assert.deepEqual(wrappedResult.errors, []);
  assert.deepEqual(wrappedResult.warnings, []);

  assert.equal(flatResult.ok, true);
  assert.deepEqual(flatResult.errors, []);
  assert.deepEqual(flatResult.warnings, []);
});

test('generated count items starting at 1 do not trigger false POSSIBLE_SPOILER warnings', () => {
  const game = makeValidCountGenerateGame({ from: 1, to: 10, artKeys: ['egg', 'leaf'] });
  const result = checkGame(game, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(result.ok, true);
  assert.deepEqual(result.warnings, []);
});

test('extractJsonFromText handles prose-wrapped fenced json and plain fenced blocks', () => {
  const rawJsonFence = 'Sure! Here is your game:\n```json\n{"schemaVersion": 1, "title": "Hi"}\n```\nHave fun!';
  const r1 = extractJsonFromText(rawJsonFence);
  assert.equal(r1.ok, true);
  assert.equal(r1.repaired, false);
  assert.deepEqual(r1.data, { schemaVersion: 1, title: 'Hi' });

  const rawUpperFence = '```JSON\r\n{"a": 1}\r\n```';
  const r2 = extractJsonFromText(rawUpperFence);
  assert.equal(r2.ok, true);
  assert.equal(r2.repaired, false);
  assert.deepEqual(r2.data, { a: 1 });

  const rawPlainFence = 'Notes first\n```\n{"a": 2}\n```\nNotes after';
  const r3 = extractJsonFromText(rawPlainFence);
  assert.equal(r3.ok, true);
  assert.equal(r3.repaired, false);
  assert.deepEqual(r3.data, { a: 2 });

  const rawUnfencedProse = 'Here you go: {"a": 3} — enjoy!';
  const r4 = extractJsonFromText(rawUnfencedProse);
  assert.equal(r4.ok, true);
  assert.equal(r4.repaired, false);
  assert.deepEqual(r4.data, { a: 3 });
});

test('extractJsonFromText repairs trailing commas, curly quotes, comments, and Gemini escaped underscores', () => {
  const trailingComma = '{"a": 1, "list": [1, {"b": 2,},],}';
  const r1 = extractJsonFromText(trailingComma);
  assert.equal(r1.ok, true);
  assert.equal(r1.repaired, true);
  assert.deepEqual(r1.data, { a: 1, list: [1, { b: 2 }] });

  const curlyQuotes = '{“title”: “Dino Rescue”, “mixed": "ok", “speak”: “Say it”}';
  const r2 = extractJsonFromText(curlyQuotes);
  assert.equal(r2.ok, true);
  assert.equal(r2.repaired, true);
  assert.deepEqual(r2.data, { title: 'Dino Rescue', mixed: 'ok', speak: 'Say it' });

  const nestedCurly = '{"speak": "Say “hello” now", "a": 1,}';
  const r3 = extractJsonFromText(nestedCurly);
  assert.equal(r3.ok, true);
  assert.equal(r3.repaired, true);
  assert.deepEqual(r3.data, { speak: 'Say “hello” now', a: 1 });

  const commentsAndUrl = `{
    // line comment outside string
    "url": "https://example.com/a//b", /* block comment */
    "bracket": "keep , ] intact",
    "mode": "boss\\_quest",
    "art\\_key": "sun",
    "literal": "keep \\\\_ escaped",
    /* trailing comment */
  }`;
  const r4 = extractJsonFromText(commentsAndUrl);
  assert.equal(r4.ok, true);
  assert.equal(r4.repaired, true);
  assert.deepEqual(r4.data, {
    url: 'https://example.com/a//b',
    bracket: 'keep , ] intact',
    mode: 'boss_quest',
    art_key: 'sun',
    literal: 'keep \\_ escaped',
  });
});

test('extractJsonFromText preserves https:// so checkGame flags UNSAFE_CONTENT after repair', () => {
  const raw = '```json\n' + JSON.stringify({
    ...makeValidPickGame(),
    title: 'Visit https://example.com',
  }).replace(/}$/, ', // trailing comment\n}') + '\n```';

  const result = checkGame(raw, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(result.ok, false);
  assert.ok(codes(result.errors).includes('UNSAFE_CONTENT'));
});

test('extractJsonFromText and checkGame reject malformed JSON and non-object inputs without throwing', () => {
  const badInputs = [
    '{"schemaVersion": 1, "phases": [',
    '',
    '   ',
    'just some text',
    '[1, 2, 3]',
    '42',
    'null',
    null,
    undefined,
    123,
    {},
  ];

  for (const input of badInputs) {
    if (typeof input === 'object' && input !== null && !Array.isArray(input)) {
      const checked = checkGame(input, { capabilities: CAPABILITIES, catalog: CATALOG });
      assert.equal(checked.ok, false);
      assert.ok(codes(checked.errors).includes('MISSING_REQUIRED'));
      continue;
    }
    const extracted = extractJsonFromText(input);
    assert.equal(extracted.ok, false, `expected invalid for ${String(input)}`);
    assert.equal(extracted.error.code, 'INVALID_JSON');
    assert.equal(extracted.error.path, '$');
    assert.ok(extracted.error.message.length > 0);

    const checked = checkGame(input, { capabilities: CAPABILITIES, catalog: CATALOG });
    assert.equal(checked.ok, false);
    assert.equal(checked.game, null);
    assert.equal(checked.errors[0].code, 'INVALID_JSON');
  }
});

test('checkGame silently strips walkthrough fields without blocking or mutating input', () => {
  const game = makeValidPickGame();
  const level = game.phases[0].levels[0];
  level.walkthrough = 'AI level walkthrough';
  level.items[0].walkthrough = 'AI item walkthrough';
  level.items[0].data.walkthrough = 'AI item.data walkthrough';
  level.lesson.watch.item.walkthrough = 'AI watch item walkthrough';
  level.lesson.together.item.walkthrough = 'AI together item walkthrough';
  level.lesson.yourTurn.item.walkthrough = 'AI yourTurn item walkthrough';

  const result = checkGame(game, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(result.ok, true);
  assert.deepEqual(result.errors, []);

  // Stripped in returned game
  const cleanedLevel = result.game.phases[0].levels[0];
  assert.equal('walkthrough' in cleanedLevel, false);
  assert.equal('walkthrough' in cleanedLevel.items[0], false);
  assert.equal('walkthrough' in cleanedLevel.items[0].data, false);
  assert.equal('walkthrough' in cleanedLevel.lesson.watch.item, false);
  assert.equal('walkthrough' in cleanedLevel.lesson.together.item, false);
  assert.equal('walkthrough' in cleanedLevel.lesson.yourTurn.item, false);

  // Original caller object untouched
  assert.equal(level.walkthrough, 'AI level walkthrough');
  assert.equal(level.items[0].walkthrough, 'AI item walkthrough');
  assert.equal(level.items[0].data.walkthrough, 'AI item.data walkthrough');
  assert.equal(level.lesson.watch.item.walkthrough, 'AI watch item walkthrough');
});

test('MISSING_REQUIRED catches missing top-level, phase, boss, level, lesson, and item fields', () => {
  const game = makeValidPickGame();
  delete game.schemaVersion;
  delete game.id;
  delete game.title;
  delete game.mode;
  delete game.world;
  delete game.phases[0].boss;
  const level = game.phases[0].levels[0];
  delete level.lesson;
  delete level.items[0].speak;
  delete level.items[1].hint;
  delete level.items[2].why;

  const r1 = checkGame(game, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(r1.ok, false);
  const paths = r1.errors.filter((e) => e.code === 'MISSING_REQUIRED').map((e) => e.path);
  for (const expected of [
    '$.schemaVersion',
    '$.id',
    '$.title',
    '$.mode',
    '$.world',
    '$.phases[0].levels[0].lesson',
    '$.phases[0].levels[0].items[0].speak',
    '$.phases[0].levels[0].items[1].hint',
    '$.phases[0].levels[0].items[2].why',
  ]) {
    assert.ok(paths.includes(expected), `missing expected path ${expected} in ${paths.join(', ')}`);
  }

  // Missing boss on boss-quest
  const noBoss = makeValidPickGame();
  delete noBoss.phases[0].boss;
  const r2 = checkGame(noBoss, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.ok(r2.errors.some((e) => e.code === 'MISSING_REQUIRED' && e.path === '$.phases[0].boss'));

  // Missing phases
  const noPhases = makeValidPickGame({ phases: [] });
  const r3 = checkGame(noPhases, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.ok(r3.errors.some((e) => e.code === 'MISSING_REQUIRED' && e.path === '$.phases'));

  // Missing levels
  const noLevels = makeValidPickGame();
  noLevels.phases[0].levels = [];
  const r4 = checkGame(noLevels, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.ok(r4.errors.some((e) => e.code === 'MISSING_REQUIRED' && e.path === '$.phases[0].levels'));

  // Missing items and generate
  const noItems = makeValidPickGame();
  delete noItems.phases[0].levels[0].items;
  const r5 = checkGame(noItems, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.ok(r5.errors.some((e) => e.code === 'MISSING_REQUIRED' && e.path === '$.phases[0].levels[0].items'));
});

test('BAD_ENUM flags unknown v1 enum values before capability checks', () => {
  const game = makeValidPickGame({
    subject: 'history',
    mode: 'battle-royale',
    world: 'volcano',
    modeConfig: { scene: 'moonbase', storyStyle: 'noir' },
  });
  game.phases[0].world = 'desert';
  game.phases[0].levels[0].type = 'dance';

  const result = checkGame(game, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(result.ok, false);
  const badEnumPaths = result.errors.filter((e) => e.code === 'BAD_ENUM').map((e) => e.path);
  for (const expected of [
    '$.subject',
    '$.mode',
    '$.world',
    '$.modeConfig.scene',
    '$.modeConfig.storyStyle',
    '$.phases[0].world',
    '$.phases[0].levels[0].type',
  ]) {
    assert.ok(badEnumPaths.includes(expected), `expected BAD_ENUM at ${expected}, got ${badEnumPaths.join(', ')}`);
  }
  assert.equal(result.errors.some((e) => e.code === 'UNSUPPORTED_IN_BUILD'), false);
});

test('UNSUPPORTED_IN_BUILD flags valid v1 features outside Phase 1a (never BAD_ENUM)', () => {
  const cases = [
    ['subject: both', (g) => { g.subject = 'both'; }],
    ['mode: story-mode', (g) => { g.mode = 'story-mode'; g.modeConfig = { scene: null, storyStyle: 'bedtime' }; }],
    ['mode: build-grow', (g) => { g.mode = 'build-grow'; g.modeConfig = { scene: 'garden', storyStyle: null }; }],
    ['world: tracks', (g) => { g.world = 'tracks'; g.phases[0].world = 'tracks'; }],
    ['world: space', (g) => { g.world = 'space'; g.phases[0].world = 'space'; }],
    ['level.type: sort', (g) => {
      g.phases[0].levels[0].type = 'sort';
      g.phases[0].levels[0].items = g.phases[0].levels[0].items.map((item, idx) => ({
        ...item,
        data: {
          bins: [{ id: 'b1', label: 'A' }, { id: 'b2', label: 'B' }],
          card: { id: `card-${idx}`, label: `C${idx}`, binId: 'b1' },
        },
      }));
    }],
    ['level.type: spell', (g) => {
      g.phases[0].levels[0].type = 'spell';
      g.phases[0].levels[0].items = g.phases[0].levels[0].items.map((item) => ({
        ...item,
        data: { targetWord: 'sun', tiles: ['s', 'u', 'n'] },
      }));
    }],
    ['generate on pick', (g) => {
      g.phases[0].levels[0].generate = { from: 1, to: 15, artKeys: ['egg'] };
    }],
    ['2 phases', (g) => {
      g.phases.push({
        id: 'phase-2',
        title: 'Phase Two',
        world: 'jungle',
        boss: makeBoss({ id: 'boss-p2', name: 'T-Rex Tim', introLine: "I'm T-Rex Tim!" }),
        levels: [{
          id: 'lvl-2',
          title: 'Second',
          type: 'pick',
          tip: 'Tip here.',
          lesson: makeLesson('Second'),
          items: makePickItems(15),
        }],
      });
    }],
    ['2 levels in phase', (g) => {
      g.phases[0].levels.push({
        id: 'lvl-2',
        title: 'Second',
        type: 'pick',
        tip: 'Tip here.',
        lesson: makeLesson('Second'),
        items: makePickItems(15),
      });
    }],
    ['miniBoss', (g) => {
      g.phases[0].levels[0].miniBoss = makeBoss({
        id: 'miniboss-1',
        name: 'Mini Rex',
        targetRight: 6,
        introLine: "I'm Mini Rex!",
      });
    }],
    ['shape object when shapesEnabled: false', (g) => {
      delete g.phases[0].levels[0].items[0].data.choices[0].artKey;
      g.phases[0].levels[0].items[0].data.choices[0].shape = { kind: 'triangle', rotation: 45 };
    }],
  ];

  for (const [label, mutate] of cases) {
    const game = makeValidPickGame();
    mutate(game);
    const result = checkGame(game, { capabilities: CAPABILITIES, catalog: CATALOG });
    assert.equal(result.ok, false, `${label} should fail in Phase 1a`);
    assert.ok(
      result.errors.some((e) => e.code === 'UNSUPPORTED_IN_BUILD'),
      `${label} should produce UNSUPPORTED_IN_BUILD, got ${codes(result.errors).join(', ')}`,
    );
    assert.equal(
      result.errors.some((e) => e.code === 'BAD_ENUM'),
      false,
      `${label} should NOT produce BAD_ENUM`,
    );
  }
});

test('shape object satisfies visual check when capabilities.shapesEnabled is true', () => {
  const game = makeValidPickGame();
  const choice = game.phases[0].levels[0].items[0].data.choices[0];
  delete choice.artKey;
  choice.shape = { kind: 'triangle', rotation: 90 };

  const okRes = checkGame(game, {
    capabilities: makeExpandedCapabilities(),
    catalog: CATALOG,
  });
  assert.equal(okRes.ok, true);
  assert.deepEqual(okRes.errors, []);

  choice.shape = { kind: 'dodecahedron' };
  const badShapeRes = checkGame(game, {
    capabilities: makeExpandedCapabilities(),
    catalog: CATALOG,
  });
  assert.equal(badShapeRes.ok, false);
  assert.ok(codes(badShapeRes.errors).includes('BAD_ENUM'));
});

test('MISSING_PICTURE blocks missing artKey without emoji, allows backup emoji, and allows printed-word choices', () => {
  // Unknown artKey with no backup emoji
  const missingArt = makeValidPickGame();
  missingArt.phases[0].levels[0].items[0].data.choices[0] = {
    id: 'c-bad',
    artKey: 'muddy-seal',
    label: 'Seal',
    isCorrect: true,
  };
  const r1 = checkGame(missingArt, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.ok(codes(r1.errors).includes('MISSING_PICTURE'));

  // Unknown artKey WITH backup emoji passes
  const backupEmoji = makeValidPickGame();
  backupEmoji.phases[0].levels[0].items[0].data.choices[0] = {
    id: 'c-emoji',
    artKey: 'muddy-seal',
    emoji: '🦭',
    label: 'Seal',
    isCorrect: true,
  };
  const r2 = checkGame(backupEmoji, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(r2.ok, true);

  // Printed-word choice (pictureOnly falsy, no artKey/emoji/shape, has label) passes
  const wordChoice = makeValidPickGame();
  wordChoice.phases[0].levels[0].items[0].data = {
    pictureOnly: false,
    choices: [
      { id: 'w1', label: 'cat', isCorrect: true },
      { id: 'w2', label: 'hat', isCorrect: false },
    ],
  };
  const r3 = checkGame(wordChoice, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(r3.ok, true);

  // pictureOnly: true with only label blocks with MISSING_PICTURE
  const picOnlyNoPic = makeValidPickGame();
  picOnlyNoPic.phases[0].levels[0].items[0].data = {
    pictureOnly: true,
    choices: [
      { id: 'p1', label: 'cat', isCorrect: true },
      { id: 'p2', label: 'hat', isCorrect: false },
    ],
  };
  const r4 = checkGame(picOnlyNoPic, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.ok(codes(r4.errors).includes('MISSING_PICTURE'));

  // count generate with unknown artKey blocks with MISSING_PICTURE
  const badGenArt = makeValidCountGenerateGame({ from: 1, to: 10, artKeys: ['egg', 'ghost-dino'] });
  const r5 = checkGame(badGenArt, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.ok(codes(r5.errors).includes('MISSING_PICTURE'));
});

test('DUPLICATE_ID catches duplicate phase, level, boss, item, and choice IDs', () => {
  const game = makeValidPickGame();
  const expanded = makeExpandedCapabilities();
  game.phases.push({
    id: 'phase-1',
    title: 'Dup Phase',
    boss: makeBoss({ id: 'boss-p1' }),
    levels: [{
      id: 'lvl-1',
      title: 'Dup Level',
      type: 'pick',
      tip: 'Tip.',
      lesson: makeLesson(),
      items: makePickItems(15),
    }],
  });
  game.phases[0].levels[0].items[1].id = 'q-1';
  game.phases[0].levels[0].items[2].data.choices[1].id = 'q-3-a';

  const result = checkGame(game, { capabilities: expanded, catalog: CATALOG });
  const dupPaths = result.errors.filter((e) => e.code === 'DUPLICATE_ID').map((e) => e.path);
  for (const expected of [
    '$.phases[1].id',
    '$.phases[1].boss.id',
    '$.phases[1].levels[0].id',
    '$.phases[0].levels[0].items[1].id',
    '$.phases[0].levels[0].items[2].data.choices[1].id',
  ]) {
    assert.ok(dupPaths.includes(expected), `expected DUPLICATE_ID at ${expected}, got ${dupPaths.join(', ')}`);
  }
});

test('DUPLICATE_CHOICES and WRONG_CHOICE_COUNT enforce choice integrity across level types', () => {
  const game = makeValidPickGame();
  const items = game.phases[0].levels[0].items;
  // Duplicate choice in pick (different casing/whitespace)
  items[0].data.choices[1] = { id: 'dup-c', artKey: 'moon', label: `  ${CATALOG.items[ALL_ART_KEYS[0]].label.toUpperCase()} `, isCorrect: false };
  // Only 1 choice
  items[1].data.choices = [items[1].data.choices[0]];
  // 4 choices
  items[2].data.choices.push({ id: 'extra-c', artKey: 'volcano', label: 'Volcano', isCorrect: false });
  // 0 correct
  items[3].data.choices[0].isCorrect = false;
  // 2 correct
  items[4].data.choices[1].isCorrect = true;

  const r1 = checkGame(game, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.ok(r1.errors.some((e) => e.code === 'DUPLICATE_CHOICES' && e.path.includes('items[0]')));
  assert.ok(r1.errors.some((e) => e.code === 'WRONG_CHOICE_COUNT' && e.path.includes('items[1]')));
  assert.ok(r1.errors.some((e) => e.code === 'WRONG_CHOICE_COUNT' && e.path.includes('items[2]')));
  assert.ok(r1.errors.some((e) => e.code === 'WRONG_CHOICE_COUNT' && e.path.includes('items[3]')));
  assert.ok(r1.errors.some((e) => e.code === 'WRONG_CHOICE_COUNT' && e.path.includes('items[4]')));

  // sort & order & missing checks
  const expanded = makeExpandedCapabilities();
  const sortGame = makeValidPickGame();
  sortGame.phases[0].levels[0].type = 'sort';
  sortGame.phases[0].levels[0].items = Array.from({ length: 15 }, (_, i) => ({
    id: `s-${i}`,
    speak: `Sort item ${i}`,
    hint: 'Check bin.',
    why: 'Matches bin.',
    data: {
      bins: i === 0 ? [{ id: 'b1', label: 'Only' }] : [{ id: 'b1', label: 'A' }, { id: 'b2', label: 'B' }],
      card: i === 1 ? { id: 'c1', label: 'Bad', binId: 'nope' } : { id: `c-${i}`, label: `Card ${i}`, binId: 'b1' },
    },
  }));
  const rSort = checkGame(sortGame, { capabilities: expanded, catalog: CATALOG });
  assert.ok(rSort.errors.some((e) => e.code === 'WRONG_CHOICE_COUNT' && e.path.includes('items[0]')));
  assert.ok(rSort.errors.some((e) => e.code === 'WRONG_CHOICE_COUNT' && e.path.includes('items[1]')));

  const orderGame = makeValidPickGame();
  orderGame.phases[0].levels[0].type = 'order';
  orderGame.phases[0].levels[0].items = Array.from({ length: 15 }, (_, i) => ({
    id: `o-${i}`,
    speak: `Order item ${i}`,
    hint: 'Start small.',
    why: 'Correct order.',
    data: {
      cards: i === 0
        ? [{ id: 'c1', label: '1', position: 0 }, { id: 'c2', label: '2', position: 1 }]
        : Array.from({ length: 3 }, (_, j) => ({ id: `c-${i}-${j}`, label: `${j + 1}`, position: j })),
    },
  }));
  const rOrder = checkGame(orderGame, { capabilities: expanded, catalog: CATALOG });
  assert.ok(rOrder.errors.some((e) => e.code === 'WRONG_CHOICE_COUNT' && e.path.includes('items[0]')));

  const countDupGame = makeValidCountGenerateGame();
  delete countDupGame.phases[0].levels[0].generate;
  countDupGame.phases[0].levels[0].items = Array.from({ length: 15 }, (_, i) => ({
    id: `cnt-${i}`,
    speak: `How many eggs in group ${i + 1}?`,
    hint: 'Count slowly.',
    why: 'Nice counting!',
    data: {
      artKey: 'egg',
      targetCount: (i % 5) + 1,
      layout: 'line',
      choices: i === 0 ? [1, 1, 2] : [(i % 5) + 1, ((i % 5) + 2)],
    },
  }));
  const rCount = checkGame(countDupGame, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.ok(rCount.errors.some((e) => e.code === 'DUPLICATE_CHOICES' && e.path.includes('items[0]')));
});

test('UNSAFE_CONTENT blocks HTML tags, URLs, scripts, and inline event handlers anywhere, allowing 3 < 5', () => {
  const game = makeValidPickGame();
  game.meta.parentNotes = 'Check <script>alert(1)</script>';
  game.voiceSlots.greeting.prompt = 'Click <img onerror=alert(1)>';
  game.phases[0].boss.introLine = 'Say <b>boo</b>!';
  game.phases[0].levels[0].lesson.watch.speak = 'Go to https://evil.example';
  game.phases[0].levels[0].items[0].speak = 'Try javascript:alert(1)';
  game.phases[0].levels[0].items[1].hint = 'Open data:text/html,hi';
  game.phases[0].levels[0].items[2].why = 'Bad onclick=steal()';
  game.phases[0].levels[0].items[3].data.choices[0].label = 'http://insecure.example';
  game.phases[0].levels[0].items[4].speak = 'Is 3 < 5 true?';

  const result = checkGame(game, { capabilities: CAPABILITIES, catalog: CATALOG });
  const unsafePaths = result.errors.filter((e) => e.code === 'UNSAFE_CONTENT').map((e) => e.path);
  for (const expected of [
    '$.meta.parentNotes',
    '$.voiceSlots.greeting.prompt',
    '$.phases[0].boss.introLine',
    '$.phases[0].levels[0].lesson.watch.speak',
    '$.phases[0].levels[0].items[0].speak',
    '$.phases[0].levels[0].items[1].hint',
    '$.phases[0].levels[0].items[2].why',
    '$.phases[0].levels[0].items[3].data.choices[0].label',
  ]) {
    assert.ok(unsafePaths.includes(expected), `expected UNSAFE_CONTENT at ${expected}, got ${unsafePaths.join(', ')}`);
  }
  assert.equal(unsafePaths.includes('$.phases[0].levels[0].items[4].speak'), false);
});

test('BAD_MATH catches wrong/missing mathCheck, text mismatch, and invalid count targets or generate bounds', () => {
  const game = makeValidPickGame();
  const items = game.phases[0].levels[0].items;

  // Wrong mathCheck answer
  items[0].speak = 'What is 3 + 1?';
  items[0].data = {
    choices: [{ id: 'm1', label: '5', isCorrect: true }, { id: 'm2', label: '4', isCorrect: false }],
    mathCheck: { op: '+', a: 3, b: 1, answer: 5 },
  };
  // Missing mathCheck when arithmetic expression appears in speak (unicode minus too)
  items[1].speak = 'What is 5 − 2?';
  items[1].data = {
    choices: [{ id: 'm3', label: '3', isCorrect: true }, { id: 'm4', label: '2', isCorrect: false }],
  };
  // Operand mismatch between promptDisplay and mathCheck
  items[2].speak = 'Solve this sum!';
  items[2].data = {
    promptDisplay: '2 + 2',
    choices: [{ id: 'm5', label: '4', isCorrect: true }, { id: 'm6', label: '5', isCorrect: false }],
    mathCheck: { op: '+', a: 3, b: 1, answer: 4 },
  };
  // mathCheck answer doesn't match numeric right choice
  items[3].speak = 'What is 2 + 3?';
  items[3].data = {
    choices: [{ id: 'm7', label: '6', isCorrect: true }, { id: 'm8', label: '5', isCorrect: false }],
    mathCheck: { op: '+', a: 2, b: 3, answer: 5 },
  };
  // Valid mathCheck passes
  items[4].speak = 'What is 4 - 1?';
  items[4].data = {
    choices: [{ id: 'm9', label: '3', isCorrect: true }, { id: 'm10', label: '2', isCorrect: false }],
    mathCheck: { op: '-', a: 4, b: 1, answer: 3 },
  };

  const r1 = checkGame(game, { capabilities: CAPABILITIES, catalog: CATALOG });
  const badMathPaths = r1.errors.filter((e) => e.code === 'BAD_MATH').map((e) => e.path);
  assert.ok(badMathPaths.some((p) => p.includes('items[0]')));
  assert.ok(badMathPaths.some((p) => p.includes('items[1]')));
  assert.ok(badMathPaths.some((p) => p.includes('items[2]')));
  assert.ok(badMathPaths.some((p) => p.includes('items[3]')));
  assert.equal(badMathPaths.some((p) => p.includes('items[4]')), false);

  // Explicit count bad targetCount & missing target from choices
  const countGame = makeValidCountGenerateGame();
  delete countGame.phases[0].levels[0].generate;
  countGame.phases[0].levels[0].items = Array.from({ length: 15 }, (_, i) => ({
    id: `c-${i}`,
    speak: `Count set ${i + 1}`,
    hint: 'Count slowly.',
    why: 'Good job!',
    data: {
      artKey: 'egg',
      targetCount: i === 0 ? 0 : i === 1 ? 21 : i === 2 ? 4 : (i % 5) + 1,
      layout: 'line',
      choices: i === 2 ? [1, 2, 3] : [1, 2, 3, 4, 5].includes((i % 5) + 1) ? [(i % 5) + 1, (i % 5) + 2] : [1, 2],
    },
  }));
  const r2 = checkGame(countGame, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.ok(r2.errors.some((e) => e.code === 'BAD_MATH' && e.path.includes('items[0]')));
  assert.ok(r2.errors.some((e) => e.code === 'BAD_MATH' && e.path.includes('items[1]')));
  assert.ok(r2.errors.some((e) => e.code === 'BAD_MATH' && e.path.includes('items[2]')));

  // Invalid generate bounds
  for (const badBounds of [{ from: 0, to: 15 }, { from: 1, to: 21 }, { from: 10, to: 5 }]) {
    const g = makeValidCountGenerateGame({ ...badBounds, artKeys: ['egg', 'leaf'] });
    const r = checkGame(g, { capabilities: CAPABILITIES, catalog: CATALOG });
    assert.ok(codes(r.errors).includes('BAD_MATH'), `expected BAD_MATH for ${JSON.stringify(badBounds)}`);
  }
});

test('TOO_FEW_ITEMS refuses 14 unique, accepts 15, detects reordered-choice duplicates, undersized generate, and bad boss targetRight', () => {
  // 14 unique refused
  const fourteen = makeValidPickGame();
  fourteen.phases[0].levels[0].items = makePickItems(14);
  const r14 = checkGame(fourteen, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.ok(codes(r14.errors).includes('TOO_FEW_ITEMS'));
  assert.match(r14.errors.find((e) => e.code === 'TOO_FEW_ITEMS').message, /\b14\b/);

  // 15 unique accepted
  const fifteen = makeValidPickGame();
  const r15 = checkGame(fifteen, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(r15.ok, true);

  // 15 total with 2 reordered-choice duplicates => 13 unique => refused mentioning 13
  const withDups = makeValidPickGame();
  const base0 = withDups.phases[0].levels[0].items[0];
  withDups.phases[0].levels[0].items[13] = {
    ...structuredClone(base0),
    id: 'dup-reordered-1',
    speak: `  ${base0.speak.toUpperCase()}  `,
    data: {
      ...structuredClone(base0.data),
      choices: [...base0.data.choices].reverse().map((c, idx) => ({ ...c, id: `dr1-${idx}` })),
    },
  };
  const base1 = withDups.phases[0].levels[0].items[1];
  withDups.phases[0].levels[0].items[14] = {
    ...structuredClone(base1),
    id: 'dup-reordered-2',
    data: {
      ...structuredClone(base1.data),
      choices: [base1.data.choices[2], base1.data.choices[0], base1.data.choices[1]].map((c, idx) => ({ ...c, id: `dr2-${idx}` })),
    },
  };
  const rDup = checkGame(withDups, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.ok(codes(rDup.errors).includes('TOO_FEW_ITEMS'));
  assert.match(rDup.errors.find((e) => e.code === 'TOO_FEW_ITEMS').message, /\b13\b/);

  // Same speak & right answer with DIFFERENT distractor counts as unique
  const diffDistractors = makeValidPickGame();
  const orig = diffDistractors.phases[0].levels[0].items[0];
  diffDistractors.phases[0].levels[0].items[14] = {
    ...structuredClone(orig),
    id: 'diff-dist',
    data: {
      pictureOnly: true,
      choices: [
        { id: 'dd-0', artKey: orig.data.choices[0].artKey, label: orig.data.choices[0].label, isCorrect: true },
        { id: 'dd-1', artKey: 'volcano', label: 'Volcano', isCorrect: false },
        { id: 'dd-2', artKey: 'truck', label: 'Truck', isCorrect: false },
      ],
    },
  };
  const rDiff = checkGame(diffDistractors, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(rDiff.ok, true);

  // Undersized generate (5 * 2 = 10)
  const smallGen = makeValidCountGenerateGame({ from: 1, to: 5, artKeys: ['apple', 'egg'] });
  const rSmallGen = checkGame(smallGen, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.ok(codes(rSmallGen.errors).includes('TOO_FEW_ITEMS'));
  assert.match(rSmallGen.errors.find((e) => e.code === 'TOO_FEW_ITEMS').message, /\b10\b/);

  // Duplicate artKeys don't inflate count (5 * 2 = 10)
  const dupArtGen = makeValidCountGenerateGame({ from: 1, to: 5, artKeys: ['apple', 'apple', 'egg'] });
  const rDupArtGen = checkGame(dupArtGen, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.ok(codes(rDupArtGen.errors).includes('TOO_FEW_ITEMS'));

  // Invalid boss targetRight
  for (const badTarget of [0, -2, 21, 5.5, '10', undefined]) {
    const g = makeValidPickGame();
    g.phases[0].boss.targetRight = badTarget;
    const r = checkGame(g, { capabilities: CAPABILITIES, catalog: CATALOG });
    assert.ok(
      r.errors.some((e) => e.code === 'TOO_FEW_ITEMS' && e.path === '$.phases[0].boss.targetRight'),
      `expected TOO_FEW_ITEMS for targetRight=${String(badTarget)}`,
    );
  }
});

test('warnings keep ok: true for POSSIBLE_SPOILER, BOSS_NAME_MISMATCH, and MISSING_TIP', () => {
  const game = makeValidPickGame();
  const level = game.phases[0].levels[0];
  delete level.tip;

  // Item 0: speak reveals answer "sun" without answerSpoken -> warn
  level.items[0].speak = 'Tap the sun picture!';
  level.items[0].data.choices = [
    { id: 'sp0', artKey: 'sun', label: 'Sun', isCorrect: true },
    { id: 'sp1', artKey: 'moon', label: 'Moon', isCorrect: false },
  ];
  // Item 1: speak uses [sound:s] -> stripped -> NO spoiler warning
  level.items[1].speak = 'Which picture starts with [sound:s]?';
  level.items[1].data = {
    pictureOnly: false,
    choices: [
      { id: 'sp2', label: 's', isCorrect: true },
      { id: 'sp3', label: 'm', isCorrect: false },
    ],
  };
  // Item 2: answerSpoken: true skips speak warning, BUT hint STILL warns!
  level.items[2].answerSpoken = true;
  level.items[2].speak = 'Tap the word cat!';
  level.items[2].hint = 'Look for the word cat right there.';
  level.items[2].data.choices = [
    { id: 'sp4', artKey: 'cat', label: 'Cat', isCorrect: true },
    { id: 'sp5', artKey: 'hat', label: 'Hat', isCorrect: false },
  ];

  // Boss self-intro mismatch
  game.phases[0].boss.introLine = "I'm Captain Chompy! Ready?";
  game.phases[0].boss.kindLossLine = "I'm hiding behind the fern—I'm ready next time!";

  const result = checkGame(game, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(result.ok, true);
  assert.deepEqual(result.errors, []);

  assert.ok(result.warnings.some((w) => w.code === 'MISSING_TIP'));
  assert.ok(result.warnings.some((w) => w.code === 'POSSIBLE_SPOILER' && w.path === '$.phases[0].levels[0].items[0].speak'));
  assert.equal(result.warnings.some((w) => w.code === 'POSSIBLE_SPOILER' && w.path.includes('items[1]')), false);
  assert.equal(result.warnings.some((w) => w.code === 'POSSIBLE_SPOILER' && w.path === '$.phases[0].levels[0].items[2].speak'), false);
  assert.ok(result.warnings.some((w) => w.code === 'POSSIBLE_SPOILER' && w.path === '$.phases[0].levels[0].items[2].hint'));
  assert.ok(result.warnings.some((w) => w.code === 'BOSS_NAME_MISMATCH' && w.path === '$.phases[0].boss.introLine'));
  assert.equal(result.warnings.some((w) => w.code === 'BOSS_NAME_MISMATCH' && w.path === '$.phases[0].boss.kindLossLine'), false);
});

test('POSSIBLE_SPOILER exempts spell speak (but still warns on spell hint) and BOSS_NAME_MISMATCH catches another boss name', () => {
  const game = makeValidPickGame();
  game.phases[0].levels[0].type = 'spell';
  game.phases[0].levels[0].items = Array.from({ length: 15 }, (_, i) => ({
    id: `sp-${i}`,
    speak: `Spell the word ${i === 0 ? 'sun' : `word${i}`}`,
    hint: i === 0 ? 'The word is sun!' : 'Sound out each letter.',
    why: 'Great spelling!',
    data: { targetWord: i === 0 ? 'sun' : `word${i}`, tiles: ['s', 'u', 'n'] },
  }));
  game.phases[0].levels[0].miniBoss = makeBoss({
    id: 'mini-1',
    name: 'Silly Raptor',
    targetRight: 6,
    introLine: 'Wait till Professor Wobble-Rex hears about this!',
  });

  const result = checkGame(game, { capabilities: makeExpandedCapabilities(), catalog: CATALOG });
  assert.equal(result.ok, true);
  assert.equal(result.warnings.some((w) => w.code === 'POSSIBLE_SPOILER' && w.path.includes('items[0].speak')), false);
  assert.ok(result.warnings.some((w) => w.code === 'POSSIBLE_SPOILER' && w.path === '$.phases[0].levels[0].items[0].hint'));
  assert.ok(result.warnings.some((w) => w.code === 'BOSS_NAME_MISMATCH' && w.path === '$.phases[0].levels[0].miniBoss.introLine'));
});

test('formatFixMessage formats blocking errors and optional warnings into one plain-English copyable prompt', () => {
  const msg = formatFixMessage(
    [
      { code: 'BAD_MATH', path: '$.phases[0].levels[0].items[0].data.mathCheck', message: '3 + 1 is 4, not 5.' },
      { code: 'MISSING_PICTURE', path: '$.phases[0].levels[0].items[1].data.choices[0]', message: 'Picture missing.' },
    ],
    [
      { code: 'MISSING_TIP', path: '$.phases[0].levels[0].tip', message: 'Missing parent tip.' },
    ],
  );
  assert.equal(typeof msg, 'string');
  assert.ok(msg.includes('BAD_MATH'));
  assert.ok(msg.includes('$.phases[0].levels[0].items[0].data.mathCheck'));
  assert.ok(msg.includes('3 + 1 is 4, not 5.'));
  assert.ok(msg.includes('MISSING_PICTURE'));
  assert.ok(msg.includes('MISSING_TIP'));
  assert.match(msg, /no `walkthrough`|no walkthrough/i);
  assert.match(msg, /JSON/i);
});

test('computeContentHash is deterministic across key ordering and changes on any text edit', () => {
  const a = {
    schemaVersion: 1,
    title: 'Dino Sound Rescue',
    meta: { z: 1, a: [{ y: '🦖', x: 'sun' }] },
  };
  const b = {
    meta: { a: [{ x: 'sun', y: '🦖' }], z: 1 },
    title: 'Dino Sound Rescue',
    schemaVersion: 1,
  };
  const c = {
    ...b,
    title: 'Dino Sound Rescue!',
  };

  const hashA = computeContentHash(a);
  const hashB = computeContentHash(b);
  const hashC = computeContentHash(c);

  assert.match(hashA, /^[0-9a-f]{16}$/);
  assert.equal(hashA, hashB);
  assert.notEqual(hashA, hashC);
});

test('checkGame strips walkthrough recursively from game, phase, lesson, and choice/bin/card objects', () => {
  const game = makeValidPickGame();
  game.walkthrough = 'top-level walkthrough';
  game.phases[0].walkthrough = 'phase walkthrough';
  game.phases[0].levels[0].lesson.walkthrough = 'lesson walkthrough';
  game.phases[0].levels[0].items[0].data.choices[0].walkthrough = 'choice walkthrough';

  const sortGame = makeValidPickGame();
  sortGame.phases[0].levels[0].type = 'sort';
  sortGame.phases[0].levels[0].items = Array.from({ length: 15 }, (_, i) => ({
    id: `sw-${i}`,
    speak: `Sort walkthrough ${i}`,
    hint: 'Look closely.',
    why: 'Matches bin.',
    data: {
      bins: [
        { id: 'b1', label: 'A', walkthrough: 'bin walkthrough' },
        { id: 'b2', label: 'B' },
      ],
      card: { id: `swc-${i}`, label: `Card ${i}`, binId: 'b1', walkthrough: 'card walkthrough' },
    },
  }));

  const pickRes = checkGame(game, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(pickRes.ok, true);
  assert.equal('walkthrough' in pickRes.game, false);
  assert.equal('walkthrough' in pickRes.game.phases[0], false);
  assert.equal('walkthrough' in pickRes.game.phases[0].levels[0].lesson, false);
  assert.equal('walkthrough' in pickRes.game.phases[0].levels[0].items[0].data.choices[0], false);
  assert.equal(game.walkthrough, 'top-level walkthrough');

  const sortRes = checkGame(sortGame, { capabilities: makeExpandedCapabilities(), catalog: CATALOG });
  assert.equal(sortRes.ok, true);
  assert.equal('walkthrough' in sortRes.game.phases[0].levels[0].items[0].data.bins[0], false);
  assert.equal('walkthrough' in sortRes.game.phases[0].levels[0].items[0].data.card, false);
});

test('sort and order validate artKey and shape even when bin or card counts are invalid', () => {
  const expanded = makeExpandedCapabilities({ shapesEnabled: false });

  const sortGame = makeValidPickGame();
  sortGame.phases[0].levels[0].type = 'sort';
  sortGame.phases[0].levels[0].items = Array.from({ length: 15 }, (_, i) => ({
    id: `sv-${i}`,
    speak: `Sort visual ${i}`,
    hint: 'Check bin.',
    why: 'Matches bin.',
    data: i === 0
      ? {
          bins: [{ id: 'b1', artKey: 'missing-bin-art', label: 'Bad Bin' }],
          card: { id: 'bad-card', shape: { kind: 'triangle' }, binId: 'nope' },
        }
      : {
          bins: [{ id: 'b1', label: 'A' }, { id: 'b2', label: 'B' }],
          card: { id: `sc-${i}`, label: `Card ${i}`, binId: 'b1' },
        },
  }));

  const rSort = checkGame(sortGame, { capabilities: expanded, catalog: CATALOG });
  assert.ok(rSort.errors.some((e) => e.code === 'WRONG_CHOICE_COUNT' && e.path === '$.phases[0].levels[0].items[0].data.bins'));
  assert.ok(rSort.errors.some((e) => e.code === 'MISSING_PICTURE' && e.path === '$.phases[0].levels[0].items[0].data.bins[0]'));
  assert.ok(rSort.errors.some((e) => e.code === 'WRONG_CHOICE_COUNT' && e.path === '$.phases[0].levels[0].items[0].data.card'));
  assert.ok(rSort.errors.some((e) => e.code === 'UNSUPPORTED_IN_BUILD' && e.path === '$.phases[0].levels[0].items[0].data.card.shape'));

  const orderGame = makeValidPickGame();
  orderGame.phases[0].levels[0].type = 'order';
  orderGame.phases[0].levels[0].items = Array.from({ length: 15 }, (_, i) => ({
    id: `ov-${i}`,
    speak: `Order visual ${i}`,
    hint: 'Start small.',
    why: 'Correct order.',
    data: {
      cards: i === 0
        ? [
            { id: 'oc-1', artKey: 'missing-order-art', label: '1', position: 0 },
            { id: 'oc-2', shape: { kind: 'circle' }, label: '2', position: 1 },
          ]
        : Array.from({ length: 3 }, (_, j) => ({ id: `oc-${i}-${j}`, label: `${j + 1}`, position: j })),
    },
  }));

  const rOrder = checkGame(orderGame, { capabilities: expanded, catalog: CATALOG });
  assert.ok(rOrder.errors.some((e) => e.code === 'WRONG_CHOICE_COUNT' && e.path === '$.phases[0].levels[0].items[0].data.cards'));
  assert.ok(rOrder.errors.some((e) => e.code === 'MISSING_PICTURE' && e.path === '$.phases[0].levels[0].items[0].data.cards[0]'));
  assert.ok(rOrder.errors.some((e) => e.code === 'UNSUPPORTED_IN_BUILD' && e.path === '$.phases[0].levels[0].items[0].data.cards[1].shape'));
});

test('invalid shape.kind is blocked without fallthrough when shapesEnabled is true even with label, artKey, or emoji', () => {
  const game = makeValidPickGame();
  game.phases[0].levels[0].items[0].data = {
    pictureOnly: false,
    choices: [
      { id: 'sh-1', label: 'Triangle', artKey: 'sun', emoji: '🔺', shape: { kind: 'starburst' }, isCorrect: true },
      { id: 'sh-2', label: 'Square', isCorrect: false },
    ],
  };

  const res = checkGame(game, { capabilities: makeExpandedCapabilities({ shapesEnabled: true }), catalog: CATALOG });
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.code === 'BAD_ENUM' && e.path === '$.phases[0].levels[0].items[0].data.choices[0].shape.kind'));
});

test('missing validates sequence presence, single null gap, step/skipBy, and answer matching', () => {
  const expanded = makeExpandedCapabilities();
  const makeMissingGame = (overrides) => {
    const g = makeValidPickGame();
    g.phases[0].levels[0].type = 'missing';
    g.phases[0].levels[0].items = Array.from({ length: 15 }, (_, i) => ({
      id: `ms-${i}`,
      speak: `Find the missing number in row ${i + 1}.`,
      hint: 'Count forward along the row.',
      why: 'It keeps the pattern going!',
      data: i === 0 && overrides
        ? overrides
        : { sequence: [i + 1, i + 2, null, i + 4], answer: i + 3, choices: [i + 2, i + 3, i + 4] },
    }));
    return g;
  };

  // Valid constant step
  assert.equal(checkGame(makeMissingGame({ sequence: [1, 2, null, 4], answer: 3, choices: [2, 3, 4] }), { capabilities: expanded, catalog: CATALOG }).ok, true);
  // Valid skipBy
  assert.equal(checkGame(makeMissingGame({ sequence: [2, 4, null, 8], answer: 6, skipBy: 2, choices: [5, 6, 7] }), { capabilities: expanded, catalog: CATALOG }).ok, true);

  // Invalid cases
  const invalidCases = [
    ['missing sequence', { answer: 3, choices: [2, 3, 4] }],
    ['0 null gaps', { sequence: [1, 2, 3, 4], answer: 3, choices: [2, 3, 4] }],
    ['2 null gaps', { sequence: [1, null, null, 4], answer: 3, choices: [2, 3, 4] }],
    ['constant-step mismatch', { sequence: [1, 2, null, 4], answer: 5, choices: [2, 4, 5] }],
    ['inconsistent sequence', { sequence: [1, 3, null, 4], answer: 5, choices: [4, 5, 6] }],
    ['skipBy mismatch', { sequence: [2, 4, null, 8], answer: 5, skipBy: 2, choices: [4, 5, 6] }],
    ['skipBy inconsistent with sequence', { sequence: [2, 4, null, 8], answer: 6, skipBy: 3, choices: [5, 6, 7] }],
    ['non-integer choices', { sequence: [1, 2, null, 4], answer: 3, choices: [2, 3, '4'] }],
  ];

  for (const [label, data] of invalidCases) {
    const res = checkGame(makeMissingGame(data), { capabilities: expanded, catalog: CATALOG });
    assert.equal(res.ok, false, `expected failure for ${label}`);
    assert.ok(codes(res.errors).includes('BAD_MATH'), `expected BAD_MATH for ${label}, got ${codes(res.errors).join(', ')}`);
  }
});

test('give and missing generate blocks validate bounds, artKeys, and minItemsPerLevel when enabled', () => {
  const expanded = makeExpandedCapabilities();

  const makeGenGame = (type, generate) => {
    const g = makeValidPickGame();
    const level = g.phases[0].levels[0];
    level.type = type;
    delete level.items;
    level.generate = generate;
    return g;
  };

  // Undersized give
  const rGiveSmall = checkGame(makeGenGame('give', { from: 1, to: 5, artKeys: ['apple', 'egg'] }), { capabilities: expanded, catalog: CATALOG });
  assert.ok(codes(rGiveSmall.errors).includes('TOO_FEW_ITEMS'));

  // Missing artKeys on give
  const rGiveNoArt = checkGame(makeGenGame('give', { from: 1, to: 15, artKeys: [] }), { capabilities: expanded, catalog: CATALOG });
  assert.ok(codes(rGiveNoArt.errors).includes('MISSING_REQUIRED'));

  // Bad bounds on give
  const rGiveBadBounds = checkGame(makeGenGame('give', { from: 0, to: 21, artKeys: ['egg'] }), { capabilities: expanded, catalog: CATALOG });
  assert.ok(codes(rGiveBadBounds.errors).includes('BAD_MATH'));

  // Valid give
  const rGiveOk = checkGame(makeGenGame('give', { from: 1, to: 8, artKeys: ['egg', 'leaf'] }), { capabilities: expanded, catalog: CATALOG });
  assert.equal(rGiveOk.ok, true);

  // Undersized missing
  const rMissingSmall = checkGame(makeGenGame('missing', { from: 1, to: 10 }), { capabilities: expanded, catalog: CATALOG });
  assert.ok(codes(rMissingSmall.errors).includes('TOO_FEW_ITEMS'));

  // Bad bounds on missing
  const rMissingBadBounds = checkGame(makeGenGame('missing', { from: 10, to: 5 }), { capabilities: expanded, catalog: CATALOG });
  assert.ok(codes(rMissingBadBounds.errors).includes('BAD_MATH'));

  // Valid missing
  const rMissingOk = checkGame(makeGenGame('missing', { from: 1, to: 16 }), { capabilities: expanded, catalog: CATALOG });
  assert.equal(rMissingOk.ok, true);
});

test('checkGame hoists top-level item.promptDisplay on items and lesson steps without mutating input', () => {
  const game = makeValidPickGame();
  const level = game.phases[0].levels[0];
  level.items[0].promptDisplay = 'cat';
  level.lesson.watch.item = {
    id: 'lesson-watch',
    speak: 'Read the word!',
    promptDisplay: 'sun',
    data: {
      pictureOnly: true,
      choices: [
        { id: 'w1', artKey: 'sun', label: 'Sun', isCorrect: true },
        { id: 'w2', artKey: 'mug', label: 'Mug', isCorrect: false },
      ],
    },
  };
  level.lesson.together.item = {
    id: 'lesson-together',
    speak: 'Read together!',
    promptDisplay: 'map',
    data: {
      pictureOnly: true,
      choices: [
        { id: 't1', artKey: 'map', label: 'Map', isCorrect: true },
        { id: 't2', artKey: 'mop', label: 'Mop', isCorrect: false },
      ],
    },
  };
  level.lesson.yourTurn.item = {
    id: 'lesson-turn',
    speak: 'Your turn!',
    promptDisplay: 'fox',
    data: {
      pictureOnly: true,
      choices: [
        { id: 'y1', artKey: 'fox', label: 'Fox', isCorrect: true },
        { id: 'y2', artKey: 'fan', label: 'Fan', isCorrect: false },
      ],
    },
  };

  const result = checkGame(game, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(result.ok, true);
  assert.deepEqual(result.errors, []);

  const cleanedLevel = result.game.phases[0].levels[0];
  assert.equal(cleanedLevel.items[0].data.promptDisplay, 'cat');
  assert.equal('promptDisplay' in cleanedLevel.items[0], false);
  assert.equal(cleanedLevel.lesson.watch.item.data.promptDisplay, 'sun');
  assert.equal('promptDisplay' in cleanedLevel.lesson.watch.item, false);
  assert.equal(cleanedLevel.lesson.together.item.data.promptDisplay, 'map');
  assert.equal('promptDisplay' in cleanedLevel.lesson.together.item, false);
  assert.equal(cleanedLevel.lesson.yourTurn.item.data.promptDisplay, 'fox');
  assert.equal('promptDisplay' in cleanedLevel.lesson.yourTurn.item, false);

  // Original caller object untouched
  assert.equal(level.items[0].promptDisplay, 'cat');
  assert.equal('promptDisplay' in level.items[0].data, false);
  assert.equal(level.lesson.watch.item.promptDisplay, 'sun');
  assert.equal('promptDisplay' in level.lesson.watch.item.data, false);
});

test('checkGame preserves non-empty data.promptDisplay and replaces blank values when hoisting stray top-level key', () => {
  const game = makeValidPickGame();
  const items = game.phases[0].levels[0].items;
  items[0].promptDisplay = 'bat';
  items[0].data.promptDisplay = 'cat';

  items[1].promptDisplay = 'dog';
  items[1].data.promptDisplay = '   ';

  items[2].promptDisplay = 'pig';
  items[2].data.promptDisplay = null;

  const result = checkGame(game, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(result.ok, true);
  const cleanedItems = result.game.phases[0].levels[0].items;
  assert.equal(cleanedItems[0].data.promptDisplay, 'cat');
  assert.equal('promptDisplay' in cleanedItems[0], false);
  assert.equal(cleanedItems[1].data.promptDisplay, 'dog');
  assert.equal('promptDisplay' in cleanedItems[1], false);
  assert.equal(cleanedItems[2].data.promptDisplay, 'pig');
  assert.equal('promptDisplay' in cleanedItems[2], false);
});

test('hoisted arithmetic promptDisplay still requires mathCheck and stray unsafe top-level promptDisplay still emits UNSAFE_CONTENT', () => {
  const game = makeValidPickGame();
  const items = game.phases[0].levels[0].items;
  items[0].speak = 'Pick the right number!';
  items[0].promptDisplay = '2 + 1';
  items[0].data = {
    choices: [
      { id: 'hm1', label: '3', isCorrect: true },
      { id: 'hm2', label: '4', isCorrect: false },
    ],
  };

  items[1].promptDisplay = '<script>alert(1)</script>';
  items[1].data.promptDisplay = 'safe';

  const result = checkGame(game, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(result.ok, false);
  assert.ok(
    result.errors.some(
      (e) => e.code === 'BAD_MATH' && e.path === '$.phases[0].levels[0].items[0].data.mathCheck',
    ),
  );
  assert.ok(
    result.errors.some(
      (e) => e.code === 'UNSAFE_CONTENT' && e.path === '$.phases[0].levels[0].items[1].promptDisplay',
    ),
  );
});

test('pick item signatures include data.promptDisplay so distinct sums stay unique while reordered matching items collide', () => {
  // 15 items: items 0..12 are base pick items; items 13 and 14 share generic speak, answer, and choices but differ in promptDisplay
  const distinctGame = makeValidPickGame();
  const distinctItems = distinctGame.phases[0].levels[0].items;
  distinctItems[13] = {
    id: 'sum-a',
    speak: 'Solve this sum!',
    hint: 'Count on from the first number.',
    why: '2 plus 2 makes 4!',
    data: {
      promptDisplay: '2 + 2',
      mathCheck: { op: '+', a: 2, b: 2, answer: 4 },
      choices: [
        { id: 'sa1', label: '3', isCorrect: false },
        { id: 'sa2', label: '4', isCorrect: true },
        { id: 'sa3', label: '5', isCorrect: false },
      ],
    },
  };
  distinctItems[14] = {
    id: 'sum-b',
    speak: 'Solve this sum!',
    hint: 'Count on from the first number.',
    why: '3 plus 1 makes 4!',
    data: {
      promptDisplay: '3 + 1',
      mathCheck: { op: '+', a: 3, b: 1, answer: 4 },
      choices: [
        { id: 'sb1', label: '3', isCorrect: false },
        { id: 'sb2', label: '4', isCorrect: true },
        { id: 'sb3', label: '5', isCorrect: false },
      ],
    },
  };

  const distinctResult = checkGame(distinctGame, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(distinctResult.ok, true);
  assert.deepEqual(distinctResult.errors, []);

  // Matching promptDisplay (ignoring case/whitespace) with reordered choices collapses to 14 unique -> TOO_FEW_ITEMS
  const dupGame = structuredClone(distinctGame);
  dupGame.phases[0].levels[0].items[14] = {
    id: 'sum-a-dup',
    speak: '  SOLVE THIS SUM!  ',
    hint: 'Count on from the first number.',
    why: '2 plus 2 makes 4!',
    data: {
      promptDisplay: '  2 + 2 ',
      mathCheck: { op: '+', a: 2, b: 2, answer: 4 },
      choices: [
        { id: 'sd3', label: '5', isCorrect: false },
        { id: 'sd2', label: '4', isCorrect: true },
        { id: 'sd1', label: '3', isCorrect: false },
      ],
    },
  };

  const dupResult = checkGame(dupGame, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(dupResult.ok, false);
  const tooFew = dupResult.errors.find((e) => e.code === 'TOO_FEW_ITEMS');
  assert.ok(tooFew, 'expected TOO_FEW_ITEMS when matching promptDisplay collides');
  assert.match(tooFew.message, /\b14\b/);
});

test('Checker blocks broken lesson items (#3): missing item on together/yourTurn, no right answer, missing picture, bad count', () => {
  // Missing together.item
  const gNoTogether = makeValidPickGame();
  delete gNoTogether.phases[0].levels[0].lesson.together.item;
  const r1 = checkGame(gNoTogether, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(r1.ok, false);
  assert.ok(
    r1.errors.some((e) => e.code === 'MISSING_REQUIRED' && e.path.includes('lesson.together.item')),
    `expected MISSING_REQUIRED on lesson.together.item, got ${JSON.stringify(r1.errors)}`,
  );

  // Missing yourTurn.item
  const gNoTurn = makeValidPickGame();
  delete gNoTurn.phases[0].levels[0].lesson.yourTurn.item;
  const rTurn = checkGame(gNoTurn, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(rTurn.ok, false);
  assert.ok(
    rTurn.errors.some((e) => e.code === 'MISSING_REQUIRED' && e.path.includes('lesson.yourTurn.item')),
  );

  // Together item with no right answer
  const gNoRight = makeValidPickGame();
  gNoRight.phases[0].levels[0].lesson.together.item.data.choices.forEach((c) => {
    c.isCorrect = false;
  });
  const r2 = checkGame(gNoRight, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(r2.ok, false);
  assert.ok(
    r2.errors.some((e) => e.code === 'WRONG_CHOICE_COUNT' && e.path.includes('lesson.together.item')),
  );

  // Lesson picture not in catalog and no emoji
  const gBadPic = makeValidPickGame();
  gBadPic.phases[0].levels[0].lesson.watch.item.data.choices[0].artKey = 'nonexistent-picture';
  delete gBadPic.phases[0].levels[0].lesson.watch.item.data.choices[0].emoji;
  const r3 = checkGame(gBadPic, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(r3.ok, false);
  assert.ok(
    r3.errors.some((e) => e.code === 'MISSING_PICTURE' && e.path.includes('lesson.watch.item')),
  );

  // Count lesson with invalid targetCount not in choices
  const gBadCount = makeValidCountGenerateGame();
  gBadCount.phases[0].levels[0].lesson.together.item.data.targetCount = 9;
  const r4 = checkGame(gBadCount, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(r4.ok, false);
  assert.ok(
    r4.errors.some((e) => e.code === 'BAD_MATH' && e.path.includes('lesson.together.item')),
  );

  // Both sample fixtures still pass cleanly
  const sampleReading = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'test', 'fixtures', 'sample-jungle-reading.json'), 'utf8'),
  );
  const sampleMath = JSON.parse(
    fs.readFileSync(path.join(ROOT_DIR, 'test', 'fixtures', 'sample-jungle-math-count.json'), 'utf8'),
  );
  assert.equal(checkGame(sampleReading, { capabilities: CAPABILITIES, catalog: CATALOG }).ok, true);
  assert.equal(checkGame(sampleMath, { capabilities: CAPABILITIES, catalog: CATALOG }).ok, true);
});

test('Checker blocks unsupported [sound:...] tags outside single letters a-z (#4)', () => {
  const gSh = makeValidPickGame();
  gSh.phases[0].levels[0].items[0].speak = 'Ship starts with [sound:sh]!';
  const rSh = checkGame(gSh, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(rSh.ok, false);
  assert.ok(
    rSh.errors.some(
      (e) =>
        e.code === 'UNSUPPORTED_IN_BUILD' &&
        e.path.includes('items[0].speak') &&
        /single letter/i.test(e.message),
    ),
    `expected unsupported sound tag error for [sound:sh], got ${JSON.stringify(rSh.errors)}`,
  );

  const gIgh = makeValidPickGame();
  gIgh.phases[0].levels[0].lesson.watch.speak = 'Listen to [sound:igh].';
  const rIgh = checkGame(gIgh, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(rIgh.ok, false);
  assert.ok(
    rIgh.errors.some((e) => e.code === 'UNSUPPORTED_IN_BUILD' && e.path.includes('lesson.watch.speak')),
  );

  // Single letter [sound:s] passes
  const gOk = makeValidPickGame();
  gOk.phases[0].levels[0].items[0].speak = 'Which picture starts with [sound:s]?';
  assert.equal(checkGame(gOk, { capabilities: CAPABILITIES, catalog: CATALOG }).ok, true);
});

test('Checker blocks heart words with pictureOnly and warns on picture mismatch or emoji answer (#7)', () => {
  // Heart word ("was", "the") in promptDisplay with pictureOnly: true -> blocked
  const gHeart = makeValidPickGame();
  gHeart.phases[0].levels[0].items[0] = {
    id: 'q14',
    speak: 'Read this Star Word and tap the matching picture!',
    hint: 'Remember this Star Word!',
    why: 'That word is the!',
    data: {
      promptDisplay: 'the',
      pictureOnly: true,
      choices: [
        { id: 'c1', label: 'Sun', artKey: 'sun', isCorrect: true },
        { id: 'c2', label: 'Bug', artKey: 'bug', isCorrect: false },
        { id: 'c3', label: 'Map', artKey: 'map', isCorrect: false },
      ],
    },
  };
  gHeart.phases[0].levels[0].items[1] = {
    id: 'q17',
    speak: 'Read this Star Word and tap the matching picture!',
    hint: 'Remember this Star Word!',
    why: 'That word is was!',
    data: {
      promptDisplay: 'was',
      pictureOnly: true,
      choices: [
        { id: 'c1', label: 'Dino', artKey: 'dino', isCorrect: true },
        { id: 'c2', label: 'Leaf', artKey: 'leaf', isCorrect: false },
        { id: 'c3', label: 'Bed', artKey: 'bed', isCorrect: false },
      ],
    },
  };
  const rHeart = checkGame(gHeart, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(rHeart.ok, false);
  assert.ok(rHeart.errors.some((e) => e.code === 'HEART_WORD_PICTURE' && e.path.includes('items[0]')));
  assert.ok(rHeart.errors.some((e) => e.code === 'HEART_WORD_PICTURE' && e.path.includes('items[1]')));

  // Word-choice heart word game passes with 0 errors and 0 warnings
  const gWordChoice = makeValidPickGame();
  const starTriples = [
    ['the', 'they', 'then'],
    ['was', 'saw', 'way'],
    ['said', 'sand', 'sad'],
    ['of', 'off', 'on'],
    ['from', 'frog', 'for'],
    ['have', 'hat', 'has'],
    ['they', 'the', 'them'],
    ['what', 'when', 'that'],
    ['are', 'art', 'arm'],
    ['were', 'where', 'we'],
    ['there', 'three', 'here'],
    ['want', 'went', 'wait'],
    ['you', 'your', 'yes'],
    ['one', 'on', 'once'],
    ['come', 'some', 'cone'],
  ];
  gWordChoice.phases[0].levels[0].items = starTriples.map(([word, d1, d2], i) => ({
    id: `sw-${i + 1}`,
    speak: `Tap the word ${word}.`,
    answerSpoken: true,
    hint: 'Check first and last letters closely.',
    why: `You found ${word}!`,
    data: {
      choices: [
        { id: `sw-${i + 1}-a`, label: word, isCorrect: true },
        { id: `sw-${i + 1}-b`, label: d1, isCorrect: false },
        { id: `sw-${i + 1}-c`, label: d2, isCorrect: false },
      ],
    },
  }));
  const rWord = checkGame(gWordChoice, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(rWord.ok, true, `expected word-choice Star Word game to pass, got ${JSON.stringify(rWord.errors)}`);
  assert.equal(rWord.warnings.length, 0, `expected 0 warnings, got ${JSON.stringify(rWord.warnings)}`);

  // Mismatched catalog picture on pictureOnly ("sun" -> dog) triggers PICTURE_MISMATCH warning (not error)
  const gMismatch = makeValidPickGame();
  gMismatch.phases[0].levels[0].items[0] = {
    id: 'q-mismatch',
    speak: 'Sound out this word and tap the matching picture!',
    hint: 'Start with [sound:s].',
    why: 'That is sun!',
    data: {
      promptDisplay: 'sun',
      pictureOnly: true,
      choices: [
        { id: 'c1', label: 'Dog', artKey: 'dog', isCorrect: true },
        { id: 'c2', label: 'Cat', artKey: 'cat', isCorrect: false },
      ],
    },
  };
  const rMismatch = checkGame(gMismatch, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(rMismatch.ok, true);
  assert.ok(
    rMismatch.warnings.some((w) => w.code === 'PICTURE_MISMATCH' && w.path.includes('items[0]')),
    `expected PICTURE_MISMATCH warning, got ${JSON.stringify(rMismatch.warnings)}`,
  );

  // Emoji right answer on pictureOnly triggers EMOJI_PICTURE_CHECK warning (not error)
  const gEmoji = makeValidPickGame();
  gEmoji.phases[0].levels[0].items[0] = {
    id: 'q-emoji',
    speak: 'Sound out this word and tap the matching picture!',
    hint: 'Listen to the first sound.',
    why: 'You got it!',
    data: {
      promptDisplay: 'think',
      pictureOnly: true,
      choices: [
        { id: 'c1', label: 'Think', emoji: '🤔', isCorrect: true },
        { id: 'c2', label: 'Cat', artKey: 'cat', isCorrect: false },
      ],
    },
  };
  const rEmoji = checkGame(gEmoji, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(rEmoji.ok, true);
  assert.ok(
    rEmoji.warnings.some((w) => w.code === 'EMOJI_PICTURE_CHECK' && w.path.includes('items[0]')),
    `expected EMOJI_PICTURE_CHECK warning, got ${JSON.stringify(rEmoji.warnings)}`,
  );
});

test('Checker allows harmless text like "One = 1!" and "Count 1-10" while still blocking real onclick= and 5 - 2 (#8)', () => {
  const gSafe = makeValidPickGame();
  gSafe.phases[0].levels[0].title = 'Count 1-10';
  gSafe.phases[0].levels[0].items[0].speak = 'Count 1-10 and find the match!';
  gSafe.phases[0].levels[0].items[0].why = 'One = 1! Nice thinking!';
  const rSafe = checkGame(gSafe, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(rSafe.ok, true, `expected harmless text to pass, got ${JSON.stringify(rSafe.errors)}`);

  // Real event handlers still blocked
  const gClick = makeValidPickGame();
  gClick.phases[0].levels[0].items[0].why = 'onclick=alert(1)';
  const rClick = checkGame(gClick, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(rClick.ok, false);
  assert.ok(rClick.errors.some((e) => e.code === 'UNSAFE_CONTENT'));

  // Real subtraction still requires mathCheck
  const gSub = makeValidPickGame();
  gSub.phases[0].levels[0].items[0].speak = 'What is 5 - 2?';
  const rSub = checkGame(gSub, { capabilities: CAPABILITIES, catalog: CATALOG });
  assert.equal(rSub.ok, false);
  assert.ok(rSub.errors.some((e) => e.code === 'BAD_MATH'));
});

test('mergeReplacementItems extracts fenced { items } JSON, merges into draft, validates whole game, and rejects bad payloads (#5)', () => {
  const baseGame = makeValidPickGame();
  const fencedPaste = [
    'Here are 2 replacement questions:',
    '```json',
    JSON.stringify({
      items: [
        {
          id: 'rep-1',
          speak: 'Which picture starts with [sound:s]?',
          hint: 'Listen to the first sound.',
          why: 'Sun starts with [sound:s]!',
          data: {
            pictureOnly: true,
            choices: [
              { id: 'r1-a', label: 'Sun', artKey: 'sun', isCorrect: true },
              { id: 'r1-b', label: 'Cat', artKey: 'cat', isCorrect: false },
            ],
          },
        },
        {
          id: 'rep-2',
          speak: 'Which picture starts with [sound:m]?',
          hint: 'Listen to the first sound.',
          why: 'Mug starts with [sound:m]!',
          data: {
            pictureOnly: true,
            choices: [
              { id: 'r2-a', label: 'Mug', artKey: 'mug', isCorrect: true },
              { id: 'r2-b', label: 'Fox', artKey: 'fox', isCorrect: false },
            ],
          },
        },
      ],
    }),
    '```',
  ].join('\n');

  const merged = mergeReplacementItems(baseGame, fencedPaste, {
    capabilities: CAPABILITIES,
    catalog: CATALOG,
  });
  assert.equal(merged.ok, true, `expected merge to succeed, got ${JSON.stringify(merged.errors)}`);
  assert.equal(merged.addedCount, 2);
  assert.equal(merged.game.phases[0].levels[0].items.length, 17);
  // Does not mutate caller's baseGame
  assert.equal(baseGame.phases[0].levels[0].items.length, 15);

  // Missing items array fails cleanly
  const badShape = mergeReplacementItems(baseGame, '{"wrong": []}', {
    capabilities: CAPABILITIES,
    catalog: CATALOG,
  });
  assert.equal(badShape.ok, false);
  assert.ok(badShape.errors.length > 0);

  // Duplicate ID against existing game fails Checker cleanly
  const dupPaste = JSON.stringify({
    items: [
      {
        id: 'q-1',
        speak: 'Duplicate id item',
        hint: 'Look closely.',
        why: 'Because.',
        data: {
          pictureOnly: true,
          choices: [
            { id: 'd1', label: 'Sun', artKey: 'sun', isCorrect: true },
            { id: 'd2', label: 'Cat', artKey: 'cat', isCorrect: false },
          ],
        },
      },
    ],
  });
  const dupRes = mergeReplacementItems(baseGame, dupPaste, {
    capabilities: CAPABILITIES,
    catalog: CATALOG,
  });
  assert.equal(dupRes.ok, false);
  assert.ok(dupRes.errors.some((e) => e.code === 'DUPLICATE_ID'));
});


