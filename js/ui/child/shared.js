import { resolveNickname } from '../safe-text.js';

export function resolveAssetSrc(src, assetBase) {
  const base = typeof assetBase === 'string' && assetBase ? assetBase : './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanSrc = String(src || '').replace(/^\.?\//, '');
  return `${normalizedBase}${cleanSrc}`;
}

export function applyThemeTokens(el, theme) {
  if (!theme || typeof theme.tokens !== 'object') {
    return;
  }
  for (const [key, value] of Object.entries(theme.tokens)) {
    if (key.startsWith('--') && typeof value === 'string') {
      el.style.setProperty(key, value);
    }
  }
}

export function formatDisplayLine(text, nickname) {
  return resolveNickname(text, nickname).replace(/\[sound:([^\]]+)\]/gi, '/$1/');
}

export function getPromptBarDisplay(item, fallbackPrompt = '', nickname = '') {
  const rawPrompt = item?.speak || fallbackPrompt || '';
  const spokenText = resolveNickname(rawPrompt, nickname);
  const fullDisplay = formatDisplayLine(rawPrompt, nickname);
  const data = item && typeof item.data === 'object' ? item.data : {};
  const choices = Array.isArray(data.choices) ? data.choices : [];
  const hasWrittenChoices =
    data.pictureOnly !== true &&
    choices.some(
      (c) =>
        c &&
        typeof c === 'object' &&
        typeof c.label === 'string' &&
        c.label.trim().length > 0 &&
        !c.artKey &&
        !c.emoji,
    );

  if (item?.answerSpoken === true && hasWrittenChoices) {
    return {
      isMasked: true,
      displayText: 'Tap the word you hear!',
      spokenText,
      peekText: fullDisplay,
    };
  }

  return {
    isMasked: false,
    displayText: fullDisplay,
    spokenText,
    peekText: '',
  };
}

