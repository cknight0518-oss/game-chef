import test from 'node:test';
import assert from 'node:assert/strict';

import { getEffectiveLevelItems } from '../js/engine/generator.js';
import {
  MASTERY_WINDOW,
  MASTERY_THRESHOLD,
  ROUND_LENGTH,
  BOSS_MAX_MISSES,
  PHASE_BOSS_TARGET,
  createInitialLevelStats,
  isLevelMastered,
  recordPracticeAnswer,
  isPhaseBossUnlocked,
  dealPracticeRound,
  shuffleChoices,
  createBossBattleState,
  answerBossQuestion,
} from '../js/engine/mastery.js';

function makeItems(count) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `item-${idx + 1}`,
    speak: `Question ${idx + 1}`,
    hint: 'Look closely!',
    why: `Because ${idx + 1}.`,
  }));
}

function makeLcg(seed = 42) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

test('exports exact mastery and boss constants', () => {
  assert.equal(MASTERY_WINDOW, 15);
  assert.equal(MASTERY_THRESHOLD, 13);
  assert.equal(ROUND_LENGTH, 10);
  assert.equal(BOSS_MAX_MISSES, 3);
  assert.equal(PHASE_BOSS_TARGET, 10);
});

test('createInitialLevelStats returns fresh default stats without shared references', () => {
  const a = createInitialLevelStats();
  const b = createInitialLevelStats();

  assert.deepEqual(a, {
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
  });

  a.firstTryWindow.push(true);
  a.missedItems['item-1'] = 2;
  a.seenItemIds.push('item-1');

  assert.deepEqual(b.firstTryWindow, []);
  assert.deepEqual(b.missedItems, {});
  assert.deepEqual(b.seenItemIds, []);
});

test('sliding window caps at 15; 12/15 is not mastered; 13/15 is mastered; misses record false and missedItems', () => {
  assert.equal(isLevelMastered(null), false);
  assert.equal(isLevelMastered(undefined), false);

  let stats = createInitialLevelStats();
  assert.equal(isLevelMastered(stats), false);

  // 12 first-try rights + 3 second-try misses => 12/15 (NOT mastered)
  for (let i = 1; i <= 12; i += 1) {
    const prev = structuredClone(stats);
    stats = recordPracticeAnswer(stats, {
      itemId: `item-${i}`,
      firstTryCorrect: true,
      nowIso: `2026-12-28T06:00:${String(i).padStart(2, '0')}Z`,
    });
    assert.deepEqual(prev, prev); // sanity
  }
  for (let i = 13; i <= 15; i += 1) {
    stats = recordPracticeAnswer(stats, {
      itemId: 'item-tricky',
      firstTryCorrect: false,
      nowIso: `2026-12-28T06:00:${String(i).padStart(2, '0')}Z`,
    });
  }

  assert.equal(stats.firstTryWindow.length, 15);
  assert.equal(stats.firstTryWindow.filter(Boolean).length, 12);
  assert.equal(stats.totalAttempts, 15);
  assert.equal(stats.missedItems['item-tricky'], 3);
  assert.equal(stats.status, 'learning');
  assert.equal(stats.masteredOnce, false);
  assert.equal(isLevelMastered(stats), false);

  // Add 13 clean first-try answers to slide out the 3 misses and reach 13/15
  // Currently window is [12 trues, 3 falses]. Pushing 3 trues slides out 3 trues (still 12/15),
  // so let's test starting from [3 falses, 12 trues] -> 1 more true slides out a false => 13/15!
  let stats2 = createInitialLevelStats();
  for (let i = 0; i < 3; i += 1) {
    stats2 = recordPracticeAnswer(stats2, {
      itemId: `miss-${i}`,
      firstTryCorrect: false,
      nowIso: '2026-12-28T06:01:00Z',
    });
  }
  for (let i = 0; i < 12; i += 1) {
    stats2 = recordPracticeAnswer(stats2, {
      itemId: `hit-${i}`,
      firstTryCorrect: true,
      nowIso: '2026-12-28T06:02:00Z',
    });
  }
  assert.equal(stats2.firstTryWindow.length, 15);
  assert.equal(stats2.firstTryWindow.filter(Boolean).length, 12);
  assert.equal(isLevelMastered(stats2), false);

  // 16th attempt is true -> drops oldest false -> window now has 13 trues, 2 falses
  const beforeMastery = structuredClone(stats2);
  const mastered = recordPracticeAnswer(stats2, {
    itemId: 'hit-12',
    firstTryCorrect: true,
    nowIso: '2026-12-28T06:03:00Z',
  });

  // Verify input was not mutated
  assert.deepEqual(stats2, beforeMastery);

  assert.equal(mastered.firstTryWindow.length, 15);
  assert.equal(mastered.firstTryWindow.filter(Boolean).length, 13);
  assert.equal(mastered.totalAttempts, 16);
  assert.equal(mastered.status, 'mastered');
  assert.equal(mastered.masteredOnce, true);
  assert.equal(mastered.lastPlayedAt, '2026-12-28T06:03:00Z');
  assert.equal(isLevelMastered(mastered), true);
});

