import { EVERYDAY_SLOTS } from '../../audio/voice-studio.js';
import { createSafeEl } from '../safe-text.js';
import { resolveVisual } from '../visuals.js';
import { resolveAssetSrc } from '../child/shared.js';

const SUBJECT_LABELS = Object.freeze({
  reading: 'Early Reading',
  math: 'Early Math',
});

function createAvatarVisual(doc, profile, catalog, assetBase) {
  if (profile?.avatarKey) {
    const visual = resolveVisual({ artKey: profile.avatarKey }, catalog);
    if (visual.kind === 'image') {
      return createSafeEl(doc, 'img', {
        className: 'gc-visual-img',
        attrs: { src: resolveAssetSrc(visual.src, assetBase), alt: '' },
      });
    }
    if (visual.kind === 'emoji') {
      return createSafeEl(doc, 'span', {
        className: 'gc-emoji-sticker',
        text: visual.emoji,
        attrs: { 'aria-hidden': 'true' },
      });
    }
  }
  return createSafeEl(doc, 'img', {
    className: 'gc-visual-img',
    attrs: { src: resolveAssetSrc('assets/worlds/jungle/buddy.svg', assetBase), alt: '' },
  });
}

function getGameVoiceSummary(voiceClips, gameId) {
  const clips = Array.isArray(voiceClips) ? voiceClips : [];
  let gameClips = 0;
  let everydayClips = 0;
  let phonemeClips = 0;

  for (const clip of clips) {
    if (!clip || typeof clip !== 'object') {
      continue;
    }
    if (clip.scope === 'family' && typeof clip.slotKey === 'string' && clip.slotKey.startsWith('phoneme:')) {
      phonemeClips += 1;
    } else if (clip.scope === 'child' && EVERYDAY_SLOTS.includes(clip.slotKey)) {
      everydayClips += 1;
    } else if (gameId && clip.gameId === gameId && (!clip.scope || clip.scope === 'game')) {
      gameClips += 1;
    }
  }

  return { gameClips, everydayClips, phonemeClips };
}

/**
 * P1 — Parent Studio Home (Phase 1a: NO sibling switcher, NO P9 progress dashboard).
 */
