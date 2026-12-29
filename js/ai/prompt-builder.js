import { ALL_V1_ENUMS, CAPABILITIES } from '../capabilities.js';

const SECTION_3_RE = /^## 3\. Kit Building Blocks[\s\S]*?(?=^## 4\.)/m;

const WORLD_LABELS = Object.freeze({
  meadow: 'meadow (sunny meadow)',
  ocean: 'ocean (ocean & sea creatures)',
  space: 'space (outer space & planets)',
  city: 'city (city helpers & streets)',
  snow: 'snow (snowy peaks)',
  jungle: 'jungle (dinosaurs & jungle animals)',
  farm: 'farm (farmyard friends)',
  castle: 'castle (castle & dragons)',
  tracks: 'tracks (trucks & trains)',
  night: 'night (cozy night sky)',
});

const MODE_LABELS = Object.freeze({
  'boss-quest': 'Boss Quest',
  'build-grow': 'Build & Grow',
  'story-mode': 'Story Mode',
});

const SUBJECT_LABELS = Object.freeze({
  reading: 'Reading',
  math: 'Math',
  both: 'Reading & Math',
});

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

function getActiveLists(capabilities = CAPABILITIES) {
  const worlds = Array.isArray(capabilities.worlds) ? capabilities.worlds : [];
  const modes = Array.isArray(capabilities.modes) ? capabilities.modes : [];
  const levelTypes = Array.isArray(capabilities.levelTypes) ? capabilities.levelTypes : [];
  const generateTypes = Array.isArray(capabilities.generateTypes) ? capabilities.generateTypes : [];
  const subjects = Array.isArray(capabilities.subjects) ? capabilities.subjects : [];
  return { worlds, modes, levelTypes, generateTypes, subjects };
}

function formatWorldList(worlds) {
  return worlds.map((w) => WORLD_LABELS[w] || w).join(', ');
}

function formatModeNameList(modes) {
  return modes.map((m) => (MODE_LABELS[m] ? `${MODE_LABELS[m]} (\`${m}\`)` : `\`${m}\``)).join(', ');
}

function formatModeDetail(mode, capabilities) {
  if (mode === 'boss-quest') {
    if (capabilities.miniBossesEnabled) {
      return 'Boss Quest (`boss-quest`) — world map across phases, silly mini-bosses (6 right) and big phase bosses (10 right, 3 hearts, painless kind loss + instant Try Again, no hints or walkthroughs during boss battles).';
    }
    return 'Boss Quest (`boss-quest`) — 1 earned phase boss (10 right, 3 hearts, painless kind loss + instant Try Again, no hints or walkthroughs in the boss battle).';
  }
  if (mode === 'build-grow') {
    return 'Build & Grow (`build-grow`) — no villains; right answers and cleared levels add pieces to a scene (`garden`, `rocket`, `treehouse`, `aquarium`).';
  }
  if (mode === 'story-mode') {
    return 'Story Mode (`story-mode`) — read-along picture book (`storybook`, `adventure`, `bedtime`); answering each question turns the page.';
  }
  return `${MODE_LABELS[mode] || mode} (\`${mode}\`).`;
}

function formatLevelTypeDetail(levelType, generateTypes) {
  const canGenerate = generateTypes.includes(levelType);
  const genNote = canGenerate ? ', compact `generate` range + pictures supported' : '';
  if (levelType === 'pick') {
    return '`pick` — choose 1 of 2–3 choices max.';
  }
  if (levelType === 'count') {
    return `\`count\` — touch to count up to 20 with no running total shown${genNote}.`;
  }
  if (levelType === 'sort') {
    return '`sort` — 1 card sorted into 2–3 bins max.';
  }
  if (levelType === 'order') {
    return '`order` — tap 3–5 pictures in sequence.';
  }
  if (levelType === 'spell') {
    return '`spell` — 2–5 letter word tiles with crisp letter-sound audio.';
  }
  if (levelType === 'give') {
    return `\`give\` — put out N items and tap Done${genNote}.`;
  }
  if (levelType === 'missing') {
    return `\`missing\` — find the missing number in a linear row${genNote}.`;
  }
  return `\`${levelType}\`${genNote}.`;
}

