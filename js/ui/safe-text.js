const HTML_ESCAPES = Object.freeze({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
});

const BLOCKED_ATTR_NAMES = new Set(['innerhtml', 'outerhtml', 'srcdoc']);
const URL_ATTR_NAMES = new Set(['href', 'src']);

export function escapeHtml(value) {
  if (value == null) return '';
  return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}

export function setSafeText(el, value) {
  el.textContent = value == null ? '' : String(value);
  return el;
}

export function createSafeEl(doc, tag, opts = {}) {
  const el = doc.createElement(tag);
  if (opts.className) {
    el.className = opts.className;
  }
  if (opts.attrs && typeof opts.attrs === 'object') {
    for (const [key, value] of Object.entries(opts.attrs)) {
      const lowerKey = key.toLowerCase();
      if (/^on/i.test(key) || BLOCKED_ATTR_NAMES.has(lowerKey)) {
        continue;
      }
      if (value == null) {
        continue;
      }
      const strValue = String(value);
      if (URL_ATTR_NAMES.has(lowerKey) && /^\s*javascript:/i.test(strValue)) {
        continue;
      }
      el.setAttribute(key, strValue);
    }
  }
  if (opts.text !== undefined) {
    setSafeText(el, opts.text);
  }
  return el;
}

export function resolveNickname(template, nickname) {
  if (template == null) return '';
  const safeName =
    typeof nickname === 'string' && nickname.trim() ? nickname.trim() : 'friend';
  return String(template).replace(/\{name\}/gi, () => safeName);
}
