import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';

import {
  LARGE_EXPORT_BYTES,
  applyImport,
  buildFullBackupExport,
  buildSingleGameExport,
  bytesToDataUri,
  dataUriToBytes,
  estimateBackupSizeBytes,
  isLargeExport,
  prepareImport,
} from '../js/engine/backup.js';
import { checkGame } from '../js/engine/checker.js';
import { STORE_NAMES, closeDb, createDbBackupAdapter } from '../js/db.js';

const sampleGameJson = JSON.parse(
  fs.readFileSync(new URL('./fixtures/sample-jungle-math-count.json', import.meta.url), 'utf8'),
);
const catalog = JSON.parse(
  fs.readFileSync(new URL('../assets/catalog.json', import.meta.url), 'utf8'),
);
const validateSampleGame = (gameJson) => checkGame(gameJson, { catalog });

function makePatternBuffer(byteLength, seed = 17) {
  const bytes = new Uint8Array(byteLength);
  for (let i = 0; i < byteLength; i += 1) {
    bytes[i] = (i * 31 + seed) & 0xff;
  }
  return bytes.buffer;
}

function makeGameRecord({
  id = sampleGameJson.id,
  profileId = 'child-1',
  gameJson = sampleGameJson,
  status = 'approved',
  approvedAt = '2026-12-20T10:00:00.000Z',
  approvedHash = 'hash-abc',
} = {}) {
  return {
    id,
    profileId,
    gameJson: structuredClone({ ...gameJson, id }),
    status,
    approvedAt,
    approvedHash,
  };
}

function makeClipRecord({
  id,
  scope = 'game',
  profileId = undefined,
  gameId = sampleGameJson.id,
  bossId = undefined,
  slotKey = 'boss:boss-egg-stomp:intro',
  scriptHash = 'script-1',
  mimeType = 'audio/mp4;codecs=mp4a.40.2',
  byteLength = 1024,
  seed = 11,
  durationMs = 1500,
  updatedAt = '2026-12-20T10:05:00.000Z',
} = {}) {
  return {
    id,
    scope,
    ...(profileId !== undefined ? { profileId } : {}),
    ...(gameId !== undefined ? { gameId } : {}),
    ...(bossId !== undefined ? { bossId } : {}),
    slotKey,
    ...(scriptHash !== undefined ? { scriptHash } : {}),
    mimeType,
    data: makePatternBuffer(byteLength, seed),
    durationMs,
    updatedAt,
  };
}

function cloneStoreRecord(record) {
  if (!record || typeof record !== 'object') return record;
  const copy = { ...record };
  if (record.data instanceof ArrayBuffer) {
    copy.data = record.data.slice(0);
  }
  if (record.gameJson !== undefined) {
    copy.gameJson = structuredClone(record.gameJson);
  }
  return copy;
}

function createMemoryAdapter(initial = {}) {
  const stores = {
    settings: new Map(),
    profiles: new Map(),
    games: new Map(),
    voiceClips: new Map(),
    progress: new Map(),
    playSessions: new Map(),
  };

  if (initial.settings) {
    stores.settings.set(initial.settings.id ?? 'app', cloneStoreRecord(initial.settings));
  }
  for (const name of ['profiles', 'games', 'voiceClips', 'progress', 'playSessions']) {
    for (const row of initial[name] ?? []) {
      stores[name].set(row.id, cloneStoreRecord(row));
    }
  }

  const calls = {
    putSingleGameBundle: 0,
    replaceFullBackup: 0,
    clearedStores: [],
  };

  return {
    stores,
    calls,
    async getExistingIds(storeName) {
      return new Set(stores[storeName].keys());
    },
    async putSingleGameBundle({ games = [], voiceClips = [] } = {}) {
      calls.putSingleGameBundle += 1;
      for (const game of games) {
        stores.games.set(game.id, cloneStoreRecord(game));
      }
      for (const clip of voiceClips) {
        stores.voiceClips.set(clip.id, cloneStoreRecord(clip));
      }
    },
    async replaceFullBackup({
      settings = null,
      profiles = [],
      games = [],
      progress = [],
      playSessions = [],
      voiceClips = [],
    } = {}) {
      calls.replaceFullBackup += 1;
      if (settings && typeof settings === 'object') {
        stores.settings.clear();
        calls.clearedStores.push('settings');
        const copy = cloneStoreRecord(settings);
        delete copy.aiKeyEncryptedOrLocal;
        stores.settings.set(copy.id ?? 'app', { ...copy, id: copy.id ?? 'app' });
      }
      const mapPairs = [
        ['profiles', profiles],
        ['games', games],
        ['voiceClips', voiceClips],
        ['progress', progress],
        ['playSessions', playSessions],
      ];
      for (const [name, rows] of mapPairs) {
        stores[name].clear();
        calls.clearedStores.push(name);
        for (const row of rows) {
          stores[name].set(row.id, cloneStoreRecord(row));
        }
      }
    },
  };
}

