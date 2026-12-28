import test from 'node:test';
import assert from 'node:assert/strict';

import { ALL_V1_ENUMS, CAPABILITIES } from '../js/capabilities.js';
import {
  escapeHtml,
  setSafeText,
  createSafeEl,
  resolveNickname,
} from '../js/ui/safe-text.js';
import { resolveVisual } from '../js/ui/visuals.js';

function createMockElement(tag) {
  const attrs = new Map();
  let textContent = '';
  const el = {
    tagName: tag.toUpperCase(),
    className: '',
    get textContent() {
      return textContent;
    },
    set textContent(value) {
      textContent = value;
    },
    get innerHTML() {
      throw new Error('innerHTML getter must never be accessed');
    },
    set innerHTML(_value) {
      throw new Error('innerHTML setter must never be accessed');
    },
    setAttribute(key, value) {
      attrs.set(key, String(value));
    },
    getAttribute(key) {
      return attrs.has(key) ? attrs.get(key) : null;
    },
    hasAttribute(key) {
      return attrs.has(key);
    },
    attrs,
  };
  return el;
}

function createMockDocument() {
  return {
    createElement(tag) {
      return createMockElement(tag);
    },
  };
}

test('CAPABILITIES locks Phase 1a scope and is deeply frozen', () => {
  assert.equal(CAPABILITIES.phase, '1a');
  assert.equal(CAPABILITIES.maxProfiles, 1);
  assert.deepEqual(CAPABILITIES.subjects, ['reading', 'math']);
  assert.equal(CAPABILITIES.subjects.includes('both'), false);
  assert.deepEqual(CAPABILITIES.modes, ['boss-quest']);
  assert.deepEqual(CAPABILITIES.worlds, ['jungle']);
  assert.deepEqual(CAPABILITIES.levelTypes, ['pick', 'count']);
  assert.deepEqual(CAPABILITIES.generateTypes, ['count']);
  assert.equal(CAPABILITIES.shapesEnabled, false);
  assert.equal(CAPABILITIES.maxPhasesPerGame, 1);
  assert.equal(CAPABILITIES.maxLevelsPerGame, 1);
  assert.equal(CAPABILITIES.minItemsPerLevel, 15);
  assert.equal(CAPABILITIES.targetItemsForAi, 18);
  assert.equal(CAPABILITIES.miniBossesEnabled, false);
  assert.equal(CAPABILITIES.worldMapEnabled, false);
  assert.equal(CAPABILITIES.placementWarmupEnabled, false);
  assert.equal(CAPABILITIES.helperFadingEnabled, false);
  assert.equal(CAPABILITIES.reviewMixEnabled, false);
  assert.equal(CAPABILITIES.stickerBookEnabled, false);
  assert.equal(CAPABILITIES.progressDashboardEnabled, false);
  assert.equal(CAPABILITIES.deltaUpdatesEnabled, false);
  assert.equal(CAPABILITIES.builtInAiChatEnabled, false);
  assert.equal(CAPABILITIES.soundSplitterEnabled, false);

  assert.equal(Object.isFrozen(CAPABILITIES), true);
  for (const [key, value] of Object.entries(CAPABILITIES)) {
    if (Array.isArray(value)) {
      assert.equal(Object.isFrozen(value), true, `CAPABILITIES.${key} must be frozen`);
    }
  }
  assert.throws(() => {
    CAPABILITIES.worlds.push('space');
  }, TypeError);
});

test('ALL_V1_ENUMS contains complete v1 enums and is deeply frozen', () => {
  assert.deepEqual(ALL_V1_ENUMS.subjects, ['reading', 'math', 'both']);
  assert.deepEqual(ALL_V1_ENUMS.modes, ['boss-quest', 'build-grow', 'story-mode']);
  assert.deepEqual(ALL_V1_ENUMS.scenes, ['garden', 'rocket', 'treehouse', 'aquarium']);
  assert.deepEqual(ALL_V1_ENUMS.storyStyles, ['storybook', 'adventure', 'bedtime']);
  assert.equal(ALL_V1_ENUMS.worlds.length, 10);
  assert.deepEqual(ALL_V1_ENUMS.worlds, [
    'meadow',
    'ocean',
    'space',
    'city',
    'snow',
    'jungle',
    'farm',
    'castle',
    'tracks',
    'night',
  ]);
  assert.equal(ALL_V1_ENUMS.levelTypes.length, 7);
  assert.deepEqual(ALL_V1_ENUMS.levelTypes, [
    'pick',
    'sort',
    'order',
    'spell',
    'count',
    'give',
    'missing',
  ]);

  assert.equal(Object.isFrozen(ALL_V1_ENUMS), true);
  for (const [key, value] of Object.entries(ALL_V1_ENUMS)) {
    assert.equal(Object.isFrozen(value), true, `ALL_V1_ENUMS.${key} must be frozen`);
  }
  assert.throws(() => {
    ALL_V1_ENUMS.levelTypes.push('match');
  }, TypeError);
});

test('escapeHtml escapes HTML metacharacters and handles nullish values', () => {
  assert.equal(
    escapeHtml('<b><img src=x onerror=alert(1)></b> & "hi"'),
    '&lt;b&gt;&lt;img src=x onerror=alert(1)&gt;&lt;/b&gt; &amp; &quot;hi&quot;'
  );
  assert.equal(escapeHtml("it's <safe>"), 'it&#39;s &lt;safe&gt;');
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
  assert.equal(escapeHtml(42), '42');
});

