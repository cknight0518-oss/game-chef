import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_SOUND_GAP_MS,
  DEFAULT_POST_BLEND_GAP_MS,
  DEFAULT_POST_SOUND_GAP_MS,
  DEFAULT_PRE_SOUND_GAP_MS,
  DEFAULT_FAMILY_SOUND_GAP_MS,
  DEFAULT_FAMILY_POST_BLEND_GAP_MS,
  CHEER_EVERY_N_RIGHT,
  shouldPlayQuestionCheer,
  playHappyChime,
  parsePrompt,
  unlockAudio,
  verifyAudioDecodable,
  createAudioPlayer,
} from '../js/audio/player.js';

function createFakeAudioContext() {
  const started = [];
  const stopped = [];
  let resumed = 0;
  return {
    state: 'suspended',
    destination: { kind: 'dest' },
    started,
    stopped,
    get resumed() {
      return resumed;
    },
    async resume() {
      resumed += 1;
      this.state = 'running';
    },
    createBufferSource() {
      const node = {
        buffer: null,
        onended: null,
        connected: false,
        connect() {
          this.connected = true;
        },
        disconnect() {
          this.connected = false;
        },
        start() {
          started.push(node);
          setTimeout(() => {
            node.onended?.();
          }, 5);
        },
        stop() {
          stopped.push(node);
          node.onended = null;
        },
      };
      return node;
    },
  };
}

test('parsePrompt uses a fresh regex per call and avoids mangling prose slashes', () => {
  const sample = 'Listen: [sound:s]. Sun starts with [sound:s].';
  const first = parsePrompt(sample);
  const second = parsePrompt(sample);

  assert.deepEqual(first, second);
  assert.deepEqual(first, [
    { type: 'tts', text: 'Listen:' },
    { type: 'sound', id: 's' },
    { type: 'tts', text: '. Sun starts with' },
    { type: 'sound', id: 's' },
    { type: 'tts', text: '.' },
  ]);

  // Normalizes raw /s/ and spaced [sound: sh ] and blends
  assert.deepEqual(parsePrompt('Say /s/, then [sound:s] [sound:u] [sound:n]'), [
    { type: 'tts', text: 'Say' },
    { type: 'sound', id: 's' },
    { type: 'tts', text: ', then' },
    { type: 'sound', id: 's' },
    { type: 'sound', id: 'u' },
    { type: 'sound', id: 'n' },
  ]);

  // Does not mangle prose slashes or URLs
  assert.deepEqual(parsePrompt('Try yes/no, and/or, a/b/c, c/o, and 1/2'), [
    { type: 'tts', text: 'Try yes/no, and/or, a/b/c, c/o, and 1/2' },
  ]);
  assert.deepEqual(parsePrompt('Look at (/m/) and /sh/.'), [
    { type: 'tts', text: 'Look at (' },
    { type: 'sound', id: 'm' },
    { type: 'tts', text: ') and' },
    { type: 'sound', id: 'sh' },
    { type: 'tts', text: '.' },
  ]);
});

test('unlockAudio resumes suspended context and verifyAudioDecodable slices ArrayBuffer safely', async () => {
  const fakeCtx = createFakeAudioContext();
  const returned = unlockAudio(fakeCtx);
  assert.equal(returned, fakeCtx);
  assert.equal(fakeCtx.resumed, 1);
  assert.equal(fakeCtx.state, 'running');

  let receivedByteLength = 0;
  const decodeCtx = {
    async decodeAudioData(buf) {
      receivedByteLength = buf.byteLength;
      // Detach passed buffer just like real browsers do!
      structuredClone(buf, { transfer: [buf] });
      return { duration: 0.25 };
    },
  };
  const callerBuffer = new Uint8Array([1, 2, 3, 4, 5, 6]).buffer;
  const ok = await verifyAudioDecodable(decodeCtx, callerBuffer);
  assert.equal(ok, true);
  assert.equal(receivedByteLength, 6);
  // Caller's original buffer must NOT be detached!
  assert.equal(callerBuffer.byteLength, 6);

  const failingCtx = {
    async decodeAudioData() {
      throw new Error('EncodingError');
    },
  };
  assert.equal(await verifyAudioDecodable(failingCtx, callerBuffer), false);
});

