export const MASTERY_WINDOW = 15;
export const MASTERY_THRESHOLD = 13;
export const ROUND_LENGTH = 10;
export const BOSS_MAX_MISSES = 3;
export const PHASE_BOSS_TARGET = 10;

export function createInitialLevelStats() {
  return {
    status: 'not-started',
    masteredOnce: false,
    firstTryWindow: [],
    helperWindow: [],
    totalAttempts: 0,
    missedItems: {},
    seenItemIds: [],
    bossCleared: false,
    miniBossCleared: false,
    lastPlayedAt: null,
  };
}

export function isLevelMastered(levelStats) {
  if (!levelStats || typeof levelStats !== 'object') {
    return false;
  }
  if (levelStats.masteredOnce === true || levelStats.status === 'mastered') {
    return true;
  }
  if (!Array.isArray(levelStats.firstTryWindow)) {
    return false;
  }
  const recent = levelStats.firstTryWindow.slice(-MASTERY_WINDOW);
  return recent.filter(Boolean).length >= MASTERY_THRESHOLD;
}

export function recordPracticeAnswer(
  levelStats,
  { itemId, firstTryCorrect, nowIso = new Date().toISOString() } = {}
) {
  const defaults = createInitialLevelStats();
  const base =
    levelStats && typeof levelStats === 'object' ? { ...defaults, ...levelStats } : defaults;

  const prevWindow = Array.isArray(base.firstTryWindow) ? base.firstTryWindow.slice() : [];
  const nextWindow = [...prevWindow, Boolean(firstTryCorrect)].slice(-MASTERY_WINDOW);
  const nextHelperWindow = Array.isArray(base.helperWindow) ? base.helperWindow.slice() : [];
  const nextSeenItemIds = Array.isArray(base.seenItemIds) ? base.seenItemIds.slice() : [];
  const nextMissedItems =
    base.missedItems && typeof base.missedItems === 'object' ? { ...base.missedItems } : {};

  if (!firstTryCorrect && typeof itemId === 'string' && itemId.length > 0) {
    nextMissedItems[itemId] = (Number(nextMissedItems[itemId]) || 0) + 1;
  }

  const prevAttempts =
    Number.isInteger(base.totalAttempts) && base.totalAttempts >= 0 ? base.totalAttempts : 0;
  const nowMastered =
    Boolean(base.masteredOnce) ||
    base.status === 'mastered' ||
    nextWindow.filter(Boolean).length >= MASTERY_THRESHOLD;

  return {
    ...base,
    status: nowMastered ? 'mastered' : 'learning',
    masteredOnce: nowMastered,
    firstTryWindow: nextWindow,
    helperWindow: nextHelperWindow,
    totalAttempts: prevAttempts + 1,
    missedItems: nextMissedItems,
    seenItemIds: nextSeenItemIds,
    bossCleared: Boolean(base.bossCleared),
    miniBossCleared: Boolean(base.miniBossCleared),
    lastPlayedAt: nowIso,
  };
}

export function isPhaseBossUnlocked(phase, levelStatsById) {
  if (!phase || typeof phase !== 'object' || !Array.isArray(phase.levels) || phase.levels.length === 0) {
    return false;
  }
  const statsMap = levelStatsById && typeof levelStatsById === 'object' ? levelStatsById : {};
  return phase.levels.every(
    (level) => Boolean(level && typeof level.id === 'string' && isLevelMastered(statsMap[level.id]))
  );
}

