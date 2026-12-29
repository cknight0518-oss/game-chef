import { createAudioPlayer, shouldPlayQuestionCheer } from './audio/player.js';
import {
  pickNextCheerSlot,
  resolveBossClip,
  resolveEverydayClip,
  resolvePhonemeClip,
} from './audio/voice-studio.js';
import {
  STORE_NAMES,
  createDbBackupAdapter,
  deleteRecord,
  getAllRecords,
  getRecord,
  markBackupClean,
  markBackupDirty,
  onDbVersionChange,
  openDb,
  putRecord,
  requestPersistentStorageIfNeeded,
} from './db.js';
import { computeContentHash } from './engine/checker.js';
import {
  DEFAULT_DAILY_LIMIT_MINUTES,
  createTimerState,
  getLocalDateKey,
  getRemainingSeconds,
  tickTimer,
} from './engine/timer.js';
import { createSafeEl, setSafeText } from './ui/safe-text.js';
import { mountBossBattle } from './ui/child/boss.js';
import { mountChildHome } from './ui/child/home.js';
import { mountChildHub } from './ui/child/hub.js';
import { mountLesson } from './ui/child/lesson.js';
import { mountPlayScreen } from './ui/child/play.js';
import { mountTimesUp } from './ui/child/times-up.js';
import { mountCreateGame } from './ui/parent/create.js';
import { mountParentHome } from './ui/parent/home.js';
import { mountPinGate } from './ui/parent/pin-gate.js';
import { mountReviewGame } from './ui/parent/review.js';
import { mountSettings } from './ui/parent/settings.js';
import { mountSetup } from './ui/parent/setup.js';
import { mountVoiceStudio } from './ui/parent/voice-studio-ui.js';

const APP_SETTINGS_ID = 'app';
const ASSET_BASE = './';

const state = {
  catalog: {},
  theme: null,
  settings: null,
  profiles: [],
  games: [],
  voiceClips: [],
  progress: [],
  playSessions: [],
  timerState: createTimerState(),
  activeScreenId: null, // 'SETUP'|'PIN'|'P1'|'P3'|'P6'|'P8'|'P10'|'C1'|'C2'|'C4'|'C5'|'C6'|'C10'
  activeGameId: null,
  parentReads: false,
  storageInfo: { supported: false, persisted: false },
  storageNotice: '',
  storagePersistAttempted: false,
  swUpdateReady: false,
  swRegistration: null,
  swApplyingUpdate: false,
  swReloading: false,
  lastInteractionMs: Date.now(),
  lastTickMs: Date.now(),
  unsavedActiveSeconds: 0,
};

let appRoot = null;
let captionEl = null;
let captionTimer = null;
let currentView = null;
let timerIntervalId = null;
let backupAdapter = null;
let audioController = null;
let bootNotice = '';
let currentNavGen = 0;

function makeUniqueGameId(baseId, existingGames) {
  const cleanBase = typeof baseId === 'string' && baseId.trim() ? baseId.trim() : 'game';
  if (!existingGames.some((g) => g && g.id === cleanBase)) {
    return cleanBase;
  }
  let suffix = 2;
  while (existingGames.some((g) => g && g.id === `${cleanBase}-${suffix}`)) {
    suffix += 1;
  }
  return `${cleanBase}-${suffix}`;
}

function getActiveProfile() {
  return state.profiles[0] || null;
}

function getGameById(gameId) {
  if (!gameId) {
    return null;
  }
  return state.games.find((g) => g && g.id === gameId) || null;
}

function isVerifiedApprovedGame(gameRecord) {
  if (!gameRecord || gameRecord.status !== 'approved' || !gameRecord.gameJson) {
    return false;
  }
  if (typeof gameRecord.approvedHash !== 'string' || !gameRecord.approvedHash) {
    return false;
  }
  return gameRecord.approvedHash === computeContentHash(gameRecord.gameJson);
}

function getApprovedGames() {
  return state.games.filter(isVerifiedApprovedGame);
}

function getProgressId(profileId, gameId) {
  return `${profileId}:${gameId}`;
}

function getProgressRecord(profileId, gameId) {
  const id = getProgressId(profileId, gameId);
  const existing = state.progress.find((p) => p && p.id === id);
  if (existing) {
    return existing;
  }
  return {
    id,
    profileId,
    gameId,
    currentPhaseId: null,
    currentLevelId: null,
    placementDone: true,
    levelStats: {},
    builtPieces: [],
    storyPageIndex: 0,
  };
}

function upsertById(list, record) {
  const idx = list.findIndex((item) => item && item.id === record.id);
  if (idx >= 0) {
    const copy = list.slice();
    copy[idx] = record;
    return copy;
  }
  return [...list, record];
}

function hideCaption() {
  if (captionTimer !== null) {
    clearTimeout(captionTimer);
    captionTimer = null;
  }
  if (captionEl) {
    captionEl.setAttribute('hidden', '');
    setSafeText(captionEl, '');
  }
}

function showCaption(rawText) {
  if (!captionEl) {
    return;
  }
  const display = String(rawText ?? '')
    .replace(/\[sound:([^\]]+)\]/gi, '/$1/')
    .trim();
  if (!display) {
    return;
  }
  setSafeText(captionEl, display);
  captionEl.removeAttribute('hidden');
  if (captionTimer !== null) {
    clearTimeout(captionTimer);
  }
  captionTimer = setTimeout(() => {
    captionTimer = null;
    hideCaption();
  }, 6000);
}

