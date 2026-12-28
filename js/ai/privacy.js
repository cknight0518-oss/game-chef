const REPLACEMENT = '[the child]';

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function collectScrubTerms({ nickname, scrubWords = [], extraScrubWords = [] } = {}) {
  const rawTerms = [];
  if (typeof nickname === 'string') {
    rawTerms.push(nickname);
  }
  if (Array.isArray(scrubWords)) {
    rawTerms.push(...scrubWords);
  }
  if (Array.isArray(extraScrubWords)) {
    rawTerms.push(...extraScrubWords);
  }

  const seenLower = new Set();
  const unique = [];
  for (const raw of rawTerms) {
    if (typeof raw !== 'string') {
      continue;
    }
    const trimmed = raw.trim();
    if (!trimmed) {
      continue;
    }
    const lower = trimmed.toLowerCase();
    if (seenLower.has(lower)) {
      continue;
    }
    seenLower.add(lower);
    unique.push(trimmed);
  }

  return unique.sort((a, b) => b.length - a.length);
}

/**
 * Replaces case-insensitive whole-word occurrences of the child's nickname
 * and any extra scrub words with "[the child]".
 * Uses a single longest-first alternation pass so longer names win over
 * prefixes and replacement text is never re-scanned.
 */
export function scrubChildNames(text, { nickname, scrubWords = [], extraScrubWords = [] } = {}) {
  if (typeof text !== 'string') {
    return '';
  }

  const terms = collectScrubTerms({ nickname, scrubWords, extraScrubWords });
  if (terms.length === 0) {
    return text;
  }

  const pattern = new RegExp(
    `(?<![A-Za-z0-9_])(?:${terms.map(escapeRegExp).join('|')})(?![A-Za-z0-9_])`,
    'gi',
  );
  return text.replace(pattern, () => REPLACEMENT);
}
