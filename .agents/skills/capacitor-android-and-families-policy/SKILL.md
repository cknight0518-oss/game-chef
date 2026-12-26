---
name: capacitor-android-and-families-policy
description: Use when packaging the static offline web app for Android or Google Play Store with Capacitor or TWA, handling Android WebView permissions or back navigation, or reviewing Google Play Families Policy and COPPA compliance.
---

# Capacitor Android & Families Policy

**Core principle:** Package the exact zero-build static folder cleanly for Android only **after** parents keep making games unprompted—preserving local-only privacy, zero tracking SDKs, and strict parental gating.

## Later-Stage Scope & Mandatory Policy Re-Check

- **Timing:** Packaging is a **Later** milestone (`SPEC.md` §11), never part of Phase 1a/1b.
- **Mandatory Policy Re-Check:** Google Play's **Families Policy**, **COPPA**, Data Safety disclosures, and minimum **`targetSdk`** requirements change every year. **Always read the current official Google Play Families Policy and Android `targetSdk` docs** before preparing any Play Store build.

## Capacitor (Preferred) vs. TWA

| Option | Fit for `game-chef` |
|---|---|
| **Capacitor (Preferred)** | Bundles the static folder (`webDir`) straight inside the `.aab`. Works 100% offline on first launch with zero server; clean native mic permissions and hardware back-button control. |
| **TWA (Bubblewrap)** | Requires an HTTPS host + `/.well-known/assetlinks.json`. First launch fails offline before Service Worker precaching finishes. |

- **Guard Service Worker inside Capacitor:** Skip registering `sw.js` inside the native Capacitor bundle (`!window.Capacitor?.isNativePlatform?.()`) so `.aab` updates never collide with stale SW caches, while keeping `sw.js` active for web PWA installs.

## Android WebView Quirks & Platform Guards

- **Secure context:** Keep Capacitor's default `https://localhost` scheme so `getUserMedia`, `indexedDB`, and Web Crypto work reliably.
- **Microphone (`RECORD_AUDIO`):**
  1. Declare `android.permission.RECORD_AUDIO` in `AndroidManifest.xml`.
  2. Request the Android runtime permission **only** when the parent taps Record inside Parent Studio—never on app launch or child screens.
  3. Grant `RESOURCE_AUDIO_CAPTURE` inside `WebChromeClient.onPermissionRequest`.
  4. Stop active mic tracks on `visibilitychange` / app pause.
- **Hardware Back Button:** Intercept Capacitor's `backButton` event so children cannot exit mid-lesson/question and **can never navigate back from Child Play into Parent Studio without passing the 4-digit Parent PIN**.
- **Storage & audio:** Android WebView can evict IndexedDB under low disk pressure—keep voice clips `≤ 12s` and local `.json` backup/export prominent in Parent Studio (`P10`). Unlock `AudioContext` on first user gesture and test OEM TTS fallback when voices are missing.

## Google Play Families Policy & Data Safety

- **Zero tracking SDKs:** `game-chef`'s no-accounts, no-ads, no-analytics, zero-third-party-SDK design is a major strength. **Never** add ad, analytics, crash-reporting, or AAID/persistent-ID SDKs.
- **Parental gate everywhere sensitive:** Keep press-and-hold + 4-digit PIN (plus grown-up Forgot PIN math check) in front of **all** external links, privacy policy links, file export/share sheets, and AI settings/chat. Children never access AI.
- **`RECORD_AUDIO` disclosure:** Play reviewers closely scrutinize microphone access in child-directed apps. State plainly in both the Play Data Safety form and Privacy Policy that recordings are **parent-initiated only** and stay **100% locally on-device in IndexedDB** (never uploaded).

## Common Mistakes

- Leaving `sw.js` registered inside a Capacitor `.aab` → stale cached JS after app-store updates.
- Requesting `RECORD_AUDIO` on cold launch instead of parent Record tap → fails Play review and spooks parents.
- Forgetting hardware back-button guards → lets a child back out of Child Home into Parent Studio.
- Linking to an external privacy policy or export sheet outside the Parental Gate.
- Trusting memorized `targetSdk` or Families Policy rules instead of re-checking official docs before release.