function hasDeferredV1Features(capabilities) {
  const { worlds, modes, levelTypes, subjects } = getActiveLists(capabilities);
  return (
    modes.length < ALL_V1_ENUMS.modes.length ||
    worlds.length < ALL_V1_ENUMS.worlds.length ||
    levelTypes.length < ALL_V1_ENUMS.levelTypes.length ||
    subjects.length < ALL_V1_ENUMS.subjects.length ||
    typeof capabilities.maxLevelsPerGame === 'number' ||
    typeof capabilities.maxPhasesPerGame === 'number'
  );
}

function formatStructureLine(capabilities) {
  const maxLevels = capabilities.maxLevelsPerGame;
  const maxPhases = capabilities.maxPhasesPerGame;
  if (maxLevels === 1) {
    const phaseNote = maxPhases === 1 ? '1 phase with 1 earned boss' : '1 level total';
    return `**1 level per game** (${phaseNote}; parents can make as many separate games as they like).`;
  }
  if (typeof maxLevels === 'number') {
    return `Up to **${maxLevels} levels per game**${typeof maxPhases === 'number' ? ` across up to ${maxPhases} phases` : ''}.`;
  }
  return 'Multi-level games with no artificial 2–4 phase or level cap — grow organically from the cheat sheets and progress.';
}

function buildSection3(capabilities = CAPABILITIES) {
  const { worlds, modes, levelTypes, generateTypes } = getActiveLists(capabilities);
  const lines = [
    '## 3. Kit Building Blocks (Active Build Only)',
    '',
    '*(Use plain, friendly names in conversation and save internal IDs for the JSON.)*',
    '',
    `- **Active World${worlds.length === 1 ? '' : 's'}:** ${formatWorldList(worlds)}.`,
    `- **Active Game Mode${modes.length === 1 ? '' : 's'}:**`,
    ...modes.map((mode) => `  - ${formatModeDetail(mode, capabilities)}`),
    `- **Active Level Type${levelTypes.length === 1 ? '' : 's'}:**`,
    ...levelTypes.map((type) => `  - ${formatLevelTypeDetail(type, generateTypes)}`),
    `- **Game Structure:** ${formatStructureLine(capabilities)}`,
  ];

  if (capabilities.placementWarmupEnabled) {
    lines.push(
      '- **Placement Warm-Up:** Quick unscored check (up to 3 questions per level, stopping at the first miss) so the child starts inside their comfort zone.',
    );
  }
  if (capabilities.shapesEnabled) {
    lines.push(
      '- **Programmatic Geometry:** Built-in rotated and non-example `shape` visuals are available for geometry questions.',
    );
  }

  lines.push(
    '- **Saving & Play Time:** Progress saves automatically on the device after every answer. The daily time limit counts active play only.',
    '- **Parent Voice & Personalization:** Parents can record greetings, cheers, boss lines, and family letter sounds locally and add a nickname on their device (write `{name}` inside JSON only; never ask for their real name).',
  );

  if (hasDeferredV1Features(capabilities)) {
    lines.push(
      '- **Coming Later:** Other game modes, worlds, level types, and multi-level games are coming in a later update — share this calmly if the parent asks, and warmly plan a great game using the active options above.',
    );
  }

  lines.push('', '---', '', '');
  return lines.join('\n');
}

/**
 * Replaces only "## 3. Kit Building Blocks" (up to "## 4.") in memory
 * using the active build capabilities. Leaves docs on disk untouched.
 */
export function filterGuideForCapabilities(guideMarkdown, capabilities = CAPABILITIES) {
  if (typeof guideMarkdown !== 'string' || !SECTION_3_RE.test(guideMarkdown)) {
    throw new Error(
      'Could not find "## 3. Kit Building Blocks" heading before "## 4." in AI_CONSULTANT_GUIDE.md.',
    );
  }
  return guideMarkdown.replace(SECTION_3_RE, buildSection3(capabilities));
}

