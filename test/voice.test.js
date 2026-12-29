import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  MAX_CLIP_MS,
  MIN_CLIP_MS,
  CODEC_PRIORITY,
  EVERYDAY_SLOTS,
  voiceClipId,
  computeScriptHash,
  pickMediaRecorderMimeType,
  resolveEverydayClip,
  pickNextCheerSlot,
  resolveBossClip,
  resolvePhonemeClip,
  createVoiceRecorder,
} from '../js/audio/voice-studio.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PHONEMES_DIR = path.resolve(__dirname, '../assets/audio/phonemes');

test('exports expected Voice Studio constants', () => {
  assert.equal(MAX_CLIP_MS, 12000);
  assert.equal(MIN_CLIP_MS, 150);
  assert.deepEqual([...CODEC_PRIORITY], [
    'audio/mp4;codecs=mp4a.40.2',
    'audio/mp4',
    'audio/webm;codecs=opus',
    'audio/webm',
  ]);
  assert.deepEqual([...EVERYDAY_SLOTS], [
    'greeting',
    'cheer:0',
    'cheer:1',
    'cheer:2',
    'encourage',
    'goodbye',
  ]);
});

test('voiceClipId generates deterministic unique IDs by scope', () => {
  assert.equal(
    voiceClipId({ scope: 'child', profileId: 'kid-1', slotKey: 'greeting' }),
    'child:kid-1:greeting',
  );
  assert.equal(
    voiceClipId({ scope: 'game', gameId: 'jungle-1', slotKey: 'boss:rex:intro' }),
    'game:jungle-1:boss:rex:intro',
  );
  assert.equal(
    voiceClipId({ scope: 'family', slotKey: 'phoneme:s' }),
    'family:phoneme:s',
  );
  assert.notEqual(
    voiceClipId({ scope: 'child', profileId: 'kid-1', slotKey: 'greeting' }),
    voiceClipId({ scope: 'game', gameId: 'kid-1', slotKey: 'greeting' }),
  );
  assert.throws(() => voiceClipId({ scope: 'unknown', slotKey: 'greeting' }));
  assert.throws(() => voiceClipId({ scope: 'child', profileId: '', slotKey: 'greeting' }));
  assert.throws(() => voiceClipId({ scope: 'game', gameId: '', slotKey: 'greeting' }));
});

test('pickMediaRecorderMimeType follows Safari-first codec priority', () => {
  assert.equal(
    pickMediaRecorderMimeType((m) =>
      [
        'audio/webm',
        'audio/webm;codecs=opus',
        'audio/mp4',
        'audio/mp4;codecs=mp4a.40.2',
      ].includes(m),
    ),
    'audio/mp4;codecs=mp4a.40.2',
  );
  assert.equal(
    pickMediaRecorderMimeType((m) => ['audio/webm;codecs=opus', 'audio/mp4'].includes(m)),
    'audio/mp4',
  );
  assert.equal(
    pickMediaRecorderMimeType((m) => ['audio/webm', 'audio/webm;codecs=opus'].includes(m)),
    'audio/webm;codecs=opus',
  );
  assert.equal(
    pickMediaRecorderMimeType((m) => m === 'audio/webm'),
    'audio/webm',
  );
  assert.equal(pickMediaRecorderMimeType(() => false), '');
  assert.equal(pickMediaRecorderMimeType(undefined), '');
});

test('resolveEverydayClip checks game override, then child clip across games, then null', () => {
  const childGreeting = {
    id: 'child:kid-1:greeting',
    scope: 'child',
    profileId: 'kid-1',
    slotKey: 'greeting',
  };
  const game1Override = {
    id: 'game:game-1:greeting',
    scope: 'game',
    gameId: 'game-1',
    slotKey: 'greeting',
  };
  const otherChildEncourage = {
    id: 'child:kid-2:encourage',
    scope: 'child',
    profileId: 'kid-2',
    slotKey: 'encourage',
  };
  const clips = [childGreeting, game1Override, otherChildEncourage];

  assert.equal(
    resolveEverydayClip(clips, { profileId: 'kid-1', gameId: 'game-1', slotKey: 'greeting' }),
    game1Override,
  );
  // Reused in a second game without re-recording
  assert.equal(
    resolveEverydayClip(clips, { profileId: 'kid-1', gameId: 'game-2', slotKey: 'greeting' }),
    childGreeting,
  );
  assert.equal(
    resolveEverydayClip(clips, { profileId: 'kid-1', gameId: 'game-2', slotKey: 'encourage' }),
    null,
  );
});