function getBossRawScript(gameRecord, bossId, lineKind) {
  const boss = gameRecord?.gameJson?.phases?.[0]?.boss;
  if (!boss || (bossId && boss.id !== bossId)) {
    return null;
  }
  if (lineKind === 'intro') return boss.introLine ?? null;
  if (lineKind === 'win') return boss.winLine ?? null;
  if (lineKind === 'kindLoss') return boss.kindLossLine ?? null;
  return null;
}

function createAppAudio() {
  const bufferCache = new Map();
  let seqGen = 0;
  let followUpTimer = null;
  let cheerLastIndex = -1;
  let questionCorrectCount = 0;

  let followUpCancel = null;

  function clearFollowUp() {
    if (followUpTimer !== null) {
      clearTimeout(followUpTimer);
      followUpTimer = null;
    }
    if (followUpCancel) {
      const cancel = followUpCancel;
      followUpCancel = null;
      cancel();
    }
  }

  function waitFollowUp(ms, expectedGen) {
    if (expectedGen !== seqGen) {
      return Promise.resolve(false);
    }
    clearFollowUp();
    return new Promise((resolve) => {
      let settled = false;
      const done = (ok) => {
        if (settled) {
          return;
        }
        settled = true;
        if (followUpTimer !== null) {
          clearTimeout(followUpTimer);
          followUpTimer = null;
        }
        if (followUpCancel === cancel) {
          followUpCancel = null;
        }
        resolve(ok);
      };
      const cancel = () => done(false);
      followUpCancel = cancel;
      followUpTimer = setTimeout(() => {
        followUpTimer = null;
        done(expectedGen === seqGen);
      }, ms);
    });
  }

  function invalidateCache() {
    bufferCache.clear();
  }

  function resetAudioCadence() {
    questionCorrectCount = 0;
  }

  async function decodeClipRecord(clip, providedCtx = null) {
    if (!clip || !clip.data || typeof clip.data.slice !== 'function') {
      return null;
    }
    const ctx = providedCtx || player.unlock();
    if (!ctx || typeof ctx.decodeAudioData !== 'function') {
      return null;
    }
    const cacheKey = `clip:${clip.id}:${clip.updatedAt || ''}:${clip.data.byteLength}`;
    if (bufferCache.has(cacheKey)) {
      return bufferCache.get(cacheKey);
    }
    try {
      // Copy buffer so decodeAudioData never detaches IndexedDB bytes.
      const decoded = await ctx.decodeAudioData(clip.data.slice(0));
      bufferCache.set(cacheKey, decoded);
      return decoded;
    } catch {
      return null;
    }
  }

  async function getClipBuffer(key, providedCtx = null) {
    const resolved = resolvePhonemeClip(state.voiceClips, key);
    if (resolved.source === 'family' && resolved.clip) {
      return decodeClipRecord(resolved.clip, providedCtx);
    }
    if (!resolved.src) {
      return null;
    }
    const ctx = providedCtx || player.unlock();
    if (!ctx || typeof ctx.decodeAudioData !== 'function') {
      return null;
    }
    const cacheKey = `shipped:${resolved.src}`;
    if (bufferCache.has(cacheKey)) {
      return bufferCache.get(cacheKey);
    }
    try {
      const res = await fetch(`${ASSET_BASE}${resolved.src}`);
      if (!res.ok) {
        return null;
      }
      const ab = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(ab.slice(0));
      bufferCache.set(cacheKey, decoded);
      return decoded;
    } catch {
      return null;
    }
  }

  const player = createAudioPlayer({
    getClipBuffer,
    isFamilySound: (key) => resolvePhonemeClip(state.voiceClips, key).source === 'family',
    onNoTts: (text) => showCaption(text),
  });

  function stop() {
    seqGen += 1;
    clearFollowUp();
    player.stop();
  }

  async function playPrompt(text) {
    seqGen += 1;
    clearFollowUp();
    hideCaption();
    player.unlock();
    await player.playPrompt(text);
  }

  async function playCorrect(fallbackText = '') {
    const myGen = ++seqGen;
    clearFollowUp();
    hideCaption();
    player.unlock();

    questionCorrectCount += 1;
    await player.playChime();
    if (myGen !== seqGen) {
      return;
    }

    if (shouldPlayQuestionCheer(questionCorrectCount)) {
      const profile = getActiveProfile();
      const picked = pickNextCheerSlot(state.voiceClips, {
        profileId: profile?.id,
        gameId: state.activeGameId,
        lastIndex: cheerLastIndex,
      });
      cheerLastIndex = picked.nextIndex;
      if (picked.clip) {
        const buf = await decodeClipRecord(picked.clip);
        if (myGen !== seqGen) {
          return;
        }
        if (buf) {
          const played = await player.playClipBuffer(buf);
          if (myGen !== seqGen) {
            return;
          }
          if (!played && fallbackText) {
            await player.playPrompt(fallbackText);
            return;
          }
          if (fallbackText) {
            followUpTimer = setTimeout(() => {
              followUpTimer = null;
              if (myGen === seqGen) {
                player.playPrompt(fallbackText);
              }
            }, 220);
          }
          return;
        }
      }
    }

    if (fallbackText && myGen === seqGen) {
      followUpTimer = setTimeout(() => {
        followUpTimer = null;
        if (myGen === seqGen) {
          player.playPrompt(fallbackText);
        }
      }, 160);
    }
  }

  async function playEveryday(slotKey, fallbackText = '') {
    const myGen = ++seqGen;
    clearFollowUp();
    hideCaption();
    player.unlock();

    const profile = getActiveProfile();
    let clip = null;
    if (slotKey === 'cheer') {
      const picked = pickNextCheerSlot(state.voiceClips, {
        profileId: profile?.id,
        gameId: state.activeGameId,
        lastIndex: cheerLastIndex,
      });
      cheerLastIndex = picked.nextIndex;
      clip = picked.clip;
    } else {
      clip = resolveEverydayClip(state.voiceClips, {
        profileId: profile?.id,
        gameId: state.activeGameId,
        slotKey,
      });
    }

    if (clip) {
      const buf = await decodeClipRecord(clip);
      if (myGen !== seqGen) {
        return;
      }
      if (buf) {
        const played = await player.playClipBuffer(buf);
        if (myGen !== seqGen) {
          return;
        }
        if (!played && fallbackText) {
          await player.playPrompt(fallbackText);
          return;
        }
        if ((slotKey === 'cheer' || slotKey === 'encourage') && fallbackText) {
          const ok = await waitFollowUp(220, myGen);
          if (ok && myGen === seqGen) {
            await player.playPrompt(fallbackText);
          }
        }
        return;
      }
    }

    if (fallbackText && myGen === seqGen) {
      await player.playPrompt(fallbackText);
    }
  }

  async function playBoss(bossId, lineKind, fallbackText = '') {
    const myGen = ++seqGen;
    clearFollowUp();
    hideCaption();
    player.unlock();

    const gameRecord = getGameById(state.activeGameId);
    const rawScript = getBossRawScript(gameRecord, bossId, lineKind);
    const resolved = resolveBossClip(state.voiceClips, {
      gameId: state.activeGameId,
      bossId,
      lineKind,
      currentScript: rawScript ?? fallbackText,
    });

    if (resolved.clip && !resolved.stale) {
      const buf = await decodeClipRecord(resolved.clip);
      if (myGen !== seqGen) {
        return;
      }
      if (buf) {
        const played = await player.playClipBuffer(buf);
        if (played || myGen !== seqGen) {
          return;
        }
      }
    }

    if (fallbackText && myGen === seqGen) {
      await player.playPrompt(fallbackText);
    }
  }

  async function playClipRecord(clip) {
    const myGen = ++seqGen;
    clearFollowUp();
    hideCaption();
    const ctx = player.unlock();
    if (!ctx) {
      return { ok: false, message: 'Audio playback is not available in this browser.' };
    }
    const buf = await decodeClipRecord(clip, ctx);
    if (myGen !== seqGen) {
      return { ok: false, message: 'Playback was interrupted.' };
    }
    if (!buf) {
      return {
        ok: false,
        message: 'This recording could not play on this device. Try re-recording it.',
      };
    }
    const ok = await player.playClipBuffer(buf);
    return ok ? { ok: true } : { ok: false, message: 'Playback was interrupted.' };
  }

  return {
    unlock: () => player.unlock(),
    playPrompt,
    playCorrect,
    playEveryday,
    playBoss,
    playClipRecord,
    resetAudioCadence,
    invalidateCache,
    stop,
  };
}