test('setSafeText writes literal textContent without touching innerHTML', () => {
  const mockEl = createMockElement('div');
  const hostile = '<b><img src=x onerror=alert(1)></b>';
  const result = setSafeText(mockEl, hostile);
  assert.equal(result, mockEl);
  assert.equal(mockEl.textContent, hostile);

  assert.equal(setSafeText(mockEl, null).textContent, '');
  assert.equal(setSafeText(mockEl, undefined).textContent, '');
  assert.equal(setSafeText(mockEl, 7).textContent, '7');
});

test('createSafeEl applies className, safe attrs, and literal text while blocking unsafe attrs', () => {
  const doc = createMockDocument();
  const el = createSafeEl(doc, 'a', {
    className: 'choice-card',
    text: '<script>alert(1)</script>',
    attrs: {
      'aria-label': 'Sun picture',
      'data-id': 'item-1',
      href: 'https://example.com/safe',
      onclick: 'alert(1)',
      ONERROR: 'alert(2)',
      innerHTML: '<b>bad</b>',
      OuterHTML: '<b>bad</b>',
      SRCDOC: '<p>bad</p>',
    },
  });

  assert.equal(el.tagName, 'A');
  assert.equal(el.className, 'choice-card');
  assert.equal(el.textContent, '<script>alert(1)</script>');
  assert.equal(el.getAttribute('aria-label'), 'Sun picture');
  assert.equal(el.getAttribute('data-id'), 'item-1');
  assert.equal(el.getAttribute('href'), 'https://example.com/safe');
  assert.equal(el.hasAttribute('onclick'), false);
  assert.equal(el.hasAttribute('ONERROR'), false);
  assert.equal(el.hasAttribute('innerHTML'), false);
  assert.equal(el.hasAttribute('OuterHTML'), false);
  assert.equal(el.hasAttribute('SRCDOC'), false);
});

test('createSafeEl strips javascript: URLs in href and src attributes', () => {
  const doc = createMockDocument();
  const el = createSafeEl(doc, 'a', {
    attrs: {
      HREF: '  JaVaScRiPt:alert(1)',
      src: '\tjavascript:void(0)',
      title: 'javascript: literal title is allowed',
    },
  });

  assert.equal(el.hasAttribute('HREF'), false);
  assert.equal(el.hasAttribute('src'), false);
  assert.equal(el.getAttribute('title'), 'javascript: literal title is allowed');
});

test('resolveNickname replaces {name} case-insensitively and avoids replacement pattern corruption', () => {
  assert.equal(resolveNickname('Hi {name}! Go {NAME}!', 'Sam'), 'Hi Sam! Go Sam!');
  assert.equal(resolveNickname('Yay, {Name}!', '  Maya  '), 'Yay, Maya!');
  assert.equal(resolveNickname('Hi {name}!', ''), 'Hi friend!');
  assert.equal(resolveNickname('Hi {name}!', '   '), 'Hi friend!');
  assert.equal(resolveNickname('Hi {name}!'), 'Hi friend!');
  assert.equal(resolveNickname('Hi {name}!', 123), 'Hi friend!');
  assert.equal(resolveNickname('Hi {name}!', 'A$&B$1'), 'Hi A$&B$1!');
  assert.equal(resolveNickname(null, 'Sam'), '');
  assert.equal(resolveNickname(undefined, 'Sam'), '');
});

test('resolveVisual follows Phase 1a priority: catalog artKey -> emoji -> MISSING_PICTURE', () => {
  const flatCatalog = {
    sun: 'assets/catalog/sun.png',
    dino: { src: 'assets/catalog/dino.png' },
    blank: { src: '   ' },
  };
  const envelopeCatalog = {
    version: 1,
    items: {
      leaf: {
        id: 'leaf',
        label: 'Leaf',
        emoji: '🍃',
        src: 'assets/catalog/leaf.webp',
        categories: ['nature'],
      },
    },
  };

  assert.deepEqual(
    resolveVisual({ artKey: 'sun', emoji: '☀️', label: 'Sun' }, flatCatalog),
    { kind: 'image', src: 'assets/catalog/sun.png' }
  );
  assert.deepEqual(
    resolveVisual({ artKey: 'dino', emoji: '🦖' }, flatCatalog),
    { kind: 'image', src: 'assets/catalog/dino.png' }
  );
  assert.deepEqual(
    resolveVisual({ artKey: 'leaf', emoji: '🌿' }, envelopeCatalog),
    { kind: 'image', src: 'assets/catalog/leaf.webp' }
  );
  assert.deepEqual(
    resolveVisual({ artKey: 'missing', emoji: '🦭', label: 'Seal' }, flatCatalog),
    { kind: 'emoji', emoji: '🦭' }
  );
  assert.deepEqual(
    resolveVisual({ artKey: 'blank', emoji: '🌿' }, flatCatalog),
    { kind: 'emoji', emoji: '🌿' }
  );
  assert.deepEqual(
    resolveVisual({ artKey: 'missing', label: 'Seal' }, flatCatalog),
    { kind: 'error', code: 'MISSING_PICTURE' }
  );
  assert.deepEqual(
    resolveVisual({ artKey: 'toString', label: 'Word' }, flatCatalog),
    { kind: 'error', code: 'MISSING_PICTURE' }
  );
  assert.deepEqual(
    resolveVisual({ emoji: '   ', label: 'Seal' }, flatCatalog),
    { kind: 'error', code: 'MISSING_PICTURE' }
  );
  assert.deepEqual(
    resolveVisual({ shape: { kind: 'triangle' }, label: 'Triangle' }, envelopeCatalog),
    { kind: 'error', code: 'MISSING_PICTURE' }
  );
  assert.deepEqual(resolveVisual(null, flatCatalog), {
    kind: 'error',
    code: 'MISSING_PICTURE',
  });
});
