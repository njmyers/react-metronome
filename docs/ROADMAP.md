# Roadmap: Modernize react-metronome → Tauri 2, ship to the app stores

## Why

`react-metronome` is a ~2018 Lerna + Yarn-workspaces monorepo with five packages: `web`
(React 16 / CRA), `native` (Expo SDK 30 — very old), `desktop` (Electron 2), a shared
`components` package (Redux 4 + thunk timing engine), and `assets`. The toolchain is stale and
the Expo/Electron paths are effectively unmaintainable; nothing ships to an app store today.

This roadmap consolidates everything into a **single modern Tauri 2 app** and ships it to the
**iOS App Store, Mac App Store, and Google Play**. The precision-timing core
(`clock-side-effects.js`) is pure JS and audio uses the Web Audio API, so both run inside a
Tauri WebView with minimal change — making Tauri a low-risk modernization target.

### Decisions
- **Targets:** iOS App Store + Mac App Store + Google Play.
- **Stack:** single Tauri 2 app at repo root — Vite + React 18 + **TypeScript** (converted from Flow), **zustand** replacing Redux. Port the timing core & Web Audio scheduler largely as-is; reuse SASS + audio/SVG assets.
- **Old packages:** archived under `archive/` (git history retained); Lerna/workspaces dropped.
- **Accounts/signing:** in scope (Apple + Google accounts, certs/provisioning, store listings).
- **Background audio:** **foreground-only for v1** (a native Rust audio rewrite is planned later).
- **Sounds:** ship the existing **fixed tick/tock** (rimshot offbeat, cow-bell downbeat); a sound picker is a later feature.

## Target architecture

```
react-metronome/
├─ src/                       # Vite + React 18 + TS frontend
│  ├─ main.tsx  App.tsx
│  ├─ components/             # Metronome, Controls, Buttons (TapButton/Switch), Wand, Title, Layout
│  ├─ engine/
│  │  ├─ clock.ts             # pure accumulator math (from clock-side-effects.js)
│  │  ├─ useClock.ts          # setTimeout(1ms) loop hook
│  │  ├─ useAudioScheduler.ts # Web Audio lookahead scheduler (from Tick.js)
│  │  ├─ rotator.ts           # bezier wand rotation (from Rotator.js)
│  │  └─ tap.ts               # tap tempo (from Tap.js)
│  ├─ store/metronome.ts      # zustand store (replaces Redux)
│  ├─ assets/                 # mp3 + svg + lato + colors (from packages/assets)
│  └─ styles/                 # SASS (colors.sass from web/src/sass)
├─ src-tauri/                 # Cargo, tauri.conf.json, capabilities/, icons/, gen/{apple,android}, src/
├─ archive/                   # old web/ native/ desktop/ components/ for reference
├─ index.html  vite.config.ts  tsconfig.json  package.json
└─ .github/workflows/
```

## Migration guidance (applies across the stories)

- **Preserve the timing math bit-for-bit.** Extract pure `advance(prev, now)` / `shouldBeat(state)`
  from `packages/components/src/Clock/clock-side-effects.js:13-75` into `engine/clock.ts`. The
  accumulator with remainder carry (`counter = prev.counter + difference - prev.ms` on a beat) is
  the source of precision and must not change. Cover it with Vitest against fixed `now` sequences.
- **Keep the two-clock design.** The `setTimeout(1ms)` loop only keeps `counter` fresh; the Web
  Audio clock does sample-accurate playback via `source.start(currentTime + (ms - counter)/1000)`.
  Do **not** swap the loop for `requestAnimationFrame` (rAF pauses when backgrounded and is
  refresh-rate limited); rAF may drive only the wand visual.
- **zustand store** mirrors the Redux shape exactly: `date, counter, beats, ms, beat, running`
  plus actions `start/stop/setMS/setBeat`. Map `clock-reducer.js` / `clock-actions.js` 1:1.
- **Audio scheduler** ports `packages/web/src/components/Tick/Tick.js` behavior verbatim: 100ms
  lookahead, `scheduled` flag reset on `beats` change, `beats % beat !== 0 ? rimshot : cow-bell`.
  Replace XHR with `fetch().arrayBuffer()` + `decodeAudioData`. Resume the `AudioContext` on the
  explicit Start/Tap gesture (the `webAudioTouchUnlock` idea from `Tick.js:23`).