function buildAvailabilityBlock({ heading, subject, capabilities }) {
  const { worlds, modes, levelTypes } = getActiveLists(capabilities);
  const phase = capabilities.phase || '1a';
  const subjectText = SUBJECT_LABELS[subject] || subject;
  const levelTypeCodeList = levelTypes.map((t) => `\`${t}\``).join(', ');
  const structureText =
    capabilities.maxLevelsPerGame === 1
      ? '1 level per game (parents can make as many separate games as they like)'
      : typeof capabilities.maxLevelsPerGame === 'number'
        ? `up to ${capabilities.maxLevelsPerGame} levels per game`
        : 'multi-level games allowed';
  const warmupNote = capabilities.placementWarmupEnabled ? '' : ' Do not enable placement warm-up.';

  return [
    `## ${heading} (Phase ${phase} — ${subjectText})`,
    `Active build options ONLY: **${formatModeNameList(modes)}**, world **${formatWorldList(worlds)}**, level types ${levelTypeCodeList}, and **${structureText}**.${warmupNote}`,
    'Warmly stick to these active limits and **ignore any unavailable modes, worlds, level types, or multi-level features** mentioned in the attached guide or cheat sheets during this build. If the parent asks for one, kindly note it is coming in a later update and offer an option from this list.',
    'Do NOT output any JSON until you finish Step 2 (plain-English plan) and the parent says OK.',
  ].join('\n');
}

function formatCatalogList(catalogItems) {
  const entries = Object.entries(catalogItems);
  if (entries.length === 0) {
    return '(none provided — include a backup `emoji` on every picture item)';
  }
  return entries
    .map(([key, entry]) => {
      const label =
        entry && typeof entry === 'object' && typeof entry.label === 'string' && entry.label.trim()
          ? entry.label.trim()
          : key;
      return `\`${key}\` (${label})`;
    })
    .join(', ');
}

