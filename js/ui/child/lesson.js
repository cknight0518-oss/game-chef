import { createSafeEl, resolveNickname, setSafeText } from '../safe-text.js';
import { mountCountStage } from './count-stage.js';
import { mountPickStage } from './pick-stage.js';

const LESSON_STEPS = [
  { key: 'watch', label: '1. Watch' },
  { key: 'together', label: '2. Together' },
  { key: 'yourTurn', label: '3. Your turn' },
];

const TOGETHER_IDLE_NUDGE_MS = 5000;

function resolveAssetSrc(src, assetBase) {
  const base = typeof assetBase === 'string' && assetBase ? assetBase : './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanSrc = String(src || '').replace(/^\.?\//, '');
  return `${normalizedBase}${cleanSrc}`;
}

function applyThemeTokens(el, theme) {
  if (!theme || typeof theme.tokens !== 'object') {
    return;
  }
  for (const [key, value] of Object.entries(theme.tokens)) {
    if (key.startsWith('--') && typeof value === 'string') {
      el.style.setProperty(key, value);
    }
  }
}

function formatDisplayLine(text, nickname) {
  return resolveNickname(text, nickname).replace(/\[sound:([^\]]+)\]/gi, '/$1/');
}

function getRightTargetKey(levelType, item) {
  const data = item && typeof item.data === 'object' ? item.data : {};
  if (levelType === 'count') {
    return Number.isInteger(data.targetCount) ? String(data.targetCount) : null;
  }
  const choices = Array.isArray(data.choices) ? data.choices : [];
  const right = choices.find((c) => c && c.isCorrect === true);
  return right && typeof right.id === 'string' ? right.id : null;
}

/**
 * C4 — Unscored, parent-skippable 3-step lesson (Watch -> Together -> Your turn).
 */
