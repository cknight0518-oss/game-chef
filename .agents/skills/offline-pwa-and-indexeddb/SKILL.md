---
name: offline-pwa-and-indexeddb
description: Use when implementing or debugging zero-build static PWAs, Service Worker precaching, IndexedDB binary storage, navigator.storage.persist, or JSON backup and restore with embedded audio clips.
---

# Offline PWA & IndexedDB

**Core principle:** Offline-first family data must survive Airplane Mode, browser cache eviction, subpath hosting, and clean-device restores without ever losing games or parent voices.

## Service Worker (`sw.js`) & Manifest

- Use **relative `./` paths** in both `manifest.webmanifest` (`start_url: "./"`, `scope: "./"`) and `sw.js` `PRECACHE` so root and subpath hosting (e.g., GitHub Pages) both work.
- Use a versioned cache name (`game-chef-v1`), deleting old caches in `activate`. Zero external runtime requests (no CDN scripts or Google Fonts).
- `cache.addAll(PRECACHE)` is atomic (one 404 aborts install). Add a two-way `node --test` check verifying every `PRECACHE` path exists on disk **and** every runtime app file (`index.html`, `manifest.webmanifest`, `css/`, `js/`, `assets/`, required `docs/`) is listed in `PRECACHE`. Include both PNG (`192x192`, `512x512`, `apple-touch-icon.png`) and SVG app icons in `manifest.webmanifest`.
- Match navigations with `caches.match('./index.html', { ignoreSearch: true }).then(r => r || fetch(e.request))` so query params (`?source=pwa`) still load offline and cold cache misses recover cleanly.
- **Controlled updates:** Do **not** call `skipWaiting()` unconditionally in `install` (mixing old/new ES modules mid-session breaks). Post `'SKIP_WAITING'` from Parent Studio when idle, then reload on `controllerchange`.
- **Safari `206 Range` audio quirk:** Play precached audio via `fetch()` + `AudioContext.decodeAudioData()`, not `<audio src="...">`.

## IndexedDB (`js/db.js`) & Eviction Protection

- Database `game-chef-db` with 6 stores (`keyPath: 'id'`): `settings`, `profiles`, `games`, `voiceClips`, `progress`, `playSessions`.
- Store voice clip bytes as **`data: ArrayBuffer` + `mimeType`** (`SPEC.md` §5.8 sketches `blob`; use `data: ArrayBuffer` internally to avoid Safari IDB `Blob` invalidation bugs, aligned with `browser-audio-and-phonics`).
- Never `await` non-IDB async calls inside a transaction (causes `TransactionInactiveError`).
- Handle `db.onversionchange` (close DB & clear cached promise), `req.onblocked` (tell parent to close other tabs), and `QuotaExceededError`.
- Call `navigator.storage.persist()` **after the parent saves their first game or recording**—not on cold load. If declined, show plain-English guidance recommending Add to Home Screen + making a backup.
- Track `lastBackupAt` and `hasUnsavedBackupChanges` in `settings` to show a quiet **Back up now** card strictly on Parent Studio Home (`P1`)—never pop-ups, never on child screens.

## Pure-Testable Backup, Export & Import (`js/engine/backup.js`)

- **Decouple pure serialization/validation from IDB I/O** (inject reader/writer callbacks) so `test/backup.test.js` runs in pure `node --test` with an in-memory adapter.
- Use **chunked `0x8000` `String.fromCharCode`** for `btoa` (avoids stack overflow on clips >64 KB) and a **codec-preserving regex** (`^data:([^,]*);base64,(.+)$`). Decode synchronously **before** opening the atomic `readwrite` transaction.
- Strip local API keys (`aiKeyEncryptedOrLocal`) on export. Include voice clips **ON by default** in full family backups and **OFF by default** in single-game exports (toggleable for both; show estimated MB and amber warning if >5 MB).
- On **any import containing voice clips** (single-game or full backup), verify clips with `decodeAudioData(ab.slice(0))` before writing and flag incompatible cross-OS clips gracefully instead of failing silently.
- **Two distinct import modes — NEVER call `store.clear()` on single-game import:**
  1. **Single-game import:** Validate via Checker, ask before overwriting an existing game ID, write **only** that game (+ its voice clips), and **force `status: "needs-review"`, `approvedAt: null`, `approvedHash: null`** so children cannot see or play it until approved.
  2. **Full family backup restore:** Validate every game, confirm before overwriting non-empty data, require explicit parent confirmation (*"This is my own family backup"*) to keep prior `approved` status (else demote all games to `needs-review`), and write atomically.

```js
export function bytesToDataUri(buf, mime = 'audio/mp4') {
  const bytes = new Uint8Array(buf); let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return `data:${mime};base64,${btoa(bin)}`;
}
export function dataUriToBytes(uri, fallbackMime = 'audio/mp4') {
  const m = /^data:([^,]*);base64,(.+)$/.exec(uri);
  if (!m) throw new Error('Invalid audio data URI');
  const bin = atob(m[2]), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { data: bytes.buffer, mimeType: m[1] || fallbackMime };
}
export function prepareImportGames(games, { mode, confirmOwnBackup, validateGame }) {
  return games.map((g) => {
    validateGame(g.gameJson);
    const keep = mode === 'full-backup' && confirmOwnBackup;
    return keep ? g : { ...g, status: 'needs-review', approvedAt: null, approvedHash: null };
  });
}
```

## Common Mistakes

- Using root-absolute `/js/main.js` paths in `sw.js` or `manifest.webmanifest` → breaks subpath hosting.
- Calling `store.clear()` during single-game import → wipes sibling/existing games and voices.
- Using `btoa(String.fromCharCode(...bytes))` without chunking → `RangeError` stack overflow on audio clips.
- Exporting raw API keys or trusting imported `approved` status without parent confirmation.
- Decoding base64 or awaiting `fetch(dataUri)` inside an IndexedDB transaction → transaction auto-commits.
