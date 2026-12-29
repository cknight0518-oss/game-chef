import { CAPABILITIES } from '../../capabilities.js';
import { verifyAudioDecodable } from '../../audio/player.js';
import { markBackupClean, markBackupDirty } from '../../db.js';
import {
  applyImport,
  buildFullBackupExport,
  buildSingleGameExport,
  estimateBackupSizeBytes,
  isLargeExport,
  prepareImport,
} from '../../engine/backup.js';
import { checkGame } from '../../engine/checker.js';
import { hashSecret, isValidPinFormat, verifyPin } from '../../engine/pin.js';
import {
  BONUS_MINUTES,
  DEFAULT_DAILY_LIMIT_MINUTES,
  createTimerState,
  getLocalDateKey,
  getRemainingSeconds,
  grantBonusMinutes,
} from '../../engine/timer.js';
import { createSafeEl, setSafeText } from '../safe-text.js';
import { resolveVisual } from '../visuals.js';
import { resolveAssetSrc } from '../child/shared.js';

const AVATAR_KEYS = Object.freeze([
  'dino',
  'trex',
  'triceratops',
  'cat',
  'dog',
  'fox',
  'pig',
  'sun',
]);

const AGE_BANDS = Object.freeze(['3–4', '4–5', '5–6', '6+']);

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

function clampDailyLimit(rawValue) {
  const num = Number.parseInt(String(rawValue ?? '').trim(), 10);
  if (!Number.isFinite(num)) {
    return DEFAULT_DAILY_LIMIT_MINUTES;
  }
  return Math.max(5, Math.min(120, num));
}

function formatBytes(bytes) {
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  if (safe < 1024) {
    return `${safe} B`;
  }
  if (safe < 1024 * 1024) {
    return `${Math.max(1, Math.round(safe / 1024))} KB`;
  }
  return `${(safe / (1024 * 1024)).toFixed(1)} MB`;
}

function formatRemainingText(seconds) {
  const safe = Math.max(0, Math.round(Number(seconds) || 0));
  if (safe === 0) {
    return '0 min left today';
  }
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) {
    return `${secs} sec left today`;
  }
  return `${mins} min ${secs} sec left today`;
}

function formatBackupDate(iso) {
  if (typeof iso !== 'string' || !iso.trim()) {
    return 'No backup saved yet';
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return 'No backup saved yet';
  }
  return d.toLocaleString();
}

function getGameId(gameRecord) {
  return gameRecord?.id || gameRecord?.gameJson?.id || '';
}

function getGameTitle(gameRecord) {
  return gameRecord?.gameJson?.title || gameRecord?.title || getGameId(gameRecord) || 'Untitled Game';
}

function isClipForGame(clip, gameId) {
  return Boolean(
    clip &&
    typeof clip === 'object' &&
    gameId &&
    clip.gameId === gameId &&
    (clip.scope === undefined || clip.scope === 'game'),
  );
}