function byteLengthOfJson(value) {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}

describe('bytesToDataUri / dataUriToBytes', () => {
  it('round-trips a 120 KB ArrayBuffer with codec-bearing MIME without stack overflow', () => {
    const mime = 'audio/mp4;codecs=mp4a.40.2';
    const original = makePatternBuffer(120 * 1024, 42);
    const uri = bytesToDataUri(original, mime);

    assert.ok(uri.startsWith(`data:${mime};base64,`));

    const decoded = dataUriToBytes(uri);
    assert.equal(decoded.mimeType, mime);
    assert.ok(decoded.data instanceof ArrayBuffer);
    assert.equal(decoded.data.byteLength, original.byteLength);
    assert.deepEqual(new Uint8Array(decoded.data), new Uint8Array(original));
  });

  it('uses fallbackMime when data URI omits MIME type and rejects malformed URIs', () => {
    const raw = makePatternBuffer(16, 3);
    const uri = bytesToDataUri(raw, '');
    const decoded = dataUriToBytes(uri, 'audio/webm;codecs=opus');
    assert.equal(decoded.mimeType, 'audio/webm;codecs=opus');
    assert.deepEqual(new Uint8Array(decoded.data), new Uint8Array(raw));

    assert.throws(() => dataUriToBytes('not-a-data-uri'), /Invalid audio data URI/);
    assert.throws(() => dataUriToBytes('data:audio/mp4;base64,'), /Invalid audio data URI/);
    assert.throws(() => dataUriToBytes(null), /Invalid audio data URI/);
  });

  it('handles Uint8Array subarray views without leaking outer buffer bytes', () => {
    const outer = new Uint8Array([9, 9, 1, 2, 3, 4, 8, 8]);
    const slice = outer.subarray(2, 6);
    const uri = bytesToDataUri(slice, 'audio/mp4');
    const decoded = dataUriToBytes(uri);
    assert.deepEqual(new Uint8Array(decoded.data), new Uint8Array([1, 2, 3, 4]));
  });
});

