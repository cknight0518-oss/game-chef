import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_DAILY_LIMIT_MINUTES,
  IDLE_PAUSE_SECONDS,
  BONUS_MINUTES,
  ACTIVE_PLAY_SCREENS,
  getLocalDateKey,
  createTimerState,
  tickTimer,
  grantBonusMinutes,
  getRemainingSeconds,
} from '../js/engine/timer.js';

test('exports exact timer constants', () => {
  assert.equal(DEFAULT_DAILY_LIMIT_MINUTES, 30);
  assert.equal(IDLE_PAUSE_SECONDS, 90);
  assert.equal(BONUS_MINUTES, 10);
  assert.deepEqual(ACTIVE_PLAY_SCREENS, ['C3', 'C4', 'C5', 'C6', 'C7', 'C8']);
});

test('getLocalDateKey uses local calendar methods and never UTC toISOString', () => {
  const localMorning = new Date(2026, 0, 5, 0, 15, 0);
  assert.equal(getLocalDateKey(localMorning), '2026-01-05');

  const localLateNight = new Date(2026, 11, 31, 23, 59, 59);
  localLateNight.toISOString = () => {
    throw new Error('toISOString must not be called');
  };
  assert.equal(getLocalDateKey(localLateNight), '2026-12-31');

  const fakeShiftedDate = {
    getFullYear: () => 2027,
    getMonth: () => 0,
    getDate: () => 1,
    toISOString: () => '2026-12-31T23:59:00.000Z',
  };
  assert.equal(getLocalDateKey(fakeShiftedDate), '2027-01-01');

  const defaultKey = getLocalDateKey();
  assert.match(defaultKey, /^\d{4}-\d{2}-\d{2}$/);
  const now = new Date();
  const expected = `${String(now.getFullYear()).padStart(4, '0')}-${String(
    now.getMonth() + 1
  ).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  assert.equal(defaultKey, expected);
});

test('createTimerState applies defaults and computes timeUpPending', () => {
  const fresh = createTimerState({ dateKey: '2026-12-28' });
  assert.deepEqual(fresh, {
    dateKey: '2026-12-28',
    dailyLimitMinutes: 30,
    activePlaySeconds: 0,
    bonusMinutesGranted: 0,
    timeUpPending: false,
  });

  const atLimit = createTimerState({
    dateKey: '2026-12-28',
    dailyLimitMinutes: 10,
    activePlaySeconds: 600,
    bonusMinutesGranted: 0,
  });
  assert.equal(atLimit.timeUpPending, true);

  const withBonus = createTimerState({
    dateKey: '2026-12-28',
    dailyLimitMinutes: 10,
    activePlaySeconds: 600,
    bonusMinutesGranted: 10,
  });
  assert.equal(withBonus.timeUpPending, false);
});

test('getRemainingSeconds returns remaining seconds clamped at zero', () => {
  const state = createTimerState({
    dateKey: '2026-12-28',
    dailyLimitMinutes: 30,
    activePlaySeconds: 100,
    bonusMinutesGranted: 10,
  });
  assert.equal(getRemainingSeconds(state), 2300);

  const over = createTimerState({
    dateKey: '2026-12-28',
    dailyLimitMinutes: 30,
    activePlaySeconds: 1850,
    bonusMinutesGranted: 0,
  });
  assert.equal(getRemainingSeconds(over), 0);
});

test('tickTimer counts on C3 through C8 including C4/C5/C6 and while Parent Reads is on', () => {
  for (const screenId of ['C3', 'C4', 'C5', 'C6', 'C7', 'C8']) {
    const start = createTimerState({ dateKey: '2026-12-28' });
    const next = tickTimer(start, {
      screenId,
      visible: true,
      elapsedSeconds: 5,
      nowMs: 10_000,
      lastInteractionMs: 9_000,
      dateKey: '2026-12-28',
      parentReads: true,
    });
    assert.equal(next.activePlaySeconds, 5, `expected ${screenId} to count`);
    assert.equal(next.timeUpPending, false);
  }
});

test('tickTimer does not count on C1, C2, C9, C10, P1-P10, or unknown screens', () => {
  const nonActiveScreens = [
    'C1',
    'C2',
    'C9',
    'C10',
    'P1',
    'P2',
    'P3',
    'P4',
    'P5',
    'P6',
    'P7',
    'P8',
    'P9',
    'P10',
    'UNKNOWN',
    undefined,
  ];
  for (const screenId of nonActiveScreens) {
    const start = createTimerState({ dateKey: '2026-12-28', activePlaySeconds: 42 });
    const next = tickTimer(start, {
      screenId,
      visible: true,
      elapsedSeconds: 5,
      nowMs: 10_000,
      lastInteractionMs: 9_500,
      dateKey: '2026-12-28',
    });
    assert.equal(next.activePlaySeconds, 42, `expected ${String(screenId)} not to count`);
  }
});

test('tickTimer does not count when tab is hidden', () => {
  const start = createTimerState({ dateKey: '2026-12-28', activePlaySeconds: 15 });
  const next = tickTimer(start, {
    screenId: 'C5',
    visible: false,
    elapsedSeconds: 5,
    nowMs: 10_000,
    lastInteractionMs: 9_000,
    dateKey: '2026-12-28',
  });
  assert.equal(next.activePlaySeconds, 15);
});

test('tickTimer enforces exact 90_000 ms idle pause boundary', () => {
  const start = createTimerState({ dateKey: '2026-12-28', activePlaySeconds: 20 });

  const justBeforeIdle = tickTimer(start, {
    screenId: 'C5',
    visible: true,
    elapsedSeconds: 4,
    nowMs: 100_000,
    lastInteractionMs: 100_000 - 89_999,
    dateKey: '2026-12-28',
  });
  assert.equal(justBeforeIdle.activePlaySeconds, 24);

  const exactlyIdle = tickTimer(start, {
    screenId: 'C5',
    visible: true,
    elapsedSeconds: 4,
    nowMs: 100_000,
    lastInteractionMs: 100_000 - 90_000,
    dateKey: '2026-12-28',
  });
  assert.equal(exactlyIdle.activePlaySeconds, 20);

  const longIdle = tickTimer(start, {
    screenId: 'C5',
    visible: true,
    elapsedSeconds: 4,
    nowMs: 250_000,
    lastInteractionMs: 100_000,
    dateKey: '2026-12-28',
  });
  assert.equal(longIdle.activePlaySeconds, 20);

  const missingTimestamps = tickTimer(start, {
    screenId: 'C5',
    visible: true,
    elapsedSeconds: 4,
    nowMs: undefined,
    lastInteractionMs: undefined,
    dateKey: '2026-12-28',
  });
  assert.equal(missingTimestamps.activePlaySeconds, 20);
});

test('tickTimer clamps elapsedSeconds to [0, 10]', () => {
  const start = createTimerState({ dateKey: '2026-12-28', activePlaySeconds: 10 });
  const baseArgs = {
    screenId: 'C5',
    visible: true,
    nowMs: 10_000,
    lastInteractionMs: 9_000,
    dateKey: '2026-12-28',
  };

  assert.equal(tickTimer(start, { ...baseArgs, elapsedSeconds: -5 }).activePlaySeconds, 10);
  assert.equal(tickTimer(start, { ...baseArgs, elapsedSeconds: Number.NaN }).activePlaySeconds, 10);
  assert.equal(tickTimer(start, { ...baseArgs, elapsedSeconds: Number.POSITIVE_INFINITY }).activePlaySeconds, 10);
  assert.equal(tickTimer(start, { ...baseArgs, elapsedSeconds: 0 }).activePlaySeconds, 10);
  assert.equal(tickTimer(start, { ...baseArgs, elapsedSeconds: 10 }).activePlaySeconds, 20);
  assert.equal(tickTimer(start, { ...baseArgs, elapsedSeconds: 60 }).activePlaySeconds, 20);
});

test('tickTimer triggers soft stop timeUpPending at cap without cutting off mid-question', () => {
  const nearCap = createTimerState({
    dateKey: '2026-12-28',
    dailyLimitMinutes: 30,
    activePlaySeconds: 1798,
  });

  const stillOneSecondLeft = tickTimer(nearCap, {
    screenId: 'C5',
    visible: true,
    elapsedSeconds: 1,
    nowMs: 10_000,
    lastInteractionMs: 9_500,
    dateKey: '2026-12-28',
  });
  assert.equal(stillOneSecondLeft.activePlaySeconds, 1799);
  assert.equal(stillOneSecondLeft.timeUpPending, false);
  assert.equal(getRemainingSeconds(stillOneSecondLeft), 1);

  const crossedCap = tickTimer(nearCap, {
    screenId: 'C5',
    visible: true,
    elapsedSeconds: 5,
    nowMs: 10_000,
    lastInteractionMs: 9_500,
    dateKey: '2026-12-28',
  });
  assert.equal(crossedCap.activePlaySeconds, 1803);
  assert.equal(crossedCap.timeUpPending, true);
  assert.equal(getRemainingSeconds(crossedCap), 0);
});

test('grantBonusMinutes adds minutes, recomputes timeUpPending, and validates input', () => {
  const capped = createTimerState({
    dateKey: '2026-12-28',
    dailyLimitMinutes: 30,
    activePlaySeconds: 1805,
  });
  assert.equal(capped.timeUpPending, true);

  const plusDefault = grantBonusMinutes(capped);
  assert.equal(plusDefault.bonusMinutesGranted, 10);
  assert.equal(plusDefault.timeUpPending, false);
  assert.equal(getRemainingSeconds(plusDefault), 595);

  const plusTen = grantBonusMinutes(capped, 10);
  assert.equal(plusTen.bonusMinutesGranted, 10);
  assert.equal(plusTen.timeUpPending, false);
  assert.equal(getRemainingSeconds(plusTen), 595);

  const farOverCap = createTimerState({
    dateKey: '2026-12-28',
    dailyLimitMinutes: 30,
    activePlaySeconds: 2500,
  });
  const stillOver = grantBonusMinutes(farOverCap, 10);
  assert.equal(stillOver.bonusMinutesGranted, 10);
  assert.equal(stillOver.timeUpPending, true);
  assert.equal(getRemainingSeconds(stillOver), 0);

  const negativeIgnored = grantBonusMinutes(capped, -5);
  assert.equal(negativeIgnored.bonusMinutesGranted, 0);
  assert.equal(negativeIgnored.timeUpPending, true);

  const zeroIgnored = grantBonusMinutes(capped, 0);
  assert.equal(zeroIgnored.bonusMinutesGranted, 0);
  assert.equal(zeroIgnored.timeUpPending, true);

  const nanIgnored = grantBonusMinutes(capped, Number.NaN);
  assert.equal(nanIgnored.bonusMinutesGranted, 0);
  assert.equal(nanIgnored.timeUpPending, true);
});

test('tickTimer handles midnight dateKey rollover resetting seconds, bonus, and timeUpPending', () => {
  const yesterdayCapped = createTimerState({
    dateKey: '2026-12-28',
    dailyLimitMinutes: 30,
    activePlaySeconds: 2400,
    bonusMinutesGranted: 10,
  });
  assert.equal(yesterdayCapped.timeUpPending, true);

  const rolledIdle = tickTimer(yesterdayCapped, {
    screenId: 'C1',
    visible: true,
    elapsedSeconds: 5,
    nowMs: 10_000,
    lastInteractionMs: 9_000,
    dateKey: '2026-12-29',
  });
  assert.deepEqual(rolledIdle, {
    dateKey: '2026-12-29',
    dailyLimitMinutes: 30,
    activePlaySeconds: 0,
    bonusMinutesGranted: 0,
    timeUpPending: false,
  });

  const rolledWhilePlaying = tickTimer(yesterdayCapped, {
    screenId: 'C5',
    visible: true,
    elapsedSeconds: 3,
    nowMs: 10_000,
    lastInteractionMs: 9_000,
    dateKey: '2026-12-29',
  });
  assert.deepEqual(rolledWhilePlaying, {
    dateKey: '2026-12-29',
    dailyLimitMinutes: 30,
    activePlaySeconds: 3,
    bonusMinutesGranted: 0,
    timeUpPending: false,
  });
});

test('tickTimer and grantBonusMinutes are pure and never mutate input state', () => {
  const frozen = Object.freeze(
    createTimerState({
      dateKey: '2026-12-28',
      dailyLimitMinutes: 30,
      activePlaySeconds: 1800,
      bonusMinutesGranted: 0,
    })
  );

  const afterTick = tickTimer(frozen, {
    screenId: 'C5',
    visible: true,
    elapsedSeconds: 5,
    nowMs: 10_000,
    lastInteractionMs: 9_000,
    dateKey: '2026-12-28',
  });
  assert.notEqual(afterTick, frozen);
  assert.equal(frozen.activePlaySeconds, 1800);
  assert.equal(afterTick.activePlaySeconds, 1805);

  const afterPausedTick = tickTimer(frozen, {
    screenId: 'C1',
    visible: true,
    elapsedSeconds: 5,
    nowMs: 10_000,
    lastInteractionMs: 9_000,
    dateKey: '2026-12-28',
  });
  assert.notEqual(afterPausedTick, frozen);
  assert.equal(afterPausedTick.activePlaySeconds, 1800);

  const afterBonus = grantBonusMinutes(frozen, 10);
  assert.notEqual(afterBonus, frozen);
  assert.equal(frozen.bonusMinutesGranted, 0);
  assert.equal(frozen.timeUpPending, true);
  assert.equal(afterBonus.bonusMinutesGranted, 10);
  assert.equal(afterBonus.timeUpPending, false);
});
