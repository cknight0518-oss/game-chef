import { getEffectiveLevelItems } from '../../engine/generator.js';
import {
  answerBossQuestion,
  createBossBattleState,
  dealPracticeRound,
} from '../../engine/mastery.js';
import { createSafeEl, resolveNickname, setSafeText } from '../safe-text.js';
import { mountCountStage } from './count-stage.js';
import { mountPickStage } from './pick-stage.js';
import {
  applyThemeTokens,
  createRunInstructionGate,
  formatDisplayLine,
  getPromptBarDisplay,
  resolveAssetSrc,
} from './shared.js';

function getRightAnswerText(levelType, item) {
  const data = item && typeof item.data === 'object' ? item.data : {};
  if (levelType === 'count') {
    return Number.isInteger(data.targetCount) ? String(data.targetCount) : '';
  }
  const choices = Array.isArray(data.choices) ? data.choices : [];
  const right = choices.find((c) => c && c.isCorrect === true);
  if (!right) {
    return '';
  }
  return right.label || right.artKey || right.id || '';
}

function getRightChoiceKey(levelType, item) {
  const data = item && typeof item.data === 'object' ? item.data : {};
  if (levelType === 'count') {
    return Number.isInteger(data.targetCount) ? data.targetCount : null;
  }
  const choices = Array.isArray(data.choices) ? data.choices : [];
  const right = choices.find((c) => c && c.isCorrect === true);
  return right ? right.id : null;
}

/**
 * C6 — Silly Jungle Boss Battle.
 * Deliberate exception to Section 7.3: ZERO hints and ZERO walkthroughs.
 */