test('Review Focus #3 (Sticky Earned Boss): boss stays permanently unlocked after boss loss and 5 Practice First misses', () => {
  const phase = {
    id: 'phase-1',
    levels: [{ id: 'lvl-1' }],
    boss: { id: 'boss-rex', name: 'Giggle Rex', targetRight: 10, maxMisses: 3 },
  };

  let stats = createInitialLevelStats();
  assert.equal(isPhaseBossUnlocked(phase, { 'lvl-1': stats }), false);

  // Reach 13/15 mastery (15 clean first-try right answers)
  for (let i = 1; i <= 15; i += 1) {
    stats = recordPracticeAnswer(stats, {
      itemId: `item-${i}`,
      firstTryCorrect: true,
      nowIso: '2026-12-28T06:10:00Z',
    });
  }
  assert.equal(isLevelMastered(stats), true);
  assert.equal(isPhaseBossUnlocked(phase, { 'lvl-1': stats }), true);

  // Lose boss battle (3 misses)
  const statsSnapshotBeforeBoss = structuredClone(stats);
  let battle = createBossBattleState(phase.boss);
  for (let m = 1; m <= 3; m += 1) {
    const res = answerBossQuestion(battle, {
      isCorrect: false,
      rightAnswerText: '5',
      why: 'There are 5 eggs!',
    });
    battle = res.state;
  }
  assert.equal(battle.status, 'kind-loss');
  assert.deepEqual(stats, statsSnapshotBeforeBoss);

  // Child taps Practice First and misses 5 consecutive questions -> live window drops to 10/15
  for (let m = 1; m <= 5; m += 1) {
    stats = recordPracticeAnswer(stats, {
      itemId: `item-${m}`,
      firstTryCorrect: false,
      nowIso: '2026-12-28T06:15:00Z',
    });
  }

  assert.equal(stats.firstTryWindow.length, 15);
  assert.equal(stats.firstTryWindow.filter(Boolean).length, 10);
  assert.equal(stats.masteredOnce, true);
  assert.equal(stats.status, 'mastered');
  assert.equal(isLevelMastered(stats), true);
  assert.equal(isPhaseBossUnlocked(phase, { 'lvl-1': stats }), true);
});

test('isPhaseBossUnlocked requires all levels in phase to be mastered and handles invalid phases', () => {
  assert.equal(isPhaseBossUnlocked(null, {}), false);
  assert.equal(isPhaseBossUnlocked({ id: 'p1', levels: [] }, {}), false);

  const phase = { id: 'p1', levels: [{ id: 'l1' }, { id: 'l2' }] };
  const masteredStats = { ...createInitialLevelStats(), status: 'mastered', masteredOnce: true };
  const learningStats = { ...createInitialLevelStats(), status: 'learning', masteredOnce: false };

  assert.equal(isPhaseBossUnlocked(phase, { l1: masteredStats }), false);
  assert.equal(isPhaseBossUnlocked(phase, { l1: masteredStats, l2: learningStats }), false);
  assert.equal(isPhaseBossUnlocked(phase, { l1: masteredStats, l2: masteredStats }), true);
});

