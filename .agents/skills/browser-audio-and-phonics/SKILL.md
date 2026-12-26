---
name: browser-audio-and-phonics
description: Use when building or debugging browser voice recording, MediaRecorder codecs, IndexedDB audio playback, Web Speech API TTS, offline letter-sound phonics audio, or cross-device audio import on Android Chrome and iPad Safari.
---

# Browser Audio & Phonics

**Core principle:** Tablet browsers silently break audio across codecs, autoplay locks, and TTS quirks. Never rely on live device TTS for isolated letter sounds.

## Recording (`MediaRecorder` — Android Chrome + iPad Safari)

- **Codec order:** `audio/mp4;codecs=mp4a.40.2` → `audio/mp4` → `audio/webm;codecs=opus` → `audio/webm`.
- Call `recorder.start()` with **no timeslice** so Safari emits a single MP4 with an intact `moov` atom.
- Cap clips at **12 seconds**; reject empty or accidental taps (`data.byteLength === 0` or `durationMs < 150`).
- **Always stop mic tracks** (`stream.getTracks().forEach(t => t.stop())`) in both `onstop` and `onerror`; leaving tracks open traps iPadOS in low-volume call/earpiece audio routing.
- Request microphone access **only** on the user's Record tap. Surface plain-English errors for `NotAllowedError` (denied), `NotFoundError` (no mic), and missing `navigator.mediaDevices` (insecure HTTP context).
- Store `{ data: ArrayBuffer, mimeType, durationMs }` in IndexedDB—not raw `Blob`—to avoid Safari IDB `Blob` invalidation bugs (`SPEC.md` §5.8 sketches `blob`; use `data: ArrayBuffer` internally). Convert to `Blob` only for export/download and call `URL.revokeObjectURL()` on `onended`/`onerror`.

## Cross-Device Import Verification

Never trust `<audio>.canPlayType()` alone—iOS Safari returns false `"maybe"` results. Verify imported clips with `await audioContext.decodeAudioData(arrayBuffer.slice(0))` (`.slice(0)` prevents detaching the buffer; fall back to `canPlayType` only in headless tests with no `AudioContext`). If decoding fails, notify the parent plainly and fall back to the default app voice/phoneme.

## Hybrid Prompt Playback (`[sound:x]` + Web Speech API)

- Unlock **one shared `AudioContext`** (`ctx.resume()`) on the first `pointerdown`. Play clips via `AudioBufferSourceNode`; awaiting TTS expires Safari's user-gesture token for `new Audio().play()`.
- **Normalize both `[sound:x]` and accidental raw `/x/` tokens** (e.g., `/s/`, `/sh/`) so TTS never reads *"slash ess slash"*. Create a fresh regex inside `parsePrompt` (never share a module-scoped `/g` regex).
- **Web Speech API rules:**
  - Wait once for `onvoiceschanged` with a 500ms timeout (Chrome loads async; Safari omits the event).
  - Prefer `v.localService && v.lang.startsWith('en')` so offline tablets never hang on cloud voices.
  - Keep a strong reference to the active `SpeechSynthesisUtterance` (Chrome GC drops `onend`) and add a watchdog timeout (`Math.max(4000, text.length * 140)`).
  - Call `speechSynthesis.cancel()` **only when `speaking || pending`**, then yield `~50ms` before calling `speak()` so Chrome does not swallow the next utterance.
  - If no voices exist, show a visual caption banner and still play all `[sound:*]` clips.

```js
export function parsePrompt(text) {
  const re = /\[sound:([a-z]{1,2})\]|\/([a-z]{1,2})\//gi; // fresh regex: no stateful /g bug
  const out = []; let i = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > i) out.push({ type: 'tts', text: text.slice(i, m.index).trim() });
    out.push({ type: 'sound', id: (m[1] || m[2]).toLowerCase() });
    i = re.lastIndex;
  }
  if (i < text.length) out.push({ type: 'tts', text: text.slice(i).trim() });
  return out.filter(t => t.type === 'sound' || t.text);
}

let playGen = 0, activeUtter = null, activeSrc = null;
export async function playPrompt(ctx, text, { loadSound, speakChunk, onNoTts }) {
  const gen = ++playGen;
  try { activeSrc?.stop(); } catch {} activeSrc = null;
  if ('speechSynthesis' in window && (speechSynthesis.speaking || speechSynthesis.pending)) {
    speechSynthesis.cancel();
    await new Promise(r => setTimeout(r, 50)); // avoid Chrome cancel->speak drop
  }
  for (const tok of parsePrompt(text)) {
    if (gen !== playGen) return;
    if (tok.type === 'tts') {
      if ((await speakChunk(tok.text, u => { activeUtter = u; })) === 'no-tts') onNoTts?.(text);
    } else {
      const buf = await loadSound(ctx, tok.id); // IDB family phoneme -> shipped .mp3
      if (gen !== playGen || !buf) continue;
      await new Promise(res => {
        activeSrc = ctx.createBufferSource(); activeSrc.buffer = buf;
        activeSrc.connect(ctx.destination); activeSrc.onended = () => { activeSrc = null; res(); };
        activeSrc.start();
      });
    }
  }
}
```

## Game Chef Voice Scopes & Offline Phoneme Clips

| Audio Type | Resolution Order & Rule |
|---|---|
| Everyday lines (`greeting`, `cheer`, `encourage`, `goodbye`) | **Game override → child everyday → app voice.** Record once per child, reuse across games. |
| Boss lines | Strictly `boss:<bossId>:intro \| win \| kindLoss` (`win` plays when the **child** wins). Compare `scriptHash` to prompt re-record when boss name/line changes. |
| Letter sounds (`phoneme:<key>`) | **Family tap-by-tap recording → pre-generated offline `.mp3` clip.** No batch sound-splitter in Phase 1a. |

Ship pre-generated computer clips at `assets/audio/phonemes/<key>.mp3` (mono, 44.1 kHz, 64 kbps CBR, `-16 LUFS`, 15ms anti-click pad). Run a **mandatory human listening check** on all 26 clips—especially stops (`b, d, p, t, k, g`) for zero schwa (`"buh"`/`"duh"`)—replacing any bad clip before release.

## Common Mistakes

- Using `rec.start(1000)` timeslice on Safari → broken MP4 metadata.
- Calling `speechSynthesis.cancel()` unconditionally → swallows next `speak()` on iOS.
- Using a module-level `/g` regex → skips alternating `[sound:x]` tokens.
- Playing precached files with `<audio src>` → Safari `206 Range` mismatch with SW cache.
- Using live TTS for single letters → says letter name (`"ess"`) or schwa (`"buh"`).
