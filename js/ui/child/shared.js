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