export function shuffleChoices(choices, rng = Math.random) {
  if (!Array.isArray(choices)) {
    return [];
  }
  const copy = choices.slice();
  const randomFn = typeof rng === 'function' ? rng : Math.random;
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const raw = randomFn();
    const clamped = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 0.999999999999) : 0;
    const j = Math.floor(clamped * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function buildCycleOrder(pool, missedItems, rng, { biasMissed, avoidFirstId }) {
  let ordered;
  if (biasMissed && missedItems && typeof missedItems === 'object') {
    const buckets = new Map();
    for (const item of pool) {
      const missCount = Math.max(0, Number(missedItems[item.id]) || 0);
      if (!buckets.has(missCount)) {
        buckets.set(missCount, []);
      }
      buckets.get(missCount).push(item);
    }
    const sortedCounts = Array.from(buckets.keys()).sort((a, b) => b - a);
    ordered = [];
    for (const count of sortedCounts) {
      ordered.push(...shuffleChoices(buckets.get(count), rng));
    }
  } else {
    ordered = shuffleChoices(pool, rng);
  }

  if (avoidFirstId !== null && ordered.length > 1 && ordered[0].id === avoidFirstId) {
    const swapIndex = ordered.findIndex((item, idx) => idx > 0 && item.id !== avoidFirstId);
    if (swapIndex > 0) {
      const tmp = ordered[0];
      ordered[0] = ordered[swapIndex];
      ordered[swapIndex] = tmp;
    }
  }

  return ordered;
}

export function dealPracticeRound(
  items,
  levelStats,
  { roundLength = ROUND_LENGTH, rng = Math.random } = {}
) {
  if (!Array.isArray(items) || items.length === 0 || !Number.isInteger(roundLength) || roundLength <= 0) {
    return { roundItems: [], nextSeenItemIds: [] };
  }

  const validIds = new Set(items.map((item) => item.id));
  const rawSeen = Array.isArray(levelStats?.seenItemIds) ? levelStats.seenItemIds : [];
  const validSeen = rawSeen.filter((id) => validIds.has(id));
  const seenSet = new Set(validSeen);
  const missedItems =
    levelStats?.missedItems && typeof levelStats.missedItems === 'object'
      ? levelStats.missedItems
      : {};

  const roundItems = [];
  let lastDealtId = validSeen.at(-1) ?? null;

  while (roundItems.length < roundLength) {
    let unused = items.filter((item) => !seenSet.has(item.id));
    let isFreshCycle = false;

    if (unused.length === 0) {
      seenSet.clear();
      unused = items.slice();
      isFreshCycle = true;
    }

    const ordered = buildCycleOrder(unused, missedItems, rng, {
      biasMissed: isFreshCycle,
      avoidFirstId: lastDealtId,
    });

    const takeCount = Math.min(roundLength - roundItems.length, ordered.length);
    for (let i = 0; i < takeCount; i += 1) {
      const item = ordered[i];
      roundItems.push(item);
      seenSet.add(item.id);
      lastDealtId = item.id;
    }
  }

  return {
    roundItems,
    nextSeenItemIds: Array.from(seenSet),
  };
}

export function createBossBattleState(boss, { rng } = {}) {
  void rng;
  const targetRight =
    Number.isInteger(boss?.targetRight) && boss.targetRight > 0
      ? boss.targetRight
      : PHASE_BOSS_TARGET;
  const maxMisses =
    Number.isInteger(boss?.maxMisses) && boss.maxMisses > 0 ? boss.maxMisses : BOSS_MAX_MISSES;

  return {
    bossId: typeof boss?.id === 'string' && boss.id.trim() ? boss.id.trim() : 'boss',
    name: typeof boss?.name === 'string' && boss.name.trim() ? boss.name.trim() : 'Boss',
    targetRight,
    maxMisses,
    rightCount: 0,
    misses: 0,
    heartsLeft: maxMisses,
    status: 'active',
    lastFeedback: null,
    seenItemIds: [],
  };
}

export function answerBossQuestion(
  battleState,
  { isCorrect, rightAnswerText = '', why = '' } = {}
) {
  if (!battleState || battleState.status !== 'active') {
    return {
      state: battleState,
      feedback: {
        isCorrect: false,
        showHint: false,
        showWalkthrough: false,
        rightAnswerText: '',
        why: '',
      },
    };
  }

  const correct = Boolean(isCorrect);
  const nextRightCount = correct ? battleState.rightCount + 1 : battleState.rightCount;
  const nextMisses = correct ? battleState.misses : battleState.misses + 1;
  const nextHeartsLeft = Math.max(0, battleState.maxMisses - nextMisses);

  let nextStatus = 'active';
  if (nextRightCount >= battleState.targetRight) {
    nextStatus = 'won';
  } else if (nextMisses >= battleState.maxMisses) {
    nextStatus = 'kind-loss';
  }

  const feedback = {
    isCorrect: correct,
    showHint: false,
    showWalkthrough: false,
    rightAnswerText: String(rightAnswerText ?? ''),
    why: String(why ?? ''),
  };

  return {
    state: {
      ...battleState,
      rightCount: nextRightCount,
      misses: nextMisses,
      heartsLeft: nextHeartsLeft,
      status: nextStatus,
      lastFeedback: feedback,
      seenItemIds: Array.isArray(battleState.seenItemIds) ? battleState.seenItemIds.slice() : [],
    },
    feedback,
  };
}
