import { createSafeEl, resolveNickname } from '../safe-text.js';
import { resolveVisual } from '../visuals.js';
import { applyThemeTokens, attachPressAndHold, resolveAssetSrc } from './shared.js';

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

/**
 * C10 — Time's Up (Warm Stop). Zero-scroll 100dvh Jungle screen.
 */
export function mountTimesUp(container, props = {}) {
  const {
    profile,
    theme,
    catalog = {},
    assetBase = './',
    audio,
    onOpenParentGate,
  } = props;

  const doc = container.ownerDocument;
  container.replaceChildren();
  const cleanups = [];

  const shell = createSafeEl(doc, 'section', {
    className: 'gc-child-screen',
    attrs: { 'aria-label': 'Time for a break' },
  });
  applyThemeTokens(shell, theme);

  const bgPath = theme?.slots?.bg || 'assets/worlds/jungle/bg.svg';
  shell.append(
    createSafeEl(doc, 'img', {
      className: 'gc-world-bg',
      attrs: { src: resolveAssetSrc(bgPath, assetBase), alt: '', 'aria-hidden': 'true' },
    }),
  );

  const topbar = createSafeEl(doc, 'header', { className: 'gc-topbar' });
  topbar.append(
    createSafeEl(doc, 'span', {
      className: 'gc-progress-pill',
      text: 'All done for now',
    }),
  );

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
  topbar.append(grownUpsBtn);

  const goodbyeMessage = resolveNickname(
    'Great playing today, {name}! Time for a break.',
    profile?.nickname,
  );

  const stage = createSafeEl(doc, 'main', { className: 'gc-times-up-stage' });
  const card = createSafeEl(doc, 'div', { className: 'gc-times-up-card' });

  const buddyWrap = createSafeEl(doc, 'div', {
    className: 'gc-times-up-buddy',
    attrs: { 'aria-hidden': 'true' },
  });
  buddyWrap.append(createBuddyVisual(doc, profile, theme, catalog, assetBase));

  card.append(
    buddyWrap,
    createSafeEl(doc, 'h1', {
      className: 'gc-times-up-title',
      text: goodbyeMessage,
    }),
    createSafeEl(doc, 'p', {
      className: 'gc-times-up-note',
      text: 'Ask a grown-up if you want more play time.',
    }),
  );
  stage.append(card);

  const footer = createSafeEl(doc, 'footer', { className: 'gc-footer' });
  const strip = createSafeEl(doc, 'div', { className: 'gc-feedback-strip' });
  strip.append(
    createSafeEl(doc, 'p', {
      className: 'gc-feedback-text',
      text: 'All your progress is saved safely on this device.',
    }),
  );
  footer.append(strip);

  shell.append(topbar, stage, footer);
  container.append(shell);

  try {
    audio?.playEveryday?.('goodbye', goodbyeMessage);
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
