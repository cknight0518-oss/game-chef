let sharedAudioContext = null;

export const DEFAULT_SOUND_GAP_MS = 320;
export const DEFAULT_POST_BLEND_GAP_MS = 360;
export const DEFAULT_POST_SOUND_GAP_MS = 100;
export const DEFAULT_PRE_SOUND_GAP_MS = 100;
export const DEFAULT_FAMILY_SOUND_GAP_MS = 100;
export const DEFAULT_FAMILY_POST_BLEND_GAP_MS = 180;
export const CHEER_EVERY_N_RIGHT = 3;

const HAPPY_CHIME_NOTES = [
  { freq: 523.25, startOffsetSec: 0.0, decaySec: 0.16 }, // C5
  { freq: 659.25, startOffsetSec: 0.075, decaySec: 0.16 }, // E5
  { freq: 783.99, startOffsetSec: 0.15, decaySec: 0.16 }, // G5
  { freq: 1046.5, startOffsetSec: 0.225, decaySec: 0.24 }, // C6 sparkle
];
const HAPPY_CHIME_DURATION_MS = 380;

export function shouldPlayQuestionCheer(correctCount, everyN = CHEER_EVERY_N_RIGHT) {
  return (
    Number.isInteger(correctCount) &&
    correctCount > 0 &&
    Number.isInteger(everyN) &&
    everyN > 0 &&
    correctCount % everyN === 0
  );
}

export function playHappyChime(ctx, options = {}) {
  if (
    !ctx ||
    typeof ctx.createOscillator !== 'function' ||
    typeof ctx.createGain !== 'function' ||
    !ctx.destination
  ) {
    return Promise.resolve(false);
  }

  const now =
    typeof ctx.currentTime === 'number' && Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0;
  const activeNodes = [];

  try {
    for (const note of HAPPY_CHIME_NOTES) {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      const tStart = now + note.startOffsetSec;
      const tPeak = tStart + 0.01;
      const tEnd = tPeak + note.decaySec;

      osc.type = 'triangle';
      if (typeof osc.frequency?.setValueAtTime === 'function') {
        osc.frequency.setValueAtTime(note.freq, tStart);
      } else if (osc.frequency) {
        osc.frequency.value = note.freq;
      }

      if (typeof gainNode.gain?.setValueAtTime === 'function') {
        gainNode.gain.setValueAtTime(0.0001, tStart);
      }
      if (typeof gainNode.gain?.linearRampToValueAtTime === 'function') {
        gainNode.gain.linearRampToValueAtTime(0.16, tPeak);
      }
      if (typeof gainNode.gain?.exponentialRampToValueAtTime === 'function') {
        gainNode.gain.exponentialRampToValueAtTime(0.0001, tEnd);
      }

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      osc.start(tStart);
      osc.stop(tEnd + 0.01);
      activeNodes.push({ osc, gainNode });
    }
  } catch {
    for (const { osc, gainNode } of activeNodes) {
      try {
        osc.stop();
      } catch {
        // Ignore.
      }
      try {
        osc.disconnect?.();
        gainNode.disconnect?.();
      } catch {
        // Ignore.
      }
    }
    return Promise.resolve(false);
  }

  return new Promise((resolve) => {
    let settled = false;

    const cleanup = (forceStop) => {
      for (const { osc, gainNode } of activeNodes) {
        if (forceStop) {
          try {
            osc.stop();
          } catch {
            // Oscillator may already be stopped.
          }
        }
        try {
          osc.disconnect?.();
        } catch {
          // Ignore disconnect errors.
        }
        try {
          gainNode.disconnect?.();
        } catch {
          // Ignore disconnect errors.
        }
      }
      activeNodes.length = 0;
    };

    const timer = setTimeout(() => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup(false);
      resolve(true);
    }, HAPPY_CHIME_DURATION_MS);

    const cancel = () => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      cleanup(true);
      resolve(false);
    };

    options.onCancelReady?.(cancel);
  });
}

