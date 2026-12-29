import { ALL_V1_ENUMS, CAPABILITIES } from '../capabilities.js';
import { countGeneratedQuestions, expandGeneratedItems } from './generator.js';
import { resolveVisual } from '../ui/visuals.js';

const INVALID_JSON_MESSAGE =
  "That didn't paste as clean game code. Try copying the whole code block again.";

const VALID_SHAPE_KINDS = new Set([
  'triangle',
  'square',
  'rectangle',
  'circle',
  'oval',
  'pentagon',
  'hexagon',
  'curved-slice',
  'open-shape',
]);

const MODE_LABELS = {
  'boss-quest': 'Boss Quest',
  'build-grow': 'Build & Grow',
  'story-mode': 'Story Mode',
};

const HTML_TAG_RE = /<\s*\/?\s*[a-z][^>]*>|<\s*script\b/i;
const UNSAFE_SCHEME_RE = /\b(?:https?:\/\/|javascript:|data:)/i;
const EVENT_HANDLER_RE =
  /(?:<\s*[a-z][^>]*\bon[a-z]+\s*=|\bon(?:abort|afterprint|animation\w+|auxclick|before\w+|blur|cancel|canplay\w*|change|click|close|contextmenu|copy|cuechange|cut|dblclick|drag\w*|durationchange|emptied|ended|error|focus\w*|formdata|gotpointercapture|hashchange|input|invalid|key\w+|load\w*|lostpointercapture|message\w*|mouse\w+|offline|online|page\w+|paste|pause|play\w*|pointer\w+|popstate|progress|ratechange|reset|resize|scroll\w*|search|securitypolicyviolation|seek\w+|select\w*|slotchange|stalled|storage|submit|suspend|timeupdate|toggle|touch\w+|transition\w+|unload|volumechange|waiting|wheel)\s*=)/i;
const SIMPLE_ARITHMETIC_RE = /(\d+)(\s*)([+\-−])(\s*)(\d+)/g;
const SOUND_TAG_RE = /\[sound:([^\]]*)\]/gi;
const SINGLE_LETTER_SOUND_RE = /^[a-z]$/i;
const HEART_WORDS = new Set([
  'the',
  'was',
  'said',
  'of',
  'from',
  'have',
  'they',
  'what',
  'are',
  'were',
  'there',
  'want',
]);
const SELF_INTRO_RE =
  /\b(?:[Ii]['’]?[Mm]|[Ii]\s+[Aa][Mm]|[Mm][Yy]\s+[Nn][Aa][Mm][Ee]\s+[Ii][Ss])\s+([A-Z][a-zA-Z0-9'-]*(?:\s+[A-Z][a-zA-Z0-9'-]*)*)/g;

const FNV_OFFSET = 0xcbf29ce484222325n;
const FNV_PRIME = 0x100000001b3n;
const FNV_MASK = 0xffffffffffffffffn;
const TEXT_ENCODER = new TextEncoder();

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function nonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function normalizeText(value) {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function stripSoundTags(text) {
  return String(text || '').replace(/\[sound:[^\]]*\]/gi, ' ');
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsWholeToken(text, token) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) {
    return false;
  }
  const re = new RegExp(`(?<![a-z0-9'])${escapeRegExp(cleanToken)}(?![a-z0-9'])`, 'i');
  return re.test(text);
}

function normalizeCatalogItems(catalog) {
  return catalog &&
    typeof catalog === 'object' &&
    catalog.items &&
    typeof catalog.items === 'object' &&
    !Array.isArray(catalog.items) &&
    !('src' in catalog)
    ? catalog.items
    : catalog && typeof catalog === 'object' && !Array.isArray(catalog)
      ? catalog
      : {};
}

function invalidJsonResult() {
  return {
    ok: false,
    error: {
      code: 'INVALID_JSON',
      path: '$',
      message: INVALID_JSON_MESSAGE,
    },
  };
}

function extractCandidateBlock(rawText) {
  const jsonFence = rawText.match(/```json\b[^\r\n{]*\r?\n?([\s\S]*?)```/i);
  if (jsonFence) {
    return jsonFence[1].trim();
  }

  const anyFence = rawText.match(/```[^\r\n{]*\r?\n?([\s\S]*?)```/);
  if (anyFence) {
    return anyFence[1].trim();
  }

  const firstBrace = rawText.indexOf('{');
  const lastBrace = rawText.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return rawText.slice(firstBrace, lastBrace + 1).trim();
  }

  return rawText.trim();
}

function repairPassQuotesCommentsEscapes(input) {
  let out = '';
  /** @type {null | 'straight' | 'curly'} */
  let inString = null;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    const next = i + 1 < input.length ? input[i + 1] : '';

    if (inString === null) {
      if (ch === '"') {
        inString = 'straight';
        out += '"';
      } else if (ch === '\u201c' || ch === '\u201d') {
        inString = 'curly';
        out += '"';
      } else if (ch === '\u2018' || ch === '\u2019') {
        out += "'";
      } else if (ch === '/' && next === '/') {
        i += 2;
        while (i < input.length && input[i] !== '\n') {
          i += 1;
        }
        if (i < input.length && input[i] === '\n') {
          out += '\n';
        }
      } else if (ch === '/' && next === '*') {
        i += 2;
        while (i < input.length && !(input[i] === '*' && input[i + 1] === '/')) {
          i += 1;
        }
        i += 1;
      } else {
        out += ch;
      }
      continue;
    }

    if (ch === '\\') {
      if (i + 1 < input.length) {
        if (next === '_') {
          out += '_';
        } else {
          out += `\\${next}`;
        }
        i += 1;
      } else {
        out += '\\';
      }
      continue;
    }

    if (inString === 'straight') {
      if (ch === '"') {
        inString = null;
      }
      out += ch;
    } else {
      if (ch === '\u201c' || ch === '\u201d' || ch === '"') {
        inString = null;
        out += '"';
      } else {
        out += ch;
      }
    }
  }

  return out;
}

function repairPassTrailingCommas(input) {
  let out = '';
  let inString = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];

    if (inString) {
      if (ch === '\\' && i + 1 < input.length) {
        out += `\\${input[i + 1]}`;
        i += 1;
        continue;
      }
      if (ch === '"') {
        inString = false;
      }
      out += ch;
      continue;
    }

    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }

    if (ch === ',') {
      let j = i + 1;
      while (j < input.length && (input[j] === ' ' || input[j] === '\t' || input[j] === '\r' || input[j] === '\n')) {
        j += 1;
      }
      if (j < input.length && (input[j] === '}' || input[j] === ']')) {
        continue;
      }
    }

    out += ch;
  }

  return out;
}

export function extractJsonFromText(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return invalidJsonResult();
  }

  const candidate = extractCandidateBlock(rawText);
  if (!candidate) {
    return invalidJsonResult();
  }

  try {
    const parsed = JSON.parse(candidate);
    if (isPlainObject(parsed)) {
      return { ok: true, data: parsed, repaired: false };
    }
    return invalidJsonResult();
  } catch {
    // Fall through to string-aware repair.
  }

  const repairedCandidate = repairPassTrailingCommas(
    repairPassQuotesCommentsEscapes(candidate),
  );

  try {
    const parsed = JSON.parse(repairedCandidate);
    if (isPlainObject(parsed)) {
      return { ok: true, data: parsed, repaired: true };
    }
  } catch {
    // Invalid even after repair.
  }

  return invalidJsonResult();
}