test('createAudioPlayer plays TTS and sound clips in order and invokes onNoTts while still playing sounds', async () => {
  const events = [];
  const fakeCtx = createFakeAudioContext();
  const noTtsCalls = [];

  const player = createAudioPlayer({
    ctx: fakeCtx,
    soundGapMs: 0,
    preSoundGapMs: 0,
    postBlendGapMs: 0,
    postSoundGapMs: 0,
    async getClipBuffer(id) {
      events.push(`load:${id}`);
      return { id };
    },
    async speakChunk(text) {
      events.push(`tts:${text}`);
      return 'no-tts';
    },
    onNoTts(fullText) {
      noTtsCalls.push(fullText);
    },
  });

  await player.playPrompt('Find [sound:s] [sound:u] [sound:n]');
  assert.deepEqual(events, ['tts:Find', 'load:s', 'load:u', 'load:n']);
  assert.equal(fakeCtx.started.length, 3);
  assert.deepEqual(noTtsCalls, ['Find [sound:s] [sound:u] [sound:n]']);
});

test('createAudioPlayer cancels stale generations cleanly and yields 50ms only when cancelling active speech', async () => {
  const origSynth = globalThis.speechSynthesis;
  let cancelCount = 0;
  let speaking = false;
  let pending = false;

  globalThis.speechSynthesis = {
    get speaking() {
      return speaking;
    },
    get pending() {
      return pending;
    },
    cancel() {
      cancelCount += 1;
      speaking = false;
      pending = false;
    },
  };

  try {
    const fakeCtx = createFakeAudioContext();
    const events = [];
    let releaseFirstChunk;
    const player = createAudioPlayer({
      ctx: fakeCtx,
      async getClipBuffer(id) {
        events.push(`sound:${id}`);
        return { id };
      },
      async speakChunk(text) {
        events.push(`tts:${text}`);
        if (text === 'First') {
          await new Promise((r) => {
            releaseFirstChunk = r;
          });
        }
        return 'ok';
      },
    });

    // When NOT speaking/pending, cancel() must NOT be called and playPrompt starts immediately
    const startIdle = Date.now();
    await player.playPrompt('Hello');
    const idleElapsed = Date.now() - startIdle;
    assert.equal(cancelCount, 0);
    assert.ok(idleElapsed < 45, `Expected no 50ms yield when idle, took ${idleElapsed}ms`);

    // Overlapping generation cancels stale prompt before its sound plays
    events.length = 0;
    const firstPromise = player.playPrompt('First [sound:a]');
    await new Promise((r) => setTimeout(r, 10));
    const secondPromise = player.playPrompt('Second [sound:b]');
    releaseFirstChunk?.();
    await Promise.all([firstPromise, secondPromise]);

    assert.equal(events.includes('sound:a'), false, 'stale generation must not play [sound:a]');
    assert.ok(events.includes('tts:Second'));
    assert.ok(events.includes('sound:b'));

    // When speaking IS true, cancel() MUST be called and yield ~50ms
    speaking = true;
    const startBusy = Date.now();
    await player.playPrompt('After');
    const busyElapsed = Date.now() - startBusy;
    assert.equal(cancelCount, 1);
    assert.ok(busyElapsed >= 45, `Expected ~50ms yield after cancel(), took ${busyElapsed}ms`);
  } finally {
    globalThis.speechSynthesis = origSynth;
  }
});

