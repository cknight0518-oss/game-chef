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

function normalizePrompt(promptText) {
  return String(promptText ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function createRunInstructionGate(levelType) {
  let hasSpokenCount = false;
  const spoken = new Set();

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
      if (spoken.has(normalized)) {
        return false;
      }
      spoken.add(normalized);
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
      spoken.add(normalized);
    },
    reset() {
      hasSpokenCount = false;
      spoken.clear();
    },
  };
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