test('pickNextCheerSlot rotates across recorded cheer:0..2 without back-to-back repeats', () => {
  const c0 = { id: 'child:k:cheer:0', scope: 'child', profileId: 'k', slotKey: 'cheer:0' };
  const c1 = { id: 'child:k:cheer:1', scope: 'child', profileId: 'k', slotKey: 'cheer:1' };
  const c2 = { id: 'child:k:cheer:2', scope: 'child', profileId: 'k', slotKey: 'cheer:2' };

  // 0 recorded
  assert.deepEqual(pickNextCheerSlot([], { profileId: 'k', gameId: 'g1' }), {
    slotKey: 'cheer:0',
    clip: null,
    nextIndex: 0,
  });

  // 1 recorded
  assert.deepEqual(pickNextCheerSlot([c1], { profileId: 'k', gameId: 'g1', lastIndex: 1 }), {
    slotKey: 'cheer:1',
    clip: c1,
    nextIndex: 1,
  });

  // 2 recorded (0 and 2) — skips missing 1 and alternates cleanly
  const first2 = pickNextCheerSlot([c0, c2], { profileId: 'k', gameId: 'g1', lastIndex: -1 });
  assert.equal(first2.slotKey, 'cheer:0');
  const second2 = pickNextCheerSlot([c0, c2], {
    profileId: 'k',
    gameId: 'g1',
    lastIndex: first2.nextIndex,
  });
  assert.equal(second2.slotKey, 'cheer:2');
  const third2 = pickNextCheerSlot([c0, c2], {
    profileId: 'k',
    gameId: 'g1',
    lastIndex: second2.nextIndex,
  });
  assert.equal(third2.slotKey, 'cheer:0');

  // 3 recorded — rotates 0 -> 1 -> 2 -> 0
  const seq = [];
  let lastIndex = -1;
  for (let i = 0; i < 6; i += 1) {
    const picked = pickNextCheerSlot([c0, c1, c2], { profileId: 'k', gameId: 'g1', lastIndex });
    seq.push(picked.slotKey);
    lastIndex = picked.nextIndex;
  }
  assert.deepEqual(seq, ['cheer:0', 'cheer:1', 'cheer:2', 'cheer:0', 'cheer:1', 'cheer:2']);

  // Game override takes precedence on its slot
  const g1Cheer1 = { id: 'game:g1:cheer:1', scope: 'game', gameId: 'g1', slotKey: 'cheer:1' };
  const overridden = pickNextCheerSlot([c0, c1, g1Cheer1], {
    profileId: 'k',
    gameId: 'g1',
    lastIndex: 0,
  });
  assert.equal(overridden.clip, g1Cheer1);
});

test('resolveBossClip strictly matches bossId/lineKind/gameId and flags stale scriptHash', () => {
  const introScript = 'I am Rex! Let us play!';
  const rexIntro = {
    id: 'game:g1:boss:rex:intro',
    scope: 'game',
    gameId: 'g1',
    bossId: 'rex',
    slotKey: 'boss:rex:intro',
    scriptHash: computeScriptHash(introScript),
  };
  const spikeIntro = {
    id: 'game:g1:boss:spike:intro',
    scope: 'game',
    gameId: 'g1',
    bossId: 'spike',
    slotKey: 'boss:spike:intro',
    scriptHash: computeScriptHash('I am Spike!'),
  };
  const clips = [rexIntro, spikeIntro];

  // Exact match, fresh (whitespace-normalized)
  assert.deepEqual(
    resolveBossClip(clips, {
      gameId: 'g1',
      bossId: 'rex',
      lineKind: 'intro',
      currentScript: '  I am   Rex! Let us play! ',
    }),
    { clip: rexIntro, stale: false },
  );

  // Script changed -> stale
  assert.deepEqual(
    resolveBossClip(clips, {
      gameId: 'g1',
      bossId: 'rex',
      lineKind: 'intro',
      currentScript: 'I am Rex the Mighty! Let us play!',
    }),
    { clip: rexIntro, stale: true },
  );

  // Never falls back to another boss's line or another game's line
  assert.deepEqual(
    resolveBossClip(clips, {
      gameId: 'g1',
      bossId: 'trix',
      lineKind: 'intro',
      currentScript: 'I am Trix!',
    }),
    { clip: null, stale: false },
  );
  assert.deepEqual(
    resolveBossClip(clips, {
      gameId: 'g2',
      bossId: 'rex',
      lineKind: 'intro',
      currentScript: introScript,
    }),
    { clip: null, stale: false },
  );
});