function buildExampleSkeleton({ subject, capabilities }) {
  const world = (capabilities.worlds && capabilities.worlds[0]) || 'jungle';
  const mode = (capabilities.modes && capabilities.modes[0]) || 'boss-quest';
  const warmupEnabled = Boolean(capabilities.placementWarmupEnabled);
  const isMath = subject === 'math';
  const skeletonSubject = subject === 'both' ? 'reading' : subject;

  const sampleLevel = isMath
    ? {
        id: 'p1-count-eggs',
        title: 'Count Jungle Eggs',
        type: 'count',
        skillTag: 'math.count-1-to-5',
        promptSpeak: 'How many do you see?',
        tip: 'Count real snacks together today and let your child tap each one once.',
        lesson: {
          watch: {
            speak: 'Watch me count the eggs: 1, 2, 3! There are 3 eggs.',
            item: {
              id: 'lesson-watch',
              speak: 'How many eggs do you see?',
              data: { artKey: 'egg', targetCount: 3, layout: 'scattered', choices: [3, 4, 5] },
            },
          },
          together: {
            speak: 'Let us count these leaves together. Touch each one, then tap how many!',
            item: {
              id: 'lesson-together',
              speak: 'How many leaves do you see?',
              data: { artKey: 'leaf', targetCount: 2, layout: 'scattered', choices: [1, 2, 3] },
            },
          },
          yourTurn: {
            speak: 'Your turn! How many berries do you see?',
            item: {
              id: 'lesson-turn',
              speak: 'How many berries do you see?',
              data: { artKey: 'berry', targetCount: 4, layout: 'scattered', choices: [2, 3, 4] },
            },
          },
        },
        generate: { from: 1, to: 5, artKeys: ['egg', 'leaf', 'berry'] },
      }
    : {
        id: 'p1-first-sounds',
        title: 'First Sounds: s, m, f',
        type: 'pick',
        skillTag: 'reading.first-sound',
        promptSpeak: 'Which picture starts with the [sound:s] sound?',
        tip: 'Listen for words that start with [sound:s] during snack time.',
        lesson: {
          watch: {
            speak: 'Listen: [sound:s]. Sun starts with [sound:s].',
            item: {
              id: 'lesson-watch',
              speak: 'Which picture starts with the [sound:s] sound?',
              data: {
                pictureOnly: true,
                choices: [
                  { id: 'c1', label: 'Sun', artKey: 'sun', isCorrect: true },
                  { id: 'c2', label: 'Mug', artKey: 'mug', isCorrect: false },
                ],
              },
            },
          },
          together: {
            speak: 'Let us find [sound:s] together. Which one starts with [sound:s]?',
            item: {
              id: 'lesson-together',
              speak: 'Which picture starts with the [sound:s] sound?',
              data: {
                pictureOnly: true,
                choices: [
                  { id: 'c1', label: 'Fan', artKey: 'fan', isCorrect: false },
                  { id: 'c2', label: 'Seal', artKey: 'seal', isCorrect: true },
                ],
              },
            },
          },
          yourTurn: {
            speak: 'Your turn! Which one starts with [sound:s]?',
            item: {
              id: 'lesson-turn',
              speak: 'Which picture starts with the [sound:s] sound?',
              data: {
                pictureOnly: true,
                choices: [
                  { id: 'c1', label: 'Soap', artKey: 'soap', isCorrect: true },
                  { id: 'c2', label: 'Cat', artKey: 'cat', isCorrect: false },
                  { id: 'c3', label: 'Fox', artKey: 'fox', isCorrect: false },
                ],
              },
            },
          },
        },
        items: [
          {
            id: 'q1',
            speak: 'Which picture starts with the [sound:s] sound?',
            hint: 'Say each picture name slowly and listen at the very start.',
            why: 'Snake starts with [sound:s]!',
            data: {
              pictureOnly: true,
              choices: [
                { id: 'c1', label: 'Snake', artKey: 'snake', isCorrect: true },
                { id: 'c2', label: 'Mug', artKey: 'mug', isCorrect: false },
                { id: 'c3', label: 'Fan', artKey: 'fan', isCorrect: false },
              ],
            },
          },
        ],
      };

  const skeleton = {
    schemaVersion: 1,
    id: isMath ? 'dino-count-2026-12' : 'dino-sounds-2026-12',
    title: isMath ? 'Dino Egg Count' : 'Dino Sound Rescue',
    subject: skeletonSubject,
    mode,
    modeConfig: { scene: null, storyStyle: null },
    world,
    createdAt: '2026-12-28T00:00:00Z',
    updatedAt: '2026-12-28T00:00:00Z',
    meta: {
      targetAgeNote: 'Follows the child, not the age',
      interests: ['dinosaurs'],
      consultantSummary: isMath
        ? 'Counts 1 to 5 with jungle pictures using the compact generate block.'
        : 'Practices starting sounds before blending short words.',
      parentNotes: '',
    },
    voiceSlots: {
      greeting: { prompt: 'Hi {name}! Ready to play?' },
      cheer: [{ prompt: 'Great thinking!' }, { prompt: 'You listened so closely!' }],
      encourage: { prompt: 'Good try! Let us look one more time.' },
      goodbye: { prompt: 'Great playing today, {name}! Time for a break.' },
      pieceAdded: null,
      sceneComplete: null,
      pageTurn: null,
      storyEnd: null,
    },
    placementWarmup: { enabled: warmupEnabled, maxPerLevel: 3, stopOnFirstMiss: true },
    phases: [
      {
        id: 'phase-1',
        title: 'Whispering Volcano',
        world,
        levels: [sampleLevel],
        boss: {
          id: 'boss-p1',
          name: 'Professor Wobble-Rex',
          archetype: 'silly-dino',
          targetRight: 10,
          maxMisses: 3,
          introLine: "I'm Professor Wobble-Rex! Ready for my challenge?",
          winLine: 'My socks fell off! You beat Professor Wobble-Rex, {name}!',
          kindLossLine: 'Good try! Professor Wobble-Rex is hiding in the ferns — come back anytime!',
        },
      },
    ],
  };

  return JSON.stringify(skeleton, null, 2);
}

