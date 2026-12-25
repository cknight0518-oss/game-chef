/* Renders and runs a single question on screen.
   Piece 1 supports `pick` (1 of 3), reactive buddy, read-aloud + repeat, and Co-Play text support. */

import { esc, named } from "./storage.js";
import { renderArt } from "./art.js";

const SPEAKER_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/></svg>`;
const wait = ms => new Promise(r => setTimeout(r, ms));
const isWord = text => /[a-z]{3,}/i.test(String(text));

const PRAISE = ["Yes!", "You got it!", "Great thinking!", "That's right!"];

export function playQuestion(containerEl, q, options = {}) {
  const {
    audio,
    getState,
    hero = "🐞",
    isAlive = () => true,
    onTap = () => {},
    onMiss = null
  } = options;

  return new Promise(finish => {
    const nickname = getState()?.name || "";
    const showBuddy = q.show && q.show.trim() !== hero.trim();

    const askHtml = `
      <div class="ask">
        <button id="hear" type="button" aria-label="Hear it again">${SPEAKER_SVG}</button>
        <span>${esc(named(q.ask, nickname))}</span>
      </div>`;

    const showHtml = q.show
      ? `<div class="stage-row">
           ${showBuddy ? `<div class="buddy" id="buddy">${renderArt(hero, { size: "small" })}</div>` : ""}
           <div class="${showBuddy ? "" : "buddy"}" id="${showBuddy ? "q-show" : "buddy"}">${renderArt(q.show, { size: "card" })}</div>
         </div>`
      : `<div class="buddy" id="buddy">${renderArt(hero, { size: "card" })}</div>`;

    const helpHtml = q.help
      ? `<div class="help">${q.help.split(" ").map(group => `<span>${esc(group)}</span>`).join("")}</div>`
      : "";

    const choicesHtml = `
      <div class="chs">
        ${q.ch.map((c, i) => `
          <button class="ch${isWord(c.t) ? " word" : ""}" type="button" data-i="${i}">
            ${esc(c.t)}
          </button>`).join("")}
      </div>`;

    containerEl.innerHTML = `${askHtml}${showHtml}${helpHtml}<div class="say-note" id="say-note" aria-live="polite"></div>${choicesHtml}`;

    const opened = Date.now();
    q.busy = false;
    const noteEl = containerEl.querySelector("#say-note");
    const buddyEl = containerEl.querySelector("#buddy");

    const setNote = text => {
      if (noteEl) noteEl.textContent = named(text, nickname);
    };

    const hearBtn = containerEl.querySelector("#hear");
    if (hearBtn) {
      hearBtn.onclick = () => {
        onTap();
        audio.say(q.ask, { force: true });
      };
    }

    const markCorrect = () => {
      containerEl.querySelectorAll(".ch").forEach((btn, i) => {
        btn.classList.toggle("pulse", q.ch[i].v === q.ans);
      });
    };

    const handleWin = async btn => {
      q.busy = true;
      btn.classList.add("right");
      buddyEl?.classList.remove("curious");
      buddyEl?.classList.add("cheer");
      audio.beep(660, 880);
      const praise = q.miss ? "" : `${PRAISE[Math.floor(Math.random() * PRAISE.length)]} `;
      const line = `${praise}${q.why || ""}`.trim();
      setNote(line);
      await audio.say(line);
      await wait(350);
      if (isAlive()) finish(q);
    };

    const handleMiss = async btn => {
      if (q.busy) return;
      q.busy = true;
      q.miss++;
      audio.beep(220);
      btn.classList.add("wrong");
      buddyEl?.classList.add("curious");

      if (q.miss === 1) {
        onMiss?.(q);
        const hintText = q.hint || "Look again. Take your time.";
        setNote(hintText);
        await audio.say(hintText);
      } else {
        const guideText = q.why || "Look here and try this one.";
        setNote(guideText);
        await audio.say(guideText);
        if (isAlive()) markCorrect();
      }

      if (!isAlive()) return;
      btn.classList.remove("wrong");
      q.busy = false;
    };

    containerEl.querySelectorAll(".ch").forEach(btn => {
      btn.onclick = () => {
        onTap();
        if (!isAlive() || q.busy || Date.now() - opened < 350) return;
        const choice = q.ch[Number(btn.dataset.i)];
        if (choice.v === q.ans) {
          handleWin(btn);
        } else {
          handleMiss(btn);
        }
      };
    });

    audio.say(q.ask);
  });
}
