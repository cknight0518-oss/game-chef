import { shuffleChoices } from '../../engine/mastery.js';
import { createSafeEl } from '../safe-text.js';
import { resolveVisual } from '../visuals.js';
import { resolveAssetSrc } from './shared.js';

function getDensityForCount(targetCount) {
  if (targetCount <= 5) {
    return 'small';
  }
  if (targetCount <= 10) {
    return 'medium';
  }
  return 'dense';
}

/**
 * Renders a `count` question stage (1..20 countable items + 3 shuffled numeric choices).
 * Invariants:
 * - Tapping an item highlights it with a soft pulse and NEVER shows a running total.
 * - Tapping an answer choice works immediately without requiring all items to be tapped.
 */
export function mountCountStage(container, props = {}) {
  const {
    item,
    catalog = {},
    assetBase = './',
    readOnly = false,
    onSelectChoice,
    onItemTap,
    rng,
  } = props;

  const doc = container.ownerDocument;
  container.replaceChildren();

  const data = item && typeof item.data === 'object' ? item.data : {};
  const targetCount =
    Number.isInteger(data.targetCount) && data.targetCount > 0 ? data.targetCount : 1;
  const visual = resolveVisual(data, catalog);

  const root = createSafeEl(doc, 'div', { className: 'gc-count-stage' });
  const field = createSafeEl(doc, 'div', {
    className: 'gc-count-field',
    attrs: {
      'data-density': getDensityForCount(targetCount),
      'data-count': String(targetCount),
      role: 'group',
      'aria-label': 'Items to count',
    },
  });

  const itemButtons = [];
  const cleanups = [];

  for (let idx = 0; idx < targetCount; idx += 1) {
    const itemBtn = createSafeEl(doc, 'button', {
      className: 'gc-count-item',
      attrs: {
        type: 'button',
        'aria-pressed': 'false',
        'aria-label': 'Count item',
        'data-count-index': String(idx),
      },
    });

    if (visual.kind === 'image') {
      const img = createSafeEl(doc, 'img', {
        className: 'gc-visual-img',
        attrs: {
          src: resolveAssetSrc(visual.src, assetBase),
          alt: '',
          decoding: 'async',
        },
      });
      itemBtn.append(img);
    } else if (visual.kind === 'emoji') {
      const sticker = createSafeEl(doc, 'span', {
        className: 'gc-emoji-sticker',
        text: visual.emoji,
        attrs: { 'aria-hidden': 'true' },
      });
      itemBtn.append(sticker);
    } else if (visual.kind === 'error') {
      const fallback = createSafeEl(doc, 'span', {
        className: 'gc-emoji-sticker gc-missing-picture',
        text: visual.code || 'MISSING_PICTURE',
        attrs: { 'aria-hidden': 'true', 'data-testid': 'missing-picture' },
      });
      itemBtn.append(fallback);
    }

    const onTap = () => {
      if (readOnly) {
        return;
      }
      const nextPressed = !itemBtn.classList.contains('is-counted');
      itemBtn.classList.toggle('is-counted', nextPressed);
      itemBtn.setAttribute('aria-pressed', nextPressed ? 'true' : 'false');
      onItemTap?.(idx);
    };

    itemBtn.addEventListener('click', onTap);
    cleanups.push(() => itemBtn.removeEventListener('click', onTap));
    itemButtons.push(itemBtn);
    field.append(itemBtn);
  }

  const choicesWrap = createSafeEl(doc, 'div', {
    className: 'gc-count-choices',
    attrs: { role: 'group', 'aria-label': 'Number choices' },
  });

  const choices = shuffleChoices(Array.isArray(data.choices) ? data.choices : [], rng);
  const choiceButtonsByValue = new Map();

  choices.forEach((rawNum) => {
    const num = Number(rawNum);
    if (!Number.isFinite(num)) {
      return;
    }
    const valKey = String(num);
    const btn = createSafeEl(doc, 'button', {
      className: 'gc-choice-btn is-number',
      text: valKey,
      attrs: {
        type: 'button',
        'data-choice-value': valKey,
        'aria-label': valKey,
      },
    });
    if (readOnly) {
      btn.disabled = true;
    }

    const onClick = () => {
      if (btn.disabled || readOnly) {
        return;
      }
      onSelectChoice?.(num);
    };
    btn.addEventListener('click', onClick);
    cleanups.push(() => btn.removeEventListener('click', onClick));
    choiceButtonsByValue.set(valKey, btn);
    choicesWrap.append(btn);
  });

  root.append(field, choicesWrap);
  container.append(root);

  return {
    highlightCountIndex(idx) {
      itemButtons.forEach((btn, i) => {
        btn.classList.toggle('is-walkthrough-active', i === idx);
        if (i <= idx) {
          btn.classList.add('is-counted');
          btn.setAttribute('aria-pressed', 'true');
        }
      });
    },
    clearCountHighlights() {
      itemButtons.forEach((btn) => {
        btn.classList.remove('is-walkthrough-active', 'is-counted');
        btn.setAttribute('aria-pressed', 'false');
      });
    },
    highlightTarget(valueStr) {
      const targetKey = String(valueStr ?? '');
      for (const [key, btn] of choiceButtonsByValue.entries()) {
        btn.classList.toggle('is-guided', key === targetKey);
      }
    },
    markChoice(num, state) {
      const btn = choiceButtonsByValue.get(String(num));
      if (!btn) {
        return;
      }
      btn.classList.remove('is-correct', 'is-missed', 'is-guided');
      if (state === 'correct') {
        btn.classList.add('is-correct');
      } else if (state === 'missed') {
        btn.classList.add('is-missed');
      } else if (state === 'guided') {
        btn.classList.add('is-guided');
      }
    },
    setDisabled(disabled) {
      const isOff = Boolean(disabled) || readOnly;
      for (const btn of choiceButtonsByValue.values()) {
        btn.disabled = isOff;
      }
    },
    destroy() {
      for (const off of cleanups) {
        off();
      }
      itemButtons.length = 0;
      choiceButtonsByValue.clear();
      container.replaceChildren();
    },
  };
}
