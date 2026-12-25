/* Built-in storybook SVG illustration library.
   Automatically upgrades common emoji in any JSON game to bold-outlined storybook art,
   and falls back to a styled sticker medallion for any unmapped symbol. */

import { esc } from "./storage.js";

const INK = "#1E2D38";

function svgWrap(body, sizeClass) {
  return `<svg viewBox="0 0 140 120" class="art-svg art-${sizeClass}" aria-hidden="true">${body}</svg>`;
}

const ILLUSTRATIONS = {
  "🐞": () => `
    <ellipse cx="70" cy="108" rx="34" ry="7" fill="#2E7D32" opacity="0.2"/>
    <g stroke="${INK}" stroke-width="4.5" stroke-linecap="round" fill="none">
      <path d="M40 58 Q24 52 20 62"/><path d="M36 74 Q20 74 17 85"/><path d="M42 89 Q28 94 26 104"/>
      <path d="M100 58 Q116 52 120 62"/><path d="M104 74 Q120 74 123 85"/><path d="M98 89 Q112 94 114 104"/>
    </g>
    <path d="M58 30 Q50 14 40 18" stroke="${INK}" stroke-width="3.5" stroke-linecap="round" fill="none"/>
    <circle cx="39" cy="18" r="3.5" fill="${INK}"/>
    <path d="M82 30 Q90 14 100 18" stroke="${INK}" stroke-width="3.5" stroke-linecap="round" fill="none"/>
    <circle cx="101" cy="18" r="3.5" fill="${INK}"/>
    <ellipse cx="70" cy="36" rx="22" ry="16" fill="#2D3A45" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="70" cy="72" rx="36" ry="33" fill="#F0544F" stroke="${INK}" stroke-width="4"/>
    <path d="M46 56 Q52 46 62 47" stroke="#FF9B96" stroke-width="5" stroke-linecap="round" fill="none" opacity="0.7"/>
    <line x1="70" y1="40" x2="70" y2="105" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="52" cy="64" r="6" fill="${INK}"/><circle cx="55" cy="84" r="5" fill="${INK}"/>
    <circle cx="88" cy="64" r="6" fill="${INK}"/><circle cx="85" cy="84" r="5" fill="${INK}"/>
    <circle cx="62" cy="33" r="4" fill="#FFF"/><circle cx="63" cy="33" r="2" fill="${INK}"/>
    <circle cx="78" cy="33" r="4" fill="#FFF"/><circle cx="77" cy="33" r="2" fill="${INK}"/>
    <path d="M65 40 Q70 44 75 40" stroke="#FFF" stroke-width="2.4" stroke-linecap="round" fill="none"/>`,

  "🌻": () => `
    <ellipse cx="70" cy="112" rx="28" ry="6" fill="#2E7D32" opacity="0.2"/>
    <path d="M70 68 Q68 90 70 110" stroke="#3B9E47" stroke-width="7" stroke-linecap="round" fill="none"/>
    <path d="M70 92 Q46 82 44 96 Q56 104 70 96" fill="#63C25F" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M70 86 Q94 74 96 88 Q84 96 70 90" fill="#63C25F" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <g fill="#FFC933" stroke="${INK}" stroke-width="3.2">
      <ellipse cx="70" cy="18" rx="9" ry="14"/><ellipse cx="70" cy="78" rx="9" ry="14"/>
      <ellipse cx="40" cy="48" rx="14" ry="9"/><ellipse cx="100" cy="48" rx="14" ry="9"/>
      <ellipse cx="49" cy="27" rx="10" ry="13" transform="rotate(-45 49 27)"/>
      <ellipse cx="91" cy="27" rx="10" ry="13" transform="rotate(45 91 27)"/>
      <ellipse cx="49" cy="69" rx="10" ry="13" transform="rotate(45 49 69)"/>
      <ellipse cx="91" cy="69" rx="10" ry="13" transform="rotate(-45 91 69)"/>
    </g>
    <circle cx="70" cy="48" r="21" fill="#7D4E2D" stroke="${INK}" stroke-width="4"/>
    <circle cx="63" cy="45" r="3" fill="${INK}"/><circle cx="62" cy="44" r="1" fill="#FFF"/>
    <circle cx="77" cy="45" r="3" fill="${INK}"/><circle cx="76" cy="44" r="1" fill="#FFF"/>
    <circle cx="57" cy="51" r="3.2" fill="#FF9E80" opacity="0.65"/><circle cx="83" cy="51" r="3.2" fill="#FF9E80" opacity="0.65"/>
    <path d="M64 53 Q70 59 76 53" stroke="#FFFDF7" stroke-width="2.6" stroke-linecap="round" fill="none"/>`,

  "🐜": () => `
    <ellipse cx="70" cy="106" rx="38" ry="6" fill="#2E7D32" opacity="0.2"/>
    <g stroke="${INK}" stroke-width="4" stroke-linecap="round" fill="none">
      <path d="M52 74 L38 96"/><path d="M66 76 L62 100"/><path d="M84 74 L98 96"/>
      <path d="M46 66 L28 84"/><path d="M74 72 L78 96"/><path d="M92 66 L112 84"/>
      <path d="M44 42 Q34 24 24 28"/><path d="M54 38 Q50 20 40 20"/>
    </g>
    <ellipse cx="96" cy="68" rx="22" ry="17" fill="#B84A39" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="70" cy="66" rx="14" ry="12" fill="#C95844" stroke="${INK}" stroke-width="4"/>
    <circle cx="46" cy="54" r="16" fill="#D96652" stroke="${INK}" stroke-width="4"/>
    <circle cx="40" cy="51" r="3.6" fill="#FFF"/><circle cx="39" cy="51" r="1.8" fill="${INK}"/>
    <circle cx="51" cy="51" r="3.6" fill="#FFF"/><circle cx="50" cy="51" r="1.8" fill="${INK}"/>
    <path d="M41 59 Q46 63 51 59" stroke="${INK}" stroke-width="2.4" stroke-linecap="round" fill="none"/>`,

  "🐝": () => `
    <ellipse cx="70" cy="108" rx="30" ry="6" fill="#2E7D32" opacity="0.18"/>
    <ellipse cx="58" cy="36" rx="16" ry="20" transform="rotate(-22 58 36)" fill="#E3F6FF" stroke="${INK}" stroke-width="3.5"/>
    <ellipse cx="82" cy="36" rx="16" ry="20" transform="rotate(22 82 36)" fill="#E3F6FF" stroke="${INK}" stroke-width="3.5"/>
    <ellipse cx="72" cy="68" rx="34" ry="25" fill="#FFD13B" stroke="${INK}" stroke-width="4"/>
    <path d="M62 44 V92 M78 44 V92 M92 50 V86" stroke="${INK}" stroke-width="7"/>
    <path d="M46 48 Q40 34 32 38" stroke="${INK}" stroke-width="3" stroke-linecap="round" fill="none"/>
    <circle cx="31" cy="38" r="3" fill="${INK}"/>
    <circle cx="50" cy="64" r="4" fill="#FFF"/><circle cx="49" cy="64" r="2" fill="${INK}"/>
    <path d="M44 74 Q49 79 55 75" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" fill="none"/>`,

  "🕷": () => `
    <ellipse cx="70" cy="108" rx="36" ry="6" fill="#2E7D32" opacity="0.2"/>
    <g stroke="${INK}" stroke-width="4.2" stroke-linecap="round" fill="none">
      <path d="M46 56 Q22 38 14 54"/><path d="M44 66 Q18 58 12 74"/><path d="M46 76 Q22 78 16 94"/><path d="M52 84 Q34 94 30 106"/>
      <path d="M94 56 Q118 38 126 54"/><path d="M96 66 Q122 58 128 74"/><path d="M94 76 Q118 78 124 94"/><path d="M88 84 Q106 94 110 106"/>
    </g>
    <circle cx="70" cy="68" r="26" fill="#5D4E6D" stroke="${INK}" stroke-width="4"/>
    <circle cx="60" cy="64" r="6" fill="#FFF" stroke="${INK}" stroke-width="2.5"/><circle cx="61" cy="64" r="2.6" fill="${INK}"/>
    <circle cx="80" cy="64" r="6" fill="#FFF" stroke="${INK}" stroke-width="2.5"/><circle cx="79" cy="64" r="2.6" fill="${INK}"/>
    <path d="M62 77 Q70 83 78 77" stroke="#FFFDF7" stroke-width="2.8" stroke-linecap="round" fill="none"/>`,

  "🐕": () => `
    <ellipse cx="70" cy="108" rx="34" ry="6" fill="#2E7D32" opacity="0.2"/>
    <ellipse cx="38" cy="54" rx="13" ry="24" transform="rotate(14 38 54)" fill="#C68443" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="102" cy="54" rx="13" ry="24" transform="rotate(-14 102 54)" fill="#C68443" stroke="${INK}" stroke-width="4"/>
    <rect x="42" y="28" width="56" height="66" rx="28" fill="#E8A962" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="70" cy="70" rx="20" ry="15" fill="#FFF3E0"/>
    <circle cx="57" cy="52" r="4.5" fill="${INK}"/><circle cx="56" cy="50.5" r="1.5" fill="#FFF"/>
    <circle cx="83" cy="52" r="4.5" fill="${INK}"/><circle cx="82" cy="50.5" r="1.5" fill="#FFF"/>
    <ellipse cx="70" cy="64" rx="7" ry="5" fill="${INK}"/>
    <path d="M62 74 Q70 80 78 74" stroke="${INK}" stroke-width="3" stroke-linecap="round" fill="none"/>
    <path d="M66 77 Q70 87 74 77" fill="#F2798F" stroke="${INK}" stroke-width="2.2"/>`,

  "🐇": () => `
    <ellipse cx="70" cy="108" rx="30" ry="6" fill="#2E7D32" opacity="0.2"/>
    <ellipse cx="56" cy="28" rx="10" ry="24" transform="rotate(-8 56 28)" fill="#FFFDF7" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="56" cy="30" rx="4.5" ry="14" transform="rotate(-8 56 30)" fill="#F9C6D0"/>
    <ellipse cx="84" cy="28" rx="10" ry="24" transform="rotate(8 84 28)" fill="#FFFDF7" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="84" cy="30" rx="4.5" ry="14" transform="rotate(8 84 30)" fill="#F9C6D0"/>
    <circle cx="70" cy="72" r="30" fill="#FFFDF7" stroke="${INK}" stroke-width="4"/>
    <circle cx="59" cy="68" r="4" fill="${INK}"/><circle cx="58" cy="66.5" r="1.3" fill="#FFF"/>
    <circle cx="81" cy="68" r="4" fill="${INK}"/><circle cx="80" cy="66.5" r="1.3" fill="#FFF"/>
    <circle cx="52" cy="76" r="4.5" fill="#F9C6D0" opacity="0.7"/><circle cx="88" cy="76" r="4.5" fill="#F9C6D0" opacity="0.7"/>
    <ellipse cx="70" cy="75" rx="4.5" ry="3.2" fill="#F08CA2"/>
    <path d="M64 82 Q70 86 76 82" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" fill="none"/>`,

  "🦆": () => `
    <ellipse cx="70" cy="108" rx="34" ry="6" fill="#2E7D32" opacity="0.2"/>
    <ellipse cx="74" cy="78" rx="32" ry="22" fill="#FFF6D6" stroke="${INK}" stroke-width="4"/>
    <circle cx="56" cy="46" r="21" fill="#2F9E6E" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="34" cy="52" rx="14" ry="7" fill="#FFA933" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="50" cy="42" r="4" fill="#FFF"/><circle cx="49" cy="42" r="2" fill="${INK}"/>
    <path d="M64 78 Q82 68 94 82 Q78 90 64 78 Z" fill="#D4C7A8" stroke="${INK}" stroke-width="3.2"/>`,

  "🐦": () => `
    <ellipse cx="70" cy="108" rx="28" ry="6" fill="#2E7D32" opacity="0.2"/>
    <path d="M64 94 V106 M76 94 V106" stroke="#E08E36" stroke-width="4" stroke-linecap="round"/>
    <ellipse cx="72" cy="66" rx="29" ry="27" fill="#4BA3E3" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="64" cy="74" rx="16" ry="15" fill="#FF8552"/>
    <path d="M98 62 L116 54 L106 72 Z" fill="#327CB5" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <polygon points="44,58 30,63 44,68" fill="#FFC83D" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
    <circle cx="56" cy="56" r="4.2" fill="#FFF"/><circle cx="55" cy="56" r="2.2" fill="${INK}"/>`,

  "🐍": () => `
    <ellipse cx="70" cy="106" rx="38" ry="6" fill="#2E7D32" opacity="0.2"/>
    <path d="M26 88 Q42 104 66 86 T108 78 Q118 68 104 54 Q88 40 72 52" stroke="#58B957" stroke-width="20" stroke-linecap="round" fill="none"/>
    <path d="M26 88 Q42 104 66 86 T108 78 Q118 68 104 54 Q88 40 72 52" stroke="${INK}" stroke-width="4" stroke-linecap="round" fill="none"/>
    <ellipse cx="64" cy="48" rx="18" ry="15" fill="#6FD06C" stroke="${INK}" stroke-width="4"/>
    <circle cx="57" cy="44" r="4.2" fill="#FFF"/><circle cx="56" cy="44" r="2.2" fill="${INK}"/>
    <circle cx="70" cy="44" r="4.2" fill="#FFF"/><circle cx="69" cy="44" r="2.2" fill="${INK}"/>
    <path d="M56 54 Q63 59 70 54" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" fill="none"/>`,

  "🐐": () => `
    <ellipse cx="70" cy="110" rx="34" ry="6" fill="#2E7D32" opacity="0.2"/>
    <path d="M52 34 Q40 12 30 22" stroke="#D9A05B" stroke-width="8" stroke-linecap="round" fill="none"/>
    <path d="M52 34 Q40 12 30 22" stroke="${INK}" stroke-width="3.2" stroke-linecap="round" fill="none"/>
    <path d="M88 34 Q100 12 110 22" stroke="#D9A05B" stroke-width="8" stroke-linecap="round" fill="none"/>
    <path d="M88 34 Q100 12 110 22" stroke="${INK}" stroke-width="3.2" stroke-linecap="round" fill="none"/>
    <ellipse cx="36" cy="52" rx="14" ry="7" transform="rotate(-20 36 52)" fill="#F3E6D3" stroke="${INK}" stroke-width="3.5"/>
    <ellipse cx="104" cy="52" rx="14" ry="7" transform="rotate(20 104 52)" fill="#F3E6D3" stroke="${INK}" stroke-width="3.5"/>
    <rect x="43" y="28" width="54" height="62" rx="26" fill="#FFF7EA" stroke="${INK}" stroke-width="4"/>
    <path d="M58 29 Q64 16 72 26 Q79 18 83 30" fill="#FFF7EA" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <circle cx="58" cy="52" r="7" fill="#FFF" stroke="${INK}" stroke-width="3"/><circle cx="60" cy="52" r="3" fill="${INK}"/>
    <circle cx="82" cy="52" r="7" fill="#FFF" stroke="${INK}" stroke-width="3"/><circle cx="80" cy="52" r="3" fill="${INK}"/>
    <ellipse cx="70" cy="72" rx="19" ry="13" fill="#FAD7C4" stroke="${INK}" stroke-width="3"/>
    <circle cx="64" cy="69" r="2.2" fill="${INK}"/><circle cx="76" cy="69" r="2.2" fill="${INK}"/>
    <path d="M62 77 Q70 83 78 77" stroke="${INK}" stroke-width="2.8" stroke-linecap="round" fill="none"/>
    <path d="M64 90 Q70 106 76 90" fill="#E6D5BE" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M77 77 Q94 70 98 81 Q87 86 77 79" fill="#5CC462" stroke="${INK}" stroke-width="2.8"/>`,

  "🦝": () => `
    <ellipse cx="70" cy="108" rx="34" ry="6" fill="#2E7D32" opacity="0.2"/>
    <circle cx="46" cy="34" r="13" fill="#8C99A6" stroke="${INK}" stroke-width="4"/>
    <circle cx="94" cy="34" r="13" fill="#8C99A6" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="70" cy="66" rx="36" ry="30" fill="#9AA7B4" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="54" cy="60" rx="14" ry="11" fill="#323F4B"/><ellipse cx="86" cy="60" rx="14" ry="11" fill="#323F4B"/>
    <circle cx="55" cy="59" r="4.5" fill="#FFF"/><circle cx="56" cy="59" r="2.2" fill="${INK}"/>
    <circle cx="85" cy="59" r="4.5" fill="#FFF"/><circle cx="84" cy="59" r="2.2" fill="${INK}"/>
    <ellipse cx="70" cy="76" rx="16" ry="12" fill="#FFFDF7"/>
    <ellipse cx="70" cy="73" rx="6" ry="4.5" fill="${INK}"/>
    <path d="M63 82 Q70 86 77 82" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" fill="none"/>`,

  "🐙": () => `
    <ellipse cx="70" cy="110" rx="36" ry="6" fill="#14708F" opacity="0.2"/>
    <g stroke="${INK}" stroke-width="4" stroke-linecap="round" fill="#F26A8D">
      <path d="M44 76 Q26 94 34 104"/><path d="M58 82 Q50 100 58 106"/>
      <path d="M82 82 Q90 100 82 106"/><path d="M96 76 Q114 94 106 104"/>
    </g>
    <circle cx="70" cy="56" r="30" fill="#F26A8D" stroke="${INK}" stroke-width="4"/>
    <circle cx="58" cy="54" r="5.5" fill="#FFF"/><circle cx="59" cy="54" r="2.8" fill="${INK}"/>
    <circle cx="82" cy="54" r="5.5" fill="#FFF"/><circle cx="81" cy="54" r="2.8" fill="${INK}"/>
    <path d="M62 66 Q70 72 78 66" stroke="${INK}" stroke-width="3" stroke-linecap="round" fill="none"/>`,

  "🐟": () => `
    <polygon points="94,60 122,40 122,80" fill="#FF9F43" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <ellipse cx="64" cy="60" rx="36" ry="24" fill="#4FC3F7" stroke="${INK}" stroke-width="4"/>
    <path d="M64 36 Q78 20 84 40" fill="#FF9F43" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <circle cx="46" cy="55" r="5" fill="#FFF"/><circle cx="45" cy="55" r="2.5" fill="${INK}"/>
    <path d="M36 66 Q44 71 52 67" stroke="${INK}" stroke-width="2.8" stroke-linecap="round" fill="none"/>`,

  "🦋": () => `
    <ellipse cx="46" cy="48" rx="22" ry="18" transform="rotate(-18 46 48)" fill="#FF9A5A" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="94" cy="48" rx="22" ry="18" transform="rotate(18 94 48)" fill="#FF9A5A" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="50" cy="76" rx="16" ry="14" fill="#FFD166" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="90" cy="76" rx="16" ry="14" fill="#FFD166" stroke="${INK}" stroke-width="4"/>
    <rect x="64" y="34" width="12" height="58" rx="6" fill="#4A3F55" stroke="${INK}" stroke-width="3.5"/>
    <path d="M66 34 Q58 20 50 24 M74 34 Q82 20 90 24" stroke="${INK}" stroke-width="3" stroke-linecap="round" fill="none"/>`,

  "🍓": () => `
    <path d="M70 28 C44 28 36 56 46 82 C54 100 64 106 70 106 C76 106 86 100 94 82 C104 56 96 28 70 28 Z" fill="#F24C4C" stroke="${INK}" stroke-width="4"/>
    <path d="M52 30 Q70 18 88 30 Q76 42 70 36 Q64 42 52 30 Z" fill="#4CAF50" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/>
    <g fill="#FFE082">
      <circle cx="58" cy="52" r="2.4"/><circle cx="72" cy="48" r="2.4"/><circle cx="82" cy="56" r="2.4"/>
      <circle cx="62" cy="68" r="2.4"/><circle cx="78" cy="72" r="2.4"/><circle cx="70" cy="86" r="2.4"/>
    </g>`,

  "🚀": () => `
    <path d="M58 88 L42 102 L48 76 Z M82 88 L98 102 L92 76 Z" fill="#F0544F" stroke="${INK}" stroke-width="3.8" stroke-linejoin="round"/>
    <path d="M70 16 C54 34 52 62 56 88 H84 C88 62 86 34 70 16 Z" fill="#FFFDF7" stroke="${INK}" stroke-width="4"/>
    <path d="M58 34 Q70 28 82 34 L70 16 Z" fill="#F0544F" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="70" cy="56" r="11" fill="#7FD6E8" stroke="${INK}" stroke-width="3.5"/>
    <path d="M62 90 Q70 112 78 90 Z" fill="#FFB830" stroke="${INK}" stroke-width="3"/>`,

  "⭐": () => `
    <polygon points="70,14 86,46 122,51 96,76 102,110 70,93 38,110 44,76 18,51 54,46" fill="#FFD13B" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <circle cx="61" cy="62" r="3.6" fill="${INK}"/><circle cx="79" cy="62" r="3.6" fill="${INK}"/>
    <path d="M63 72 Q70 78 77 72" stroke="${INK}" stroke-width="3" stroke-linecap="round" fill="none"/>`
};

function normalizeSymbol(symbol) {
  return String(symbol ?? "").trim().replace(/\uFE0F/g, "");
}

export function hasArt(symbol) {
  return Object.prototype.hasOwnProperty.call(ILLUSTRATIONS, normalizeSymbol(symbol));
}

export function renderArt(symbol, options = {}) {
  const { size = "card" } = options;
  const raw = String(symbol ?? "").trim();
  const key = normalizeSymbol(raw);
  if (Object.prototype.hasOwnProperty.call(ILLUSTRATIONS, key)) {
    return `<div class="art-frame art-frame-${size}">${svgWrap(ILLUSTRATIONS[key](), size)}</div>`;
  }
  const isEquationOrText = /[a-z0-9]/i.test(raw);
  if (isEquationOrText) {
    return `<div class="show-text show-${size}">${esc(raw)}</div>`;
  }
  return `<div class="art-medallion art-frame-${size}">${esc(raw)}</div>`;
}