async function checkReadOnlyStorageStatus() {
  const storage = globalThis.navigator?.storage;
  if (!storage || typeof storage.persisted !== 'function') {
    return { supported: false, persisted: false };
  }
  try {
    const persisted = Boolean(await storage.persisted());
    return { supported: true, persisted };
  } catch {
    return { supported: true, persisted: false };
  }
}

async function maybeRequestPersistentStorage() {
  if (state.storagePersistAttempted) {
    return state.storageInfo;
  }
  state.storagePersistAttempted = true;
  const res = await requestPersistentStorageIfNeeded();
  state.storageInfo = {
    supported: Boolean(res.supported),
    persisted: Boolean(res.persisted),
  };
  if (res.persisted) {
    state.storageNotice = '';
  } else if (!res.supported) {
    state.storageNotice =
      'Offline storage protection is not supported in this browser. Please make regular .json backups in Settings.';
  } else {
    state.storageNotice =
      'Storage is not locked on this device yet. Tap Add to Home Screen and save regular backups so your games and recordings stay safe.';
  }
  return state.storageInfo;
}

async function safeMarkBackupDirty() {
  try {
    const updated = await markBackupDirty();
    if (updated) {
      state.settings = updated;
    }
  } catch {
    if (state.settings) {
      state.settings = { ...state.settings, hasUnsavedBackupChanges: true };
    }
  }
}

async function persistPlaySession() {
  const profile = getActiveProfile();
  if (!profile) {
    return;
  }
  state.unsavedActiveSeconds = 0;
  const dateKey = state.timerState.dateKey || getLocalDateKey();
  const record = {
    id: `${profile.id}:${dateKey}`,
    profileId: profile.id,
    dateKey,
    activePlaySeconds: state.timerState.activePlaySeconds,
    bonusMinutesGranted: state.timerState.bonusMinutesGranted,
    updatedAt: new Date().toISOString(),
  };
  try {
    await putRecord('playSessions', record);
    state.playSessions = upsertById(state.playSessions, record);
  } catch {
    // Do not interrupt child play if session persistence briefly fails.
  }
}

function initTimerForProfile(profile) {
  const todayKey = getLocalDateKey();
  const existing = profile
    ? state.playSessions.find((s) => s && s.id === `${profile.id}:${todayKey}`)
    : null;
  state.timerState = createTimerState({
    dateKey: todayKey,
    dailyLimitMinutes: profile?.dailyLimitMinutes ?? DEFAULT_DAILY_LIMIT_MINUTES,
    activePlaySeconds: existing?.activePlaySeconds ?? 0,
    bonusMinutesGranted: existing?.bonusMinutesGranted ?? 0,
  });
  state.lastTickMs = Date.now();
  state.unsavedActiveSeconds = 0;
}