function normalizePrompt(promptText) {
  return String(promptText ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function createRunInstructionGate(levelType) {
  let hasSpokenCount = false;
  let lastSpoken = null;

  return {
    shouldAutoSpeak(promptText) {
      const normalized = normalizePrompt(promptText);
      if (!normalized) {
        return false;
      }
      if (levelType === 'count') {
        if (hasSpokenCount) {
          return false;
        }
        hasSpokenCount = true;
        return true;
      }
      if (lastSpoken === normalized) {
        return false;
      }
      lastSpoken = normalized;
      return true;
    },
    markSpoken(promptText) {
      const normalized = normalizePrompt(promptText);
      if (!normalized) {
        return;
      }
      if (levelType === 'count') {
        hasSpokenCount = true;
        return;
      }
      lastSpoken = normalized;
    },
    reset() {
      hasSpokenCount = false;
      lastSpoken = null;
    },
  };
}

export function getPostLessonSuppressedPrompt(level, items = []) {
  if (level?.type === 'count') {
    return level?.promptSpeak || 'count';
  }
  const fallback = level?.promptSpeak || '';
  const uniquePrompts = new Set();
  if (Array.isArray(items)) {
    for (const item of items) {
      const norm = normalizePrompt(item?.speak || fallback);
      if (norm) {
        uniquePrompts.add(norm);
      }
    }
  }
  if (uniquePrompts.size === 1) {
    return Array.from(uniquePrompts)[0];
  }
  const yourTurnItemSpeak = level?.lesson?.yourTurn?.item?.speak;
  if (typeof yourTurnItemSpeak === 'string' && yourTurnItemSpeak.trim()) {
    return yourTurnItemSpeak;
  }
  return '';
}

export function getRepeatedInstructionPrompts(items, fallbackPrompt = '') {
  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }
  const counts = new Map();
  for (const item of items) {
    const normalized = normalizePrompt(item?.speak || fallbackPrompt);
    if (!normalized) {
      continue;
    }
    counts.set(normalized, (counts.get(normalized) || 0) + 1);
  }
  const repeated = [];
  for (const [prompt, count] of counts.entries()) {
    if (count >= 2) {
      repeated.push(prompt);
    }
  }
  return repeated;
}

export function computeReadableStepMs(text, levelType = 'pick') {
  const clean = String(text ?? '').trim();
  if (levelType === 'count' && /^\d+$/.test(clean)) {
    return 700;
  }
  return Math.max(1200, Math.min(4500, clean.length * 55));
}

export async function runWalkthroughSequence({
  steps = [],
  levelType = 'pick',
  parentReads = false,
  introPromise = null,
  introGapMs = 260,
  stepGapMs,
  isCancelled = () => false,
  waitFn = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  onStep,
  speakStep,
} = {}) {
  const safeSteps = Array.isArray(steps) ? steps : [];
  if (safeSteps.length === 0 || isCancelled()) {
    return;
  }

  const gapBetweenSteps =
    typeof stepGapMs === 'number' && Number.isFinite(stepGapMs) && stepGapMs >= 0
      ? stepGapMs
      : levelType === 'count'
        ? 220
        : 300;

  if (parentReads) {
    await waitFn(900);
    if (isCancelled()) {
      return;
    }
  } else if (introPromise) {
    try {
      await introPromise;
    } catch {
      // Ignore intro playback errors and proceed to walkthrough.
    }
    if (isCancelled()) {
      return;
    }
    if (introGapMs > 0) {
      await waitFn(introGapMs);
      if (isCancelled()) {
        return;
      }
    }
  } else if (introGapMs > 0) {
    await waitFn(introGapMs);
    if (isCancelled()) {
      return;
    }
  }

  for (let idx = 0; idx < safeSteps.length; idx += 1) {
    if (isCancelled()) {
      return;
    }
    const step = safeSteps[idx];
    const isFinal = idx === safeSteps.length - 1;
    onStep?.(step, idx, isFinal);

    const text = typeof step?.speak === 'string' ? step.speak : '';
    if (text && !parentReads && typeof speakStep === 'function') {
      const startedAt = Date.now();
      try {
        await speakStep(text, step, idx, isFinal);
      } catch {
        // Fall through to readable wait on speech failure.
      }
      if (isCancelled()) {
        return;
      }
      if (!isFinal) {
        const elapsed = Date.now() - startedAt;
        // If TTS/audio was unavailable and resolved immediately, keep a readable timer.
        const waitMs =
          elapsed < 25 ? computeReadableStepMs(text, levelType) : gapBetweenSteps;
        if (waitMs > 0) {
          await waitFn(waitMs);
        }
      }
    } else if (!isFinal) {
      const readableMs = computeReadableStepMs(text, levelType);
      await waitFn(readableMs);
    }
  }
}

/**
 * Attaches a press-and-hold gesture to a button element (pointer + keyboard).
 * Updates `--hold-progress` (0..1) via requestAnimationFrame and fires `onComplete`
 * at most once after `durationMs`.
 */
export function attachPressAndHold(buttonEl, { durationMs = 2000, onComplete, onProgress } = {}) {
  if (!buttonEl) {
    return () => {};
  }

  const targetMs = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 2000;
  const win = buttonEl.ownerDocument?.defaultView || globalThis;
  const rafFn = typeof win.requestAnimationFrame === 'function' ? (cb) => win.requestAnimationFrame(cb) : null;
  const cancelRafFn =
    typeof win.cancelAnimationFrame === 'function' ? (id) => win.cancelAnimationFrame(id) : null;
  const nowFn = () => (typeof win.performance?.now === 'function' ? win.performance.now() : Date.now());

  let holding = false;
  let completed = false;
  let activePointerId = null;
  let activeKey = null;
  let startedAt = 0;
  let timerId = null;
  let rafId = null;

  function setProgress(ratio) {
    const clamped = Math.max(0, Math.min(1, ratio));
    buttonEl.style?.setProperty('--hold-progress', String(clamped));
    onProgress?.(clamped);
  }

  function clearScheduled() {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
    if (rafId !== null) {
      cancelRafFn?.(rafId);
      rafId = null;
    }
  }

  function releaseCapturedPointer() {
    if (activePointerId !== null) {
      try {
        if (
          typeof buttonEl.hasPointerCapture !== 'function' ||
          buttonEl.hasPointerCapture(activePointerId)
        ) {
          buttonEl.releasePointerCapture?.(activePointerId);
        }
      } catch {
        // Ignore release errors on synthetic or unsupported pointer events.
      }
    }
  }

  function resetHold() {
    clearScheduled();
    releaseCapturedPointer();
    holding = false;
    activePointerId = null;
    activeKey = null;
    buttonEl.classList?.remove('is-holding');
    setProgress(0);
  }

  function completeHold() {
    if (!holding || completed) {
      return;
    }
    completed = true;
    clearScheduled();
    releaseCapturedPointer();
    holding = false;
    activePointerId = null;
    activeKey = null;
    buttonEl.classList?.remove('is-holding');
    setProgress(1);
    onComplete?.();
  }

  function tick() {
    if (!holding || completed) {
      return;
    }
    const elapsed = nowFn() - startedAt;
    const ratio = elapsed / targetMs;
    setProgress(ratio);
    if (ratio < 1 && rafFn) {
      rafId = rafFn(tick);
    }
  }

  function beginHold() {
    if (holding || buttonEl.disabled) {
      return;
    }
    holding = true;
    completed = false;
    startedAt = nowFn();
    buttonEl.classList?.add('is-holding');
    setProgress(0);
    if (rafFn) {
      rafId = rafFn(tick);
    }
    timerId = setTimeout(completeHold, targetMs);
  }

  const onPointerDown = (ev) => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) {
      return;
    }
    if (holding) {
      return;
    }
    activePointerId = ev.pointerId ?? null;
    if (activePointerId !== null) {
      try {
        buttonEl.setPointerCapture?.(activePointerId);
      } catch {
        // Ignore capture errors on synthetic or unsupported pointer events.
      }
    }
    beginHold();
  };

  const onPointerEnd = (ev) => {
    if (!holding) {
      return;
    }
    if (activePointerId !== null && ev.pointerId !== undefined && ev.pointerId !== activePointerId) {
      return;
    }
    resetHold();
  };

  const onContextMenu = (ev) => {
    if (holding) {
      ev.preventDefault();
    }
  };

  const onKeyDown = (ev) => {
    if (ev.repeat || (ev.key !== 'Enter' && ev.key !== ' ')) {
      return;
    }
    if (buttonEl.disabled) {
      return;
    }
    ev.preventDefault();
    if (holding) {
      return;
    }
    activeKey = ev.key;
    beginHold();
  };

  const onKeyUp = (ev) => {
    if (holding && activeKey !== null && ev.key === activeKey) {
      resetHold();
    }
  };

  const onBlur = () => {
    if (holding) {
      resetHold();
    }
  };

  buttonEl.style?.setProperty('--hold-progress', '0');
  buttonEl.addEventListener('pointerdown', onPointerDown);
  buttonEl.addEventListener('pointerup', onPointerEnd);
  buttonEl.addEventListener('pointercancel', onPointerEnd);
  buttonEl.addEventListener('pointerleave', onPointerEnd);
  buttonEl.addEventListener('contextmenu', onContextMenu);
  buttonEl.addEventListener('keydown', onKeyDown);
  buttonEl.addEventListener('keyup', onKeyUp);
  buttonEl.addEventListener('blur', onBlur);

  return () => {
    resetHold();
    buttonEl.removeEventListener('pointerdown', onPointerDown);
    buttonEl.removeEventListener('pointerup', onPointerEnd);
    buttonEl.removeEventListener('pointercancel', onPointerEnd);
    buttonEl.removeEventListener('pointerleave', onPointerEnd);
    buttonEl.removeEventListener('contextmenu', onContextMenu);
    buttonEl.removeEventListener('keydown', onKeyDown);
    buttonEl.removeEventListener('keyup', onKeyUp);
    buttonEl.removeEventListener('blur', onBlur);
  };
}

