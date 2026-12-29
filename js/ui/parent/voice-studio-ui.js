import { parsePrompt } from '../../audio/player.js';
import {
  EVERYDAY_SLOTS,
  MAX_CLIP_MS,
  computeScriptHash,
  createVoiceRecorder,
  resolveBossClip,
  resolveEverydayClip,
  resolvePhonemeClip,
  voiceClipId,
} from '../../audio/voice-studio.js';
import { createSafeEl, resolveNickname, setSafeText } from '../safe-text.js';
import { resolveAssetSrc } from '../child/shared.js';

const EVERYDAY_META = Object.freeze({
  greeting: {
    label: 'Greeting',
    defaultScript: 'Hi {name}! Ready to play?',
  },
  'cheer:0': {
    label: 'Cheer 1',
    defaultScript: 'Awesome job, {name}!',
  },
  'cheer:1': {
    label: 'Cheer 2',
    defaultScript: 'You got it, {name}!',
  },
  'cheer:2': {
    label: 'Cheer 3',
    defaultScript: 'Way to go, {name}!',
  },
  encourage: {
    label: 'Gentle Encouragement',
    defaultScript: 'Good try, {name}! Look closely and try again.',
  },
  goodbye: {
    label: 'Goodbye (Time for a Break)',
    defaultScript: 'Great playing today, {name}! Time for a break.',
  },
});

const ALPHABET = Object.freeze('abcdefghijklmnopqrstuvwxyz'.split(''));

const STOP_LETTERS = new Set(['b', 'd', 'p', 't', 'k', 'g']);
const CONTINUANT_LETTERS = new Set(['s', 'm', 'f', 'l', 'r', 'n', 'v', 'z']);
const VOWEL_TIPS = Object.freeze({
  a: 'Short vowel sound, like in apple.',
  e: 'Short vowel sound, like in egg.',
  i: 'Short vowel sound, like in igloo.',
  o: 'Short vowel sound, like in octopus.',
  u: 'Short vowel sound, like in up.',
});
const OTHER_TIPS = Object.freeze({
  c: "Quick crisp sound like in cat — no 'uh' at the end!",
  h: 'Soft breath of air, like in hat.',
  j: 'Quick sound like in jam — keep it crisp.',
  q: 'Like in queen (/kw/).',
  w: 'Rounded glide, like in wet.',
  x: 'Crisp /ks/ sound, like at the end of box.',
  y: 'Beginning sound, like in yellow.',
});

function getPhonemeTip(key) {
  const k = String(key || '').toLowerCase();
  if (STOP_LETTERS.has(k)) {
    return "Quick crisp sound — no 'uh' at the end!";
  }
  if (CONTINUANT_LETTERS.has(k)) {
    return 'Hold it smoothly!';
  }
  if (VOWEL_TIPS[k]) {
    return VOWEL_TIPS[k];
  }
  if (OTHER_TIPS[k]) {
    return OTHER_TIPS[k];
  }
  return 'Say the sound clearly and smoothly.';
}

function getGameJson(gameRecord) {
  return gameRecord?.gameJson || gameRecord || null;
}

function getGameId(gameRecord) {
  return gameRecord?.id || gameRecord?.gameJson?.id || '';
}

function getGameTitle(gameRecord) {
  const json = getGameJson(gameRecord);
  return json?.title || getGameId(gameRecord) || 'Untitled Game';
}

function extractGamePhonemes(gameRecord) {
  const json = getGameJson(gameRecord);
  if (!json) {
    return [];
  }
  const seen = new Set();
  const out = [];

  function scanText(text) {
    if (typeof text !== 'string' || !text) {
      return;
    }
    const tokens = parsePrompt(text);
    for (const tok of tokens) {
      if (tok.type === 'sound' && tok.id && !seen.has(tok.id)) {
        seen.add(tok.id);
        out.push(tok.id);
      }
    }
  }

  function scanItem(item) {
    if (!item || typeof item !== 'object') {
      return;
    }
    scanText(item.speak);
    scanText(item.hint);
    scanText(item.why);
  }

  const phases = Array.isArray(json.phases) ? json.phases : [];
  for (const phase of phases) {
    if (phase?.boss) {
      scanText(phase.boss.introLine);
      scanText(phase.boss.winLine);
      scanText(phase.boss.kindLossLine);
    }
    const levels = Array.isArray(phase?.levels) ? phase.levels : [];
    for (const level of levels) {
      scanText(level?.promptSpeak);
      if (level?.lesson && typeof level.lesson === 'object') {
        for (const stepKey of ['watch', 'together', 'yourTurn']) {
          const step = level.lesson[stepKey];
          scanText(step?.speak);
          scanItem(step?.item);
        }
      }
      if (Array.isArray(level?.items)) {
        for (const item of level.items) {
          scanItem(item);
        }
      }
    }
  }

  return out;
}

