# Walkthrough — Step 16: Android APK Size Optimization & GitHub Actions CI/CD

> **Branch:** `feat/step-16-apk-ci-optimization`  
> **Base:** `dev` (at `b278077` — PR #15 merged)  
> **Status:** Completed & Typechecked (PR Pending)  

---

## 1. Overview & Architecture

Step 16 shrinks the production/preview Android APK footprint and automates both Pull Request validation and release APK distribution using **Node 22** GitHub Actions workflows:

1. **Unused Native Dependency Audit & Cleanup:**
   - Audited all packages in `package.json` against `src/`, `app.json`, `babel.config.js`, `tsconfig.json`, and internal runtime imports in `expo-router`, `@expo/ui`, `@react-navigation`, `babel-preset-expo`, and `react-native-gesture-handler`.
   - Verified **zero** remaining usages and purely optional peer status for three heavy Cosmos transition leftovers:
     - `react-native-svg` (`15.16.0`)
     - `react-native-reanimated` (`4.7.1`)
     - `react-native-worklets` (`0.13.0`)
   - Uninstalled all three cleanly via `npm uninstall` (`13` total packages removed from lockfile), verified `babel.config.js` required no edits, verified `npx tsc --noEmit` (`0` errors), and confirmed clean Android Metro bundling (`npx expo export --platform android`, `2047` modules). Core navigation libraries (`react-native-gesture-handler`, `react-native-screens`, `react-native-safe-area-context`) were left intact.

2. **Android APK Size Optimization (`app.json` + `eas.json` + `expo-build-properties`):**
   - Installed `expo-build-properties` (`npx expo install expo-build-properties`).
   - Preserved `android.package` (`com.eranga.secondbrain`) and `extra.eas.projectId` (`99e43910-86a1-4f71-af5d-0934a359ec54`).
   - Configured the `expo-build-properties` Android plugin:
     - `"buildArchs": ["arm64-v8a"]` — compiles 64-bit ARM only instead of packaging 4 CPU ABIs.
     - `"enableMinifyInReleaseBuilds": true` — enables R8 code/bytecode shrinking.
     - `"enableShrinkResourcesInReleaseBuilds": true` — strips unused Android resources.
     - `"useLegacyPackaging": true` — compresses native `.so` shared libraries inside the `.apk`.
   - Updated `eas.json` `preview` profile with `"distribution": "internal"` and `"android": { "buildType": "apk" }` so preview builds always output a direct installable APK.

3. **Lean PR Checks Workflow (`.github/workflows/pr-checks.yml` + `package.json`):**
   - Added `"typecheck": "tsc --noEmit"` to `package.json` (`npm run lint` was excluded from CI after local verification confirmed ESLint is not configured in this repository).
   - Configured `.github/workflows/pr-checks.yml` on `ubuntu-latest` (`node-version: 22`, npm caching, `contents: read`, PR concurrency cancellation) to run `npm ci` + `npm run typecheck` on `opened`, `synchronize`, `reopened`, and `ready_for_review` PR events.

4. **Release-Triggered EAS Preview APK Workflow (`.github/workflows/eas-release-apk.yml`):**
   - Triggered strictly on `release: types: [published]` (no `workflow_dispatch`), with `contents: write` permissions and `timeout-minutes: 60`.
   - Runs Node 22 + `npm ci` + `expo/expo-github-action@v8` (`secrets.EXPO_TOKEN`), executes `eas build --platform android --profile preview --non-interactive --wait --json > eas-build.json`, extracts `.artifacts.buildUrl` with `jq` (handling both array and object JSON outputs cleanly), downloads `second-brain-${RELEASE_TAG}.apk`, verifies non-empty size, and attaches it to the published GitHub Release via `gh release upload --clobber`.

---

## 2. One-Time GitHub Secret Setup (`EXPO_TOKEN`)

Before publishing a GitHub Release to trigger automatic `.apk` builds:
1. Open [expo.dev](https://expo.dev) → **Account Settings** → **Access Tokens** → **Create Token** (e.g., `github-actions-second-brain`).
2. Copy the generated token.
3. On GitHub, open repository **Settings** → **Secrets and variables** → **Actions** → **New repository secret**.
4. Create secret **`EXPO_TOKEN`** with the copied token value.
5. Whenever you publish a GitHub Release (e.g., tag `v1.0.0`), GitHub Actions will automatically build the optimized `arm64-v8a` preview APK on EAS and attach `second-brain-v1.0.0.apk` directly to that Release's Assets.

---

## 3. File Changes

### Files Created
- `eas.json` — EAS CLI (`>= 19.1.0`) build profiles (`development`, `preview` APK internal build, `production`).
- `.github/workflows/pr-checks.yml` — Node 22 PR typecheck workflow.
- `.github/workflows/eas-release-apk.yml` — Node 22 release-published EAS APK build & release upload workflow.
- `docs/walkthroughs/step-16.md` — This walkthrough report.

### Files Modified
- `package.json` & `package-lock.json` — Removed `react-native-svg`, `react-native-reanimated`, `react-native-worklets`; installed `expo-build-properties`; added `"typecheck": "tsc --noEmit"` script.
- `app.json` — Added `expo-build-properties` Android optimization flags while keeping `com.eranga.secondbrain` and EAS `projectId`.
- `PROJECT_STATE.md` — Recorded Step 15 merge (`b278077`) and Step 16 APK optimization & CI/CD changes.

---

## 4. Git Commits in Step 16

| Commit Hash | Message | Scope |
|:---|:---|:---|
| `882c8c3` | `chore(deps): remove unused native modules to reduce Android APK size` | Uninstalled `react-native-svg`, `react-native-reanimated`, `react-native-worklets` |
| `3ce1b08` | `perf(android): configure arm64-v8a, R8 shrinking, and APK preview build in app.json and eas.json` | Installed `expo-build-properties`, configured `app.json` & `eas.json` |
| `c74ee67` | `ci: add Node 22 PR checks workflow` | Added `"typecheck"` script & `.github/workflows/pr-checks.yml` |
| `7028811` | `ci: add release-triggered EAS preview APK build and GitHub Release upload workflow` | Added `.github/workflows/eas-release-apk.yml` |
| *(pending)* | `docs: update PROJECT_STATE and add step-16 APK optimization and CI walkthrough` | Step 16 docs & `EXPO_TOKEN` guide |

---

## 5. Verification & Manual Testing Steps

### Automated Checks
```bash
npm run typecheck
npx tsc --noEmit
npx expo config --type prebuild --json
npx expo export --platform android --output-dir <temp>
```
*Result:* `npx tsc --noEmit` and `npm run typecheck` passed with **0 errors**, `expo-build-properties` resolved cleanly in prebuild config, and Android Metro bundling (`2047` modules) completed without `react-native-svg`, `react-native-reanimated`, or `react-native-worklets`.

### Post-Merge Release Verification
1. Configure `EXPO_TOKEN` in GitHub Repository Secrets.
2. Merge PR #16 into `dev` (and merge `dev` → `main` when ready to cut a release).
3. Publish a GitHub Release (e.g., `v1.0.0`) and confirm `.github/workflows/eas-release-apk.yml` builds cleanly on EAS and attaches `second-brain-v1.0.0.apk` to the Release Assets.
4. Sideload `second-brain-v1.0.0.apk` onto an `arm64-v8a` Android phone and verify size reduction + smooth Explorer, Detail Editor, Search, Settings, and WebGL Cosmos performance.