function mountScreen(screenId, mountFn) {
  currentNavGen += 1;
  const leavingActive =
    state.activeScreenId === 'C4' ||
    state.activeScreenId === 'C5' ||
    state.activeScreenId === 'C6';
  if (leavingActive && state.unsavedActiveSeconds > 0) {
    persistPlaySession();
  }
  hideCaption();
  if (currentView) {
    try {
      currentView.destroy?.();
    } catch {
      // Ignore teardown errors during view switch.
    }
    currentView = null;
  }
  audioController?.stop?.();
  state.activeScreenId = screenId;
  currentView = mountFn(appRoot);
}

function showDbUpgradeNotice() {
  bootNotice = 'A newer version of Game Chef is ready. Close other tabs or reload when you finish.';
  if (state.activeScreenId === 'P1') {
    showParentHome();
  }
}

function markSwUpdateReady() {
  state.swUpdateReady = true;
  if (state.activeScreenId === 'P1') {
    showParentHome();
  }
}

function applySwUpdate() {
  if (!state.swRegistration?.waiting) {
    return;
  }
  state.swApplyingUpdate = true;
  state.swRegistration.waiting.postMessage('SKIP_WAITING');
}

async function registerServiceWorker() {
  if (!('serviceWorker' in globalThis.navigator)) {
    return;
  }
  try {
    const reg = await globalThis.navigator.serviceWorker.register('./sw.js', { scope: './' });
    state.swRegistration = reg;
    if (reg.waiting) {
      markSwUpdateReady();
    }
    reg.addEventListener('updatefound', () => {
      const installing = reg.installing;
      if (!installing) {
        return;
      }
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed' && globalThis.navigator.serviceWorker.controller) {
          markSwUpdateReady();
        }
      });
    });
    globalThis.navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (state.swReloading || !state.swApplyingUpdate) {
        return;
      }
      state.swReloading = true;
      globalThis.window.location.reload();
    });
  } catch {
    // Gracefully ignore missing sw.js prior to Task 12 or restricted contexts.
  }
}

async function saveProgressStats(gameRecord, levelId, nextStats) {
  const profile = getActiveProfile();
  if (!profile || !gameRecord) {
    return;
  }
  const existing = getProgressRecord(profile.id, gameRecord.id);
  const prevLevel = existing.levelStats?.[levelId] || {};
  const merged = {
    ...existing,
    currentPhaseId: gameRecord.gameJson?.phases?.[0]?.id || existing.currentPhaseId,
    currentLevelId: levelId,
    levelStats: {
      ...(existing.levelStats || {}),
      [levelId]: {
        ...prevLevel,
        ...nextStats,
        lessonSeen: Boolean(prevLevel.lessonSeen || nextStats.lessonSeen),
      },
    },
  };
  await putRecord('progress', merged);
  state.progress = upsertById(state.progress, merged);
}

async function markLessonSeen(gameRecord, levelId) {
  await saveProgressStats(gameRecord, levelId, { lessonSeen: true });
}

async function reloadAllData() {
  const [settingsRec, profiles, games, voiceClips, progress, playSessions] = await Promise.all([
    getRecord('settings', APP_SETTINGS_ID),
    getAllRecords('profiles'),
    getAllRecords('games'),
    getAllRecords('voiceClips'),
    getAllRecords('progress'),
    getAllRecords('playSessions'),
  ]);
  state.settings = settingsRec || null;
  state.profiles = profiles;
  state.games = games;
  state.voiceClips = voiceClips;
  state.progress = progress;
  state.playSessions = playSessions;
  audioController?.invalidateCache?.();
  initTimerForProfile(getActiveProfile());
}

// ============================================================================
// Screen Controllers
// ============================================================================