function parseScrubWords(text) {
  const parts = String(text ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return Array.from(new Set(parts));
}

function slugifyFilenamePart(value) {
  return (
    String(value || 'game')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'game'
  );
}

/**
 * P10 — Settings, Daily Time Limit, PIN & Recovery, Storage Protection, and .json Backups.
 */
export function mountSettings(container, props = {}) {
  const {
    profile,
    settings,
    games = [],
    voiceClips = [],
    progress = [],
    playSessions = [],
    timerState: initialTimerState,
    storageInfo = { supported: false, persisted: false },
    catalog = {},
    initialSection = null,
    backupAdapter,
    audio,
    onUpdateTimer,
    onSaveProfile,
    onSaveSettings,
    onGameImported,
    onBackupRestored,
    onClearAllData,
    onBack,
  } = props;

  const doc = container.ownerDocument;
  const catalogItems = normalizeCatalogItems(catalog);
  container.replaceChildren();

  let destroyed = false;
  let currentProfile = profile ? { ...profile } : null;
  let currentSettings = settings ? { ...settings } : {};
  let currentGames = Array.isArray(games) ? games.slice() : [];
  let currentClips = Array.isArray(voiceClips) ? voiceClips.slice() : [];
  let currentProgress = Array.isArray(progress) ? progress.slice() : [];
  let currentSessions = Array.isArray(playSessions) ? playSessions.slice() : [];
  let currentTimer = initialTimerState
    ? createTimerState(initialTimerState)
    : createTimerState({
        dailyLimitMinutes: currentProfile?.dailyLimitMinutes ?? DEFAULT_DAILY_LIMIT_MINUTES,
      });

  // Form / UI state
  let profileDraft = {
    nickname: currentProfile?.nickname || '',
    roughAgeBand: currentProfile?.roughAgeBand || '4–5',
    avatarKey: currentProfile?.avatarKey || AVATAR_KEYS[0],
    scrubWordsText: Array.isArray(currentProfile?.scrubWords)
      ? currentProfile.scrubWords.join(', ')
      : '',
  };
  let limitDraft = currentProfile?.dailyLimitMinutes ?? currentTimer.dailyLimitMinutes ?? DEFAULT_DAILY_LIMIT_MINUTES;

  let fullIncludeVoices = true;
  let singleIncludeVoices = false;
  let selectedShareGameId = currentGames.length > 0 ? getGameId(currentGames[0]) : '';

  let importMode = 'single-game'; // 'single-game' | 'full-backup'
  let confirmOwnBackup = false;
  let pendingImportText = '';
  let pendingImportPrepared = null;
  let pendingOverwriteGameId = null;
  let pendingFullRestore = false;
  let importErrors = [];
  let importNotice = '';
  let importBusy = false;

  let clearConfirmOpen = false;
  let clearTypedText = '';

  const pendingRevokeTimers = new Set();
  const activeObjectUrls = new Set();
  let cleanups = [];

  function runCleanups() {
    for (const off of cleanups) {
      off();
    }
    cleanups = [];
  }

  function register(target, eventName, handler) {
    target.addEventListener(eventName, handler);
    cleanups.push(() => target.removeEventListener(eventName, handler));
  }

  function triggerJsonDownload(payloadObj, filename) {
    const jsonText = JSON.stringify(payloadObj, null, 2);
    const blob = new Blob([jsonText], { type: 'application/json' });
    const win = doc.defaultView || globalThis;
    const UrlApi = win.URL || globalThis.URL;
    const url = UrlApi.createObjectURL(blob);
    activeObjectUrls.add(url);

    const a = createSafeEl(doc, 'a', {
      attrs: { href: url, download: filename, hidden: '' },
    });
    doc.body.append(a);
    a.click();
    a.remove();

    const tid = setTimeout(() => {
      pendingRevokeTimers.delete(tid);
      if (activeObjectUrls.has(url)) {
        activeObjectUrls.delete(url);
        try {
          UrlApi.revokeObjectURL(url);
        } catch {
          // Ignore revoke errors.
        }
      }
    }, 1000);
    pendingRevokeTimers.add(tid);
  }

  function buildImportValidator() {
    return (gameJson) => checkGame(gameJson, { capabilities: CAPABILITIES, catalog });
  }

  function buildAudioDecoder() {
    const ctx = audio?.unlock?.() || null;
    if (!ctx || typeof ctx.decodeAudioData !== 'function') {
      return undefined;
    }
    return (ab) => verifyAudioDecodable(ctx, ab);
  }

  function showInlineMessage(el, text, isError = false) {
    setSafeText(el, text);
    el.className = isError ? 'gc-error-text' : 'gc-muted-copy';
    if (text) {
      el.removeAttribute('hidden');
    } else {
      el.setAttribute('hidden', '');
    }
  }

  function buildSizeBlock(bytes) {
    const wrap = createSafeEl(doc, 'div', { className: 'gc-settings-section' });
    wrap.append(
      createSafeEl(doc, 'span', {
        className: 'gc-muted-copy',
        text: `Estimated file size: ~${formatBytes(bytes)}`,
      }),
    );
    if (isLargeExport(bytes)) {
      wrap.append(
        createSafeEl(doc, 'div', {
          className: 'gc-inline-warn',
          text: 'Heads up: this export is larger than 5 MB, so it may be slow to send. You can turn off voice recordings for a much smaller file.',
          attrs: { role: 'status' },
        }),
      );
    }
    return wrap;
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
      createSafeEl(doc, 'h1', { className: 'gc-parent-title', text: 'Settings & Backups' }),
      createSafeEl(doc, 'p', {
        className: 'gc-parent-sub',
        text: 'Daily play time, profile, PIN recovery, storage safety, and .json backups.',
      }),
    );
    const backBtn = createSafeEl(doc, 'button', {
      className: 'gc-btn gc-btn-secondary',
      text: '← Parent Studio',
      attrs: { type: 'button' },
    });
    register(backBtn, 'click', () => onBack?.());
    header.append(copy, backBtn);
    inner.append(header);

    // 1. Today's Play Time
    const timerCard = createSafeEl(doc, 'section', { className: 'gc-card' });
    timerCard.append(
      createSafeEl(doc, 'h2', { className: 'gc-card-title', text: "Today's Play Time" }),
    );
    const remRow = createSafeEl(doc, 'div', { className: 'gc-settings-kv' });
    const remTextEl = createSafeEl(doc, 'strong', {
      text: formatRemainingText(getRemainingSeconds(currentTimer)),
    });
    const bonusBtn = createSafeEl(doc, 'button', {
      className: 'gc-btn gc-btn-sun',
      text: `+${BONUS_MINUTES} minutes`,
      attrs: { type: 'button' },
    });
    const timerMsg = createSafeEl(doc, 'p', {
      className: 'gc-muted-copy',
      attrs: { role: 'status', hidden: '' },
    });
    register(bonusBtn, 'click', async () => {
      bonusBtn.disabled = true;
      try {
        const next = grantBonusMinutes(currentTimer, BONUS_MINUTES);
        await onUpdateTimer?.(next);
        currentTimer = next;
        setSafeText(remTextEl, formatRemainingText(getRemainingSeconds(currentTimer)));
        showInlineMessage(timerMsg, `Added ${BONUS_MINUTES} minutes for today.`);
      } catch (err) {
        showInlineMessage(timerMsg, err?.message || 'Could not add time right now.', true);
      } finally {
        if (!destroyed) {
          bonusBtn.disabled = false;
        }
      }
    });
    remRow.append(remTextEl, bonusBtn);
    timerCard.append(remRow);

    const limitForm = createSafeEl(doc, 'form', {
      className: 'gc-settings-section',
      attrs: { novalidate: '' },
    });
    const limitField = createSafeEl(doc, 'div', { className: 'gc-field' });
    limitField.append(
      createSafeEl(doc, 'label', {
        className: 'gc-label',
        text: 'Default Daily Limit (minutes, 5–120)',
        attrs: { for: 'gc-settings-limit' },
      }),
    );
    const limitInput = createSafeEl(doc, 'input', {
      className: 'gc-input',
      attrs: {
        id: 'gc-settings-limit',
        type: 'number',
        inputmode: 'numeric',
        min: '5',
        max: '120',
        step: '1',
      },
    });
    limitInput.value = String(limitDraft);
    register(limitInput, 'input', () => {
      limitDraft = limitInput.value;
    });
    limitField.append(
      limitInput,
      createSafeEl(doc, 'span', {
        className: 'gc-muted-copy',
        text: 'Counts active play only (lesson, practice, and boss) and pauses when idle or in Parent Studio.',
      }),
    );
    const saveLimitBtn = createSafeEl(doc, 'button', {
      className: 'gc-btn gc-btn-secondary',
      text: 'Save Daily Limit',
      attrs: { type: 'submit' },
    });
    register(limitForm, 'submit', async (ev) => {
      ev.preventDefault();
      const clamped = clampDailyLimit(limitInput.value);
      limitDraft = clamped;
      limitInput.value = String(clamped);
      saveLimitBtn.disabled = true;
      try {
        const nextProfile = {
          ...(currentProfile || {}),
          dailyLimitMinutes: clamped,
        };
        const nextTimer = createTimerState({
          ...currentTimer,
          dailyLimitMinutes: clamped,
        });
        await onSaveProfile?.(nextProfile);
        await onUpdateTimer?.(nextTimer);
        currentProfile = nextProfile;
        currentTimer = nextTimer;
        setSafeText(remTextEl, formatRemainingText(getRemainingSeconds(currentTimer)));
        showInlineMessage(timerMsg, `Daily limit saved: ${clamped} minutes.`);
      } catch (err) {
        showInlineMessage(timerMsg, err?.message || 'Could not save daily limit.', true);
      } finally {
        if (!destroyed) {
          saveLimitBtn.disabled = false;
        }
      }
    });
    limitForm.append(limitField, saveLimitBtn, timerMsg);
    timerCard.append(limitForm);
    inner.append(timerCard);

    // 2. Child Profile (single child in Phase 1a)
    const profileCard = createSafeEl(doc, 'section', { className: 'gc-card' });
    profileCard.append(
      createSafeEl(doc, 'h2', { className: 'gc-card-title', text: 'Child Profile' }),
    );
    const profileForm = createSafeEl(doc, 'form', {
      className: 'gc-settings-section',
      attrs: { novalidate: '' },
    });

    const nickField = createSafeEl(doc, 'div', { className: 'gc-field' });
    nickField.append(
      createSafeEl(doc, 'label', {
        className: 'gc-label',
        text: 'Local nickname',
        attrs: { for: 'gc-settings-nickname' },
      }),
    );
    const nickInput = createSafeEl(doc, 'input', {
      className: 'gc-input',
      attrs: {
        id: 'gc-settings-nickname',
        type: 'text',
        maxlength: '32',
        autocomplete: 'off',
      },
    });
    nickInput.value = profileDraft.nickname;
    register(nickInput, 'input', () => {
      profileDraft.nickname = nickInput.value;
    });
    nickField.append(nickInput);

    const ageField = createSafeEl(doc, 'div', { className: 'gc-field' });
    ageField.append(
      createSafeEl(doc, 'label', {
        className: 'gc-label',
        text: 'Rough age band',
        attrs: { for: 'gc-settings-age' },
      }),
    );
    const ageSelect = createSafeEl(doc, 'select', {
      className: 'gc-select',
      attrs: { id: 'gc-settings-age' },
    });
    for (const band of AGE_BANDS) {
      const opt = createSafeEl(doc, 'option', { text: band, attrs: { value: band } });
      if (band === profileDraft.roughAgeBand) {
        opt.selected = true;
      }
      ageSelect.append(opt);
    }
    register(ageSelect, 'change', () => {
      profileDraft.roughAgeBand = ageSelect.value;
    });
    ageField.append(ageSelect);

    const avatarField = createSafeEl(doc, 'div', { className: 'gc-field' });
    avatarField.append(
      createSafeEl(doc, 'span', { className: 'gc-label', text: 'Buddy avatar' }),
    );
    const avatarGrid = createSafeEl(doc, 'div', {
      className: 'gc-avatar-grid',
      attrs: { role: 'radiogroup', 'aria-label': 'Choose buddy avatar' },
    });
    const avatarButtons = [];
    for (const key of AVATAR_KEYS) {
      const entry = catalogItems[key];
      const label = entry?.label || key.charAt(0).toUpperCase() + key.slice(1);
      const visual = resolveVisual({ artKey: key }, catalogItems);
      const tile = createSafeEl(doc, 'button', {
        className: key === profileDraft.avatarKey ? 'gc-avatar-tile is-selected' : 'gc-avatar-tile',
        attrs: {
          type: 'button',
          role: 'radio',
          'aria-checked': key === profileDraft.avatarKey ? 'true' : 'false',
        },
      });
      if (visual.kind === 'image') {
        tile.append(
          createSafeEl(doc, 'img', {
            attrs: { src: resolveAssetSrc(visual.src, assetBaseOrDefault(props)), alt: '' },
          }),
        );
      } else if (visual.kind === 'emoji') {
        tile.append(
          createSafeEl(doc, 'span', { text: visual.emoji, attrs: { 'aria-hidden': 'true' } }),
        );
      }
      tile.append(createSafeEl(doc, 'span', { text: label }));
      register(tile, 'click', () => {
        profileDraft.avatarKey = key;
        for (const item of avatarButtons) {
          const active = item.key === key;
          item.el.classList.toggle('is-selected', active);
          item.el.setAttribute('aria-checked', active ? 'true' : 'false');
        }
      });
      avatarButtons.push({ key, el: tile });
      avatarGrid.append(tile);
    }
    avatarField.append(avatarGrid);

    const scrubField = createSafeEl(doc, 'div', { className: 'gc-field' });
    scrubField.append(
      createSafeEl(doc, 'label', {
        className: 'gc-label',
        text: 'Extra privacy scrub words (comma-separated, optional)',
        attrs: { for: 'gc-settings-scrub' },
      }),
    );
    const scrubInput = createSafeEl(doc, 'input', {
      className: 'gc-input',
      attrs: {
        id: 'gc-settings-scrub',
        type: 'text',
        placeholder: 'e.g. preschool name, sibling nickname',
      },
    });
    scrubInput.value = profileDraft.scrubWordsText;
    register(scrubInput, 'input', () => {
      profileDraft.scrubWordsText = scrubInput.value;
    });
    scrubField.append(
      scrubInput,
      createSafeEl(doc, 'span', {
        className: 'gc-muted-copy',
        text: 'Stays on this device so future AI chat helpers can scrub these words automatically.',
      }),
    );

    const profileMsg = createSafeEl(doc, 'p', {
      className: 'gc-muted-copy',
      attrs: { role: 'status', hidden: '' },
    });
    const saveProfileBtn = createSafeEl(doc, 'button', {
      className: 'gc-btn gc-btn-primary',
      text: 'Save Profile',
      attrs: { type: 'submit' },
    });
    register(profileForm, 'submit', async (ev) => {
      ev.preventDefault();
      const trimmed = profileDraft.nickname.trim();
      if (!trimmed) {
        showInlineMessage(profileMsg, 'Please enter a local nickname.', true);
        return;
      }
      saveProfileBtn.disabled = true;
      try {
        const nextDailyLimit = clampDailyLimit(limitDraft);
        const nextProfile = {
          ...(currentProfile || {}),
          nickname: trimmed,
          roughAgeBand: profileDraft.roughAgeBand,
          avatarKey: profileDraft.avatarKey,
          scrubWords: parseScrubWords(profileDraft.scrubWordsText),
          dailyLimitMinutes: nextDailyLimit,
        };
        await onSaveProfile?.(nextProfile);
        currentProfile = nextProfile;
        limitDraft = nextDailyLimit;
        limitInput.value = String(nextDailyLimit);
        currentTimer = createTimerState({
          ...currentTimer,
          dailyLimitMinutes: nextDailyLimit,
        });
        setSafeText(remTextEl, formatRemainingText(getRemainingSeconds(currentTimer)));
        profileDraft.nickname = trimmed;
        profileDraft.scrubWordsText = nextProfile.scrubWords.join(', ');
        showInlineMessage(profileMsg, 'Child profile saved.');
      } catch (err) {
        showInlineMessage(profileMsg, err?.message || 'Could not save child profile.', true);
      } finally {
        if (!destroyed) {
          saveProfileBtn.disabled = false;
        }
      }
    });
    profileForm.append(nickField, ageField, avatarField, scrubField, profileMsg, saveProfileBtn);
    profileCard.append(profileForm);
    inner.append(profileCard);

    // 3. Parent PIN & Recovery
    const pinCard = createSafeEl(doc, 'section', { className: 'gc-card' });
    pinCard.append(
      createSafeEl(doc, 'h2', {
        className: 'gc-card-title',
        text: 'Parent PIN & Forgot PIN Recovery',
      }),
    );

    const pinForm = createSafeEl(doc, 'form', {
      className: 'gc-settings-section',
      attrs: { novalidate: '' },
    });
    const curPinInput = createSafeEl(doc, 'input', {
      className: 'gc-input',
      attrs: {
        id: 'gc-pin-current',
        type: 'password',
        inputmode: 'numeric',
        maxlength: '4',
        autocomplete: 'off',
      },
    });
    const newPinInput = createSafeEl(doc, 'input', {
      className: 'gc-input',
      attrs: {
        id: 'gc-pin-new',
        type: 'password',
        inputmode: 'numeric',
        maxlength: '4',
        autocomplete: 'off',
      },
    });
    const confPinInput = createSafeEl(doc, 'input', {
      className: 'gc-input',
      attrs: {
        id: 'gc-pin-confirm',
        type: 'password',
        inputmode: 'numeric',
        maxlength: '4',
        autocomplete: 'off',
      },
    });
    for (const el of [curPinInput, newPinInput, confPinInput]) {
      register(el, 'input', () => {
        const cleaned = el.value.replace(/\D/g, '').slice(0, 4);
        if (el.value !== cleaned) {
          el.value = cleaned;
        }
      });
    }

    const pinMsg = createSafeEl(doc, 'p', {
      className: 'gc-muted-copy',
      attrs: { role: 'status', hidden: '' },
    });
    const savePinBtn = createSafeEl(doc, 'button', {
      className: 'gc-btn gc-btn-secondary',
      text: 'Change 4-Digit PIN',
      attrs: { type: 'submit' },
    });
    register(pinForm, 'submit', async (ev) => {
      ev.preventDefault();
      const cur = curPinInput.value;
      const next = newPinInput.value;
      const conf = confPinInput.value;
      if (!isValidPinFormat(next)) {
        showInlineMessage(pinMsg, 'Enter a new 4-digit PIN using numbers 0–9.', true);
        return;
      }
      if (next !== conf) {
        showInlineMessage(pinMsg, 'New PIN entries do not match.', true);
        return;
      }
      savePinBtn.disabled = true;
      try {
        const ok = await verifyPin(cur, currentSettings?.pinHash);
        if (!ok) {
          showInlineMessage(pinMsg, "Current PIN didn't match.", true);
          return;
        }
        const pinHash = await hashSecret(next);
        const nextSettings = { ...currentSettings, pinHash };
        await onSaveSettings?.(nextSettings);
        currentSettings = nextSettings;
        curPinInput.value = '';
        newPinInput.value = '';
        confPinInput.value = '';
        showInlineMessage(pinMsg, 'Parent PIN updated.');
      } catch (err) {
        showInlineMessage(pinMsg, err?.message || 'Could not update PIN.', true);
      } finally {
        if (!destroyed) {
          savePinBtn.disabled = false;
        }
      }
    });

    pinForm.append(
      wrapField(doc, 'gc-pin-current', 'Current 4-digit PIN', curPinInput),
      wrapField(doc, 'gc-pin-new', 'New 4-digit PIN', newPinInput),
      wrapField(doc, 'gc-pin-confirm', 'Confirm new PIN', confPinInput),
      pinMsg,
      savePinBtn,
    );

    const recForm = createSafeEl(doc, 'form', {
      className: 'gc-card-soft gc-settings-section',
      attrs: { novalidate: '' },
    });
    recForm.append(
      createSafeEl(doc, 'strong', { text: 'Optional recovery question' }),
      createSafeEl(doc, 'p', {
        className: 'gc-muted-copy',
        text: 'Used alongside the grown-up math check if you forget your PIN. Leave both blank to clear.',
      }),
    );
    const recQInput = createSafeEl(doc, 'input', {
      className: 'gc-input',
      attrs: {
        id: 'gc-rec-q',
        type: 'text',
        maxlength: '120',
        placeholder: 'e.g. First pet name?',
      },
    });
    recQInput.value = currentSettings?.recoveryQuestion || '';
    const recAInput = createSafeEl(doc, 'input', {
      className: 'gc-input',
      attrs: {
        id: 'gc-rec-a',
        type: 'text',
        maxlength: '120',
        autocomplete: 'off',
        placeholder: currentSettings?.recoveryAnswerHash ? 'Type a new answer to replace' : 'Your answer',
      },
    });
    const recMsg = createSafeEl(doc, 'p', {
      className: 'gc-muted-copy',
      attrs: { role: 'status', hidden: '' },
    });
    const saveRecBtn = createSafeEl(doc, 'button', {
      className: 'gc-btn gc-btn-secondary',
      text: 'Save Recovery Question',
      attrs: { type: 'submit' },
    });
    register(recForm, 'submit', async (ev) => {
      ev.preventDefault();
      const q = recQInput.value.trim();
      const a = recAInput.value.trim();
      if ((q && !a) || (!q && a)) {
        showInlineMessage(
          recMsg,
          'Fill in both question and answer, or leave both blank to remove.',
          true,
        );
        return;
      }
      saveRecBtn.disabled = true;
      try {
        const recoveryAnswerHash = q && a ? await hashSecret(a) : null;
        const nextSettings = {
          ...currentSettings,
          recoveryQuestion: q,
          recoveryAnswerHash,
        };
        await onSaveSettings?.(nextSettings);
        currentSettings = nextSettings;
        recAInput.value = '';
        showInlineMessage(
          recMsg,
          q ? 'Recovery question updated.' : 'Recovery question cleared.',
        );
      } catch (err) {
        showInlineMessage(recMsg, err?.message || 'Could not save recovery question.', true);
      } finally {
        if (!destroyed) {
          saveRecBtn.disabled = false;
        }
      }
    });
    recForm.append(
      wrapField(doc, 'gc-rec-q', 'Question', recQInput),
      wrapField(doc, 'gc-rec-a', 'Answer', recAInput),
      recMsg,
      saveRecBtn,
    );

    pinCard.append(pinForm, recForm);
    inner.append(pinCard);

    // 4. Device Storage Protection
    const storageCard = createSafeEl(doc, 'section', { className: 'gc-card' });
    storageCard.append(
      createSafeEl(doc, 'h2', {
        className: 'gc-card-title',
        text: 'Device Storage Protection',
      }),
    );
    const persistText = !storageInfo?.supported
      ? 'Not supported in this browser — save regular backups so you never lose games or recordings.'
      : storageInfo?.persisted
        ? 'Protected'
        : 'Not locked yet — tap Add to Home Screen & make regular backups.';
    const statusRow = createSafeEl(doc, 'div', { className: 'gc-settings-kv' });
    statusRow.append(
      createSafeEl(doc, 'span', { className: 'gc-label', text: 'Offline storage status' }),
      createSafeEl(doc, 'span', {
        className: storageInfo?.persisted ? 'gc-badge gc-badge-approved' : 'gc-badge gc-badge-review',
        text: persistText,
      }),
    );
    const lastBackupRow = createSafeEl(doc, 'div', { className: 'gc-settings-kv' });
    const lastBackupValueEl = createSafeEl(doc, 'span', {
      className: 'gc-muted-copy',
      text: formatBackupDate(currentSettings?.lastBackupAt),
    });
    lastBackupRow.append(
      createSafeEl(doc, 'span', { className: 'gc-label', text: 'Last backup saved' }),
      lastBackupValueEl,
    );
    storageCard.append(statusRow, lastBackupRow);
    inner.append(storageCard);

    // 5. Backups & Sharing (.json)
    const backupsCard = createSafeEl(doc, 'section', {
      className: 'gc-card',
      attrs: { id: 'gc-backups-section' },
    });
    backupsCard.append(
      createSafeEl(doc, 'h2', {
        className: 'gc-card-title',
        text: 'Backups & Sharing (.json)',
      }),
    );

    // 5a. Export Full Family Backup
    const fullBox = createSafeEl(doc, 'div', { className: 'gc-card-soft gc-settings-section' });
    fullBox.append(
      createSafeEl(doc, 'strong', { text: 'Export Full Family Backup' }),
      createSafeEl(doc, 'p', {
        className: 'gc-muted-copy',
        text: 'Saves your profile, settings, games, progress, and optionally all voice recordings.',
      }),
    );
    const fullVoicesLabel = createSafeEl(doc, 'label', { className: 'gc-checkbox-row' });
    const fullVoicesCheckbox = createSafeEl(doc, 'input', { attrs: { type: 'checkbox' } });
    fullVoicesCheckbox.checked = fullIncludeVoices;
    fullVoicesLabel.append(
      fullVoicesCheckbox,
      createSafeEl(doc, 'span', { text: 'Include voice recordings' }),
    );
    const fullSizeSlot = createSafeEl(doc, 'div');
    const fullMsg = createSafeEl(doc, 'p', {
      className: 'gc-muted-copy',
      attrs: { role: 'status', hidden: '' },
    });
    function refreshFullSize() {
      const bytes = estimateBackupSizeBytes({
        settings: currentSettings,
        profiles: currentProfile ? [currentProfile] : [],
        games: currentGames,
        progress: currentProgress,
        playSessions: currentSessions,
        voiceClips: currentClips,
        includeVoices: fullIncludeVoices,
      });
      fullSizeSlot.replaceChildren(buildSizeBlock(bytes));
    }
    refreshFullSize();
    register(fullVoicesCheckbox, 'change', () => {
      fullIncludeVoices = fullVoicesCheckbox.checked;
      refreshFullSize();
    });

    const fullExportBtn = createSafeEl(doc, 'button', {
      className: 'gc-btn gc-btn-primary',
      text: 'Download Full Backup (.json)',
      attrs: { type: 'button' },
    });
    register(fullExportBtn, 'click', async () => {
      fullExportBtn.disabled = true;
      try {
        const nowIso = new Date().toISOString();
        const payload = buildFullBackupExport({
          settings: currentSettings,
          profiles: currentProfile ? [currentProfile] : [],
          games: currentGames,
          progress: currentProgress,
          playSessions: currentSessions,
          voiceClips: currentClips,
          includeVoices: fullIncludeVoices,
          exportedAt: nowIso,
        });
        triggerJsonDownload(payload, `game-chef-backup-${getLocalDateKey()}.json`);
        let cleanedSettings = {
          ...currentSettings,
          hasUnsavedBackupChanges: false,
          lastBackupAt: nowIso,
        };
        if (typeof onSaveSettings === 'function') {
          const saved = await onSaveSettings(cleanedSettings, { isBackupCleanSave: true });
          if (saved && typeof saved === 'object') {
            cleanedSettings = saved;
          }
        } else {
          try {
            const updated = await markBackupClean(nowIso);
            if (updated) {
              cleanedSettings = updated;
            }
          } catch {
            // Non-IDB test contexts keep local cleanedSettings.
          }
        }
        currentSettings = cleanedSettings;
        setSafeText(lastBackupValueEl, formatBackupDate(currentSettings?.lastBackupAt));
        showInlineMessage(fullMsg, 'Full family backup downloaded!');
      } catch (err) {
        showInlineMessage(fullMsg, err?.message || 'Could not build backup file.', true);
      } finally {
        if (!destroyed) {
          fullExportBtn.disabled = false;
        }
      }
    });
    fullBox.append(fullVoicesLabel, fullSizeSlot, fullExportBtn, fullMsg);
    backupsCard.append(fullBox);

    // 5b. Share Single Game
    const shareBox = createSafeEl(doc, 'div', { className: 'gc-card-soft gc-settings-section' });
    shareBox.append(
      createSafeEl(doc, 'strong', { text: 'Share Single Game' }),
      createSafeEl(doc, 'p', {
        className: 'gc-muted-copy',
        text: 'Share one game with another family. Voice recordings stay off by default so files stay tiny and private.',
      }),
    );

    if (currentGames.length === 0) {
      shareBox.append(
        createSafeEl(doc, 'p', {
          className: 'gc-muted-copy',
          text: 'Create a game first to share it.',
        }),
      );
    } else {
      if (!selectedShareGameId || !currentGames.some((g) => getGameId(g) === selectedShareGameId)) {
        selectedShareGameId = getGameId(currentGames[0]);
      }
      const shareSelect = createSafeEl(doc, 'select', {
        className: 'gc-select',
        attrs: { id: 'gc-share-game-select' },
      });
      for (const g of currentGames) {
        const gid = getGameId(g);
        const opt = createSafeEl(doc, 'option', {
          text: getGameTitle(g),
          attrs: { value: gid },
        });
        if (gid === selectedShareGameId) {
          opt.selected = true;
        }
        shareSelect.append(opt);
      }
      const singleVoicesLabel = createSafeEl(doc, 'label', { className: 'gc-checkbox-row' });
      const singleVoicesCheckbox = createSafeEl(doc, 'input', { attrs: { type: 'checkbox' } });
      singleVoicesCheckbox.checked = singleIncludeVoices;
      singleVoicesLabel.append(
        singleVoicesCheckbox,
        createSafeEl(doc, 'span', { text: 'Include voice recordings for this game' }),
      );
      const singleSizeSlot = createSafeEl(doc, 'div');
      const shareMsg = createSafeEl(doc, 'p', {
        className: 'gc-muted-copy',
        attrs: { role: 'status', hidden: '' },
      });

      function refreshSingleSize() {
        const game = currentGames.find((g) => getGameId(g) === selectedShareGameId) || currentGames[0];
        const gid = getGameId(game);
        const gameClips = currentClips.filter((c) => isClipForGame(c, gid));
        const bytes = estimateBackupSizeBytes({
          games: game ? [game] : [],
          voiceClips: gameClips,
          includeVoices: singleIncludeVoices,
        });
        singleSizeSlot.replaceChildren(buildSizeBlock(bytes));
      }
      refreshSingleSize();

      register(shareSelect, 'change', () => {
        selectedShareGameId = shareSelect.value;
        refreshSingleSize();
      });
      register(singleVoicesCheckbox, 'change', () => {
        singleIncludeVoices = singleVoicesCheckbox.checked;
        refreshSingleSize();
      });

      const shareBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-secondary',
        text: 'Download Game File (.json)',
        attrs: { type: 'button' },
      });
      register(shareBtn, 'click', () => {
        const game = currentGames.find((g) => getGameId(g) === selectedShareGameId) || currentGames[0];
        if (!game) {
          return;
        }
        try {
          const payload = buildSingleGameExport({
            game,
            voiceClips: currentClips,
            includeVoices: singleIncludeVoices,
          });
          triggerJsonDownload(
            payload,
            `game-chef-${slugifyFilenamePart(getGameTitle(game))}.json`,
          );
          showInlineMessage(shareMsg, 'Game file downloaded!');
        } catch (err) {
          showInlineMessage(shareMsg, err?.message || 'Could not export this game.', true);
        }
      });

      shareBox.append(
        wrapField(doc, 'gc-share-game-select', 'Game to share', shareSelect),
        singleVoicesLabel,
        singleSizeSlot,
        shareBtn,
        shareMsg,
      );
    }
    backupsCard.append(shareBox);

    // 5c. Import .json
    const importBox = createSafeEl(doc, 'div', { className: 'gc-card-soft gc-settings-section' });
    importBox.append(
      createSafeEl(doc, 'strong', { text: 'Import .json File' }),
    );
    const modeSelect = createSafeEl(doc, 'select', {
      className: 'gc-select',
      attrs: { id: 'gc-import-mode' },
    });
    const optSingle = createSafeEl(doc, 'option', {
      text: 'Single Game from a Friend',
      attrs: { value: 'single-game' },
    });
    const optFull = createSafeEl(doc, 'option', {
      text: 'Full Family Backup',
      attrs: { value: 'full-backup' },
    });
    optSingle.selected = importMode === 'single-game';
    optFull.selected = importMode === 'full-backup';
    modeSelect.append(optSingle, optFull);
    register(modeSelect, 'change', () => {
      importMode = modeSelect.value;
      pendingImportText = '';
      pendingImportPrepared = null;
      pendingOverwriteGameId = null;
      pendingFullRestore = false;
      importErrors = [];
      importNotice = '';
      render();
    });
    importBox.append(wrapField(doc, 'gc-import-mode', 'What are you importing?', modeSelect));

    if (importMode === 'full-backup') {
      const ownLabel = createSafeEl(doc, 'label', { className: 'gc-checkbox-row' });
      const ownCheck = createSafeEl(doc, 'input', { attrs: { type: 'checkbox' } });
      ownCheck.checked = confirmOwnBackup;
      register(ownCheck, 'change', () => {
        confirmOwnBackup = ownCheck.checked;
        if (pendingFullRestore) {
          render();
        }
      });
      ownLabel.append(
        ownCheck,
        createSafeEl(doc, 'span', {
          text: 'This is my own family backup (unchecked restores all games as Needs Review).',
        }),
      );
      importBox.append(ownLabel);
    } else {
      importBox.append(
        createSafeEl(doc, 'p', {
          className: 'gc-muted-copy',
          text: 'Shared games always open in Visual Review as Needs Review before your child can play them.',
        }),
      );
    }

    const fileInput = createSafeEl(doc, 'input', {
      className: 'gc-file-input',
      attrs: {
        id: 'gc-import-file',
        type: 'file',
        accept: '.json,application/json',
      },
    });
    register(fileInput, 'change', async () => {
      const file = fileInput.files?.[0];
      if (!file || importBusy) {
        return;
      }
      importErrors = [];
      importNotice = '';
      pendingOverwriteGameId = null;
      pendingFullRestore = false;
      pendingImportPrepared = null;
      importBusy = true;
      try {
        const text = await file.text();
        pendingImportText = text;
        const prepared = await prepareImport(text, {
          mode: importMode,
          confirmOwnBackup,
          validateGame: buildImportValidator(),
          decodeAudio: buildAudioDecoder(),
        });
        if (destroyed) {
          return;
        }
        if (!prepared.ok) {
          importErrors = Array.isArray(prepared.errors)
            ? prepared.errors.map((e) => e.message || e.code)
            : ['That file could not be imported.'];
          render();
          return;
        }

        if (importMode === 'single-game') {
          const imported = prepared.games[0];
          const normalizedGame = {
            ...imported,
            profileId: currentProfile?.id ?? imported.profileId ?? null,
            status: 'needs-review',
            approvedAt: null,
            approvedHash: null,
          };
          const normalizedPrepared = { ...prepared, games: [normalizedGame] };
          const exists = currentGames.some((g) => getGameId(g) === normalizedGame.id);
          if (exists) {
            pendingImportPrepared = normalizedPrepared;
            pendingOverwriteGameId = normalizedGame.id;
            render();
            return;
          }
          await finalizeSingleGameImport(normalizedPrepared, new Set());
        } else {
          pendingImportPrepared = prepared;
          pendingFullRestore = true;
          render();
        }
      } catch (err) {
        importErrors = [err?.message || 'Could not read that .json file.'];
        render();
      } finally {
        importBusy = false;
      }
    });
    importBox.append(wrapField(doc, 'gc-import-file', 'Choose .json file', fileInput));

    if (importErrors.length > 0) {
      const errCard = createSafeEl(doc, 'div', {
        className: 'gc-checker-errors',
        attrs: { role: 'alert' },
      });
      errCard.append(createSafeEl(doc, 'strong', { text: 'Import stopped — nothing was changed:' }));
      const list = createSafeEl(doc, 'ul', { className: 'gc-issue-list' });
      for (const msg of importErrors) {
        list.append(createSafeEl(doc, 'li', { text: msg }));
      }
      errCard.append(list);
      importBox.append(errCard);
    }

    if (importNotice) {
      importBox.append(
        createSafeEl(doc, 'div', {
          className: 'gc-inline-warn',
          text: importNotice,
          attrs: { role: 'status' },
        }),
      );
    }

    if (pendingOverwriteGameId && pendingImportPrepared) {
      const panel = createSafeEl(doc, 'div', { className: 'gc-confirm-panel' });
      panel.append(
        createSafeEl(doc, 'strong', {
          text: `Overwrite existing game "${getGameTitle(pendingImportPrepared.games[0])}"?`,
        }),
        createSafeEl(doc, 'p', {
          className: 'gc-muted-copy',
          text: 'The imported version will still open as Needs Review before your child plays it.',
        }),
      );
      const row = createSafeEl(doc, 'div', { className: 'gc-row' });
      const yesBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-danger-btn',
        text: 'Yes, replace',
        attrs: { type: 'button' },
      });
      const cancelBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-secondary',
        text: 'Cancel',
        attrs: { type: 'button' },
      });
      register(yesBtn, 'click', async () => {
        if (importBusy) {
          return;
        }
        importBusy = true;
        yesBtn.disabled = true;
        try {
          await finalizeSingleGameImport(
            pendingImportPrepared,
            new Set([pendingOverwriteGameId]),
          );
        } catch (err) {
          importErrors = [err?.message || 'Could not replace that game right now.'];
          if (!destroyed) {
            render();
          }
        } finally {
          importBusy = false;
        }
      });
      register(cancelBtn, 'click', () => {
        pendingOverwriteGameId = null;
        pendingImportPrepared = null;
        pendingImportText = '';
        render();
      });
      row.append(yesBtn, cancelBtn);
      panel.append(row);
      importBox.append(panel);
    }

    if (pendingFullRestore && pendingImportPrepared) {
      const panel = createSafeEl(doc, 'div', { className: 'gc-confirm-panel' });
      panel.append(
        createSafeEl(doc, 'strong', {
          text: 'Replace all data on this device with this backup?',
        }),
        createSafeEl(doc, 'p', {
          className: 'gc-muted-copy',
          text: confirmOwnBackup
            ? 'Your own family backup will keep your approved games approved.'
            : 'Because "This is my own family backup" is unchecked, all restored games will open as Needs Review.',
        }),
      );
      const row = createSafeEl(doc, 'div', { className: 'gc-row' });
      const yesBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-danger-btn',
        text: 'Restore Backup',
        attrs: { type: 'button' },
      });
      const cancelBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-secondary',
        text: 'Cancel',
        attrs: { type: 'button' },
      });
      register(yesBtn, 'click', async () => {
        if (importBusy) {
          return;
        }
        importBusy = true;
        yesBtn.disabled = true;
        try {
          const freshPrepared = await prepareImport(pendingImportText, {
            mode: 'full-backup',
            confirmOwnBackup,
            validateGame: buildImportValidator(),
            decodeAudio: buildAudioDecoder(),
          });
          if (!freshPrepared.ok) {
            importErrors = freshPrepared.errors.map((e) => e.message || e.code);
            pendingFullRestore = false;
            pendingImportPrepared = null;
            render();
            return;
          }
          const result = await applyImport(backupAdapter, freshPrepared, {
            mode: 'full-backup',
          });
          const incompat = freshPrepared.incompatibleClips || [];
          pendingFullRestore = false;
          pendingImportPrepared = null;
          pendingImportText = '';
          if (incompat.length > 0) {
            importNotice =
              "Some recordings from another device couldn't play here — we'll use the app voice for those until you re-record.";
          }
          await onBackupRestored?.({
            writtenGames: result.writtenGames,
            writtenClips: result.writtenClips,
            incompatibleClips: incompat,
          });
          if (!destroyed) {
            render();
          }
        } catch (err) {
          importErrors = [err?.message || 'Could not restore backup.'];
          render();
        } finally {
          importBusy = false;
        }
      });
      register(cancelBtn, 'click', () => {
        pendingFullRestore = false;
        pendingImportPrepared = null;
        pendingImportText = '';
        render();
      });
      row.append(yesBtn, cancelBtn);
      panel.append(row);
      importBox.append(panel);
    }

    backupsCard.append(importBox);
    inner.append(backupsCard);

    // 6. Built-In AI Chat (Coming Later)
    const aiCard = createSafeEl(doc, 'section', {
      className: 'gc-disabled-card',
      attrs: { 'aria-label': 'Built-In AI Chat coming later' },
    });
    aiCard.append(
      createSafeEl(doc, 'h2', {
        className: 'gc-card-title',
        text: 'Built-In AI Chat (Coming Later)',
      }),
      createSafeEl(doc, 'p', {
        className: 'gc-muted-copy',
        text: 'Switched off until provider terms are settled. Use Copy & Paste in Make a Game for now.',
      }),
    );
    inner.append(aiCard);

    // 7. Clear Device Data
    const clearCard = createSafeEl(doc, 'section', { className: 'gc-card' });
    clearCard.append(
      createSafeEl(doc, 'h2', { className: 'gc-card-title', text: 'Clear Device Data' }),
      createSafeEl(doc, 'p', {
        className: 'gc-muted-copy',
        text: 'Erases your PIN, child profile, games, progress, and voice recordings from this device. Make a backup first if you want to keep anything.',
      }),
    );

    if (!clearConfirmOpen) {
      const openClearBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-danger-btn',
        text: 'Clear All Device Data',
        attrs: { type: 'button' },
      });
      register(openClearBtn, 'click', () => {
        clearConfirmOpen = true;
        clearTypedText = '';
        render();
      });
      clearCard.append(openClearBtn);
    } else {
      const confirmPanel = createSafeEl(doc, 'div', { className: 'gc-confirm-panel' });
      confirmPanel.append(
        createSafeEl(doc, 'strong', {
          text: 'Are you sure? Type DELETE below to erase everything on this device.',
        }),
      );
      const confirmInput = createSafeEl(doc, 'input', {
        className: 'gc-input',
        attrs: {
          id: 'gc-clear-confirm-input',
          type: 'text',
          autocomplete: 'off',
          placeholder: 'Type DELETE',
        },
      });
      confirmInput.value = clearTypedText;

      const clearMsg = createSafeEl(doc, 'p', {
        className: 'gc-error-text',
        attrs: { role: 'alert', hidden: '' },
      });

      const eraseBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-danger-btn',
        text: 'Yes, erase everything',
        attrs: { type: 'button' },
      });
      eraseBtn.disabled = clearTypedText.trim().toUpperCase() !== 'DELETE';

      register(confirmInput, 'input', () => {
        clearTypedText = confirmInput.value;
        eraseBtn.disabled = clearTypedText.trim().toUpperCase() !== 'DELETE';
      });
      register(eraseBtn, 'click', async () => {
        if (clearTypedText.trim().toUpperCase() !== 'DELETE') {
          return;
        }
        eraseBtn.disabled = true;
        showInlineMessage(clearMsg, '', false);
        try {
          await onClearAllData?.();
        } catch (err) {
          if (!destroyed) {
            showInlineMessage(
              clearMsg,
              err?.message || 'Could not erase device data right now. Please try again.',
              true,
            );
            eraseBtn.disabled = clearTypedText.trim().toUpperCase() !== 'DELETE';
          }
        }
      });

      const cancelBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-secondary',
        text: 'Cancel',
        attrs: { type: 'button' },
      });
      register(cancelBtn, 'click', () => {
        clearConfirmOpen = false;
        clearTypedText = '';
        render();
      });

      const row = createSafeEl(doc, 'div', { className: 'gc-row' });
      row.append(eraseBtn, cancelBtn);
      confirmPanel.append(
        wrapField(doc, 'gc-clear-confirm-input', 'Confirm erase', confirmInput),
        clearMsg,
        row,
      );
      clearCard.append(confirmPanel);
    }

    inner.append(clearCard);
    shell.append(inner);
    container.append(shell);
  }

  async function finalizeSingleGameImport(prepared, overwriteIds) {
    const result = await applyImport(backupAdapter, prepared, {
      mode: 'single-game',
      overwriteIds,
    });
    try {
      const updated = await markBackupDirty();
      if (updated) {
        currentSettings = updated;
      }
    } catch {
      currentSettings = { ...currentSettings, hasUnsavedBackupChanges: true };
    }
    const importedGame = prepared.games[0];
    const incompatCount = Array.isArray(prepared.incompatibleClips)
      ? prepared.incompatibleClips.length
      : 0;
    pendingOverwriteGameId = null;
    pendingImportPrepared = null;
    pendingImportText = '';
    if (incompatCount > 0) {
      importNotice =
        "Some recordings from another device couldn't play here — we'll use the app voice for those until you re-record.";
    }
    if (result.writtenGames > 0) {
      await onGameImported?.(importedGame, incompatCount);
    } else if (!destroyed) {
      render();
    }
  }

  render();

  if (initialSection === 'backups') {
    const target = container.querySelector('#gc-backups-section');
    target?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }

  return {
    destroy() {
      destroyed = true;
      for (const tid of pendingRevokeTimers) {
        clearTimeout(tid);
      }
      pendingRevokeTimers.clear();
      const UrlApi = (doc.defaultView || globalThis).URL || globalThis.URL;
      for (const url of activeObjectUrls) {
        try {
          UrlApi.revokeObjectURL(url);
        } catch {
          // Ignore revoke errors.
        }
      }
      activeObjectUrls.clear();
      runCleanups();
      container.replaceChildren();
    },
  };
}

function assetBaseOrDefault(props) {
  return typeof props.assetBase === 'string' && props.assetBase ? props.assetBase : './';
}

function wrapField(doc, id, labelText, inputEl) {
  const field = createSafeEl(doc, 'div', { className: 'gc-field' });
  field.append(
    createSafeEl(doc, 'label', {
      className: 'gc-label',
      text: labelText,
      attrs: { for: id },
    }),
    inputEl,
  );
  return field;
}