export function mountLesson(container, props = {}) {
  const {
    level,
    catalog = {},
    nickname = '',
    theme,
    assetBase = './',
    audio,
    parentReads: initialParentReads = false,
    onToggleParentReads,
    onComplete,
    onSkip,
    onBack,
  } = props;

  const doc = container.ownerDocument;
  container.replaceChildren();

  let parentReads = Boolean(initialParentReads);
  let stepIndex = 0;
  let stageHandle = null;
  let timers = [];
  let destroyed = false;

  const clearTimers = () => {
    for (const id of timers) {
      clearTimeout(id);
    }
    timers = [];
  };

  const schedule = (fn, ms) => {
    const id = setTimeout(() => {
      timers = timers.filter((t) => t !== id);
      if (!destroyed) {
        fn();
      }
    }, ms);
    timers.push(id);
    return id;
  };

  const shell = createSafeEl(doc, 'section', {
    className: 'gc-play-shell',
    attrs: { 'aria-label': 'Three-step lesson' },
  });
  applyThemeTokens(shell, theme);

  const bgPath = theme?.slots?.bg || 'assets/worlds/jungle/bg.svg';
  shell.append(
    createSafeEl(doc, 'img', {
      className: 'gc-world-bg',
      attrs: { src: resolveAssetSrc(bgPath, assetBase), alt: '', 'aria-hidden': 'true' },
    }),
  );

  // Header stack: topbar + prompt bar
  const headerStack = createSafeEl(doc, 'header', { className: 'gc-header-stack' });
  const topbar = createSafeEl(doc, 'div', { className: 'gc-topbar' });
  const leftGroup = createSafeEl(doc, 'div', { className: 'gc-topbar-group' });
  const cleanups = [];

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

  const stepsWrap = createSafeEl(doc, 'div', {
    className: 'gc-lesson-steps',
    attrs: { role: 'list', 'aria-label': 'Lesson steps' },
  });
  const stepChips = LESSON_STEPS.map((step) => {
    const chip = createSafeEl(doc, 'span', {
      className: 'gc-step-chip',
      text: step.label,
      attrs: { role: 'listitem' },
    });
    stepsWrap.append(chip);
    return chip;
  });
  leftGroup.append(stepsWrap);

  const rightGroup = createSafeEl(doc, 'div', { className: 'gc-topbar-group' });
  const parentReadsBtn = createSafeEl(doc, 'button', {
    className: 'gc-btn gc-btn-quiet',
    text: parentReads ? 'Parent Reads: ON' : 'Parent Reads',
    attrs: { type: 'button', 'aria-pressed': parentReads ? 'true' : 'false' },
  });
  const onParentReadsClick = () => {
    parentReads = !parentReads;
    setSafeText(parentReadsBtn, parentReads ? 'Parent Reads: ON' : 'Parent Reads');
    parentReadsBtn.setAttribute('aria-pressed', parentReads ? 'true' : 'false');
    if (parentReads) {
      audio?.stop?.();
      clearTimers();
    } else if (stepIndex === 1) {
      armTogetherNudge();
    }
    onToggleParentReads?.(parentReads);
  };
  parentReadsBtn.addEventListener('click', onParentReadsClick);
  cleanups.push(() => parentReadsBtn.removeEventListener('click', onParentReadsClick));

  const skipBtn = createSafeEl(doc, 'button', {
    className: 'gc-icon-btn gc-btn-quiet',
    text: 'Skip lesson ⏭',
    attrs: { type: 'button', 'aria-label': 'Skip lesson' },
  });
  const onSkipClick = () => {
    clearTimers();
    audio?.stop?.();
    onSkip?.();
  };
  skipBtn.addEventListener('click', onSkipClick);
  cleanups.push(() => skipBtn.removeEventListener('click', onSkipClick));

  rightGroup.append(parentReadsBtn, skipBtn);
  topbar.append(leftGroup, rightGroup);

  const promptBar = createSafeEl(doc, 'div', { className: 'gc-prompt-bar' });
  const repeatBtn = createSafeEl(doc, 'button', {
    className: 'gc-icon-btn gc-speaker-btn',
    text: '🔊 Repeat',
    attrs: { type: 'button', 'aria-label': 'Repeat spoken line' },
  });
  const promptText = createSafeEl(doc, 'p', {
    className: 'gc-prompt-text',
    attrs: { 'aria-live': 'polite' },
  });
  promptBar.append(repeatBtn, promptText);
  headerStack.append(topbar, promptBar);

  // Stage
  const stage = createSafeEl(doc, 'main', { className: 'gc-stage' });

  // Footer: feedback strip + optional parent tip
  const footer = createSafeEl(doc, 'footer', { className: 'gc-footer' });
  const feedbackStrip = createSafeEl(doc, 'div', {
    className: 'gc-feedback-strip',
    attrs: { 'aria-live': 'polite' },
  });
  const feedbackText = createSafeEl(doc, 'p', { className: 'gc-feedback-text' });
  const actionBtn = createSafeEl(doc, 'button', {
    className: 'gc-btn gc-btn-primary',
    attrs: { type: 'button', hidden: '' },
  });
  feedbackStrip.append(feedbackText, actionBtn);

  const tipStrip = createSafeEl(doc, 'div', {
    className: 'gc-tip-strip',
    attrs: { hidden: '' },
  });

  footer.append(feedbackStrip, tipStrip);
  shell.append(headerStack, stage, footer);
  container.append(shell);

  let currentSpokenLine = '';
  let currentStepSolved = false;
  let currentRightKey = null;

  const onRepeat = () => {
    if (currentSpokenLine) {
      audio?.playPrompt?.(resolveNickname(currentSpokenLine, nickname));
    }
  };
  repeatBtn.addEventListener('click', onRepeat);
  cleanups.push(() => repeatBtn.removeEventListener('click', onRepeat));

  const onActionClick = () => {
    clearTimers();
    audio?.stop?.();
    if (stepIndex < LESSON_STEPS.length - 1) {
      stepIndex += 1;
      renderStep();
    } else {
      onComplete?.();
    }
  };
  actionBtn.addEventListener('click', onActionClick);
  cleanups.push(() => actionBtn.removeEventListener('click', onActionClick));

  function armTogetherNudge() {
    if (parentReads || currentStepSolved || stepIndex !== 1 || !currentRightKey) {
      return;
    }
    clearTimers();
    schedule(() => {
      if (!currentStepSolved && !parentReads && stepIndex === 1) {
        stageHandle?.highlightTarget?.(currentRightKey);
        setSafeText(feedbackText, 'Look at the glowing answer — tap it together!');
      }
    }, TOGETHER_IDLE_NUDGE_MS);
  }

  function renderStep() {
    clearTimers();
    audio?.stop?.();
    stageHandle?.destroy?.();
    stageHandle = null;
    currentStepSolved = false;

    const stepMeta = LESSON_STEPS[stepIndex];
    const stepData = level?.lesson?.[stepMeta.key] || {};
    const stepItem = stepData.item || null;
    currentSpokenLine = stepData.speak || stepItem?.speak || '';
    currentRightKey = stepItem ? getRightTargetKey(level?.type, stepItem) : null;

    stepChips.forEach((chip, idx) => {
      chip.classList.toggle('is-active', idx === stepIndex);
      chip.classList.toggle('is-done', idx < stepIndex);
    });

    setSafeText(promptText, formatDisplayLine(currentSpokenLine, nickname));
    feedbackStrip.classList.remove('is-success', 'is-encourage');

    // Show parent tip calmly on Together (1) and Your turn (2)
    if (stepIndex >= 1 && typeof level?.tip === 'string' && level.tip.trim()) {
      setSafeText(tipStrip, `Parent tip: ${level.tip.trim()}`);
      tipStrip.removeAttribute('hidden');
    } else {
      tipStrip.setAttribute('hidden', '');
    }

    const isWatch = stepMeta.key === 'watch';
    if (isWatch) {
      setSafeText(feedbackText, 'Watch how it works, then tap Next!');
      setSafeText(actionBtn, 'Next: Try Together →');
      actionBtn.removeAttribute('hidden');
    } else {
      setSafeText(
        feedbackText,
        stepMeta.key === 'together'
          ? 'Tap the answer together!'
          : 'Your turn — tap your answer!',
      );
      actionBtn.setAttribute('hidden', '');
    }

    if (!parentReads && currentSpokenLine) {
      audio?.playPrompt?.(resolveNickname(currentSpokenLine, nickname));
    }

    if (!stepItem) {
      setSafeText(actionBtn, stepIndex < 2 ? 'Next →' : 'Start Playing!');
      actionBtn.removeAttribute('hidden');
      return;
    }

    const handleChoiceResult = (isCorrect, choiceKey) => {
      if (currentStepSolved) {
        return;
      }
      clearTimers();
      if (isCorrect) {
        currentStepSolved = true;
        stageHandle?.markChoice?.(choiceKey, 'correct');
        stageHandle?.setDisabled?.(true);
        feedbackStrip.classList.remove('is-encourage');
        feedbackStrip.classList.add('is-success');
        const whyText = stepItem.why || 'Nice job!';
        setSafeText(feedbackText, formatDisplayLine(whyText, nickname));
        setSafeText(
          actionBtn,
          stepIndex === 1 ? 'Next: Your Turn →' : 'Start Round! →',
        );
        actionBtn.removeAttribute('hidden');
        if (!parentReads) {
          audio?.playEveryday?.('cheer', resolveNickname(whyText, nickname));
        }
      } else {
        stageHandle?.markChoice?.(choiceKey, 'missed');
        feedbackStrip.classList.remove('is-success');
        feedbackStrip.classList.add('is-encourage');
        const hintText = stepItem.hint || 'Good try! Look closely and try again.';
        setSafeText(feedbackText, formatDisplayLine(hintText, nickname));
        if (!parentReads) {
          audio?.playEveryday?.('encourage', resolveNickname(hintText, nickname));
        }
        if (stepIndex === 1) {
          armTogetherNudge();
        }
      }
    };

    if (level?.type === 'count') {
      stageHandle = mountCountStage(stage, {
        item: stepItem,
        catalog,
        assetBase,
        readOnly: isWatch,
        onSelectChoice(num) {
          const isCorrect = num === stepItem.data?.targetCount;
          handleChoiceResult(isCorrect, num);
        },
      });
    } else {
      stageHandle = mountPickStage(stage, {
        item: stepItem,
        catalog,
        assetBase,
        readOnly: isWatch,
        onSelectChoice(choice) {
          handleChoiceResult(choice?.isCorrect === true, choice?.id);
        },
      });
    }

    if (isWatch) {
      const watchHighlight =
        Array.isArray(stepData.highlightSteps) && stepData.highlightSteps[0]
          ? String(stepData.highlightSteps[0])
          : currentRightKey;
      if (level?.type === 'count' && Number.isInteger(stepItem.data?.targetCount)) {
        const count = stepItem.data.targetCount;
        for (let i = 0; i < count; i += 1) {
          schedule(() => stageHandle?.highlightCountIndex?.(i), 500 + i * 550);
        }
        if (watchHighlight) {
          schedule(() => stageHandle?.highlightTarget?.(watchHighlight), 600 + count * 550);
        }
      } else if (watchHighlight) {
        schedule(() => stageHandle?.highlightTarget?.(watchHighlight), 600);
      }
    } else if (stepMeta.key === 'together') {
      armTogetherNudge();
    }
  }

  renderStep();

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