describe('export defaults and size estimation', () => {
  const gameA = makeGameRecord({ id: 'game-a' });
  const gameB = makeGameRecord({ id: 'game-b' });
  const clipGameA = makeClipRecord({ id: 'clip-a', scope: 'game', gameId: 'game-a', byteLength: 2048 });
  const clipGameB = makeClipRecord({ id: 'clip-b', scope: 'game', gameId: 'game-b', byteLength: 2048 });
  const clipChild = makeClipRecord({
    id: 'clip-child',
    scope: 'child',
    profileId: 'child-1',
    gameId: undefined,
    slotKey: 'greeting',
    byteLength: 1024,
  });
  const clipFamily = makeClipRecord({
    id: 'clip-family',
    scope: 'family',
    gameId: undefined,
    slotKey: 'phoneme:s',
    byteLength: 512,
  });
  const allClips = [clipGameA, clipGameB, clipChild, clipFamily];

  it('buildSingleGameExport omits voice clips by default', () => {
    const exported = buildSingleGameExport({ game: gameA, voiceClips: allClips });
    assert.equal(exported.kind, 'single-game');
    assert.deepEqual(exported.voiceClips, []);
    assert.equal(exported.game.id, 'game-a');
  });

  it('buildSingleGameExport embeds only matching game-scoped clips when includeVoices is true', () => {
    const exported = buildSingleGameExport({
      game: gameA,
      voiceClips: allClips,
      includeVoices: true,
    });
    assert.equal(exported.voiceClips.length, 1);
    assert.equal(exported.voiceClips[0].id, 'clip-a');
    assert.equal(exported.voiceClips[0].mimeType, clipGameA.mimeType);
    assert.equal(exported.voiceClips[0].scope, 'game');
    assert.equal(exported.voiceClips[0].slotKey, clipGameA.slotKey);
    assert.equal(typeof exported.voiceClips[0].dataUri, 'string');
    assert.equal('data' in exported.voiceClips[0], false);
  });

  it('buildSingleGameExport guards game.id fallback to game.gameJson.id', () => {
    const bareWrapper = { gameJson: structuredClone({ ...sampleGameJson, id: 'game-a' }) };
    const exported = buildSingleGameExport({
      game: bareWrapper,
      voiceClips: allClips,
      includeVoices: true,
    });
    assert.deepEqual(
      exported.voiceClips.map((c) => c.id),
      ['clip-a'],
    );
  });

  it('buildFullBackupExport includes all voice clips by default and strips aiKeyEncryptedOrLocal without mutating input', () => {
    const settings = {
      id: 'app',
      pinHash: 'pin-hash',
      lastActiveChildId: 'child-1',
      aiProvider: 'none',
      aiKeyEncryptedOrLocal: 'secret-local-key',
      aiTermsClearedAck: false,
      createdAt: '2026-12-01T00:00:00.000Z',
    };
    const exported = buildFullBackupExport({
      settings,
      profiles: [{ id: 'child-1', nickname: 'Ada', dailyLimitMinutes: 30 }],
      games: [gameA, gameB],
      progress: [{ id: 'child-1:game-a', levelStats: {} }],
      playSessions: [{ id: 'child-1:2026-12-28', activePlaySeconds: 120, bonusMinutesGranted: 0 }],
      voiceClips: allClips,
    });

    assert.equal(exported.kind, 'full-backup');
    assert.equal(exported.voiceClips.length, allClips.length);
    assert.deepEqual(
      exported.voiceClips.map((c) => c.id),
      ['clip-a', 'clip-b', 'clip-child', 'clip-family'],
    );
    assert.equal('aiKeyEncryptedOrLocal' in exported.settings, false);
    assert.equal(settings.aiKeyEncryptedOrLocal, 'secret-local-key');
  });

  it('buildFullBackupExport allows turning voices off while still stripping aiKeyEncryptedOrLocal', () => {
    const settings = { id: 'app', pinHash: 'p', aiKeyEncryptedOrLocal: 'secret' };
    const exported = buildFullBackupExport({
      settings,
      profiles: [],
      games: [gameA],
      progress: [],
      playSessions: [],
      voiceClips: allClips,
      includeVoices: false,
    });
    assert.deepEqual(exported.voiceClips, []);
    assert.equal('aiKeyEncryptedOrLocal' in exported.settings, false);
  });

  it('isLargeExport returns true strictly above 5 MB', () => {
    assert.equal(LARGE_EXPORT_BYTES, 5 * 1024 * 1024);
    assert.equal(isLargeExport(0), false);
    assert.equal(isLargeExport(LARGE_EXPORT_BYTES - 1), false);
    assert.equal(isLargeExport(LARGE_EXPORT_BYTES), false);
    assert.equal(isLargeExport(LARGE_EXPORT_BYTES + 1), true);
  });

  it('estimateBackupSizeBytes accurately estimates JSON size with and without voice clips', () => {
    const largeClip = makeClipRecord({ id: 'big-clip', gameId: 'game-a', byteLength: 120 * 1024 });
    const profiles = [{ id: 'child-1', nickname: 'Ada', dailyLimitMinutes: 30 }];
    const progress = [{ id: 'child-1:game-a', levelStats: {} }];
    const exportedAt = '2026-12-28T12:00:00.000Z';

    const actualNoVoices = byteLengthOfJson(
      buildFullBackupExport({
        settings: null,
        profiles,
        games: [gameA],
        progress,
        playSessions: [],
        voiceClips: [largeClip],
        includeVoices: false,
        exportedAt,
      }),
    );
    const estNoVoices = estimateBackupSizeBytes({
      games: [gameA],
      profiles,
      progress,
      voiceClips: [largeClip],
      includeVoices: false,
    });

    const actualWithVoices = byteLengthOfJson(
      buildFullBackupExport({
        settings: null,
        profiles,
        games: [gameA],
        progress,
        playSessions: [],
        voiceClips: [largeClip],
        includeVoices: true,
        exportedAt,
      }),
    );
    const estWithVoices = estimateBackupSizeBytes({
      games: [gameA],
      profiles,
      progress,
      voiceClips: [largeClip],
      includeVoices: true,
    });

    assert.ok(estWithVoices > estNoVoices + 150_000);
    assert.ok(Math.abs(estNoVoices - actualNoVoices) / actualNoVoices < 0.15);
    assert.ok(Math.abs(estWithVoices - actualWithVoices) / actualWithVoices < 0.02);

    const fourMbClip = makeClipRecord({ id: 'four-mb', gameId: 'game-a', byteLength: 4 * 1024 * 1024 });
    const estFourMb = estimateBackupSizeBytes({
      games: [gameA],
      profiles,
      progress,
      voiceClips: [fourMbClip],
      includeVoices: true,
    });
    assert.equal(isLargeExport(estFourMb), true);
  });
});

