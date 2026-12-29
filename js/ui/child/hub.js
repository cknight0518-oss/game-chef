import {
  MASTERY_THRESHOLD,
  MASTERY_WINDOW,
  isLevelMastered,
  isPhaseBossUnlocked,
} from '../../engine/mastery.js';
import { createSafeEl, resolveNickname } from '../safe-text.js';
import { applyThemeTokens, resolveAssetSrc } from './shared.js';

/**
 * C2 — Single-Level Jungle Hub (Phase 1a, no world map).
 */
export function mountChildHub(container, props = {}) {
  const {
    game,
    levelStatsById = {},
    nickname = '',
    theme,
    assetBase = './',
    audio = null,
    parentReads = false,
    onPlayLevel,
    onStartBoss,
    onBack,
  } = props;

  const doc = container.ownerDocument;
  container.replaceChildren();

  const phase = Array.isArray(game?.phases) ? game.phases[0] : null;
  const level = Array.isArray(phase?.levels) ? phase.levels[0] : null;
  const boss = phase?.boss || null;
  const levelStats = (level && levelStatsById[level.id]) || null;

  const recentWindow = Array.isArray(levelStats?.firstTryWindow)
    ? levelStats.firstTryWindow.slice(-MASTERY_WINDOW)
    : [];
  const firstTryRight = recentWindow.filter(Boolean).length;
  const mastered = isLevelMastered(levelStats);
  const bossUnlocked = phase ? isPhaseBossUnlocked(phase, levelStatsById) : false;
  const bossCleared = Boolean(levelStats?.bossCleared);

  const shell = createSafeEl(doc, 'section', {
    className: 'gc-play-shell',
    attrs: { 'aria-label': 'Game hub' },
  });
  applyThemeTokens(shell, theme);

  const bgPath = theme?.slots?.bg || 'assets/worlds/jungle/bg.svg';
  const bgImg = createSafeEl(doc, 'img', {
    className: 'gc-world-bg',
    attrs: { src: resolveAssetSrc(bgPath, assetBase), alt: '', 'aria-hidden': 'true' },
  });
  shell.append(bgImg);

  const cleanups = [];

  // Top bar
  const topbar = createSafeEl(doc, 'header', { className: 'gc-topbar' });
  const leftGroup = createSafeEl(doc, 'div', { className: 'gc-topbar-group' });
  if (typeof onBack === 'function') {
    const backBtn = createSafeEl(doc, 'button', {
      className: 'gc-icon-btn',
      text: '← Back',
      attrs: { type: 'button' },
    });
    backBtn.addEventListener('click', onBack);
    cleanups.push(() => backBtn.removeEventListener('click', onBack));
    leftGroup.append(backBtn);
  }
  const worldBadge = createSafeEl(doc, 'span', {
    className: 'gc-progress-pill',
    text: theme?.name || 'Jungle World',
  });
  leftGroup.append(worldBadge);
  topbar.append(leftGroup);

  const masteryPill = createSafeEl(doc, 'span', {
    className: 'gc-progress-pill',
    text: mastered
      ? '⭐ Level Mastered!'
      : `${firstTryRight} / ${MASTERY_WINDOW} first tries`,
  });
  topbar.append(masteryPill);

  // Main hub area
  const main = createSafeEl(doc, 'main', { className: 'gc-hub-main' });

  const hero = createSafeEl(doc, 'div', { className: 'gc-hub-hero' });
  const buddyFrame = createSafeEl(doc, 'div', {
    className: 'gc-buddy-frame',
    attrs: { 'aria-hidden': 'true' },
  });
  const buddyPath = theme?.slots?.buddy || 'assets/worlds/jungle/buddy.svg';
  const buddyImg = createSafeEl(doc, 'img', {
    className: 'gc-visual-img',
    attrs: { src: resolveAssetSrc(buddyPath, assetBase), alt: '' },
  });
  buddyFrame.append(buddyImg);

  const heroCopy = createSafeEl(doc, 'div');
  const titleEl = createSafeEl(doc, 'h1', {
    className: 'gc-hub-title',
    text: game?.title || 'Jungle Adventure',
  });
  const greetingText = resolveNickname(
    bossUnlocked
      ? 'Way to go, {name}! Tap Battle Boss to play!'
      : 'Hi, {name}! Tap Play to start your adventure!',
    nickname,
  );
  const subEl = createSafeEl(doc, 'p', {
    className: 'gc-hub-sub',
    text: greetingText,
  });
  heroCopy.append(titleEl, subEl);
  hero.append(buddyFrame, heroCopy);

  const cards = createSafeEl(doc, 'div', { className: 'gc-hub-cards' });

  // Level Card (visual play badge + progress meter)
  const levelCard = createSafeEl(doc, 'div', { className: 'gc-hub-card is-ready' });
  const levelHead = createSafeEl(doc, 'div');
  const levelRow = createSafeEl(doc, 'div', { className: 'gc-hub-boss-row' });
  const playThumb = createSafeEl(doc, 'div', {
    className: 'gc-hub-play-thumb',
    text: mastered ? '⭐' : '▶',
    attrs: { 'aria-hidden': 'true' },
  });
  const levelCopy = createSafeEl(doc, 'div');
  const levelTitle = createSafeEl(doc, 'h2', {
    className: 'gc-hub-card-title',
    text: level?.title || 'Level 1',
  });
  const meterPct = mastered
    ? 100
    : Math.min(100, Math.round((firstTryRight / MASTERY_THRESHOLD) * 100));
  const levelGoalText = mastered
    ? `Mastered! (${firstTryRight} / ${MASTERY_WINDOW} recent first tries)`
    : `${firstTryRight} / ${MASTERY_WINDOW} first tries (need ${MASTERY_THRESHOLD} to unlock boss)`;
  const levelSub = createSafeEl(doc, 'p', {
    className: 'gc-hub-sub',
    text: levelGoalText,
  });
  levelCopy.append(levelTitle, levelSub);
  levelRow.append(playThumb, levelCopy);

  const meter = createSafeEl(doc, 'div', {
    className: 'gc-hub-meter',
    attrs: { role: 'progressbar', 'aria-valuenow': String(meterPct), 'aria-valuemin': '0', 'aria-valuemax': '100' },
  });
  const meterFill = createSafeEl(doc, 'div', { className: 'gc-hub-meter-fill' });
  meterFill.style.width = `${meterPct}%`;
  meter.append(meterFill);
  levelHead.append(levelRow, meter);

  const playBtn = createSafeEl(doc, 'button', {
    className: 'gc-btn gc-btn-primary',
    text: mastered ? '▶ Practice Level' : '▶ Play Level',
    attrs: { type: 'button' },
  });
  const handlePlay = () => {
    if (level) {
      onPlayLevel?.(level);
    }
  };
  playBtn.addEventListener('click', handlePlay);
  cleanups.push(() => playBtn.removeEventListener('click', handlePlay));
  levelCard.append(levelHead, playBtn);

  // Boss Card (visual padlock overlay when locked)
  const bossCard = createSafeEl(doc, 'div', {
    className: bossUnlocked ? 'gc-hub-card is-boss-unlocked' : 'gc-hub-card is-boss-locked',
  });
  const bossHead = createSafeEl(doc, 'div');
  const bossRow = createSafeEl(doc, 'div', { className: 'gc-hub-boss-row' });
  const bossThumb = createSafeEl(doc, 'div', {
    className: bossUnlocked ? 'gc-hub-boss-thumb' : 'gc-hub-boss-thumb is-locked',
    attrs: { 'aria-hidden': 'true' },
  });
  const bossImgPath = theme?.slots?.bossDefault || 'assets/worlds/jungle/boss-dino.svg';
  const bossImg = createSafeEl(doc, 'img', {
    className: 'gc-visual-img',
    attrs: { src: resolveAssetSrc(bossImgPath, assetBase), alt: '' },
  });
  bossThumb.append(bossImg);
  if (!bossUnlocked) {
    bossThumb.append(
      createSafeEl(doc, 'span', {
        className: 'gc-hub-lock-badge',
        text: '🔒',
        attrs: { 'aria-hidden': 'true' },
      }),
    );
  }

  const bossCopy = createSafeEl(doc, 'div');
  const bossName = createSafeEl(doc, 'h2', {
    className: 'gc-hub-card-title',
    text: boss?.name || 'Jungle Boss',
  });
  const bossStatusText = !bossUnlocked
    ? `Locked — earn ${MASTERY_THRESHOLD} / ${MASTERY_WINDOW} first tries first`
    : bossCleared
      ? 'Boss beaten! Ready to play again anytime.'
      : 'Boss Ready! 10 right to win, 3 gentle hearts.';
  const bossSub = createSafeEl(doc, 'p', {
    className: 'gc-hub-sub',
    text: bossStatusText,
  });
  bossCopy.append(bossName, bossSub);
  bossRow.append(bossThumb, bossCopy);
  bossHead.append(bossRow);

  const bossBtn = createSafeEl(doc, 'button', {
    className: bossUnlocked ? 'gc-btn gc-btn-sun' : 'gc-btn gc-btn-secondary',
    text: !bossUnlocked ? '🔒 Boss Locked' : bossCleared ? '🏆 Beat Again!' : '⭐ Boss Ready!',
    attrs: { type: 'button' },
  });
  bossBtn.disabled = !bossUnlocked || !boss;
  const handleBoss = () => {
    if (bossUnlocked && boss) {
      onStartBoss?.(phase, boss);
    }
  };
  bossBtn.addEventListener('click', handleBoss);
  cleanups.push(() => bossBtn.removeEventListener('click', handleBoss));
  bossCard.append(bossHead, bossBtn);

  cards.append(levelCard, bossCard);
  main.append(hero, cards);

  // Calm footer strip
  const footer = createSafeEl(doc, 'footer', { className: 'gc-footer' });
  const hintStrip = createSafeEl(doc, 'div', {
    className: 'gc-feedback-strip',
  });
  const footerText = createSafeEl(doc, 'p', {
    className: 'gc-feedback-text',
    text: bossUnlocked
      ? 'Tap Boss Ready to battle, or Practice Level anytime.'
      : 'Tap Play Level to start with a quick 3-step lesson!',
  });
  hintStrip.append(footerText);
  footer.append(hintStrip);

  shell.append(topbar, main, footer);
  container.append(shell);

  if (!parentReads && greetingText) {
    audio?.playPrompt?.(greetingText);
  }

  return {
    destroy() {
      for (const off of cleanups) {
        off();
      }
      container.replaceChildren();
    },
  };
}