test('dealPracticeRound deals all 15 unique items before repeating any and avoids back-to-back duplicates', () => {
  const items = makeItems(15);
  const originalIds = items.map((item) => item.id);
  const stats = createInitialLevelStats();

  // Round 1: 10 unique items
  const r1 = dealPracticeRound(items, stats, { roundLength: 10, rng: makeLcg(1) });
  assert.equal(r1.roundItems.length, 10);
  assert.equal(new Set(r1.roundItems.map((i) => i.id)).size, 10);
  assert.equal(r1.nextSeenItemIds.length, 10);

  // Round 2: first 5 items must be the remaining 5 unseen items, then 5 from new cycle
  const statsAfterR1 = { ...stats, seenItemIds: r1.nextSeenItemIds };
  const r2 = dealPracticeRound(items, statsAfterR1, { roundLength: 10, rng: makeLcg(2) });
  assert.equal(r2.roundItems.length, 10);

  const first15Ids = [
    ...r1.roundItems.map((i) => i.id),
    ...r2.roundItems.slice(0, 5).map((i) => i.id),
  ];
  assert.equal(new Set(first15Ids).size, 15, 'all 15 unique items must be dealt before any repeat');

  // No back-to-back duplicate at the cycle boundary (index 4 -> index 5 of round 2)
  assert.notEqual(
    r2.roundItems[4].id,
    r2.roundItems[5].id,
    'reshuffle boundary must not deal the same item back-to-back'
  );

  // Caller inputs not mutated
  assert.deepEqual(
    items.map((item) => item.id),
    originalIds
  );
  assert.deepEqual(stats.seenItemIds, []);
});

test('dealPracticeRound avoids back-to-back duplicate even with adversarial constant rng', () => {
  const items = makeItems(3);
  const stats = { ...createInitialLevelStats(), seenItemIds: ['item-1', 'item-2'] };

  // Only item-3 is unseen, so slot 0 is item-3. Fresh cycle starts at slot 1.
  // With rng () => 0 or () => 0.9999, slot 1 must still not be item-3.
  for (const rng of [() => 0, () => 0.9999]) {
    const res = dealPracticeRound(items, stats, { roundLength: 3, rng });
    assert.equal(res.roundItems[0].id, 'item-3');
    assert.notEqual(res.roundItems[1].id, 'item-3');
  }
});

test('dealPracticeRound avoids back-to-back duplicate across exact cycle boundary between rounds', () => {
  const items = makeItems(10);
  const priorRound = dealPracticeRound(items, createInitialLevelStats(), {
    roundLength: 10,
    rng: makeLcg(11),
  });
  const finalItemId = priorRound.roundItems.at(-1).id;
  assert.equal(priorRound.nextSeenItemIds.at(-1), finalItemId);

  // Give the final unseen item of the prior round the highest missedItems count
  const statsAfterExactCycle = {
    ...createInitialLevelStats(),
    seenItemIds: priorRound.nextSeenItemIds,
    missedItems: { [finalItemId]: 5 },
  };

  const nextRound = dealPracticeRound(items, statsAfterExactCycle, {
    roundLength: 10,
    rng: makeLcg(12),
  });

  assert.notEqual(
    nextRound.roundItems[0].id,
    finalItemId,
    'next round must not start with the exact item that ended the previous round'
  );
  assert.ok(
    nextRound.roundItems.slice(1, 3).some((item) => item.id === finalItemId),
    'heavily missed item should still appear right after slot 0'
  );
});

test('dealPracticeRound biases missed items earlier after a full cycle and handles edge cases', () => {
  const items = makeItems(15);
  const allSeen = items.map((i) => i.id);
  const stats = {
    ...createInitialLevelStats(),
    seenItemIds: allSeen,
    missedItems: {
      'item-14': 4,
      'item-15': 3,
    },
  };

  const res = dealPracticeRound(items, stats, { roundLength: 10, rng: makeLcg(7) });
  const dealtIds = res.roundItems.map((i) => i.id);

  assert.equal(dealtIds.length, 10);
  assert.ok(dealtIds.slice(0, 3).includes('item-14'), 'heavily missed item-14 should appear early');
  assert.ok(dealtIds.slice(0, 3).includes('item-15'), 'heavily missed item-15 should appear early');

  // Empty / invalid cases
  assert.deepEqual(dealPracticeRound([], stats), { roundItems: [], nextSeenItemIds: [] });
  assert.deepEqual(dealPracticeRound(items, stats, { roundLength: 0 }), {
    roundItems: [],
    nextSeenItemIds: [],
  });
});

test('dealPracticeRound works with getEffectiveLevelItems from generator.js', () => {
  const level = {
    id: 'lvl-count',
    type: 'count',
    generate: { from: 1, to: 15, artKeys: ['egg'] },
  };
  const items = getEffectiveLevelItems(level, { egg: { label: 'egg', emoji: '🥚' } });
  const round = dealPracticeRound(items, createInitialLevelStats(), {
    roundLength: ROUND_LENGTH,
    rng: makeLcg(99),
  });
  assert.equal(round.roundItems.length, 10);
  assert.equal(new Set(round.roundItems.map((i) => i.id)).size, 10);
});

