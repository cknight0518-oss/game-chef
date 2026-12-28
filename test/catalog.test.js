import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { resolveVisual } from '../js/ui/visuals.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG_PATH = path.join(ROOT_DIR, 'assets', 'catalog.json');
const JUNGLE_THEME_PATH = path.join(ROOT_DIR, 'assets', 'worlds', 'jungle', 'theme.json');
const SVG_NS = 'xmlns="http://www.w3.org/2000/svg"';

const REQUIRED_CATALOG_KEYS = [
  'sun',
  'snake',
  'sock',
  'seal',
  'soap',
  'star',
  'mug',
  'moon',
  'monkey',
  'map',
  'mop',
  'fan',
  'fish',
  'frog',
  'fern',
  'fox',
  'bug',
  'bus',
  'rug',
  'cat',
  'hat',
  'pig',
  'dog',
  'bat',
  'cup',
  'bed',
  'egg',
  'leaf',
  'apple',
  'berry',
  'rock',
  'acorn',
  'dino',
  'trex',
  'triceratops',
  'volcano',
  'banana',
  'truck',
];

const REQUIRED_THEME_TOKENS = [
  '--world-bg',
  '--world-surface',
  '--world-accent',
  '--world-ink',
  '--world-sun',
];

const EXPECTED_THEME_SLOTS = {
  bg: 'assets/worlds/jungle/bg.svg',
  buddy: 'assets/worlds/jungle/buddy.svg',
  bossDefault: 'assets/worlds/jungle/boss-dino.svg',
};

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function hexToRelativeLuminance(hex) {
  assert.match(hex, /^#[0-9a-f]{6}$/i, `expected 6-digit hex color, got ${hex}`);
  const channels = [1, 3, 5].map((i) => {
    const srgb = parseInt(hex.slice(i, i + 2), 16) / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(hexA, hexB) {
  const lumA = hexToRelativeLuminance(hexA);
  const lumB = hexToRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

function parseViewBox(svgText, label) {
  const match = svgText.match(/\bviewBox\s*=\s*"([^"]+)"/);
  assert.ok(match, `${label}: missing viewBox attribute`);
  const parts = match[1].trim().split(/\s+/).map(Number);
  assert.equal(parts.length, 4, `${label}: viewBox must have 4 numbers`);
  assert.ok(parts.every((n) => Number.isFinite(n)), `${label}: viewBox numbers must be finite`);
  return { minX: parts[0], minY: parts[1], width: parts[2], height: parts[3] };
}

function validateCleanLocalSvg(raw, label, { expectTransparent = false } = {}) {
  const trimmed = raw.trim();

  assert.match(trimmed, /^<svg(?:\s|>)/, `${label}: must start with <svg opening tag`);
  assert.equal(trimmed.endsWith('</svg>'), true, `${label}: must end with </svg>`);

  const openTagMatch = trimmed.match(/^<svg(?:\s[^>]*)?>/);
  assert.ok(openTagMatch, `${label}: malformed <svg> opening tag`);
  const openTag = openTagMatch[0];
  const openNsCount = openTag.split(SVG_NS).length - 1;
  assert.equal(openNsCount, 1, `${label}: opening <svg> tag must declare ${SVG_NS} exactly once`);

  const vb = parseViewBox(trimmed, label);
  assert.ok(vb.width > 0 && vb.height > 0, `${label}: viewBox dimensions must be positive`);

  // Ruling 1: strip only the single opening-tag xmlns="http://www.w3.org/2000/svg"
  // before scanning the entire SVG for any http:// or https:// URL.
  const withoutNs = openTag.replace(SVG_NS, '') + trimmed.slice(openTag.length);
  assert.equal(/http:\/\//i.test(withoutNs), false, `${label}: must not contain http:// URL`);
  assert.equal(/https:\/\//i.test(withoutNs), false, `${label}: must not contain https:// URL`);
  assert.equal(
    /\b(?:xlink:)?href\s*=/i.test(trimmed),
    false,
    `${label}: must not contain href or xlink:href attribute`
  );
  for (const match of trimmed.matchAll(/url\s*\([^)]*\)/gi)) {
    assert.match(
      match[0],
      /^url\(\s*#[\w-]+\s*\)$/i,
      `${label}: url() must be a local fragment reference, got ${match[0]}`
    );
  }
  assert.equal(/<script\b/i.test(trimmed), false, `${label}: must not contain <script`);
  assert.equal(/<image\b/i.test(trimmed), false, `${label}: must not contain <image`);
  assert.equal(
    /<foreignObject\b/i.test(trimmed),
    false,
    `${label}: must not contain <foreignObject`
  );
  assert.equal(/<use\b/i.test(trimmed), false, `${label}: must not contain <use`);
  assert.equal(/<feImage\b/i.test(trimmed), false, `${label}: must not contain <feImage`);
  assert.equal(/<style\b/i.test(trimmed), false, `${label}: must not contain <style`);
  assert.equal(/[\s"'/]on[a-z]+\s*=/i.test(trimmed), false, `${label}: must not contain on*= handler`);
  assert.equal(/javascript:/i.test(trimmed), false, `${label}: must not contain javascript:`);
  assert.equal(/\bdata:/i.test(trimmed), false, `${label}: must not contain data: URL`);

  const ids = [...trimmed.matchAll(/\bid\s*=\s*"([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, `${label}: duplicate SVG id attribute`);

  if (expectTransparent) {
    // Reject obvious full-canvas opaque background rects at the root
    const rectTags = [...trimmed.matchAll(/<rect\b[^>]*>/gi)].map((m) => m[0]);
    for (const rect of rectTags) {
      const widthMatch = rect.match(/\bwidth\s*=\s*"(\d+(?:\.\d+)?)"/i);
      const heightMatch = rect.match(/\bheight\s*=\s*"(\d+(?:\.\d+)?)"/i);
      const fillsAll =
        widthMatch &&
        heightMatch &&
        Number(widthMatch[1]) >= vb.width &&
        Number(heightMatch[1]) >= vb.height;
      const isWhiteOrOpaqueBg =
        !/\bfill\s*=\s*"none"/i.test(rect) && !/\bopacity\s*=\s*"0"/i.test(rect);
      assert.equal(
        Boolean(fillsAll && isWhiteOrOpaqueBg),
        false,
        `${label}: transparent asset must not include a full-canvas background rect`
      );
    }
  }

  return vb;
}

function assertCleanLocalSvg(relPath, options) {
  const absPath = path.join(ROOT_DIR, relPath);
  assert.equal(fs.existsSync(absPath), true, `${relPath}: file must exist`);
  const raw = fs.readFileSync(absPath, 'utf8');
  return validateCleanLocalSvg(raw, relPath, options);
}

test('assets/catalog.json has valid v1 envelope and curated starter entries', () => {
  const catalog = readJson(CATALOG_PATH);
  assert.equal(catalog.version, 1);
  assert.equal(typeof catalog.items, 'object');
  assert.notEqual(catalog.items, null);
  assert.equal(Array.isArray(catalog.items), false);

  const keys = Object.keys(catalog.items);
  assert.ok(keys.length >= 30, `expected >= 30 catalog items, got ${keys.length}`);
  assert.ok(keys.length >= 36, `expected >= 36 curated items, got ${keys.length}`);

  for (const requiredKey of REQUIRED_CATALOG_KEYS) {
    assert.equal(
      Object.prototype.hasOwnProperty.call(catalog.items, requiredKey),
      true,
      `missing required catalog key: ${requiredKey}`
    );
  }

  for (const [key, entry] of Object.entries(catalog.items)) {
    assert.equal(entry.id, key, `${key}: id must match key`);
    assert.equal(typeof entry.label, 'string', `${key}: label must be string`);
    assert.ok(entry.label.trim().length > 0, `${key}: label must be non-empty`);
    assert.equal(typeof entry.emoji, 'string', `${key}: emoji must be string`);
    assert.ok(entry.emoji.trim().length > 0, `${key}: emoji must be non-empty`);
    assert.equal(typeof entry.src, 'string', `${key}: src must be string`);
    assert.equal(
      entry.src.startsWith('assets/catalog/'),
      true,
      `${key}: src must start with assets/catalog/`
    );
    assert.equal(entry.src.endsWith('.svg'), true, `${key}: src must be local .svg`);
    assert.equal(entry.src.includes('..'), false, `${key}: src must not traverse directories`);
    assert.equal(Array.isArray(entry.categories), true, `${key}: categories must be array`);
    assert.ok(entry.categories.length > 0, `${key}: categories must be non-empty`);
    for (const cat of entry.categories) {
      assert.equal(typeof cat, 'string', `${key}: category must be string`);
      assert.ok(cat.trim().length > 0, `${key}: category must be non-empty`);
    }
    assert.deepEqual(resolveVisual({ artKey: key }, catalog), {
      kind: 'image',
      src: entry.src,
    });
  }
});

test('every catalog SVG exists, is clean local SVG, and has transparent background', () => {
  const catalog = readJson(CATALOG_PATH);
  for (const [key, entry] of Object.entries(catalog.items)) {
    const vb = assertCleanLocalSvg(entry.src, { expectTransparent: true });
    assert.equal(vb.width, vb.height, `${key}: catalog SVG should use square viewBox`);
  }
});

test('assets/worlds/jungle/theme.json defines accessible tokens and clean local SVG slots', () => {
  const theme = readJson(JUNGLE_THEME_PATH);
  assert.equal(theme.id, 'jungle');
  assert.equal(typeof theme.name, 'string');
  assert.ok(theme.name.trim().length > 0);
  assert.equal(theme.phase, '1a');

  assert.equal(typeof theme.tokens, 'object');
  assert.notEqual(theme.tokens, null);
  for (const token of REQUIRED_THEME_TOKENS) {
    assert.match(theme.tokens[token], /^#[0-9a-f]{6}$/i, `token ${token} must be hex color`);
  }

  const bgContrast = contrastRatio(theme.tokens['--world-ink'], theme.tokens['--world-bg']);
  const surfaceContrast = contrastRatio(
    theme.tokens['--world-ink'],
    theme.tokens['--world-surface']
  );
  assert.ok(bgContrast >= 4.5, `--world-ink on --world-bg contrast ${bgContrast.toFixed(2)} < 4.5`);
  assert.ok(
    surfaceContrast >= 4.5,
    `--world-ink on --world-surface contrast ${surfaceContrast.toFixed(2)} < 4.5`
  );

  assert.deepEqual(theme.slots, EXPECTED_THEME_SLOTS);

  const bgVb = assertCleanLocalSvg(theme.slots.bg, { expectTransparent: false });
  assert.equal(
    Math.abs(bgVb.width / bgVb.height - 16 / 9) < 0.01,
    true,
    'bg.svg should be 16:9 landscape'
  );

  const buddyVb = assertCleanLocalSvg(theme.slots.buddy, { expectTransparent: true });
  assert.equal(buddyVb.width, buddyVb.height, 'buddy.svg should be square');

  const bossVb = assertCleanLocalSvg(theme.slots.bossDefault, { expectTransparent: true });
  assert.equal(bossVb.width, bossVb.height, 'boss-dino.svg should be square');
});

test('validateCleanLocalSvg enforces Ruling 1 negative safety cases', () => {
  const rejectedCases = [
    [
      'malformed <svgx tag',
      '<svgx xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svgx>',
      /must start with <svg opening tag/,
    ],
    [
      'duplicate xmlns in opening tag',
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>',
      /declare .* exactly once/,
    ],
    [
      'duplicate xmlns on child element',
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><g xmlns="http://www.w3.org/2000/svg"/></svg>',
      /must not contain http:\/\//,
    ],
    [
      'href attribute',
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><a href="other.svg"><circle cx="5" cy="5" r="2"/></a></svg>',
      /href/,
    ],
    [
      'xlink:href attribute',
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><image xlink:href="//evil.example/a.svg"/></svg>',
      /href/,
    ],
    [
      'external file url() reference',
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="4" height="4" fill="url(other.svg#g)"/></svg>',
      /local fragment reference/,
    ],
    [
      'protocol-relative url() reference',
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="4" height="4" fill="url(//evil.example/g.svg#g)"/></svg>',
      /local fragment reference/,
    ],
    [
      '<foreignObject> tag',
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><foreignObject width="5" height="5"></foreignObject></svg>',
      /foreignObject/,
    ],
    [
      '<use> tag',
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><use/></svg>',
      /<use/,
    ],
    [
      '<feImage> tag',
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><filter id="f"><feImage/></filter></svg>',
      /feImage/,
    ],
    [
      '<style> tag',
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><style>rect{fill:red}</style></svg>',
      /<style/,
    ],
  ];

  for (const [name, svg, pattern] of rejectedCases) {
    assert.throws(
      () => validateCleanLocalSvg(svg, `negative:${name}`),
      pattern,
      `expected rejection for ${name}`
    );
  }

  // Pure local fragment url(#id) remains valid
  const validFragmentSvg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><linearGradient id="g-1"/></defs><circle cx="5" cy="5" r="4" fill="url(#g-1)"/></svg>';
  assert.deepEqual(validateCleanLocalSvg(validFragmentSvg, 'positive:fragment'), {
    minX: 0,
    minY: 0,
    width: 10,
    height: 10,
  });
});

