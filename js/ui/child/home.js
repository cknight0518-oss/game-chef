import { createSafeEl, resolveNickname } from '../safe-text.js';
import { resolveVisual } from '../visuals.js';
import { applyThemeTokens, attachPressAndHold, resolveAssetSrc } from './shared.js';

const SUBJECT_LABELS = Object.freeze({
  reading: 'Early Reading',
  math: 'Early Math',
});

function createBuddyVisual(doc, profile, theme, catalog, assetBase) {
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
  const fallbackSrc = theme?.slots?.buddy || 'assets/worlds/jungle/buddy.svg';
  return createSafeEl(doc, 'img', {
    className: 'gc-visual-img',
    attrs: { src: resolveAssetSrc(fallbackSrc, assetBase), alt: '' },
  });
}

function getGameTitle(gameRecord) {
  return (
    gameRecord?.gameJson?.title ||
    gameRecord?.title ||
    gameRecord?.gameJson?.id ||
    gameRecord?.id ||
    'Jungle Game'
  );
}

function getGameMetaText(gameRecord) {
  const json = gameRecord?.gameJson || gameRecord || {};
  const subjectLabel = SUBJECT_LABELS[json.subject] || 'Learning Game';
  const levelTitle = json.phases?.[0]?.levels?.[0]?.title;
  return levelTitle ? `${subjectLabel} · ${levelTitle}` : subjectLabel;
}

/**
 * C1 — Child Home (zero-scroll 100dvh Jungle launcher).
 * Shows ONLY approved games. ZERO backup prompts, sibling switchers, or AI/PIN controls.
 */