describe('prepareImport and applyImport', () => {
  it('single-game import preserves existing adapter data, ignores foreign clips, and forces needs-review', async () => {
    const existingGame = makeGameRecord({ id: 'existing-game', status: 'approved' });
    const existingClip = makeClipRecord({ id: 'existing-clip', gameId: 'existing-game' });
    const adapter = createMemoryAdapter({
      settings: { id: 'app', pinHash: 'local-pin' },
      profiles: [{ id: 'child-1', nickname: 'Ada' }],
      games: [existingGame],
      voiceClips: [existingClip],
      progress: [{ id: 'child-1:existing-game', levelStats: { l1: { bossCleared: true } } }],
    });

    const incomingGame = makeGameRecord({
      id: 'friend-game',
      status: 'approved',
      approvedAt: '2026-12-25T00:00:00.000Z',
      approvedHash: 'should-be-cleared',
    });
    const friendClip = makeClipRecord({ id: 'friend-clip', scope: 'game', gameId: 'friend-game', byteLength: 2048 });
    const payload = buildSingleGameExport({
      game: incomingGame,
      voiceClips: [friendClip],
      includeVoices: true,
    });
    // Tamper with payload to attempt injecting a family clip
    payload.voiceClips.push({
      id: 'tampered-family',
      scope: 'family',
      slotKey: 'phoneme:a',
      mimeType: 'audio/mp4',
      dataUri: bytesToDataUri(makePatternBuffer(128, 7), 'audio/mp4'),
    });

    const prepared = await prepareImport(payload, {
      mode: 'single-game',
      confirmOwnBackup: true, // MUST still demote on single-game import!
      validateGame: validateSampleGame,
    });

    assert.equal(prepared.ok, true);
    assert.equal(prepared.games.length, 1);
    assert.equal(prepared.games[0].status, 'needs-review');
    assert.equal(prepared.games[0].approvedAt, null);
    assert.equal(prepared.games[0].approvedHash, null);
    assert.deepEqual(
      prepared.voiceClips.map((c) => c.id),
      ['friend-clip'],
    );
    assert.ok(prepared.voiceClips[0].data instanceof ArrayBuffer);
    assert.equal('dataUri' in prepared.voiceClips[0], false);

    const summary = await applyImport(adapter, prepared, { mode: 'single-game' });
    assert.deepEqual(summary, { writtenGames: 1, writtenClips: 1 });
    assert.equal(adapter.calls.clearedStores.length, 0);
    assert.equal(adapter.calls.replaceFullBackup, 0);
    assert.equal(adapter.stores.games.has('existing-game'), true);
    assert.equal(adapter.stores.games.get('existing-game').status, 'approved');
    assert.equal(adapter.stores.voiceClips.has('existing-clip'), true);
    assert.equal(adapter.stores.games.get('friend-game').status, 'needs-review');
    assert.equal(adapter.stores.voiceClips.has('friend-clip'), true);
    assert.equal(adapter.stores.voiceClips.has('tampered-family'), false);
    assert.equal(adapter.stores.settings.get('app').pinHash, 'local-pin');
  });

  it('single-game import respects overwriteIds when a game ID already exists', async () => {
    const existing = makeGameRecord({ id: 'shared-id', status: 'approved' });
    existing.gameJson.title = 'Original Title';
    const existingClip = makeClipRecord({ id: 'clip-1', gameId: 'shared-id', seed: 1 });
    const adapter = createMemoryAdapter({ games: [existing], voiceClips: [existingClip] });

    const incoming = makeGameRecord({ id: 'shared-id', status: 'approved' });
    incoming.gameJson.title = 'Updated Title';
    const incomingClip = makeClipRecord({ id: 'clip-1', gameId: 'shared-id', seed: 99 });
    const payload = buildSingleGameExport({
      game: incoming,
      voiceClips: [incomingClip],
      includeVoices: true,
    });

    const prepared = await prepareImport(payload, {
      mode: 'single-game',
      validateGame: validateSampleGame,
    });
    assert.equal(prepared.ok, true);

    const skipped = await applyImport(adapter, prepared, {
      mode: 'single-game',
      overwriteIds: new Set(),
    });
    assert.deepEqual(skipped, { writtenGames: 0, writtenClips: 0 });
    assert.equal(adapter.stores.games.get('shared-id').gameJson.title, 'Original Title');
    assert.deepEqual(
      new Uint8Array(adapter.stores.voiceClips.get('clip-1').data),
      new Uint8Array(existingClip.data),
    );

    const overwritten = await applyImport(adapter, prepared, {
      mode: 'single-game',
      overwriteIds: ['shared-id'],
    });
    assert.deepEqual(overwritten, { writtenGames: 1, writtenClips: 1 });
    assert.equal(adapter.stores.games.get('shared-id').gameJson.title, 'Updated Title');
    assert.equal(adapter.stores.games.get('shared-id').status, 'needs-review');
    assert.deepEqual(
      new Uint8Array(adapter.stores.voiceClips.get('clip-1').data),
      new Uint8Array(incomingClip.data),
    );
  });

  it('full backup restore works onto empty adapter with/without voices and gates approval on confirmOwnBackup', async () => {
    const game = makeGameRecord({ id: 'g-1', status: 'approved' });
    const clipChild = makeClipRecord({
      id: 'c-child',
      scope: 'child',
      profileId: 'child-1',
      gameId: undefined,
      slotKey: 'cheer:0',
    });
    const backupWithVoices = buildFullBackupExport({
      settings: { id: 'app', pinHash: 'restored-pin', aiKeyEncryptedOrLocal: 'leaked' },
      profiles: [{ id: 'child-1', nickname: 'Ada', dailyLimitMinutes: 25 }],
      games: [game],
      progress: [{ id: 'child-1:g-1', levelStats: {} }],
      playSessions: [{ id: 'child-1:2026-12-28', activePlaySeconds: 300, bonusMinutesGranted: 0 }],
      voiceClips: [clipChild],
      includeVoices: true,
    });
    // Simulate a crafted backup trying to sneak an API key in during import
    backupWithVoices.settings.aiKeyEncryptedOrLocal = 'sneaky-import-key';

    // Without confirmOwnBackup -> demotes games to needs-review
    const preparedUnconfirmed = await prepareImport(backupWithVoices, {
      mode: 'full-backup',
      confirmOwnBackup: false,
      validateGame: validateSampleGame,
    });
    assert.equal(preparedUnconfirmed.ok, true);
    assert.equal(preparedUnconfirmed.games[0].status, 'needs-review');
    assert.equal(preparedUnconfirmed.games[0].approvedAt, null);
    assert.equal(preparedUnconfirmed.games[0].approvedHash, null);
    assert.equal('aiKeyEncryptedOrLocal' in preparedUnconfirmed.settings, false);

    const adapter1 = createMemoryAdapter();
    const res1 = await applyImport(adapter1, preparedUnconfirmed, { mode: 'full-backup' });
    assert.deepEqual(res1, { writtenGames: 1, writtenClips: 1 });
    assert.equal(adapter1.stores.games.get('g-1').status, 'needs-review');
    assert.equal(adapter1.stores.voiceClips.size, 1);
    assert.equal(adapter1.stores.profiles.get('child-1').nickname, 'Ada');
    assert.equal(adapter1.stores.progress.has('child-1:g-1'), true);
    assert.equal(adapter1.stores.playSessions.has('child-1:2026-12-28'), true);
    assert.equal('aiKeyEncryptedOrLocal' in adapter1.stores.settings.get('app'), false);

    // With confirmOwnBackup: true -> preserves approved status
    const preparedConfirmed = await prepareImport(backupWithVoices, {
      mode: 'full-backup',
      confirmOwnBackup: true,
      validateGame: validateSampleGame,
    });
    assert.equal(preparedConfirmed.ok, true);
    assert.equal(preparedConfirmed.games[0].status, 'approved');
    assert.equal(preparedConfirmed.games[0].approvedAt, game.approvedAt);
    assert.equal(preparedConfirmed.games[0].approvedHash, game.approvedHash);

    const adapter2 = createMemoryAdapter();
    await applyImport(adapter2, preparedConfirmed, { mode: 'full-backup' });
    assert.equal(adapter2.stores.games.get('g-1').status, 'approved');

    // Without voices
    const backupNoVoices = buildFullBackupExport({
      settings: null,
      profiles: [{ id: 'child-1', nickname: 'Ada' }],
      games: [game],
      progress: [],
      playSessions: [],
      voiceClips: [clipChild],
      includeVoices: false,
    });
    const preparedNoVoices = await prepareImport(JSON.stringify(backupNoVoices), {
      mode: 'full-backup',
      confirmOwnBackup: true,
      validateGame: validateSampleGame,
    });
    const adapter3 = createMemoryAdapter({
      settings: { id: 'app', pinHash: 'keep-my-pin' },
    });
    const res3 = await applyImport(adapter3, preparedNoVoices, { mode: 'full-backup' });
    assert.deepEqual(res3, { writtenGames: 1, writtenClips: 0 });
    assert.equal(adapter3.stores.voiceClips.size, 0);
    assert.equal(adapter3.stores.settings.get('app').pinHash, 'keep-my-pin');
  });

  it('skips undecodable cross-OS clips, passes detached-safe copies, and reports incompatibleClips on BOTH modes', async () => {
    const game = makeGameRecord({ id: 'g-audio' });
    const goodClip = makeClipRecord({
      id: 'good-mp4',
      scope: 'game',
      gameId: 'g-audio',
      slotKey: 'boss:boss-egg-stomp:intro',
      mimeType: 'audio/mp4;codecs=mp4a.40.2',
      byteLength: 512,
      seed: 21,
    });
    const badWebm = makeClipRecord({
      id: 'bad-webm',
      scope: 'game',
      gameId: 'g-audio',
      slotKey: 'boss:boss-egg-stomp:win',
      mimeType: 'audio/webm;codecs=opus',
      byteLength: 512,
      seed: 22,
    });
    const falseClip = makeClipRecord({
      id: 'bad-false',
      scope: 'game',
      gameId: 'g-audio',
      slotKey: 'boss:boss-egg-stomp:kindLoss',
      mimeType: 'audio/ogg;codecs=opus',
      byteLength: 512,
      seed: 23,
    });

    const decodeAudio = async (ab, mimeType) => {
      // Simulate AudioContext.decodeAudioData mutating/detaching the provided copy
      new Uint8Array(ab).fill(0);
      if (mimeType === 'audio/webm;codecs=opus') {
        throw new Error('EncodingError: Unable to decode audio data');
      }
      if (mimeType === 'audio/ogg;codecs=opus') {
        return false;
      }
      return true;
    };

    const singlePayload = buildSingleGameExport({
      game,
      voiceClips: [goodClip, badWebm, falseClip],
      includeVoices: true,
    });
    singlePayload.voiceClips.push({
      id: 'corrupt-b64',
      scope: 'game',
      gameId: 'g-audio',
      slotKey: 'cheer:0',
      mimeType: 'audio/mp4',
      dataUri: 'not-valid-data-uri',
    });

    const singlePrepared = await prepareImport(singlePayload, {
      mode: 'single-game',
      validateGame: validateSampleGame,
      decodeAudio,
    });
    assert.equal(singlePrepared.ok, true);
    assert.deepEqual(
      singlePrepared.voiceClips.map((c) => c.id),
      ['good-mp4'],
    );
    assert.deepEqual(
      new Uint8Array(singlePrepared.voiceClips[0].data),
      new Uint8Array(goodClip.data),
    );
    assert.deepEqual(singlePrepared.incompatibleClips, [
      { id: 'corrupt-b64', slotKey: 'cheer:0', mimeType: 'audio/mp4' },
      { id: 'bad-webm', slotKey: 'boss:boss-egg-stomp:win', mimeType: 'audio/webm;codecs=opus' },
      { id: 'bad-false', slotKey: 'boss:boss-egg-stomp:kindLoss', mimeType: 'audio/ogg;codecs=opus' },
    ]);

    const fullPayload = buildFullBackupExport({
      settings: null,
      profiles: [],
      games: [game],
      progress: [],
      playSessions: [],
      voiceClips: [goodClip, badWebm, falseClip],
      includeVoices: true,
    });
    const fullPrepared = await prepareImport(fullPayload, {
      mode: 'full-backup',
      confirmOwnBackup: true,
      validateGame: validateSampleGame,
      decodeAudio,
    });
    assert.equal(fullPrepared.ok, true);
    assert.deepEqual(
      fullPrepared.voiceClips.map((c) => c.id),
      ['good-mp4'],
    );
    assert.deepEqual(
      new Uint8Array(fullPrepared.voiceClips[0].data),
      new Uint8Array(goodClip.data),
    );
    assert.deepEqual(fullPrepared.incompatibleClips, [
      { id: 'bad-webm', slotKey: 'boss:boss-egg-stomp:win', mimeType: 'audio/webm;codecs=opus' },
      { id: 'bad-false', slotKey: 'boss:boss-egg-stomp:kindLoss', mimeType: 'audio/ogg;codecs=opus' },
    ]);
  });

  it('aborts prepareImport with ok: false on invalid game JSON before any adapter write', async () => {
    const invalidGame = makeGameRecord({ id: 'broken-game' });
    invalidGame.gameJson.phases[0].levels[0].generate = { from: 1, to: 5, artKeys: ['egg'] }; // < 15 items

    const payload = buildSingleGameExport({ game: invalidGame });
    let decodeCalled = false;
    const prepared = await prepareImport(payload, {
      mode: 'single-game',
      validateGame: validateSampleGame,
      decodeAudio: async () => {
        decodeCalled = true;
        return true;
      },
    });

    assert.equal(prepared.ok, false);
    assert.ok(prepared.errors.length > 0);
    assert.equal(decodeCalled, false);

    const adapter = createMemoryAdapter({ games: [makeGameRecord({ id: 'safe-game' })] });
    await assert.rejects(() => applyImport(adapter, prepared, { mode: 'single-game' }));
    assert.equal(adapter.calls.putSingleGameBundle, 0);
    assert.equal(adapter.calls.replaceFullBackup, 0);
    assert.equal(adapter.stores.games.has('safe-game'), true);
    assert.equal(adapter.stores.games.has('broken-game'), false);
  });

  it('rejects mismatched import mode, invalid JSON strings, and throwing validators cleanly', async () => {
    const game = makeGameRecord({ id: 'g-1' });
    const singlePayload = buildSingleGameExport({ game });
    const fullPayload = buildFullBackupExport({
      settings: null,
      profiles: [],
      games: [game],
      progress: [],
      playSessions: [],
      voiceClips: [],
    });

    const badMode = await prepareImport(singlePayload, { mode: 'bogus', validateGame: validateSampleGame });
    assert.equal(badMode.ok, false);
    assert.equal(badMode.errors[0].code, 'INVALID_IMPORT_MODE');

    const mismatch1 = await prepareImport(fullPayload, { mode: 'single-game', validateGame: validateSampleGame });
    assert.equal(mismatch1.ok, false);

    const mismatch2 = await prepareImport(singlePayload, { mode: 'full-backup', validateGame: validateSampleGame });
    assert.equal(mismatch2.ok, false);

    const badJson = await prepareImport('{not valid json', { mode: 'single-game', validateGame: validateSampleGame });
    assert.equal(badJson.ok, false);
    assert.equal(badJson.errors[0].code, 'INVALID_JSON');

    const throwing = await prepareImport(singlePayload, {
      mode: 'single-game',
      validateGame: () => {
        throw new Error('Validator exploded');
      },
    });
    assert.equal(throwing.ok, false);
    assert.match(throwing.errors[0].message, /Validator exploded/);
  });

  it('rejects unrelated or malformed full-backup payloads and rows missing string ids', async () => {
    const emptyObj = await prepareImport({}, { mode: 'full-backup', validateGame: validateSampleGame });
    assert.equal(emptyObj.ok, false);
    assert.equal(emptyObj.errors[0].code, 'INVALID_BACKUP_KIND');

    const wrongKind = await prepareImport(
      { kind: 'other-export', games: [] },
      { mode: 'full-backup', validateGame: validateSampleGame },
    );
    assert.equal(wrongKind.ok, false);
    assert.equal(wrongKind.errors[0].code, 'INVALID_BACKUP_KIND');

    const nonArrayGames = await prepareImport(
      { kind: 'full-backup', games: 'oops' },
      { mode: 'full-backup', validateGame: validateSampleGame },
    );
    assert.equal(nonArrayGames.ok, false);
    assert.equal(nonArrayGames.errors[0].code, 'INVALID_BACKUP_PAYLOAD');
    assert.equal(nonArrayGames.errors[0].path, '$.games');

    const nonArrayCollections = await prepareImport(
      {
        kind: 'full-backup',
        games: [],
        profiles: 'bad',
        progress: {},
        playSessions: 42,
        voiceClips: null,
      },
      { mode: 'full-backup', validateGame: validateSampleGame },
    );
    assert.equal(nonArrayCollections.ok, false);
    assert.deepEqual(
      nonArrayCollections.errors.map((e) => e.path),
      ['$.profiles', '$.progress', '$.playSessions', '$.voiceClips'],
    );

    const badRowIds = await prepareImport(
      {
        kind: 'full-backup',
        games: [],
        profiles: [{ nickname: 'Ada' }, null],
        progress: [{ id: '' }],
        playSessions: [{ id: 123 }],
      },
      { mode: 'full-backup', validateGame: validateSampleGame },
    );
    assert.equal(badRowIds.ok, false);
    assert.deepEqual(
      badRowIds.errors.map((e) => e.code),
      ['MISSING_RECORD_ID', 'INVALID_RECORD', 'MISSING_RECORD_ID', 'MISSING_RECORD_ID'],
    );
  });

  it('rejects voice clips missing a valid string id before decodeAudio or adapter write', async () => {
    const game = makeGameRecord({ id: 'g-clip-id' });
    const dataUri = bytesToDataUri(makePatternBuffer(64, 5), 'audio/mp4');
    let decodeCalled = false;
    const decodeAudio = async () => {
      decodeCalled = true;
      return true;
    };

    const singlePayload = buildSingleGameExport({ game });
    singlePayload.voiceClips = [
      { scope: 'game', gameId: 'g-clip-id', slotKey: 'boss:b:intro', mimeType: 'audio/mp4', dataUri },
    ];
    const singlePrepared = await prepareImport(singlePayload, {
      mode: 'single-game',
      validateGame: validateSampleGame,
      decodeAudio,
    });
    assert.equal(singlePrepared.ok, false);
    assert.equal(singlePrepared.errors[0].code, 'MISSING_CLIP_ID');
    assert.equal(decodeCalled, false);

    const fullPayload = buildFullBackupExport({
      settings: null,
      profiles: [],
      games: [game],
      progress: [],
      playSessions: [],
      voiceClips: [],
    });
    fullPayload.voiceClips = [
      { id: '', scope: 'family', slotKey: 'phoneme:a', mimeType: 'audio/mp4', dataUri },
      'not-an-object',
    ];
    const fullPrepared = await prepareImport(fullPayload, {
      mode: 'full-backup',
      validateGame: validateSampleGame,
      decodeAudio,
    });
    assert.equal(fullPrepared.ok, false);
    assert.deepEqual(
      fullPrepared.errors.map((e) => e.code),
      ['MISSING_CLIP_ID', 'INVALID_VOICE_CLIP'],
    );
    assert.equal(decodeCalled, false);
  });

  it('throws in applyImport when mode contradicts prepared.mode without modifying adapter data', async () => {
    const existingGame = makeGameRecord({ id: 'keep-me', status: 'approved' });
    const existingProfile = { id: 'child-keep', nickname: 'Ada' };
    const adapter = createMemoryAdapter({
      settings: { id: 'app', pinHash: 'keep-pin' },
      profiles: [existingProfile],
      games: [existingGame],
    });

    const singlePrepared = await prepareImport(
      buildSingleGameExport({ game: makeGameRecord({ id: 'incoming' }) }),
      { mode: 'single-game', validateGame: validateSampleGame },
    );
    assert.equal(singlePrepared.ok, true);

    await assert.rejects(
      () => applyImport(adapter, singlePrepared, { mode: 'full-backup' }),
      /mode mismatch/i,
    );
    assert.equal(adapter.calls.replaceFullBackup, 0);
    assert.equal(adapter.calls.putSingleGameBundle, 0);
    assert.equal(adapter.stores.games.has('keep-me'), true);
    assert.equal(adapter.stores.profiles.has('child-keep'), true);
    assert.equal(adapter.stores.settings.get('app').pinHash, 'keep-pin');

    const fullPrepared = await prepareImport(
      buildFullBackupExport({
        settings: null,
        profiles: [],
        games: [makeGameRecord({ id: 'incoming-full' })],
        progress: [],
        playSessions: [],
        voiceClips: [],
      }),
      { mode: 'full-backup', validateGame: validateSampleGame },
    );
    await assert.rejects(
      () => applyImport(adapter, fullPrepared, { mode: 'single-game' }),
      /mode mismatch/i,
    );
    assert.equal(adapter.calls.replaceFullBackup, 0);
    assert.equal(adapter.calls.putSingleGameBundle, 0);
  });
});