function deepClone(value) {
  if (Array.isArray(value)) {
    return value.map(deepClone);
  }
  if (isPlainObject(value)) {
    const copy = {};
    for (const [key, val] of Object.entries(value)) {
      copy[key] = deepClone(val);
    }
    return copy;
  }
  return value;
}

function stripWalkthroughFields(node) {
  if (Array.isArray(node)) {
    for (const element of node) {
      stripWalkthroughFields(element);
    }
    return node;
  }
  if (isPlainObject(node)) {
    if (Object.prototype.hasOwnProperty.call(node, 'walkthrough')) {
      delete node.walkthrough;
    }
    for (const value of Object.values(node)) {
      stripWalkthroughFields(value);
    }
  }
  return node;
}

function hoistPromptDisplayFields(node) {
  if (Array.isArray(node)) {
    for (const element of node) {
      hoistPromptDisplayFields(element);
    }
    return node;
  }
  if (isPlainObject(node)) {
    if (
      Object.prototype.hasOwnProperty.call(node, 'promptDisplay') &&
      nonEmptyString(node.promptDisplay) &&
      isPlainObject(node.data)
    ) {
      if (
        node.data.promptDisplay === undefined ||
        node.data.promptDisplay === null ||
        (typeof node.data.promptDisplay === 'string' && !node.data.promptDisplay.trim())
      ) {
        node.data.promptDisplay = node.promptDisplay;
      }
      delete node.promptDisplay;
    }
    for (const value of Object.values(node)) {
      hoistPromptDisplayFields(value);
    }
  }
  return node;
}

function scanUnsafeStrings(value, path, addError) {
  if (typeof value === 'string') {
    if (HTML_TAG_RE.test(value) || UNSAFE_SCHEME_RE.test(value) || EVENT_HANDLER_RE.test(value)) {
      addError(
        'UNSAFE_CONTENT',
        path,
        'We found a link or code inside this text. Games must be plain words only.',
      );
    }
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      scanUnsafeStrings(value[i], `${path}[${i}]`, addError);
    }
    return;
  }
  if (isPlainObject(value)) {
    for (const [key, child] of Object.entries(value)) {
      scanUnsafeStrings(child, `${path}.${key}`, addError);
    }
  }
}

function scanSoundTags(value, path, capabilities, addError) {
  if (typeof value === 'string') {
    const allowDigraphs = Boolean(capabilities?.digraphsEnabled);
    SOUND_TAG_RE.lastIndex = 0;
    let match;
    while ((match = SOUND_TAG_RE.exec(value)) !== null) {
      const raw = String(match[1] ?? '').trim();
      const valid = SINGLE_LETTER_SOUND_RE.test(raw) || (allowDigraphs && /^(?:sh|ch|th)$/i.test(raw));
      if (!valid) {
        addError(
          'UNSUPPORTED_IN_BUILD',
          path,
          `Sound tag '[sound:${raw}]' isn't available yet — only single letter sounds a through z work right now.`,
        );
      }
    }
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      scanSoundTags(value[i], `${path}[${i}]`, capabilities, addError);
    }
    return;
  }
  if (isPlainObject(value)) {
    for (const [key, child] of Object.entries(value)) {
      scanSoundTags(child, `${path}.${key}`, capabilities, addError);
    }
  }
}

function isValidShape(shape) {
  return isPlainObject(shape) && typeof shape.kind === 'string' && VALID_SHAPE_KINDS.has(shape.kind);
}

function getChoiceIdentity(choice) {
  if (choice === null || choice === undefined) {
    return '';
  }
  if (typeof choice !== 'object') {
    return `val:${normalizeText(String(choice))}`;
  }
  if (nonEmptyString(choice.label)) {
    return `label:${normalizeText(choice.label)}`;
  }
  if (typeof choice.value === 'number' && Number.isFinite(choice.value)) {
    return `num:${choice.value}`;
  }
  if (nonEmptyString(choice.artKey)) {
    return `art:${choice.artKey.trim().toLowerCase()}`;
  }
  if (nonEmptyString(choice.emoji)) {
    return `emoji:${choice.emoji.trim()}`;
  }
  if (isPlainObject(choice.shape)) {
    return `shape:${canonicalize(choice.shape)}`;
  }
  return '';
}

function parseSimpleArithmetic(text) {
  if (typeof text !== 'string') {
    return null;
  }
  const clean = stripSoundTags(text);
  SIMPLE_ARITHMETIC_RE.lastIndex = 0;
  let match;
  while ((match = SIMPLE_ARITHMETIC_RE.exec(clean)) !== null) {
    const a = Number(match[1]);
    const leftSpace = match[2];
    const opChar = match[3];
    const rightSpace = match[4];
    const b = Number(match[5]);
    const op = opChar === '+' ? '+' : '-';
    // Ignore unspaced ascending number ranges like "1-10" or "Count 3-5".
    if (opChar === '-' && !leftSpace && !rightSpace && a < b) {
      continue;
    }
    return {
      a,
      op,
      b,
      expected: op === '+' ? a + b : a - b,
    };
  }
  return null;
}

function parseChoiceNumber(choice) {
  if (!isPlainObject(choice)) {
    return null;
  }
  if (typeof choice.label === 'string' && /^-?\d+$/.test(choice.label.trim())) {
    return Number(choice.label.trim());
  }
  if (typeof choice.value === 'number' && Number.isFinite(choice.value)) {
    return choice.value;
  }
  return null;
}

function computeItemSignature(levelType, item) {
  const data = isPlainObject(item.data) ? item.data : {};
  const normSpeak = normalizeText(item.speak);
  let promptPart = normSpeak;
  let normRight = '';
  let sortedChoices = [];

  if (levelType === 'pick') {
    if (nonEmptyString(data.promptDisplay)) {
      promptPart = `${normSpeak}::${normalizeText(data.promptDisplay)}`;
    }
    const choices = Array.isArray(data.choices) ? data.choices : [];
    normRight = choices
      .filter((c) => isPlainObject(c) && c.isCorrect === true)
      .map(getChoiceIdentity)
      .sort()
      .join(',');
    sortedChoices = choices.map(getChoiceIdentity).sort();
  } else if (levelType === 'count') {
    normRight = String(data.targetCount ?? '');
    sortedChoices = Array.isArray(data.choices) ? data.choices.map(String).sort() : [];
  } else if (levelType === 'give') {
    normRight = String(data.targetCount ?? '');
  } else if (levelType === 'missing') {
    normRight = String(data.answer ?? '');
    sortedChoices = Array.isArray(data.choices) ? data.choices.map(String).sort() : [];
  } else if (levelType === 'sort') {
    const card = isPlainObject(data.card) ? data.card : {};
    normRight = `${card.binId ?? ''}:${getChoiceIdentity(card)}`;
    sortedChoices = Array.isArray(data.bins) ? data.bins.map(getChoiceIdentity).sort() : [];
  } else if (levelType === 'order') {
    const cards = Array.isArray(data.cards) ? data.cards : [];
    normRight = cards
      .map((c) => (isPlainObject(c) ? `${c.position ?? ''}:${getChoiceIdentity(c)}` : ''))
      .sort()
      .join(',');
    sortedChoices = cards.map(getChoiceIdentity).sort();
  } else if (levelType === 'spell') {
    normRight = normalizeText(data.targetWord);
    sortedChoices = Array.isArray(data.tiles)
      ? data.tiles.map((t) => normalizeText(String(t))).sort()
      : [];
  }

  return `${promptPart}||${normRight}||${sortedChoices.join('|')}`;
}

