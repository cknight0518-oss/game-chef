/* Local-only storage and safe text helpers. Nothing about the child leaves the device. */

export const STORAGE_KEY = "learning-game-kit-v1";

const ESC_MAP = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
};

export function esc(text) {
  return String(text ?? "").replace(/[&<>"']/g, ch => ESC_MAP[ch]);
}

export function named(text, nickname = "") {
  const clean = String(nickname || "").trim() || "friend";
  return String(text ?? "").replaceAll("{name}", clean);
}

export function createFreshState() {
  return {
    v: 1,
    name: "",
    minutes: 30,
    voice: true,
    sfx: true,
    coplay: false,
    cur: null,
    games: {},
    progress: {},
    day: { d: "", sec: 0, extra: 0 }
  };
}

export function loadState(storage = typeof localStorage !== "undefined" ? localStorage : null) {
  const base = createFreshState();
  if (!storage) return base;
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return base;
    return Object.assign(base, parsed, {
      day: Object.assign(base.day, parsed.day && typeof parsed.day === "object" ? parsed.day : {})
    });
  } catch {
    return base;
  }
}

export function saveState(state, storage = typeof localStorage !== "undefined" ? localStorage : null) {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