function formatClipSummary(clip) {
  if (!clip || typeof clip !== 'object') {
    return '';
  }
  const secs = Number.isFinite(clip.durationMs)
    ? `${(clip.durationMs / 1000).toFixed(1)} s`
    : 'Saved';
  const bytes = clip.data?.byteLength || 0;
  const kb = bytes > 0 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : '';
  return kb ? `${secs} · ${kb}` : secs;
}

function upsertClip(list, record) {
  const next = list.filter((c) => c && c.id !== record.id);
  next.push(record);
  return next;
}

/**
 * Resolves a v1 `voiceSlots` script prompt for everyday slots (`greeting`, `encourage`,
 * `goodbye`, and `cheer:0..2`). Supports `{ prompt }` objects, `cheer` arrays, and plain strings.
 */
export function resolveVoiceSlotScript(voiceSlots, slotKey, fallback = '') {
  if (!voiceSlots || typeof voiceSlots !== 'object') {
    return fallback;
  }
  const cheerMatch = typeof slotKey === 'string' ? slotKey.match(/^cheer:(\d+)$/) : null;
  if (cheerMatch) {
    const idx = Number(cheerMatch[1]);
    const entry = Array.isArray(voiceSlots.cheer) ? voiceSlots.cheer[idx] : null;
    if (entry && typeof entry === 'object' && typeof entry.prompt === 'string' && entry.prompt.trim()) {
      return entry.prompt.trim();
    }
    if (typeof entry === 'string' && entry.trim()) {
      return entry.trim();
    }
    return fallback;
  }
  const entry = voiceSlots[slotKey];
  if (entry && typeof entry === 'object' && typeof entry.prompt === 'string' && entry.prompt.trim()) {
    return entry.prompt.trim();
  }
  if (typeof entry === 'string' && entry.trim()) {
    return entry.trim();
  }
  return fallback;
}

/**
 * P6 — Parent Voice Studio.
 * Tabbed, tap-by-tap voice recording (NO sound splitter in Phase 1a).
 * Always releases microphone tracks immediately on stop, error, switch, or destroy().
 */
