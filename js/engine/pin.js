const PIN_FORMAT_REGEX = /^[0-9]{4}$/;
const STRICT_INTEGER_REGEX = /^-?\d+$/;
const TEXT_ENCODER = new TextEncoder();

function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function sampleInt(min, max, rng) {
  const raw = rng();
  const clamped = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 0.999999999999) : 0;
  return min + Math.floor(clamped * (max - min + 1));
}

function matchesMathChallenge(mathChallenge, mathInput) {
  if (!mathChallenge || typeof mathChallenge !== 'object') {
    return false;
  }
  if (!Number.isSafeInteger(mathChallenge.answer)) {
    return false;
  }
  if (typeof mathInput !== 'string' && typeof mathInput !== 'number') {
    return false;
  }
  const trimmed = String(mathInput).trim();
  if (!STRICT_INTEGER_REGEX.test(trimmed)) {
    return false;
  }
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed === mathChallenge.answer;
}

export function isValidPinFormat(pin) {
  return typeof pin === 'string' && PIN_FORMAT_REGEX.test(pin);
}

export async function hashSecret(value) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto subtle API is unavailable');
  }
  const normalized = String(value ?? '').trim().toLowerCase();
  const bytes = TEXT_ENCODER.encode(normalized);
  const digestBuffer = await subtle.digest('SHA-256', bytes);
  const digestBytes = new Uint8Array(digestBuffer);
  let hex = '';
  for (let i = 0; i < digestBytes.length; i += 1) {
    hex += digestBytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export async function verifyPin(pin, storedHash) {
  if (!isValidPinFormat(pin)) {
    return false;
  }
  if (typeof storedHash !== 'string' || storedHash.length === 0) {
    return false;
  }
  const digest = await hashSecret(pin);
  return constantTimeEqual(digest, storedHash);
}

export function generateMathChallenge(rng = Math.random) {
  const randomFn = typeof rng === 'function' ? rng : Math.random;
  const aTens = sampleInt(1, 8, randomFn);
  const bTens = sampleInt(1, 8, randomFn);
  const aOnes = sampleInt(2, 9, randomFn);
  const bOnes = sampleInt(10 - aOnes, 9, randomFn);
  const a = aTens * 10 + aOnes;
  const b = bTens * 10 + bOnes;

  return {
    a,
    b,
    prompt: `What is ${a} + ${b}?`,
    answer: a + b,
  };
}

export async function verifyForgotPinChallenge({
  mathChallenge,
  mathInput,
  recoveryAnswerHash,
  recoveryInput,
} = {}) {
  if (matchesMathChallenge(mathChallenge, mathInput)) {
    return true;
  }

  if (
    typeof recoveryAnswerHash === 'string' &&
    recoveryAnswerHash.length > 0 &&
    typeof recoveryInput === 'string' &&
    recoveryInput.trim().length > 0
  ) {
    const digest = await hashSecret(recoveryInput);
    if (constantTimeEqual(digest, recoveryAnswerHash)) {
      return true;
    }
  }

  return false;
}
