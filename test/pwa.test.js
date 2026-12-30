import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { CAPABILITIES } from '../js/capabilities.js';
import { checkGame } from '../js/engine/checker.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function walkFiles(relDir) {
  const results = [];
  const start = path.join(ROOT, relDir);
  if (!fs.existsSync(start)) {
    return results;
  }
  const stack = [start];
  while (stack.length > 0) {
    const current = stack.pop();
    const entries = fs.readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile()) {
        const rel = path.relative(ROOT, full).split(path.sep).join('/');
        results.push(`./${rel}`);
      }
    }
  }
  return results.sort();
}

function parsePrecacheEntries(swSource) {
  const match = swSource.match(/const\s+PRECACHE\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(match, 'sw.js must define const PRECACHE = [...]');
  const entries = [];
  const stringPattern = /['"]([^'"]+)['"]/g;
  let m;
  while ((m = stringPattern.exec(match[1])) !== null) {
    entries.push(m[1]);
  }
  return entries;
}

function readPngDimensions(absPath) {
  const buf = fs.readFileSync(absPath);
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.ok(buf.length >= 24 && buf.subarray(0, 8).equals(sig), `${absPath} must be a valid PNG`);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

test('sw.js PRECACHE is two-way complete with all Phase 1a runtime files', () => {
  const swSource = readText('sw.js');
  const precache = parsePrecacheEntries(swSource);

  assert.ok(precache.length > 0, 'PRECACHE must not be empty');
  assert.equal(new Set(precache).size, precache.length, 'PRECACHE must not contain duplicate entries');

  // 1. Every PRECACHE entry uses relative ./ paths, has no http/https, and exists on disk
  for (const entry of precache) {
    assert.ok(entry.startsWith('./'), `PRECACHE entry must start with "./": ${entry}`);
    assert.ok(!/^https?:\/\//i.test(entry), `PRECACHE entry must not be external URL: ${entry}`);
    assert.ok(!entry.startsWith('./test/'), `PRECACHE must exclude dev/test files: ${entry}`);
    const targetPath = entry === './' ? path.join(ROOT, 'index.html') : path.join(ROOT, entry.slice(2));
    assert.ok(fs.existsSync(targetPath), `PRECACHE entry missing on disk: ${entry}`);
  }

  // 2. Every runtime file on disk is present in PRECACHE
  const expectedRuntimeFiles = [
    './',
    './index.html',
    './manifest.webmanifest',
    ...walkFiles('css'),
    ...walkFiles('js'),
    ...walkFiles('assets'),
    './docs/AI_CONSULTANT_GUIDE.md',
    ...walkFiles('docs/cheatsheets'),
  ];

  const precacheSet = new Set(precache);
  const missingFromPrecache = expectedRuntimeFiles.filter((file) => !precacheSet.has(file));
  assert.deepEqual(
    missingFromPrecache,
    [],
    `Runtime files missing from sw.js PRECACHE: ${missingFromPrecache.join(', ')}`,
  );
});

test('sw.js enforces versioned cache, controlled SKIP_WAITING, and offline navigation fallback', () => {
  const swSource = readText('sw.js');
  assert.match(swSource, /const\s+CACHE_NAME\s*=\s*['"]game-chef-v1['"]/);
  assert.match(swSource, /caches\s*\.match\(\s*['"]\.\/index\.html['"]\s*,\s*\{\s*ignoreSearch:\s*true\s*\}\s*\)/);
  assert.match(swSource, /SKIP_WAITING/);

  // Ensure install handler does not call skipWaiting unconditionally
  const installBlock = swSource.match(/addEventListener\(\s*['"]install['"][\s\S]*?\}\s*\);/);
  assert.ok(installBlock, 'sw.js must have an install listener');
  assert.ok(
    !/skipWaiting\s*\(/.test(installBlock[0]),
    'sw.js install handler must NOT call skipWaiting() unconditionally',
  );
});

test('manifest.webmanifest uses relative paths, includes PNG + SVG icons, and all icons exist on disk', () => {
  const manifest = JSON.parse(readText('manifest.webmanifest'));
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.orientation, 'any');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 4);

  const hasPng192 = manifest.icons.some(
    (icon) => icon.type === 'image/png' && icon.sizes === '192x192',
  );
  const hasPng512 = manifest.icons.some(
    (icon) => icon.type === 'image/png' && icon.sizes === '512x512',
  );
  const hasSvg = manifest.icons.some((icon) => icon.type === 'image/svg+xml');
  assert.ok(hasPng192, 'manifest must include a 192x192 PNG icon');
  assert.ok(hasPng512, 'manifest must include a 512x512 PNG icon');
  assert.ok(hasSvg, 'manifest must include SVG icon(s)');

  for (const icon of manifest.icons) {
    assert.ok(icon.src.startsWith('./'), `Manifest icon src must be relative "./": ${icon.src}`);
    const absPath = path.join(ROOT, icon.src.slice(2));
    assert.ok(fs.existsSync(absPath), `Manifest icon missing on disk: ${icon.src}`);
    if (icon.type === 'image/png') {
      const [w, h] = icon.sizes.split('x').map(Number);
      const dims = readPngDimensions(absPath);
      assert.deepEqual(dims, { width: w, height: h }, `PNG dimensions mismatch for ${icon.src}`);
    }
  }

  // Verify apple-touch-icon.png referenced by index.html
  const appleIconPath = path.join(ROOT, 'assets/icons/apple-touch-icon.png');
  assert.ok(fs.existsSync(appleIconPath), 'apple-touch-icon.png must exist');
  assert.deepEqual(readPngDimensions(appleIconPath), { width: 180, height: 180 });
});

test('zero external http/https asset links in index.html or css, and zero innerHTML/insertAdjacentHTML in js/', () => {
  const html = readText('index.html');
  assert.equal(/https?:\/\//i.test(html), false, 'index.html must not contain external http/https links');

  for (const relCss of walkFiles('css')) {
    const css = readText(relCss.slice(2));
    assert.equal(/https?:\/\//i.test(css), false, `${relCss} must not contain external http/https links`);
  }

  for (const relJs of walkFiles('js')) {
    const code = readText(relJs.slice(2));
    assert.equal(
      /\b(innerHTML|insertAdjacentHTML)\b/.test(code),
      false,
      `${relJs} must not use innerHTML or insertAdjacentHTML`,
    );
  }
});

test('both sample fixtures pass checkGame cleanly under Phase 1a capabilities', () => {
  const catalogRaw = JSON.parse(readText('assets/catalog.json'));
  const catalog = catalogRaw.items || catalogRaw;
  const fixtureFiles = [
    'test/fixtures/sample-jungle-reading.json',
    'test/fixtures/sample-jungle-math-count.json',
  ];

  for (const fixturePath of fixtureFiles) {
    const raw = readText(fixturePath);
    const result = checkGame(raw, { capabilities: CAPABILITIES, catalog });
    assert.equal(
      result.ok,
      true,
      `${fixturePath} should pass checkGame; errors: ${JSON.stringify(result.errors)}`,
    );
    assert.deepEqual(result.errors, [], `${fixturePath} should have zero blocking errors`);
  }
});