test('defaultSpeakChunk aborted during waitForVoices via stop() or overlapping playPrompt() does not call synth.speak()', async () => {
  const origSynth = globalThis.speechSynthesis;
  const origUtter = globalThis.SpeechSynthesisUtterance;

  class FakeUtterance {
    constructor(text) {
      this.text = text;
      this.onend = null;
      this.onerror = null;
    }
  }

  globalThis.SpeechSynthesisUtterance = FakeUtterance;

  function makeAsyncVoiceSynth(spoken) {
    let voices = [];
    const listeners = [];
    return {
      speaking: false,
      pending: false,
      getVoices() {
        return voices;
      },
      addEventListener(type, fn) {
        if (type === 'voiceschanged') {
          listeners.push(fn);
        }
      },
      removeEventListener(type, fn) {
        const idx = listeners.indexOf(fn);
        if (idx >= 0) {
          listeners.splice(idx, 1);
        }
      },
      cancel() {
        this.speaking = false;
        this.pending = false;
      },
      speak(utter) {
        spoken.push(utter.text);
        utter.onend?.();
      },
      resolveVoices(nextVoices) {
        voices = nextVoices;
        while (listeners.length > 0) {
          const fn = listeners.shift();
          fn();
        }
      },
    };
  }

  try {
    // Case A: stop() while waitForVoices is pending
    const spokenStop = [];
    const synthStop = makeAsyncVoiceSynth(spokenStop);
    globalThis.speechSynthesis = synthStop;
    const playerStop = createAudioPlayer({ ctx: createFakeAudioContext() });

    const stoppedPrompt = playerStop.playPrompt('Stale');
    await Promise.resolve();
    playerStop.stop();
    synthStop.resolveVoices([{ lang: 'en-US', localService: true }]);
    await stoppedPrompt;
    assert.deepEqual(spokenStop, []);

    // Case B: overlapping playPrompt() while waitForVoices is pending
    const spokenOverlap = [];
    const synthOverlap = makeAsyncVoiceSynth(spokenOverlap);
    globalThis.speechSynthesis = synthOverlap;
    const playerOverlap = createAudioPlayer({ ctx: createFakeAudioContext() });

    const first = playerOverlap.playPrompt('First');
    await Promise.resolve();
    const second = playerOverlap.playPrompt('Second');
    await Promise.resolve();
    synthOverlap.resolveVoices([{ lang: 'en-US', localService: true }]);
    await Promise.all([first, second]);
    assert.deepEqual(spokenOverlap, ['Second']);
  } finally {
    globalThis.speechSynthesis = origSynth;
    globalThis.SpeechSynthesisUtterance = origUtter;
  }
});

test('playClipBuffer() and playPrompt() settle cleanly when interrupted mid-AudioBufferSourceNode', async () => {
  const started = [];
  const stopped = [];
  const manualCtx = {
    state: 'running',
    destination: { kind: 'dest' },
    createBufferSource() {
      const node = {
        buffer: null,
        onended: null,
        connect() {},
        disconnect() {},
        start() {
          started.push(node);
        },
        stop() {
          stopped.push(node);
          node.onended = null;
        },
      };
      return node;
    },
  };

  const spoken = [];
  const player = createAudioPlayer({
    ctx: manualCtx,
    async getClipBuffer(id) {
      return { id };
    },
    async speakChunk(text) {
      spoken.push(text);
      return 'ok';
    },
  });

  // Case A: stop() interrupts playClipBuffer() and resolves false instead of hanging
  const pClip = player.playClipBuffer({ id: 'a' });
  await Promise.resolve();
  assert.equal(started.length, 1);
  player.stop();
  const clipResult = await pClip;
  assert.equal(clipResult, false);
  assert.equal(stopped.length, 1);

  // Case B: newer playClipBuffer() interrupts playPrompt() mid-sound and prevents trailing TTS
  const pPrompt = player.playPrompt('[sound:a] After');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(started.length, 2);
  const pNext = player.playClipBuffer({ id: 'b' });
  await Promise.resolve();
  assert.equal(started.length, 3);
  assert.equal(stopped.length, 2);
  started[2].onended?.();

  const [, nextResult] = await Promise.all([pPrompt, pNext]);
  assert.equal(nextResult, true);
  assert.deepEqual(spoken, []);
});

test('default phonics pacing and cheer cadence constants match Gate 4 polish rhythm', () => {
  assert.equal(DEFAULT_SOUND_GAP_MS, 320);
  assert.equal(DEFAULT_POST_BLEND_GAP_MS, 360);
  assert.equal(DEFAULT_POST_SOUND_GAP_MS, 100);
  assert.equal(DEFAULT_PRE_SOUND_GAP_MS, 100);
  assert.equal(DEFAULT_FAMILY_SOUND_GAP_MS, 100);
  assert.equal(DEFAULT_FAMILY_POST_BLEND_GAP_MS, 180);
  assert.equal(CHEER_EVERY_N_RIGHT, 3);
});