function buildSchemaSection({ subject, capabilities, catalogItems }) {
  const { generateTypes } = getActiveLists(capabilities);
  const minItems = capabilities.minItemsPerLevel ?? 15;
  const targetItems = capabilities.targetItemsForAi ?? 18;
  const supportsCountGenerate = generateTypes.includes('count');

  const rules = [
    '## Schema & Output Rules',
    '',
    'When Step 3 begins, build the game directly from **the schema section below** (no external file is needed).',
    '',
    '### Conversation & Output Gating',
    '- Ask 2–3 warm questions per turn in Step 1, share a short plain-English plan in Step 2, and **do NOT output any JSON until the parent says OK**.',
    '- Put `{name}` inside JSON strings only (e.g., `"Hi {name}!"`). **Do NOT show `{name}`** code syntax to the parent in conversation, and never ask for or repeat a child\'s real name or school.',
    '- In Step 3, reply with **one single fenced ```` ```json ```` block** — plain words only: no HTML tags, no links/URLs, no event handlers, no trailing commas, no comments, and no escaped underscores.',
    '- Keep JSON compact so 18-item `pick` sets do not hit output/copy truncation: format each choice object on one compact line (e.g., `{"id":"c1","label":"Cat","artKey":"cat","isCorrect":true}`).',
    '',
    '### Level Size, Choice Balance & Validation Rules',
    `- Target **~${targetItems}** different questions per level (**minimum ${minItems} unique**; two items count as duplicates if they share the same normalized prompt, right answer, and choice set).`,
    '- **Required fields on every explicit item in `items`:** `id` (unique string within the level), `speak` (spoken plain-text prompt), `hint` (1st-miss nudge that never gives away the answer), `why` (short reason shown/spoken after every completed question), and `data` (matching the level type payload).',
    supportsCountGenerate
      ? `- For \`count\` levels, prefer the compact \`generate\` object \`{ "from": 1, "to": 5, "artKeys": [...] }\` with integers \`1..20\`, valid catalog keys, and \`(to - from + 1) * artKeys.length >= ${minItems}\` (e.g., 1–5 needs at least 3 distinct \`artKeys\`; 3–10 needs at least 2). Omit \`items\` when using \`generate\`. For explicit \`count\` \`items\`, set \`data: { artKey?, emoji?, targetCount, layout: "scattered" | "line" | "grid", choices: [2–3 unique integers 1..20 including targetCount] }\`.`
      : '- Supply explicit `items` matching each level type payload.',
    '- For `pick` levels, provide **2–3 choices max** (`isCorrect: true` on **exactly 1** choice, unique choice `id`s and values). When displaying a printed word (`"cat"`) or math expression (`"2 + 1"`) on screen, put `promptDisplay` **inside `data`** (`data.promptDisplay`, never at the top level of the item), and set `data.pictureOnly: true` on decoding/picture-match reading items so printed labels never spoil pictures.',
    '- **Balanced numeric choices:** When choices are numbers, vary the right answer across **lowest, middle, and highest** positions roughly equally — never always the middle number.',
    '- **Arithmetic `pick` items:** Whenever `speak` or `data.promptDisplay` shows a sum like `2 + 1` or `5 - 2`, include `data.mathCheck: { "op": "+" | "-", "a": number, "b": number, "answer": number }` matching both the expression and the winning choice.',
    '- **Spoken letter sounds:** Always write spoken letter sounds as single-letter `[sound:a]` through `[sound:z]` tags (for example, `"Listen: [sound:s]. Sun starts with [sound:s]."`). Only single letters `a`–`z` have clips right now — never use multi-letter tags like `[sound:sh]` or `[sound:igh]`, never write a letter between slashes or stretched fake spellings, and **do not split letter teams / digraphs** (`sh`, `ch`, `th`, `ck`) into separate single-letter tags (e.g., never `[sound:s] [sound:h]` for `"fish"` or `[sound:c] [sound:k]` for `"sock"`; skip sound tags in hints for those words or avoid those letter teams).',
    '- **No walkthroughs:** **Do NOT include a `walkthrough` field** anywhere — the app writes all 2nd-miss walkthroughs itself.',
    '- **Spoilers & `answerSpoken`:** Keep `hint` free of the answer. When a question intentionally says the right answer aloud (such as `"Tap the word said."`), set `answerSpoken: true` on that item.',
    '- **Boss-name consistency:** Each phase `boss` needs `targetRight: 10`, `maxMisses: 3`, and `introLine`, `winLine` (**plays when the child wins**), and `kindLossLine` that all belong to and match **that boss\'s own name**.',
    '- Include a short, warm co-play `tip` on every level, plus all 3 `lesson` steps (`watch`, `together`, `yourTurn`) with matching `item` payloads.',
    '- **Pictures & backup `emoji`:** Prefer catalog `artKey` values below first; for any extra words not in the catalog, add a backup `emoji` field (rendered in a styled sticker frame). Never substitute word cards for pre-readers (except for **Heart Words / Star Words** below, which always use written word choices).',
    '- **Heart Words ("Star Words"):** High-frequency rule-breaker words (`the, was, said, of, from, have, they, what, are, were, there, want`) **always use written word choices** — never `pictureOnly: true`, never pictures, and never emoji. Set `answerSpoken: true`, omit `data.promptDisplay`, and give 2–3 similar written words as `choices` (e.g., `said` / `sand` / `sad`).',
  ];

  if (capabilities.shapesEnabled) {
    rules.push(
      '- **Shapes:** Built-in `shape` objects (`triangle`, `square`, `rectangle`, `circle`, `oval`, `pentagon`, `hexagon`, `curved-slice`, `open-shape`) may be used on choices, bins, or cards.',
    );
  }

  rules.push(
    '',
    '### Starter Picture Catalog (`artKey` list)',
    formatCatalogList(catalogItems),
    '',
    '### Example JSON Skeleton (structure only — fill to ~18 unique items when using `items`)',
    '```json',
    buildExampleSkeleton({ subject, capabilities }),
    '```',
  );

  if (subject === 'math') {
    rules.push(
      '',
      '*(For an arithmetic `pick` item instead of `count`, set `data` like `{ "promptDisplay": "2 + 1", "mathCheck": { "op": "+", "a": 2, "b": 1, "answer": 3 }, "choices": [{ "id": "c1", "label": "3", "isCorrect": true }, { "id": "c2", "label": "4", "isCorrect": false }, { "id": "c3", "label": "5", "isCorrect": false }] }`.)*',
    );
  }
  if (subject === 'reading' || subject === 'both') {
    rules.push(
      '',
      '*(For a CVC word-decoding `pick` item, put `promptDisplay` inside `data`: `{ "promptDisplay": "cat", "pictureOnly": true, "choices": [{ "id": "c1", "label": "Cat", "artKey": "cat", "isCorrect": true }, { "id": "c2", "label": "Bat", "artKey": "bat", "isCorrect": false }, { "id": "c3", "label": "Hat", "artKey": "hat", "isCorrect": false }] }`.)*',
      '*(For a Heart Word / Star Word `pick` item, use written word choices with `answerSpoken: true` and NO `pictureOnly` or `promptDisplay`: `{ "id": "q1", "speak": "Tap the word said.", "answerSpoken": true, "hint": "Look closely at the middle letters.", "why": "You found the Star Word said!", "data": { "choices": [{ "id": "c1", "label": "said", "isCorrect": true }, { "id": "c2", "label": "sand", "isCorrect": false }, { "id": "c3", "label": "sad", "isCorrect": false }] } }`.)*',
    );
  }

  return rules.join('\n');
}

