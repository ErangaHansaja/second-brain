# Walkthrough — Step 19 (`v1.3.0`): 360° Star Atlas Cosmos Overhaul & Cosmos-First Tab Order

> **Branch:** `feat/v1.3.0-star-atlas-cosmos`  
> **Base:** `dev` (at `d6b07f2` — Step 18 / `v1.2.0` merged via PR #20)  
> **Status:** Completed & Typechecked (PR Pending)

---

## 1. Overview & Architecture

Step 19 (`v1.3.0`) promotes **Cosmos** to the primary landing screen and replaces Stage 3+ orbiting planets with a dark-sky planetarium **360° Star Atlas Observatory** inspired by Stellarium and Sky Guide — built strictly with pure WebGL 1.0, GLSL shaders, and TypeScript with **zero** new npm dependencies.

### 1.1 Cosmos-First Tab Order & Navigation Audit
- **Tab Order:** **`Cosmos`** (`src/app/(tabs)/index.tsx`) → **`Explorer`** (`src/app/(tabs)/explorer.tsx`) → **`Search`** (`src/app/(tabs)/search.tsx`) → **`Settings`** (`src/app/(tabs)/settings.tsx`).
- **Route Audit:** Removed `src/app/(tabs)/cosmos.tsx` and updated all Explorer destinations across `CosmosScreen.tsx` (`"Open in Explorer"`), `SearchScreen.tsx` (folder deep-jump), `SettingsScreen.tsx` (post-restore `"Open Explorer"`), and `NodeDetailScreen.tsx` (breadcrumb ancestor jump) to target `/(tabs)/explorer` while preserving `nodeId` parameters.
- **Cold-Start Safety:** `useAllNodes()` now bootstraps the root `"Me"` node via `ensureRootNode()` if the SQLite database is empty on first launch, and `CosmosScreen.tsx` pairs `useIsFocused()` with the `READY` → `SET_DATA` WebView handshake so Stage 0 (`Me`) hydrates immediately on cold launch with zero tab switching.

### 1.2 360° Quaternion Star Atlas Observatory (`cosmosEngineHtml.ts`)
- **Stage Hierarchy:** Preserves Stage 0 (`Me` Fibonacci dotted sphere), Stage 1 (`Galaxies` 200-particle spiral galaxies), and Stage 2 (`System` 3D sub-folder star clusters), while replacing Stage 3+ (leaf/entry folders, including depth-1 leaf entry folders) with the 360° Inside-the-Dome Observatory Sky.
- **Endless Quaternion Camera:** Camera sits at `(0, 0, 0)` looking outward at `R = 500` using a unit quaternion (`skyQuat = [x, y, z, w]`) with camera-local incremental drag rotation scaled by `tan(fov/2)`, zero gimbal lock, zero clamping, and frame-rate-independent `0.92` inertial damping.
- **Ambient Deep Sky:** Static 540-point backdrop combining 320 warm/cool procedural stars (`alpha 0.08–0.28`) with 220 tilted Milky Way dust micro-points (`alpha 0.03–0.08`).
- **Franchise Constellations (`deriveFranchiseStem`):**
  - Strips suffix after `:` only when the prefix has `>= 4` chars (preserving `Re:Zero` while grouping `Dr. Stone: Stone Wars` with `Dr. Stone`), then iteratively strips trailing season/part/movie/OVA/special markers, trailing roman numerals (`ii`–`v`), and trailing numbers (when a `>= 4`-char prefix remains).
  - Groups `>= 2` entries sharing a normalized stem (`length >= 4`), sorts them naturally, distributes group anchors and standalone entries deterministically across a Golden-Angle Fibonacci sphere, places constellation members in `3.5°–9°` tangent-plane arcs, and connects consecutive members with a batched `GL_LINES` pass (`alpha 0.09` wide → `0.18` zoomed, dimming to `0.02` when filtered out).
- **Astronomical Star Rendering (`skyStarProg` + `STAR_FS`):**
  - Magnitude sizing & flare driven by rating (`10★` brightest 1st-mag + crisp 4-point diffraction spikes; `9★` bright 1st-mag + subtle diffraction spikes; `7–8★` crisp 2nd-mag; `1–6★`/unrated refined 3rd-mag pinpoints with zero spikes).
  - Restrained star temperatures by status: `in_progress` cyan-white (`#7DD3FC`) with slow `±10%` breathing twinkle, `9–10★ completed` warm gold-white (`#FDE68A`), other `completed` pearl white (`#E2E8F0`), `planned` soft lilac-white (`#C4B5FD`), `dropped` dim ember (`#8B5E66`, `alpha 0.55`).
  - Mixed child folders in Stage 3+ render as compact indigo nebula markers with 3D tangent-plane diamond crosshairs and remain tappable to dive deeper.
- **Telescope Pinch-Zoom, Reticle & Zoom-Gated Labels:**
  - Smooth FOV zoom from **`72°` (`1.0x`)** to **`18°` (`4.0x`)**, requiring deliberate outward-pinch pull past `1.0x` (when the pinch starts at wide sky) before warping back to the parent cluster.
  - Wide sky (`zoom < 1.55x`) renders **0 entry labels**. Telescope mode (`zoom >= 1.55x`, fading smoothly to `2.1x`) ranks visible stars by selection, spotlight match, rating, and screen-center proximity and displays at most **6** strictly non-overlapping `11px` shadow-only labels.
  - `28px` tap picking draws a razor-thin `1px` concentric WebGL target reticle around the selected star, slerps `skyQuat` smoothly toward it, and emits `{ type: 'SELECT_STAR', nodeId }`.

### 1.3 Minimal Observatory HUD (`CosmosScreen.tsx`)
- **Spotlight Filter Pill:** Hairline-bordered `#080A12` (`rgba(8, 10, 18, 0.78)`) segmented strip (`All` · `Active` · `Top`) beneath the breadcrumb row in Observatory views with entries, firing `hapticSelection()` and `SET_FILTER`.
- **Single-Bar Star Inspect Strip:** Appears at the bottom-left with safe clearance from the `+`/`-`/Recenter controls column on the right, showing ellipsized Title + quiet `Status · Rating/Progress` line and `"Open >"` action (`hapticLight()` → `/node/[id]`).
- **Auto-Hiding Hint:** Displays `"Drag 360° to explore · Pinch to reveal stars"` at wide zoom and hides automatically when zoomed (`>= 1.55x`) via edge-triggered `ZOOM_STATE` events or when a star is selected.

---

## 2. File Changes

### Files Created
- `src/app/(tabs)/explorer.tsx` — Thin Explorer route accepting `nodeId` search parameter.
- `docs/walkthroughs/step-19.md` — This walkthrough report.

### Files Modified
- `src/app/(tabs)/_layout.tsx` — Reordered tabs (`index` Cosmos → `explorer` Explorer → `search` Search → `settings` Settings).
- `src/app/(tabs)/index.tsx` — Switched default root tab route to `CosmosScreen`.
- `src/hooks/useAllNodes.ts` — Ensures root `"Me"` exists via `ensureRootNode()` when DB is empty on cold launch.
- `src/screens/cosmos/cosmosEngineHtml.ts` — Replaced Stage 3+ planets/orbits with 360° quaternion Star Atlas Observatory, franchise constellations, star shaders, and zoom-gated labels.
- `src/screens/cosmos/CosmosScreen.tsx` — Added `useIsFocused()` sync, `/(tabs)/explorer` navigation, Spotlight filter pill, bottom Star Inspect strip, and `ZOOM_STATE` hint gating.
- `src/screens/search/SearchScreen.tsx`, `src/screens/settings/SettingsScreen.tsx`, `src/screens/node-detail/NodeDetailScreen.tsx` — Updated Explorer jump routes to `/(tabs)/explorer`.
- `src/utils/cosmosLayout.ts` — Passed `node.metadata` in `CosmosEngineNode` payloads.
- `src/utils/haptics.ts` — Added safe `hapticSelection()` wrapper.
- `app.json` & `package.json` — Bumped `"version"` from `"1.2.0"` to `"1.3.0"`.
- `PROJECT_STATE.md` — Marked Step 18 (`d6b07f2`) merged and documented Step 19 (`v1.3.0`).

### Files Deleted
- `src/app/(tabs)/cosmos.tsx` — Replaced by `src/app/(tabs)/index.tsx`.

---

## 3. Git Commits in Step 19

| Order | Message | Scope |
|:---:|:---|:---|
| 1 | `feat(nav): make Cosmos the default first tab and update Explorer route links` | `(tabs)/_layout.tsx`, `index.tsx`, `explorer.tsx`, `cosmos.tsx` (del), `useAllNodes.ts`, `CosmosScreen.tsx`, `SearchScreen.tsx`, `SettingsScreen.tsx`, `NodeDetailScreen.tsx` |
| 2 | `feat(cosmos): replace orbiting planets with 360-degree quaternion Star Atlas observatory, franchise constellations, and zoom-gated labels` | `src/screens/cosmos/cosmosEngineHtml.ts` |
| 3 | `feat(cosmos): add minimal Spotlight filter pill and bottom star inspect bar for Observatory mode` | `src/screens/cosmos/CosmosScreen.tsx`, `src/utils/cosmosLayout.ts`, `src/utils/haptics.ts` |
| 4 | `chore(release): bump version to 1.3.0 and add step-19 Star Atlas Cosmos docs` | `app.json`, `package.json`, `PROJECT_STATE.md`, `docs/walkthroughs/step-19.md` |

---

## 4. Verification & Manual QA Checklist

### Automated Checks
- `npm run typecheck` (`npx tsc --noEmit`) — passed with **0 errors**.
- Executed Node simulation of `cosmosEngineHtml.ts` against a 389-entry `Anime` dataset verifying `0` labels at wide zoom (`1.0x`), `<= 6` non-overlapping labels at telescope zoom (`>= 1.55x`), deterministic constellation grouping (`Dr. Stone`, `Re:Zero`, `Date A Live`, `Overlord`, `High School DxD`, `Dungeon ni Deai`), 3 batched WebGL draw calls, `SELECT_STAR`, and `ZOOM_STATE` transitions.

### Manual QA on Android / Expo Go
1. **Cold Launch & Tab Order:**
   - Force-close and launch app → verify bottom bar displays **Cosmos → Explorer → Search → Settings** and cold launch lands directly on Cosmos Stage 0 (`"Me"` core) ready to tap on the first touch.
   - Test on a clean/reset database as well to confirm `"Me"` core initializes immediately on launch.
2. **Navigation Audit:**
   - Dive into a folder in Cosmos → tap top-right folder button → verify **Explorer** opens directly inside that folder.
   - Search a folder in **Search** → tap it → verify **Explorer** opens inside that folder.
   - Open an entry → tap an ancestor in the top breadcrumb in `NodeDetailScreen` → verify **Explorer** opens in that ancestor folder.
3. **389-Item `Anime` Folder (Observatory Stress & Constellation Test):**
   - Dive `Me` → `Entertainment` → `Anime` (389 items).
   - Confirm zero planets or orbital rings, crisp deep-sky dome with subtle Milky Way dust band, and 60 FPS fluid 360° endless swiping in every direction (left, right, up, down, diagonal) with smooth coasting inertia and zero gimbal lock.
   - Confirm franchises (`Dr. Stone`, `Re:Zero`, `Date A Live`, `Overlord`, `High School DxD`, `Dungeon ni Deai`) cluster locally in constellations linked by hairline starlight lines, and `9–10★` entries show delicate 4-point diffraction spikes while `1–8★` entries remain crisp pinpoints.
   - Confirm **0 labels** appear at `1.0x` wide view; pinch open (`>= 1.55x`) to verify labels fade in cleanly with **zero overlaps** (max 5–6) and `"Drag 360° to explore · Pinch to reveal stars"` hides automatically.
4. **12-Item `TV Series` Folder & Spotlight / Star Inspect HUD:**
   - Open `TV Series` (12 items) → verify rich ambient sky and immediate visibility of constellation/hero stars.
   - Toggle **`All` · `Active` · `Top`** Spotlight pill → verify matching stars remain bright (`in_progress` cyan-white twinkle / `>= 9★` top-rated) while non-matching stars dim smoothly to `0.14`.
   - Tap a star → verify `1px` concentric target reticle, smooth camera nudge, and single-bar Star Inspect strip at bottom-left (`Title`, `Status · Rating/Progress`, `Open >`) without touching the `+`/`-`/Recenter column; tap `"Open"` → `NodeDetailScreen`.
   - Zoom back out to `1.0x` and verify a gentle pinch-out stops cleanly at `72°`, while a deliberate second outward pinch past `1.0x` warps smoothly back to Stage 2.
5. **Version Footer:**
   - Open **Settings** and confirm footer reads `Second Brain · v1.3.0`.