- **iOS audio session (highest risk):** WKWebView audio is silenced by the hardware mute switch
  unless the `AVAudioSession` category is `.playback`, set natively (Swift glue / Tauri plugin).
- **TS conversion** of the 11 Flow files is mostly mechanical; the Redux-connected class
  components (`Tick`, `Rotator`, `Tap`, `ClockComponent`) are reimplemented as hooks. `native/*`
  files are archived, not ported.
- **Verify Tauri 2 specifics against current docs** before scaffolding: `tauri ios/android
  init|dev|build`, the `src-tauri/gen/{apple,android}` layout, per-platform conf overlays, MAS bundling.

### Critical files to reference
- `packages/components/src/Clock/clock-side-effects.js` — timing accumulator (port verbatim)
- `packages/components/src/Clock/clock-reducer.js` / `clock-actions.js` — state shape → zustand
- `packages/web/src/components/Tick/Tick.js` — Web Audio scheduler + gesture unlock
- `packages/components/src/Rotator/Rotator.js` — wand rotation; `packages/components/src/Tap/Tap.js` — tap tempo
- `packages/assets/` — audio/SVG/font/colors to migrate into `src/assets`

---

## Stories

Sequenced for incremental shipping. **[CP]** = critical path.
**Critical path:** 1 → 2 → 3 → 4 → 5 → 8, then iOS 13 → 14 → 18; with 9, 11 and 15 branching off 8.


### Phase 1 — Scaffold & port (web parity)


#### 1. [CP] Scaffold Tauri 2 + Vite + React 18 + TypeScript app at repo root (#4)
**Labels:** `setup` · **Depends on:** none  
Stand up the new single-app skeleton that replaces the Lerna monorepo (`web`/CRA, `native`/Expo 30, `desktop`/Electron 2, `components`, `assets`).
- [ ] Tauri 2 + Vite + React 18 + TS scaffolded at repo root (`src/`, `src-tauri/`, `index.html`, `vite.config.ts`, `tsconfig.json`).
- [ ] `tauri dev` opens a window rendering a placeholder app.
- [ ] Old packages moved to `archive/` with git history retained.
- [ ] Lerna / `lerna.json` / root Yarn workspaces removed.
- [ ] `tauri.conf.json`: `identifier: com.nickmyers.metronome`, `bundle.category: Music`, CSP allows `media-src 'self' blob: data:`.
- [ ] README updated for the new stack.

_Notes:_ Verify current Tauri 2 scaffolding (`create-tauri-app`), the conf schema and per-platform conf overlays against the latest docs before starting.

#### 2. [CP] Migrate assets & SASS into src/ (#5)
**Labels:** `setup`, `frontend` · **Depends on:** 1  
Move audio/SVG/font/colors from `packages/assets` and SASS from `packages/web/src/sass` into `src/`.
- [ ] mp3/svg/font imported via Vite (fingerprinted, bundled into the WebView payload).
- [ ] `colors.sass` compiles; SASS pipeline wired into Vite.
- [ ] Asset type declarations added (`declare module '*.mp3'`, `'*.svg'`).
- [ ] `vite build` includes the assets.

_Notes:_ Only the `.mp3` files are used at runtime; the `.aif` originals don't need to ship.

#### 3. [CP] Port pure timing core to TypeScript with Vitest tests (#6)
**Labels:** `frontend`, `audio`, `testing` · **Depends on:** 1  
Extract `advance()` / `shouldBeat()` from `clock-side-effects.js` as pure functions, preserving the accumulator and remainder carry exactly.
- [ ] `src/engine/clock.ts` is pure and framework-free (no React/zustand/Redux).
- [ ] Vitest covers beat boundaries and the remainder carry against reference `now` sequences.
- [ ] Output matches the original timing behavior.

_Notes:_ Source: `packages/components/src/Clock/clock-side-effects.js:13-75`. The carry `counter = prev.counter + difference - prev.ms` on a beat is the source of precision and must not change.