test('createAudioPlayer spaces blend sounds and post-blend word naturally with default gaps, and allows explicit 0 overrides', async () => {
  const times = [];
  const fakeCtx = createFakeAudioContext();

  const defaultPlayer = createAudioPlayer({
    ctx: fakeCtx,
    async getClipBuffer(id) {
      return { id };
    },
    async speakChunk(text) {
      times.push({ kind: 'tts', label: text, at: Date.now() });
      return 'ok';
    },
  });
  const origCreate = fakeCtx.createBufferSource.bind(fakeCtx);
  fakeCtx.createBufferSource = () => {
    const node = origCreate();
    const origStart = node.start.bind(node);
    node.start = () => {
      times.push({ kind: 'sound-start', label: node.buffer?.id, at: Date.now() });
      origStart();
    };
    return node;
  };

  await defaultPlayer.playPrompt('[sound:s] [sound:u] [sound:n] sun');
  assert.deepEqual(
    times.map((t) => `${t.kind}:${t.label}`),
    ['sound-start:s', 'sound-start:u', 'sound-start:n', 'tts:sun'],
  );
  // Each fake sound takes ~5ms, so start-to-start includes ~5ms playback + gap.
  const suGap = times[1].at - times[0].at;
  const unGap = times[2].at - times[1].at;
  const postBlendGap = times[3].at - times[2].at;
  assert.ok(suGap >= 290, `Expected s->u gap >= 290ms, got ${suGap}ms`);
  assert.ok(unGap >= 290, `Expected u->n gap >= 290ms, got ${unGap}ms`);
  assert.ok(postBlendGap >= 330, `Expected blend->sun gap >= 330ms, got ${postBlendGap}ms`);

  // Explicit 0ms overrides must be honored instead of falling back to defaults.
  const zeroCtx = createFakeAudioContext();
  const zeroEvents = [];
  const zeroPlayer = createAudioPlayer({
    ctx: zeroCtx,
    soundGapMs: 0,
    postBlendGapMs: 0,
    postSoundGapMs: 0,
    preSoundGapMs: 0,
    async getClipBuffer(id) {
      return { id };
    },
    async speakChunk(text) {
      zeroEvents.push(`tts:${text}`);
      return 'ok';
    },
  });
  const zeroStart = Date.now();
  await zeroPlayer.playPrompt('[sound:s] [sound:u] [sound:n] sun');
  await zeroPlayer.playPrompt('Start with [sound:m] now');
  const zeroElapsed = Date.now() - zeroStart;
  assert.deepEqual(zeroEvents, ['tts:sun', 'tts:Start with', 'tts:now']);
  assert.ok(zeroElapsed < 120, `Expected 0ms overrides to skip gaps, took ${zeroElapsed}ms`);
});

test('createAudioPlayer uses tighter gaps when isFamilySound flags parent-recorded phoneme clips', async () => {
  const times = [];
  const fakeCtx = createFakeAudioContext();
  const origCreate = fakeCtx.createBufferSource.bind(fakeCtx);
  fakeCtx.createBufferSource = () => {
    const node = origCreate();
    const origStart = node.start.bind(node);
    node.start = () => {
      times.push({ kind: 'sound-start', label: node.buffer?.id, at: Date.now() });
      origStart();
    };
    return node;
  };

  // All family-recorded clips: 100ms between sounds, 180ms post-blend
  const familyPlayer = createAudioPlayer({
    ctx: fakeCtx,
    isFamilySound: () => true,
    async getClipBuffer(id) {
      return { id };
    },
    async speakChunk(text) {
      times.push({ kind: 'tts', label: text, at: Date.now() });
      return 'ok';
    },
  });

  await familyPlayer.playPrompt('[sound:s] [sound:u] [sound:n] sun');
  assert.deepEqual(
    times.map((t) => `${t.kind}:${t.label}`),
    ['sound-start:s', 'sound-start:u', 'sound-start:n', 'tts:sun'],
  );
  const famSuGap = times[1].at - times[0].at;
  const famUnGap = times[2].at - times[1].at;
  const famPostBlendGap = times[3].at - times[2].at;
  assert.ok(famSuGap >= 80 && famSuGap < 240, `Expected family s->u gap in [80, 240)ms, got ${famSuGap}ms`);
  assert.ok(famUnGap >= 80 && famUnGap < 240, `Expected family u->n gap in [80, 240)ms, got ${famUnGap}ms`);
  assert.ok(
    famPostBlendGap >= 150 && famPostBlendGap < 290,
    `Expected family post-blend gap in [150, 290)ms, got ${famPostBlendGap}ms`,
  );

  // Mixed: family 'u' tightens adjacent sound gaps, but shipped final 'n' keeps default post-blend gap
  times.length = 0;
  const mixedPlayer = createAudioPlayer({
    ctx: fakeCtx,
    isFamilySound: (id) => id === 'u',
    async getClipBuffer(id) {
      return { id };
    },
    async speakChunk(text) {
      times.push({ kind: 'tts', label: text, at: Date.now() });
      return 'ok';
    },
  });
  await mixedPlayer.playPrompt('[sound:s] [sound:u] [sound:n] sun');
  const mixSuGap = times[1].at - times[0].at;
  const mixUnGap = times[2].at - times[1].at;
  const mixPostBlendGap = times[3].at - times[2].at;
  assert.ok(mixSuGap < 240, `Expected shipped->family gap < 240ms, got ${mixSuGap}ms`);
  assert.ok(mixUnGap < 240, `Expected family->shipped gap < 240ms, got ${mixUnGap}ms`);
  assert.ok(mixPostBlendGap >= 330, `Expected shipped final sound to keep postBlendGap >= 330ms, got ${mixPostBlendGap}ms`);
});

