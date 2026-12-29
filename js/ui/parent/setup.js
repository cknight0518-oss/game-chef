import { hashSecret, isValidPinFormat } from '../../engine/pin.js';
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
    return 30;
  }
  return Math.max(5, Math.min(120, num));
}

/**
 * First-time 3-step Parent Setup wizard.
 * Creates NO mock child game.
 */
export function mountSetup(container, props = {}) {
  const { catalog = {}, assetBase = './', onComplete } = props;

  const doc = container.ownerDocument;
  const catalogItems = normalizeCatalogItems(catalog);
  container.replaceChildren();

  let destroyed = false;
  let busy = false;
  let step = 1;
  let cleanups = [];

  const draft = {
    pin: '',
    confirmPin: '',
    recoveryQuestion: '',
    recoveryAnswer: '',
    nickname: '',
    roughAgeBand: '4–5',
    avatarKey: AVATAR_KEYS[0],
    dailyLimitMinutes: 30,
  };

  function runCleanups() {
    for (const off of cleanups) {
      off();
    }
    cleanups = [];
  }

  function renderStepper() {
    const stepper = createSafeEl(doc, 'nav', {
      className: 'gc-stepper',
      attrs: { 'aria-label': 'Setup progress' },
    });
    const labels = ['1. Welcome', '2. Parent PIN', '3. Child Profile'];
    labels.forEach((label, idx) => {
      const num = idx + 1;
      const cls =
        num === step
          ? 'gc-stepper-dot is-active'
          : num < step
            ? 'gc-stepper-dot is-done'
            : 'gc-stepper-dot';
      stepper.append(createSafeEl(doc, 'span', { className: cls, text: label }));
    });
    return stepper;
  }

  function render() {
    runCleanups();
    container.replaceChildren();

    const shell = createSafeEl(doc, 'div', { className: 'gc-parent-shell' });
    const inner = createSafeEl(doc, 'div', { className: 'gc-parent-inner' });

    inner.append(
      createSafeEl(doc, 'header', { className: 'gc-parent-header' }),
      renderStepper(),
    );
    const header = inner.firstChild;
    header.append(
      createSafeEl(doc, 'h1', {
        className: 'gc-parent-title',
        text: 'Game Chef Setup',
      }),
    );

    if (step === 1) {
      const card = createSafeEl(doc, 'section', { className: 'gc-card' });
      card.append(
        createSafeEl(doc, 'h2', {
          className: 'gc-parent-title',
          text: 'You make the game. Your child plays it.',
        }),
        createSafeEl(doc, 'p', {
          className: 'gc-lead-copy',
          text: 'Plan a calm, playful learning game with any AI you already trust — then read and approve every question before your child sees it.',
        }),
        createSafeEl(doc, 'p', {
          className: 'gc-lead-copy',
          text: 'After setup, Game Chef works offline right on this device.',
        }),
      );

      const promise = createSafeEl(doc, 'div', { className: 'gc-privacy-card' });
      promise.append(
        createSafeEl(doc, 'strong', { text: 'Privacy Promise: ' }),
        doc.createTextNode('Names, recordings, and progress stay on this device.'),
      );
      card.append(promise);

      const actions = createSafeEl(doc, 'div', { className: 'gc-row' });
      const startBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-primary',
        text: 'Get Started',
        attrs: { type: 'button' },
      });
      const onStart = () => {
        step = 2;
        render();
      };
      startBtn.addEventListener('click', onStart);
      cleanups.push(() => startBtn.removeEventListener('click', onStart));
      actions.append(startBtn);
      card.append(actions);
      inner.append(card);
    } else if (step === 2) {
      const card = createSafeEl(doc, 'section', { className: 'gc-card' });
      card.append(
        createSafeEl(doc, 'h2', {
          className: 'gc-card-title',
          text: 'Set a 4-Digit Parent PIN',
        }),
        createSafeEl(doc, 'p', {
          className: 'gc-muted-copy',
          text: 'Your PIN keeps 3–6-year-olds out of Parent Studio. Using Forgot PIN later never wipes games, progress, or voice recordings.',
        }),
      );

      const form = createSafeEl(doc, 'form', {
        className: 'gc-settings-section',
        attrs: { novalidate: '' },
      });

      const pinField = createSafeEl(doc, 'div', { className: 'gc-field' });
      const pinId = 'gc-setup-pin';
      pinField.append(
        createSafeEl(doc, 'label', {
          className: 'gc-label',
          text: '4-Digit PIN',
          attrs: { for: pinId },
        }),
      );
      const pinInput = createSafeEl(doc, 'input', {
        className: 'gc-input',
        attrs: {
          id: pinId,
          type: 'password',
          inputmode: 'numeric',
          maxlength: '4',
          autocomplete: 'off',
          placeholder: 'e.g. 1234',
        },
      });
      pinInput.value = draft.pin;
      pinField.append(pinInput);

      const confirmField = createSafeEl(doc, 'div', { className: 'gc-field' });
      const confirmId = 'gc-setup-pin-confirm';
      confirmField.append(
        createSafeEl(doc, 'label', {
          className: 'gc-label',
          text: 'Confirm 4-Digit PIN',
          attrs: { for: confirmId },
        }),
      );
      const confirmInput = createSafeEl(doc, 'input', {
        className: 'gc-input',
        attrs: {
          id: confirmId,
          type: 'password',
          inputmode: 'numeric',
          maxlength: '4',
          autocomplete: 'off',
          placeholder: 'Repeat your 4 digits',
        },
      });
      confirmInput.value = draft.confirmPin;
      confirmField.append(confirmInput);

      const recCard = createSafeEl(doc, 'div', { className: 'gc-card-soft gc-settings-section' });
      recCard.append(
        createSafeEl(doc, 'strong', { text: 'Optional recovery question' }),
        createSafeEl(doc, 'p', {
          className: 'gc-muted-copy',
          text: 'You can always reset with a grown-up math check too.',
        }),
      );

      const qField = createSafeEl(doc, 'div', { className: 'gc-field' });
      const qId = 'gc-setup-rec-q';
      qField.append(
        createSafeEl(doc, 'label', {
          className: 'gc-label',
          text: 'Question (optional)',
          attrs: { for: qId },
        }),
      );
      const qInput = createSafeEl(doc, 'input', {
        className: 'gc-input',
        attrs: {
          id: qId,
          type: 'text',
          placeholder: 'e.g. First pet name?',
          maxlength: '120',
        },
      });
      qInput.value = draft.recoveryQuestion;
      qField.append(qInput);

      const aField = createSafeEl(doc, 'div', { className: 'gc-field' });
      const aId = 'gc-setup-rec-a';
      aField.append(
        createSafeEl(doc, 'label', {
          className: 'gc-label',
          text: 'Answer (optional)',
          attrs: { for: aId },
        }),
      );
      const aInput = createSafeEl(doc, 'input', {
        className: 'gc-input',
        attrs: {
          id: aId,
          type: 'text',
          autocomplete: 'off',
          maxlength: '120',
        },
      });
      aInput.value = draft.recoveryAnswer;
      aField.append(aInput);
      recCard.append(qField, aField);

      const errEl = createSafeEl(doc, 'p', {
        className: 'gc-error-text',
        attrs: { role: 'alert', hidden: '' },
      });

      const onPinSync = () => {
        draft.pin = pinInput.value.replace(/\D/g, '').slice(0, 4);
        if (pinInput.value !== draft.pin) {
          pinInput.value = draft.pin;
        }
      };
      const onConfirmSync = () => {
        draft.confirmPin = confirmInput.value.replace(/\D/g, '').slice(0, 4);
        if (confirmInput.value !== draft.confirmPin) {
          confirmInput.value = draft.confirmPin;
        }
      };
      const onQSync = () => {
        draft.recoveryQuestion = qInput.value;
      };
      const onASync = () => {
        draft.recoveryAnswer = aInput.value;
      };
      pinInput.addEventListener('input', onPinSync);
      confirmInput.addEventListener('input', onConfirmSync);
      qInput.addEventListener('input', onQSync);
      aInput.addEventListener('input', onASync);
      cleanups.push(
        () => pinInput.removeEventListener('input', onPinSync),
        () => confirmInput.removeEventListener('input', onConfirmSync),
        () => qInput.removeEventListener('input', onQSync),
        () => aInput.removeEventListener('input', onASync),
      );

      const actions = createSafeEl(doc, 'div', { className: 'gc-row' });
      const backBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-secondary',
        text: '← Back',
        attrs: { type: 'button' },
      });
      const onBack = () => {
        step = 1;
        render();
      };
      backBtn.addEventListener('click', onBack);
      cleanups.push(() => backBtn.removeEventListener('click', onBack));

      const nextBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-primary',
        text: 'Continue →',
        attrs: { type: 'submit' },
      });
      actions.append(backBtn, nextBtn);

      const onSubmit = (ev) => {
        ev.preventDefault();
        if (!isValidPinFormat(draft.pin)) {
          setSafeText(errEl, 'Please enter a 4-digit PIN using numbers 0–9.');
          errEl.removeAttribute('hidden');
          return;
        }
        if (draft.pin !== draft.confirmPin) {
          setSafeText(errEl, 'Those two PINs do not match. Please try again.');
          errEl.removeAttribute('hidden');
          return;
        }
        const qTrim = draft.recoveryQuestion.trim();
        const aTrim = draft.recoveryAnswer.trim();
        if ((qTrim && !aTrim) || (!qTrim && aTrim)) {
          setSafeText(
            errEl,
            'Fill in both the recovery question and answer, or leave both blank.',
          );
          errEl.removeAttribute('hidden');
          return;
        }
        errEl.setAttribute('hidden', '');
        step = 3;
        render();
      };
      form.addEventListener('submit', onSubmit);
      cleanups.push(() => form.removeEventListener('submit', onSubmit));

      form.append(pinField, confirmField, recCard, errEl, actions);
      card.append(form);
      inner.append(card);
    } else {
      const card = createSafeEl(doc, 'section', { className: 'gc-card' });
      card.append(
        createSafeEl(doc, 'h2', {
          className: 'gc-card-title',
          text: 'Create Your Child Profile',
        }),
        createSafeEl(doc, 'p', {
          className: 'gc-muted-copy',
          text: 'Everything here stays privately on this device.',
        }),
      );

      const form = createSafeEl(doc, 'form', {
        className: 'gc-settings-section',
        attrs: { novalidate: '' },
      });

      const nickField = createSafeEl(doc, 'div', { className: 'gc-field' });
      const nickId = 'gc-setup-nickname';
      nickField.append(
        createSafeEl(doc, 'label', {
          className: 'gc-label',
          text: 'Local nickname',
          attrs: { for: nickId },
        }),
      );
      const nickInput = createSafeEl(doc, 'input', {
        className: 'gc-input',
        attrs: {
          id: nickId,
          type: 'text',
          required: '',
          maxlength: '32',
          autocomplete: 'off',
          placeholder: 'e.g. Dino Explorer',
        },
      });
      nickInput.value = draft.nickname;
      const onNick = () => {
        draft.nickname = nickInput.value;
      };
      nickInput.addEventListener('input', onNick);
      cleanups.push(() => nickInput.removeEventListener('input', onNick));
      nickField.append(
        nickInput,
        createSafeEl(doc, 'span', {
          className: 'gc-muted-copy',
          text: 'Never shared with any AI consultant.',
        }),
      );

      const ageField = createSafeEl(doc, 'div', { className: 'gc-field' });
      const ageId = 'gc-setup-age';
      ageField.append(
        createSafeEl(doc, 'label', {
          className: 'gc-label',
          text: 'Rough age band',
          attrs: { for: ageId },
        }),
      );
      const ageSelect = createSafeEl(doc, 'select', {
        className: 'gc-select',
        attrs: { id: ageId },
      });
      for (const band of AGE_BANDS) {
        const opt = createSafeEl(doc, 'option', {
          text: band,
          attrs: { value: band },
        });
        if (band === draft.roughAgeBand) {
          opt.selected = true;
        }
        ageSelect.append(opt);
      }
      const onAge = () => {
        draft.roughAgeBand = ageSelect.value;
      };
      ageSelect.addEventListener('change', onAge);
      cleanups.push(() => ageSelect.removeEventListener('change', onAge));
      ageField.append(
        ageSelect,
        createSafeEl(doc, 'span', {
          className: 'gc-muted-copy',
          text: 'Guide only — games follow your child, not the age',
        }),
      );

      const avatarField = createSafeEl(doc, 'div', { className: 'gc-field' });
      avatarField.append(
        createSafeEl(doc, 'span', {
          className: 'gc-label',
          text: 'Favorite buddy avatar',
        }),
      );
      const avatarGrid = createSafeEl(doc, 'div', {
        className: 'gc-avatar-grid',
        attrs: { role: 'radiogroup', 'aria-label': 'Choose a buddy avatar' },
      });

      const avatarButtons = [];
      for (const key of AVATAR_KEYS) {
        const entry = catalogItems[key];
        const label = entry?.label || key.charAt(0).toUpperCase() + key.slice(1);
        const visual = resolveVisual({ artKey: key }, catalogItems);
        const tile = createSafeEl(doc, 'button', {
          className: key === draft.avatarKey ? 'gc-avatar-tile is-selected' : 'gc-avatar-tile',
          attrs: {
            type: 'button',
            role: 'radio',
            'aria-checked': key === draft.avatarKey ? 'true' : 'false',
            'data-avatar-key': key,
          },
        });
        if (visual.kind === 'image') {
          tile.append(
            createSafeEl(doc, 'img', {
              attrs: { src: resolveAssetSrc(visual.src, assetBase), alt: '' },
            }),
          );
        } else if (visual.kind === 'emoji') {
          tile.append(
            createSafeEl(doc, 'span', {
              text: visual.emoji,
              attrs: { 'aria-hidden': 'true' },
            }),
          );
        }
        tile.append(createSafeEl(doc, 'span', { text: label }));

        const onPick = () => {
          draft.avatarKey = key;
          for (const item of avatarButtons) {
            const selected = item.key === key;
            item.el.classList.toggle('is-selected', selected);
            item.el.setAttribute('aria-checked', selected ? 'true' : 'false');
          }
        };
        tile.addEventListener('click', onPick);
        cleanups.push(() => tile.removeEventListener('click', onPick));
        avatarButtons.push({ key, el: tile });
        avatarGrid.append(tile);
      }
      avatarField.append(avatarGrid);

      const limitField = createSafeEl(doc, 'div', { className: 'gc-field' });
      const limitId = 'gc-setup-limit';
      limitField.append(
        createSafeEl(doc, 'label', {
          className: 'gc-label',
          text: 'Daily active-play limit (minutes, 5–120)',
          attrs: { for: limitId },
        }),
      );
      const limitInput = createSafeEl(doc, 'input', {
        className: 'gc-input',
        attrs: {
          id: limitId,
          type: 'number',
          inputmode: 'numeric',
          min: '5',
          max: '120',
          step: '1',
        },
      });
      limitInput.value = String(draft.dailyLimitMinutes);
      const onLimit = () => {
        draft.dailyLimitMinutes = clampDailyLimit(limitInput.value);
      };
      limitInput.addEventListener('change', onLimit);
      cleanups.push(() => limitInput.removeEventListener('change', onLimit));
      limitField.append(
        limitInput,
        createSafeEl(doc, 'span', {
          className: 'gc-muted-copy',
          text: 'Counts active play only and pauses when idle or in Parent Studio.',
        }),
      );

      const errEl = createSafeEl(doc, 'p', {
        className: 'gc-error-text',
        attrs: { role: 'alert', hidden: '' },
      });

      const actions = createSafeEl(doc, 'div', { className: 'gc-row' });
      const backBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-secondary',
        text: '← Back',
        attrs: { type: 'button' },
      });
      const onBack = () => {
        draft.dailyLimitMinutes = clampDailyLimit(limitInput.value);
        step = 2;
        render();
      };
      backBtn.addEventListener('click', onBack);
      cleanups.push(() => backBtn.removeEventListener('click', onBack));

      const finishBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-primary',
        text: 'Finish Setup',
        attrs: { type: 'submit' },
      });
      actions.append(backBtn, finishBtn);

      const onSubmit = async (ev) => {
        ev.preventDefault();
        if (busy) {
          return;
        }
        const trimmedName = draft.nickname.trim();
        if (!trimmedName) {
          setSafeText(errEl, 'Please enter a local nickname for your child.');
          errEl.removeAttribute('hidden');
          return;
        }
        const dailyLimitMinutes = clampDailyLimit(limitInput.value);
        draft.dailyLimitMinutes = dailyLimitMinutes;
        errEl.setAttribute('hidden', '');
        busy = true;
        finishBtn.disabled = true;
        setSafeText(finishBtn, 'Saving...');

        try {
          const pinHash = await hashSecret(draft.pin);
          const qTrim = draft.recoveryQuestion.trim();
          const aTrim = draft.recoveryAnswer.trim();
          const recoveryAnswerHash = qTrim && aTrim ? await hashSecret(aTrim) : null;
          if (destroyed) {
            return;
          }
          await onComplete?.({
            pinHash,
            recoveryQuestion: qTrim && aTrim ? qTrim : '',
            recoveryAnswerHash,
            profile: {
              nickname: trimmedName,
              roughAgeBand: draft.roughAgeBand,
              avatarKey: draft.avatarKey,
              dailyLimitMinutes,
              scrubWords: [],
            },
          });
        } catch (err) {
          if (!destroyed) {
            busy = false;
            finishBtn.disabled = false;
            setSafeText(finishBtn, 'Finish Setup');
            setSafeText(errEl, err?.message || 'Could not save setup. Please try again.');
            errEl.removeAttribute('hidden');
          }
        }
      };
      form.addEventListener('submit', onSubmit);
      cleanups.push(() => form.removeEventListener('submit', onSubmit));

      form.append(nickField, ageField, avatarField, limitField, errEl, actions);
      card.append(form);
      inner.append(card);
    }

    shell.append(inner);
    container.append(shell);
  }

  render();

  return {
    destroy() {
      destroyed = true;
      runCleanups();
      container.replaceChildren();
    },
  };
}
