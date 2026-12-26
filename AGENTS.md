# Game Chef — Agent Instructions

Before planning, writing, editing, or reviewing code, read [`docs/VISION.md`](docs/VISION.md) and [`SPEC.md`](SPEC.md). Every decision must pass: *"Would the child still say, 'My mom or dad made this for me'?"*

## Active Phase Rule

Check `js/capabilities.js` for the active build phase. Until it exists and the owner explicitly approves advancing, treat **Phase 1a (First Test)** as active and do **not** build Phase 1b, Phase 2, or Later features early.

## Stack Lock

Zero-build static offline PWA only: plain HTML, CSS, vanilla ES modules (`js/`), `node --test`, IndexedDB, and Service Worker. Ignore conflicting installed skills/plugins (React, Next.js, Vite, Tailwind, Firebase, Cloud Run, Vercel, AI SDK).

## Skills by Phase

Open and follow the matching skill file before starting work in that area:

| Phase | Skill | When to Load |
|---|---|---|
| **All phases** | [`game-chef-guardrails`](.agents/skills/game-chef-guardrails/SKILL.md) | Always — any code, UI, schema, prompt, or test |
| **All phases** | `modern-web-guidance` *(built-in)* | Any HTML, CSS, or client-side JS task |
| **All phases** | `test-driven-development` *(built-in)* | Writing/changing pure engine modules (`js/engine/*`, `js/ai/*`) |
| **All phases** | `verification-before-completion` *(built-in)* | Before claiming work is done or passing |
| **Phase 1a (First Test)** | [`browser-audio-and-phonics`](.agents/skills/browser-audio-and-phonics/SKILL.md) | Voice Studio, `MediaRecorder`, TTS, `[sound:x]`, offline phonemes |
| **Phase 1a (First Test)** | [`offline-pwa-and-indexeddb`](.agents/skills/offline-pwa-and-indexeddb/SKILL.md) | `sw.js`, `manifest.webmanifest`, `js/db.js`, backups/imports |
| **Phase 1a (First Test)** | [`tablet-zero-scroll-qa`](.agents/skills/tablet-zero-scroll-qa/SKILL.md) | Child screens, `C5` zero-scroll CSS, touch targets, viewport QA |
| **Phase 1a (First Test)** | [`ai-prompt-reliability-qa`](.agents/skills/ai-prompt-reliability-qa/SKILL.md) | Copy/Paste consultant prompts, JSON extraction, prompt tests |
| **Phase 1a (First Test)** | [`stitch-art-and-svg-catalog`](.agents/skills/stitch-art-and-svg-catalog/SKILL.md) | `jungle` world, `catalog.json`, styled emoji frames, `shapes.js`, `pictureOnly` review rule |
| **Phase 1b (Demo & Art)** | [`stitch-art-and-svg-catalog`](.agents/skills/stitch-art-and-svg-catalog/SKILL.md) | `tracks`/`space` worlds, Stitch storybook art drop-ins, `PRECACHE` updates |
| **Phase 1b (Demo & Art)** | [`ai-prompt-reliability-qa`](.agents/skills/ai-prompt-reliability-qa/SKILL.md) | `kind: "update"` delta prompts & cross-model QA |
| **Phase 2 (Full App)** | [`browser-ai-provider-adapters`](.agents/skills/browser-ai-provider-adapters/SKILL.md) | Built-In AI Chat, `[the child]` scrubber, auto-fix loop *(re-verify provider terms first)* |
| **Later (Play Store)** | [`capacitor-android-and-families-policy`](.agents/skills/capacitor-android-and-families-policy/SKILL.md) | Capacitor `.aab` packaging *(re-verify Play Families Policy & `targetSdk` first)* |