test('resolvePhonemeClip prefers family recording over shipped assets/audio/phonemes/<key>.mp3', () => {
  const familyS = {
    id: 'family:phoneme:s',
    scope: 'family',
    slotKey: 'phoneme:s',
  };

  assert.deepEqual(resolvePhonemeClip([familyS], ' S '), { source: 'family', clip: familyS });
  assert.deepEqual(resolvePhonemeClip([familyS], 'M'), {
    source: 'shipped',
    src: 'assets/audio/phonemes/m.mp3',
  });
});

test('createVoiceRecorder enforces no timeslice, stops mic tracks on stop/error, rejects short/empty, and maps plain-English errors', async () => {
  // Missing mediaDevices
  const noMicErrors = [];
  const noMicRec = createVoiceRecorder({
    mediaDevices: undefined,
    onError: (err) => noMicErrors.push(err),
  });
  await noMicRec.start();
  assert.equal(noMicErrors.length, 1);
  assert.match(noMicErrors[0].message, /microphone|not available|browser/i);

  // NotAllowedError
  const deniedErrors = [];
  const deniedRec = createVoiceRecorder({
    mediaDevices: {
      async getUserMedia() {
        const e = new Error('denied');
        e.name = 'NotAllowedError';
        throw e;
      },
    },
    MediaRecorderImpl: class {},
    onError: (err) => deniedErrors.push(err),
  });
  await deniedRec.start();
  assert.equal(deniedErrors.length, 1);
  assert.match(deniedErrors[0].message, /permission|allow/i);

  // NotFoundError
  const notFoundErrors = [];
  const notFoundRec = createVoiceRecorder({
    mediaDevices: {
      async getUserMedia() {
        const e = new Error('missing');
        e.name = 'NotFoundError';
        throw e;
      },
    },
    MediaRecorderImpl: class {},
    onError: (err) => notFoundErrors.push(err),
  });
  await notFoundRec.start();
  assert.equal(notFoundErrors.length, 1);
  assert.match(notFoundErrors[0].message, /no microphone/i);

  // Missing MediaRecorder
  const noRecorderErrors = [];
  const noRecorder = createVoiceRecorder({
    mediaDevices: { async getUserMedia() { return { getTracks: () => [] }; } },
    MediaRecorderImpl: undefined,
    onError: (err) => noRecorderErrors.push(err),
  });
  await noRecorder.start();
  assert.equal(noRecorderErrors.length, 1);
  assert.match(noRecorderErrors[0].message, /not supported|isn't supported/i);

  // Successful flow: no timeslice, tracks stopped, valid clip returned
  let startArgs = null;
  let trackStopCount = 0;
  let fakeNow = 1000;
  let lastInstance = null;
  const fakeStream = {
    getTracks: () => [{ stop: () => { trackStopCount += 1; } }],
  };
  class FakeMediaRecorder {
    static isTypeSupported(mime) {
      return mime === 'audio/webm;codecs=opus';
    }
    constructor(stream, opts) {
      this.stream = stream;
      this.mimeType = opts?.mimeType || '';
      this.state = 'inactive';
      lastInstance = this;
    }
    start(...args) {
      startArgs = args;
      this.state = 'recording';
    }
    stop() {
      this.state = 'inactive';
      this.ondataavailable?.({ data: new Blob([new Uint8Array([1, 2, 3, 4])], { type: this.mimeType }) });
      this.onstop?.();
    }
  }

  let getUserMediaCalls = 0;
  const stoppedClips = [];
  const recErrors = [];
  const recorder = createVoiceRecorder({
    mediaDevices: {
      async getUserMedia() {
        getUserMediaCalls += 1;
        return fakeStream;
      },
    },
    MediaRecorderImpl: FakeMediaRecorder,
    now: () => fakeNow,
    onStop: (clip) => stoppedClips.push(clip),
    onError: (err) => recErrors.push(err),
  });

  // Does not request mic until start()
  assert.equal(getUserMediaCalls, 0);
  assert.equal(recorder.isRecording(), false);

  await recorder.start();
  assert.equal(getUserMediaCalls, 1);
  assert.equal(recorder.isRecording(), true);
  assert.deepEqual(startArgs, []); // MUST call recorder.start() with NO timeslice!

  fakeNow = 1400; // 400 ms >= 150 ms
  recorder.stop();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(recorder.isRecording(), false);
  assert.equal(trackStopCount, 1);
  assert.equal(recErrors.length, 0);
  assert.equal(stoppedClips.length, 1);
  assert.ok(stoppedClips[0].data instanceof ArrayBuffer);
  assert.equal(stoppedClips[0].data.byteLength, 4);
  assert.equal(stoppedClips[0].durationMs, 400);
  assert.equal(stoppedClips[0].mimeType, 'audio/webm;codecs=opus');

  // Short clip (<150 ms) rejected and tracks still stopped
  await recorder.start();
  fakeNow = 1450; // 50 ms < 150 ms
  recorder.stop();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(trackStopCount, 2);
  assert.equal(recErrors.length, 1);
  assert.match(recErrors[0].message, /short/i);

  // Error event stops tracks cleanly
  await recorder.start();
  lastInstance.onerror?.({ error: new Error('boom') });
  assert.equal(trackStopCount, 3);
  assert.equal(recorder.isRecording(), false);
  assert.equal(recErrors.length, 2);

  // Empty 0-byte clip rejected and tracks stopped
  class EmptyMediaRecorder extends FakeMediaRecorder {
    stop() {
      this.state = 'inactive';
      this.ondataavailable?.({ data: new Blob([], { type: this.mimeType }) });
      this.onstop?.();
    }
  }
  const emptyErrors = [];
  let emptyTrackStops = 0;
  const emptyRec = createVoiceRecorder({
    mediaDevices: {
      async getUserMedia() {
        return { getTracks: () => [{ stop: () => { emptyTrackStops += 1; } }] };
      },
    },
    MediaRecorderImpl: EmptyMediaRecorder,
    now: () => fakeNow,
    onError: (err) => emptyErrors.push(err),
  });
  await emptyRec.start();
  fakeNow += 500;
  emptyRec.stop();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(emptyTrackStops, 1);
  assert.equal(emptyErrors.length, 1);
  assert.match(emptyErrors[0].message, /empty/i);

  // 12-second cap triggers stop automatically and stops tracks
  let scheduledCapMs = null;
  let scheduledCapFn = null;
  let capTrackStops = 0;
  const cappedClips = [];
  const capRec = createVoiceRecorder({
    mediaDevices: {
      async getUserMedia() {
        return { getTracks: () => [{ stop: () => { capTrackStops += 1; } }] };
      },
    },
    MediaRecorderImpl: FakeMediaRecorder,
    now: () => fakeNow,
    setTimeoutImpl: (fn, ms) => {
      scheduledCapFn = fn;
      scheduledCapMs = ms;
      return 99;
    },
    clearTimeoutImpl: () => {},
    onStop: (clip) => cappedClips.push(clip),
  });
  await capRec.start();
  assert.equal(scheduledCapMs, MAX_CLIP_MS);
  fakeNow += MAX_CLIP_MS;
  scheduledCapFn?.();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(capTrackStops, 1);
  assert.equal(cappedClips.length, 1);
  assert.equal(capRec.isRecording(), false);

  // recorder.start() throwing still stops mic tracks
  class ThrowingStartRecorder extends FakeMediaRecorder {
    start() {
      throw new Error('start failed');
    }
  }
  let throwTrackStops = 0;
  const throwErrors = [];
  const throwRec = createVoiceRecorder({
    mediaDevices: {
      async getUserMedia() {
        return { getTracks: () => [{ stop: () => { throwTrackStops += 1; } }] };
      },
    },
    MediaRecorderImpl: ThrowingStartRecorder,
    onError: (err) => throwErrors.push(err),
  });
  await throwRec.start();
  assert.equal(throwTrackStops, 1);
  assert.equal(throwRec.isRecording(), false);
  assert.equal(throwErrors.length, 1);

  // Throwing MediaRecorder constructor stops all mic tracks and invokes onError
  class ThrowingCtorRecorder {
    constructor() {
      throw new Error('ctor failed');
    }
  }
  let ctorTrackStops = 0;
  const ctorErrors = [];
  const ctorRec = createVoiceRecorder({
    mediaDevices: {
      async getUserMedia() {
        return { getTracks: () => [{ stop: () => { ctorTrackStops += 1; } }, { stop: () => { ctorTrackStops += 1; } }] };
      },
    },
    MediaRecorderImpl: ThrowingCtorRecorder,
    onError: (err) => ctorErrors.push(err),
  });
  assert.equal(await ctorRec.start(), false);
  assert.equal(ctorTrackStops, 2);
  assert.equal(ctorRec.isRecording(), false);
  assert.equal(ctorErrors.length, 1);
  assert.match(ctorErrors[0].message, /ctor failed/i);

  // Double-tap start() while getUserMedia is pending calls getUserMedia only once
  let resolveStream;
  let raceCalls = 0;
  let raceTrackStops = 0;
  const raceRec = createVoiceRecorder({
    mediaDevices: {
      getUserMedia() {
        raceCalls += 1;
        return new Promise((resolve) => {
          resolveStream = resolve;
        });
      },
    },
    MediaRecorderImpl: FakeMediaRecorder,
    now: () => fakeNow,
  });
  const firstStart = raceRec.start();
  const secondStart = raceRec.start();
  assert.equal(await secondStart, false);
  assert.equal(raceCalls, 1);
  resolveStream({ getTracks: () => [{ stop: () => { raceTrackStops += 1; } }] });
  assert.equal(await firstStart, true);
  assert.equal(raceRec.isRecording(), true);
  raceRec.stop();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(raceTrackStops, 1);
  assert.equal(raceRec.isRecording(), false);

  // Calling stop() while getUserMedia is pending immediately stops tracks without starting MediaRecorder
  let resolveCancelledStream;
  let cancelledTrackStops = 0;
  let recorderConstructed = false;
  class SpyRecorder extends FakeMediaRecorder {
    constructor(stream, opts) {
      recorderConstructed = true;
      super(stream, opts);
    }
  }
  const cancelRec = createVoiceRecorder({
    mediaDevices: {
      getUserMedia() {
        return new Promise((resolve) => {
          resolveCancelledStream = resolve;
        });
      },
    },
    MediaRecorderImpl: SpyRecorder,
  });
  const pendingStart = cancelRec.start();
  cancelRec.stop();
  resolveCancelledStream({
    getTracks: () => [
      { stop: () => { cancelledTrackStops += 1; } },
      { stop: () => { cancelledTrackStops += 1; } },
    ],
  });
  assert.equal(await pendingStart, false);
  assert.equal(cancelledTrackStops, 2);
  assert.equal(recorderConstructed, false);
  assert.equal(cancelRec.isRecording(), false);
});

test('all 26 offline phoneme MP3 clips a..z exist and are > 500 bytes', () => {
  for (let code = 97; code <= 122; code += 1) {
    const letter = String.fromCharCode(code);
    const filePath = path.join(PHONEMES_DIR, `${letter}.mp3`);
    assert.ok(fs.existsSync(filePath), `Missing phoneme clip: ${filePath}`);
    const stats = fs.statSync(filePath);
    assert.ok(
      stats.size > 500,
      `Expected ${letter}.mp3 to be > 500 bytes, got ${stats.size} bytes`,
    );
  }
});
