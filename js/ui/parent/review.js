import { CAPABILITIES } from '../../capabilities.js';
import { buildReplacementPrompt } from '../../ai/prompt-builder.js';
import {
  checkGame,
  computeContentHash,
  formatFixMessage,
  mergeReplacementItems,
} from '../../engine/checker.js';
import { countGeneratedQuestions, expandGeneratedItems } from '../../engine/generator.js';
import { createSafeEl, resolveNickname, setSafeText } from '../safe-text.js';
import { resolveVisual } from '../visuals.js';
import { applyThemeTokens, resolveAssetSrc } from '../child/shared.js';

function cloneData(value) {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value));
}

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

function pickRepresentativeSamples(items, maxSamples = 5) {
  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }
  if (items.length <= maxSamples) {
    return items.slice();
  }
  const indices = [
    0,
    Math.floor((items.length - 1) * 0.25),
    Math.floor((items.length - 1) * 0.5),
    Math.floor((items.length - 1) * 0.75),
    items.length - 1,
  ];
  const seen = new Set();
  const out = [];
  for (const idx of indices) {
    if (!seen.has(idx)) {
      seen.add(idx);
      out.push(items[idx]);
    }
  }
  return out;
}

function parseUniqueCountFromError(errors, fallbackCount) {
  const tooFew = (Array.isArray(errors) ? errors : []).find(
    (e) => e && e.code === 'TOO_FEW_ITEMS',
  );
  if (tooFew && typeof tooFew.message === 'string') {
    const match = tooFew.message.match(/only has (\d+) different/i);
    if (match) {
      return Number(match[1]);
    }
  }
  return fallbackCount;
}

/**
 * P8 — Visual Parent Review & Edit.
 * Invariant: NO `walkthrough` editor anywhere.
 * Prints `choice.label` under pictures on `data.pictureOnly === true` items with a
 * "Parent Review only — hidden during child play" pill.
 */
