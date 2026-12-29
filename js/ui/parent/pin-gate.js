import {
  generateMathChallenge,
  hashSecret,
  isValidPinFormat,
  verifyForgotPinChallenge,
  verifyPin,
} from '../../engine/pin.js';
import { createSafeEl, setSafeText } from '../safe-text.js';
import { attachPressAndHold } from '../child/shared.js';

/**
 * Parent PIN Gate with touch keypad, keyboard entry, and 5s hold Forgot PIN recovery.
 */
export function mountPinGate(container, props = {}) {
  const {
    settings,
    title = 'Parent Studio',
    onUnlock,
    onResetPin,
    onCancel,
  } = props;

  const doc = container.ownerDocument;
  container.replaceChildren();

  let destroyed = false;
  let currentPinHash = settings?.pinHash || '';
  let mode = 'pin'; // 'pin' | 'forgot-check' | 'reset-pin'
  let digits = '';
  let checking = false;
  let statusMsg = '';
  let statusIsNotice = false;
  let mathChallenge = null;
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
    const card = createSafeEl(doc, 'section', { className: 'gc-card gc-pin-card' });

    if (mode === 'pin') {
      card.append(
        createSafeEl(doc, 'h1', { className: 'gc-parent-title', text: title }),
        createSafeEl(doc, 'p', {
          className: 'gc-muted-copy',
          text: 'Enter your 4-digit grown-up PIN.',
        }),
      );

      const dotsWrap = createSafeEl(doc, 'div', {
        className: 'gc-pin-dots',
        attrs: {
          role: 'status',
          'aria-live': 'polite',
          'aria-label': `${digits.length} of 4 PIN digits entered`,
        },
      });
      const dotEls = [];
      for (let i = 0; i < 4; i += 1) {
        const dot = createSafeEl(doc, 'span', {
          className: i < digits.length ? 'gc-pin-dot is-filled' : 'gc-pin-dot',
          attrs: { 'aria-hidden': 'true' },
        });
        dotEls.push(dot);
        dotsWrap.append(dot);
      }

      const msgEl = createSafeEl(doc, 'p', {
        className: statusIsNotice ? 'gc-checker-ok' : 'gc-error-text',
        text: statusMsg,
        attrs: { role: statusIsNotice ? 'status' : 'alert' },
      });
      if (!statusMsg) {
        msgEl.setAttribute('hidden', '');
      }

      function syncDots() {
        dotsWrap.setAttribute('aria-label', `${digits.length} of 4 PIN digits entered`);
        dotEls.forEach((dot, i) => {
          dot.classList.toggle('is-filled', i < digits.length);
        });
      }

      function showError(text) {
        statusIsNotice = false;
        statusMsg = text;
        msgEl.className = 'gc-error-text';
        msgEl.setAttribute('role', 'alert');
        setSafeText(msgEl, text);
        msgEl.removeAttribute('hidden');
      }

      function clearError() {
        statusIsNotice = false;
        statusMsg = '';
        msgEl.className = 'gc-error-text';
        msgEl.setAttribute('role', 'alert');
        setSafeText(msgEl, '');
        msgEl.setAttribute('hidden', '');
      }

      async function handleDigit(d) {
        if (checking || digits.length >= 4) {
          return;
        }
        clearError();
        digits += d;
        syncDots();
        if (digits.length === 4) {
          checking = true;
          const attempt = digits;
          try {
            const ok = await verifyPin(attempt, currentPinHash);
            if (destroyed || mode !== 'pin') {
              return;
            }
            if (ok) {
              digits = '';
              await onUnlock?.();
              return;
            }
            digits = '';
            syncDots();
            showError("That PIN didn't match. Please try again.");
          } catch {
            if (!destroyed && mode === 'pin') {
              digits = '';
              syncDots();
              showError('Could not check your PIN right now. Please try again.');
            }
          } finally {
            checking = false;
          }
        }
      }

      function handleBackspace() {
        if (checking || digits.length === 0) {
          return;
        }
        digits = digits.slice(0, -1);
        syncDots();
      }

      function handleClear() {
        if (checking) {
          return;
        }
        digits = '';
        clearError();
        syncDots();
      }

      const keypad = createSafeEl(doc, 'div', {
        className: 'gc-keypad',
        attrs: { role: 'group', 'aria-label': 'PIN keypad' },
      });
      const layout = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Clear', '0', '⌫'];
      for (const label of layout) {
        const isUtil = label === 'Clear' || label === '⌫';
        const btn = createSafeEl(doc, 'button', {
          className: isUtil ? 'gc-keypad-btn is-util' : 'gc-keypad-btn',
          text: label,
          attrs: {
            type: 'button',
            'aria-label': label === '⌫' ? 'Backspace' : label,
          },
        });
        const onClick = () => {
          if (label === 'Clear') {
            handleClear();
          } else if (label === '⌫') {
            handleBackspace();
          } else {
            handleDigit(label);
          }
        };
        btn.addEventListener('click', onClick);
        cleanups.push(() => btn.removeEventListener('click', onClick));
        keypad.append(btn);
      }

      const onKeyDown = (ev) => {
        if (mode !== 'pin') {
          return;
        }
        if (/^[0-9]$/.test(ev.key)) {
          ev.preventDefault();
          handleDigit(ev.key);
        } else if (ev.key === 'Backspace') {
          ev.preventDefault();
          handleBackspace();
        } else if (ev.key === 'Escape') {
          ev.preventDefault();
          onCancel?.();
        }
      };
      doc.addEventListener('keydown', onKeyDown);
      cleanups.push(() => doc.removeEventListener('keydown', onKeyDown));

      const forgotLabel = createSafeEl(doc, 'p', {
        className: 'gc-muted-copy',
        text: 'Forgot PIN? Hold 5 seconds to reset PIN (keeps all games & recordings).',
      });
      const forgotBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-hold-btn',
        text: 'Hold 5 seconds to reset PIN',
        attrs: { type: 'button' },
      });
      const holdCleanup = attachPressAndHold(forgotBtn, {
        durationMs: 5000,
        onProgress(ratio) {
          if (ratio > 0 && ratio < 1) {
            const left = Math.max(1, Math.ceil((1 - ratio) * 5));
            setSafeText(forgotBtn, `Keep holding… ${left}s`);
          } else if (ratio === 0) {
            setSafeText(forgotBtn, 'Hold 5 seconds to reset PIN');
          }
        },
        onComplete() {
          if (destroyed) {
            return;
          }
          mathChallenge = generateMathChallenge();
          statusMsg = '';
          statusIsNotice = false;
          digits = '';
          mode = 'forgot-check';
          render();
        },
      });
      cleanups.push(holdCleanup);

      const cancelBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-secondary',
        text: 'Cancel',
        attrs: { type: 'button' },
      });
      const onCancelClick = () => onCancel?.();
      cancelBtn.addEventListener('click', onCancelClick);
      cleanups.push(() => cancelBtn.removeEventListener('click', onCancelClick));

      card.append(dotsWrap, msgEl, keypad, forgotLabel, forgotBtn, cancelBtn);
    } else if (mode === 'forgot-check') {
      if (!mathChallenge) {
        mathChallenge = generateMathChallenge();
      }
      card.append(
        createSafeEl(doc, 'h1', { className: 'gc-card-title', text: 'Grown-up Check' }),
        createSafeEl(doc, 'p', {
          className: 'gc-muted-copy',
          text: 'Resetting your PIN never erases games, progress, or voice recordings.',
        }),
      );

      const form = createSafeEl(doc, 'form', {
        className: 'gc-settings-section',
        attrs: { novalidate: '' },
      });

      const mathField = createSafeEl(doc, 'div', { className: 'gc-field' });
      const mathId = 'gc-forgot-math';
      mathField.append(
        createSafeEl(doc, 'label', {
          className: 'gc-label',
          text: mathChallenge.prompt,
          attrs: { for: mathId },
        }),
      );
      const mathInput = createSafeEl(doc, 'input', {
        className: 'gc-input',
        attrs: {
          id: mathId,
          type: 'text',
          inputmode: 'numeric',
          autocomplete: 'off',
          placeholder: 'Type the answer',
        },
      });
      mathField.append(mathInput);
      form.append(mathField);

      let recoveryInput = null;
      const hasRecovery = Boolean(
        settings?.recoveryQuestion && settings?.recoveryAnswerHash,
      );
      if (hasRecovery) {
        const recField = createSafeEl(doc, 'div', { className: 'gc-field' });
        const recId = 'gc-forgot-rec';
        recField.append(
          createSafeEl(doc, 'label', {
            className: 'gc-label',
            text: `Or answer: ${settings.recoveryQuestion}`,
            attrs: { for: recId },
          }),
        );
        recoveryInput = createSafeEl(doc, 'input', {
          className: 'gc-input',
          attrs: {
            id: recId,
            type: 'text',
            autocomplete: 'off',
            placeholder: 'Your saved recovery answer',
          },
        });
        recField.append(recoveryInput);
        form.append(recField);
      }

      const errEl = createSafeEl(doc, 'p', {
        className: 'gc-error-text',
        attrs: { role: 'alert', hidden: '' },
      });

      const verifyBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-primary',
        text: 'Check Answer',
        attrs: { type: 'submit' },
      });
      const backBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-secondary',
        text: '← Back to PIN',
        attrs: { type: 'button' },
      });
      const onBack = () => {
        statusMsg = '';
        mode = 'pin';
        render();
      };
      backBtn.addEventListener('click', onBack);
      cleanups.push(() => backBtn.removeEventListener('click', onBack));

      const onSubmit = async (ev) => {
        ev.preventDefault();
        if (checking) {
          return;
        }
        checking = true;
        try {
          const ok = await verifyForgotPinChallenge({
            mathChallenge,
            mathInput: mathInput.value,
            recoveryAnswerHash: settings?.recoveryAnswerHash,
            recoveryInput: recoveryInput ? recoveryInput.value : '',
          });
          if (destroyed) {
            return;
          }
          if (ok) {
            statusMsg = '';
            mode = 'reset-pin';
            render();
            return;
          }
          setSafeText(errEl, "That answer didn't match. Please try again.");
          errEl.removeAttribute('hidden');
        } catch {
          if (!destroyed) {
            setSafeText(errEl, 'Could not verify right now. Please try again.');
            errEl.removeAttribute('hidden');
          }
        } finally {
          checking = false;
        }
      };
      form.addEventListener('submit', onSubmit);
      cleanups.push(() => form.removeEventListener('submit', onSubmit));

      form.append(errEl, verifyBtn, backBtn);
      card.append(form);
    } else {
      card.append(
        createSafeEl(doc, 'h1', { className: 'gc-card-title', text: 'Set New 4-Digit PIN' }),
        createSafeEl(doc, 'p', {
          className: 'gc-muted-copy',
          text: 'Your games, progress, and voice recordings stay right where they are.',
        }),
      );

      const form = createSafeEl(doc, 'form', {
        className: 'gc-settings-section',
        attrs: { novalidate: '' },
      });

      const pinField = createSafeEl(doc, 'div', { className: 'gc-field' });
      const pinId = 'gc-reset-pin';
      pinField.append(
        createSafeEl(doc, 'label', {
          className: 'gc-label',
          text: 'New 4-Digit PIN',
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
        },
      });
      pinField.append(pinInput);

      const confirmField = createSafeEl(doc, 'div', { className: 'gc-field' });
      const confirmId = 'gc-reset-pin-confirm';
      confirmField.append(
        createSafeEl(doc, 'label', {
          className: 'gc-label',
          text: 'Confirm New PIN',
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
        },
      });
      confirmField.append(confirmInput);

      const sanitizeInput = (inputEl) => {
        const cleaned = inputEl.value.replace(/\D/g, '').slice(0, 4);
        if (inputEl.value !== cleaned) {
          inputEl.value = cleaned;
        }
      };
      const onPinIn = () => sanitizeInput(pinInput);
      const onConfirmIn = () => sanitizeInput(confirmInput);
      pinInput.addEventListener('input', onPinIn);
      confirmInput.addEventListener('input', onConfirmIn);
      cleanups.push(
        () => pinInput.removeEventListener('input', onPinIn),
        () => confirmInput.removeEventListener('input', onConfirmIn),
      );

      const errEl = createSafeEl(doc, 'p', {
        className: 'gc-error-text',
        attrs: { role: 'alert', hidden: '' },
      });

      const saveBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-primary',
        text: 'Save New PIN',
        attrs: { type: 'submit' },
      });
      const cancelBtn = createSafeEl(doc, 'button', {
        className: 'gc-btn gc-btn-secondary',
        text: 'Cancel',
        attrs: { type: 'button' },
      });
      const onCancelClick = () => onCancel?.();
      cancelBtn.addEventListener('click', onCancelClick);
      cleanups.push(() => cancelBtn.removeEventListener('click', onCancelClick));

      const onSubmit = async (ev) => {
        ev.preventDefault();
        if (checking) {
          return;
        }
        const nextPin = pinInput.value.replace(/\D/g, '').slice(0, 4);
        const confirmPin = confirmInput.value.replace(/\D/g, '').slice(0, 4);
        if (!isValidPinFormat(nextPin)) {
          setSafeText(errEl, 'Please enter a 4-digit PIN using numbers 0–9.');
          errEl.removeAttribute('hidden');
          return;
        }
        if (nextPin !== confirmPin) {
          setSafeText(errEl, 'Those two PINs do not match. Please try again.');
          errEl.removeAttribute('hidden');
          return;
        }
        checking = true;
        saveBtn.disabled = true;
        errEl.setAttribute('hidden', '');
        try {
          const pinHash = await hashSecret(nextPin);
          if (destroyed) {
            return;
          }
          await onResetPin?.({ pinHash });
          if (!destroyed) {
            currentPinHash = pinHash;
            mode = 'pin';
            digits = '';
            statusMsg = 'New PIN saved — enter it to unlock Parent Studio.';
            statusIsNotice = true;
            render();
          }
        } catch (err) {
          if (!destroyed) {
            saveBtn.disabled = false;
            setSafeText(errEl, err?.message || 'Could not save new PIN. Please try again.');
            errEl.removeAttribute('hidden');
          }
        } finally {
          checking = false;
        }
      };
      form.addEventListener('submit', onSubmit);
      cleanups.push(() => form.removeEventListener('submit', onSubmit));

      form.append(pinField, confirmField, errEl, saveBtn, cancelBtn);
      card.append(form);
    }

    inner.append(card);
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