#### 4. [CP] Implement zustand store + useClock loop (#7)
**Labels:** `frontend`, `audio` · **Depends on:** 3  
Replace the Redux store/reducer/actions with zustand and run the `setTimeout(1ms)` loop that writes `counter/date/beats`.
- [ ] Store holds `date, counter, beats, ms, beat, running`; actions `start/stop/setMS/setBeat`.
- [ ] Loop starts/stops cleanly (`clearTimeout` on stop/unmount).
- [ ] BPM clamps to 30–400.
- [ ] No Redux dependencies remain.

_Notes:_ Map `clock-reducer.js` / `clock-actions.js` 1:1. Keep the `setTimeout` loop — don't switch it to `requestAnimationFrame` (rAF pauses when backgrounded and is refresh-rate limited); rAF may drive only the wand visual.

#### 5. [CP] Port the Web Audio scheduler (useAudioScheduler) (#8)
**Labels:** `audio`, `frontend` · **Depends on:** 4, 2  
Reimplement `Tick.js` behavior: 100ms lookahead, `scheduled` flag reset on `beats` change, rimshot on offbeats and cow-bell on the downbeat.
- [ ] `fetch` + `decodeAudioData` loads the samples.
- [ ] Scheduling uses `source.start(currentTime + (ms - counter)/1000)`.
- [ ] `AudioContext` resumes on a user gesture (Start/Tap).
- [ ] Audible and on-beat in desktop dev.

_Notes:_ Source: `packages/web/src/components/Tick/Tick.js`. Reuse the `webAudioTouchUnlock` idea from `Tick.js:23`, but resume from the explicit Start/Tap press rather than passive body listeners.

#### 6. Port UI components to TypeScript (#9)
**Labels:** `frontend` · **Depends on:** 4  
Reimplement Metronome / Controls / Buttons (TapButton, Switch) / Wand / Title / Layout reading the zustand store, converting Flow to TS.
- [ ] BPM/beat inputs (30–400), Start/Stop switch and TapButton render and wire to the store.
- [ ] SASS styling matches the original.

_Notes:_ Sources under `packages/web/src/components/`. The `packages/native/*` components are archived, not ported.

#### 7. Port Rotator (wand rotation) and Tap (tap tempo) (#10)
**Labels:** `frontend`, `audio`, `testing` · **Depends on:** 4, 6  
Port the `bezier(counter/ms) * parity(beats)` wand rotation and the tap-tempo averaging (last 3 intervals, 2s reset).
- [ ] Wand animates with the beat.
- [ ] Vitest covers tap averaging and reset.
- [ ] Tapping updates BPM.

_Notes:_ Sources: `packages/components/src/Rotator/Rotator.js`, `packages/components/src/Tap/Tap.js`.

#### 8. [CP] Web parity milestone + lint/format config (#11)
**Labels:** `frontend`, `setup` · **Depends on:** 5, 6, 7  
Confirm the Vite build matches the original app's behavior and set up eslint/prettier.
- [ ] Start/stop, BPM clamp, tap, audio and wand all work in `vite preview`.
- [ ] eslint + prettier configured and passing.

### Phase 2 — CI & desktop


#### 9. [CP] CI: lint, typecheck, test and web build (#12)
**Labels:** `ci` · **Depends on:** 8  
GitHub Actions gate for every pull request.
- [ ] `ci.yml` runs `tsc --noEmit`, eslint, `vitest run` and `vite build` on `ubuntu-latest`.
- [ ] Green on PRs.

#### 10. (Optional) Playwright smoke tests for the web preview (#13)
**Labels:** `testing`, `ci` · **Depends on:** 8  
Headless UI checks against `vite preview`.
- [ ] Tests for start/stop toggle, BPM clamp and tap.
- [ ] Wired into CI (or a nightly job).

_Notes:_ Audio timing can't be meaningfully asserted in headless CI; the Vitest timing tests cover that.

#### 11. [CP] Desktop build + macOS app bundle (#14)
**Labels:** `macos`, `release` · **Depends on:** 8  
Configure the desktop window and bundling in `tauri.conf.json`.
- [ ] `tauri build` produces a runnable macOS app.
- [ ] Window sized; icons set; identifier `com.nickmyers.metronome`.