describe('db backup adapter pre-validation and transaction abort rollback', () => {
  it('pre-validates entity rows and aborts readwrite transaction on sync put errors', async () => {
    const originalIndexedDb = globalThis.indexedDB;
    const stores = new Map(STORE_NAMES.map((name) => [name, new Map()]));
    stores.get('games').set('existing', { id: 'existing', status: 'approved' });
    stores.get('profiles').set('p-keep', { id: 'p-keep', nickname: 'Ada' });

    let openCount = 0;
    let throwOnPutId = null;
    let abortedCount = 0;

    globalThis.indexedDB = {
      open() {
        openCount += 1;
        const req = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
        queueMicrotask(() => {
          req.result = {
            objectStoreNames: { contains: (s) => stores.has(s) },
            createObjectStore: (s) => stores.set(s, new Map()),
            close() {},
            onversionchange: null,
            onclose: null,
            transaction(names) {
              const staged = new Map(
                (Array.isArray(names) ? names : [names]).map((n) => [n, new Map(stores.get(n))]),
              );
              let aborted = false;
              const tx = {
                error: null,
                oncomplete: null,
                onerror: null,
                onabort: null,
                abort() {
                  aborted = true;
                  abortedCount += 1;
                },
                objectStore(storeName) {
                  const target = staged.get(storeName);
                  return {
                    clear() {
                      target.clear();
                    },
                    put(row) {
                      if (row?.id === throwOnPutId) {
                        const err = new Error('Simulated DataCloneError');
                        err.name = 'DataCloneError';
                        throw err;
                      }
                      target.set(row.id, row);
                    },
                  };
                },
              };
              queueMicrotask(() => {
                if (aborted) {
                  tx.onabort?.();
                  return;
                }
                for (const [storeName, map] of staged.entries()) {
                  stores.set(storeName, map);
                }
                tx.oncomplete?.();
              });
              return tx;
            },
          };
          req.onsuccess?.();
        });
        return req;
      },
    };

    try {
      const adapter = createDbBackupAdapter();

      // Pre-validation rejects bad rows before even opening IndexedDB.
      await assert.rejects(
        () => adapter.replaceFullBackup({ profiles: [{ nickname: 'NoId' }] }),
        /non-empty string id/i,
      );
      await assert.rejects(
        () => adapter.putSingleGameBundle({ games: [{ title: 'NoId' }] }),
        /non-empty string id/i,
      );
      assert.equal(openCount, 0);

      // Sync error during replaceFullBackup put() after clear() must abort and keep existing data.
      throwOnPutId = 'boom-game';
      await assert.rejects(
        () => adapter.replaceFullBackup({
          settings: { id: 'app', pinHash: 'new' },
          profiles: [{ id: 'p-new', nickname: 'Sam' }],
          games: [{ id: 'boom-game', gameJson: {} }],
          progress: [],
          playSessions: [],
          voiceClips: [],
        }),
        /DataCloneError/,
      );
      assert.equal(abortedCount, 1);
      assert.equal(stores.get('games').has('existing'), true);
      assert.equal(stores.get('profiles').has('p-keep'), true);
      assert.equal(stores.get('profiles').has('p-new'), false);

      // Sync error during putSingleGameBundle put() must also abort cleanly.
      await assert.rejects(
        () => adapter.putSingleGameBundle({
          games: [{ id: 'g-ok' }, { id: 'boom-game' }],
          voiceClips: [],
        }),
        /DataCloneError/,
      );
      assert.equal(abortedCount, 2);
      assert.equal(stores.get('games').has('g-ok'), false);
      assert.equal(stores.get('games').has('existing'), true);
    } finally {
      await closeDb();
      globalThis.indexedDB = originalIndexedDb;
    }
  });
});