function getSpoilerTokens(levelType, data) {
  if (levelType === 'pick') {
    const choices = Array.isArray(data.choices) ? data.choices : [];
    const rightChoice = choices.find((c) => isPlainObject(c) && c.isCorrect === true);
    if (!rightChoice) {
      return [];
    }
    if (nonEmptyString(rightChoice.label)) {
      return [rightChoice.label.trim()];
    }
    if (typeof rightChoice.value === 'number' && Number.isFinite(rightChoice.value)) {
      return [String(rightChoice.value)];
    }
    if (nonEmptyString(rightChoice.artKey)) {
      return [rightChoice.artKey.trim().replace(/-/g, ' ')];
    }
    return [];
  }
  if (levelType === 'count' || levelType === 'give') {
    return Number.isInteger(data.targetCount) ? [String(data.targetCount)] : [];
  }
  if (levelType === 'missing') {
    return Number.isInteger(data.answer) ? [String(data.answer)] : [];
  }
  if (levelType === 'spell') {
    return nonEmptyString(data.targetWord) ? [data.targetWord.trim()] : [];
  }
  if (levelType === 'sort') {
    const bins = Array.isArray(data.bins) ? data.bins : [];
    const card = isPlainObject(data.card) ? data.card : null;
    if (!card || !nonEmptyString(card.binId)) {
      return [];
    }
    const targetBin = bins.find((b) => isPlainObject(b) && b.id === card.binId);
    return targetBin && nonEmptyString(targetBin.label) ? [targetBin.label.trim()] : [];
  }
  return [];
}

function checkLessonItemShapes(node, path, capabilities, addError) {
  if (!isPlainObject(node)) {
    return;
  }
  if (node.shape !== undefined && node.shape !== null && !capabilities.shapesEnabled) {
    addError(
      'UNSUPPORTED_IN_BUILD',
      `${path}.shape`,
      "Shapes aren't available yet in this test. Use a catalog picture or backup emoji instead.",
    );
  }
  if (isPlainObject(node.data)) {
    checkLessonItemShapes(node.data, `${path}.data`, capabilities, addError);
  }
  if (isPlainObject(node.card)) {
    checkLessonItemShapes(node.card, `${path}.card`, capabilities, addError);
  }
  for (const key of ['choices', 'bins', 'cards']) {
    if (Array.isArray(node[key])) {
      node[key].forEach((entry, idx) => {
        checkLessonItemShapes(entry, `${path}.${key}[${idx}]`, capabilities, addError);
      });
    }
  }
}