/**
 * Deterministically assembles the copy/paste (or in-app) AI consultant prompt
 * from repo docs, the active capabilities, and the picture catalog.
 */
export function buildConsultantPrompt({
  subject,
  capabilities = CAPABILITIES,
  docs,
  catalog,
} = {}) {
  const { subjects } = getActiveLists(capabilities);
  if (typeof subject !== 'string' || !subjects.includes(subject)) {
    throw new Error(
      `Subject '${String(subject)}' is not allowed in this build. Choose one of: ${subjects.join(', ')}.`,
    );
  }

  if (!docs || typeof docs !== 'object') {
    throw new Error('Missing docs bundle for consultant prompt.');
  }
  if (typeof docs.guide !== 'string' || !docs.guide.trim()) {
    throw new Error('Missing docs.guide (AI_CONSULTANT_GUIDE.md).');
  }
  if (typeof docs.general !== 'string' || !docs.general.trim()) {
    throw new Error('Missing docs.general (GENERAL.md).');
  }

  const cheatSheets = [docs.general.trim()];
  if (subject === 'reading' || subject === 'both') {
    if (typeof docs.reading !== 'string' || !docs.reading.trim()) {
      throw new Error('Missing docs.reading (READING.md).');
    }
    cheatSheets.push(docs.reading.trim());
  }
  if (subject === 'math' || subject === 'both') {
    if (typeof docs.math !== 'string' || !docs.math.trim()) {
      throw new Error('Missing docs.math (MATH.md).');
    }
    cheatSheets.push(docs.math.trim());
  }

  const catalogItems = normalizeCatalogItems(catalog);
  const filteredGuide = filterGuideForCapabilities(docs.guide, capabilities).trim();

  const topAvailability = buildAvailabilityBlock({
    heading: 'Build Availability',
    subject,
    capabilities,
  });
  const bottomAvailability = buildAvailabilityBlock({
    heading: 'Build Availability Reminder',
    subject,
    capabilities,
  });
  const schemaSection = buildSchemaSection({ subject, capabilities, catalogItems });

  return [
    topAvailability,
    '',
    '---',
    '',
    filteredGuide,
    '',
    '---',
    '',
    ...cheatSheets.flatMap((sheet) => [sheet, '', '---', '']),
    schemaSection,
    '',
    '---',
    '',
    bottomAvailability,
  ].join('\n');
}