test('shuffleChoices returns a new shuffled array without mutating input', () => {
  const choices = [
    { id: 'c1', label: 'A', isCorrect: true },
    { id: 'c2', label: 'B', isCorrect: false },
    { id: 'c3', label: 'C', isCorrect: false },
  ];
  const snapshot = structuredClone(choices);
  const shuffled = shuffleChoices(choices, () => 0);

  assert.deepEqual(choices, snapshot);
  assert.notEqual(shuffled, choices);
  assert.equal(shuffled.length, 3);
  assert.deepEqual(
    shuffled.map((c) => c.id).sort(),
    ['c1', 'c2', 'c3']
  );
  // With rng () => 0, Fisher-Yates rotates [c1, c2, c3] -> [c2, c3, c1]
  assert.deepEqual(
    shuffled.map((c) => c.id),
    ['c2', 'c3', 'c1']
  );
});

test('boss battle: zero hints/walkthroughs, reveals rightAnswerText+why, wins at 10, kind-loss at 3, ignores post-end taps', () => {
  const boss = { id: 'boss-1', name: 'Silly Triceratops' };
  const initial = createBossBattleState(boss);

  assert.deepEqual(initial, {
    bossId: 'boss-1',
    name: 'Silly Triceratops',
    targetRight: 10,
    maxMisses: 3,
    rightCount: 0,
    misses: 0,
    heartsLeft: 3,
    status: 'active',
    lastFeedback: null,
    seenItemIds: [],
  });

  // Path A: 3 misses -> kind-loss, then extra taps ignored
  let loseState = initial;
  for (let i = 1; i <= 3; i += 1) {
    const prev = structuredClone(loseState);
    const { state, feedback } = answerBossQuestion(loseState, {
      isCorrect: false,
      rightAnswerText: 'cat',
      why: 'Cat starts with /k/!',
    });
    assert.deepEqual(loseState, prev, 'must not mutate battleState');
    assert.equal(feedback.isCorrect, false);
    assert.equal(feedback.showHint, false);
    assert.equal(feedback.showWalkthrough, false);
    assert.equal(feedback.rightAnswerText, 'cat');
    assert.equal(feedback.why, 'Cat starts with /k/!');
    loseState = state;
  }

  assert.equal(loseState.misses, 3);
  assert.equal(loseState.heartsLeft, 0);
  assert.equal(loseState.targetRight, 10, 'never lowers targetRight');
  assert.equal(loseState.status, 'kind-loss');

  // Extra tap after kind-loss must be ignored
  const afterLossTap = answerBossQuestion(loseState, {
    isCorrect: true,
    rightAnswerText: 'dog',
    why: 'Dog starts with /d/!',
  });
  assert.equal(afterLossTap.state.status, 'kind-loss');
  assert.equal(afterLossTap.state.rightCount, 0);
  assert.equal(afterLossTap.state.misses, 3);
  assert.equal(afterLossTap.state.heartsLeft, 0);
  assert.equal(afterLossTap.feedback.showHint, false);
  assert.equal(afterLossTap.feedback.showWalkthrough, false);

  // Path B: 10 right -> won, then extra taps ignored
  let winState = createBossBattleState(boss);
  for (let i = 1; i <= 10; i += 1) {
    const { state, feedback } = answerBossQuestion(winState, {
      isCorrect: true,
      rightAnswerText: String(i),
      why: `Yes, ${i}!`,
    });
    assert.equal(feedback.isCorrect, true);
    assert.equal(feedback.showHint, false);
    assert.equal(feedback.showWalkthrough, false);
    winState = state;
  }

  assert.equal(winState.rightCount, 10);
  assert.equal(winState.misses, 0);
  assert.equal(winState.heartsLeft, 3);
  assert.equal(winState.status, 'won');

  // Extra tap after won must be ignored
  const afterWinTap = answerBossQuestion(winState, {
    isCorrect: false,
    rightAnswerText: '11',
    why: 'Ignored!',
  });
  assert.equal(afterWinTap.state.status, 'won');
  assert.equal(afterWinTap.state.rightCount, 10);
  assert.equal(afterWinTap.state.misses, 0);
  assert.equal(afterWinTap.state.heartsLeft, 3);
  assert.equal(afterWinTap.feedback.showHint, false);
  assert.equal(afterWinTap.feedback.showWalkthrough, false);
});