function showSetup() {
  state.activeGameId = null;
  mountScreen('SETUP', (el) =>
    mountSetup(el, {
      catalog: state.catalog,
      assetBase: ASSET_BASE,
      async onComplete({ pinHash, recoveryQuestion, recoveryAnswerHash, profile }) {
        const nowIso = new Date().toISOString();
        const profileRecord = {
          id: 'child-1',
          nickname: profile.nickname,
          roughAgeBand: profile.roughAgeBand,
          avatarKey: profile.avatarKey,
          dailyLimitMinutes: profile.dailyLimitMinutes,
          scrubWords: Array.isArray(profile.scrubWords) ? profile.scrubWords : [],
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const settingsRecord = {
          id: APP_SETTINGS_ID,
          pinHash,
          recoveryQuestion: recoveryQuestion || '',
          recoveryAnswerHash: recoveryAnswerHash || null,
          activeProfileId: profileRecord.id,
          hasUnsavedBackupChanges: false,
          lastBackupAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        await putRecord('profiles', profileRecord);
        await putRecord('settings', settingsRecord);
        state.profiles = [profileRecord];
        state.settings = settingsRecord;
        initTimerForProfile(profileRecord);
        // First-time setup lands on Parent Studio Home (never a mock child game).
        showParentHome();
      },
    }),
  );
}

function showPinGate({ onCancel = () => showChildHome() } = {}) {
  mountScreen('PIN', (el) =>
    mountPinGate(el, {
      settings: state.settings,
      title: 'Parent Studio',
      onUnlock() {
        showParentHome();
      },
      async onResetPin({ pinHash }) {
        const updated = {
          ...(state.settings || { id: APP_SETTINGS_ID }),
          pinHash,
          updatedAt: new Date().toISOString(),
        };
        await putRecord('settings', updated);
        state.settings = updated;
        await safeMarkBackupDirty();
      },
      onCancel,
    }),
  );
}

function showParentHome() {
  const notice = [bootNotice, state.storageNotice].filter(Boolean).join(' ');
  const displayGames = state.games.map((g) =>
    g && g.status === 'approved' && !isVerifiedApprovedGame(g)
      ? { ...g, status: 'needs-review' }
      : g,
  );
  mountScreen('P1', (el) =>
    mountParentHome(el, {
      profile: getActiveProfile(),
      settings: state.settings,
      games: displayGames,
      voiceClips: state.voiceClips,
      catalog: state.catalog,
      assetBase: ASSET_BASE,
      storageNotice: notice,
      swUpdateReady: state.swUpdateReady,
      onApplySwUpdate: () => applySwUpdate(),
      onHandToChild: () => showChildHome(),
      onMakeGame: () => showCreateGame(),
      onOpenVoiceStudio: (gameRecord) => showVoiceStudio(gameRecord?.id || null),
      onOpenSettings: (initialSection) => showSettings(initialSection || null),
      onReviewGame: (gameRecord) =>
        showReviewGame({
          gameJson: gameRecord.gameJson,
          existingRecord: gameRecord,
          warnings: [],
        }),
      onPlayGame: (gameRecord) => {
        if (getRemainingSeconds(state.timerState) <= 0) {
          showTimesUp();
          return;
        }
        showChildHub(gameRecord);
      },
      async onDeleteGame(gameRecord) {
        const gameId = gameRecord?.id;
        if (!gameId) {
          return;
        }
        const profile = getActiveProfile();
        try {
          await deleteRecord('games', gameId);
          if (profile) {
            await deleteRecord('progress', getProgressId(profile.id, gameId));
          }
          // Delete ONLY game-scoped voice clips; keep child & family clips intact.
          const gameClips = state.voiceClips.filter(
            (clip) => clip && (!clip.scope || clip.scope === 'game') && clip.gameId === gameId,
          );
          for (const clip of gameClips) {
            await deleteRecord('voiceClips', clip.id);
          }
          state.games = state.games.filter((g) => g.id !== gameId);
          state.progress = state.progress.filter((p) => p.gameId !== gameId);
          state.voiceClips = state.voiceClips.filter(
            (clip) => !(!clip.scope || clip.scope === 'game') || clip.gameId !== gameId,
          );
          if (state.activeGameId === gameId) {
            state.activeGameId = null;
          }
          audioController?.invalidateCache?.();
          await safeMarkBackupDirty();
          showParentHome();
        } catch (err) {
          bootNotice = err?.message || 'Could not delete that game right now. Please try again.';
          showParentHome();
        }
      },
    }),
  );
}

function showCreateGame() {
  mountScreen('P3', (el) =>
    mountCreateGame(el, {
      profile: getActiveProfile(),
      catalog: state.catalog,
      assetBase: ASSET_BASE,
      onBack: () => showParentHome(),
      onContinueToReview: ({ game, warnings }) =>
        showReviewGame({
          gameJson: game,
          existingRecord: null,
          warnings,
        }),
    }),
  );
}

function showReviewGame({ gameJson, existingRecord = null, warnings = [] }) {
  mountScreen('P8', (el) =>
    mountReviewGame(el, {
      gameJson,
      existingRecord,
      warnings,
      profile: getActiveProfile(),
      catalog: state.catalog,
      theme: state.theme,
      assetBase: ASSET_BASE,
      async onApproveSave({ gameJson: approvedJson, approvedHash, existingRecord: prev }) {
        const profile = getActiveProfile();
        const nowIso = new Date().toISOString();
        let savedJson = approvedJson;
        let savedHash = approvedHash;
        let gameId = prev?.id || approvedJson.id;
        let disambiguated = false;
        if (!prev && state.games.some((g) => g && g.id === approvedJson.id)) {
          gameId = makeUniqueGameId(approvedJson.id, state.games);
          savedJson = { ...approvedJson, id: gameId };
          savedHash = computeContentHash(savedJson);
          disambiguated = true;
        }
        const record = {
          ...(prev || {}),
          id: gameId,
          profileId: profile?.id || prev?.profileId || null,
          gameJson: savedJson,
          status: 'approved',
          approvedAt: nowIso,
          approvedHash: savedHash,
          createdAt: prev?.createdAt || nowIso,
          updatedAt: nowIso,
        };
        await putRecord('games', record);
        state.games = upsertById(state.games, record);
        if (disambiguated) {
          bootNotice = 'Saved as a new game so your earlier game stayed safe.';
        }
        await safeMarkBackupDirty();
        await maybeRequestPersistentStorage();
        showVoiceStudio(record.id);
      },
      async onSaveDraft({ gameJson: draftJson, existingRecord: prev }) {
        const profile = getActiveProfile();
        const nowIso = new Date().toISOString();
        let savedJson = draftJson;
        let gameId = prev?.id || draftJson?.id || 'draft-game';
        if (!prev && state.games.some((g) => g && g.id === gameId)) {
          gameId = makeUniqueGameId(gameId, state.games);
          savedJson = { ...draftJson, id: gameId };
        }
        const record = {
          ...(prev || {}),
          id: gameId,
          profileId: profile?.id || prev?.profileId || null,
          gameJson: savedJson,
          status: 'needs-review',
          approvedAt: null,
          approvedHash: null,
          createdAt: prev?.createdAt || nowIso,
          updatedAt: nowIso,
        };
        await putRecord('games', record);
        state.games = upsertById(state.games, record);
        bootNotice = 'Saved as Needs Review (hidden from your child until you approve it).';
        await safeMarkBackupDirty();
        await maybeRequestPersistentStorage();
        showParentHome();
      },
      onBack: () => showParentHome(),
    }),
  );
}

function showVoiceStudio(selectedGameId = null) {
  mountScreen('P6', (el) =>
    mountVoiceStudio(el, {
      profile: getActiveProfile(),
      games: state.games,
      selectedGameId,
      voiceClips: state.voiceClips,
      storageNotice: state.storageNotice,
      assetBase: ASSET_BASE,
      audio: audioController,
      async onSaveClip(clipRecord) {
        await putRecord('voiceClips', clipRecord);
        state.voiceClips = upsertById(state.voiceClips, clipRecord);
        audioController?.invalidateCache?.();
        await safeMarkBackupDirty();
        await maybeRequestPersistentStorage();
      },
      async onDeleteClip(clipId) {
        await deleteRecord('voiceClips', clipId);
        state.voiceClips = state.voiceClips.filter((c) => c.id !== clipId);
        audioController?.invalidateCache?.();
        await safeMarkBackupDirty();
      },
      onReadyToPlay(gameRecord) {
        if (gameRecord && isVerifiedApprovedGame(gameRecord)) {
          if (getRemainingSeconds(state.timerState) <= 0) {
            showTimesUp();
            return;
          }
          showChildHub(gameRecord);
          return;
        }
        showChildHome();
      },
      onBack: () => showParentHome(),
    }),
  );
}

async function showSettings(initialSection = null) {
  const navGen = ++currentNavGen;
  const status = await checkReadOnlyStorageStatus();
  if (navGen !== currentNavGen) {
    return;
  }
  state.storageInfo = status;
  if (status.persisted) {
    state.storageNotice = '';
  }
  mountScreen('P10', (el) =>
    mountSettings(el, {
      profile: getActiveProfile(),
      settings: state.settings,
      games: state.games,
      voiceClips: state.voiceClips,
      progress: state.progress,
      playSessions: state.playSessions,
      timerState: state.timerState,
      storageInfo: state.storageInfo,
      catalog: state.catalog,
      initialSection,
      backupAdapter,
      audio: audioController,
      async onUpdateTimer(nextTimer) {
        state.timerState = createTimerState(nextTimer);
        state.lastTickMs = Date.now();
        await persistPlaySession();
      },
      async onSaveProfile(nextProfile) {
        const record = {
          ...nextProfile,
          updatedAt: new Date().toISOString(),
        };
        await putRecord('profiles', record);
        state.profiles = upsertById(state.profiles, record);
        state.timerState = createTimerState({
          ...state.timerState,
          dailyLimitMinutes: record.dailyLimitMinutes,
        });
        await safeMarkBackupDirty();
      },
      async onSaveSettings(nextSettings, { isBackupCleanSave = false } = {}) {
        let record;
        if (isBackupCleanSave) {
          record = await markBackupClean(nextSettings?.lastBackupAt || new Date().toISOString());
        } else {
          record = {
            ...nextSettings,
            id: APP_SETTINGS_ID,
            hasUnsavedBackupChanges: true,
            updatedAt: new Date().toISOString(),
          };
          await putRecord('settings', record);
        }
        state.settings = record;
        return record;
      },
      async onGameImported(importedGameRecord, incompatibleCount = 0) {
        await reloadAllData();
        const target = getGameById(importedGameRecord?.id) || importedGameRecord;
        const warnings =
          incompatibleCount > 0
            ? [
                {
                  code: 'AUDIO_INCOMPATIBLE',
                  path: 'voiceClips',
                  message:
                    "Some recordings from another device couldn't play here — we'll use the app voice for those until you re-record.",
                },
              ]
            : [];
        showReviewGame({
          gameJson: target.gameJson,
          existingRecord: target,
          warnings,
        });
      },
      async onBackupRestored({ incompatibleClips = [] } = {}) {
        await reloadAllData();
        if (Array.isArray(incompatibleClips) && incompatibleClips.length > 0) {
          bootNotice =
            "Some recordings from another device couldn't play here — we'll use the app voice for those until you re-record.";
        }
        if (!state.settings?.pinHash || state.profiles.length === 0) {
          showSetup();
        } else {
          showParentHome();
        }
      },
      async onClearAllData() {
        const db = await openDb();
        const tx = db.transaction(STORE_NAMES, 'readwrite');
        await new Promise((resolve, reject) => {
          for (const storeName of STORE_NAMES) {
            tx.objectStore(storeName).clear();
          }
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error || new Error('Could not erase data.'));
          tx.onabort = () => reject(tx.error || new Error('Could not erase data.'));
        });
        state.settings = null;
        state.profiles = [];
        state.games = [];
        state.voiceClips = [];
        state.progress = [];
        state.playSessions = [];
        state.activeGameId = null;
        state.parentReads = false;
        bootNotice = '';
        state.storageNotice = '';
        state.storagePersistAttempted = false;
        state.timerState = createTimerState();
        audioController?.invalidateCache?.();
        showSetup();
      },
      onBack: () => showParentHome(),
    }),
  );
}

function showChildHome() {
  state.activeGameId = null;
  const profile = getActiveProfile();
  mountScreen('C1', (el) =>
    mountChildHome(el, {
      profile,
      games: getApprovedGames(),
      remainingSeconds: getRemainingSeconds(state.timerState),
      dailyLimitMinutes: profile?.dailyLimitMinutes ?? DEFAULT_DAILY_LIMIT_MINUTES,
      theme: state.theme,
      catalog: state.catalog,
      assetBase: ASSET_BASE,
      audio: audioController,
      onSelectGame(gameRecord) {
        if (getRemainingSeconds(state.timerState) <= 0) {
          showTimesUp();
          return;
        }
        showChildHub(gameRecord);
      },
      onOpenParentGate: () => showPinGate({ onCancel: () => showChildHome() }),
    }),
  );
}

function showChildHub(gameRecord) {
  const profile = getActiveProfile();
  state.activeGameId = gameRecord.id;
  const progressRec = profile ? getProgressRecord(profile.id, gameRecord.id) : { levelStats: {} };
  mountScreen('C2', (el) =>
    mountChildHub(el, {
      game: gameRecord.gameJson,
      levelStatsById: progressRec.levelStats || {},
      nickname: profile?.nickname || '',
      theme: state.theme,
      assetBase: ASSET_BASE,
      audio: audioController,
      parentReads: state.parentReads,
      onPlayLevel(level) {
        if (getRemainingSeconds(state.timerState) <= 0) {
          showTimesUp();
          return;
        }
        const levelStats = progressRec.levelStats?.[level.id];
        if (levelStats?.lessonSeen) {
          showPlayScreen(gameRecord, level, { lessonCompletedAloud: false });
        } else {
          showLesson(gameRecord, level);
        }
      },
      onStartBoss(phase, boss) {
        if (getRemainingSeconds(state.timerState) <= 0) {
          showTimesUp();
          return;
        }
        const level = phase?.levels?.[0] || gameRecord.gameJson?.phases?.[0]?.levels?.[0];
        showBossBattle(gameRecord, level, boss);
      },
      onBack: () => showChildHome(),
    }),
  );
}

function showLesson(gameRecord, level) {
  const profile = getActiveProfile();
  state.activeGameId = gameRecord.id;
  mountScreen('C4', (el) =>
    mountLesson(el, {
      level,
      catalog: state.catalog,
      nickname: profile?.nickname || '',
      theme: state.theme,
      assetBase: ASSET_BASE,
      audio: audioController,
      parentReads: state.parentReads,
      onToggleParentReads(val) {
        state.parentReads = Boolean(val);
      },
      async onComplete() {
        const aloud = !state.parentReads;
        try {
          await markLessonSeen(gameRecord, level.id);
          await safeMarkBackupDirty();
        } catch (err) {
          console.warn('Could not save lesson progress:', err);
        }
        if (state.timerState.timeUpPending) {
          showTimesUp();
          return;
        }
        showPlayScreen(gameRecord, level, { lessonCompletedAloud: aloud });
      },
      async onSkip() {
        try {
          await markLessonSeen(gameRecord, level.id);
          await safeMarkBackupDirty();
        } catch (err) {
          console.warn('Could not save lesson progress:', err);
        }
        if (state.timerState.timeUpPending) {
          showTimesUp();
          return;
        }
        showPlayScreen(gameRecord, level, { lessonCompletedAloud: false });
      },
      onBack: () => showChildHub(gameRecord),
    }),
  );
}

function showPlayScreen(gameRecord, level, { lessonCompletedAloud = false } = {}) {
  const profile = getActiveProfile();
  state.activeGameId = gameRecord.id;
  audioController?.resetAudioCadence?.();
  const progressRec = profile ? getProgressRecord(profile.id, gameRecord.id) : { levelStats: {} };
  const initialStats = progressRec.levelStats?.[level.id] || null;

  mountScreen('C5', (el) =>
    mountPlayScreen(el, {
      level,
      catalog: state.catalog,
      levelStats: initialStats,
      nickname: profile?.nickname || '',
      theme: state.theme,
      assetBase: ASSET_BASE,
      audio: audioController,
      parentReads: state.parentReads,
      lessonCompletedAloud,
      onToggleParentReads(val) {
        state.parentReads = Boolean(val);
      },
      onSaveProgress(nextStats) {
        saveProgressStats(gameRecord, level.id, nextStats)
          .then(() => safeMarkBackupDirty())
          .catch((err) => {
            console.warn('Could not save play progress:', err);
          });
      },
      onStartBoss() {
        if (state.timerState.timeUpPending) {
          showTimesUp();
          return;
        }
        const boss = gameRecord.gameJson?.phases?.[0]?.boss;
        if (boss) {
          showBossBattle(gameRecord, level, boss);
        } else {
          showChildHub(gameRecord);
        }
      },
      onBack: () => showChildHub(gameRecord),
      isTimeUpPending: () => Boolean(state.timerState.timeUpPending),
      onTimeUp: () => showTimesUp(),
    }),
  );
}

function showBossBattle(gameRecord, level, boss) {
  const profile = getActiveProfile();
  state.activeGameId = gameRecord.id;
  audioController?.resetAudioCadence?.();
  mountScreen('C6', (el) =>
    mountBossBattle(el, {
      boss,
      level,
      catalog: state.catalog,
      nickname: profile?.nickname || '',
      theme: state.theme,
      assetBase: ASSET_BASE,
      audio: audioController,
      parentReads: state.parentReads,
      onToggleParentReads(val) {
        state.parentReads = Boolean(val);
      },
      async onBossWon() {
        const currentProgress = profile
          ? getProgressRecord(profile.id, gameRecord.id)
          : { levelStats: {} };
        const prevStats = currentProgress.levelStats?.[level.id] || {};
        try {
          await saveProgressStats(gameRecord, level.id, {
            ...prevStats,
            bossCleared: true,
          });
          await safeMarkBackupDirty();
        } catch (err) {
          console.warn('Could not save boss win progress:', err);
        }
      },
      onPracticeFirst() {
        if (state.timerState.timeUpPending) {
          showTimesUp();
          return;
        }
        showPlayScreen(gameRecord, level, { lessonCompletedAloud: false });
      },
      onBack: () => showChildHub(gameRecord),
      isTimeUpPending: () => Boolean(state.timerState.timeUpPending),
      onTimeUp: () => showTimesUp(),
    }),
  );
}

function showTimesUp() {
  state.activeGameId = null;
  mountScreen('C10', (el) =>
    mountTimesUp(el, {
      profile: getActiveProfile(),
      theme: state.theme,
      catalog: state.catalog,
      assetBase: ASSET_BASE,
      audio: audioController,
      onOpenParentGate: () => showPinGate({ onCancel: () => showTimesUp() }),
    }),
  );
}

function renderFatalError(message) {
  if (!appRoot) {
    return;
  }
  const doc = appRoot.ownerDocument;
  appRoot.replaceChildren();
  const shell = createSafeEl(doc, 'div', { className: 'gc-parent-shell' });
  const inner = createSafeEl(doc, 'div', { className: 'gc-parent-inner' });
  const card = createSafeEl(doc, 'section', { className: 'gc-card' });
  card.append(
    createSafeEl(doc, 'h1', { className: 'gc-parent-title', text: 'Game Chef could not start' }),
    createSafeEl(doc, 'p', {
      className: 'gc-lead-copy',
      text: message || 'Offline storage is blocked or unavailable in this browser window.',
    }),
    createSafeEl(doc, 'p', {
      className: 'gc-muted-copy',
      text: 'Try closing private browsing mode, closing other Game Chef tabs, or reloading this page.',
    }),
  );
  const reloadBtn = createSafeEl(doc, 'button', {
    className: 'gc-btn gc-btn-primary',
    text: 'Reload Game Chef',
    attrs: { type: 'button' },
  });
  reloadBtn.addEventListener('click', () => globalThis.window.location.reload());
  card.append(reloadBtn);
  inner.append(card);
  shell.append(inner);
  appRoot.append(shell);
}

function startActivePlayTimerLoop() {
  if (timerIntervalId !== null) {
    clearInterval(timerIntervalId);
  }
  state.lastTickMs = Date.now();
  timerIntervalId = setInterval(() => {
    const nowMs = Date.now();
    const elapsedSeconds = (nowMs - state.lastTickMs) / 1000;
    state.lastTickMs = nowMs;

    const prevSeconds = state.timerState.activePlaySeconds;
    const prevDateKey = state.timerState.dateKey;
    const nextState = tickTimer(state.timerState, {
      screenId: state.activeScreenId,
      visible: document.visibilityState === 'visible',
      elapsedSeconds,
      nowMs,
      lastInteractionMs: state.lastInteractionMs,
      dateKey: getLocalDateKey(),
    });
    state.timerState = nextState;

    if (nextState.dateKey !== prevDateKey) {
      persistPlaySession();
      return;
    }

    const delta = nextState.activePlaySeconds - prevSeconds;
    if (delta > 0) {
      state.unsavedActiveSeconds += delta;
      if (state.unsavedActiveSeconds >= 5) {
        persistPlaySession();
      }
    }
  }, 1000);
}

function wireGlobalEvents() {
  const bumpInteraction = () => {
    state.lastInteractionMs = Date.now();
  };
  document.addEventListener('pointerdown', bumpInteraction, { passive: true });
  document.addEventListener('keydown', bumpInteraction, { passive: true });
  document.addEventListener(
    'pointerdown',
    () => {
      audioController?.unlock?.();
    },
    { passive: true, once: true },
  );
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      persistPlaySession();
    } else {
      state.lastTickMs = Date.now();
    }
  });
}