/**
 * Generates a short follow-up prompt asking for the exact shortfall (+2 spares)
 * of unique questions to bring a level up to minCount.
 */
export function buildReplacementPrompt({
  levelTitle,
  currentCount,
  minCount = 15,
  skillTag,
} = {}) {
  const safeTitle =
    typeof levelTitle === 'string' && levelTitle.trim() ? levelTitle.trim() : 'this level';
  const safeCurrent = Number.isFinite(currentCount) ? Math.max(0, Math.floor(currentCount)) : 0;
  const safeMin = Number.isFinite(minCount) ? Math.max(1, Math.floor(minCount)) : 15;
  const needed = Math.max(1, safeMin - safeCurrent);
  const askCount = needed + 2;
  const skillLine =
    typeof skillTag === 'string' && skillTag.trim()
      ? `\n- **Skill tag to match:** \`${skillTag.trim()}\``
      : '';

  return [
    `The level **"${safeTitle}"** currently has **${safeCurrent}** unique questions and needs at least **${safeMin}** (${needed} more needed — please send **${askCount}** new unique questions: ${needed} needed plus 2 spares).${skillLine}`,
    '',
    'Please follow these rules:',
    '- Reply with **one single fenced ```` ```json ```` block** containing `{ "items": [ ... ] }` with only the new unique question objects.',
    '- Every new item needs a unique `id`, `speak`, `hint` (no answer spoilers), `why`, and `data` matching the level type — do not repeat any existing prompt + right answer + choice set.',
    '- Plain words only: zero HTML tags, zero links/URLs, zero comments, and zero trailing commas.',
    '- Prefer catalog `artKey` values or include a backup `emoji` (never substitute word cards for pre-readers).',
    '- Write spoken letter sounds as `[sound:s]` tags (never raw slash-letter notation or stretched fake spellings).',
    '- Set `answerSpoken: true` if a question intentionally speaks the right answer aloud, include `mathCheck: { "op": "+" | "-", "a", "b", "answer" }` on arithmetic `pick` items, and balance numeric choices across lowest, middle, and highest.',
    '- **Do NOT include a `walkthrough` field** (the app writes all 2nd-miss walkthroughs itself).',
  ].join('\n');
}
