import test from 'node:test';
import assert from 'node:assert/strict';

import {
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

