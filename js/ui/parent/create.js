import { CAPABILITIES } from '../../capabilities.js';
import { buildConsultantPrompt } from '../../ai/prompt-builder.js';
import { checkGame, extractJsonFromText, formatFixMessage } from '../../engine/checker.js';
import { createSafeEl, setSafeText } from '../safe-text.js';
import { resolveAssetSrc } from '../child/shared.js';

const SUBJECT_META = Object.freeze({
  reading: {
    label: 'Early Reading',
    description: 'Letter sounds, first sounds, rhyming, and simple blending.',
  },
  math: {
    label: 'Early Math',
    description: 'Counting up to 20, number matching, and gentle early sums.',
  },
  both: {
    label: 'Reading & Math',
    description: 'A playful mix of both reading and math skills.',
  },
});

function hasCatalogEntries(catalog) {
  if (!catalog || typeof catalog !== 'object') {
    return false;
  }
  const items =
    catalog.items && typeof catalog.items === 'object' && !('src' in catalog)
      ? catalog.items
      : catalog;
  return Object.keys(items).length > 0;
}

async function fetchTextAsset(path, assetBase, signal) {
  const res = await fetch(resolveAssetSrc(path, assetBase), { signal });
  if (!res.ok) {
    throw new Error(`Could not load ${path} (${res.status}).`);
  }
  return res.text();
}