async function fetchJsonAsset(path, fallback) {
  try {
    const res = await fetch(`${ASSET_BASE}${path}`);
    if (!res.ok) {
      return fallback;
    }
    return await res.json();
  } catch {
    return fallback;
  }
}

async function bootstrap() {
  appRoot = document.getElementById('app');
  captionEl = document.getElementById('audio-caption');
  if (!appRoot) {
    return;
  }

  onDbVersionChange(() => showDbUpgradeNotice());

  try {
    await openDb();
  } catch (err) {
    renderFatalError(err?.message);
    return;
  }

  backupAdapter = createDbBackupAdapter();
  audioController = createAppAudio();

  const [catalog, theme] = await Promise.all([
    fetchJsonAsset('assets/catalog.json', {}),
    fetchJsonAsset('assets/worlds/jungle/theme.json', null),
  ]);
  state.catalog = catalog;
  state.theme = theme;

  try {
    await reloadAllData();
  } catch (err) {
    renderFatalError(err?.message || 'Could not load saved family data from this device.');
    return;
  }

  wireGlobalEvents();
  startActivePlayTimerLoop();
  registerServiceWorker();

  // Initial launch routing (SPEC.md §3.1):
  if (!state.settings?.pinHash || state.profiles.length === 0) {
    showSetup();
  } else if (getApprovedGames().length > 0) {
    showChildHome();
  } else {
    showParentHome();
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