export function mountBossBattle(container, props = {}) {
  const {
    boss,
    level,
    catalog = {},
    nickname = '',
    theme,
    assetBase = './',
    audio,
    parentReads: initialParentReads = false,
    onToggleParentReads,
    onBossWon,
    onPracticeFirst,
    onBack,
    isTimeUpPending,
    onTimeUp,
  } = props;

  const doc = container.ownerDocument;
  container.replaceChildren();

  let parentReads = Boolean(initialParentReads);
  let battleState = createBossBattleState(boss);
  let stageHandle = null;
  let questionLocked = false;
  let bossWonNotified = false;
  let outcomeShown = false;
  let currentSpokenPrompt = '';
  let deck = [];
  let deckIndex = 0;
  let seenIds = [];
  const allItems = getEffectiveLevelItems(level, catalog);
  const instructionGate = createRunInstructionGate(level?.type);
  const cleanups = [];

  const shell = createSafeEl(doc, 'section', {
    className: 'gc-play-shell',
    attrs: { 'aria-label': 'Boss battle' },
  });
  applyThemeTokens(shell, theme);

  const bgPath = theme?.slots?.bg || 'assets/worlds/jungle/bg.svg';
  shell.append(
    createSafeEl(doc, 'img', {
      className: 'gc-world-bg',
      attrs: { src: resolveAssetSrc(bgPath, assetBase), alt: '', 'aria-hidden': 'true' },
    }),
  );

  // Header stack: boss banner + prompt bar
  const headerStack = createSafeEl(doc, 'header', { className: 'gc-header-stack' });
  const bossBanner = createSafeEl(doc, 'div', { className: 'gc-boss-banner' });

  const bossIdentity = createSafeEl(doc, 'div', { className: 'gc-boss-identity' });
  if (typeof onBack === 'function') {
    const backBtn = createSafeEl(doc, 'button', {
      className: 'gc-icon-btn',
      text: '← Hub',
      attrs: { type: 'button' },
    });
    backBtn.addEventListener('click', onBack);
    cleanups.push(() => backBtn.removeEventListener('click', onBack));
    bossIdentity.append(backBtn);
  }

  const bossImgPath = theme?.slots?.bossDefault || 'assets/worlds/jungle/boss-dino.svg';
  const bossAvatar = createSafeEl(doc, 'div', {
    className: 'gc-boss-avatar',
    attrs: { 'aria-hidden': 'true' },
  });
  bossAvatar.append(
    createSafeEl(doc, 'img', {
      className: 'gc-visual-img',
      attrs: { src: resolveAssetSrc(bossImgPath, assetBase), alt: '' },
    }),
  );

  const bossNameEl = createSafeEl(doc, 'h1', {
    className: 'gc-boss-name',
    text: boss?.name || 'Jungle Boss',
  });
  bossIdentity.append(bossAvatar, bossNameEl);

  const heartsWrap = createSafeEl(doc, 'div', {
    className: 'gc-hearts',
    attrs: { 'aria-label': 'Hearts left' },
  });

  const progressWrap = createSafeEl(doc, 'div', { className: 'gc-boss-progress-wrap' });
  const progressBar = createSafeEl(doc, 'div', {
    className: 'gc-boss-progress-bar',
    attrs: { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(battleState.targetRight) },
  });
  const progressFill = createSafeEl(doc, 'div', { className: 'gc-boss-progress-fill' });
  progressBar.append(progressFill);
  const progressLabel = createSafeEl(doc, 'span', { className: 'gc-progress-pill' });
  progressWrap.append(progressBar, progressLabel);

  const parentReadsBtn = createSafeEl(doc, 'button', {
    className: 'gc-btn gc-btn-quiet',
    text: parentReads ? 'Parent Reads: ON' : 'Parent Reads',
    attrs: { type: 'button', 'aria-pressed': parentReads ? 'true' : 'false' },
  });
  let currentPromptInfo = { isMasked: false, displayText: '', spokenText: '', peekText: '' };
  let peekVisible = false;

  const promptBar = createSafeEl(doc, 'div', { className: 'gc-prompt-bar' });
  const repeatBtn = createSafeEl(doc, 'button', {
    className: 'gc-icon-btn gc-speaker-btn',
    text: '🔊 Repeat',
    attrs: { type: 'button', 'aria-label': 'Repeat question' },
  });
  const promptText = createSafeEl(doc, 'p', {
    className: 'gc-prompt-text',
    attrs: { 'aria-live': 'polite' },
  });
  const peekBtn = createSafeEl(doc, 'button', {
    className: 'gc-btn gc-btn-quiet gc-peek-btn',
    text: 'Show word',
    attrs: { type: 'button', hidden: '', 'aria-pressed': 'false' },
  });

  function syncPromptPeek() {
    const canPeek = parentReads && currentPromptInfo.isMasked && Boolean(currentPromptInfo.peekText);
    if (!canPeek) {
      peekVisible = false;
      peekBtn.setAttribute('hidden', '');
      peekBtn.setAttribute('aria-pressed', 'false');
      setSafeText(peekBtn, 'Show word');
      setSafeText(promptText, currentPromptInfo.displayText);
      return;
    }
    peekBtn.removeAttribute('hidden');
    peekBtn.setAttribute('aria-pressed', peekVisible ? 'true' : 'false');
    setSafeText(peekBtn, peekVisible ? 'Hide word' : 'Show word');
    setSafeText(promptText, peekVisible ? currentPromptInfo.peekText : currentPromptInfo.displayText);
  }

  const onPeekClick = () => {
    peekVisible = !peekVisible;
    syncPromptPeek();
  };
  peekBtn.addEventListener('click', onPeekClick);
  cleanups.push(() => peekBtn.removeEventListener('click', onPeekClick));

  const onParentReadsClick = () => {
    parentReads = !parentReads;
    setSafeText(parentReadsBtn, parentReads ? 'Parent Reads: ON' : 'Parent Reads');
    parentReadsBtn.setAttribute('aria-pressed', parentReads ? 'true' : 'false');
    if (parentReads) {
      audio?.stop?.();
    }
    syncPromptPeek();
    onToggleParentReads?.(parentReads);
  };
  parentReadsBtn.addEventListener('click', onParentReadsClick);
  cleanups.push(() => parentReadsBtn.removeEventListener('click', onParentReadsClick));

  bossBanner.append(bossIdentity, heartsWrap, progressWrap, parentReadsBtn);

  promptBar.append(repeatBtn, promptText, peekBtn);
  headerStack.append(bossBanner, promptBar);

  const onRepeat = () => {
    if (currentSpokenPrompt) {
      audio?.playPrompt?.(resolveNickname(currentSpokenPrompt, nickname));
    }
  };
  repeatBtn.addEventListener('click', onRepeat);
  cleanups.push(() => repeatBtn.removeEventListener('click', onRepeat));

  // Main Stage
  const stage = createSafeEl(doc, 'main', { className: 'gc-stage' });

  // Footer
  const footer = createSafeEl(doc, 'footer', { className: 'gc-footer' });
  const feedbackStrip = createSafeEl(doc, 'div', {
    className: 'gc-feedback-strip',
    attrs: { 'aria-live': 'polite' },
  });
  const feedbackText = createSafeEl(doc, 'p', { className: 'gc-feedback-text' });
  const nextBtn = createSafeEl(doc, 'button', {
    className: 'gc-btn gc-btn-primary',
    text: 'Next →',
    attrs: { type: 'button', hidden: '' },
  });
  feedbackStrip.append(feedbackText, nextBtn);
  footer.append(feedbackStrip);

  shell.append(headerStack, stage, footer);
  container.append(shell);

  function renderHud() {
    heartsWrap.replaceChildren();
    heartsWrap.setAttribute('aria-label', `${battleState.heartsLeft} of ${battleState.maxMisses} hearts left`);
    for (let i = 0; i < battleState.maxMisses; i += 1) {
      const heart = createSafeEl(doc, 'span', {
        className: i < battleState.heartsLeft ? 'gc-heart' : 'gc-heart is-lost',
        text: '❤️',
        attrs: { 'aria-hidden': 'true' },
      });
      heartsWrap.append(heart);
    }

    const pct = Math.min(100, Math.round((battleState.rightCount / battleState.targetRight) * 100));
    progressFill.style.width = `${pct}%`;
    progressBar.setAttribute('aria-valuenow', String(battleState.rightCount));
    setSafeText(progressLabel, `${battleState.rightCount} / ${battleState.targetRight}`);
  }

  function nextDeckItem() {
    if (deckIndex >= deck.length) {
      const dealt = dealPracticeRound(
        allItems,
        { seenItemIds: seenIds, missedItems: {} },
        { roundLength: Math.max(battleState.targetRight + battleState.maxMisses, 10) },
      );
      deck = dealt.roundItems;
      seenIds = dealt.nextSeenItemIds;
      deckIndex = 0;
    }
    const item = deck[deckIndex];
    deckIndex += 1;
    return item;
  }

  function renderOutcome(outcome) {
    outcomeShown = true;
    audio?.stop?.();
    stageHandle?.destroy?.();
    stageHandle = null;
    nextBtn.setAttribute('hidden', '');

    const isWin = outcome === 'won';
    const rawLine = isWin
      ? boss?.winLine || 'Hooray, {name}! You beat the boss!'
      : boss?.kindLossLine || 'Tee-hee! Tap Try Again and get me next time, {name}!';
    const resolvedSpoken = resolveNickname(rawLine, nickname);
    const displayLine = formatDisplayLine(rawLine, nickname);

    currentSpokenPrompt = rawLine;
    currentPromptInfo = {
      isMasked: false,
      displayText: displayLine,
      spokenText: resolvedSpoken,
      peekText: '',
    };
    peekVisible = false;
    syncPromptPeek();
    feedbackStrip.classList.remove('is-encourage', 'is-success');
    feedbackStrip.classList.add(isWin ? 'is-success' : 'is-encourage');
    setSafeText(
      feedbackText,
      isWin
        ? 'You did it! You can replay this boss anytime.'
        : 'No lost progress — your boss stays unlocked! Try again right away!',
    );

    if (!parentReads) {
      audio?.playBoss?.(battleState.bossId, isWin ? 'win' : 'kindLoss', resolvedSpoken);
    }
    if (isWin && !bossWonNotified) {
      bossWonNotified = true;
      onBossWon?.();
    }

    const card = createSafeEl(doc, 'div', { className: 'gc-outcome-card' });
    const avatar = createSafeEl(doc, 'div', {
      className: 'gc-outcome-avatar',
      attrs: { 'aria-hidden': 'true' },
    });
    avatar.append(
      createSafeEl(doc, 'img', {
        className: 'gc-visual-img',
        attrs: { src: resolveAssetSrc(bossImgPath, assetBase), alt: '' },
      }),
    );

    const title = createSafeEl(doc, 'h2', {
      className: 'gc-outcome-title',
      text: isWin ? `You Beat ${battleState.name}!` : `${battleState.name} Giggled Away!`,
    });
    const line = createSafeEl(doc, 'p', {
      className: 'gc-outcome-line',
      text: displayLine,
    });

    const actions = createSafeEl(doc, 'div', { className: 'gc-outcome-actions' });

    if (isWin) {
      const replayBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-sun',
        text: 'Play Again',
        attrs: { type: 'button' },
      });
      const handleReplay = () => {
        if (typeof isTimeUpPending === 'function' && isTimeUpPending()) {
          audio?.stop?.();
          onTimeUp?.();
          return;
        }
        startFreshBattle();
      };
      replayBtn.addEventListener('click', handleReplay);
      cleanups.push(() => replayBtn.removeEventListener('click', handleReplay));
      actions.append(replayBtn);

      if (typeof onBack === 'function') {
        const hubBtn = createSafeEl(doc, 'button', {
          className: 'gc-btn gc-btn-secondary',
          text: 'Back to Hub',
          attrs: { type: 'button' },
        });
        hubBtn.addEventListener('click', onBack);
        cleanups.push(() => hubBtn.removeEventListener('click', onBack));
        actions.append(hubBtn);
      }
    } else {
      // Painless 3rd-miss loss: big Try Again + smaller Practice First beside it
      const tryAgainBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-primary',
        text: 'Try Again',
        attrs: { type: 'button' },
      });
      const handleTryAgain = () => {
        if (typeof isTimeUpPending === 'function' && isTimeUpPending()) {
          audio?.stop?.();
          onTimeUp?.();
          return;
        }
        startFreshBattle();
      };
      tryAgainBtn.addEventListener('click', handleTryAgain);
      cleanups.push(() => tryAgainBtn.removeEventListener('click', handleTryAgain));
      actions.append(tryAgainBtn);

      if (typeof onPracticeFirst === 'function') {
        const practiceBtn = createSafeEl(doc, 'button', {
          className: 'gc-btn gc-btn-secondary',
          text: 'Practice First',
          attrs: { type: 'button' },
        });
        practiceBtn.addEventListener('click', onPracticeFirst);
        cleanups.push(() => practiceBtn.removeEventListener('click', onPracticeFirst));
        actions.append(practiceBtn);
      }
    }

    card.append(avatar, title, line, actions);
    stage.replaceChildren(card);
  }

  function handleAnswer(item, isCorrect, tappedKey) {
    // Ignore rapid taps after answer or after win/loss
    if (questionLocked || battleState.status !== 'active') {
      return;
    }
    questionLocked = true;
    stageHandle?.setDisabled?.(true);

    const rightAnswerText = getRightAnswerText(level?.type, item);
    const result = answerBossQuestion(battleState, {
      isCorrect,
      rightAnswerText,
      why: item?.why || '',
    });
    battleState = result.state;
    renderHud();

    if (battleState.status === 'won' && !bossWonNotified) {
      bossWonNotified = true;
      onBossWon?.();
    }

    const rightKey = getRightChoiceKey(level?.type, item);
    if (isCorrect) {
      stageHandle?.markChoice?.(tappedKey, 'correct');
      feedbackStrip.classList.remove('is-encourage');
      feedbackStrip.classList.add('is-success');
      const whyLine = item?.why || 'Awesome!';
      setSafeText(feedbackText, formatDisplayLine(whyLine, nickname));
      if (!parentReads) {
        const spokenWhy = resolveNickname(whyLine, nickname);
        if (typeof audio?.playCorrect === 'function') {
          audio.playCorrect(spokenWhy);
        } else {
          audio?.playEveryday?.('cheer', spokenWhy);
        }
      }
    } else {
      stageHandle?.markChoice?.(tappedKey, 'missed');
      if (rightKey !== null) {
        stageHandle?.markChoice?.(rightKey, 'correct');
      }
      bossAvatar.classList.remove('is-giggling');
      void bossAvatar.offsetWidth;
      bossAvatar.classList.add('is-giggling');

      feedbackStrip.classList.remove('is-success');
      feedbackStrip.classList.add('is-encourage');
      const whyLine = item?.why || (rightAnswerText ? `The right answer is ${rightAnswerText}!` : 'Good try!');
      setSafeText(feedbackText, `Tee-hee! ${formatDisplayLine(whyLine, nickname)}`);
      if (!parentReads) {
        audio?.playPrompt?.(resolveNickname(whyLine, nickname));
      }
    }

    if (battleState.status === 'won' || battleState.status === 'kind-loss') {
      setSafeText(nextBtn, battleState.status === 'won' ? 'See Victory! →' : 'See Result →');
    } else {
      setSafeText(nextBtn, 'Next →');
    }
    nextBtn.removeAttribute('hidden');
  }

  function renderQuestion() {
    stageHandle?.destroy?.();
    stageHandle = null;
    questionLocked = false;
    bossAvatar.classList.remove('is-giggling');

    if (battleState.status === 'won' || battleState.status === 'kind-loss') {
      renderOutcome(battleState.status);
      return;
    }

    const item = nextDeckItem();
    if (!item) {
      renderOutcome('won');
      return;
    }

    currentSpokenPrompt = item.speak || level?.promptSpeak || '';
    currentPromptInfo = getPromptBarDisplay(item, level?.promptSpeak || '', nickname);
    peekVisible = false;
    syncPromptPeek();
    feedbackStrip.classList.remove('is-success', 'is-encourage');
    setSafeText(feedbackText, `${battleState.name} is watching — tap your answer!`);
    nextBtn.setAttribute('hidden', '');

    if (!parentReads && currentSpokenPrompt && instructionGate.shouldAutoSpeak(currentSpokenPrompt)) {
      audio?.playPrompt?.(resolveNickname(currentSpokenPrompt, nickname));
    }

    if (level?.type === 'count') {
      stageHandle = mountCountStage(stage, {
        item,
        catalog,
        assetBase,
        onSelectChoice(num) {
          handleAnswer(item, num === item.data?.targetCount, num);
        },
      });
    } else {
      stageHandle = mountPickStage(stage, {
        item,
        catalog,
        assetBase,
        onSelectChoice(choice) {
          handleAnswer(item, choice?.isCorrect === true, choice?.id);
        },
      });
    }
  }

  const onNextClick = () => {
    if (outcomeShown || (!questionLocked && battleState.status === 'active')) {
      return;
    }
    audio?.stop?.();
    if (battleState.status === 'won' || battleState.status === 'kind-loss') {
      renderOutcome(battleState.status);
      return;
    }
    if (typeof isTimeUpPending === 'function' && isTimeUpPending()) {
      onTimeUp?.();
      return;
    }
    renderQuestion();
  };
  nextBtn.addEventListener('click', onNextClick);
  cleanups.push(() => nextBtn.removeEventListener('click', onNextClick));

  function startFreshBattle() {
    audio?.stop?.();
    instructionGate.reset();
    battleState = createBossBattleState(boss);
    questionLocked = false;
    bossWonNotified = false;
    outcomeShown = false;
    deck = [];
    deckIndex = 0;
    renderHud();

    // Render intro card with Boss intro line + Start Battle button
    stageHandle?.destroy?.();
    stageHandle = null;
    nextBtn.setAttribute('hidden', '');

    const introRaw = boss?.introLine || "Roar-hee-hee! Let's play, {name}!";
    const introSpoken = resolveNickname(introRaw, nickname);
    const introDisplay = formatDisplayLine(introRaw, nickname);
    currentSpokenPrompt = introRaw;
    currentPromptInfo = {
      isMasked: false,
      displayText: introDisplay,
      spokenText: introSpoken,
      peekText: '',
    };
    peekVisible = false;
    syncPromptPeek();
    feedbackStrip.classList.remove('is-success');
    feedbackStrip.classList.add('is-encourage');
    setSafeText(
      feedbackText,
      `Get ${battleState.targetRight} right to win! You have ${battleState.maxMisses} gentle hearts.`,
    );

    if (!parentReads) {
      audio?.playBoss?.(battleState.bossId, 'intro', introSpoken);
    }

    const card = createSafeEl(doc, 'div', { className: 'gc-outcome-card' });
    const avatar = createSafeEl(doc, 'div', {
      className: 'gc-outcome-avatar',
      attrs: { 'aria-hidden': 'true' },
    });
    avatar.append(
      createSafeEl(doc, 'img', {
        className: 'gc-visual-img',
        attrs: { src: resolveAssetSrc(bossImgPath, assetBase), alt: '' },
      }),
    );

    const title = createSafeEl(doc, 'h2', {
      className: 'gc-outcome-title',
      text: `${battleState.name} Challenge!`,
    });
    const line = createSafeEl(doc, 'p', {
      className: 'gc-outcome-line',
      text: introDisplay,
    });
    const startBtn = createSafeEl(doc, 'button', {
      className: 'gc-btn gc-btn-sun',
      text: 'Start Boss Battle!',
      attrs: { type: 'button' },
    });
    const handleStart = () => {
      audio?.stop?.();
      renderQuestion();
    };
    startBtn.addEventListener('click', handleStart);
    cleanups.push(() => startBtn.removeEventListener('click', handleStart));

    card.append(avatar, title, line, startBtn);
    stage.replaceChildren(card);
  }

  startFreshBattle();

  return {
    destroy() {
      audio?.stop?.();
      stageHandle?.destroy?.();
      for (const off of cleanups) {
        off();
      }
      container.replaceChildren();
    },
  };
}
