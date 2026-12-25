/* Ten illustrated worlds for the Learning Game Kit.
   Every theme is a lightweight offline SVG scene + color palette. */

const THEMES = {
  meadow: {
    name: "meadow",
    sky: "#8AD4F5",
    sky2: "#D9F2EC",
    pop: "#FFC83D",
    svg: `
      <circle cx="520" cy="54" r="34" fill="#FFE680" opacity="0.65"/>
      <circle cx="520" cy="54" r="24" fill="#FFD147"/>
      <g fill="#FFFFFF" opacity="0.88">
        <ellipse cx="95" cy="52" rx="34" ry="14"/><circle cx="82" cy="44" r="15"/><circle cx="105" cy="42" r="17"/>
        <ellipse cx="345" cy="38" rx="26" ry="10"/><circle cx="338" cy="32" r="11"/><circle cx="355" cy="31" r="13"/>
      </g>
      <path d="M0 225 Q150 165 320 212 T600 198 L600 320 L0 320 Z" fill="#8CD076"/>
      <path d="M0 262 Q180 226 360 260 T600 242 L600 320 L0 320 Z" fill="#52AD5A"/>
      <g>
        <circle cx="66" cy="276" r="4" fill="#FFFDF5"/><circle cx="66" cy="276" r="1.8" fill="#FFB830"/>
        <circle cx="132" cy="292" r="3.5" fill="#FFD1DC"/><circle cx="132" cy="292" r="1.5" fill="#FF9E2C"/>
        <circle cx="515" cy="278" r="4" fill="#FFFDF5"/><circle cx="515" cy="278" r="1.8" fill="#FFB830"/>
        <circle cx="468" cy="296" r="3.5" fill="#FFE066"/><circle cx="468" cy="296" r="1.5" fill="#E67E22"/>
      </g>`
  },
  ocean: {
    name: "ocean",
    sky: "#7BD8EC",
    sky2: "#C7F2EE",
    pop: "#FFB547",
    svg: `
      <g fill="#FFFFFF" opacity="0.45">
        <circle cx="90" cy="80" r="8"/><circle cx="108" cy="60" r="5"/>
        <circle cx="490" cy="70" r="10"/><circle cx="510" cy="96" r="6"/>
      </g>
      <path d="M0 218 Q75 196 150 218 T300 218 T450 218 T600 218 L600 320 L0 320 Z" fill="#32A8C6"/>
      <path d="M0 256 Q75 238 150 256 T300 256 T450 256 T600 256 L600 320 L0 320 Z" fill="#187796"/>
      <path d="M55 320 Q45 270 62 246 Q74 275 68 320 Z" fill="#39C6A0"/>
      <path d="M525 320 Q512 268 532 242 Q548 272 538 320 Z" fill="#FF8C69"/>`
  },
  space: {
    name: "space",
    sky: "#4C5AB8",
    sky2: "#9B8CE0",
    pop: "#FFD24A",
    svg: `
      <g fill="#FFFDF5" opacity="0.85">
        <circle cx="70" cy="48" r="2.6"/><circle cx="150" cy="84" r="2"/><circle cx="240" cy="36" r="3"/>
        <circle cx="380" cy="64" r="2.2"/><circle cx="460" cy="40" r="2.8"/><circle cx="540" cy="82" r="2"/>
      </g>
      <circle cx="495" cy="78" r="26" fill="#FF9E6D"/>
      <ellipse cx="495" cy="78" rx="44" ry="10" transform="rotate(-14 495 78)" fill="none" stroke="#FFE082" stroke-width="5"/>
      <path d="M0 245 Q160 190 340 235 T600 225 L600 320 L0 320 Z" fill="#7767B8"/>
      <path d="M0 272 Q190 242 380 272 T600 258 L600 320 L0 320 Z" fill="#4D3E8E"/>`
  },
  city: {
    name: "city",
    sky: "#7DC9EC",
    sky2: "#E1F3F7",
    pop: "#FF9A4A",
    svg: `
      <circle cx="515" cy="52" r="22" fill="#FFD147"/>
      <path d="M0 225 H65 V155 H130 V215 H190 V132 H265 V210 H335 V168 H415 V218 H490 V146 H560 V225 H600 V320 H0 Z" fill="#89A9BA"/>
      <path d="M0 262 H95 V216 H175 V268 H275 V208 H365 V262 H460 V226 H545 V264 H600 V320 H0 Z" fill="#54798D"/>`
  },
  snow: {
    name: "snow",
    sky: "#98C9E8",
    sky2: "#ECF6FC",
    pop: "#FF8A5C",
    svg: `
      <g fill="#FFFFFF" opacity="0.85">
        <circle cx="80" cy="55" r="4"/><circle cx="195" cy="38" r="3"/><circle cx="330" cy="62" r="4"/>
        <circle cx="450" cy="44" r="3.5"/><circle cx="540" cy="72" r="4"/>
      </g>
      <path d="M0 240 L125 148 L245 228 L380 136 L520 228 L600 185 L600 320 L0 320 Z" fill="#CBE0ED"/>
      <path d="M0 264 Q180 235 360 264 T600 254 L600 320 L0 320 Z" fill="#FFFFFF"/>
      <polygon points="75,270 95,216 115,270" fill="#4B8B6F"/>
      <polygon points="495,272 518,212 541,272" fill="#4B8B6F"/>`
  },
  jungle: {
    name: "jungle",
    sky: "#86D8C8",
    sky2: "#E1F5C4",
    pop: "#FFAD33",
    svg: `
      <polygon points="405,235 468,136 530,235" fill="#7D6B7D"/>
      <path d="M452 162 Q468 152 484 162 L468 136 Z" fill="#FF8C42"/>
      <path d="M0 226 Q150 182 320 218 T600 206 L600 320 L0 320 Z" fill="#5CB85C"/>
      <path d="M0 262 Q180 232 360 262 T600 246 L600 320 L0 320 Z" fill="#2E8540"/>
      <path d="M0 320 Q44 235 98 258 Q56 280 42 320 Z" fill="#206A32"/>
      <path d="M600 320 Q552 238 498 262 Q540 284 558 320 Z" fill="#206A32"/>`
  },
  farm: {
    name: "farm",
    sky: "#8BD3F5",
    sky2: "#F2F4CF",
    pop: "#FFC233",
    svg: `
      <circle cx="95" cy="54" r="24" fill="#FFD147"/>
      <path d="M0 228 Q160 184 340 220 T600 212 L600 320 L0 320 Z" fill="#9ED36B"/>
      <rect x="445" y="182" width="84" height="58" fill="#D94E41"/>
      <polygon points="438,184 487,148 536,184" fill="#A63429"/>
      <rect x="476" y="206" width="22" height="34" fill="#FFFDF7"/>
      <path d="M0 262 Q180 234 360 260 T600 248 L600 320 L0 320 Z" fill="#6BB34A"/>
      <g fill="#FFFDF7" opacity="0.9">
        <rect x="20" y="254" width="160" height="5"/><rect x="20" y="268" width="160" height="5"/>
        <rect x="40" y="246" width="8" height="34"/><rect x="96" y="246" width="8" height="34"/><rect x="152" y="246" width="8" height="34"/>
      </g>`
  },
  castle: {
    name: "castle",
    sky: "#A9C8F8",
    sky2: "#F8DCF0",
    pop: "#FFD147",
    svg: `
      <path d="M90 225 A160 140 0 0 1 410 225" fill="none" stroke="#FF9AA2" stroke-width="10" opacity="0.55"/>
      <path d="M102 225 A148 128 0 0 1 398 225" fill="none" stroke="#FFDAC1" stroke-width="10" opacity="0.55"/>
      <path d="M114 225 A136 116 0 0 1 386 225" fill="none" stroke="#B5EAD7" stroke-width="10" opacity="0.55"/>
      <rect x="438" y="168" width="26" height="68" fill="#E9DFF7"/>
      <polygon points="434,168 451,134 468,168" fill="#9B7EDE"/>
      <rect x="498" y="168" width="26" height="68" fill="#E9DFF7"/>
      <polygon points="494,168 511,134 528,168" fill="#9B7EDE"/>
      <rect x="458" y="186" width="46" height="50" fill="#F4ECFF"/>
      <path d="M0 238 Q160 198 330 232 T600 222 L600 320 L0 320 Z" fill="#8DD18E"/>
      <path d="M0 268 Q180 244 360 268 T600 256 L600 320 L0 320 Z" fill="#5CB86E"/>`
  },
  tracks: {
    name: "tracks",
    sky: "#8AD0F0",
    sky2: "#E4F1DA",
    pop: "#FF9F2E",
    svg: `
      <circle cx="510" cy="54" r="22" fill="#FFD147"/>
      <path d="M0 225 Q160 175 340 218 T600 202 L600 320 L0 320 Z" fill="#96C96E"/>
      <path d="M0 264 Q180 238 360 262 T600 250 L600 320 L0 320 Z" fill="#6AA84F"/>
      <path d="M0 292 Q180 266 360 292 T600 280 L600 306 Q360 318 180 292 T0 314 Z" fill="#5D6B75"/>
      <path d="M0 303 Q180 278 360 303 T600 292" fill="none" stroke="#FFE066" stroke-width="3" stroke-dasharray="14 14"/>`
  },
  night: {
    name: "night",
    sky: "#2E3B6E",
    sky2: "#5C68A6",
    pop: "#FFD766",
    svg: `
      <circle cx="498" cy="60" r="24" fill="#FFF3B0"/>
      <circle cx="508" cy="54" r="20" fill="#3B4980"/>
      <g fill="#FFF7C2" opacity="0.9">
        <circle cx="84" cy="48" r="2.5"/><circle cx="170" cy="76" r="2"/><circle cx="285" cy="42" r="2.8"/>
        <circle cx="380" cy="68" r="2"/><circle cx="130" cy="245" r="3" opacity="0.75"/><circle cx="440" cy="252" r="3" opacity="0.75"/>
      </g>
      <path d="M0 235 Q160 190 330 228 T600 216 L600 320 L0 320 Z" fill="#394B7A"/>
      <path d="M0 268 Q180 242 360 268 T600 256 L600 320 L0 320 Z" fill="#253257"/>`
  }
};

export const THEME_NAMES = Object.keys(THEMES);

export function getTheme(name) {
  return THEMES[name] || THEMES.meadow;
}

export function renderWorldSvg(name) {
  const t = getTheme(name);
  return `<svg viewBox="0 0 600 320" preserveAspectRatio="none" aria-hidden="true">${t.svg}</svg>`;
}

export function applyWorld(themeName, containerEl) {
  const t = getTheme(themeName);
  if (typeof document !== "undefined" && document.body) {
    document.body.style.setProperty("--sky", t.sky);
    document.body.style.setProperty("--sky2", t.sky2);
    document.body.style.setProperty("--pop", t.pop);
    document.body.dataset.theme = t.name;
  }
  if (containerEl) {
    containerEl.innerHTML = renderWorldSvg(t.name);
  }
}
