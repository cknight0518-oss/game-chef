import { getEffectiveLevelItems } from '../../engine/generator.js';
import {
  MASTERY_THRESHOLD,
  MASTERY_WINDOW,
  ROUND_LENGTH,
  createInitialLevelStats,
  dealPracticeRound,
  isLevelMastered,
  recordPracticeAnswer,
} from '../../engine/mastery.js';
import { buildWalkthrough } from '../../engine/walkthrough.js';
import { createSafeEl, resolveNickname, setSafeText } from '../safe-text.js';
import { mountCountStage } from './count-stage.js';
import { mountPickStage } from './pick-stage.js';
import {
  applyThemeTokens,
  createRunInstructionGate,
  formatDisplayLine,
  getPostLessonSuppressedPrompt,
  getPromptBarDisplay,
  resolveAssetSrc,
  runWalkthroughSequence,
} from './shared.js';

/**
 * C5 — Locked 100dvh Zero-Scroll Practice Question Screen.
 */
export function mountPlayScreen(container, props = {}) {
  const {
    level,
    catalog = {},
    levelStats: initialStats,
    nickname = '',
    theme,
    assetBase = './',
    audio,
    parentReads: initialParentReads = false,
    lessonCompletedAloud = false,
    roundLength = ROUND_LENGTH,
    initialItems = null,
    onToggleParentReads,
    onSaveProgress,
    onRoundComplete,
    onStartBoss,
    onBack,
    isTimeUpPending,
    onTimeUp,
  } = props;

  const doc = container.ownerDocument;
  container.replaceChildren();

  let parentReads = Boolean(initialParentReads);
  let stats = initialStats ? { ...createInitialLevelStats(), ...initialStats } : createInitialLevelStats();
  let stageHandle = null;
  let timers = [];
  let waitCancels = [];
  let walkthroughGen = 0;
  let destroyed = false;

  const allItems = getEffectiveLevelItems(level, catalog);
  const instructionGate = createRunInstructionGate(level?.type);
  if (lessonCompletedAloud) {
    const suppressed = getPostLessonSuppressedPrompt(level, allItems);
    if (suppressed) {
      instructionGate.markSpoken(suppressed);
    }
  }
  let roundItems = [];
  let nextSeenAfterRound = [];
  let questionIndex = 0;
  let missesOnCurrent = 0;
  let walkthroughActive = false;
  let questionCompleted = false;
  let currentSpokenPrompt = '';

  const clearTimers = () => {
    walkthroughGen += 1;
    for (const id of timers) {
      clearTimeout(id);
    }
    timers = [];
    const cancels = waitCancels;
    waitCancels = [];
    for (const cancel of cancels) {
      cancel();
    }
  };

  const waitCancellable = (ms) =>
    new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) {
          return;
        }
        done = true;
        clearTimeout(id);
        timers = timers.filter((t) => t !== id);
        waitCancels = waitCancels.filter((fn) => fn !== finish);
        resolve();
      };
      const id = setTimeout(finish, ms);
      timers.push(id);
      waitCancels.push(finish);
    });

  const shell = createSafeEl(doc, 'section', {
    className: 'gc-play-shell',
    attrs: { 'aria-label': 'Practice question' },
  });
  applyThemeTokens(shell, theme);

  const bgPath = theme?.slots?.bg || 'assets/worlds/jungle/bg.svg';
  shell.append(
    createSafeEl(doc, 'img', {
      className: 'gc-world-bg',
      attrs: { src: resolveAssetSrc(bgPath, assetBase), alt: '', 'aria-hidden': 'true' },
    }),
  );

  // Header
  const headerStack = createSafeEl(doc, 'header', { className: 'gc-header-stack' });
  const topbar = createSafeEl(doc, 'div', { className: 'gc-topbar' });
  const leftGroup = createSafeEl(doc, 'div', { className: 'gc-topbar-group' });
  const cleanups = [];

  if (typeof onBack === 'function') {
    const backBtn = createSafeEl(doc, 'button', {
      className: 'gc-icon-btn',
      text: '← Hub',
      attrs: { type: 'button' },
    });
    backBtn.addEventListener('click', onBack);
    cleanups.push(() => backBtn.removeEventListener('click', onBack));
    leftGroup.append(backBtn);
  }

  const questionPill = createSafeEl(doc, 'span', { className: 'gc-progress-pill' });
  const masteryPill = createSafeEl(doc, 'span', { className: 'gc-progress-pill' });
  leftGroup.append(questionPill, masteryPill);

  const rightGroup = createSafeEl(doc, 'div', { className: 'gc-topbar-group' });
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
  rightGroup.append(parentReadsBtn);

  topbar.append(leftGroup, rightGroup);

  promptBar.append(repeatBtn, promptText, peekBtn);
  headerStack.append(topbar, promptBar);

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
  const parentConfirmRow = createSafeEl(doc, 'div', {
    className: 'gc-parent-confirm-row',
    attrs: { hidden: '' },
  });
  const confirmYesBtn = createSafeEl(doc, 'button', {
    className: 'gc-btn gc-btn-primary',
    text: 'They read it!',
    attrs: { type: 'button' },
  });
  const confirmRetryBtn = createSafeEl(doc, 'button', {
    className: 'gc-btn gc-btn-secondary',
    text: "Let's practice it again",
    attrs: { type: 'button' },
  });
  parentConfirmRow.append(confirmYesBtn, confirmRetryBtn);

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

  footer.append(parentConfirmRow, feedbackStrip);
  shell.append(headerStack, stage, footer);
  container.append(shell);

  function updateMasteryPill() {
    const mastered = isLevelMastered(stats);
    const recent = Array.isArray(stats.firstTryWindow)
      ? stats.firstTryWindow.slice(-MASTERY_WINDOW)
      : [];
    const rightCount = recent.filter(Boolean).length;
    setSafeText(
      masteryPill,
      mastered ? 'Mastered!' : `${rightCount} / ${MASTERY_WINDOW} (${MASTERY_THRESHOLD} for boss)`,
    );
  }

  function dealNewRound(customItems = null) {
    if (Array.isArray(customItems) && customItems.length > 0) {
      roundItems = customItems.slice();
      nextSeenAfterRound = Array.isArray(stats.seenItemIds) ? stats.seenItemIds.slice() : [];
    } else {
      const dealt = dealPracticeRound(allItems, stats, { roundLength });
      roundItems = dealt.roundItems;
      nextSeenAfterRound = dealt.nextSeenItemIds;
    }
    questionIndex = 0;
  }

  function persistAnswer(item, firstTryCorrect) {
    const updated = recordPracticeAnswer(stats, {
      itemId: item.id,
      firstTryCorrect,
    });
    const seen = new Set(Array.isArray(updated.seenItemIds) ? updated.seenItemIds : []);
    if (item && typeof item.id === 'string' && item.id) {
      seen.add(item.id);
    }
    stats = {
      ...updated,
      seenItemIds: Array.from(seen),
    };
    updateMasteryPill();
    onSaveProgress?.(stats);
  }

  function runWalkthrough(item, introPromise = null) {
    clearTimers();
    const myGen = walkthroughGen;
    walkthroughActive = true;
    const plan = buildWalkthrough(level?.type, item);
    const steps = Array.isArray(plan?.steps) ? plan.steps : [];

    stageHandle?.clearCountHighlights?.();

    const isCancelled = () => destroyed || questionCompleted || myGen !== walkthroughGen;

    void runWalkthroughSequence({
      steps,
      levelType: level?.type,
      parentReads,
      introPromise,
      isCancelled,
      waitFn: waitCancellable,
      onStep(step, _idx, isFinal) {
        if (typeof step.countIndex === 'number') {
          stageHandle?.highlightCountIndex?.(step.countIndex);
        }
        if (step.highlightTarget) {
          stageHandle?.highlightTarget?.(step.highlightTarget);
        }
        if (step.speak) {
          const displayLine = formatDisplayLine(step.speak, nickname);
          setSafeText(
            feedbackText,
            isFinal ? `${displayLine} Tap the glowing answer to finish!` : displayLine,
          );
        }
      },
      speakStep(text) {
        if (parentReads || !audio?.playPrompt) {
          return Promise.resolve();
        }
        return Promise.resolve(audio.playPrompt(resolveNickname(text, nickname)));
      },
    });
  }

  function handleCorrect(item, choiceKey) {
    if (questionCompleted) {
      return;
    }
    clearTimers();
    questionCompleted = true;
    walkthroughActive = false;

    const firstTryCorrect = missesOnCurrent === 0;
    persistAnswer(item, firstTryCorrect);

    if (choiceKey !== undefined && choiceKey !== null) {
      stageHandle?.markChoice?.(choiceKey, 'correct');
    }
    stageHandle?.setDisabled?.(true);
    parentConfirmRow.setAttribute('hidden', '');

    feedbackStrip.classList.remove('is-encourage');
    feedbackStrip.classList.add('is-success');
    const whyText = item.why || 'Great job!';
    setSafeText(feedbackText, formatDisplayLine(whyText, nickname));
    setSafeText(
      nextBtn,
      questionIndex + 1 >= roundItems.length ? 'Finish Round →' : 'Next →',
    );
    nextBtn.removeAttribute('hidden');

    if (!parentReads) {
      const spokenWhy = resolveNickname(whyText, nickname);
      if (typeof audio?.playCorrect === 'function') {
        audio.playCorrect(spokenWhy);
      } else {
        audio?.playEveryday?.('cheer', spokenWhy);
      }
    }
  }

  function handleMiss(item, choiceKey) {
    if (questionCompleted) {
      return;
    }
    missesOnCurrent += 1;
    if (choiceKey !== undefined && choiceKey !== null) {
      stageHandle?.markChoice?.(choiceKey, 'missed');
    }
    feedbackStrip.classList.remove('is-success');
    feedbackStrip.classList.add('is-encourage');

    if (missesOnCurrent === 1) {
      const hintText = item.hint || 'Good try! Look closely and try again.';
      setSafeText(feedbackText, formatDisplayLine(hintText, nickname));
      if (!parentReads) {
        audio?.playEveryday?.('encourage', resolveNickname(hintText, nickname));
      }
      return;
    }

    // 2nd+ miss: app-written walkthrough + wait for child finish tap
    if (!walkthroughActive) {
      const introLine = "Let's do this one together!";
      setSafeText(feedbackText, introLine);
      const introPromise =
        !parentReads && audio?.playEveryday
          ? Promise.resolve(audio.playEveryday('encourage', introLine))
          : null;
      runWalkthrough(item, introPromise);
    }
  }

  const onConfirmYes = () => {
    const item = roundItems[questionIndex];
    if (!item || item.parentConfirm !== true || questionCompleted) {
      return;
    }
    handleCorrect(item, null);
  };
  const onConfirmRetry = () => {
    const item = roundItems[questionIndex];
    if (!item || item.parentConfirm !== true || questionCompleted) {
      return;
    }
    handleMiss(item, null);
  };
  confirmYesBtn.addEventListener('click', onConfirmYes);
  confirmRetryBtn.addEventListener('click', onConfirmRetry);
  cleanups.push(() => {
    confirmYesBtn.removeEventListener('click', onConfirmYes);
    confirmRetryBtn.removeEventListener('click', onConfirmRetry);
  });

  function renderRoundSummary() {
    clearTimers();
    audio?.stop?.();
    stageHandle?.destroy?.();
    stageHandle = null;

    // Sync full round seenItemIds
    stats = {
      ...stats,
      seenItemIds: nextSeenAfterRound.slice(),
    };
    onSaveProgress?.(stats);

    const mastered = isLevelMastered(stats);
    const cheerLine = resolveNickname(
      mastered
        ? 'Awesome job, {name}! You mastered this level and unlocked the boss!'
        : 'Way to go, {name}! You finished the round!',
      nickname,
    );

    currentSpokenPrompt = cheerLine;
    currentPromptInfo = { isMasked: false, displayText: cheerLine, spokenText: cheerLine, peekText: '' };
    peekVisible = false;
    setSafeText(questionPill, 'Round Complete!');
    syncPromptPeek();
    promptBar.removeAttribute('hidden');
    parentConfirmRow.setAttribute('hidden', '');
    nextBtn.setAttribute('hidden', '');
    feedbackStrip.classList.remove('is-encourage');
    feedbackStrip.classList.add('is-success');
    setSafeText(
      feedbackText,
      mastered
        ? 'The Jungle Boss is ready whenever you are!'
        : 'Play another quick round to get closer to the boss!',
    );

    if (!parentReads) {
      audio?.playEveryday?.('cheer', cheerLine);
    }

    const card = createSafeEl(doc, 'div', { className: 'gc-outcome-card' });
    const buddyWrap = createSafeEl(doc, 'div', {
      className: 'gc-outcome-avatar',
      attrs: { 'aria-hidden': 'true' },
    });
    const buddyPath = theme?.slots?.buddy || 'assets/worlds/jungle/buddy.svg';
    buddyWrap.append(
      createSafeEl(doc, 'img', {
        className: 'gc-visual-img',
        attrs: { src: resolveAssetSrc(buddyPath, assetBase), alt: '' },
      }),
    );

    const title = createSafeEl(doc, 'h2', {
      className: 'gc-outcome-title',
      text: mastered ? 'Boss Unlocked!' : 'Round Clear!',
    });
    const desc = createSafeEl(doc, 'p', {
      className: 'gc-outcome-line',
      text: cheerLine,
    });

    const actions = createSafeEl(doc, 'div', { className: 'gc-outcome-actions' });

    if (mastered && typeof onStartBoss === 'function') {
      const bossBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-sun',
        text: 'Battle Boss!',
        attrs: { type: 'button' },
      });
      const handleBossClick = () => onStartBoss(stats);
      bossBtn.addEventListener('click', handleBossClick);
      cleanups.push(() => bossBtn.removeEventListener('click', handleBossClick));
      actions.append(bossBtn);
    }

    const againBtn = createSafeEl(doc, 'button', {
      className: 'gc-btn gc-btn-primary',
      text: 'Play Another Round',
      attrs: { type: 'button' },
    });
    const handleAgain = () => {
      instructionGate.reset();
      dealNewRound(null);
      renderQuestion();
    };
    againBtn.addEventListener('click', handleAgain);
    cleanups.push(() => againBtn.removeEventListener('click', handleAgain));
    actions.append(againBtn);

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

    card.append(buddyWrap, title, desc, actions);
    stage.replaceChildren(card);
    onRoundComplete?.(stats);
  }

  function renderQuestion() {
    clearTimers();
    audio?.stop?.();
    stageHandle?.destroy?.();
    stageHandle = null;

    if (questionIndex >= roundItems.length) {
      renderRoundSummary();
      return;
    }

    const item = roundItems[questionIndex];
    missesOnCurrent = 0;
    walkthroughActive = false;
    questionCompleted = false;
    currentSpokenPrompt = item?.speak || level?.promptSpeak || '';
    currentPromptInfo = getPromptBarDisplay(item, level?.promptSpeak || '', nickname);
    peekVisible = false;

    setSafeText(questionPill, `Question ${questionIndex + 1} / ${roundItems.length}`);
    updateMasteryPill();
    syncPromptPeek();

    feedbackStrip.classList.remove('is-success', 'is-encourage');
    setSafeText(
      feedbackText,
      item.parentConfirm === true
        ? 'Listen to your child read, then tap below.'
        : 'Take your time and tap your answer!',
    );
    nextBtn.setAttribute('hidden', '');

    if (item.parentConfirm === true) {
      parentConfirmRow.removeAttribute('hidden');
    } else {
      parentConfirmRow.setAttribute('hidden', '');
    }

    if (!parentReads && currentSpokenPrompt && instructionGate.shouldAutoSpeak(currentSpokenPrompt)) {
      audio?.playPrompt?.(resolveNickname(currentSpokenPrompt, nickname));
    }

    if (level?.type === 'count') {
      stageHandle = mountCountStage(stage, {
        item,
        catalog,
        assetBase,
        onSelectChoice(num) {
          if (num === item.data?.targetCount) {
            handleCorrect(item, num);
          } else {
            handleMiss(item, num);
          }
        },
      });
    } else {
      stageHandle = mountPickStage(stage, {
        item,
        catalog,
        assetBase,
        onSelectChoice(choice) {
          if (choice?.isCorrect === true) {
            handleCorrect(item, choice.id);
          } else {
            handleMiss(item, choice?.id);
          }
        },
      });
    }
  }

  const onNextClick = () => {
    if (!questionCompleted) {
      return;
    }
    clearTimers();
    audio?.stop?.();
    // Daily time-limit check runs calmly AFTER finishing the current question
    if (typeof isTimeUpPending === 'function' && isTimeUpPending()) {
      onTimeUp?.(stats);
      return;
    }
    questionIndex += 1;
    renderQuestion();
  };
  nextBtn.addEventListener('click', onNextClick);
  cleanups.push(() => nextBtn.removeEventListener('click', onNextClick));

  dealNewRound(initialItems);
  renderQuestion();

  return {
    destroy() {
      destroyed = true;
      clearTimers();
      audio?.stop?.();
      stageHandle?.destroy?.();
      for (const off of cleanups) {
        off();
      }
      container.replaceChildren();
    },
  };
}
