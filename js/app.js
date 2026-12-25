/* Piece 1 entry point: boots the player, offline service worker, storybook worlds, and sample game. */

import { esc, loadState, saveState } from "./storage.js";
import { makeQuestion } from "./questions.js";
import { renderArt } from "./art.js";
import { THEME_NAMES, applyWorld } from "./worlds.js";
import { createAudio } from "./audio.js";
import { playQuestion } from "./player.js";
import { GARDEN_SAMPLE_GAME } from "../games/garden-sample.js";

const $ = sel => document.querySelector(sel);
const PIECE1_ROUND = 5;

const state = loadState();
const audio = createAudio(() => state);
const game = GARDEN_SAMPLE_GAME;
const levels = game.phases.flatMap((p, ph) => p.levels.map(l => ({ ...l, ph })));

let activeLevelIdx = 0;
let previewThemeIdx = Math.max(0, THEME_NAMES.indexOf(game.theme));
let runToken = 0;
let stars = state.progress[game.id]?.stars || 0;

function showScreen(id) {
  for (const name of ["home", "game", "msg"]) {
    $(`#s-${name}`).hidden = name !== id;
  }
}

function showBanner(text) {
  const ban = $("#ban");
  ban.textContent = text;
  ban.hidden = false;
  clearTimeout(showBanner.timer);
  showBanner.timer = setTimeout(() => { ban.hidden = true; }, 2200);
}

function syncCoPlayButtons() {
  const label = state.coplay ? "Parent Reads" : "Voice: App";
  for (const id of ["#b-coplay", "#b-coplay-game"]) {
    const btn = $(id);
    if (!btn) continue;
    btn.textContent = label;
    btn.setAttribute("aria-pressed", String(!!state.coplay));
  }
}

function toggleCoPlay() {
  state.coplay = !state.coplay;
  if (state.coplay) audio.stop();
  saveState(state);
  syncCoPlayButtons();
  showBanner(state.coplay ? "Parent Reads mode on (tap speaker anytime)" : "App voice back on");
}

function renderWorld() {
  const themeName = THEME_NAMES[previewThemeIdx];
  applyWorld(themeName, $("#scene"));
  const label = themeName.charAt(0).toUpperCase() + themeName.slice(1);
  $("#b-world").textContent = `World: ${label}`;
}

function renderHome() {
  runToken++;
  audio.stop();
  showScreen("home");
  renderWorld();
  syncCoPlayButtons();

  const level = levels[activeLevelIdx];
  $("#title").textContent = game.title;
  $("#stars").textContent = `★ ${stars}`;
  $("#hero").innerHTML = renderArt(game.hero, { size: "hero" });
  $("#where").innerHTML = `<small>${esc(game.phases[level.ph].name)}</small>${esc(level.name)}`;

  $("#level-picks").innerHTML = levels.map((l, i) => `
    <button class="small${i === activeLevelIdx ? " active" : ""}" type="button" data-lv="${i}">
      ${esc(l.name)}
    </button>
  `).join("");

  $("#level-picks").querySelectorAll("button").forEach(btn => {
    btn.onclick = () => {
      activeLevelIdx = Number(btn.dataset.lv);
      renderHome();
    };
  });
}

function renderMeter(results) {
  $("#meter").innerHTML = Array.from({ length: PIECE1_ROUND }, (_, i) => {
    const cls = results[i] === undefined ? "" : results[i] ? "y" : "n";
    return `<i class="${cls}"></i>`;
  }).join("");
}

function renderMessage(heading, symbol, subtitle, buttons) {
  runToken++;
  audio.stop();
  showScreen("msg");
  $("#msg").innerHTML = `
    <h1>${esc(heading)}</h1>
    <p>${esc(subtitle)}</p>
    <div class="hero-stage">${renderArt(symbol, { size: "hero" })}</div>
    <div class="row">
      ${buttons.map((b, i) => `<button class="${i === 0 ? "big" : "small"}" type="button" data-i="${i}">${esc(b[0])}</button>`).join("")}
    </div>`;
  $("#msg").querySelectorAll("[data-i]").forEach(btn => {
    btn.onclick = () => buttons[Number(btn.dataset.i)][1]();
  });
}

async function startRound() {
  const myToken = ++runToken;
  const level = levels[activeLevelIdx];
  const results = [];
  const recent = [];

  showScreen("game");
  syncCoPlayButtons();
  renderMeter(results);

  for (let step = 0; step < PIECE1_ROUND; step++) {
    if (myToken !== runToken) return;
    let q;
    let tries = 0;
    do {
      q = makeQuestion(level, { easy: false, hot: false });
    } while (tries++ < 10 && recent.includes(q.key));
    recent.push(q.key);
    if (recent.length > 4) recent.shift();

    await playQuestion($("#q"), q, {
      audio,
      getState: () => state,
      hero: game.hero,
      isAlive: () => myToken === runToken
    });
    if (myToken !== runToken) return;

    const firstTry = q.miss === 0;
    results.push(firstTry ? 1 : 0);
    if (firstTry) {
      stars++;
      state.progress[game.id] ||= { lv: {}, boss: {}, stars: 0, stickers: [] };
      state.progress[game.id].stars = stars;
      saveState(state);
    }
    renderMeter(results);
  }

  const good = results.filter(Boolean).length;
  audio.beep(523, 659, 784, 1046);
  renderMessage(
    "Round done!",
    game.hero,
    `${good} right on the first try.`,
    [["Play again", startRound], ["Home", renderHome]]
  );
}

$("#b-play").onclick = startRound;
$("#b-home").onclick = renderHome;
$("#b-coplay").onclick = toggleCoPlay;
$("#b-coplay-game").onclick = toggleCoPlay;
$("#b-world").onclick = () => {
  previewThemeIdx = (previewThemeIdx + 1) % THEME_NAMES.length;
  renderWorld();
};

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

renderHome();