async function copyTextWithFallback(doc, text) {
  const clip = doc.defaultView?.navigator?.clipboard || globalThis.navigator?.clipboard;
  if (clip && typeof clip.writeText === 'function') {
    try {
      await clip.writeText(text);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * P3 (Subject & Privacy), P4 (Copy/Paste Consultant Hub), and P7 (Checker Report).
 */
export function mountCreateGame(container, props = {}) {
  const {
    profile: _profile,
    catalog = {},
    assetBase = './',
    onBack,
    onContinueToReview,
  } = props;

  const doc = container.ownerDocument;
  container.replaceChildren();

  let destroyed = false;
  let step = 'subject'; // 'subject' | 'prompt' | 'report'
  let selectedSubject = null;
  let effectiveCatalog = catalog;
  let promptText = '';
  let promptLoading = false;
  let promptError = '';
  let showPromptManual = false;
  let showFixManual = false;
  let rawText = '';
  let checkResult = null;
  let wasRepaired = false;
  let loadController = null;
  let cleanups = [];

  function runCleanups() {
    for (const off of cleanups) {
      off();
    }
    cleanups = [];
  }

  function abortLoad() {
    if (loadController) {
      loadController.abort();
      loadController = null;
    }
  }

  async function loadPromptForSubject(subject) {
    abortLoad();
    const controller = new AbortController();
    loadController = controller;

    promptLoading = true;
    promptError = '';
    promptText = '';
    showPromptManual = false;
    render();

    try {
      const sheetPath =
        subject === 'math'
          ? 'docs/cheatsheets/MATH.md'
          : 'docs/cheatsheets/READING.md';

      const [guide, general, sheet, loadedCatalog] = await Promise.all([
        fetchTextAsset('docs/AI_CONSULTANT_GUIDE.md', assetBase, controller.signal),
        fetchTextAsset('docs/cheatsheets/GENERAL.md', assetBase, controller.signal),
        fetchTextAsset(sheetPath, assetBase, controller.signal),
        hasCatalogEntries(effectiveCatalog)
          ? Promise.resolve(effectiveCatalog)
          : fetch(resolveAssetSrc('assets/catalog.json', assetBase), { signal: controller.signal })
              .then((res) => (res.ok ? res.json() : {}))
              .catch(() => ({})),
      ]);

      if (destroyed || controller.signal.aborted) {
        return;
      }

      effectiveCatalog = loadedCatalog;
      const docs = {
        guide,
        general,
        ...(subject === 'math' ? { math: sheet } : { reading: sheet }),
      };

      promptText = buildConsultantPrompt({
        subject,
        capabilities: CAPABILITIES,
        docs,
        catalog: effectiveCatalog,
      });
    } catch (err) {
      if (destroyed || controller.signal.aborted) {
        return;
      }
      promptError = err?.message || 'Could not load the local consultant guide right now.';
    } finally {
      if (!destroyed && loadController === controller) {
        loadController = null;
        promptLoading = false;
        render();
      }
    }
  }

  function runChecker() {
    const extracted = extractJsonFromText(rawText);
    wasRepaired = Boolean(extracted.ok && extracted.repaired === true);
    checkResult = checkGame(rawText, {
      capabilities: CAPABILITIES,
      catalog: effectiveCatalog,
    });
    showFixManual = false;
    step = 'report';
    render();
  }

  function buildCopyBlock({
    label,
    text,
    manualToggleLabel,
    isManualOpen,
    onToggleManual,
    ariaLabel,
  }) {
    const wrap = createSafeEl(doc, 'div', { className: 'gc-settings-section' });
    const row = createSafeEl(doc, 'div', { className: 'gc-row' });

    const copyBtn = createSafeEl(doc, 'button', {
      className: 'gc-btn gc-btn-primary',
      text: label,
      attrs: { type: 'button' },
    });
    const statusEl = createSafeEl(doc, 'span', {
      className: 'gc-muted-copy',
      attrs: { role: 'status', 'aria-live': 'polite' },
    });
    const manualBtn = createSafeEl(doc, 'button', {
      className: 'gc-btn gc-btn-quiet',
      text: isManualOpen ? 'Hide text box' : manualToggleLabel,
      attrs: { type: 'button' },
    });
    const manualWrap = createSafeEl(doc, 'div', { className: 'gc-field' });
    if (!isManualOpen) {
      manualWrap.setAttribute('hidden', '');
    }
    const ta = createSafeEl(doc, 'textarea', {
      className: 'gc-code-textarea',
      attrs: { readonly: '', 'aria-label': ariaLabel },
    });
    ta.value = text;
    manualWrap.append(
      createSafeEl(doc, 'span', {
        className: 'gc-muted-copy',
        text: 'Select all and copy from the box below:',
      }),
      ta,
    );

    const onCopy = async () => {
      const ok = await copyTextWithFallback(doc, text);
      if (destroyed) {
        return;
      }
      if (ok) {
        setSafeText(statusEl, 'Copied! Ready to paste into your AI chat.');
      } else {
        onToggleManual(true);
        manualWrap.removeAttribute('hidden');
        setSafeText(manualBtn, 'Hide text box');
        setSafeText(statusEl, 'Clipboard was blocked — copy from the box below.');
        ta.focus();
        ta.select();
      }
    };
    const onManual = () => {
      const open = !manualWrap.hasAttribute('hidden');
      const next = !open;
      onToggleManual(next);
      if (next) {
        manualWrap.removeAttribute('hidden');
        setSafeText(manualBtn, 'Hide text box');
        ta.focus();
        ta.select();
      } else {
        manualWrap.setAttribute('hidden', '');
        setSafeText(manualBtn, manualToggleLabel);
      }
    };

    copyBtn.addEventListener('click', onCopy);
    manualBtn.addEventListener('click', onManual);
    cleanups.push(
      () => copyBtn.removeEventListener('click', onCopy),
      () => manualBtn.removeEventListener('click', onManual),
    );

    row.append(copyBtn, manualBtn, statusEl);
    wrap.append(row, manualWrap);
    return wrap;
  }

  function render() {
    runCleanups();
    container.replaceChildren();

    const shell = createSafeEl(doc, 'div', { className: 'gc-parent-shell' });
    const inner = createSafeEl(doc, 'div', { className: 'gc-parent-inner' });

    const header = createSafeEl(doc, 'header', { className: 'gc-parent-header' });
    header.append(
      createSafeEl(doc, 'h1', {
        className: 'gc-parent-title',
        text:
          step === 'subject'
            ? 'Make a Game'
            : step === 'prompt'
              ? 'Copy & Paste AI Builder'
              : 'Game Check Report',
      }),
    );

    const backTopBtn = createSafeEl(doc, 'button', {
      className: 'gc-btn gc-btn-secondary',
      text: '← Parent Studio',
      attrs: { type: 'button' },
    });
    const onTopBack = () => {
      abortLoad();
      onBack?.();
    };
    backTopBtn.addEventListener('click', onTopBack);
    cleanups.push(() => backTopBtn.removeEventListener('click', onTopBack));
    header.append(backTopBtn);
    inner.append(header);

    if (step === 'subject') {
      const card = createSafeEl(doc, 'section', { className: 'gc-card' });
      card.append(
        createSafeEl(doc, 'h2', {
          className: 'gc-card-title',
          text: 'Step 1: Pick a subject',
        }),
        createSafeEl(doc, 'p', {
          className: 'gc-muted-copy',
          text: 'Phase 1a builds one Jungle Boss Quest level per game. You can make as many separate games as you like.',
        }),
      );

      const grid = createSafeEl(doc, 'div', { className: 'gc-subject-grid' });
      const activeSubjects = Array.isArray(CAPABILITIES.subjects)
        ? CAPABILITIES.subjects
        : ['reading', 'math'];

      for (const subjectKey of activeSubjects) {
        const meta = SUBJECT_META[subjectKey] || { label: subjectKey, description: '' };
        const btn = createSafeEl(doc, 'button', {
          className: 'gc-subject-card',
          attrs: { type: 'button', 'data-subject': subjectKey },
        });
        btn.append(
          createSafeEl(doc, 'span', { className: 'gc-subject-title', text: meta.label }),
          createSafeEl(doc, 'span', { className: 'gc-subject-desc', text: meta.description }),
        );
        const onPickSubject = () => {
          selectedSubject = subjectKey;
          step = 'prompt';
          loadPromptForSubject(subjectKey);
        };
        btn.addEventListener('click', onPickSubject);
        cleanups.push(() => btn.removeEventListener('click', onPickSubject));
        grid.append(btn);
      }

      const privacy = createSafeEl(doc, 'div', { className: 'gc-privacy-card' });
      privacy.append(
        createSafeEl(doc, 'strong', { text: 'Privacy Note: ' }),
        doc.createTextNode(
          "Whatever you type goes to the AI you choose. Don't share your child's real name, school, or personal details — their nickname stays privately on this device.",
        ),
      );

      card.append(grid, privacy);
      inner.append(card);
    } else if (step === 'prompt') {
      const subjectLabel = SUBJECT_META[selectedSubject]?.label || selectedSubject;
      const card = createSafeEl(doc, 'section', { className: 'gc-card' });
      const topRow = createSafeEl(doc, 'div', { className: 'gc-row-between' });
      topRow.append(
        createSafeEl(doc, 'h2', {
          className: 'gc-card-title',
          text: `Step 2: Build Your ${subjectLabel} Game`,
        }),
      );
      const changeSubjectBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-quiet',
        text: 'Change Subject',
        attrs: { type: 'button' },
      });
      const onChangeSub = () => {
        abortLoad();
        step = 'subject';
        render();
      };
      changeSubjectBtn.addEventListener('click', onChangeSub);
      cleanups.push(() => changeSubjectBtn.removeEventListener('click', onChangeSub));
      topRow.append(changeSubjectBtn);
      card.append(topRow);

      if (promptLoading) {
        card.append(
          createSafeEl(doc, 'p', {
            className: 'gc-lead-copy',
            text: 'Preparing your consultant instructions from local guides…',
          }),
        );
      } else if (promptError) {
        const errBox = createSafeEl(doc, 'div', { className: 'gc-checker-errors' });
        errBox.append(createSafeEl(doc, 'p', { text: promptError }));
        const retryBtn = createSafeEl(doc, 'button', {
          className: 'gc-btn gc-btn-secondary',
          text: 'Try Again',
          attrs: { type: 'button' },
        });
        const onRetry = () => loadPromptForSubject(selectedSubject);
        retryBtn.addEventListener('click', onRetry);
        cleanups.push(() => retryBtn.removeEventListener('click', onRetry));
        card.append(errBox, retryBtn);
      } else {
        card.append(
          buildCopyBlock({
            label: 'Copy Consultant Instructions',
            text: promptText,
            manualToggleLabel: 'Show instructions to copy manually',
            isManualOpen: showPromptManual,
            onToggleManual(val) {
              showPromptManual = val;
            },
            ariaLabel: 'Consultant instructions to copy manually',
          }),
        );

        const stepsCard = createSafeEl(doc, 'div', { className: 'gc-card-soft' });
        const list = createSafeEl(doc, 'ol', { className: 'gc-steps-list' });
        list.append(
          createSafeEl(doc, 'li', {
            text: 'Paste into ChatGPT, Claude, or Gemini and answer its 2–3 questions.',
          }),
          createSafeEl(doc, 'li', {
            text: 'Confirm the plain-English plan.',
          }),
          createSafeEl(doc, 'li', {
            text: 'Copy the JSON game block it returns and paste below.',
          }),
        );
        stepsCard.append(list);
        card.append(stepsCard);
      }

      inner.append(card);

      // Paste JSON card
      const pasteCard = createSafeEl(doc, 'section', { className: 'gc-card' });
      const pasteId = 'gc-paste-json';
      pasteCard.append(
        createSafeEl(doc, 'label', {
          className: 'gc-card-title',
          text: 'Paste Game JSON',
          attrs: { for: pasteId },
        }),
        createSafeEl(doc, 'p', {
          className: 'gc-muted-copy',
          text: 'You can paste the whole AI reply or just the JSON code block — we extract and check it locally.',
        }),
      );

      const pasteArea = createSafeEl(doc, 'textarea', {
        className: 'gc-code-textarea',
        attrs: {
          id: pasteId,
          placeholder: 'Paste the JSON game block here…',
        },
      });
      pasteArea.value = rawText;
      const onPasteInput = () => {
        rawText = pasteArea.value;
      };
      pasteArea.addEventListener('input', onPasteInput);
      cleanups.push(() => pasteArea.removeEventListener('input', onPasteInput));

      const checkBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-primary',
        text: 'Check Game',
        attrs: { type: 'button' },
      });
      const onCheck = () => {
        rawText = pasteArea.value;
        runChecker();
      };
      checkBtn.addEventListener('click', onCheck);
      cleanups.push(() => checkBtn.removeEventListener('click', onCheck));

      const pasteActions = createSafeEl(doc, 'div', { className: 'gc-row' });
      pasteActions.append(checkBtn);
      pasteCard.append(pasteArea, pasteActions);
      inner.append(pasteCard);
    } else {
      const result = checkResult || { ok: false, game: null, errors: [], warnings: [] };
      const errors = Array.isArray(result.errors) ? result.errors : [];
      const warnings = Array.isArray(result.warnings) ? result.warnings : [];
      const canContinue = errors.length === 0 && Boolean(result.game);

      const card = createSafeEl(doc, 'section', { className: 'gc-card' });

      if (wasRepaired) {
        card.append(
          createSafeEl(doc, 'div', {
            className: 'gc-notice-banner',
            text: 'Auto-repair note: We tidied minor formatting quirks (such as smart quotes, comments, or trailing commas) automatically before checking.',
          }),
        );
      }

      if (canContinue) {
        card.append(
          createSafeEl(doc, 'div', {
            className: 'gc-checker-ok',
            text:
              warnings.length > 0
                ? `No blocking errors! Found ${warnings.length} optional warning${warnings.length === 1 ? '' : 's'} to double-check during visual review.`
                : 'All checks passed! Continue to review every question before approving.',
          }),
        );
      } else {
        const errCard = createSafeEl(doc, 'div', { className: 'gc-checker-errors' });
        errCard.append(
          createSafeEl(doc, 'strong', {
            text: `Found ${errors.length} blocking ${errors.length === 1 ? 'issue' : 'issues'} to fix before review:`,
          }),
        );
        const list = createSafeEl(doc, 'ul', { className: 'gc-issue-list' });
        for (const err of errors) {
          list.append(
            createSafeEl(doc, 'li', {
              text: `[${err.code}] ${err.path}: ${err.message}`,
            }),
          );
        }
        errCard.append(list);
        card.append(errCard);

        card.append(
          buildCopyBlock({
            label: 'Copy Fix Message',
            text: formatFixMessage(errors, warnings),
            manualToggleLabel: 'Show fix message to copy manually',
            isManualOpen: showFixManual,
            onToggleManual(val) {
              showFixManual = val;
            },
            ariaLabel: 'Fix message to paste back into your AI chat',
          }),
        );
      }

      if (warnings.length > 0) {
        const warnCard = createSafeEl(doc, 'div', { className: 'gc-checker-warnings' });
        warnCard.append(
          createSafeEl(doc, 'strong', {
            text: `Warnings (${warnings.length}) — please inspect these closely:`,
          }),
        );
        const list = createSafeEl(doc, 'ul', { className: 'gc-issue-list' });
        for (const warn of warnings) {
          list.append(
            createSafeEl(doc, 'li', {
              text: `[${warn.code}] ${warn.path}: ${warn.message}`,
            }),
          );
        }
        warnCard.append(list);
        card.append(warnCard);
      }

      const actions = createSafeEl(doc, 'div', { className: 'gc-row' });
      const backPasteBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-secondary',
        text: '← Back to Paste',
        attrs: { type: 'button' },
      });
      const onBackPaste = () => {
        step = 'prompt';
        render();
      };
      backPasteBtn.addEventListener('click', onBackPaste);
      cleanups.push(() => backPasteBtn.removeEventListener('click', onBackPaste));

      const continueBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-primary',
        text: 'Continue to Review →',
        attrs: { type: 'button' },
      });
      continueBtn.disabled = !canContinue;
      const onContinue = () => {
        if (!canContinue) {
          return;
        }
        onContinueToReview?.({
          game: result.game,
          warnings,
        });
      };
      continueBtn.addEventListener('click', onContinue);
      cleanups.push(() => continueBtn.removeEventListener('click', onContinue));

      actions.append(backPasteBtn, continueBtn);
      card.append(actions);
      inner.append(card);
    }

    shell.append(inner);
    container.append(shell);
  }

  render();

  return {
    destroy() {
      destroyed = true;
      abortLoad();
      runCleanups();
      container.replaceChildren();
    },
  };
}
