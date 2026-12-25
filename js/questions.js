/* Pure question builders. Piece 1 implements `pick`; Piece 3 adds the other 6 level types. */

export function randInt(min, max, rng = Math.random) {
  return min + Math.floor(rng() * (max - min + 1));
}

export function pickOne(items, rng = Math.random) {
  return items[randInt(0, items.length - 1, rng)];
}

export function shuffle(items, rng = Math.random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randInt(0, i, rng);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function makePickQuestion(level, options = {}) {
  const { easy = false, hot = false, rng = Math.random } = options;
  const item = pickOne(level.questions, rng);
  const hideHelp = !easy && hot && rng() < 0.5;
  const wrongs = shuffle(item.wrong, rng).slice(0, 2);
  const choices = shuffle([item.answer, ...wrongs], rng).map(v => ({ v, t: v }));

  return {
    l: level,
    type: "pick",
    miss: 0,
    ask: item.ask || level.ask || "",
    show: item.show || "",
    help: hideHelp ? "" : (item.help || ""),
    answer: item.answer,
    ans: item.answer,
    wrong: item.wrong,
    hint: item.hint || level.hint || "",
    why: item.why || "",
    key: `${item.ask || ""}|${item.show || ""}`,
    ch: choices
  };
}

export function makeQuestion(level, options = {}) {
  if (level.type === "pick") return makePickQuestion(level, options);
  throw new Error(`Unsupported level type in Piece 1: ${level.type}`);
}