export function mountReviewGame(container, props = {}) {
  const {
    gameJson,
    existingRecord = null,
    warnings: initialWarnings = [],
    profile,
    catalog = {},
    theme = null,
    assetBase = './',
    onApproveSave,
    onSaveDraft,
    onBack,
  } = props;

  const doc = container.ownerDocument;
  const catalogItems = normalizeCatalogItems(catalog);
  container.replaceChildren();

  let destroyed = false;
  let saving = false;
  const persistentWarnings = Array.isArray(initialWarnings) ? initialWarnings.slice() : [];
  let draft = cloneData(gameJson || {});
  const initialDraftHash = computeContentHash(draft);
  let latestCheck = checkGame(draft, { capabilities: CAPABILITIES, catalog });

  function hasUnsavedWork() {
    if (!existingRecord) {
      return true;
    }
    return computeContentHash(draft) !== initialDraftHash;
  }

  function getCombinedWarnings() {
    const combined = [
      ...persistentWarnings,
      ...(Array.isArray(latestCheck.warnings) ? latestCheck.warnings : []),
    ];
    const seen = new Set();
    const out = [];
    for (const warn of combined) {
      const key = `${warn?.code || ''}|${warn?.path || ''}|${warn?.message || ''}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(warn);
      }
    }
    return out;
  }

  let replacementPromptText = '';
  let replacementReason = '';
  let replacementNotice = '';
  const rootCleanups = [];
  let itemsCleanups = [];

  function runItemsCleanups() {
    for (const off of itemsCleanups) {
      off();
    }
    itemsCleanups = [];
  }

  function registerListener(target, type, fn, bucket = rootCleanups) {
    target.addEventListener(type, fn);
    bucket.push(() => target.removeEventListener(type, fn));
  }

  function renderVisualThumb(entry, bucket) {
    void bucket;
    const thumb = createSafeEl(doc, 'div', { className: 'gc-review-thumb' });
    const visual = resolveVisual(entry, catalogItems);
    if (visual.kind === 'image') {
      thumb.append(
        createSafeEl(doc, 'img', {
          attrs: { src: resolveAssetSrc(visual.src, assetBase), alt: '' },
        }),
      );
    } else if (visual.kind === 'emoji') {
      thumb.append(
        createSafeEl(doc, 'span', {
          className: 'gc-emoji-sticker',
          text: visual.emoji,
          attrs: { 'aria-hidden': 'true' },
        }),
      );
    } else {
      thumb.append(
        createSafeEl(doc, 'span', {
          className: 'gc-emoji-sticker gc-missing-picture',
          text: 'Missing picture',
        }),
      );
    }
    return thumb;
  }

  function buildCopyActionInline(label, text, ariaLabel, bucket) {
    const wrap = createSafeEl(doc, 'div', { className: 'gc-settings-section' });
    const row = createSafeEl(doc, 'div', { className: 'gc-row' });
    const btn = createSafeEl(doc, 'button', {
      className: 'gc-btn gc-btn-secondary',
      text: label,
      attrs: { type: 'button' },
    });
    const statusEl = createSafeEl(doc, 'span', {
      className: 'gc-muted-copy',
      attrs: { role: 'status', 'aria-live': 'polite' },
    });
    const manualWrap = createSafeEl(doc, 'div', {
      className: 'gc-field',
      attrs: { hidden: '' },
    });
    const ta = createSafeEl(doc, 'textarea', {
      className: 'gc-code-textarea',
      attrs: { readonly: '', 'aria-label': ariaLabel },
    });
    ta.value = text;
    manualWrap.append(ta);

    const onCopy = async () => {
      const ok = await copyTextWithFallback(doc, text);
      if (destroyed) {
        return;
      }
      if (ok) {
        setSafeText(statusEl, 'Copied!');
      } else {
        manualWrap.removeAttribute('hidden');
        setSafeText(statusEl, 'Copy from the text box below.');
        ta.focus();
        ta.select();
      }
    };
    const onShow = () => {
      const isHidden = manualWrap.hasAttribute('hidden');
      if (isHidden) {
        manualWrap.removeAttribute('hidden');
        ta.focus();
        ta.select();
      } else {
        manualWrap.setAttribute('hidden', '');
      }
    };
    const showBtn = createSafeEl(doc, 'button', {
      className: 'gc-btn gc-btn-quiet',
      text: 'Show text',
      attrs: { type: 'button' },
    });
    registerListener(btn, 'click', onCopy, bucket);
    registerListener(showBtn, 'click', onShow, bucket);
    row.append(btn, showBtn, statusEl);
    wrap.append(row, manualWrap);
    return wrap;
  }

  function renderItemVisualPreview(item, bucket) {
    const data = item && typeof item.data === 'object' ? item.data : {};
    const wrap = createSafeEl(doc, 'div', { className: 'gc-settings-section' });

    if (typeof data.promptDisplay === 'string' && data.promptDisplay.trim()) {
      wrap.append(
        createSafeEl(doc, 'div', {
          className: 'gc-card-soft',
          text: `Screen display: ${data.promptDisplay.trim()}`,
        }),
      );
    }

    if (Array.isArray(data.choices) && data.choices.length > 0 && typeof data.choices[0] === 'object') {
      const pictureOnly = data.pictureOnly === true;
      const grid = createSafeEl(doc, 'div', { className: 'gc-review-choices' });
      for (const choice of data.choices) {
        if (!choice || typeof choice !== 'object') {
          continue;
        }
        const isRight = choice.isCorrect === true;
        const box = createSafeEl(doc, 'div', {
          className: isRight ? 'gc-review-choice is-correct' : 'gc-review-choice',
        });

        const hasVisual = Boolean(choice.artKey || choice.emoji);
        if (hasVisual) {
          box.append(renderVisualThumb(choice, bucket));
        }

        const displayWord =
          choice.label !== undefined && choice.label !== null && String(choice.label).trim()
            ? String(choice.label).trim()
            : choice.value !== undefined && choice.value !== null
              ? String(choice.value)
              : choice.artKey || '';

        if (displayWord) {
          box.append(createSafeEl(doc, 'strong', { text: displayWord }));
        }

        if (pictureOnly) {
          box.append(
            createSafeEl(doc, 'span', {
              className: 'gc-parent-only-pill',
              text: 'Parent Review only — hidden during child play',
            }),
          );
        }

        if (isRight) {
          box.append(
            createSafeEl(doc, 'span', {
              className: 'gc-badge gc-badge-approved',
              text: '✓ Right answer',
            }),
          );
        }
        grid.append(box);
      }
      wrap.append(grid);
    } else if (Number.isInteger(data.targetCount)) {
      const row = createSafeEl(doc, 'div', { className: 'gc-row' });
      row.append(renderVisualThumb({ artKey: data.artKey, emoji: data.emoji }, bucket));
      const meta = createSafeEl(doc, 'div');
      const choicesText = Array.isArray(data.choices) ? data.choices.join(', ') : '';
      meta.append(
        createSafeEl(doc, 'strong', {
          text: `Count target: ${data.targetCount} (${data.artKey || 'item'})`,
        }),
        createSafeEl(doc, 'p', {
          className: 'gc-muted-copy',
          text: `Layout: ${data.layout || 'scattered'} · Choices: ${choicesText}`,
        }),
      );
      row.append(meta);
      wrap.append(row);
    }

    return wrap;
  }

  // Build shell once so live input edits never disturb focus
  const shell = createSafeEl(doc, 'div', { className: 'gc-parent-shell' });
  applyThemeTokens(shell, theme);
  const inner = createSafeEl(doc, 'div', { className: 'gc-parent-inner' });

  const header = createSafeEl(doc, 'header', { className: 'gc-parent-header' });
  const headerCopy = createSafeEl(doc, 'div');
  headerCopy.append(
    createSafeEl(doc, 'h1', { className: 'gc-parent-title', text: 'Visual Review & Edit' }),
    createSafeEl(doc, 'p', {
      className: 'gc-parent-sub',
      text: 'Read every question and tweak any wording before your child plays.',
    }),
  );
  const exitConfirmCard = createSafeEl(doc, 'section', {
    className: 'gc-card gc-checker-warnings',
    attrs: { role: 'alertdialog', 'aria-label': 'Unsaved review changes', hidden: '' },
  });
  const exitConfirmTitle = createSafeEl(doc, 'strong', {
    text: 'Leave before saving?',
  });
  const exitConfirmCopy = createSafeEl(doc, 'p', {
    className: 'gc-muted-copy',
    text: 'You have an unsaved game or edits. Save it privately as Needs Review so you can finish later, or keep editing.',
  });
  const exitConfirmErr = createSafeEl(doc, 'p', {
    className: 'gc-error-text',
    attrs: { role: 'alert', hidden: '' },
  });
  const exitConfirmRow = createSafeEl(doc, 'div', { className: 'gc-row' });
  const keepEditingBtn = createSafeEl(doc, 'button', {
    className: 'gc-btn gc-btn-primary',
    text: 'Keep editing',
    attrs: { type: 'button' },
  });
  const saveDraftBtn = createSafeEl(doc, 'button', {
    className: 'gc-btn gc-btn-secondary',
    text: 'Save draft (Needs Review)',
    attrs: { type: 'button' },
  });
  const leaveWithoutSavingBtn = createSafeEl(doc, 'button', {
    className: 'gc-btn gc-btn-quiet gc-danger-btn',
    text: 'Leave without saving',
    attrs: { type: 'button' },
  });

  registerListener(keepEditingBtn, 'click', () => {
    exitConfirmCard.setAttribute('hidden', '');
    exitConfirmErr.setAttribute('hidden', '');
  });
  registerListener(saveDraftBtn, 'click', async () => {
    if (saving || typeof onSaveDraft !== 'function') {
      return;
    }
    saving = true;
    saveDraftBtn.disabled = true;
    exitConfirmErr.setAttribute('hidden', '');
    setSafeText(saveDraftBtn, 'Saving draft…');
    try {
      await onSaveDraft({ gameJson: draft, existingRecord });
    } catch (err) {
      if (!destroyed) {
        saving = false;
        saveDraftBtn.disabled = false;
        setSafeText(saveDraftBtn, 'Save draft (Needs Review)');
        setSafeText(exitConfirmErr, err?.message || 'Could not save draft. Please try again.');
        exitConfirmErr.removeAttribute('hidden');
      }
    }
  });
  registerListener(leaveWithoutSavingBtn, 'click', () => {
    onBack?.();
  });

  exitConfirmRow.append(keepEditingBtn);
  if (typeof onSaveDraft === 'function') {
    exitConfirmRow.append(saveDraftBtn);
  }
  exitConfirmRow.append(leaveWithoutSavingBtn);
  exitConfirmCard.append(exitConfirmTitle, exitConfirmCopy, exitConfirmErr, exitConfirmRow);

  function requestExit() {
    if (!hasUnsavedWork()) {
      onBack?.();
      return;
    }
    exitConfirmCard.removeAttribute('hidden');
    exitConfirmCard.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    keepEditingBtn.focus?.();
  }

  const backBtn = createSafeEl(doc, 'button', {
    className: 'gc-btn gc-btn-secondary',
    text: '← Back',
    attrs: { type: 'button' },
  });
  registerListener(backBtn, 'click', requestExit);
  header.append(headerCopy, backBtn);
  inner.append(header, exitConfirmCard);

  // Live checker status container (re-rendered smoothly on edits)
  let statusCleanups = [];
  const statusBanner = createSafeEl(doc, 'div', {
    className: 'gc-settings-section',
    attrs: { 'aria-live': 'polite' },
  });
  inner.append(statusBanner);

  // Approval controls (referenced by live updater)
  const approvalBox = createSafeEl(doc, 'section', { className: 'gc-approval-box' });
  const checkboxLabel = createSafeEl(doc, 'label', { className: 'gc-checkbox-row' });
  const approvalCheckbox = createSafeEl(doc, 'input', {
    attrs: { type: 'checkbox' },
  });
  checkboxLabel.append(
    approvalCheckbox,
    createSafeEl(doc, 'span', {
      text: 'I read every question and made sure the facts and wording fit my child.',
    }),
  );
  const saveRow = createSafeEl(doc, 'div', { className: 'gc-row' });
  const saveBtn = createSafeEl(doc, 'button', {
    className: 'gc-btn gc-btn-primary',
    text: 'Save & Approve Game',
    attrs: { type: 'button' },
  });
  const saveErr = createSafeEl(doc, 'p', {
    className: 'gc-error-text',
    attrs: { role: 'alert', hidden: '' },
  });

  function syncSaveEnabled() {
    saveBtn.disabled = saving || !(approvalCheckbox.checked && latestCheck.ok && latestCheck.game);
  }

  function renderStatusBanner() {
    for (const off of statusCleanups) {
      off();
    }
    statusCleanups = [];
    statusBanner.replaceChildren();

    const errors = Array.isArray(latestCheck.errors) ? latestCheck.errors : [];
    const warnings = getCombinedWarnings();

    if (errors.length > 0) {
      const errCard = createSafeEl(doc, 'div', { className: 'gc-checker-errors' });
      errCard.append(
        createSafeEl(doc, 'strong', {
          text: `${errors.length} blocking ${errors.length === 1 ? 'issue' : 'issues'} — fix before saving:`,
        }),
      );
      const list = createSafeEl(doc, 'ul', { className: 'gc-issue-list' });
      for (const err of errors) {
        list.append(
          createSafeEl(doc, 'li', { text: `[${err.code}] ${err.path}: ${err.message}` }),
        );
      }
      errCard.append(list);
      errCard.append(
        buildCopyActionInline(
          'Copy Fix Message',
          formatFixMessage(errors, warnings),
          'Fix message for AI consultant',
          statusCleanups,
        ),
      );
      statusBanner.append(errCard);
    } else {
      statusBanner.append(
        createSafeEl(doc, 'div', {
          className: 'gc-checker-ok',
          text:
            warnings.length > 0
              ? `Ready to review (${warnings.length} optional warning${warnings.length === 1 ? '' : 's'}).`
              : 'Checks passed — ready for your review.',
        }),
      );
    }

    if (warnings.length > 0) {
      const warnCard = createSafeEl(doc, 'div', { className: 'gc-checker-warnings' });
      warnCard.append(
        createSafeEl(doc, 'strong', {
          text: `Warnings (${warnings.length}) — double-check these:`,
        }),
      );
      const list = createSafeEl(doc, 'ul', { className: 'gc-issue-list' });
      for (const warn of warnings) {
        list.append(
          createSafeEl(doc, 'li', { text: `[${warn.code}] ${warn.path}: ${warn.message}` }),
        );
      }
      warnCard.append(list);
      statusBanner.append(warnCard);
    }
  }

  function handleDraftChange() {
    latestCheck = checkGame(draft, { capabilities: CAPABILITIES, catalog });
    approvalCheckbox.checked = false;
    renderStatusBanner();
    syncSaveEnabled();
  }

  function createEditableField({
    id,
    label,
    value,
    multiline = false,
    onChange,
    bucket = rootCleanups,
  }) {
    const field = createSafeEl(doc, 'div', { className: 'gc-field' });
    field.append(
      createSafeEl(doc, 'label', {
        className: 'gc-label',
        text: label,
        attrs: { for: id },
      }),
    );
    const input = createSafeEl(doc, multiline ? 'textarea' : 'input', {
      className: multiline ? 'gc-textarea' : 'gc-input',
      attrs: multiline ? { id } : { id, type: 'text' },
    });
    input.value = value == null ? '' : String(value);

    const previewEl = createSafeEl(doc, 'span', {
      className: 'gc-muted-copy',
    });
    function syncPreview() {
      if (/\{name\}/i.test(input.value)) {
        previewEl.removeAttribute('hidden');
        setSafeText(previewEl, `Preview: ${resolveNickname(input.value, profile?.nickname)}`);
      } else {
        previewEl.setAttribute('hidden', '');
      }
    }
    syncPreview();

    registerListener(
      input,
      'input',
      () => {
        onChange(input.value);
        syncPreview();
        handleDraftChange();
      },
      bucket,
    );

    field.append(input, previewEl);
    return field;
  }

  // Top game card: title
  const topCard = createSafeEl(doc, 'section', { className: 'gc-card' });
  topCard.append(
    createEditableField({
      id: 'gc-review-title',
      label: 'Game Title',
      value: draft.title || '',
      onChange(val) {
        draft.title = val;
      },
    }),
  );
  inner.append(topCard);

  const phase = Array.isArray(draft.phases) ? draft.phases[0] : null;
  const level = phase && Array.isArray(phase.levels) ? phase.levels[0] : null;
  const boss = phase?.boss || null;

  // Boss section beside Jungle boss-dino.svg
  if (boss) {
    const bossCard = createSafeEl(doc, 'section', { className: 'gc-card' });
    bossCard.append(createSafeEl(doc, 'h2', { className: 'gc-card-title', text: 'Phase Boss' }));
    const bossRow = createSafeEl(doc, 'div', { className: 'gc-review-boss-row' });
    const bossImgSrc = theme?.slots?.bossDefault || 'assets/worlds/jungle/boss-dino.svg';
    bossRow.append(
      createSafeEl(doc, 'img', {
        className: 'gc-review-boss-img',
        attrs: { src: resolveAssetSrc(bossImgSrc, assetBase), alt: 'Jungle boss illustration' },
      }),
    );

    const bossFields = createSafeEl(doc, 'div', { className: 'gc-review-boss-fields' });
    bossFields.append(
      createEditableField({
        id: 'gc-review-boss-name',
        label: 'Boss Name',
        value: boss.name || '',
        onChange(val) {
          boss.name = val;
        },
      }),
      createEditableField({
        id: 'gc-review-boss-intro',
        label: 'Intro Line',
        value: boss.introLine || '',
        multiline: true,
        onChange(val) {
          boss.introLine = val;
        },
      }),
      createEditableField({
        id: 'gc-review-boss-win',
        label: 'Plays when your child wins',
        value: boss.winLine || '',
        multiline: true,
        onChange(val) {
          boss.winLine = val;
        },
      }),
      createEditableField({
        id: 'gc-review-boss-loss',
        label: 'Kind Loss Line (3rd miss)',
        value: boss.kindLossLine || '',
        multiline: true,
        onChange(val) {
          boss.kindLossLine = val;
        },
      }),
    );
    bossRow.append(bossFields);
    bossCard.append(bossRow);
    inner.append(bossCard);
  }

  // Level header & 3-step lesson
  if (level) {
    const levelCard = createSafeEl(doc, 'section', { className: 'gc-card' });
    levelCard.append(
      createSafeEl(doc, 'h2', {
        className: 'gc-card-title',
        text: `Level (${level.type || 'pick'})`,
      }),
      createEditableField({
        id: 'gc-review-level-title',
        label: 'Level Title',
        value: level.title || '',
        onChange(val) {
          level.title = val;
        },
      }),
      createEditableField({
        id: 'gc-review-level-prompt',
        label: 'Default Spoken Prompt',
        value: level.promptSpeak || '',
        multiline: true,
        onChange(val) {
          level.promptSpeak = val;
        },
      }),
      createEditableField({
        id: 'gc-review-level-tip',
        label: 'Co-Play Parent Tip',
        value: level.tip || '',
        multiline: true,
        onChange(val) {
          level.tip = val;
        },
      }),
    );
    inner.append(levelCard);

    // 3-Step Lesson preview
    if (level.lesson && typeof level.lesson === 'object') {
      const lessonCard = createSafeEl(doc, 'section', { className: 'gc-card' });
      lessonCard.append(
        createSafeEl(doc, 'h2', { className: 'gc-card-title', text: '3-Step Lesson Preview' }),
      );
      const stepDefs = [
        ['watch', 'Step 1: Watch Me'],
        ['together', 'Step 2: Try Together'],
        ['yourTurn', 'Step 3: Your Turn'],
      ];
      for (const [key, heading] of stepDefs) {
        const stepObj = level.lesson[key];
        if (!stepObj || typeof stepObj !== 'object') {
          continue;
        }
        const sub = createSafeEl(doc, 'div', { className: 'gc-review-card' });
        sub.append(
          createSafeEl(doc, 'h3', { className: 'gc-card-title', text: heading }),
          createEditableField({
            id: `gc-review-lesson-${key}`,
            label: 'Spoken line',
            value: stepObj.speak || '',
            multiline: true,
            onChange(val) {
              stepObj.speak = val;
            },
          }),
        );
        if (stepObj.item) {
          sub.append(renderItemVisualPreview(stepObj.item, rootCleanups));
        }
        lessonCard.append(sub);
      }
      inner.append(lessonCard);
    }

    // Questions section: explicit level.items OR compact level.generate
    if (Array.isArray(level.items)) {
      const itemsSection = createSafeEl(doc, 'section', { className: 'gc-games-list' });
      const itemsHeading = createSafeEl(doc, 'h2', {
        className: 'gc-card-title',
        text: `All Questions (${level.items.length})`,
      });
      const replaceHost = createSafeEl(doc, 'div');
      const itemsListEl = createSafeEl(doc, 'div', { className: 'gc-games-list' });

      function renderItemsSection() {
        runItemsCleanups();
        setSafeText(itemsHeading, `All Questions (${level.items.length})`);
        replaceHost.replaceChildren();
        itemsListEl.replaceChildren();

        if (replacementNotice) {
          replaceHost.append(
            createSafeEl(doc, 'div', {
              className: 'gc-checker-ok',
              text: replacementNotice,
              attrs: { role: 'status', 'aria-live': 'polite' },
            }),
          );
        }

        if (replacementPromptText) {
          const repCard = createSafeEl(doc, 'div', { className: 'gc-replace-card' });
          repCard.append(
            createSafeEl(doc, 'strong', {
              text: replacementReason,
            }),
            buildCopyActionInline(
              'Copy AI Replacement Request',
              replacementPromptText,
              'AI replacement request prompt',
              itemsCleanups,
            ),
          );

          const pasteField = createSafeEl(doc, 'div', { className: 'gc-field' });
          const pasteId = 'gc-replacement-paste';
          pasteField.append(
            createSafeEl(doc, 'label', {
              className: 'gc-label',
              text: 'Paste replacement questions JSON ({ "items": [...] })',
              attrs: { for: pasteId },
            }),
          );
          const pasteTa = createSafeEl(doc, 'textarea', {
            className: 'gc-code-textarea',
            attrs: {
              id: pasteId,
              placeholder: 'Paste the AI reply containing { "items": [ ... ] } here…',
            },
          });
          pasteField.append(pasteTa);

          const pasteErr = createSafeEl(doc, 'p', {
            className: 'gc-error-text',
            attrs: { role: 'alert', hidden: '' },
          });

          const repActions = createSafeEl(doc, 'div', { className: 'gc-row' });
          const addRepBtn = createSafeEl(doc, 'button', {
            className: 'gc-btn gc-btn-primary',
            text: 'Add Replacement Questions',
            attrs: { type: 'button' },
          });
          const dismissBtn = createSafeEl(doc, 'button', {
            className: 'gc-btn gc-btn-quiet',
            text: 'Dismiss',
            attrs: { type: 'button' },
          });

          registerListener(
            addRepBtn,
            'click',
            () => {
              const merged = mergeReplacementItems(draft, pasteTa.value, {
                capabilities: CAPABILITIES,
                catalog,
              });
              if (!merged.ok || !merged.game) {
                const msg = (merged.errors || [])
                  .map((e) => `[${e.code}] ${e.message}`)
                  .join(' ');
                setSafeText(
                  pasteErr,
                  msg || 'Could not add those questions. Check the JSON and try again.',
                );
                pasteErr.removeAttribute('hidden');
                return;
              }
              const mergedItems = merged.game.phases?.[0]?.levels?.[0]?.items;
              if (Array.isArray(mergedItems)) {
                level.items.splice(0, level.items.length, ...mergedItems);
              }
              replacementPromptText = '';
              replacementReason = '';
              replacementNotice = `Added ${merged.addedCount} replacement ${merged.addedCount === 1 ? 'question' : 'questions'}! You can now remove any question you want and re-tick approval.`;
              handleDraftChange();
              renderItemsSection();
            },
            itemsCleanups,
          );

          registerListener(
            dismissBtn,
            'click',
            () => {
              replacementPromptText = '';
              replacementReason = '';
              renderItemsSection();
            },
            itemsCleanups,
          );
          repActions.append(addRepBtn, dismissBtn);
          repCard.append(pasteField, pasteErr, repActions);
          replaceHost.append(repCard);
        }

        level.items.forEach((item, idx) => {
          const card = createSafeEl(doc, 'article', { className: 'gc-review-card' });
          const head = createSafeEl(doc, 'div', { className: 'gc-row-between' });
          head.append(
            createSafeEl(doc, 'h3', {
              className: 'gc-card-title',
              text: `Question ${idx + 1} (${item?.id || `item-${idx + 1}`})`,
            }),
          );

          const removeBtn = createSafeEl(doc, 'button', {
            className: 'gc-btn gc-btn-quiet gc-danger-btn',
            text: 'Remove question',
            attrs: { type: 'button' },
          });
          registerListener(
            removeBtn,
            'click',
            () => {
              const candidate = cloneData(draft);
              const candItems = candidate.phases?.[0]?.levels?.[0]?.items;
              if (!Array.isArray(candItems)) {
                return;
              }
              candItems.splice(idx, 1);
              const candCheck = checkGame(candidate, {
                capabilities: CAPABILITIES,
                catalog,
              });
              const tooFew =
                candItems.length < CAPABILITIES.minItemsPerLevel ||
                candCheck.errors.some((e) => e.code === 'TOO_FEW_ITEMS');

              if (tooFew) {
                const remainingCount = parseUniqueCountFromError(
                  candCheck.errors,
                  candItems.length,
                );
                replacementReason = `Keeping at least ${CAPABILITIES.minItemsPerLevel} unique questions prevents memorization — ask your AI for replacements first, then remove this one.`;
                replacementPromptText = buildReplacementPrompt({
                  levelTitle: level.title,
                  currentCount: remainingCount,
                  minCount: CAPABILITIES.minItemsPerLevel,
                  skillTag: level.skillTag,
                });
                renderItemsSection();
                replaceHost.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
                return;
              }

              level.items.splice(idx, 1);
              replacementPromptText = '';
              replacementReason = '';
              handleDraftChange();
              renderItemsSection();
            },
            itemsCleanups,
          );
          head.append(removeBtn);
          card.append(head);

          // Editable data.promptDisplay ONLY when present on item
          if (item?.data && Object.prototype.hasOwnProperty.call(item.data, 'promptDisplay')) {
            card.append(
              createEditableField({
                id: `gc-q-${idx}-display`,
                label: 'Screen Display (promptDisplay)',
                value: item.data.promptDisplay || '',
                onChange(val) {
                  item.data.promptDisplay = val;
                },
                bucket: itemsCleanups,
              }),
            );
          }

          card.append(
            createEditableField({
              id: `gc-q-${idx}-speak`,
              label: 'Spoken prompt (speak)',
              value: item?.speak || '',
              multiline: true,
              onChange(val) {
                item.speak = val;
              },
              bucket: itemsCleanups,
            }),
            createEditableField({
              id: `gc-q-${idx}-hint`,
              label: '1st-miss hint (no spoilers)',
              value: item?.hint || '',
              multiline: true,
              onChange(val) {
                item.hint = val;
              },
              bucket: itemsCleanups,
            }),
            createEditableField({
              id: `gc-q-${idx}-why`,
              label: 'Short reason shown after answer (why)',
              value: item?.why || '',
              multiline: true,
              onChange(val) {
                item.why = val;
              },
              bucket: itemsCleanups,
            }),
          );

          // ZERO walkthrough editor anywhere.
          card.append(renderItemVisualPreview(item, itemsCleanups));
          itemsListEl.append(card);
        });
      }

      itemsSection.append(itemsHeading, replaceHost, itemsListEl);
      renderItemsSection();
      inner.append(itemsSection);
    } else if (level.generate && typeof level.generate === 'object') {
      const genCard = createSafeEl(doc, 'section', { className: 'gc-card' });
      const total = countGeneratedQuestions(level.generate);
      const artKeys = Array.isArray(level.generate.artKeys) ? level.generate.artKeys : [];

      genCard.append(
        createSafeEl(doc, 'h2', {
          className: 'gc-card-title',
          text: `Generated Counting Set (${total} total questions)`,
        }),
        createSafeEl(doc, 'p', {
          className: 'gc-lead-copy',
          text: `Range: ${level.generate.from} to ${level.generate.to} across ${artKeys.length} picture${artKeys.length === 1 ? '' : 's'}.`,
        }),
      );

      const artRow = createSafeEl(doc, 'div', { className: 'gc-review-choices' });
      for (const artKey of artKeys) {
        const entry = catalogItems[artKey] || { artKey, label: artKey };
        const box = createSafeEl(doc, 'div', { className: 'gc-review-choice' });
        box.append(
          renderVisualThumb({ artKey, emoji: entry?.emoji }, rootCleanups),
          createSafeEl(doc, 'strong', { text: entry?.label || artKey }),
        );
        artRow.append(box);
      }
      genCard.append(artRow);

      const expanded = expandGeneratedItems(level, catalog);
      const samples = pickRepresentativeSamples(expanded, 5);
      if (samples.length > 0) {
        genCard.append(
          createSafeEl(doc, 'h3', {
            className: 'gc-card-title',
            text: `Sample Questions (${samples.length} of ${expanded.length})`,
          }),
        );
        for (const sample of samples) {
          const sCard = createSafeEl(doc, 'div', { className: 'gc-card-soft gc-settings-section' });
          sCard.append(
            createSafeEl(doc, 'strong', { text: sample.speak }),
            createSafeEl(doc, 'p', {
              className: 'gc-muted-copy',
              text: `Why: ${sample.why}`,
            }),
            renderItemVisualPreview(sample, rootCleanups),
          );
          genCard.append(sCard);
        }
      }
      inner.append(genCard);
    }
  }

  // Mandatory Approval Box
  registerListener(approvalCheckbox, 'change', syncSaveEnabled);
  registerListener(saveBtn, 'click', async () => {
    if (saving || !approvalCheckbox.checked || !latestCheck.ok || !latestCheck.game) {
      return;
    }
    saving = true;
    saveErr.setAttribute('hidden', '');
    syncSaveEnabled();
    setSafeText(saveBtn, 'Saving…');

    try {
      const approvedHash = computeContentHash(latestCheck.game);
      await onApproveSave?.({
        gameJson: latestCheck.game,
        approvedHash,
        existingRecord,
      });
    } catch (err) {
      if (!destroyed) {
        saving = false;
        setSafeText(saveBtn, 'Save & Approve Game');
        syncSaveEnabled();
        setSafeText(saveErr, err?.message || 'Could not save game. Please try again.');
        saveErr.removeAttribute('hidden');
      }
    }
  });

  const cancelBtn = createSafeEl(doc, 'button', {
    className: 'gc-btn gc-btn-secondary',
    text: 'Cancel',
    attrs: { type: 'button' },
  });
  registerListener(cancelBtn, 'click', requestExit);
  saveRow.append(saveBtn, cancelBtn);
  approvalBox.append(checkboxLabel, saveErr, saveRow);
  inner.append(approvalBox);

  shell.append(inner);
  container.append(shell);

  renderStatusBanner();
  syncSaveEnabled();

  return {
    destroy() {
      destroyed = true;
      runItemsCleanups();
      for (const off of statusCleanups) {
        off();
      }
      statusCleanups = [];
      for (const off of rootCleanups) {
        off();
      }
      rootCleanups.length = 0;
      container.replaceChildren();
    },
  };
}