test('createAudioPlayer uses shorter pre/post gaps for a single inline sound and skips punctuation-only tokens', async () => {
  const times = [];
  const fakeCtx = createFakeAudioContext();
  const origCreate = fakeCtx.createBufferSource.bind(fakeCtx);
  fakeCtx.createBufferSource = () => {
    const node = origCreate();
    const origStart = node.start.bind(node);
    node.start = () => {
      times.push({ kind: 'sound', label: node.buffer?.id, at: Date.now() });
      origStart();
    };
    return node;
  };

  const player = createAudioPlayer({
    ctx: fakeCtx,
    async getClipBuffer(id) {
      return { id };
    },
    async speakChunk(text) {
      times.push({ kind: 'tts', label: text, at: Date.now() });
      return 'ok';
    },
  });

  // Single inline sound: preSoundGapMs (~100) and postSoundGapMs (~100, distinct from postBlendGapMs 360)
  await player.playPrompt('Start with [sound:m] now');
  assert.deepEqual(
    times.map((t) => `${t.kind}:${t.label}`),
    ['tts:Start with', 'sound:m', 'tts:now'],
  );
  const preGap = times[1].at - times[0].at;
  const postGap = times[2].at - times[1].at;
  assert.ok(preGap >= 80, `Expected preSoundGap >= 80ms, got ${preGap}ms`);
  assert.ok(postGap >= 80 && postGap < 260, `Expected single postSoundGap in [80, 260)ms, got ${postGap}ms`);

  // Punctuation-only TTS token between sounds must NOT reset prevTokenType or add extra gap
  times.length = 0;
  await player.playPrompt('[sound:s] . [sound:u]');
  assert.deepEqual(
    times.map((t) => `${t.kind}:${t.label}`),
    ['sound:s', 'sound:u'],
  );
  const betweenGap = times[1].at - times[0].at;
  assert.ok(betweenGap >= 290, `Expected [sound:s] . [sound:u] to keep soundGapMs >= 290ms, got ${betweenGap}ms`);

  // Punctuation-only TTS token after blend must NOT wait an extra gap or speak bare punctuation
  times.length = 0;
  const dotAfterStart = Date.now();
  await player.playPrompt('[sound:s] [sound:u] [sound:n] .');
  const dotAfterElapsed = Date.now() - dotAfterStart;
  assert.deepEqual(
    times.map((t) => `${t.kind}:${t.label}`),
    ['sound:s', 'sound:u', 'sound:n'],
  );
  assert.ok(
    dotAfterElapsed < 950,
    `Expected trailing '.' after blend not to add postBlendGapMs, took ${dotAfterElapsed}ms`,
  );
});

