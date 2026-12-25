/* Sound effects and read-aloud voice.
   Modular so offline phoneme clips (Piece 3) and future parent recordings plug right in. */

import { named } from "./storage.js";

const wait = ms => new Promise(r => setTimeout(r, ms));

export function createAudio(getState) {
  let ctx = null;
  let turn = 0;

  function beep(...freqs) {
    const s = getState();
    if (s && s.sfx === false) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      ctx ||= new AudioCtx();
      ctx.resume?.();
      freqs.forEach((hz, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = ctx.currentTime + i * 0.11;
        osc.type = "triangle";
        osc.frequency.value = hz;
        gain.gain.setValueAtTime(0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.24);
      });
    } catch {
      // Audio is optional; never block play.
    }
  }

  function hasSpeech() {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  }

  function say(text, options = {}) {
    const s = getState();
    const clean = named(text, s?.name || "");
    const { force = false } = options;
    const my = ++turn;

    if (!clean.trim()) return Promise.resolve();
    if (!force && (s?.coplay || s?.voice === false)) {
      return wait(Math.min(900, 260 + clean.length * 14));
    }
    if (!hasSpeech()) {
      return wait(Math.min(2400, 500 + clean.length * 35));
    }

    return new Promise(done => {
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        done();
      };
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(clean);
        u.rate = 0.88;
        u.lang = "en-US";
        const voices = window.speechSynthesis.getVoices?.() || [];
        const localEn = voices.find(v => /^en[-_]US/i.test(v.lang) && v.localService)
          || voices.find(v => /^en[-_]US/i.test(v.lang));
        if (localEn) u.voice = localEn;
        u.onend = u.onerror = finish;
        window.speechSynthesis.speak(u);
        setTimeout(() => {
          if (my === turn) finish();
        }, 1800 + clean.length * 95);
      } catch {
        finish();
      }
    });
  }

  function stop() {
    turn++;
    try {
      if (hasSpeech()) window.speechSynthesis.cancel();
    } catch {
      // Ignore speech cancellation errors.
    }
  }

  return { beep, say, stop, hasSpeech };
}