export function mountParentHome(container, props = {}) {
  const {
    profile,
    settings,
    games = [],
    voiceClips = [],
    catalog = {},
    assetBase = './',
    storageNotice = '',
    swUpdateReady = false,
    onApplySwUpdate,
    onHandToChild,
    onMakeGame,
    onOpenVoiceStudio,
    onOpenSettings,
    onReviewGame,
    onPlayGame,
    onDeleteGame,
  } = props;

  const doc = container.ownerDocument;
  container.replaceChildren();

  let confirmingDeleteId = null;
  let cleanups = [];

  function runCleanups() {
    for (const off of cleanups) {
      off();
    }
    cleanups = [];
  }

  function render() {
    runCleanups();
    container.replaceChildren();

    const shell = createSafeEl(doc, 'div', { className: 'gc-parent-shell' });
    const inner = createSafeEl(doc, 'div', { className: 'gc-parent-inner' });

    // Header: avatar + nickname + Hand to Child + optional Update Ready
    const header = createSafeEl(doc, 'header', { className: 'gc-parent-header' });
    const brand = createSafeEl(doc, 'div', { className: 'gc-parent-brand' });
    const avatarWrap = createSafeEl(doc, 'div', {
      className: 'gc-parent-avatar',
      attrs: { 'aria-hidden': 'true' },
    });
    avatarWrap.append(createAvatarVisual(doc, profile, catalog, assetBase));

    const brandCopy = createSafeEl(doc, 'div');
    brandCopy.append(
      createSafeEl(doc, 'h1', { className: 'gc-parent-title', text: 'Parent Studio' }),
      createSafeEl(doc, 'p', {
        className: 'gc-parent-sub',
        text: profile?.nickname ? `Playing as ${profile.nickname}` : 'Ready to build a game',
      }),
    );
    brand.append(avatarWrap, brandCopy);

    const headerActions = createSafeEl(doc, 'div', { className: 'gc-parent-actions' });
    if (swUpdateReady === true) {
      const updateBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-sun',
        text: 'Update Ready',
        attrs: { type: 'button' },
      });
      const onUpdate = () => onApplySwUpdate?.();
      updateBtn.addEventListener('click', onUpdate);
      cleanups.push(() => updateBtn.removeEventListener('click', onUpdate));
      headerActions.append(updateBtn);
    }

    const handBtn = createSafeEl(doc, 'button', {
      className: 'gc-btn gc-btn-secondary',
      text: 'Hand to Child',
      attrs: { type: 'button' },
    });
    const onHand = () => onHandToChild?.();
    handBtn.addEventListener('click', onHand);
    cleanups.push(() => handBtn.removeEventListener('click', onHand));
    headerActions.append(handBtn);

    header.append(brand, headerActions);
    inner.append(header);

    // Storage notice banner
    if (typeof storageNotice === 'string' && storageNotice.trim()) {
      inner.append(
        createSafeEl(doc, 'div', {
          className: 'gc-notice-banner',
          text: storageNotice.trim(),
          attrs: { role: 'status' },
        }),
      );
    }

    // Quiet Back up now card (only when unsaved changes exist)
    if (settings?.hasUnsavedBackupChanges === true) {
      const backupCard = createSafeEl(doc, 'div', { className: 'gc-backup-card' });
      const backupText = createSafeEl(doc, 'div');
      backupText.append(
        createSafeEl(doc, 'strong', { text: 'Back up now — ' }),
        doc.createTextNode('You have new changes saved only on this device.'),
      );
      const backupBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-secondary',
        text: 'Open Backups',
        attrs: { type: 'button' },
      });
      const onBackupJump = () => onOpenSettings?.('backups');
      backupBtn.addEventListener('click', onBackupJump);
      cleanups.push(() => backupBtn.removeEventListener('click', onBackupJump));
      backupCard.append(backupText, backupBtn);
      inner.append(backupCard);
    }

    // Primary CTA + quick links
    const actionRow = createSafeEl(doc, 'div', { className: 'gc-quick-grid' });
    const makeBtn = createSafeEl(doc, 'button', {
      className: 'gc-btn gc-btn-primary',
      text: '+ Make a Game',
      attrs: { type: 'button' },
    });
    const onMake = () => onMakeGame?.();
    makeBtn.addEventListener('click', onMake);
    cleanups.push(() => makeBtn.removeEventListener('click', onMake));

    const voiceBtn = createSafeEl(doc, 'button', {
      className: 'gc-btn gc-btn-secondary',
      text: 'Voice Studio',
      attrs: { type: 'button' },
    });
    const onVoice = () => onOpenVoiceStudio?.(null);
    voiceBtn.addEventListener('click', onVoice);
    cleanups.push(() => voiceBtn.removeEventListener('click', onVoice));

    const settingsBtn = createSafeEl(doc, 'button', {
      className: 'gc-btn gc-btn-secondary',
      text: 'Settings & Backups',
      attrs: { type: 'button' },
    });
    const onSettings = () => onOpenSettings?.();
    settingsBtn.addEventListener('click', onSettings);
    cleanups.push(() => settingsBtn.removeEventListener('click', onSettings));

    actionRow.append(makeBtn, voiceBtn, settingsBtn);
    inner.append(actionRow);

    // Games list
    const gamesSection = createSafeEl(doc, 'section', {
      className: 'gc-games-list',
      attrs: { 'aria-label': 'Your games' },
    });
    gamesSection.append(
      createSafeEl(doc, 'h2', { className: 'gc-card-title', text: 'Your Games' }),
    );

    const gameList = Array.isArray(games) ? games : [];
    if (gameList.length === 0) {
      const empty = createSafeEl(doc, 'div', { className: 'gc-card' });
      empty.append(
        createSafeEl(doc, 'h3', { className: 'gc-card-title', text: 'No games yet' }),
        createSafeEl(doc, 'p', {
          className: 'gc-muted-copy',
          text: 'Tap Make a Game to plan a custom Jungle Boss Quest with your favorite AI, then review every question right here.',
        }),
      );
      gamesSection.append(empty);
    } else {
      for (const gameRecord of gameList) {
        const gameId = gameRecord?.id || gameRecord?.gameJson?.id || '';
        const json = gameRecord?.gameJson || gameRecord || {};
        const title = json.title || gameRecord?.title || gameId || 'Untitled Game';
        const isApproved = gameRecord?.status === 'approved';
        const subjectLabel = SUBJECT_LABELS[json.subject] || 'Learning Game';
        const voiceSummary = getGameVoiceSummary(voiceClips, gameId);

        const rowCard = createSafeEl(doc, 'article', { className: 'gc-game-row-card' });
        const top = createSafeEl(doc, 'div', { className: 'gc-row-between' });

        const info = createSafeEl(doc, 'div');
        info.append(
          createSafeEl(doc, 'h3', { className: 'gc-card-title', text: title }),
          createSafeEl(doc, 'p', {
            className: 'gc-muted-copy',
            text: `${subjectLabel} · Boss Quest · Jungle`,
          }),
        );

        const badges = createSafeEl(doc, 'div', { className: 'gc-row' });
        badges.append(
          createSafeEl(doc, 'span', {
            className: isApproved ? 'gc-badge gc-badge-approved' : 'gc-badge gc-badge-review',
            text: isApproved ? 'Approved' : 'Needs Review',
          }),
          createSafeEl(doc, 'span', {
            className: 'gc-badge gc-badge-voice',
            text: `Voices: ${voiceSummary.gameClips} game · ${voiceSummary.everydayClips} everyday · ${voiceSummary.phonemeClips} sound`,
          }),
        );

        top.append(info, badges);
        rowCard.append(top);

        const actions = createSafeEl(doc, 'div', { className: 'gc-row' });

        const reviewBtn = createSafeEl(doc, 'button', {
          className: 'gc-btn gc-btn-secondary',
          text: 'Review / Edit',
          attrs: { type: 'button' },
        });
        const onReview = () => onReviewGame?.(gameRecord);
        reviewBtn.addEventListener('click', onReview);
        cleanups.push(() => reviewBtn.removeEventListener('click', onReview));
        actions.append(reviewBtn);

        const voicesBtn = createSafeEl(doc, 'button', {
          className: 'gc-btn gc-btn-secondary',
          text: 'Voices',
          attrs: { type: 'button' },
        });
        const onVoices = () => onOpenVoiceStudio?.(gameRecord);
        voicesBtn.addEventListener('click', onVoices);
        cleanups.push(() => voicesBtn.removeEventListener('click', onVoices));
        actions.append(voicesBtn);

        if (isApproved) {
          const playBtn = createSafeEl(doc, 'button', {
            className: 'gc-btn gc-btn-primary',
            text: 'Play',
            attrs: { type: 'button' },
          });
          const onPlay = () => onPlayGame?.(gameRecord);
          playBtn.addEventListener('click', onPlay);
          cleanups.push(() => playBtn.removeEventListener('click', onPlay));
          actions.append(playBtn);
        }

        if (confirmingDeleteId === gameId && gameId) {
          const confirmBtn = createSafeEl(doc, 'button', {
            className: 'gc-btn gc-danger-btn',
            text: 'Yes, delete',
            attrs: { type: 'button' },
          });
          const onConfirmDelete = () => {
            confirmingDeleteId = null;
            onDeleteGame?.(gameRecord);
          };
          confirmBtn.addEventListener('click', onConfirmDelete);
          cleanups.push(() => confirmBtn.removeEventListener('click', onConfirmDelete));

          const cancelDelBtn = createSafeEl(doc, 'button', {
            className: 'gc-btn gc-btn-quiet',
            text: 'Cancel',
            attrs: { type: 'button' },
          });
          const onCancelDelete = () => {
            confirmingDeleteId = null;
            render();
          };
          cancelDelBtn.addEventListener('click', onCancelDelete);
          cleanups.push(() => cancelDelBtn.removeEventListener('click', onCancelDelete));

          actions.append(confirmBtn, cancelDelBtn);
        } else {
          const deleteBtn = createSafeEl(doc, 'button', {
            className: 'gc-btn gc-btn-quiet',
            text: 'Delete',
            attrs: { type: 'button' },
          });
          const onAskDelete = () => {
            confirmingDeleteId = gameId;
            render();
          };
          deleteBtn.addEventListener('click', onAskDelete);
          cleanups.push(() => deleteBtn.removeEventListener('click', onAskDelete));
          actions.append(deleteBtn);
        }

        rowCard.append(actions);
        gamesSection.append(rowCard);
      }
    }

    inner.append(gamesSection);
    shell.append(inner);
    container.append(shell);
  }

  render();

  return {
    destroy() {
      runCleanups();
      container.replaceChildren();
    },
  };
}