function normalizeGapMs(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function getSpeechSynthesis() {
  return globalThis.speechSynthesis || globalThis.window?.speechSynthesis || null;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function parsePrompt(text) {
  const input = String(text ?? '');
  // Fresh regex per call so repeated invocations never inherit stale lastIndex state.
  // Lookbehind/lookahead keep prose slashes like yes/no, and/or, a/b/c, c/o, and 1/2 untouched.
  const re = /\[sound:\s*([a-z]{1,2})\s*\]|(?<![a-z0-9])\/([a-z]{1,2})\/(?![a-z0-9])/gi;
  const out = [];
  let index = 0;
  let match;

  while ((match = re.exec(input)) !== null) {
    if (match.index > index) {
      out.push({ type: 'tts', text: input.slice(index, match.index).trim() });
    }
    out.push({ type: 'sound', id: (match[1] || match[2]).toLowerCase() });
    index = re.lastIndex;
  }

  if (index < input.length) {
    out.push({ type: 'tts', text: input.slice(index).trim() });
  }

  return out.filter((token) => token.type === 'sound' || token.text.length > 0);
}

export function unlockAudio(ctx) {
  let target = ctx || sharedAudioContext;
  if (!target) {
    const AudioCtor = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (typeof AudioCtor !== 'function') {
      return null;
    }
    target = new AudioCtor();
    sharedAudioContext = target;
  } else if (!ctx) {
    sharedAudioContext = target;
  }

  if (target.state === 'suspended' && typeof target.resume === 'function') {
    try {
      const resumed = target.resume();
      if (resumed && typeof resumed.catch === 'function') {
        resumed.catch(() => {});
      }
    } catch {
      // Ignore autoplay unlock errors; callers degrade gracefully.
    }
  }
  return target;
}

export async function verifyAudioDecodable(ctx, arrayBuffer) {
  if (
    !ctx ||
    typeof ctx.decodeAudioData !== 'function' ||
    !arrayBuffer ||
    typeof arrayBuffer.slice !== 'function' ||
    arrayBuffer.byteLength === 0
  ) {
    return false;
  }
  try {
    // Always pass a copy so browsers do not detach the caller's ArrayBuffer.
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    return Boolean(decoded);
  } catch {
    return false;
  }
}

export function createAudioPlayer(options = {}) {
  const { getClipBuffer, isFamilySound, speakChunk, onNoTts, ctx: injectedCtx } = options;
  const soundGapMs = normalizeGapMs(options.soundGapMs, DEFAULT_SOUND_GAP_MS);
  const postBlendGapMs = normalizeGapMs(options.postBlendGapMs, DEFAULT_POST_BLEND_GAP_MS);
  const postSoundGapMs = normalizeGapMs(options.postSoundGapMs, DEFAULT_POST_SOUND_GAP_MS);
  const preSoundGapMs = normalizeGapMs(options.preSoundGapMs, DEFAULT_PRE_SOUND_GAP_MS);
  const familySoundGapMs = normalizeGapMs(options.familySoundGapMs, DEFAULT_FAMILY_SOUND_GAP_MS);
  const familyPostBlendGapMs = normalizeGapMs(
    options.familyPostBlendGapMs,
    DEFAULT_FAMILY_POST_BLEND_GAP_MS,
  );

  let playGen = 0;
  let activeSrc = null;
  let activeSrcFinish = null;
  let activeChimeCancel = null;
  let activeUtter = null;
  let activeGapCancel = null;
  let voicesPromise = null;

  function cancelActiveGap() {
    if (!activeGapCancel) {
      return;
    }
    const cancel = activeGapCancel;
    activeGapCancel = null;
    cancel();
  }

  function stopActiveChime() {
    if (!activeChimeCancel) {
      return;
    }
    const cancel = activeChimeCancel;
    activeChimeCancel = null;
    cancel();
  }

  function waitGapForGen(ms, expectedGen) {
    if (expectedGen !== playGen) {
      return Promise.resolve(false);
    }
    if (ms <= 0) {
      return Promise.resolve(true);
    }
    cancelActiveGap();
    return new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) {
          return;
        }
        settled = true;
        if (activeGapCancel === cancel) {
          activeGapCancel = null;
        }
        resolve(expectedGen === playGen);
      }, ms);
      const cancel = () => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        if (activeGapCancel === cancel) {
          activeGapCancel = null;
        }
        resolve(false);
      };
      activeGapCancel = cancel;
    });
  }

  function getContext() {
    return injectedCtx || sharedAudioContext || null;
  }

  function unlock() {
    return unlockAudio(injectedCtx);
  }

  function stopActiveSource() {
    if (!activeSrc) {
      return;
    }
    const src = activeSrc;
    const finish = activeSrcFinish;
    activeSrc = null;
    activeSrcFinish = null;
    try {
      src.onended = null;
      src.stop();
    } catch {
      // Source may already be stopped.
    }
    if (finish) {
      finish(false);
    } else {
      try {
        src.disconnect?.();
      } catch {
        // Ignore disconnect errors.
      }
    }
  }

  function cancelActiveSpeech() {
    const synth = getSpeechSynthesis();
    if (!synth || !(synth.speaking || synth.pending)) {
      return false;
    }
    try {
      synth.cancel();
    } catch {
      // Ignore synthesis cancel errors.
    }
    activeUtter = null;
    return true;
  }

  async function waitForVoices(synth) {
    if (!synth || typeof synth.getVoices !== 'function') {
      return [];
    }
    const immediate = synth.getVoices();
    if (Array.isArray(immediate) && immediate.length > 0) {
      return immediate;
    }
    if (!voicesPromise) {
      voicesPromise = new Promise((resolve) => {
        let done = false;
        const finish = () => {
          if (done) {
            return;
          }
          done = true;
          clearTimeout(timer);
          try {
            synth.removeEventListener?.('voiceschanged', finish);
          } catch {
            // Ignore.
          }
          const list = synth.getVoices();
          resolve(Array.isArray(list) ? list : []);
        };
        const timer = setTimeout(finish, 500);
        if (typeof synth.addEventListener === 'function') {
          synth.addEventListener('voiceschanged', finish, { once: true });
        } else {
          const prev = synth.onvoiceschanged;
          synth.onvoiceschanged = function onVoicesChanged(ev) {
            if (typeof prev === 'function') {
              try {
                prev.call(this, ev);
              } catch {
                // Ignore.
              }
            }
            finish();
          };
        }
      });
    }
    return voicesPromise;
  }

  async function defaultSpeakChunk(text, onUtter, isCancelled) {
    // Avoid asking Web Speech API to read bare punctuation like "." aloud.
    if (!text || !/[a-z0-9]/i.test(text)) {
      return 'ok';
    }
    const synth = getSpeechSynthesis();
    const UtteranceCtor = globalThis.SpeechSynthesisUtterance;
    if (!synth || typeof UtteranceCtor !== 'function') {
      return 'no-tts';
    }

    const voices = await waitForVoices(synth);
    if (isCancelled?.()) {
      return 'ok';
    }
    if (!voices || voices.length === 0) {
      return 'no-tts';
    }

    const preferredVoice =
      voices.find(
        (v) => v && v.localService && typeof v.lang === 'string' && v.lang.toLowerCase().startsWith('en'),
      ) ||
      voices.find((v) => v && typeof v.lang === 'string' && v.lang.toLowerCase().startsWith('en')) ||
      voices[0];

    return new Promise((resolve) => {
      const utter = new UtteranceCtor(text);
      if (preferredVoice) {
        utter.voice = preferredVoice;
      }
      utter.rate = 0.92;
      utter.pitch = 1.02;

      let settled = false;
      const watchdogMs = Math.max(4000, text.length * 140);
      const watchdog = setTimeout(() => {
        finish('ok');
      }, watchdogMs);

      function finish(result) {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(watchdog);
        if (activeUtter === utter) {
          activeUtter = null;
        }
        resolve(result);
      }

      utter.onend = () => finish('ok');
      utter.onerror = () => finish('ok');
      // Strong closure reference prevents Chrome GC from dropping onend callbacks.
      onUtter(utter);

      try {
        synth.speak(utter);
      } catch {
        finish('no-tts');
      }
    });
  }

  function playBufferForGen(buffer, expectedGen) {
    const ctx = getContext() || unlock();
    if (!ctx || !buffer || typeof ctx.createBufferSource !== 'function') {
      return Promise.resolve(false);
    }
    if (expectedGen !== playGen) {
      return Promise.resolve(false);
    }
    return new Promise((resolve) => {
      let src;
      try {
        src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(ctx.destination);
      } catch {
        resolve(false);
        return;
      }

      let settled = false;
      const finish = (played) => {
        if (settled) {
          return;
        }
        settled = true;
        if (activeSrc === src) {
          activeSrc = null;
          activeSrcFinish = null;
        }
        try {
          src.disconnect?.();
        } catch {
          // Ignore disconnect errors.
        }
        resolve(played);
      };

      activeSrc = src;
      activeSrcFinish = finish;
      src.onended = () => finish(true);
      try {
        src.start();
      } catch {
        finish(false);
      }
    });
  }

  async function playClipBuffer(buffer) {
    const gen = ++playGen;
    cancelActiveGap();
    stopActiveSource();
    stopActiveChime();
    if (cancelActiveSpeech()) {
      await delay(50);
    }
    if (gen !== playGen) {
      return false;
    }
    return playBufferForGen(buffer, gen);
  }

  async function playChime() {
    const gen = ++playGen;
    cancelActiveGap();
    stopActiveSource();
    stopActiveChime();
    if (cancelActiveSpeech()) {
      await delay(50);
    }
    if (gen !== playGen) {
      return false;
    }
    const ctx = getContext() || unlock();
    if (!ctx) {
      return false;
    }
    let cancelRef = null;
    const played = await playHappyChime(ctx, {
      onCancelReady(cancelFn) {
        cancelRef = cancelFn;
        if (gen !== playGen) {
          cancelFn();
        } else {
          activeChimeCancel = cancelFn;
        }
      },
    });
    if (activeChimeCancel === cancelRef) {
      activeChimeCancel = null;
    }
    return played && gen === playGen;
  }

  async function playPrompt(text) {
    const gen = ++playGen;
    cancelActiveGap();
    stopActiveSource();
    stopActiveChime();
    const didCancel = cancelActiveSpeech();
    if (didCancel) {
      await delay(50);
    }
    if (gen !== playGen) {
      return;
    }

    const tokens = parsePrompt(text);
    const speak = typeof speakChunk === 'function' ? speakChunk : defaultSpeakChunk;
    let notifiedNoTts = false;
    let prevTokenType = null;
    let consecutiveSounds = 0;
    let lastSoundWasFamily = false;

    for (const tok of tokens) {
      if (gen !== playGen) {
        return;
      }
      if (tok.type === 'tts') {
        if (!tok.text || !/[a-z0-9]/i.test(tok.text)) {
          continue;
        }
        if (prevTokenType === 'sound') {
          const gap =
            consecutiveSounds >= 2
              ? lastSoundWasFamily
                ? familyPostBlendGapMs
                : postBlendGapMs
              : postSoundGapMs;
          const ok = await waitGapForGen(gap, gen);
          if (!ok || gen !== playGen) {
            return;
          }
        }
        const result = await speak(
          tok.text,
          (utter) => {
            if (gen === playGen) {
              activeUtter = utter;
            }
          },
          () => gen !== playGen,
        );
        if (gen !== playGen) {
          return;
        }
        if (result === 'no-tts' && !notifiedNoTts) {
          notifiedNoTts = true;
          onNoTts?.(text);
        }
        prevTokenType = 'tts';
        consecutiveSounds = 0;
        lastSoundWasFamily = false;
      } else {
        const buffer = getClipBuffer ? await getClipBuffer(tok.id, getContext()) : null;
        if (gen !== playGen) {
          return;
        }
        if (!buffer) {
          continue;
        }
        const currentIsFamily = Boolean(isFamilySound?.(tok.id));
        if (prevTokenType === 'sound' || prevTokenType === 'tts') {
          const gap =
            prevTokenType === 'sound'
              ? lastSoundWasFamily || currentIsFamily
                ? familySoundGapMs
                : soundGapMs
              : preSoundGapMs;
          const ok = await waitGapForGen(gap, gen);
          if (!ok || gen !== playGen) {
            return;
          }
        }
        const played = await playBufferForGen(buffer, gen);
        if (gen !== playGen) {
          return;
        }
        if (played) {
          prevTokenType = 'sound';
          consecutiveSounds += 1;
          lastSoundWasFamily = currentIsFamily;
        }
      }
    }
  }

  function stop() {
    playGen += 1;
    cancelActiveGap();
    stopActiveSource();
    stopActiveChime();
    cancelActiveSpeech();
    activeUtter = null;
  }

  return {
    unlock,
    playPrompt,
    playClipBuffer,
    playChime,
    stop,
  };
}