#### 12. macOS code signing + notarization (DMG) (#15)
**Labels:** `macos`, `release` · **Depends on:** 11  
Developer ID signing and notarization for direct distribution; also de-risks the Mac App Store path.
- [ ] Signed, notarized DMG opens without a Gatekeeper warning.
- [ ] Signing via CI secrets documented.

### Phase 3 — Mobile


#### 13. [CP] iOS: tauri ios init + run on simulator/device (#16)
**Labels:** `ios`, `setup` · **Depends on:** 8  
Generate the Xcode project and get the app running on iOS.
- [ ] `src-tauri/gen/apple` committed.
- [ ] `tauri ios dev` runs in the simulator; the app launches and renders.

_Notes:_ Requires macOS + Xcode.

#### 14. [CP] iOS audio session fix (AVAudioSession .playback) (#17)
**Labels:** `ios`, `audio` · **Depends on:** 13, 5  
Set the audio session category natively so the metronome isn't silenced by the ringer switch. **Highest-risk item in the roadmap.**
- [ ] Metronome audible on a real device with the ringer switch OFF.
- [ ] `AudioContext` resumes on the Start tap.
- [ ] Approach documented.

_Notes:_ WKWebView audio is muted by the hardware switch unless `AVAudioSession` is set to `.playback` natively (Swift glue or a Tauri plugin). Check whether a community plugin already exists.

#### 15. Android: tauri android init + run + audio focus (#18)
**Labels:** `android`, `setup`, `audio` · **Depends on:** 8, 5  
Generate the Gradle project, verify audio in the system WebView and request audio focus.
- [ ] `tauri android dev` runs on an emulator/device.
- [ ] Audio plays on-beat; audio focus requested.

_Notes:_ Requires Android Studio, SDK and NDK.

### Phase 4 — Store submission


#### 16. Apple developer account, certificates & provisioning (#19)
**Labels:** `ios`, `macos`, `release` · **Depends on:** 13  
Enroll in the Apple Developer Program and create the App IDs, certificates and profiles for iOS and Mac.
- [ ] App Store Connect records for the iOS and Mac apps under `com.nickmyers.metronome`.
- [ ] Distribution certificates + profiles stored as CI secrets.

_Notes:_ Apple Developer Program is $99/yr.

#### 17. Google Play developer account & signing (#20)
**Labels:** `android`, `release` · **Depends on:** 15  
Create the Play Console account and app, set up Play App Signing and a service account for CI.
- [ ] Play Console app created; signed AAB uploadable.
- [ ] Service-account JSON stored in secrets.

_Notes:_ Google Play registration is a one-time $25.

#### 18. [CP] iOS App Store listing + first TestFlight build (#21)
**Labels:** `ios`, `release` · **Depends on:** 14, 16  
Metadata, screenshots, privacy details and the first build upload.
- [ ] Build uploaded to App Store Connect and available in TestFlight.
- [ ] Listing complete.

#### 19. Mac App Store listing + submission (sandbox entitlements) (#22)
**Labels:** `macos`, `release` · **Depends on:** 11, 16  
Mac App Store entitlements, signing and listing.
- [ ] Sandboxed build accepted by App Store Connect.
- [ ] Listing complete.

_Notes:_ Mac App Store bundling via Tauri is less turnkey than a notarized DMG; budget extra time.

#### 20. Google Play listing + internal-testing release (#23)
**Labels:** `android`, `release` · **Depends on:** 17  
Store listing, content rating and an AAB on the internal testing track.
- [ ] AAB on the internal testing track.
- [ ] Listing + content rating complete.

#### 21. Release CI: store-build workflows on macOS runners (#24)
**Labels:** `ci`, `release` · **Depends on:** 16, 17  
Tag- or manually-triggered workflows that build and sign iOS, Mac and Android with secrets.
- [ ] `macos-latest` workflow builds + signs iOS and Mac; Android AAB built.
- [ ] Artifacts/uploads wired; runs on tag, not on every PR.

---

## Deferred (not in v1)
- **Background / locked-screen playback** — needs a native audio engine (planned Rust rewrite), not Web Audio.
- **Sound picker** (clave / hi-hat / cow-bell-soft / click) and a settings/persistence layer.
- **Mac App Store caveat:** bundling via Tauri is less turnkey than a notarized DMG; budget extra time in story 19.
