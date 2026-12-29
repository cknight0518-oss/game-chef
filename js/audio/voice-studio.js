import { computeContentHash } from '../engine/checker.js';

export const MAX_CLIP_MS = 12000;
export const MIN_CLIP_MS = 150;
export const CODEC_PRIORITY = Object.freeze([
  'audio/mp4;codecs=mp4a.40.2',
  'audio/mp4',
  'audio/webm;codecs=opus',
  'audio/webm',
]);
export const EVERYDAY_SLOTS = Object.freeze([
  'greeting',
  'cheer:0',
  'cheer:1',
  'cheer:2',
  'encourage',
  'goodbye',
]);

const CHEER_SLOTS = Object.freeze(['cheer:0', 'cheer:1', 'cheer:2']);

function normalizeScript(text) {
  return String(text ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function computeScriptHash(text) {
  return computeContentHash(normalizeScript(text));
}

export function voiceClipId({ scope, profileId, gameId, slotKey } = {}) {
  const cleanSlot = String(slotKey ?? '').trim();
  if (!cleanSlot) {
    throw new TypeError('voiceClipId requires a non-empty slotKey.');
  }
  if (scope === 'child') {
    const cleanProfile = String(profileId ?? '').trim();
    if (!cleanProfile) {
      throw new TypeError('voiceClipId requires a non-empty profileId for child scope.');
    }
    return `child:${cleanProfile}:${cleanSlot}`;
  }
  if (scope === 'game') {
    const cleanGame = String(gameId ?? '').trim();
    if (!cleanGame) {
      throw new TypeError('voiceClipId requires a non-empty gameId for game scope.');
    }
    return `game:${cleanGame}:${cleanSlot}`;
  }
  if (scope === 'family') {
    return `family:${cleanSlot}`;
  }
  throw new TypeError(`Unknown voice clip scope: ${String(scope)}`);
}

export function pickMediaRecorderMimeType(isTypeSupported) {
  if (typeof isTypeSupported !== 'function') {
    return '';
  }
  for (const mime of CODEC_PRIORITY) {
    try {
      if (isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // Ignore probe errors from older browsers and try the next candidate.
    }
  }
  return '';
}

export function resolveEverydayClip(clips, { profileId, gameId, slotKey } = {}) {
  const list = Array.isArray(clips) ? clips : [];
  if (!slotKey) {
    return null;
  }
  if (gameId) {
    const gameOverride = list.find(
      (clip) =>
        clip &&
        clip.scope === 'game' &&
        clip.gameId === gameId &&
        clip.slotKey === slotKey,
    );
    if (gameOverride) {
      return gameOverride;
    }
  }
  if (profileId) {
    const childClip = list.find(
      (clip) =>
        clip &&
        clip.scope === 'child' &&
        clip.profileId === profileId &&
        clip.slotKey === slotKey,
    );
    if (childClip) {
      return childClip;
    }
  }
  return null;
}

export function pickNextCheerSlot(clips, { profileId, gameId, lastIndex = -1 } = {}) {
  const resolved = CHEER_SLOTS.map((slotKey, index) => ({
    index,
    slotKey,
    clip: resolveEverydayClip(clips, { profileId, gameId, slotKey }),
  }));
  const recorded = resolved.filter((entry) => entry.clip !== null);

  if (recorded.length === 0) {
    return { slotKey: CHEER_SLOTS[0], clip: null, nextIndex: 0 };
  }
  if (recorded.length === 1) {
    return {
      slotKey: recorded[0].slotKey,
      clip: recorded[0].clip,
      nextIndex: recorded[0].index,
    };
  }

  const start = Number.isInteger(lastIndex) && lastIndex >= 0 && lastIndex < CHEER_SLOTS.length
    ? lastIndex
    : -1;
  for (let offset = 1; offset <= CHEER_SLOTS.length; offset += 1) {
    const idx = (start + offset) % CHEER_SLOTS.length;
    const candidate = resolved[idx];
    if (candidate.clip !== null) {
      return {
        slotKey: candidate.slotKey,
        clip: candidate.clip,
        nextIndex: candidate.index,
      };
    }
  }

  return {
    slotKey: recorded[0].slotKey,
    clip: recorded[0].clip,
    nextIndex: recorded[0].index,
  };
}

export function resolveBossClip(clips, { gameId, bossId, lineKind, currentScript } = {}) {
  const list = Array.isArray(clips) ? clips : [];
  if (!gameId || !bossId || !lineKind) {
    return { clip: null, stale: false };
  }
  const slotKey = `boss:${bossId}:${lineKind}`;
  const clip =
    list.find(
      (entry) =>
        entry &&
        (!entry.scope || entry.scope === 'game') &&
        entry.gameId === gameId &&
        (!entry.bossId || entry.bossId === bossId) &&
        entry.slotKey === slotKey,
    ) || null;
  const stale = Boolean(
    clip &&
      currentScript !== undefined &&
      clip.scriptHash &&
      clip.scriptHash !== computeScriptHash(currentScript),
  );
  return { clip, stale };
}

export function resolvePhonemeClip(clips, key) {
  const k = String(key ?? '').trim().toLowerCase();
  const list = Array.isArray(clips) ? clips : [];
  const familyClip = k
    ? list.find(
        (clip) =>
          clip && clip.scope === 'family' && clip.slotKey === `phoneme:${k}`,
      ) || null
    : null;
  if (familyClip) {
    return { source: 'family', clip: familyClip };
  }
  return {
    source: 'shipped',
    src: k ? `assets/audio/phonemes/${k}.mp3` : '',
  };
}

function mapRecorderError(err) {
  const name = err?.name || 'MIC_ERROR';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return {
      code: name,
      message:
        'Microphone permission was turned off. Allow the microphone in your browser settings to record a clip.',
      cause: err,
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      code: name,
      message: 'No microphone was found on this device.',
      cause: err,
    };
  }
  if (name === 'MEDIA_DEVICES_MISSING') {
    return {
      code: name,
      message:
        "Microphone recording isn't available here. Open Game Chef on HTTPS or a newer browser to record.",
      cause: err,
    };
  }
  if (name === 'MEDIA_RECORDER_MISSING') {
    return {
      code: name,
      message: "Voice recording isn't supported in this browser.",
      cause: err,
    };
  }
  return {
    code: name,
    message: err?.message || 'Could not record audio. Please try again.',
    cause: err,
  };
}

function stopStreamTracks(stream) {
  try {
    const tracks = stream?.getTracks?.();
    if (Array.isArray(tracks)) {
      for (const track of tracks) {
        try {
          track?.stop?.();
        } catch {
          // Ignore individual track stop failures.
        }
      }
    }
  } catch {
    // Ignore track listing errors.
  }
}

export function createVoiceRecorder(options = {}) {
  const {
    onStop,
    onError,
    mediaDevices,
    MediaRecorderImpl,
    now = () => Date.now(),
    setTimeoutImpl = (fn, ms) => setTimeout(fn, ms),
    clearTimeoutImpl = (id) => clearTimeout(id),
  } = options;
  const hasInjectedMediaDevices = Object.prototype.hasOwnProperty.call(
    options,
    'mediaDevices',
  );

  let recording = false;
  let starting = false;
  let startCancelled = false;
  let activeRecorder = null;
  let activeStream = null;
  let chunks = [];
  let startedAt = 0;
  let capTimer = null;
  let selectedMime = '';
  let abortedByError = false;

  function clearCapTimer() {
    if (capTimer !== null) {
      clearTimeoutImpl(capTimer);
      capTimer = null;
    }
  }

  function releaseHardware() {
    clearCapTimer();
    recording = false;
    if (activeStream) {
      stopStreamTracks(activeStream);
      activeStream = null;
    }
    activeRecorder = null;
  }

  function stop() {
    clearCapTimer();
    if (starting) {
      startCancelled = true;
    }
    const rec = activeRecorder;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch (err) {
        releaseHardware();
        onError?.(mapRecorderError(err));
      }
      return;
    }
    releaseHardware();
  }

  async function start() {
    if (recording || starting) {
      return false;
    }

    const devices = hasInjectedMediaDevices
      ? mediaDevices
      : globalThis.navigator?.mediaDevices;
    if (!devices || typeof devices.getUserMedia !== 'function') {
      onError?.(mapRecorderError({ name: 'MEDIA_DEVICES_MISSING' }));
      return false;
    }

    const RecorderCtor = MediaRecorderImpl ?? globalThis.MediaRecorder;
    if (typeof RecorderCtor !== 'function') {
      onError?.(mapRecorderError({ name: 'MEDIA_RECORDER_MISSING' }));
      return false;
    }

    starting = true;
    startCancelled = false;
    let stream;
    try {
      stream = await devices.getUserMedia({ audio: true });
    } catch (err) {
      starting = false;
      startCancelled = false;
      onError?.(mapRecorderError(err));
      return false;
    }

    if (startCancelled) {
      starting = false;
      startCancelled = false;
      stopStreamTracks(stream);
      return false;
    }

    starting = false;
    activeStream = stream;
    chunks = [];
    abortedByError = false;

    const probe =
      typeof RecorderCtor.isTypeSupported === 'function'
        ? (mime) => RecorderCtor.isTypeSupported(mime)
        : null;
    selectedMime = pickMediaRecorderMimeType(probe);

    let recorder;
    try {
      recorder = selectedMime
        ? new RecorderCtor(stream, { mimeType: selectedMime })
        : new RecorderCtor(stream);
    } catch (err) {
      releaseHardware();
      onError?.(mapRecorderError(err));
      return false;
    }

    activeRecorder = recorder;
    startedAt = now();
    recording = true;

    recorder.ondataavailable = (ev) => {
      if (ev?.data && ev.data.size > 0) {
        chunks.push(ev.data);
      }
    };

    recorder.onerror = (ev) => {
      if (abortedByError) {
        return;
      }
      abortedByError = true;
      releaseHardware();
      onError?.(mapRecorderError(ev?.error || ev));
    };

    recorder.onstop = async () => {
      const durationMs = Math.max(0, now() - startedAt);
      const recordedChunks = chunks;
      chunks = [];
      const fallbackMime = recorder.mimeType || selectedMime || 'audio/webm';
      releaseHardware();

      if (abortedByError) {
        return;
      }

      if (recordedChunks.length === 0) {
        onError?.({
          code: 'EMPTY_CLIP',
          message: 'That recording came out empty. Please tap Record and try again.',
        });
        return;
      }

      let arrayBuffer;
      let mimeType = fallbackMime;
      try {
        const blob = new Blob(recordedChunks, { type: fallbackMime });
        mimeType = blob.type || fallbackMime;
        arrayBuffer = await blob.arrayBuffer();
      } catch (err) {
        onError?.(mapRecorderError(err));
        return;
      }

      if (!arrayBuffer || arrayBuffer.byteLength === 0) {
        onError?.({
          code: 'EMPTY_CLIP',
          message: 'That recording came out empty. Please tap Record and try again.',
        });
        return;
      }

      if (durationMs < MIN_CLIP_MS) {
        onError?.({
          code: 'CLIP_TOO_SHORT',
          message: 'That clip was too short. Speak for a moment, then tap Stop.',
        });
        return;
      }

      onStop?.({
        data: arrayBuffer,
        mimeType,
        durationMs,
      });
    };

    try {
      // Call start() with NO timeslice so iPad Safari emits a single valid MP4 moov atom.
      recorder.start();
    } catch (err) {
      releaseHardware();
      onError?.(mapRecorderError(err));
      return false;
    }

    capTimer = setTimeoutImpl(() => {
      if (recording) {
        stop();
      }
    }, MAX_CLIP_MS);

    return true;
  }

  return {
    start,
    stop,
    isRecording() {
      return recording;
    },
  };
}
