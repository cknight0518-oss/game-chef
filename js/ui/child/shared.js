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

export function createRunInstructionGate(levelType) {
  let hasSpokenCount = false;
  const spoken = new Set();

  return {
    shouldAutoSpeak(promptText) {
      const normalized = String(promptText ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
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
    reset() {
      hasSpokenCount = false;
      spoken.clear();
    },
  };
}