export function mountChildHome(container, props = {}) {
  const {
    profile,
    games = [],
    remainingSeconds = 1800,
    dailyLimitMinutes = 30,
    theme,
    catalog = {},
    assetBase = './',
    audio,
    onSelectGame,
    onOpenParentGate,
  } = props;

  const doc = container.ownerDocument;
  container.replaceChildren();

  const cleanups = [];
  const approvedGames = (Array.isArray(games) ? games : []).filter(
    (g) => g && g.status === 'approved',
  );

  const safeLimitMinutes = Number.isFinite(dailyLimitMinutes) && dailyLimitMinutes > 0
    ? dailyLimitMinutes
    : 30;
  const safeRemainingSec = Number.isFinite(remainingSeconds) ? Math.max(0, remainingSeconds) : 0;
  const pct = Math.max(0, Math.min(100, Math.round((safeRemainingSec / (safeLimitMinutes * 60)) * 100)));
  const roundedMinutes = Math.max(0, Math.ceil(safeRemainingSec / 60));

  const shell = createSafeEl(doc, 'section', {
    className: 'gc-child-screen',
    attrs: { 'aria-label': 'Game Chef home' },
  });
  applyThemeTokens(shell, theme);

  const bgPath = theme?.slots?.bg || 'assets/worlds/jungle/bg.svg';
  shell.append(
    createSafeEl(doc, 'img', {
      className: 'gc-world-bg',
      attrs: { src: resolveAssetSrc(bgPath, assetBase), alt: '', 'aria-hidden': 'true' },
    }),
  );

  // Header: subtle remaining-time ring + 2s press-and-hold Grown-ups button
  const topbar = createSafeEl(doc, 'header', { className: 'gc-topbar' });

  const timeRing = createSafeEl(doc, 'div', {
    className: 'gc-time-ring',
    attrs: {
      role: 'img',
      'aria-label': `About ${roundedMinutes} ${roundedMinutes === 1 ? 'minute' : 'minutes'} left today`,
    },
  });
  timeRing.style.setProperty('--time-pct', String(pct));
  const timeInner = createSafeEl(doc, 'div', { className: 'gc-time-ring-inner' });
  timeInner.append(
    createSafeEl(doc, 'span', { text: String(roundedMinutes) }),
    createSafeEl(doc, 'span', { text: 'min' }),
  );
  timeRing.append(timeInner);

  const grownUpsBtn = createSafeEl(doc, 'button', {
    className: 'gc-btn gc-hold-btn',
    text: 'Grown-ups',
    attrs: {
      type: 'button',
      'aria-label': 'Hold 2 seconds to open Grown-ups area',
      title: 'Hold 2 seconds for Grown-ups',
    },
  });
  cleanups.push(
    attachPressAndHold(grownUpsBtn, {
      durationMs: 2000,
      onComplete: () => onOpenParentGate?.(),
    }),
  );

  topbar.append(timeRing, grownUpsBtn);

  // Main content: buddy greeting + approved games grid (or empty card)
  const main = createSafeEl(doc, 'main', { className: 'gc-child-home-main' });

  const hero = createSafeEl(doc, 'div', { className: 'gc-child-hero' });
  const buddyFrame = createSafeEl(doc, 'div', {
    className: 'gc-buddy-frame',
    attrs: { 'aria-hidden': 'true' },
  });
  buddyFrame.append(createBuddyVisual(doc, profile, theme, catalog, assetBase));

  const heroCopy = createSafeEl(doc, 'div');
  heroCopy.append(
    createSafeEl(doc, 'h1', {
      className: 'gc-child-greeting',
      text: resolveNickname('Hi, {name}!', profile?.nickname),
    }),
    createSafeEl(doc, 'p', {
      className: 'gc-hub-sub',
      text:
        approvedGames.length > 0
          ? 'Tap a game to play!'
          : 'A grown-up is building your game!',
    }),
  );
  hero.append(buddyFrame, heroCopy);
  main.append(hero);

  if (approvedGames.length === 0) {
    const emptyCard = createSafeEl(doc, 'div', { className: 'gc-empty-child-card' });
    const emptyBuddy = createSafeEl(doc, 'div', {
      className: 'gc-buddy-frame',
      attrs: { 'aria-hidden': 'true' },
    });
    emptyBuddy.append(createBuddyVisual(doc, profile, theme, catalog, assetBase));
    emptyCard.append(
      emptyBuddy,
      createSafeEl(doc, 'h2', {
        className: 'gc-child-game-title',
        text: 'A grown-up is building your game!',
      }),
      createSafeEl(doc, 'p', {
        className: 'gc-hub-sub',
        text: 'Check back soon for a jungle adventure.',
      }),
    );
    main.append(emptyCard);
  } else {
    const grid = createSafeEl(doc, 'div', {
      className: 'gc-game-grid',
      attrs: { role: 'list', 'aria-label': 'Approved games' },
    });

    for (const gameRecord of approvedGames) {
      const listItem = createSafeEl(doc, 'div', {
        className: 'gc-game-grid-item',
        attrs: { role: 'listitem' },
      });
      const cardBtn = createSafeEl(doc, 'button', {
        className: 'gc-child-game-card',
        attrs: { type: 'button' },
      });

      const info = createSafeEl(doc, 'div');
      info.append(
        createSafeEl(doc, 'h2', {
          className: 'gc-child-game-title',
          text: getGameTitle(gameRecord),
        }),
        createSafeEl(doc, 'p', {
          className: 'gc-child-game-meta',
          text: getGameMetaText(gameRecord),
        }),
      );

      const pill = createSafeEl(doc, 'span', {
        className: 'gc-play-pill',
        text: 'Play →',
        attrs: { 'aria-hidden': 'true' },
      });

      cardBtn.append(info, pill);
      const onClick = () => onSelectGame?.(gameRecord);
      cardBtn.addEventListener('click', onClick);
      cleanups.push(() => cardBtn.removeEventListener('click', onClick));
      listItem.append(cardBtn);
      grid.append(listItem);
    }

    main.append(grid);
  }

  // Calm footer
  const footer = createSafeEl(doc, 'footer', { className: 'gc-footer' });
  const strip = createSafeEl(doc, 'div', { className: 'gc-feedback-strip' });
  strip.append(
    createSafeEl(doc, 'p', {
      className: 'gc-feedback-text',
      text:
        approvedGames.length > 0
          ? 'Ready for a Jungle adventure? Hold Grown-ups for grown-up tools.'
          : 'Hold Grown-ups to add a game.',
    }),
  );
  footer.append(strip);

  shell.append(topbar, main, footer);
  container.append(shell);

  try {
    audio?.playEveryday?.(
      'greeting',
      resolveNickname('Hi {name}! Ready to play?', profile?.nickname),
    );
  } catch {
    // Audio playback degrades gracefully if locked or unsupported.
  }

  return {
    destroy() {
      try {
        audio?.stop?.();
      } catch {
        // Ignore stop errors during teardown.
      }
      for (const off of cleanups) {
        off();
      }
      container.replaceChildren();
    },
  };
}
