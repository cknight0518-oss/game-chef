export const DEFAULT_DAILY_LIMIT_MINUTES = 30;
export const IDLE_PAUSE_SECONDS = 90;
export const BONUS_MINUTES = 10;
export const ACTIVE_PLAY_SCREENS = Object.freeze(['C3', 'C4', 'C5', 'C6', 'C7', 'C8']);

const MAX_TICK_SECONDS = 10;
const IDLE_PAUSE_MS = IDLE_PAUSE_SECONDS * 1000;

function normalizeNonNegativeNumber(value, fallback) {
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

function computeCapSeconds(dailyLimitMinutes, bonusMinutesGranted) {
  return (dailyLimitMinutes + bonusMinutesGranted) * 60;
}

export function getLocalDateKey(date = new Date()) {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createTimerState({
  dateKey,
  dailyLimitMinutes,
  activePlaySeconds,
  bonusMinutesGranted,
} = {}) {
  const normalizedDateKey =
    typeof dateKey === 'string' && dateKey.trim().length > 0 ? dateKey.trim() : getLocalDateKey();
  const limit = normalizeNonNegativeNumber(dailyLimitMinutes, DEFAULT_DAILY_LIMIT_MINUTES);
  const seconds = normalizeNonNegativeNumber(activePlaySeconds, 0);
  const bonus = normalizeNonNegativeNumber(bonusMinutesGranted, 0);

  return {
    dateKey: normalizedDateKey,
    dailyLimitMinutes: limit,
    activePlaySeconds: seconds,
    bonusMinutesGranted: bonus,
    timeUpPending: seconds >= computeCapSeconds(limit, bonus),
  };
}

export function getRemainingSeconds(state) {
  if (!state || typeof state !== 'object') {
    return 0;
  }
  const limit = normalizeNonNegativeNumber(state.dailyLimitMinutes, DEFAULT_DAILY_LIMIT_MINUTES);
  const seconds = normalizeNonNegativeNumber(state.activePlaySeconds, 0);
  const bonus = normalizeNonNegativeNumber(state.bonusMinutesGranted, 0);
  return Math.max(0, computeCapSeconds(limit, bonus) - seconds);
}

export function tickTimer(
  state,
  { screenId, visible, elapsedSeconds, nowMs, lastInteractionMs, dateKey } = {}
) {
  let current = createTimerState(state);
  const effectiveDateKey =
    typeof dateKey === 'string' && dateKey.trim().length > 0 ? dateKey.trim() : current.dateKey;

  if (effectiveDateKey !== current.dateKey) {
    current = createTimerState({
      dateKey: effectiveDateKey,
      dailyLimitMinutes: current.dailyLimitMinutes,
      activePlaySeconds: 0,
      bonusMinutesGranted: 0,
    });
  }

  const isActiveScreen = ACTIVE_PLAY_SCREENS.includes(screenId);
  const isVisible = visible === true;
  const isNotIdle =
    Number.isFinite(nowMs) &&
    Number.isFinite(lastInteractionMs) &&
    nowMs - lastInteractionMs < IDLE_PAUSE_MS;

  if (!isActiveScreen || !isVisible || !isNotIdle) {
    return createTimerState(current);
  }

  const clampedElapsed = Number.isFinite(elapsedSeconds)
    ? Math.min(Math.max(elapsedSeconds, 0), MAX_TICK_SECONDS)
    : 0;

  return createTimerState({
    dateKey: current.dateKey,
    dailyLimitMinutes: current.dailyLimitMinutes,
    activePlaySeconds: current.activePlaySeconds + clampedElapsed,
    bonusMinutesGranted: current.bonusMinutesGranted,
  });
}

export function grantBonusMinutes(state, minutes = BONUS_MINUTES) {
  const current = createTimerState(state);
  const extraMinutes = Number.isFinite(minutes) && minutes > 0 ? minutes : 0;

  return createTimerState({
    dateKey: current.dateKey,
    dailyLimitMinutes: current.dailyLimitMinutes,
    activePlaySeconds: current.activePlaySeconds,
    bonusMinutesGranted: current.bonusMinutesGranted + extraMinutes,
  });
}