test('createAudioPlayer cancels mid-gap waits immediately on stop(), playPrompt(), and playClipBuffer()', async () => {
  const spoken = [];
  const loaded = [];
  const fakeCtx = createFakeAudioContext();
  const player = createAudioPlayer({
    ctx: fakeCtx,
    async getClipBuffer(id) {
      loaded.push(id);
      return { id };
    },
    async speakChunk(text) {
      spoken.push(text);
      return 'ok';
    },
  });

  // Case A: stop() during sound->sound gap
  const pStop = player.playPrompt('[sound:s] [sound:u] sun');
  await new Promise((r) => setTimeout(r, 30));
  const stopStart = Date.now();
  player.stop();
  await pStop;
  const stopSettle = Date.now() - stopStart;
  assert.ok(stopSettle < 100, `Expected immediate settle on stop() mid-gap, took ${stopSettle}ms`);
  assert.deepEqual(loaded, ['s', 'u']);
  assert.equal(fakeCtx.started.length, 1);
  assert.deepEqual(spoken, []);

  // Case B: overlapping playPrompt() during sound->sound gap
  loaded.length = 0;
  const pFirst = player.playPrompt('[sound:a] [sound:b] Trailing');
  await new Promise((r) => setTimeout(r, 30));
  const overlapStart = Date.now();
  const pSecond = player.playPrompt('Fresh');
  await Promise.all([pFirst, pSecond]);
  const overlapSettle = Date.now() - overlapStart;
  assert.ok(overlapSettle < 100, `Expected immediate settle on overlapping playPrompt() mid-gap, took ${overlapSettle}ms`);
  assert.deepEqual(spoken, ['Fresh']);

  // Case C: playClipBuffer() during sound->sound gap
  loaded.length = 0;
  spoken.length = 0;
  const pThird = player.playPrompt('[sound:c] [sound:d] After');
  await new Promise((r) => setTimeout(r, 30));
  const clipStart = Date.now();
  const clipPlayed = await player.playClipBuffer({ id: 'override' });
  await pThird;
  const clipSettle = Date.now() - clipStart;
  assert.equal(clipPlayed, true);
  assert.ok(clipSettle < 100, `Expected immediate settle on playClipBuffer() mid-gap, took ${clipSettle}ms`);
  assert.deepEqual(spoken, []);
});

test('createAudioPlayer skips gaps and consecutiveSounds count when getClipBuffer returns null', async () => {
  const times = [];
  const fakeCtx = createFakeAudioContext();
  const origCreate = fakeCtx.createBufferSource.bind(fakeCtx);
  fakeCtx.createBufferSource = () => {
    const node = origCreate();
    const origStart = node.start.bind(node);
    node.start = () => {
      times.push({ kind: 'sound', label: node.buffer?.id, at: Date.now() });
      origStart();
    };
    return node;
  };

  const player = createAudioPlayer({
    ctx: fakeCtx,
    async getClipBuffer(id) {
      return id === 'z' ? null : { id };
    },
    async speakChunk(text) {
      times.push({ kind: 'tts', label: text, at: Date.now() });
      return 'ok';
    },
  });

  // Missing sound after TTS must not trigger preSoundGapMs
  const t0 = Date.now();
  await player.playPrompt('Start [sound:z] now');
  const elapsedMissing = Date.now() - t0;
  assert.deepEqual(
    times.map((t) => `${t.kind}:${t.label}`),
    ['tts:Start', 'tts:now'],
  );
  assert.ok(elapsedMissing < 90, `Expected no gap for missing sound, took ${elapsedMissing}ms`);

  // Missing second sound must not increment consecutiveSounds to trigger postBlendGapMs
  times.length = 0;
  await player.playPrompt('[sound:s] [sound:z] now');
  assert.deepEqual(
    times.map((t) => `${t.kind}:${t.label}`),
    ['sound:s', 'tts:now'],
  );
  const gapAfterSingle = times[1].at - times[0].at;
  assert.ok(
    gapAfterSingle >= 80 && gapAfterSingle < 260,
    `Expected postSoundGapMs (not postBlendGapMs) when 2nd sound is missing, got ${gapAfterSingle}ms`,
  );
});

test('shouldPlayQuestionCheer plays parent cheer every 3rd right answer and rejects invalid counts', () => {
  const results = [];
  for (let i = 1; i <= 9; i += 1) {
    results.push(shouldPlayQuestionCheer(i));
  }
  assert.deepEqual(results, [false, false, true, false, false, true, false, false, true]);

  assert.equal(shouldPlayQuestionCheer(0), false);
  assert.equal(shouldPlayQuestionCheer(-1), false);
  assert.equal(shouldPlayQuestionCheer(-3), false);
  assert.equal(shouldPlayQuestionCheer(NaN), false);
  assert.equal(shouldPlayQuestionCheer(1.5), false);
  assert.equal(shouldPlayQuestionCheer(null), false);
  assert.equal(shouldPlayQuestionCheer(undefined), false);

  assert.equal(shouldPlayQuestionCheer(2, 2), true);
  assert.equal(shouldPlayQuestionCheer(1, 2), false);
  assert.equal(shouldPlayQuestionCheer(3, 0), false);
});

