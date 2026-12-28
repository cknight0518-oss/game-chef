function buildCountSequence(start, end) {
  const nums = [];
  for (let n = start; n <= end; n += 1) {
    nums.push(String(n));
  }
  return nums.join(', ');
}

function buildMathCheckSteps(mathCheck) {
  if (
    !mathCheck ||
    typeof mathCheck !== 'object' ||
    !Number.isInteger(mathCheck.a) ||
    !Number.isInteger(mathCheck.b) ||
    !Number.isInteger(mathCheck.answer)
  ) {
    return [];
  }

  const { op, a, b, answer } = mathCheck;

  if (op === '+') {
    const firstGroup = a > 0 ? buildCountSequence(1, a) : '0';
    const secondGroup = b > 0 ? buildCountSequence(a + 1, answer) : String(answer);
    return [
      {
        speak: `Let's count the first group: ${firstGroup}.`,
      },
      {
        speak:
          b > 0
            ? `Now count ${b} more: ${secondGroup}. That makes ${answer}!`
            : `Adding 0 more still makes ${answer}!`,
      },
    ];
  }

  if (op === '-') {
    const verb = answer === 1 ? 'is' : 'are';
    return [
      {
        speak: `Start with ${a}. Take away ${b}, and ${answer} ${verb} left!`,
      },
    ];
  }

  return [];
}

function buildPickWalkthrough(item) {
  const choices = Array.isArray(item?.data?.choices) ? item.data.choices : [];
  const rightChoice = choices.find((choice) => choice && choice.isCorrect === true) ?? null;

  const steps = buildMathCheckSteps(item?.data?.mathCheck);

  const whyText = typeof item?.why === 'string' && item.why.trim() ? item.why.trim() : '';
  const labelText =
    typeof rightChoice?.label === 'string' && rightChoice.label.trim()
      ? rightChoice.label.trim()
      : '';
  const speak =
    whyText ||
    (labelText
      ? `The right answer is ${labelText}! Tap it to finish.`
      : 'Tap the glowing answer to finish!');

  const finalStep =
    rightChoice && typeof rightChoice.id === 'string' && rightChoice.id
      ? { speak, highlightTarget: rightChoice.id }
      : { speak };

  steps.push(finalStep);

  return {
    mode: 'guided-finish',
    steps,
    requireChildFinishTap: true,
  };
}

function buildCountWalkthrough(item) {
  const rawTarget = item?.data?.targetCount;
  const targetCount = Number.isInteger(rawTarget) && rawTarget > 0 ? rawTarget : 0;

  const steps = [];
  for (let i = 1; i <= targetCount; i += 1) {
    steps.push({
      speak: String(i),
      countIndex: i - 1,
    });
  }

  const whyText = typeof item?.why === 'string' && item.why.trim() ? item.why.trim() : '';
  const summarySpeak =
    whyText ||
    (targetCount > 0 ? `That makes ${targetCount}! Now tap ${targetCount}.` : 'Let us count together!');

  steps.push(
    targetCount > 0
      ? { speak: summarySpeak, highlightTarget: String(targetCount) }
      : { speak: summarySpeak }
  );

  return {
    mode: 'guided-finish',
    steps,
    requireChildFinishTap: true,
  };
}

export function buildWalkthrough(levelType, item) {
  if (levelType === 'pick') {
    return buildPickWalkthrough(item);
  }
  if (levelType === 'count') {
    return buildCountWalkthrough(item);
  }

  const fallbackSpeak =
    typeof item?.why === 'string' && item.why.trim()
      ? item.why.trim()
      : 'Let us look closely together!';

  return {
    mode: 'guided-finish',
    steps: [{ speak: fallbackSpeak }],
    requireChildFinishTap: true,
  };
}
