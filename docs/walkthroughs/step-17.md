# Walkthrough — Step 17 (`v1.1.1`): Dark Android Bottom Bar & Cosmos Cold-Start Tap Fix

> **Branch:** `fix/v1.1.1-navbar-cosmos-tap`  
> **Base:** `dev` (at `6392b2d` — `v1.1.0` merged via PR #18)  
> **Status:** Completed & Verified (PR Pending)

---

## 1. Overview & Root-Cause Diagnosis

Step 17 (`v1.1.1`) resolves two visual and interaction issues discovered after `v1.1.0`:

### 1.1 White Bottom Gesture Bar on Android 15/16
- **Symptom:** Under mandatory edge-to-edge rendering on Android 15/16, a bright white strip appeared beneath the dark `#04050A` bottom tab bar behind the system gesture pill.
- **Root Cause:**
  1. Android defaulted `android:enforceNavigationBarContrast` to `true` and lacked `expo-navigation-bar` configuration (`enforceContrast: false`, `style: "light"`), allowing the OS to paint a contrast scrim behind the gesture bar.
  2. `src/app/(tabs)/_layout.tsx` did not apply `useSafeAreaInsets()` bottom padding/height to `tabBarStyle`, so the tab bar did not explicitly extend to the physical bottom edge beneath the gesture indicator.
- **SDK 58 Verification:** Inspected `@expo/prebuild-config`'s `withEdgeToEdge.js`, `@expo/config-types`'s `ExpoConfig.d.ts`, and `expo-navigation-bar`'s Kotlin/TypeScript source:
  - In Expo SDK 58, `android.edgeToEdgeEnabled` is removed (emitting a prebuild warning if present) and `androidNavigationBar` is not part of `ExpoConfig`.
  - Installed `expo-navigation-bar` (`~58.0.4`) and verified that `style: "light"` + `enforceContrast: false` sets `android:windowLightNavigationBar = false` (light/white navigation indicators on `#04050A`) and `android:enforceNavigationBarContrast = false` (no forced scrim).

### 1.2 Cosmos Cold-Start First Tap on "Me" Core
- **Symptom:** On cold launch, opening the Cosmos tab rendered Stage 0 (`"Me"` core), where tapping directly on `"Me"` did nothing until after pinching into Stage 1 and returning out to Stage 0.
- **Root Causes:**
  1. **Undersized Stage 0 hit radius (`68px`):** `handleTapAt()` required `Math.hypot(sx - pCore.sx, sy - pCore.sy) <= 68`, whereas `GLOBE_RADIUS = 46` at `cam.dist = 240–286` (`fov = 46°`) projects to a screen radius of **~150–180 CSS px**, with the `"Me"` label positioned below that. Taps on the outer sphere or `"Me"` label fell outside `68px`.
  2. **Cold-start timing, jitter sensitivity & delayed tap timer:** Initial `cam.dist = 240` did not snap to `baseFitDist` on first `SET_DATA`, `resizeCanvas()` and touch handlers used `window.innerWidth`/`clientX` instead of `canvas.getBoundingClientRect()`, `matMvp` was uninitialized prior to frame 1, and `touchend` delayed single taps by `180ms` while using accumulated `movedDist < 10` and `elapsed < 320`.
- **Fix:**
  - Hardened the `READY` → `SET_DATA` handshake (`onLoadStart` resets `webViewReadyRef.current`, `hasInitialData` snaps Stage 0 camera to `baseFitDist` once nodes hydrate, `zoomCooldownUntil` verified to start at `0`).
  - Normalized canvas sizing and touch positions with `canvas.getBoundingClientRect()`, and added `syncCameraMatrices()` on startup, resize, and `applyActiveLevel()`.
  - Added `isStage0CoreHit(sx, sy)` checking `Math.max(meScreenRadius * 1.25, 95)` CSS px plus the `"Me"` label region directly below the globe, and triggered the Stage 1 dive immediately on Stage 0 taps (`maxOffset < 14px`, `elapsed < 400ms`) without waiting for the `180ms` double-tap timer.

---

## 2. File Changes

### Files Created
- `docs/walkthroughs/step-17.md` — This walkthrough report.

### Files Modified
- `app.json` — Added `android.backgroundColor: "#04050A"`, configured `["expo-navigation-bar", { "enforceContrast": false, "style": "light" }]`, and bumped `"version"` from `"1.1.0"` to `"1.1.1"`.
- `package.json` & `package-lock.json` — Installed `expo-navigation-bar` (`~58.0.4`) and bumped `"version"` from `"1.1.0"` to `"1.1.1"`.
- `src/app/_layout.tsx` — Added declarative `<NavigationBar style="light" />` alongside `<StatusBar style="light" />` inside `ObsidianTheme` + `#04050A` root `GestureHandlerRootView`.
- `src/app/(tabs)/_layout.tsx` — Added `useSafeAreaInsets()` so `tabBarStyle` extends seamlessly under Android's gesture indicator (`height: 58 + bottomPadding`, `paddingBottom: Math.max(insets.bottom, 8)`, `paddingTop: 6`).
- `src/screens/cosmos/CosmosScreen.tsx` — Added `onLoadStart` readiness reset on `<WebView>` so reloads re-trigger the `READY` → `SET_DATA` handshake cleanly.
- `src/screens/cosmos/cosmosEngineHtml.ts` — Normalized canvas/touch geometry with `getBoundingClientRect()`, added `syncCameraMatrices()`, snapped initial Stage 0 distance to `baseFitDist`, expanded Stage 0 hit-testing to `Math.max(meScreenRadius * 1.25, 95)` + `"Me"` label, and removed the 180ms delay on Stage 0 `"Me"` taps while keeping all Stage 1/2/3+ gestures intact.
- `AGENT_RULES.md` — Updated Section 8 (`Semantic Versioning Policy`) so version bumps happen directly inside each feature/fix PR.
- `PROJECT_STATE.md` — Recorded Step 17 (`v1.1.1`) fixes, `expo-navigation-bar`, and updated roadmap status.

---

## 3. Git Commits in Step 17

| Order | Message | Scope |
|:---:|:---|:---|
| 1 | `fix(ui): eliminate white Android bottom bar with full edge-to-edge dark theme and safe-area tab bar` | `expo-navigation-bar`, `app.json`, `_layout.tsx`, `(tabs)/_layout.tsx` |
| 2 | `fix(cosmos): fix cold-start tap on Me core via ready handshake and initial Stage 0 hit-test` | `CosmosScreen.tsx`, `cosmosEngineHtml.ts` |
| 3 | `chore(release): bump version to 1.1.1 and update SemVer rules and step-17 docs` | `app.json`, `package.json`, `AGENT_RULES.md`, `PROJECT_STATE.md`, `step-17.md` |

---

## 4. Verification & Manual QA Checklist

### Automated Checks
```bash
npm run typecheck
npx expo config --type prebuild --json
```
Both passed with **0 errors** and **0 config warnings**.

### Manual QA on Android 15/16 Device / Preview APK
1. **Edge-to-Edge Dark Bottom Bar:**
   - Launch the app on an Android 15/16 device with gesture navigation enabled.
   - Confirm the `#04050A` dark tab bar extends seamlessly behind the bottom gesture pill across **Explorer**, **Cosmos**, **Search**, and **Settings** with light gesture indicator and zero white strip.
   - Open an item into `NodeDetailScreen` and confirm the `#04050A` background extends cleanly behind the bottom gesture area with scrollable content clearing the pill.
2. **Cosmos Cold-Start `"Me"` Tap:**
   - Force-close the app completely and cold-launch.
   - Switch to the **Cosmos** tab and immediately tap anywhere on the `"Me"` dotted sphere or the `"Me"` text label underneath it.
   - Verify it warps directly into Stage 1 (**Galaxies**) on the very first tap without needing a prior pinch-zoom.
   - Verify pinch-in dive, pinch-out exit back to Stage 0, drag orbit inertia, double-tap camera reset on empty space, and Android hardware Back navigation still work cleanly.
3. **Version Display:**
   - Open **Settings** and confirm the footer reads `Second Brain · v1.1.1`.