export function checkGame(input, { capabilities = CAPABILITIES, catalog = {} } = {}) {
  let rawGame = input;
  if (typeof input === 'string') {
    const extracted = extractJsonFromText(input);
    if (!extracted.ok) {
      return {
        ok: false,
        game: null,
        errors: [extracted.error],
        warnings: [],
      };
    }
    rawGame = extracted.data;
  }

  if (!isPlainObject(rawGame)) {
    return {
      ok: false,
      game: null,
      errors: [invalidJsonResult().error],
      warnings: [],
    };
  }

  const game = stripWalkthroughFields(deepClone(rawGame));
  const catalogItems = normalizeCatalogItems(catalog);
  const errors = [];
  const warnings = [];
  const minItems = capabilities.minItemsPerLevel ?? 15;

  const addError = (code, path, message) => {
    errors.push({ code, path, message });
  };
  const addWarning = (code, path, message) => {
    warnings.push({ code, path, message });
  };

  // 1. Recursive plain-text safety scan and sound-tag check across the entire game.
  scanUnsafeStrings(game, '$', addError);
  scanSoundTags(game, '$', capabilities, addError);

  // 1b. Hoist any stray top-level promptDisplay into item.data.promptDisplay before validation.
  hoistPromptDisplayFields(game);

  // 2. Top-level required fields, full v1 enum checks, then capability checks.
  if (game.schemaVersion !== 1) {
    addError('MISSING_REQUIRED', '$.schemaVersion', 'Game must use schemaVersion: 1.');
  }
  if (!nonEmptyString(game.id)) {
    addError('MISSING_REQUIRED', '$.id', 'Game is missing an id.');
  }
  if (!nonEmptyString(game.title)) {
    addError('MISSING_REQUIRED', '$.title', 'Game is missing a title.');
  }

  if (game.subject !== undefined && game.subject !== null) {
    if (!ALL_V1_ENUMS.subjects.includes(game.subject)) {
      addError(
        'BAD_ENUM',
        '$.subject',
        `This game uses subject '${game.subject}', which isn't in the kit.`,
      );
    } else if (Array.isArray(capabilities.subjects) && !capabilities.subjects.includes(game.subject)) {
      addError(
        'UNSUPPORTED_IN_BUILD',
        '$.subject',
        `Subject '${game.subject}' isn't available yet in this test! Pick reading or math.`,
      );
    }
  }

  if (!nonEmptyString(game.mode)) {
    addError('MISSING_REQUIRED', '$.mode', 'Game is missing a mode.');
  } else if (!ALL_V1_ENUMS.modes.includes(game.mode)) {
    addError(
      'BAD_ENUM',
      '$.mode',
      `This game uses mode '${game.mode}', which isn't in the kit.`,
    );
  } else if (Array.isArray(capabilities.modes) && !capabilities.modes.includes(game.mode)) {
    const modeLabel = MODE_LABELS[game.mode] || game.mode;
    addError(
      'UNSUPPORTED_IN_BUILD',
      '$.mode',
      `${modeLabel} isn't available yet in this test! Ask the AI to rebuild this one as Boss Quest in Jungle world.`,
    );
  }

  if (isPlainObject(game.modeConfig)) {
    if (game.modeConfig.scene !== undefined && game.modeConfig.scene !== null) {
      if (!ALL_V1_ENUMS.scenes.includes(game.modeConfig.scene)) {
        addError(
          'BAD_ENUM',
          '$.modeConfig.scene',
          `This game uses scene '${game.modeConfig.scene}', which isn't in the kit.`,
        );
      }
    }
    if (game.modeConfig.storyStyle !== undefined && game.modeConfig.storyStyle !== null) {
      if (!ALL_V1_ENUMS.storyStyles.includes(game.modeConfig.storyStyle)) {
        addError(
          'BAD_ENUM',
          '$.modeConfig.storyStyle',
          `This game uses story style '${game.modeConfig.storyStyle}', which isn't in the kit.`,
        );
      }
    }
  }

  if (!nonEmptyString(game.world)) {
    addError('MISSING_REQUIRED', '$.world', 'Game is missing a world.');
  } else if (!ALL_V1_ENUMS.worlds.includes(game.world)) {
    addError(
      'BAD_ENUM',
      '$.world',
      `This game uses world '${game.world}', which isn't in the kit. Pick one of the 10 worlds.`,
    );
  } else if (Array.isArray(capabilities.worlds) && !capabilities.worlds.includes(game.world)) {
    addError(
      'UNSUPPORTED_IN_BUILD',
      '$.world',
      `World '${game.world}' isn't available yet in this test! Ask the AI to use Jungle world.`,
    );
  }

  const seenPhaseIds = new Set();
  const seenLevelIds = new Set();
  const seenBossIds = new Set();
  const allBosses = [];
  let totalLevels = 0;

  const validateBoss = (boss, bossPath, required) => {
    if (!isPlainObject(boss)) {
      if (required) {
        addError('MISSING_REQUIRED', bossPath, 'Boss Quest phases need a boss object.');
      }
      return;
    }
    for (const field of ['id', 'name', 'introLine', 'winLine', 'kindLossLine']) {
      if (!nonEmptyString(boss[field])) {
        addError('MISSING_REQUIRED', `${bossPath}.${field}`, `Boss is missing '${field}'.`);
      }
    }
    if (nonEmptyString(boss.id)) {
      if (seenBossIds.has(boss.id)) {
        addError('DUPLICATE_ID', `${bossPath}.id`, `Two bosses share the same ID ('${boss.id}'). Each needs its own name.`);
      } else {
        seenBossIds.add(boss.id);
      }
    }
    if (!Number.isInteger(boss.targetRight) || boss.targetRight < 1 || boss.targetRight > 20) {
      addError(
        'TOO_FEW_ITEMS',
        `${bossPath}.targetRight`,
        `Boss '${boss.name || boss.id || 'boss'}' needs a right-answer goal between 1 and 20.`,
      );
    }
    allBosses.push({ boss, path: bossPath });
  };

  const checkVisualEntry = (entry, entryPath, { requirePicture, contextLabel }) => {
    if (entry.shape !== undefined && entry.shape !== null) {
      if (!capabilities.shapesEnabled) {
        addError(
          'UNSUPPORTED_IN_BUILD',
          `${entryPath}.shape`,
          "Shapes aren't available yet in this test. Use a catalog picture or backup emoji instead.",
        );
        return;
      }
      if (!isValidShape(entry.shape)) {
        const isObj = isPlainObject(entry.shape);
        addError(
          'BAD_ENUM',
          isObj ? `${entryPath}.shape.kind` : `${entryPath}.shape`,
          `Question '${contextLabel}' uses shape '${isObj ? entry.shape.kind : String(entry.shape)}', which isn't in the kit.`,
        );
        return;
      }
      return;
    }

    const hasArtKey = typeof entry.artKey === 'string' && entry.artKey.trim().length > 0;
    const visual = resolveVisual(entry, catalogItems);

    if (hasArtKey) {
      if (visual.kind === 'error') {
        addError(
          'MISSING_PICTURE',
          entryPath,
          `Question '${contextLabel}' uses picture '${entry.artKey}' which isn't in the picture list and has no backup emoji.`,
        );
      }
      return;
    }

    if (requirePicture) {
      if (visual.kind === 'error') {
        addError(
          'MISSING_PICTURE',
          entryPath,
          `Question '${contextLabel}' needs a catalog picture or backup emoji.`,
        );
      }
      return;
    }

    if (visual.kind === 'emoji' || nonEmptyString(entry.label)) {
      return;
    }

    addError(
      'MISSING_PICTURE',
      entryPath,
      `Question '${contextLabel}' needs a catalog picture, backup emoji, or printed word label.`,
    );
  };

  if (!Array.isArray(game.phases) || game.phases.length === 0) {
    addError('MISSING_REQUIRED', '$.phases', 'Game needs at least 1 phase.');
  } else {
    if (typeof capabilities.maxPhasesPerGame === 'number' && game.phases.length > capabilities.maxPhasesPerGame) {
      addError(
        'UNSUPPORTED_IN_BUILD',
        '$.phases',
        `This test supports ${capabilities.maxPhasesPerGame} phase per game, and this game has ${game.phases.length}.`,
      );
    }

    game.phases.forEach((phase, pIdx) => {
      const pPath = `$.phases[${pIdx}]`;
      if (!isPlainObject(phase)) {
        addError('MISSING_REQUIRED', pPath, `Phase ${pIdx + 1} must be an object.`);
        return;
      }

      if (!nonEmptyString(phase.id)) {
        addError('MISSING_REQUIRED', `${pPath}.id`, `Phase ${pIdx + 1} is missing an id.`);
      } else if (seenPhaseIds.has(phase.id)) {
        addError('DUPLICATE_ID', `${pPath}.id`, `Two phases share the same ID ('${phase.id}'). Each needs its own name.`);
      } else {
        seenPhaseIds.add(phase.id);
      }

      if (!nonEmptyString(phase.title)) {
        addError('MISSING_REQUIRED', `${pPath}.title`, `Phase '${phase.id || pIdx + 1}' is missing a title.`);
      }

      if (phase.world !== undefined && phase.world !== null) {
        if (!ALL_V1_ENUMS.worlds.includes(phase.world)) {
          addError(
            'BAD_ENUM',
            `${pPath}.world`,
            `This phase uses world '${phase.world}', which isn't in the kit. Pick one of the 10 worlds.`,
          );
        } else if (Array.isArray(capabilities.worlds) && !capabilities.worlds.includes(phase.world)) {
          addError(
            'UNSUPPORTED_IN_BUILD',
            `${pPath}.world`,
            `World '${phase.world}' isn't available yet in this test! Ask the AI to use Jungle world.`,
          );
        }
      }

      if (game.mode === 'boss-quest' || phase.boss !== undefined) {
        validateBoss(phase.boss, `${pPath}.boss`, game.mode === 'boss-quest');
      }

      if (!Array.isArray(phase.levels) || phase.levels.length === 0) {
        addError('MISSING_REQUIRED', `${pPath}.levels`, `Phase '${phase.title || phase.id || pIdx + 1}' needs at least 1 level.`);
        return;
      }

      phase.levels.forEach((level, lIdx) => {
        const lPath = `${pPath}.levels[${lIdx}]`;
        if (!isPlainObject(level)) {
          addError('MISSING_REQUIRED', lPath, `Level ${lIdx + 1} must be an object.`);
          return;
        }

        totalLevels += 1;
        if (typeof capabilities.maxLevelsPerGame === 'number' && totalLevels > capabilities.maxLevelsPerGame) {
          addError(
            'UNSUPPORTED_IN_BUILD',
            lPath,
            `This test supports ${capabilities.maxLevelsPerGame} level per game right now. Ask the AI to keep it to ${capabilities.maxLevelsPerGame} level.`,
          );
        }

        const levelLabel = level.title || level.id || `${lIdx + 1}`;

        if (!nonEmptyString(level.id)) {
          addError('MISSING_REQUIRED', `${lPath}.id`, `Level ${lIdx + 1} is missing an id.`);
        } else if (seenLevelIds.has(level.id)) {
          addError('DUPLICATE_ID', `${lPath}.id`, `Two levels share the same ID ('${level.id}'). Each needs its own name.`);
        } else {
          seenLevelIds.add(level.id);
        }

        if (!nonEmptyString(level.title)) {
          addError('MISSING_REQUIRED', `${lPath}.title`, `Level '${level.id || lIdx + 1}' is missing a title.`);
        }

        let typeValidV1 = false;
        if (!nonEmptyString(level.type)) {
          addError('MISSING_REQUIRED', `${lPath}.type`, `Level '${levelLabel}' is missing a type.`);
        } else if (!ALL_V1_ENUMS.levelTypes.includes(level.type)) {
          addError(
            'BAD_ENUM',
            `${lPath}.type`,
            `Level '${levelLabel}' uses type '${level.type}', which isn't in the kit.`,
          );
        } else {
          typeValidV1 = true;
          if (Array.isArray(capabilities.levelTypes) && !capabilities.levelTypes.includes(level.type)) {
            addError(
              'UNSUPPORTED_IN_BUILD',
              `${lPath}.type`,
              `Level type '${level.type}' isn't available yet in this test! Use pick or count.`,
            );
          }
        }

        if (level.miniBoss !== undefined && level.miniBoss !== null) {
          if (!capabilities.miniBossesEnabled) {
            addError(
              'UNSUPPORTED_IN_BUILD',
              `${lPath}.miniBoss`,
              "Mini-bosses aren't available yet in this test! Use one phase boss instead.",
            );
          }
          validateBoss(level.miniBoss, `${lPath}.miniBoss`, false);
        }

        if (!nonEmptyString(level.tip)) {
          addWarning(
            'MISSING_TIP',
            `${lPath}.tip`,
            `Level '${levelLabel}' is missing a parent tip.`,
          );
        }

        const validatePickData = (item, data, iPath, itemLabel, { isLesson = false } = {}) => {
          if (!Array.isArray(data.choices) || data.choices.length < 2 || data.choices.length > 3) {
            addError(
              'WRONG_CHOICE_COUNT',
              `${iPath}.data.choices`,
              "Keep choices to 2 or 3 per question so young kids aren't overwhelmed.",
            );
          }

          const seenChoiceIds = new Set();
          const seenChoiceIdentities = new Set();
          const correctChoices = [];

          if (Array.isArray(data.choices)) {
            data.choices.forEach((choice, cIdx) => {
              const cPath = `${iPath}.data.choices[${cIdx}]`;
              if (!isPlainObject(choice)) {
                addError('MISSING_REQUIRED', cPath, `Choice ${cIdx + 1} in question '${itemLabel}' must be an object.`);
                return;
              }
              if (!nonEmptyString(choice.id)) {
                addError('MISSING_REQUIRED', `${cPath}.id`, `Choice ${cIdx + 1} in question '${itemLabel}' is missing an id.`);
              } else if (seenChoiceIds.has(choice.id)) {
                addError('DUPLICATE_ID', `${cPath}.id`, `Two choices share the same ID ('${choice.id}'). Each needs its own name.`);
              } else {
                seenChoiceIds.add(choice.id);
              }

              checkVisualEntry(choice, cPath, {
                requirePicture: data.pictureOnly === true,
                contextLabel: itemLabel,
              });

              const identity = getChoiceIdentity(choice);
              if (identity) {
                if (seenChoiceIdentities.has(identity)) {
                  addError(
                    'DUPLICATE_CHOICES',
                    cPath,
                    `Question '${itemLabel}' has a duplicate choice ('${choice.label || choice.artKey || choice.emoji}').`,
                  );
                } else {
                  seenChoiceIdentities.add(identity);
                }
              }

              if (choice.isCorrect === true) {
                correctChoices.push(choice);
              }
            });

            if (data.choices.length >= 2 && data.choices.length <= 3 && correctChoices.length !== 1) {
              addError(
                'WRONG_CHOICE_COUNT',
                `${iPath}.data.choices`,
                `Question '${itemLabel}' needs exactly 1 right answer.`,
              );
            }
          }

          // #7: Heart words ("Star Words") cannot use pictureOnly picture choices.
          const normDisplay = nonEmptyString(data.promptDisplay) ? normalizeText(data.promptDisplay) : '';
          if (data.pictureOnly === true && normDisplay && HEART_WORDS.has(normDisplay)) {
            addError(
              'HEART_WORD_PICTURE',
              `${iPath}.data.promptDisplay`,
              `Heart word '${data.promptDisplay.trim()}' cannot use pictureOnly picture choices. Use written word choices instead (set answerSpoken: true, omit promptDisplay and pictureOnly, and list 2–3 similar words as choices).`,
            );
          } else if (!isLesson && data.pictureOnly === true && correctChoices.length === 1) {
            const rightChoice = correctChoices[0];
            const rightVisual = resolveVisual(rightChoice, catalogItems);
            if (rightVisual.kind === 'image' && normDisplay) {
              const keyNorm = normalizeText(rightChoice.artKey || '');
              const entry = catalogItems[rightChoice.artKey?.trim?.() || ''];
              const catLabelNorm =
                entry && typeof entry === 'object' && nonEmptyString(entry.label)
                  ? normalizeText(entry.label)
                  : '';
              const matchesWord =
                normDisplay === keyNorm ||
                normDisplay === catLabelNorm ||
                normDisplay === `${keyNorm}s` ||
                `${normDisplay}s` === keyNorm ||
                (catLabelNorm && (normDisplay === `${catLabelNorm}s` || `${normDisplay}s` === catLabelNorm));
              if (!matchesWord) {
                addWarning(
                  'PICTURE_MISMATCH',
                  `${iPath}.data.choices`,
                  `Question '${itemLabel}' shows '${data.promptDisplay.trim()}' but the right picture is '${rightChoice.artKey}' — double-check that the picture matches (ok if this is a rhyming question).`,
                );
              }
            } else if (rightVisual.kind === 'emoji') {
              addWarning(
                'EMOJI_PICTURE_CHECK',
                `${iPath}.data.choices`,
                `Question '${itemLabel}' uses an emoji (${rightChoice.emoji}) as the right picture — double-check that your child will recognize what word it stands for.`,
              );
            }
          }

          const textExpressions = [
            parseSimpleArithmetic(data.promptDisplay),
            parseSimpleArithmetic(item.speak),
          ].filter(Boolean);

          if (data.mathCheck !== undefined && data.mathCheck !== null) {
            const mc = data.mathCheck;
            const validMc =
              isPlainObject(mc) &&
              (mc.op === '+' || mc.op === '-') &&
              Number.isInteger(mc.a) &&
              Number.isInteger(mc.b) &&
              Number.isInteger(mc.answer);

            if (!validMc) {
              addError(
                'BAD_MATH',
                `${iPath}.data.mathCheck`,
                `Question '${itemLabel}' has an invalid mathCheck object.`,
              );
            } else {
              const expected = mc.op === '+' ? mc.a + mc.b : mc.a - mc.b;
              if (mc.answer !== expected) {
                addError(
                  'BAD_MATH',
                  `${iPath}.data.mathCheck`,
                  `The sum says ${mc.a} ${mc.op} ${mc.b}, which is ${expected}, not ${mc.answer}.`,
                );
              }
              if (correctChoices.length === 1) {
                const rightNum = parseChoiceNumber(correctChoices[0]);
                if (rightNum !== null && rightNum !== mc.answer) {
                  addError(
                    'BAD_MATH',
                    `${iPath}.data.choices`,
                    `The right choice says ${rightNum}, which does not match mathCheck answer ${mc.answer}.`,
                  );
                }
              }
              for (const expr of textExpressions) {
                if (expr.op !== mc.op || expr.a !== mc.a || expr.b !== mc.b) {
                  addError(
                    'BAD_MATH',
                    `${iPath}.data.mathCheck`,
                    `The question says ${expr.a} ${expr.op} ${expr.b}, which does not match mathCheck (${mc.a} ${mc.op} ${mc.b}).`,
                  );
                }
              }
            }
          } else if (textExpressions.length > 0) {
            const expr = textExpressions[0];
            addError(
              'BAD_MATH',
              `${iPath}.data.mathCheck`,
              `Arithmetic question '${expr.a} ${expr.op} ${expr.b}' needs a mathCheck object so the checker can verify the answer.`,
            );
          }
        };

        const validateCountData = (data, iPath, itemLabel) => {
          const validTarget = Number.isInteger(data.targetCount) && data.targetCount >= 1 && data.targetCount <= 20;
          if (!validTarget) {
            addError(
              'BAD_MATH',
              `${iPath}.data.targetCount`,
              `Count question '${itemLabel}' needs a whole-number target between 1 and 20.`,
            );
          }

          if (!Array.isArray(data.choices) || data.choices.length < 2 || data.choices.length > 3) {
            addError(
              'WRONG_CHOICE_COUNT',
              `${iPath}.data.choices`,
              "Keep choices to 2 or 3 per question so young kids aren't overwhelmed.",
            );
          } else {
            const seenNums = new Set();
            data.choices.forEach((choiceVal, cIdx) => {
              if (!Number.isInteger(choiceVal) || choiceVal < 1 || choiceVal > 20) {
                addError(
                  'BAD_MATH',
                  `${iPath}.data.choices[${cIdx}]`,
                  'Count choices must be whole numbers between 1 and 20.',
                );
              } else if (seenNums.has(choiceVal)) {
                addError(
                  'DUPLICATE_CHOICES',
                  `${iPath}.data.choices[${cIdx}]`,
                  `Question '${itemLabel}' has the answer '${choiceVal}' twice.`,
                );
              } else {
                seenNums.add(choiceVal);
              }
            });

            if (validTarget && !data.choices.includes(data.targetCount)) {
              addError(
                'BAD_MATH',
                `${iPath}.data.choices`,
                `Count question '${itemLabel}' target ${data.targetCount} is missing from its choices.`,
              );
            }
          }

          checkVisualEntry(data, `${iPath}.data`, {
            requirePicture: true,
            contextLabel: itemLabel,
          });
        };

        if (!isPlainObject(level.lesson)) {
          addError('MISSING_REQUIRED', `${lPath}.lesson`, `Level '${levelLabel}' is missing its 3-step lesson.`);
        } else {
          for (const step of ['watch', 'together', 'yourTurn']) {
            const stepObj = level.lesson[step];
            const stepItemPath = `${lPath}.lesson.${step}.item`;
            if (!isPlainObject(stepObj) || !nonEmptyString(stepObj.speak)) {
              addError(
                'MISSING_REQUIRED',
                `${lPath}.lesson.${step}.speak`,
                `Level '${levelLabel}' is missing its lesson '${step}' spoken line.`,
              );
            }
            if (!isPlainObject(stepObj)) {
              continue;
            }
            const needsLessonItem =
              (step === 'together' || step === 'yourTurn') &&
              (level.type === 'pick' || level.type === 'count');
            if (stepObj.item === undefined || stepObj.item === null) {
              if (needsLessonItem) {
                addError(
                  'MISSING_REQUIRED',
                  stepItemPath,
                  `Level '${levelLabel}' lesson step '${step}' needs a playable item.`,
                );
              }
              continue;
            }
            if (!isPlainObject(stepObj.item)) {
              addError(
                'MISSING_REQUIRED',
                stepItemPath,
                `Level '${levelLabel}' lesson step '${step}' item must be an object.`,
              );
              continue;
            }
            if (level.type === 'pick' || level.type === 'count') {
              if (!isPlainObject(stepObj.item.data)) {
                addError(
                  'MISSING_REQUIRED',
                  `${stepItemPath}.data`,
                  `Level '${levelLabel}' lesson step '${step}' item is missing its data object.`,
                );
              } else if (level.type === 'pick') {
                validatePickData(stepObj.item, stepObj.item.data, stepItemPath, `lesson.${step}`, {
                  isLesson: true,
                });
              } else {
                validateCountData(stepObj.item.data, stepItemPath, `lesson.${step}`);
              }
            } else {
              checkLessonItemShapes(stepObj.item, stepItemPath, capabilities, addError);
            }
          }
        }

        const hasItemsArray = Array.isArray(level.items) && level.items.length > 0;
        const hasGenerate = isPlainObject(level.generate);

        if (level.generate !== undefined && level.generate !== null && !hasGenerate) {
          addError('MISSING_REQUIRED', `${lPath}.generate`, `Level '${levelLabel}' has an invalid generate block.`);
        }

        if (hasGenerate) {
          const generateAllowed =
            typeValidV1 &&
            Array.isArray(capabilities.generateTypes) &&
            capabilities.generateTypes.includes(level.type);

          if (typeValidV1 && !generateAllowed) {
            addError(
              'UNSUPPORTED_IN_BUILD',
              `${lPath}.generate`,
              `Auto-generating '${level.type}' questions isn't available yet in this test.`,
            );
          }

          if (generateAllowed && (level.type === 'count' || level.type === 'give' || level.type === 'missing')) {
            const gen = level.generate;
            const validBounds =
              Number.isInteger(gen.from) &&
              Number.isInteger(gen.to) &&
              gen.from >= 1 &&
              gen.to <= 20 &&
              gen.from <= gen.to;

            if (!validBounds) {
              addError(
                'BAD_MATH',
                `${lPath}.generate`,
                "Generator range must be whole numbers from 1 to 20, with 'from' no higher than 'to'.",
              );
            }

            if (level.type === 'count' || level.type === 'give') {
              if (!Array.isArray(gen.artKeys) || gen.artKeys.length === 0) {
                addError(
                  'MISSING_REQUIRED',
                  `${lPath}.generate.artKeys`,
                  `Level '${levelLabel}' needs at least one picture key in generate.artKeys.`,
                );
              } else {
                gen.artKeys.forEach((artKey, kIdx) => {
                  if (!nonEmptyString(artKey)) {
                    addError(
                      'MISSING_PICTURE',
                      `${lPath}.generate.artKeys[${kIdx}]`,
                      `Level '${levelLabel}' has a blank picture key in generate.artKeys.`,
                    );
                    return;
                  }
                  const visual = resolveVisual({ artKey: artKey.trim() }, catalogItems);
                  if (visual.kind === 'error') {
                    addError(
                      'MISSING_PICTURE',
                      `${lPath}.generate.artKeys[${kIdx}]`,
                      `Generator uses picture '${artKey}' which isn't in the picture list.`,
                    );
                  }
                });

                if (validBounds) {
                  const formulaCount = countGeneratedQuestions(gen);
                  let effectiveCount = formulaCount;
                  if (level.type === 'count') {
                    const expanded = expandGeneratedItems(level, catalogItems);
                    const uniqueExpandedCount = new Set(
                      expanded.map((it) => computeItemSignature('count', it)),
                    ).size;
                    effectiveCount = Math.min(formulaCount, uniqueExpandedCount);
                  }
                  if (effectiveCount < minItems) {
                    addError(
                      'TOO_FEW_ITEMS',
                      `${lPath}.generate`,
                      `Level '${levelLabel}' only has ${effectiveCount} different questions—add more numbers or pictures to reach at least ${minItems}.`,
                    );
                  }
                }
              }
            } else if (level.type === 'missing' && validBounds) {
              const poolCount = gen.to - gen.from + 1;
              if (poolCount < minItems) {
                addError(
                  'TOO_FEW_ITEMS',
                  `${lPath}.generate`,
                  `Level '${levelLabel}' only has ${poolCount} different questions—expand the range to reach at least ${minItems}.`,
                );
              }
            }
          }
        }

        if (!hasItemsArray && !hasGenerate) {
          addError(
            'MISSING_REQUIRED',
            `${lPath}.items`,
            `Level '${levelLabel}' needs at least ${minItems} questions (or a 'generate' range for count levels).`,
          );
          return;
        }

        if (!hasItemsArray) {
          return;
        }

        const seenItemIds = new Set();
        const uniqueSignatures = new Set();

        level.items.forEach((item, iIdx) => {
          const iPath = `${lPath}.items[${iIdx}]`;
          if (!isPlainObject(item)) {
            addError('MISSING_REQUIRED', iPath, `Question ${iIdx + 1} in level '${levelLabel}' must be an object.`);
            return;
          }

          const itemLabel = item.id || `${iIdx + 1}`;
          if (!nonEmptyString(item.id)) {
            addError('MISSING_REQUIRED', `${iPath}.id`, `Level '${levelLabel}' is missing an id for question ${iIdx + 1}.`);
          } else if (seenItemIds.has(item.id)) {
            addError('DUPLICATE_ID', `${iPath}.id`, `Two questions share the same ID ('${item.id}'). Each needs its own name.`);
          } else {
            seenItemIds.add(item.id);
          }

          if (!nonEmptyString(item.speak)) {
            addError('MISSING_REQUIRED', `${iPath}.speak`, `Level '${levelLabel}' is missing its spoken prompt for question ${itemLabel}.`);
          }
          if (!nonEmptyString(item.hint)) {
            addError('MISSING_REQUIRED', `${iPath}.hint`, `Level '${levelLabel}' is missing its hint for question ${itemLabel}.`);
          }
          if (!nonEmptyString(item.why)) {
            addError('MISSING_REQUIRED', `${iPath}.why`, `Level '${levelLabel}' is missing its why line for question ${itemLabel}.`);
          }

          if (!isPlainObject(item.data)) {
            addError('MISSING_REQUIRED', `${iPath}.data`, `Question '${itemLabel}' is missing its data object.`);
            return;
          }

          const data = item.data;

          if (level.type === 'pick') {
            validatePickData(item, data, iPath, itemLabel, { isLesson: false });
          } else if (level.type === 'count') {
            validateCountData(data, iPath, itemLabel);
          } else if (level.type === 'give') {
            const validTarget = Number.isInteger(data.targetCount) && data.targetCount >= 1 && data.targetCount <= 20;
            if (!validTarget) {
              addError(
                'BAD_MATH',
                `${iPath}.data.targetCount`,
                `Give question '${itemLabel}' needs a whole-number target between 1 and 20.`,
              );
            } else if (data.traySize !== undefined && (!Number.isInteger(data.traySize) || data.traySize < data.targetCount)) {
              addError(
                'BAD_MATH',
                `${iPath}.data.traySize`,
                `Give question '${itemLabel}' traySize must be at least ${data.targetCount}.`,
              );
            }
            checkVisualEntry(data, `${iPath}.data`, {
              requirePicture: true,
              contextLabel: itemLabel,
            });
          } else if (level.type === 'missing') {
            const validAnswer = Number.isInteger(data.answer);
            if (!validAnswer) {
              addError(
                'BAD_MATH',
                `${iPath}.data.answer`,
                `Missing-number question '${itemLabel}' needs a whole-number answer.`,
              );
            }

            if (!Array.isArray(data.choices) || data.choices.length < 2 || data.choices.length > 3) {
              addError(
                'WRONG_CHOICE_COUNT',
                `${iPath}.data.choices`,
                'Keep choices to 2 or 3 per question so young kids aren\'t overwhelmed.',
              );
            } else {
              const seenNums = new Set();
              data.choices.forEach((val, cIdx) => {
                if (!Number.isInteger(val)) {
                  addError(
                    'BAD_MATH',
                    `${iPath}.data.choices[${cIdx}]`,
                    'Missing-number choices must be whole numbers.',
                  );
                } else if (seenNums.has(val)) {
                  addError(
                    'DUPLICATE_CHOICES',
                    `${iPath}.data.choices[${cIdx}]`,
                    `Question '${itemLabel}' has the answer '${val}' twice.`,
                  );
                } else {
                  seenNums.add(val);
                }
              });
              if (validAnswer && !data.choices.includes(data.answer)) {
                addError(
                  'BAD_MATH',
                  `${iPath}.data.choices`,
                  `Missing-number question '${itemLabel}' answer ${data.answer} is missing from its choices.`,
                );
              }
            }

            if (!Array.isArray(data.sequence) || data.sequence.length < 2) {
              addError(
                'BAD_MATH',
                `${iPath}.data.sequence`,
                `Missing-number question '${itemLabel}' needs a sequence array with at least 2 slots.`,
              );
            } else {
              const nullIndices = [];
              const knownIndices = [];
              let hasInvalidSlot = false;

              data.sequence.forEach((val, sIdx) => {
                if (val === null) {
                  nullIndices.push(sIdx);
                } else if (Number.isInteger(val)) {
                  knownIndices.push(sIdx);
                } else {
                  hasInvalidSlot = true;
                }
              });

              if (hasInvalidSlot) {
                addError(
                  'BAD_MATH',
                  `${iPath}.data.sequence`,
                  `Missing-number question '${itemLabel}' sequence slots must be whole numbers or null.`,
                );
              }
              if (nullIndices.length !== 1) {
                addError(
                  'BAD_MATH',
                  `${iPath}.data.sequence`,
                  `Missing-number question '${itemLabel}' must have exactly 1 gap.`,
                );
              }

              if (!hasInvalidSlot && nullIndices.length === 1) {
                const gapIdx = nullIndices[0];
                const anchorIdx = knownIndices[0];
                let step = null;
                let stepValid = true;

                if (data.skipBy !== undefined && data.skipBy !== null) {
                  if (!Number.isInteger(data.skipBy) || data.skipBy === 0) {
                    addError(
                      'BAD_MATH',
                      `${iPath}.data.skipBy`,
                      `Missing-number question '${itemLabel}' skipBy must be a non-zero whole number.`,
                    );
                    stepValid = false;
                  } else {
                    step = data.skipBy;
                  }
                } else if (knownIndices.length >= 2) {
                  const first = knownIndices[0];
                  const second = knownIndices[1];
                  const rawStep = (data.sequence[second] - data.sequence[first]) / (second - first);
                  if (!Number.isInteger(rawStep)) {
                    addError(
                      'BAD_MATH',
                      `${iPath}.data.sequence`,
                      `Missing-number question '${itemLabel}' does not have a steady whole-number step.`,
                    );
                    stepValid = false;
                  } else {
                    step = rawStep;
                  }
                }

                if (stepValid && step !== null) {
                  const consistent = knownIndices.every(
                    (k) => data.sequence[k] === data.sequence[anchorIdx] + (k - anchorIdx) * step,
                  );
                  if (!consistent) {
                    addError(
                      'BAD_MATH',
                      `${iPath}.data.sequence`,
                      `Missing-number question '${itemLabel}' sequence does not follow a steady step of ${step}.`,
                    );
                  } else if (validAnswer) {
                    const expected = data.sequence[anchorIdx] + (gapIdx - anchorIdx) * step;
                    if (data.answer !== expected) {
                      addError(
                        'BAD_MATH',
                        `${iPath}.data.answer`,
                        `Missing-number question '${itemLabel}' answer ${data.answer} does not match expected ${expected}.`,
                      );
                    }
                  }
                }
              }
            }
          } else if (level.type === 'sort') {
            const bins = Array.isArray(data.bins) ? data.bins : null;
            if (!bins || bins.length < 2 || bins.length > 3) {
              addError(
                'WRONG_CHOICE_COUNT',
                `${iPath}.data.bins`,
                'Sort questions need 2 or 3 bins.',
              );
            }
            if (bins) {
              bins.forEach((bin, bIdx) => {
                if (isPlainObject(bin)) {
                  checkVisualEntry(bin, `${iPath}.data.bins[${bIdx}]`, {
                    requirePicture: false,
                    contextLabel: itemLabel,
                  });
                }
              });
            }

            const binIds = new Set(
              (bins || []).filter((b) => isPlainObject(b) && nonEmptyString(b.id)).map((b) => b.id),
            );
            if (!isPlainObject(data.card) || !nonEmptyString(data.card.binId) || (binIds.size > 0 && !binIds.has(data.card.binId))) {
              addError(
                'WRONG_CHOICE_COUNT',
                `${iPath}.data.card`,
                `Sort question '${itemLabel}' needs a single card matching one of its bins.`,
              );
            }
            if (isPlainObject(data.card)) {
              checkVisualEntry(data.card, `${iPath}.data.card`, {
                requirePicture: false,
                contextLabel: itemLabel,
              });
            }
          } else if (level.type === 'order') {
            if (!Array.isArray(data.cards) || data.cards.length < 3 || data.cards.length > 5) {
              addError(
                'WRONG_CHOICE_COUNT',
                `${iPath}.data.cards`,
                'Order questions need 3 to 5 cards.',
              );
            }
            if (Array.isArray(data.cards)) {
              data.cards.forEach((card, cIdx) => {
                if (isPlainObject(card)) {
                  checkVisualEntry(card, `${iPath}.data.cards[${cIdx}]`, {
                    requirePicture: false,
                    contextLabel: itemLabel,
                  });
                }
              });
            }
          } else if (level.type === 'spell') {
            if (!nonEmptyString(data.targetWord)) {
              addError('MISSING_REQUIRED', `${iPath}.data.targetWord`, `Spell question '${itemLabel}' is missing targetWord.`);
            }
            if (!Array.isArray(data.tiles) || data.tiles.length === 0) {
              addError('MISSING_REQUIRED', `${iPath}.data.tiles`, `Spell question '${itemLabel}' is missing letter tiles.`);
            }
          }

          uniqueSignatures.add(computeItemSignature(level.type, item));

          // Warning: POSSIBLE_SPOILER
          const spoilerTokens = getSpoilerTokens(level.type, data);
          if (spoilerTokens.length > 0) {
            if (level.type !== 'spell' && item.answerSpoken !== true && nonEmptyString(item.speak)) {
              const cleanSpeak = stripSoundTags(item.speak);
              if (spoilerTokens.some((tok) => containsWholeToken(cleanSpeak, tok))) {
                addWarning(
                  'POSSIBLE_SPOILER',
                  `${iPath}.speak`,
                  `Question '${itemLabel}' may say the answer aloud. Set answerSpoken: true if that is on purpose.`,
                );
              }
            }
            if (nonEmptyString(item.hint)) {
              const cleanHint = stripSoundTags(item.hint);
              if (spoilerTokens.some((tok) => containsWholeToken(cleanHint, tok))) {
                addWarning(
                  'POSSIBLE_SPOILER',
                  `${iPath}.hint`,
                  `The hint for question '${itemLabel}' may give away the answer.`,
                );
              }
            }
          }
        });

        if (uniqueSignatures.size < minItems) {
          const needed = minItems - uniqueSignatures.size;
          addError(
            'TOO_FEW_ITEMS',
            `${lPath}.items`,
            `Level '${levelLabel}' only has ${uniqueSignatures.size} different questions—add at least ${needed} more so your child can't pass just by memorizing.`,
          );
        }
      });
    });
  }

  // 3. Warning: BOSS_NAME_MISMATCH across all bosses (phase bosses + mini-bosses).
  for (const { boss, path: bossPath } of allBosses) {
    const ownName = nonEmptyString(boss.name) ? boss.name.trim() : '';
    if (!ownName) {
      continue;
    }
    const ownLower = ownName.toLowerCase();
    const otherNames = allBosses
      .map((entry) => (nonEmptyString(entry.boss.name) ? entry.boss.name.trim() : ''))
      .filter((name) => name && name.toLowerCase() !== ownLower && !ownLower.includes(name.toLowerCase()));

    for (const field of ['introLine', 'winLine', 'kindLossLine']) {
      const line = boss[field];
      if (!nonEmptyString(line)) {
        continue;
      }

      const mentionedOther = otherNames.find((other) => containsWholeToken(line, other));
      if (mentionedOther) {
        addWarning(
          'BOSS_NAME_MISMATCH',
          `${bossPath}.${field}`,
          `Boss '${ownName}' mentions another boss ('${mentionedOther}') in ${field}.`,
        );
        continue;
      }

      SELF_INTRO_RE.lastIndex = 0;
      let match;
      while ((match = SELF_INTRO_RE.exec(line)) !== null) {
        const spokenName = match[1].trim();
        if (spokenName.toLowerCase() !== ownLower) {
          addWarning(
            'BOSS_NAME_MISMATCH',
            `${bossPath}.${field}`,
            `Boss '${ownName}' introduces itself as '${spokenName}' in ${field}.`,
          );
          break;
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    game,
    errors,
    warnings,
  };
}

export function formatFixMessage(errors, warnings = []) {
  const errList = Array.isArray(errors) ? errors : [];
  const warnList = Array.isArray(warnings) ? warnings : [];
  const lines = [];

  if (errList.length > 0) {
    lines.push('Please fix the blocking issues below in the game JSON:');
    lines.push('');
    for (const err of errList) {
      lines.push(`- [${err.code}] ${err.path}: ${err.message}`);
    }
  } else {
    lines.push('There are no blocking errors, only optional suggestions to consider:');
  }

  if (warnList.length > 0) {
    lines.push('');
    lines.push('Optional warnings (you can also tidy these up while you are in there):');
    for (const warn of warnList) {
      lines.push(`- [${warn.code}] ${warn.path}: ${warn.message}`);
    }
  }

  lines.push('');
  lines.push(
    'Please reply with one updated fenced JSON code block containing the fixed game, with no walkthrough field (the app writes all walkthroughs itself).',
  );

  return lines.join('\n');
}

function canonicalize(value) {
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? 'null' : canonicalize(item))).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const keys = Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalize(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value === undefined ? null : value);
}

export function computeContentHash(gameJson) {
  const bytes = TEXT_ENCODER.encode(canonicalize(gameJson));
  let hash = FNV_OFFSET;
  for (const byte of bytes) {
    hash ^= BigInt(byte);
    hash = (hash * FNV_PRIME) & FNV_MASK;
  }
  return hash.toString(16).padStart(16, '0');
}

export function mergeReplacementItems(
  draftGame,
  rawPasteText,
  { capabilities = CAPABILITIES, catalog = {} } = {},
) {
  const extracted = extractJsonFromText(rawPasteText);
  if (!extracted.ok) {
    return {
      ok: false,
      game: null,
      addedCount: 0,
      errors: [extracted.error],
      warnings: [],
    };
  }
  const incoming = extracted.data?.items;
  if (!Array.isArray(incoming) || incoming.length === 0) {
    return {
      ok: false,
      game: null,
      addedCount: 0,
      errors: [
        {
          code: 'MISSING_REQUIRED',
          path: '$.items',
          message:
            'Paste a JSON block with `{ "items": [ ... ] }` containing at least one new question.',
        },
      ],
      warnings: [],
    };
  }

  const candidate = deepClone(draftGame);
  const level = candidate?.phases?.[0]?.levels?.[0];
  if (!isPlainObject(level) || !Array.isArray(level.items)) {
    return {
      ok: false,
      game: null,
      addedCount: 0,
      errors: [
        {
          code: 'MISSING_REQUIRED',
          path: '$.phases[0].levels[0].items',
          message: 'This level does not have an editable items list.',
        },
      ],
      warnings: [],
    };
  }

  level.items.push(...deepClone(incoming));
  const checked = checkGame(candidate, { capabilities, catalog });
  if (!checked.ok || !checked.game) {
    return {
      ok: false,
      game: null,
      addedCount: 0,
      errors: checked.errors,
      warnings: checked.warnings,
    };
  }

  return {
    ok: true,
    game: checked.game,
    addedCount: incoming.length,
    errors: [],
    warnings: checked.warnings,
  };
}