export function mountVoiceStudio(container, props = {}) {
  const {
    profile,
    games = [],
    selectedGameId: initialGameId = null,
    voiceClips: initialClips = [],
    storageNotice = '',
    assetBase = './',
    audio,
    onSaveClip,
    onDeleteClip,
    onReadyToPlay,
    onBack,
  } = props;

  const doc = container.ownerDocument;
  const gameList = Array.isArray(games) ? games : [];
  container.replaceChildren();

  let destroyed = false;
  let activeTab = 'everyday'; // 'everyday' | 'boss' | 'phonemes'
  let currentClips = Array.isArray(initialClips) ? initialClips.slice() : [];
  let selectedGameId =
    initialGameId && gameList.some((g) => getGameId(g) === initialGameId)
      ? initialGameId
      : gameList.length > 0
        ? getGameId(gameList[0])
        : null;

  let bannerError = '';
  const rowErrors = new Map();
  // Per-slot scope override toggle for Everyday lines ('child' | 'game')
  const everydayScopeChoice = new Map();
  let busyRowKey = null;
  let activeSession = null;
  let meterIntervalId = null;
  let cleanups = [];

  function runCleanups() {
    for (const off of cleanups) {
      off();
    }
    cleanups = [];
  }

  function clearMeterInterval() {
    if (meterIntervalId !== null) {
      clearInterval(meterIntervalId);
      meterIntervalId = null;
    }
  }

  function getSelectedGame() {
    if (!selectedGameId) {
      return null;
    }
    return gameList.find((g) => getGameId(g) === selectedGameId) || null;
  }

  function initEverydayScopeChoices() {
    everydayScopeChoice.clear();
    for (const slotKey of EVERYDAY_SLOTS) {
      const hasGameOverride =
        Boolean(selectedGameId) &&
        currentClips.some(
          (c) =>
            c &&
            c.scope === 'game' &&
            c.gameId === selectedGameId &&
            c.slotKey === slotKey,
        );
      everydayScopeChoice.set(slotKey, hasGameOverride ? 'game' : 'child');
    }
  }

  initEverydayScopeChoices();

  function stopActiveSession({ cancelSave = false } = {}) {
    clearMeterInterval();
    const session = activeSession;
    if (!session) {
      return Promise.resolve(true);
    }
    session.cancelled = cancelSave || session.cancelled;
    try {
      session.recorder.stop();
    } catch {
      // Recorder teardown errors are ignored safely.
    }
    return session.donePromise;
  }

  function updateMeterUi() {
    const session = activeSession;
    if (!session || destroyed) {
      return;
    }
    const elapsedMs = Math.min(MAX_CLIP_MS, Math.max(0, Date.now() - session.startedAtMs));
    const secText = `${(elapsedMs / 1000).toFixed(1)}s / ${(MAX_CLIP_MS / 1000).toFixed(1)}s`;
    const pct = Math.min(100, (elapsedMs / MAX_CLIP_MS) * 100);
    const timeEl = container.querySelector('[data-active-rec-time="true"]');
    const fillEl = container.querySelector('[data-active-rec-fill="true"]');
    if (timeEl) {
      setSafeText(timeEl, secText);
    }
    if (fillEl) {
      fillEl.style.width = `${pct}%`;
    }
  }

  async function startRecordingForRow({ rowKey, saveMeta }) {
    if (destroyed) {
      return;
    }
    bannerError = '';
    rowErrors.delete(rowKey);

    try {
      audio?.stop?.();
    } catch {
      // Ignore stop errors before recording.
    }

    if (activeSession) {
      const prevRowKey = activeSession.rowKey;
      await stopActiveSession({ cancelSave: false });
      if (destroyed) {
        return;
      }
      if (prevRowKey === rowKey) {
        render();
        return;
      }
    }

    let resolveDone;
    const donePromise = new Promise((resolve) => {
      resolveDone = resolve;
    });

    const session = {
      rowKey,
      saveMeta,
      startedAtMs: Date.now(),
      cancelled: false,
      saveOk: true,
      recorder: null,
      donePromise,
      finishDone() {
        clearMeterInterval();
        if (activeSession === session) {
          activeSession = null;
        }
        resolveDone(session.saveOk);
      },
    };

    const recorder = createVoiceRecorder({
      onStop: async ({ data, mimeType, durationMs }) => {
        const shouldSave = !session.cancelled && !destroyed;
        clearMeterInterval();
        if (activeSession === session) {
          activeSession = null;
        }
        if (!shouldSave) {
          session.finishDone();
          if (!destroyed) {
            render();
          }
          return;
        }

        const clipRecord = {
          id: voiceClipId({
            scope: saveMeta.scope,
            profileId: saveMeta.profileId,
            gameId: saveMeta.gameId,
            slotKey: saveMeta.slotKey,
          }),
          scope: saveMeta.scope,
          profileId: saveMeta.scope === 'child' ? saveMeta.profileId : null,
          gameId: saveMeta.scope === 'game' ? saveMeta.gameId : null,
          bossId: saveMeta.bossId || null,
          slotKey: saveMeta.slotKey,
          data,
          mimeType,
          durationMs,
          scriptHash: saveMeta.scriptHash || null,
          updatedAt: new Date().toISOString(),
        };

        busyRowKey = rowKey;
        render();
        try {
          if (typeof onSaveClip === 'function') {
            await onSaveClip(clipRecord);
          }
          currentClips = upsertClip(currentClips, clipRecord);
          rowErrors.delete(rowKey);
        } catch (err) {
          session.saveOk = false;
          const msg = err?.message || 'Could not save this recording on your device.';
          rowErrors.set(rowKey, msg);
          bannerError = msg;
        } finally {
          busyRowKey = null;
          session.finishDone();
          if (!destroyed) {
            render();
          }
        }
      },
      onError: (err) => {
        session.saveOk = false;
        session.finishDone();
        if (destroyed) {
          return;
        }
        const msg = err?.message || 'Could not record audio. Please try again.';
        rowErrors.set(rowKey, msg);
        bannerError = msg;
        render();
      },
    });

    session.recorder = recorder;
    activeSession = session;

    const started = await recorder.start();
    if (!started) {
      if (activeSession === session) {
        session.finishDone();
      }
      if (!destroyed) {
        render();
      }
      return;
    }

    if (destroyed || session.cancelled) {
      session.cancelled = true;
      recorder.stop();
      return;
    }

    session.startedAtMs = Date.now();
    render();
    clearMeterInterval();
    meterIntervalId = setInterval(updateMeterUi, 100);
    updateMeterUi();
  }

  async function handleDeleteClip(rowKey, clipId) {
    if (!clipId || destroyed || busyRowKey) {
      return;
    }
    rowErrors.delete(rowKey);
    bannerError = '';
    busyRowKey = rowKey;
    render();
    try {
      if (typeof onDeleteClip === 'function') {
        await onDeleteClip(clipId);
      }
      currentClips = currentClips.filter((c) => c && c.id !== clipId);
    } catch (err) {
      const msg = err?.message || 'Could not remove that recording right now.';
      rowErrors.set(rowKey, msg);
      bannerError = msg;
    } finally {
      busyRowKey = null;
      if (!destroyed) {
        render();
      }
    }
  }

  async function handlePlayClip({ rowKey, clip, fallbackText, phonemeKey }) {
    rowErrors.delete(rowKey);
    bannerError = '';
    try {
      audio?.unlock?.();
      if (clip && typeof audio?.playClipRecord === 'function') {
        const res = await audio.playClipRecord(clip);
        if (res && res.ok === false && !destroyed) {
          rowErrors.set(
            rowKey,
            res.message || 'This recording could not play on this device. Try re-recording it.',
          );
          render();
        }
        return;
      }
      if (phonemeKey) {
        await audio?.playPrompt?.(`[sound:${phonemeKey}]`);
        return;
      }
      if (fallbackText) {
        await audio?.playPrompt?.(fallbackText);
      }
    } catch {
      if (!destroyed) {
        rowErrors.set(rowKey, 'Could not play sound right now. Tap once and try again.');
        render();
      }
    }
  }

  function renderRecorderActions({
    rowKey,
    targetClip,
    playClip,
    fallbackText,
    phonemeKey = null,
    saveMeta,
    resetLabel = 'Use App Voice',
    canPlayWithoutClip = true,
  }) {
    const actions = createSafeEl(doc, 'div', { className: 'gc-voice-actions' });
    const isThisRecording = activeSession?.rowKey === rowKey;
    const isBusy = busyRowKey === rowKey;

    if (isThisRecording) {
      const recBar = createSafeEl(doc, 'span', {
        className: 'gc-voice-rec-bar',
        attrs: { role: 'status', 'aria-live': 'polite' },
      });
      recBar.append(
        createSafeEl(doc, 'span', {
          className: 'gc-rec-dot gc-rec-pulse',
          attrs: { 'aria-hidden': 'true' },
        }),
        createSafeEl(doc, 'span', {
          text: '0.0s / 12.0s',
          attrs: { 'data-active-rec-time': 'true' },
        }),
      );
      const meter = createSafeEl(doc, 'span', {
        className: 'gc-voice-meter',
        attrs: { 'aria-hidden': 'true' },
      });
      const fill = createSafeEl(doc, 'span', {
        className: 'gc-voice-meter-fill',
        attrs: { 'data-active-rec-fill': 'true' },
      });
      meter.append(fill);

      const stopBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-danger-btn',
        text: 'Stop',
        attrs: { type: 'button' },
      });
      const onStopClick = () => {
        stopActiveSession({ cancelSave: false });
      };
      stopBtn.addEventListener('click', onStopClick);
      cleanups.push(() => stopBtn.removeEventListener('click', onStopClick));

      actions.append(recBar, meter, stopBtn);
      return actions;
    }

    if (playClip || canPlayWithoutClip) {
      const playBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-secondary',
        text: 'Play',
        attrs: { type: 'button' },
      });
      playBtn.disabled = isBusy;
      const onPlayClick = () =>
        handlePlayClip({ rowKey, clip: playClip, fallbackText, phonemeKey });
      playBtn.addEventListener('click', onPlayClick);
      cleanups.push(() => playBtn.removeEventListener('click', onPlayClick));
      actions.append(playBtn);
    }

    const recBtn = createSafeEl(doc, 'button', {
      className: targetClip ? 'gc-btn gc-btn-secondary' : 'gc-btn gc-btn-primary',
      text: isBusy ? 'Saving…' : targetClip ? 'Re-record' : 'Record',
      attrs: { type: 'button' },
    });
    recBtn.disabled = isBusy;
    const onRecClick = () => startRecordingForRow({ rowKey, saveMeta });
    recBtn.addEventListener('click', onRecClick);
    cleanups.push(() => recBtn.removeEventListener('click', onRecClick));
    actions.append(recBtn);

    if (targetClip) {
      const resetBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-quiet',
        text: resetLabel,
        attrs: { type: 'button' },
      });
      resetBtn.disabled = isBusy;
      const onResetClick = () => handleDeleteClip(rowKey, targetClip.id);
      resetBtn.addEventListener('click', onResetClick);
      cleanups.push(() => resetBtn.removeEventListener('click', onResetClick));
      actions.append(resetBtn);
    }

    return actions;
  }

  function renderEverydaySection(sectionEl, gameRecord) {
    const json = getGameJson(gameRecord);
    const voiceSlots = json?.voiceSlots && typeof json.voiceSlots === 'object' ? json.voiceSlots : {};

    sectionEl.append(
      createSafeEl(doc, 'p', {
        className: 'gc-muted-copy',
        text: 'Everyday lines are saved once and reused across every game for your child. Turn on a special line for this game whenever you want a custom twist.',
      }),
    );

    for (const slotKey of EVERYDAY_SLOTS) {
      const metaInfo = EVERYDAY_META[slotKey] || { label: slotKey, defaultScript: '' };
      const rawScript = resolveVoiceSlotScript(voiceSlots, slotKey, metaInfo.defaultScript);
      const displayScript = resolveNickname(rawScript, profile?.nickname);

      const hasGame = Boolean(selectedGameId);
      const chosenScope = hasGame ? everydayScopeChoice.get(slotKey) || 'child' : 'child';

      const childClip =
        currentClips.find(
          (c) =>
            c &&
            c.scope === 'child' &&
            c.profileId === profile?.id &&
            c.slotKey === slotKey,
        ) || null;
      const gameClip = hasGame
        ? currentClips.find(
            (c) =>
              c &&
              c.scope === 'game' &&
              c.gameId === selectedGameId &&
              c.slotKey === slotKey,
          ) || null
        : null;

      const resolvedClip = resolveEverydayClip(currentClips, {
        profileId: profile?.id,
        gameId: selectedGameId,
        slotKey,
      });

      const targetClip = chosenScope === 'game' ? gameClip : childClip;
      const rowKey = `everyday:${chosenScope}:${slotKey}`;
      const isRecording = activeSession?.rowKey === rowKey;

      const row = createSafeEl(doc, 'div', {
        className: isRecording ? 'gc-voice-row is-recording' : 'gc-voice-row',
      });

      const meta = createSafeEl(doc, 'div', { className: 'gc-voice-meta' });
      const titleRow = createSafeEl(doc, 'div', { className: 'gc-row' });
      titleRow.append(createSafeEl(doc, 'strong', { text: metaInfo.label }));

      if (resolvedClip?.scope === 'game') {
        titleRow.append(
          createSafeEl(doc, 'span', {
            className: 'gc-badge gc-badge-approved',
            text: 'This game',
          }),
        );
      } else if (resolvedClip?.scope === 'child') {
        titleRow.append(
          createSafeEl(doc, 'span', {
            className: 'gc-badge gc-badge-voice',
            text: "Child's everyday",
          }),
        );
      } else {
        titleRow.append(
          createSafeEl(doc, 'span', {
            className: 'gc-badge gc-badge-voice',
            text: 'App voice',
          }),
        );
      }

      meta.append(
        titleRow,
        createSafeEl(doc, 'p', { className: 'gc-voice-script', text: `"${displayScript}"` }),
      );

      if (targetClip) {
        meta.append(
          createSafeEl(doc, 'span', {
            className: 'gc-muted-copy',
            text: `${chosenScope === 'game' ? 'Game override' : 'Everyday recording'}: ${formatClipSummary(targetClip)}`,
          }),
        );
      }

      if (hasGame) {
        const toggleWrap = createSafeEl(doc, 'div', { className: 'gc-voice-scope-toggle' });
        const childScopeBtn = createSafeEl(doc, 'button', {
          className:
            chosenScope === 'child' ? 'gc-voice-scope-btn is-active' : 'gc-voice-scope-btn',
          text: "Child's everyday line",
          attrs: {
            type: 'button',
            'aria-pressed': chosenScope === 'child' ? 'true' : 'false',
          },
        });
        const gameScopeBtn = createSafeEl(doc, 'button', {
          className:
            chosenScope === 'game' ? 'gc-voice-scope-btn is-active' : 'gc-voice-scope-btn',
          text: 'Special line for this game',
          attrs: {
            type: 'button',
            'aria-pressed': chosenScope === 'game' ? 'true' : 'false',
          },
        });
        const onPickChild = () => {
          everydayScopeChoice.set(slotKey, 'child');
          render();
        };
        const onPickGame = () => {
          everydayScopeChoice.set(slotKey, 'game');
          render();
        };
        childScopeBtn.addEventListener('click', onPickChild);
        gameScopeBtn.addEventListener('click', onPickGame);
        cleanups.push(
          () => childScopeBtn.removeEventListener('click', onPickChild),
          () => gameScopeBtn.removeEventListener('click', onPickGame),
        );
        toggleWrap.append(childScopeBtn, gameScopeBtn);
        meta.append(toggleWrap);
      }

      const errText = rowErrors.get(rowKey);
      if (errText) {
        meta.append(
          createSafeEl(doc, 'p', {
            className: 'gc-error-text',
            text: errText,
            attrs: { role: 'alert' },
          }),
        );
      }

      row.append(
        meta,
        renderRecorderActions({
          rowKey,
          targetClip,
          playClip: targetClip || resolvedClip,
          fallbackText: displayScript,
          saveMeta: {
            scope: chosenScope,
            profileId: profile?.id,
            gameId: chosenScope === 'game' ? selectedGameId : null,
            slotKey,
            scriptHash: null,
          },
          resetLabel: 'Use App Voice',
        }),
      );
      sectionEl.append(row);
    }
  }

  function renderBossSection(sectionEl, gameRecord) {
    const json = getGameJson(gameRecord);
    const boss = json?.phases?.[0]?.boss || null;

    if (!gameRecord || !boss) {
      const empty = createSafeEl(doc, 'div', { className: 'gc-card' });
      empty.append(
        createSafeEl(doc, 'h2', { className: 'gc-card-title', text: 'No boss lines yet' }),
        createSafeEl(doc, 'p', {
          className: 'gc-muted-copy',
          text: 'Create or pick a game with a Jungle Boss to record its intro, win, and gentle loss lines.',
        }),
      );
      sectionEl.append(empty);
      return;
    }

    const bossHeader = createSafeEl(doc, 'div', { className: 'gc-card gc-review-boss-row' });
    bossHeader.append(
      createSafeEl(doc, 'img', {
        className: 'gc-review-boss-img',
        attrs: {
          src: resolveAssetSrc('assets/worlds/jungle/boss-dino.svg', assetBase),
          alt: boss.name || 'Jungle boss',
        },
      }),
    );
    const bossCopy = createSafeEl(doc, 'div', { className: 'gc-review-boss-fields' });
    bossCopy.append(
      createSafeEl(doc, 'h2', {
        className: 'gc-card-title',
        text: boss.name || 'Jungle Boss',
      }),
      createSafeEl(doc, 'p', {
        className: 'gc-muted-copy',
        text: 'Record your silly boss voice! If you edit a line later in Review, we will flag it here so you can re-record.',
      }),
    );
    bossHeader.append(bossCopy);
    sectionEl.append(bossHeader);

    const bossLines = [
      {
        lineKind: 'intro',
        label: 'Boss Intro',
        line: boss.introLine || "Roar-hee-hee! Let's play, {name}!",
      },
      {
        lineKind: 'win',
        label: 'Plays when your child wins',
        line: boss.winLine || 'Hooray, {name}! You beat the boss!',
      },
      {
        lineKind: 'kindLoss',
        label: 'Kind Loss Line (3rd miss)',
        line: boss.kindLossLine || 'Tee-hee! Tap Try Again and get me next time, {name}!',
      },
    ];

    for (const def of bossLines) {
      const slotKey = `boss:${boss.id}:${def.lineKind}`;
      const rowKey = `boss:${slotKey}`;
      const resolved = resolveBossClip(currentClips, {
        gameId: selectedGameId,
        bossId: boss.id,
        lineKind: def.lineKind,
        currentScript: def.line,
      });
      const displayLine = resolveNickname(def.line, profile?.nickname);
      const isRecording = activeSession?.rowKey === rowKey;

      const row = createSafeEl(doc, 'div', {
        className: isRecording ? 'gc-voice-row is-recording' : 'gc-voice-row',
      });
      const meta = createSafeEl(doc, 'div', { className: 'gc-voice-meta' });
      const titleRow = createSafeEl(doc, 'div', { className: 'gc-row' });
      titleRow.append(createSafeEl(doc, 'strong', { text: def.label }));

      if (resolved.stale) {
        titleRow.append(
          createSafeEl(doc, 'span', {
            className: 'gc-badge gc-badge-review',
            text: 'Line changed — re-record',
          }),
        );
      } else if (resolved.clip) {
        titleRow.append(
          createSafeEl(doc, 'span', {
            className: 'gc-badge gc-badge-approved',
            text: 'This game',
          }),
        );
      } else {
        titleRow.append(
          createSafeEl(doc, 'span', {
            className: 'gc-badge gc-badge-voice',
            text: 'App voice',
          }),
        );
      }

      meta.append(
        titleRow,
        createSafeEl(doc, 'p', { className: 'gc-voice-script', text: `"${displayLine}"` }),
      );
      if (resolved.clip) {
        meta.append(
          createSafeEl(doc, 'span', {
            className: 'gc-muted-copy',
            text: formatClipSummary(resolved.clip),
          }),
        );
      }

      const errText = rowErrors.get(rowKey);
      if (errText) {
        meta.append(
          createSafeEl(doc, 'p', {
            className: 'gc-error-text',
            text: errText,
            attrs: { role: 'alert' },
          }),
        );
      }

      row.append(
        meta,
        renderRecorderActions({
          rowKey,
          targetClip: resolved.clip,
          playClip: resolved.clip,
          fallbackText: displayLine,
          saveMeta: {
            scope: 'game',
            gameId: selectedGameId,
            bossId: boss.id,
            slotKey,
            scriptHash: computeScriptHash(def.line),
          },
          resetLabel: 'Use App Voice',
        }),
      );
      sectionEl.append(row);
    }
  }

  function buildPhonemeRow(key, { inGame = false } = {}) {
    const slotKey = `phoneme:${key}`;
    const rowKey = `phoneme:${inGame ? 'game' : 'all'}:${key}`;
    const resolved = resolvePhonemeClip(currentClips, key);
    const familyClip = resolved.source === 'family' ? resolved.clip : null;
    const isRecording = activeSession?.rowKey === rowKey;

    let cls = 'gc-voice-row';
    if (isRecording) {
      cls += ' is-recording';
    } else if (inGame) {
      cls += ' is-in-game';
    }

    const row = createSafeEl(doc, 'div', { className: cls });
    const meta = createSafeEl(doc, 'div', { className: 'gc-voice-meta' });
    const titleRow = createSafeEl(doc, 'div', { className: 'gc-row' });
    titleRow.append(
      createSafeEl(doc, 'span', {
        className: 'gc-voice-phoneme-key',
        text: `/${key}/`,
      }),
      createSafeEl(doc, 'span', {
        className: familyClip ? 'gc-badge gc-badge-approved' : 'gc-badge gc-badge-voice',
        text: familyClip ? 'Your voice' : 'App sound',
      }),
    );
    if (inGame) {
      titleRow.append(
        createSafeEl(doc, 'span', {
          className: 'gc-badge gc-badge-voice',
          text: 'In this game',
        }),
      );
    }

    meta.append(
      titleRow,
      createSafeEl(doc, 'p', {
        className: 'gc-voice-tip',
        text: getPhonemeTip(key),
      }),
    );

    if (familyClip) {
      meta.append(
        createSafeEl(doc, 'span', {
          className: 'gc-muted-copy',
          text: formatClipSummary(familyClip),
        }),
      );
    }

    const errText = rowErrors.get(rowKey);
    if (errText) {
      meta.append(
        createSafeEl(doc, 'p', {
          className: 'gc-error-text',
          text: errText,
          attrs: { role: 'alert' },
        }),
      );
    }

    row.append(
      meta,
      renderRecorderActions({
        rowKey,
        targetClip: familyClip,
        playClip: familyClip,
        phonemeKey: key,
        saveMeta: {
          scope: 'family',
          slotKey,
          scriptHash: null,
        },
        resetLabel: 'Use App Sound',
      }),
    );
    return row;
  }

  function renderPhonemesSection(sectionEl, gameRecord) {
    sectionEl.append(
      createSafeEl(doc, 'p', {
        className: 'gc-muted-copy',
        text: 'Record crisp single letter sounds one by one — saved once for your whole family. Any letter you skip automatically plays the built-in app sound.',
      }),
    );

    const gameTokens = gameRecord ? extractGamePhonemes(gameRecord) : [];
    const gameTokenSet = new Set(gameTokens);

    if (gameTokens.length > 0) {
      sectionEl.append(
        createSafeEl(doc, 'h2', {
          className: 'gc-voice-subsection-title',
          text: 'Sounds in this game',
        }),
      );
      for (const key of gameTokens) {
        sectionEl.append(buildPhonemeRow(key, { inGame: true }));
      }
    }

    sectionEl.append(
      createSafeEl(doc, 'h2', {
        className: 'gc-voice-subsection-title',
        text: 'All 26 letters (a–z)',
      }),
    );
    for (const letter of ALPHABET) {
      if (gameTokenSet.has(letter)) {
        continue;
      }
      sectionEl.append(buildPhonemeRow(letter, { inGame: false }));
    }
  }

  function render() {
    if (destroyed) {
      return;
    }
    runCleanups();
    container.replaceChildren();

    const shell = createSafeEl(doc, 'div', { className: 'gc-parent-shell' });
    const inner = createSafeEl(doc, 'div', { className: 'gc-parent-inner' });

    // Header
    const header = createSafeEl(doc, 'header', { className: 'gc-parent-header' });
    const copy = createSafeEl(doc, 'div');
    copy.append(
      createSafeEl(doc, 'h1', { className: 'gc-parent-title', text: 'Voice Studio' }),
      createSafeEl(doc, 'p', {
        className: 'gc-parent-sub',
        text: 'Record a few quick lines — every unrecorded slot uses the app voice.',
      }),
    );

    const headerActions = createSafeEl(doc, 'div', { className: 'gc-parent-actions' });
    const backBtn = createSafeEl(doc, 'button', {
      className: 'gc-btn gc-btn-secondary',
      text: 'Back to Studio',
      attrs: { type: 'button' },
    });
    const onBackClick = async () => {
      await stopActiveSession({ cancelSave: true });
      try {
        audio?.stop?.();
      } catch {
        // Ignore stop errors.
      }
      onBack?.();
    };
    backBtn.addEventListener('click', onBackClick);
    cleanups.push(() => backBtn.removeEventListener('click', onBackClick));

    const readyBtn = createSafeEl(doc, 'button', {
      className: 'gc-btn gc-btn-primary',
      text: 'Ready to Play!',
      attrs: { type: 'button' },
    });
    const onReadyClick = async () => {
      const savedOk = await stopActiveSession({ cancelSave: false });
      if (!savedOk || destroyed) {
        return;
      }
      try {
        audio?.stop?.();
      } catch {
        // Ignore stop errors.
      }
      onReadyToPlay?.(getSelectedGame());
    };
    readyBtn.addEventListener('click', onReadyClick);
    cleanups.push(() => readyBtn.removeEventListener('click', onReadyClick));

    headerActions.append(backBtn, readyBtn);
    header.append(copy, headerActions);
    inner.append(header);

    // Celebratory banner
    inner.append(
      createSafeEl(doc, 'div', {
        className: 'gc-voice-celebrate',
        text: 'Your voice is the part your child will notice most!',
      }),
    );

    if (typeof storageNotice === 'string' && storageNotice.trim()) {
      inner.append(
        createSafeEl(doc, 'div', {
          className: 'gc-notice-banner',
          text: storageNotice.trim(),
          attrs: { role: 'status' },
        }),
      );
    }

    if (bannerError) {
      inner.append(
        createSafeEl(doc, 'div', {
          className: 'gc-checker-errors',
          text: bannerError,
          attrs: { role: 'alert' },
        }),
      );
    }

    // Optional game selector when > 1 game exists
    if (gameList.length > 1) {
      const pickerCard = createSafeEl(doc, 'div', { className: 'gc-card-soft gc-field' });
      const selectId = 'gc-voice-game-select';
      pickerCard.append(
        createSafeEl(doc, 'label', {
          className: 'gc-label',
          text: 'Selected game (for game overrides, boss lines & sounds in this game)',
          attrs: { for: selectId },
        }),
      );
      const selectEl = createSafeEl(doc, 'select', {
        className: 'gc-select',
        attrs: { id: selectId },
      });
      for (const g of gameList) {
        const gid = getGameId(g);
        const opt = createSafeEl(doc, 'option', {
          text: getGameTitle(g),
          attrs: { value: gid },
        });
        if (gid === selectedGameId) {
          opt.selected = true;
        }
        selectEl.append(opt);
      }
      const onGameChange = async () => {
        await stopActiveSession({ cancelSave: false });
        selectedGameId = selectEl.value || null;
        initEverydayScopeChoices();
        render();
      };
      selectEl.addEventListener('change', onGameChange);
      cleanups.push(() => selectEl.removeEventListener('change', onGameChange));
      pickerCard.append(selectEl);
      inner.append(pickerCard);
    }

    // 3 Section Tabs
    const tabs = createSafeEl(doc, 'nav', {
      className: 'gc-voice-tabs',
      attrs: { role: 'tablist', 'aria-label': 'Voice Studio sections' },
    });
    const tabDefs = [
      ['everyday', "Child's Everyday Lines"],
      ['boss', "This Game's Boss"],
      ['phonemes', 'Family Letter Sounds (a–z)'],
    ];
    for (const [key, label] of tabDefs) {
      const isSelected = activeTab === key;
      const tabBtn = createSafeEl(doc, 'button', {
        className: isSelected ? 'gc-voice-tab-btn is-active' : 'gc-voice-tab-btn',
        text: label,
        attrs: {
          type: 'button',
          role: 'tab',
          'aria-selected': isSelected ? 'true' : 'false',
        },
      });
      const onTab = async () => {
        if (activeTab === key) {
          return;
        }
        await stopActiveSession({ cancelSave: false });
        activeTab = key;
        render();
      };
      tabBtn.addEventListener('click', onTab);
      cleanups.push(() => tabBtn.removeEventListener('click', onTab));
      tabs.append(tabBtn);
    }
    inner.append(tabs);

    const sectionEl = createSafeEl(doc, 'section', {
      className: 'gc-voice-section',
      attrs: { role: 'tabpanel' },
    });
    const selectedGame = getSelectedGame();
    if (activeTab === 'everyday') {
      renderEverydaySection(sectionEl, selectedGame);
    } else if (activeTab === 'boss') {
      renderBossSection(sectionEl, selectedGame);
    } else {
      renderPhonemesSection(sectionEl, selectedGame);
    }

    inner.append(sectionEl);
    shell.append(inner);
    container.append(shell);
  }

  render();

  return {
    destroy() {
      destroyed = true;
      clearMeterInterval();
      if (activeSession) {
        activeSession.cancelled = true;
        try {
          activeSession.recorder.stop();
        } catch {
          // Ignore recorder teardown failures.
        }
        activeSession = null;
      }
      try {
        audio?.stop?.();
      } catch {
        // Ignore audio stop failures.
      }
      runCleanups();
      container.replaceChildren();
    },
  };
}
