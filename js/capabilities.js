function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) {
      deepFreeze(child);
    }
  }
  return value;
}

export const ALL_V1_ENUMS = deepFreeze({
  subjects: ['reading', 'math', 'both'],
  modes: ['boss-quest', 'build-grow', 'story-mode'],
  scenes: ['garden', 'rocket', 'treehouse', 'aquarium'],
  storyStyles: ['storybook', 'adventure', 'bedtime'],
  worlds: [
    'meadow',
    'ocean',
    'space',
    'city',
    'snow',
    'jungle',
    'farm',
    'castle',
    'tracks',
    'night',
  ],
  levelTypes: ['pick', 'sort', 'order', 'spell', 'count', 'give', 'missing'],
});

export const CAPABILITIES = deepFreeze({
  phase: '1a',
  maxProfiles: 1,
  subjects: ['reading', 'math'],
  modes: ['boss-quest'],
  worlds: ['jungle'],
  levelTypes: ['pick', 'count'],
  generateTypes: ['count'],
  shapesEnabled: false,
  maxPhasesPerGame: 1,
  maxLevelsPerGame: 1,
  minItemsPerLevel: 15,
  targetItemsForAi: 18,
  miniBossesEnabled: false,
  worldMapEnabled: false,
  placementWarmupEnabled: false,
  helperFadingEnabled: false,
  reviewMixEnabled: false,
  stickerBookEnabled: false,
  progressDashboardEnabled: false,
  deltaUpdatesEnabled: false,
  builtInAiChatEnabled: false,
  soundSplitterEnabled: false,
});