function createFakeChimeContext() {
  const oscillators = [];
  const gains = [];
  let resumed = 0;
  return {
    state: 'suspended',
    currentTime: 1.0,
    destination: { kind: 'dest' },
    oscillators,
    gains,
    get resumed() {
      return resumed;
    },
    async resume() {
      resumed += 1;
      this.state = 'running';
    },
    createOscillator() {
      const osc = {
        type: 'sine',
        frequency: {
          value: 0,
          setValueAtTime(val, t) {
            this.value = val;
            this.scheduledAt = t;
          },
        },
        connectedTo: null,
        startedAt: null,
        stoppedAt: null,
        forceStopped: false,
        disconnected: false,
        connect(target) {
          this.connectedTo = target;
        },
        disconnect() {
          this.disconnected = true;
        },
        start(t = 0) {
          this.startedAt = t;
        },
        stop(t) {
          if (t === undefined) {
            this.forceStopped = true;
          } else {
            this.stoppedAt = t;
          }
        },
      };
      oscillators.push(osc);
      return osc;
    },
    createGain() {
      const gainNode = {
        gain: {
          events: [],
          setValueAtTime(val, t) {
            this.events.push({ op: 'set', val, t });
          },
          linearRampToValueAtTime(val, t) {
            this.events.push({ op: 'linear', val, t });
          },
          exponentialRampToValueAtTime(val, t) {
            this.events.push({ op: 'exp', val, t });
          },
        },
        connectedTo: null,
        disconnected: false,
        connect(target) {
          this.connectedTo = target;
        },
        disconnect() {
          this.disconnected = true;
        },
      };
      gains.push(gainNode);
      return gainNode;
    },
  };
}

test('playHappyChime schedules 4 rising soft twinkle notes and player.playChime handles stop() and missing oscillator API', async () => {
  const chimeCtx = createFakeChimeContext();
  const ok = await playHappyChime(chimeCtx);
  assert.equal(ok, true);
  assert.equal(chimeCtx.oscillators.length, 4);
  assert.equal(chimeCtx.gains.length, 4);

  // Rising frequencies (C5 -> E5 -> G5 -> C6)
  const freqs = chimeCtx.oscillators.map((o) => o.frequency.value);
  assert.ok(freqs[0] < freqs[1] && freqs[1] < freqs[2] && freqs[2] < freqs[3], `Expected rising chime notes, got ${freqs}`);
  for (const osc of chimeCtx.oscillators) {
    assert.ok(osc.type === 'triangle' || osc.type === 'sine', `Expected soft waveform, got ${osc.type}`);
    assert.ok(osc.startedAt !== null && osc.stoppedAt !== null && osc.stoppedAt > osc.startedAt);
  }
  for (const g of chimeCtx.gains) {
    assert.equal(g.connectedTo, chimeCtx.destination);
    assert.ok(g.gain.events.length >= 3, 'Expected attack + decay envelope events');
  }

  // Missing createOscillator / createGain resolves false gracefully
  assert.equal(await playHappyChime(null), false);
  assert.equal(await playHappyChime({ destination: {} }), false);

  const barePlayer = createAudioPlayer({ ctx: createFakeAudioContext() });
  assert.equal(await barePlayer.playChime(), false);

  // player.playChime() unlocks context and stops cleanly when interrupted by player.stop()
  const interruptCtx = createFakeChimeContext();
  const player = createAudioPlayer({ ctx: interruptCtx });
  const pChime = player.playChime();
  await new Promise((r) => setTimeout(r, 20));
  const stopStart = Date.now();
  player.stop();
  const interruptedResult = await pChime;
  const stopElapsed = Date.now() - stopStart;
  assert.equal(interruptedResult, false);
  assert.ok(stopElapsed < 100, `Expected immediate chime cancel on stop(), took ${stopElapsed}ms`);
  assert.equal(interruptCtx.oscillators.length, 4);
  assert.ok(
    interruptCtx.oscillators.every((o) => o.forceStopped && o.disconnected),
    'Expected stop() to force-stop and disconnect all active chime oscillators',
  );
});

