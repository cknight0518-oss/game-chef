import { shuffleChoices } from '../../engine/mastery.js';
import { createSafeEl, setSafeText } from '../safe-text.js';
import { resolveVisual } from '../visuals.js';
import { resolveAssetSrc } from './shared.js';

/**
 * Renders a `pick` question stage (2-3 shuffled choices, optional promptDisplay).
 * Invariant: when `item.data.pictureOnly === true`, word labels are NEVER rendered.
 */
export function mountPickStage(container, props = {}) {
  const {
    item,
    catalog = {},
    assetBase = './',
    readOnly = false,
    onSelectChoice,
    rng,
  } = props;

  const doc = container.ownerDocument;
  container.replaceChildren();

  const data = item && typeof item.data === 'object' ? item.data : {};
  const pictureOnly = data.pictureOnly === true;
  const promptDisplay =
    typeof data.promptDisplay === 'string' && data.promptDisplay.trim()
      ? data.promptDisplay.trim()
      : '';

  const root = createSafeEl(doc, 'div', {
    className: promptDisplay ? 'gc-pick-stage has-prompt-display' : 'gc-pick-stage',
  });

  if (promptDisplay) {
    const promptCard = createSafeEl(doc, 'div', {
      className: 'gc-prompt-display',
      text: promptDisplay,
      attrs: { 'data-testid': 'prompt-display' },
    });
    root.append(promptCard);
  }

  const grid = createSafeEl(doc, 'div', {
    className: 'gc-choice-grid',
    attrs: { role: 'group', 'aria-label': 'Answer choices' },
  });

  const choices = shuffleChoices(Array.isArray(data.choices) ? data.choices : [], rng);
  const buttonsById = new Map();
  const cleanups = [];

  choices.forEach((choice, idx) => {
    if (!choice || typeof choice !== 'object') {
      return;
    }
    const choiceId = typeof choice.id === 'string' && choice.id ? choice.id : `choice-${idx}`;
    const visual = resolveVisual(choice, catalog);
    const hasLabel =
      !pictureOnly && typeof choice.label === 'string' && choice.label.trim().length > 0;
    const hasNumberValue =
      !pictureOnly && !hasLabel && typeof choice.value === 'number' && Number.isFinite(choice.value);

    const ariaLabel = pictureOnly
      ? `Picture choice ${idx + 1}`
      : hasLabel
        ? choice.label.trim()
        : hasNumberValue
          ? String(choice.value)
          : `Choice ${idx + 1}`;

    const btn = createSafeEl(doc, 'button', {
      className:
        visual.kind === 'error' && (hasLabel || hasNumberValue)
          ? 'gc-choice-btn is-number'
          : 'gc-choice-btn',
      attrs: {
        type: 'button',
        'data-choice-id': choiceId,
        'aria-label': ariaLabel,
      },
    });

    if (readOnly) {
      btn.disabled = true;
    }

    if (visual.kind === 'image') {
      const media = createSafeEl(doc, 'span', {
        className: 'gc-choice-media',
        attrs: { 'aria-hidden': 'true' },
      });
      const img = createSafeEl(doc, 'img', {
        className: 'gc-visual-img',
        attrs: {
          src: resolveAssetSrc(visual.src, assetBase),
          alt: '',
          decoding: 'async',
        },
      });
      media.append(img);
      btn.append(media);
    } else if (visual.kind === 'emoji') {
      const media = createSafeEl(doc, 'span', {
        className: 'gc-choice-media',
        attrs: { 'aria-hidden': 'true' },
      });
      const sticker = createSafeEl(doc, 'span', {
        className: 'gc-emoji-sticker',
        text: visual.emoji,
      });
      media.append(sticker);
      btn.append(media);
    } else if (visual.kind === 'error' && (pictureOnly || (!hasLabel && !hasNumberValue))) {
      const media = createSafeEl(doc, 'span', {
        className: 'gc-choice-media',
        attrs: { 'aria-hidden': 'true' },
      });
      const fallback = createSafeEl(doc, 'span', {
        className: 'gc-emoji-sticker gc-missing-picture',
        text: visual.code || 'MISSING_PICTURE',
        attrs: { 'data-testid': 'missing-picture' },
      });
      media.append(fallback);
      btn.append(media);
    }

    // Never render choice.label when pictureOnly === true.
    if (hasLabel) {
      const labelEl = createSafeEl(doc, 'span', {
        className: 'gc-choice-label',
      });
      setSafeText(labelEl, choice.label.trim());
      btn.append(labelEl);
    } else if (hasNumberValue) {
      const numEl = createSafeEl(doc, 'span', {
        className: 'gc-choice-label',
      });
      setSafeText(numEl, String(choice.value));
      btn.append(numEl);
    }

    const onClick = () => {
      if (btn.disabled || readOnly) {
        return;
      }
      onSelectChoice?.(choice);
    };
    btn.addEventListener('click', onClick);
    cleanups.push(() => btn.removeEventListener('click', onClick));

    buttonsById.set(choiceId, btn);
    grid.append(btn);
  });

  root.append(grid);
  container.append(root);

  return {
    highlightTarget(choiceId) {
      for (const [id, btn] of buttonsById.entries()) {
        btn.classList.toggle('is-guided', id === choiceId);
      }
    },
    markChoice(choiceId, state) {
      const btn = buttonsById.get(choiceId);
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
      for (const btn of buttonsById.values()) {
        btn.disabled = isOff;
      }
    },
    destroy() {
      for (const off of cleanups) {
        off();
      }
      buttonsById.clear();
      container.replaceChildren();
    },
  };
}
