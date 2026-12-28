const COUNT_HINT = 'Touch each one slowly—the last number tells how many!';

const IRREGULAR_LABELS = Object.freeze({
  leaf: Object.freeze({ singular: 'leaf', plural: 'leaves' }),
  fish: Object.freeze({ singular: 'fish', plural: 'fish' }),
  trex: Object.freeze({ singular: 'T-Rex', plural: 'T-Rexes' }),
  't-rex': Object.freeze({ singular: 'T-Rex', plural: 'T-Rexes' }),
  triceratops: Object.freeze({ singular: 'triceratops', plural: 'triceratops' }),
  volcano: Object.freeze({ singular: 'volcano', plural: 'volcanoes' }),
});

function normalizeCatalogItems(catalog) {
  return catalog &&
    typeof catalog === 'object' &&
    catalog.items &&
    typeof catalog.items === 'object' &&
    !('src' in catalog)
    ? catalog.items
    : catalog && typeof catalog === 'object'
      ? catalog
      : {};
}

function normalizeArtKeys(artKeys) {
  if (!Array.isArray(artKeys)) {
    return [];
  }
  const seen = new Set();
  const unique = [];
  for (const rawKey of artKeys) {
    if (typeof rawKey !== 'string') {
      continue;
    }
    const key = rawKey.trim();
    if (!key || seen.has(key)) {
      continue;
    }
    seen.add(key);
    unique.push(key);
  }
  return unique;
}

function isValidGenerateRange(generate) {
  return Boolean(
    generate &&
      typeof generate === 'object' &&
      Number.isInteger(generate.from) &&
      Number.isInteger(generate.to) &&
      generate.from >= 1 &&
      generate.to <= 20 &&
      generate.from <= generate.to
  );
}

function resolveCountLabels(artKey, entry) {
  const rawLabel =
    entry && typeof entry === 'object' && typeof entry.label === 'string' && entry.label.trim()
      ? entry.label.trim()
      : artKey;
  const normalized = rawLabel.toLowerCase();

  if (Object.prototype.hasOwnProperty.call(IRREGULAR_LABELS, normalized)) {
    return IRREGULAR_LABELS[normalized];
  }

  const singular = normalized;
  let plural;
  if (/[^aeiou]y$/.test(singular)) {
    plural = `${singular.slice(0, -1)}ies`;
  } else if (/(?:s|x|z|ch|sh)$/.test(singular)) {
    plural = `${singular}es`;
  } else {
    plural = `${singular}s`;
  }
  return { singular, plural };
}

function buildChoiceTriple(targetCount, index) {
  const slot = index % 3;
  const rawStart = slot === 0 ? targetCount : slot === 1 ? targetCount - 1 : targetCount - 2;
  const start = Math.max(1, Math.min(18, rawStart));
  return [start, start + 1, start + 2];
}

export function countGeneratedQuestions(generate) {
  if (!isValidGenerateRange(generate)) {
    return 0;
  }
  const uniqueArtKeys = normalizeArtKeys(generate.artKeys);
  if (uniqueArtKeys.length === 0) {
    return 0;
  }
  return (generate.to - generate.from + 1) * uniqueArtKeys.length;
}

export function expandGeneratedItems(level, catalog) {
  if (
    !level ||
    typeof level !== 'object' ||
    level.type !== 'count' ||
    !level.generate ||
    countGeneratedQuestions(level.generate) === 0
  ) {
    return [];
  }

  const items = normalizeCatalogItems(catalog);
  const uniqueArtKeys = normalizeArtKeys(level.generate.artKeys);
  const { from, to } = level.generate;
  const expanded = [];
  let idx = 0;

  for (const artKey of uniqueArtKeys) {
    const entry = Object.prototype.hasOwnProperty.call(items, artKey) ? items[artKey] : null;
    const emoji =
      entry && typeof entry === 'object' && typeof entry.emoji === 'string' && entry.emoji.trim()
        ? entry.emoji.trim()
        : '';
    const { singular, plural } = resolveCountLabels(artKey, entry);

    for (let n = from; n <= to; n += 1) {
      expanded.push({
        id: `gen-count-${artKey}-${n}`,
        speak: `How many ${plural} do you see?`,
        hint: COUNT_HINT,
        why: n === 1 ? `There is 1 ${singular}!` : `There are ${n} ${plural}!`,
        data: {
          artKey,
          ...(emoji ? { emoji } : {}),
          targetCount: n,
          layout: n <= 5 ? 'scattered' : n <= 10 ? 'line' : 'grid',
          choices: buildChoiceTriple(n, idx),
        },
      });
      idx += 1;
    }
  }

  return expanded;
}

export function getEffectiveLevelItems(level, catalog) {
  if (!level || typeof level !== 'object') {
    return [];
  }
  if (Array.isArray(level.items) && level.items.length > 0) {
    return level.items;
  }
  if (level.generate) {
    return expandGeneratedItems(level, catalog);
  }
  return [];
}
