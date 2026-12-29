import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { CAPABILITIES } from '../js/capabilities.js';
import { checkGame } from '../js/engine/checker.js';
import {
  buildConsultantPrompt,
  buildReplacementPrompt,
  filterGuideForCapabilities,
} from '../js/ai/prompt-builder.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function loadDocs() {
  return {
    guide: fs.readFileSync(path.join(ROOT_DIR, 'docs', 'AI_CONSULTANT_GUIDE.md'), 'utf8'),
    general: fs.readFileSync(path.join(ROOT_DIR, 'docs', 'cheatsheets', 'GENERAL.md'), 'utf8'),
    reading: fs.readFileSync(path.join(ROOT_DIR, 'docs', 'cheatsheets', 'READING.md'), 'utf8'),
    math: fs.readFileSync(path.join(ROOT_DIR, 'docs', 'cheatsheets', 'MATH.md'), 'utf8'),
  };
}

function loadCatalog() {
  return JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'assets', 'catalog.json'), 'utf8'));
}

function extractSection3(markdown) {
  const match = markdown.match(/^## 3\. Kit Building Blocks[\s\S]*?(?=^## 4\.)/m);
  assert.ok(match, 'expected Section 3 heading before Section 4');
  return match[0];
}

function extractSchemaSection(prompt) {
  const match = prompt.match(/## Schema & Output Rules[\s\S]*?(?=## Build Availability Reminder)/m);
  assert.ok(match, 'expected Schema & Output Rules section before bottom Build Availability Reminder');
  return match[0];
}

test('filterGuideForCapabilities replaces Section 3 with only Phase 1a building blocks', () => {
  const docs = loadDocs();
  const filtered = filterGuideForCapabilities(docs.guide, CAPABILITIES);
  const section3 = extractSection3(filtered);

  // Allowed Phase 1a building blocks are clearly listed.
  assert.match(section3, /\bjungle\b/i);
  assert.match(section3, /Boss Quest/i);
  assert.match(section3, /`pick`/);
  assert.match(section3, /`count`/);
  assert.match(section3, /1 level per game/i);
  assert.match(section3, /coming in a later update/i);

  // Unavailable modes, worlds, level types, and shapes must NOT appear in Section 3.
  const forbiddenInSection3 = [
    'build-grow',
    'story-mode',
    'meadow',
    'ocean',
    'tracks',
    'space',
    'sort',
    'spell',
    'order',
    'give',
    'missing',
    'shape',
  ];
  for (const term of forbiddenInSection3) {
    const re = new RegExp(`\\b${term}\\b`, 'i');
    assert.doesNotMatch(section3, re, `Section 3 must not mention unavailable '${term}' in Phase 1a`);
  }

  // Non-Section-3 parts of the guide remain preserved verbatim.
  assert.ok(filtered.includes('## 1. Your Role: Early-Learning Consultant, Not a Rigid Rulebook'));
  assert.ok(filtered.includes('## 4. How to Run the Parent Conversation'));
  assert.ok(filtered.includes('## 5. Non-Negotiable Boundaries'));
});

test('filterGuideForCapabilities throws when Section 3 heading is missing', () => {
  assert.throws(
    () => filterGuideForCapabilities('# Broken Guide\n\n## 4. How to Run\n', CAPABILITIES),
    /## 3\. Kit Building Blocks/,
  );
});

test('filterGuideForCapabilities expands cleanly for Phase 1b+ capabilities', () => {
  const docs = loadDocs();
  const phase1b = {
    ...CAPABILITIES,
    phase: '1b',
    subjects: ['reading', 'math', 'both'],
    worlds: ['jungle', 'tracks', 'space'],
    levelTypes: ['pick', 'sort', 'spell', 'count'],
    maxPhasesPerGame: null,
    maxLevelsPerGame: null,
    miniBossesEnabled: true,
    placementWarmupEnabled: true,
    shapesEnabled: true,
  };
  const section3 = extractSection3(filterGuideForCapabilities(docs.guide, phase1b));

  for (const expected of ['jungle', 'tracks', 'space', '`pick`', '`sort`', '`spell`', '`count`', 'mini-boss', 'placement']) {
    assert.ok(section3.toLowerCase().includes(expected.toLowerCase()), `expected '${expected}' in Phase 1b Section 3`);
  }
  assert.doesNotMatch(section3, /\bbuild-grow\b/i);
  assert.doesNotMatch(section3, /\bstory-mode\b/i);
  assert.doesNotMatch(section3, /\bmeadow\b/i);
});

test('buildConsultantPrompt places Build Availability block inside both first 15% and last 15%', () => {
  const docs = loadDocs();
  const catalog = loadCatalog();

  for (const subject of ['reading', 'math']) {
    const prompt = buildConsultantPrompt({ subject, capabilities: CAPABILITIES, docs, catalog });
    const headCutoff = Math.ceil(prompt.length * 0.15);
    const tailStart = Math.floor(prompt.length * 0.85);
    const head = prompt.slice(0, headCutoff);
    const tail = prompt.slice(tailStart);

    for (const [label, slice] of [['first 15%', head], ['last 15%', tail]]) {
      assert.match(slice, /Build Availability/i, `${subject}: missing Build Availability in ${label}`);
      assert.match(slice, /Boss Quest/i, `${subject}: missing Boss Quest in ${label}`);
      assert.match(slice, /\bjungle\b/i, `${subject}: missing jungle in ${label}`);
      assert.match(slice, /`pick`/, `${subject}: missing pick in ${label}`);
      assert.match(slice, /`count`/, `${subject}: missing count in ${label}`);
      assert.match(slice, /1 level per game/i, `${subject}: missing 1 level per game in ${label}`);
      assert.match(slice, /ignore any unavailable/i, `${subject}: missing ignore-unavailable instruction in ${label}`);
    }
  }
});

test('buildConsultantPrompt applies Section 3 filter with zero conflicting blocks', () => {
  const docs = loadDocs();
  const catalog = loadCatalog();

  for (const subject of ['reading', 'math']) {
    const prompt = buildConsultantPrompt({ subject, capabilities: CAPABILITIES, docs, catalog });
    const section3 = extractSection3(prompt);

    for (const term of ['build-grow', 'story-mode', 'meadow', 'ocean', 'tracks', 'space', 'sort', 'spell', 'order', 'give', 'missing', 'shape']) {
      assert.doesNotMatch(section3, new RegExp(`\\b${term}\\b`, 'i'), `${subject} Section 3 leaked '${term}'`);
    }
  }
});

test('buildConsultantPrompt selectively includes only matching subject cheat sheets', () => {
  const docs = loadDocs();
  const catalog = loadCatalog();

  const readingPrompt = buildConsultantPrompt({ subject: 'reading', capabilities: CAPABILITIES, docs, catalog });
  assert.ok(readingPrompt.includes('# AI Cheat Sheet: General Early Childhood Learning'));
  assert.ok(readingPrompt.includes('# AI Cheat Sheet: Early Reading'));
  assert.ok(!readingPrompt.includes('# AI Cheat Sheet: Early Math'));

  const mathPrompt = buildConsultantPrompt({ subject: 'math', capabilities: CAPABILITIES, docs, catalog });
  assert.ok(mathPrompt.includes('# AI Cheat Sheet: General Early Childhood Learning'));
  assert.ok(mathPrompt.includes('# AI Cheat Sheet: Early Math'));
  assert.ok(!mathPrompt.includes('# AI Cheat Sheet: Early Reading'));
});

test('buildConsultantPrompt rejects disallowed subjects such as both in Phase 1a', () => {
  const docs = loadDocs();
  const catalog = loadCatalog();

  assert.throws(
    () => buildConsultantPrompt({ subject: 'both', capabilities: CAPABILITIES, docs, catalog }),
    /subject/i,
  );
  assert.throws(
    () => buildConsultantPrompt({ subject: 'science', capabilities: CAPABILITIES, docs, catalog }),
    /subject/i,
  );
});

test('buildConsultantPrompt normalizes both wrapped and flat catalog shapes (Ruling 2)', () => {
  const docs = loadDocs();
  const wrappedCatalog = loadCatalog();
  const flatCatalog = wrappedCatalog.items;

  const fromWrapped = buildConsultantPrompt({ subject: 'reading', capabilities: CAPABILITIES, docs, catalog: wrappedCatalog });
  const fromFlat = buildConsultantPrompt({ subject: 'reading', capabilities: CAPABILITIES, docs, catalog: flatCatalog });

  assert.equal(fromWrapped, fromFlat);
  for (const key of Object.keys(wrappedCatalog.items)) {
    assert.ok(fromWrapped.includes(key), `expected catalog artKey '${key}' in prompt`);
  }
});

test('buildConsultantPrompt includes all required schema, pedagogy, safety, and gating rules', () => {
  const docs = loadDocs();
  const catalog = loadCatalog();

  for (const subject of ['reading', 'math']) {
    const prompt = buildConsultantPrompt({ subject, capabilities: CAPABILITIES, docs, catalog });
    const schemaSection = extractSchemaSection(prompt);

    assert.ok(!prompt.includes('MAKE_A_GAME.md'), `${subject}: must never reference MAKE_A_GAME.md`);
    assert.ok(prompt.includes('the schema section below'), `${subject}: must reference 'the schema section below'`);
    assert.ok(!prompt.includes('Sss-un!'), `${subject}: must never include 'Sss-un!'`);
    assert.ok(!schemaSection.includes('/s/'), `${subject}: schema section must not use raw slash-s notation`);

    assert.match(schemaSection, /emoji/i);
    assert.match(schemaSection, /pictureOnly/);
    assert.match(schemaSection, /~18/);
    assert.match(schemaSection, /15/);
    assert.match(schemaSection, /\(to - from \+ 1\) \* artKeys\.length >= 15/);
    assert.match(schemaSection, /lowest.*middle.*highest/is);
    assert.match(schemaSection, /\[sound:s\]/);
    assert.match(schemaSection, /do NOT include a `walkthrough` field/i);
    assert.match(schemaSection, /answerSpoken/);
    assert.match(schemaSection, /mathCheck/);
    assert.match(schemaSection, /winLine/);
    assert.match(schemaSection, /boss's own name/i);
    assert.match(schemaSection, /\{name\}/);
    assert.match(schemaSection, /do NOT show `\{name\}`/i);
    assert.match(schemaSection, /do NOT output any JSON until the parent says OK/i);
    assert.match(schemaSection, /```json/);
    assert.match(schemaSection, /no HTML|zero HTML/i);
    assert.match(schemaSection, /no links|zero links/i);
    assert.match(schemaSection, /no trailing commas/i);
  }
});

test('buildConsultantPrompt schema skeleton JSON parses cleanly and passes Checker rules', () => {
  const docs = loadDocs();
  const catalog = loadCatalog();

  const readingPrompt = buildConsultantPrompt({ subject: 'reading', capabilities: CAPABILITIES, docs, catalog });
  const mathPrompt = buildConsultantPrompt({ subject: 'math', capabilities: CAPABILITIES, docs, catalog });

  for (const [subject, prompt] of [['reading', readingPrompt], ['math', mathPrompt]]) {
    const schemaSection = extractSchemaSection(prompt);
    const fence = schemaSection.match(/```json\r?\n([\s\S]*?)```/);
    assert.ok(fence, `${subject}: expected fenced json example skeleton`);
    const parsed = JSON.parse(fence[1]);
    assert.equal(parsed.schemaVersion, 1);
    assert.equal(parsed.subject, subject);
    assert.equal(parsed.mode, 'boss-quest');
    assert.equal(parsed.world, 'jungle');
    assert.equal(parsed.phases.length, 1);
    assert.equal(parsed.phases[0].levels.length, 1);
    assert.equal(parsed.phases[0].boss.targetRight, 10);
    assert.equal(parsed.phases[0].boss.maxMisses, 3);
    assert.equal(parsed.placementWarmup.enabled, false);
    assert.ok(!('walkthrough' in parsed));

    const result = checkGame(fence[1], { capabilities: CAPABILITIES, catalog });
    assert.equal(result.warnings.length, 0, `${subject} skeleton warnings: ${JSON.stringify(result.warnings)}`);
    if (subject === 'math') {
      assert.equal(result.ok, true, `math skeleton errors: ${JSON.stringify(result.errors)}`);
    } else {
      assert.deepEqual(
        result.errors.map((err) => err.code),
        ['TOO_FEW_ITEMS'],
        `reading skeleton should only report TOO_FEW_ITEMS, got: ${JSON.stringify(result.errors)}`,
      );
    }
  }
});

test('buildConsultantPrompt schema section lists required per-item fields', () => {
  const docs = loadDocs();
  const catalog = loadCatalog();

  for (const subject of ['reading', 'math']) {
    const prompt = buildConsultantPrompt({ subject, capabilities: CAPABILITIES, docs, catalog });
    const schemaSection = extractSchemaSection(prompt);
    const bullet = schemaSection.match(/^- \*\*Required fields on every explicit item[\s\S]*$/m);
    assert.ok(bullet, `${subject}: expected required per-item fields bullet`);
    for (const field of ['`id`', '`speak`', '`hint`', '`why`', '`data`']) {
      assert.ok(bullet[0].includes(field), `${subject}: missing required field ${field} in item bullet`);
    }
  }
});

test('buildConsultantPrompt math numeric choice examples cover lowest, middle, and highest slots', () => {
  const docs = loadDocs();
  const catalog = loadCatalog();
  const prompt = buildConsultantPrompt({ subject: 'math', capabilities: CAPABILITIES, docs, catalog });
  const schemaSection = extractSchemaSection(prompt);
  const fence = schemaSection.match(/```json\r?\n([\s\S]*?)```/);
  assert.ok(fence, 'expected math example skeleton json fence');
  const parsed = JSON.parse(fence[1]);
  const lesson = parsed.phases[0].levels[0].lesson;

  const lessonPositions = ['watch', 'together', 'yourTurn'].map((step) => {
    const data = lesson[step].item.data;
    const sorted = [...data.choices].sort((a, b) => a - b);
    return sorted.indexOf(data.targetCount);
  });

  const pickSnippetMatch = schemaSection.match(/For an arithmetic `pick` item[\s\S]*?`(\{[^\n]+\})`\.\)\*/);
  assert.ok(pickSnippetMatch, 'expected arithmetic pick snippet JSON');
  const pickSnippet = JSON.parse(pickSnippetMatch[1]);
  const numericLabels = pickSnippet.choices.map((c) => Number(c.label)).sort((a, b) => a - b);
  const correctChoice = pickSnippet.choices.find((c) => c.isCorrect === true);
  const pickPosition = numericLabels.indexOf(Number(correctChoice.label));

  const positions = [...lessonPositions, pickPosition];
  for (const expectedSlot of [0, 1, 2]) {
    assert.ok(
      positions.includes(expectedSlot),
      `expected slot ${expectedSlot} in math numeric example positions ${JSON.stringify(positions)}`,
    );
  }
});

test('buildReplacementPrompt asks for exact shortfall plus spares with schema rules', () => {
  const prompt = buildReplacementPrompt({
    levelTitle: 'First Sounds: s, m, f',
    currentCount: 12,
    minCount: 15,
    skillTag: 'reading.first-sound',
  });

  assert.ok(prompt.includes('First Sounds: s, m, f'));
  assert.ok(prompt.includes('reading.first-sound'));
  assert.match(prompt, /\b12\b/);
  assert.match(prompt, /\b15\b/);
  assert.match(prompt, /\b3\b.*more|need(?:s|ed)?\s+3\b|short by 3\b/i);
  assert.match(prompt, /\b5\b.*(?:question|item)/i);
  assert.match(prompt, /\[sound:s\]/);
  assert.match(prompt, /emoji/i);
  assert.match(prompt, /walkthrough/i);
  assert.match(prompt, /```json/);
  assert.ok(!prompt.includes('Sss-un!'));
  assert.ok(!prompt.includes('/s/'));
});

test('buildReplacementPrompt defaults minCount to 15 and guarantees at least 1 shortfall', () => {
  const prompt = buildReplacementPrompt({
    levelTitle: 'Counting Eggs',
    currentCount: 15,
  });

  assert.ok(prompt.includes('Counting Eggs'));
  assert.match(prompt, /\b1\b.*more|at least 1\b/i);
  assert.match(prompt, /\b3\b.*(?:question|item)/i);
});

test('buildConsultantPrompt includes Gate 1 data.promptDisplay, compact choice formatting, and reading CVC snippet', () => {
  const docs = loadDocs();
  const catalog = loadCatalog();
  const expectedCvcSnippet =
    '*(For a CVC word-decoding `pick` item, put `promptDisplay` inside `data`: `{ "promptDisplay": "cat", "pictureOnly": true, "choices": [{ "id": "c1", "label": "Cat", "artKey": "cat", "isCorrect": true }, { "id": "c2", "label": "Bat", "artKey": "bat", "isCorrect": false }, { "id": "c3", "label": "Hat", "artKey": "hat", "isCorrect": false }] }`.)*';

  const readingPrompt = buildConsultantPrompt({ subject: 'reading', capabilities: CAPABILITIES, docs, catalog });
  const mathPrompt = buildConsultantPrompt({ subject: 'math', capabilities: CAPABILITIES, docs, catalog });

  for (const [subject, prompt] of [['reading', readingPrompt], ['math', mathPrompt]]) {
    const schemaSection = extractSchemaSection(prompt);

    assert.match(
      schemaSection,
      /format each choice object on one compact line.*`\{"id":"c1","label":"Cat","artKey":"cat","isCorrect":true\}`/i,
      `${subject}: missing compact single-line choice formatting guidance`,
    );
    assert.match(
      schemaSection,
      /put `promptDisplay` \*\*inside `data`\*\* \(`data\.promptDisplay`, never at the top level of the item\)/i,
      `${subject}: missing data.promptDisplay placement instruction`,
    );
    assert.match(
      schemaSection,
      /Whenever `speak` or `data\.promptDisplay` shows a sum/,
      `${subject}: arithmetic bullet should specify data.promptDisplay`,
    );
    assert.match(
      schemaSection,
      /data\.pictureOnly: true/,
      `${subject}: pick bullet should specify data.pictureOnly: true`,
    );
  }

  assert.ok(readingPrompt.includes(expectedCvcSnippet), 'reading prompt must include exact CVC word-decoding snippet');
  assert.ok(!mathPrompt.includes(expectedCvcSnippet), 'math prompt must not include CVC word-decoding snippet');
});

test('buildConsultantPrompt enforces single-letter a-z sound tags, warns against splitting letter teams, and includes Star Word written-word guidance (#4, #7)', () => {
  const docs = loadDocs();
  const catalog = loadCatalog();

  const readingPrompt = buildConsultantPrompt({ subject: 'reading', capabilities: CAPABILITIES, docs, catalog });
  const readingSchema = extractSchemaSection(readingPrompt);

  // #4: Single letter a-z only + do not split letter teams like sh/ck
  assert.match(readingSchema, /single[- ]letter.*\[sound:a\].*\[sound:z\]/i);
  assert.match(readingSchema, /letter teams|digraphs/i);

  // #7: Heart words / Star Words always use written word choices + example
  assert.match(readingSchema, /heart words|star words/i);
  assert.match(readingSchema, /written word choices/i);
  assert.match(readingSchema, /"Tap the word said\."/i);
  assert.match(readingSchema, /"answerSpoken":\s*true/i);
});

