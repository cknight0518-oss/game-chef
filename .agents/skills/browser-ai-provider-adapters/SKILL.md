---
name: browser-ai-provider-adapters
description: Use when building, switching, or testing client-side in-app AI chat adapters, privacy name scrubbing, automatic Checker fix-loops, or AI provider terms compliance in Phase 2.
---

# Browser AI Provider Adapters

**Core principle:** Built-In AI Chat is the **Phase 2 goal** so parents never copy, paste, or see game code—running strictly behind the Parent PIN through one swappable adapter, sharing the exact same prompt, Checker, merge, and review pipeline as Copy/Paste.

## Phase 2 & Legal Terms Gate (Re-Verify First)

- Keep Built-In AI Chat **switched OFF** in Phase 1a and 1b until the AI provider under-18 terms gate clears.
- **Mandatory Policy Re-Check:** Provider terms change over time. Before enabling `gemini-adapter.js` (or any provider) in Phase 2, **re-read the provider's current API terms**—specifically under-18 / child-directed rules and whether parent-side-only AI behind the 4-digit Parent PIN complies.
- Children **never** talk to an AI or see AI screens.

## Swappable Provider Contract (`js/ai/provider.js` — `SPEC.md` §4.3)

Use plain browser `fetch()` only (zero Node SDKs, zero `@ai-sdk`, zero backend server). Every adapter implements:

```js
// sendMessage({ systemPrompt, messages, signal }) -> Promise<{ text: string }>
```

- Pass `AbortController.signal` for request timeouts and cancel on screen navigation.
- **API key hygiene:** Bring-your-own-key stored locally in IndexedDB `settings.aiKeyEncryptedOrLocal`. Never bundle developer keys in source code, and **always strip `aiKeyEncryptedOrLocal`** inside `backup.js` exports.
- **Send keys in headers, never URL query strings:**
  - **Gemini:** `x-goog-api-key: <key>` on `POST .../models/<model>:generateContent`
  - **OpenAI:** `Authorization: Bearer <key>` on `POST https://api.openai.com/v1/chat/completions`
  - **Anthropic:** `x-api-key: <key>`, `anthropic-version`, and `anthropic-dangerous-direct-browser-access: true`

## Automatic `[the child]` Privacy Scrubber (`js/ai/privacy.js`)

- Run before **every** outbound `fetch()` and every Follow-Up prompt bundle.
- Replace every case-insensitive **whole-word** occurrence of the saved `nickname` and optional `scrubWords` (called `extraScrubWords` in `SPEC.md` §4.4) with **`[the child]`** (never `"Learner A"`). Preserve punctuation and **never mangle substrings** (e.g., `"Al"` must leave `"all"` intact).
- Display the plain-English disclosure every time; never transmit audio clips or raw play logs beyond summarized mastery/missed items.

## Shared Pipeline & Bounded Auto-Fix Loop

- Route Built-In AI Chat through the **exact same** `prompt-builder.js`, `checker.js`, `merge.js`, and `P8` Visual Parent Review as Copy/Paste—never fork a separate flow.
- When `checker.js` returns blocking errors, append its plain-English fix message and retry **at most 2 times**; then show a calm manual retry/Copy-Paste fallback instead of looping tokens forever.
- Render all AI messages strictly with `textContent` / `js/ui/safe-text.js` (**never** `innerHTML`). Mandatory parent review and approval checkbox still apply before saving.

```js
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function scrubPrivacy(text, terms = []) {
  const clean = terms.map((t) => t?.trim()).filter(Boolean);
  if (!clean.length) return text;
  const re = new RegExp(`(?<![A-Za-z0-9])(?:${clean.map(escRe).join('|')})(?![A-Za-z0-9])`, 'gi');
  return text.replace(re, '[the child]');
}
export async function generateWithAutoFix({ adapter, systemPrompt, messages, checkJson, extractJson, signal, maxRetries = 2 }) {
  const thread = [...messages];
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const { text } = await adapter.sendMessage({ systemPrompt, messages: thread, signal });
    const raw = extractJson(text);
    const result = checkJson(raw);
    if (!result.blockingErrors.length) return { ok: true, raw, result, attempts: attempt + 1 };
    if (attempt === maxRetries) return { ok: false, result, attempts: attempt + 1 };
    thread.push({ role: 'assistant', content: text }, { role: 'user', content: result.fixMessage });
  }
}
```

## Common Mistakes

- Enabling Gemini in Phase 1a/1b without re-checking current under-18 API terms.
- Passing Gemini keys via `?key=...` query params (leaks in logs/devtools) instead of `x-goog-api-key`.
- Using naive `.replaceAll(nickname, ...)` → turns `"all"` into `"[the child]l"` for nickname `"Al"`.
- Retrying Checker errors infinitely or rendering AI replies with `innerHTML`.
- Leaving `aiKeyEncryptedOrLocal` inside exported `.json` backups.
