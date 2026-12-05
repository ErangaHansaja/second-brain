# Walkthrough — Step 14: Hierarchical Dive-In Cosmos Visualization

> **Branch:** `feat/step-14-cosmos-drilldown`  
> **Base:** `dev` (at `652d9b0` — PR #13 merged)  
> **Status:** Updated & Typechecked (PR #14 Pending Review)  

---

## 1. Overview & Architecture

Step 14 upgrades the 60 FPS WebGL 1.0 Obsidian Cosmos View into a **1-level-at-a-time hierarchical dive-in universe** across four distinct stages (`core` → `galaxies` → `system` → `cluster`), keeping all rendering inside the batched GPU shader pipeline (`dpr <= 2`, zero 2D canvas blurs/gradients) while adding procedural star & planet shaders, portrait-safe framing, seamless pinch-zoom auto-dive/exit, breadcrumb navigation, Android hardware Back support, and an Entry-only inspector flow:

1. **4-Stage Shader Engine & Portrait Framing (`src/screens/cosmos/cosmosEngineHtml.ts`):**
   - **Stage 0 (`core` — `"Me"` Alone):** Renders only the rotating ~850-dot Fibonacci sphere (`#EAE6DF`) + 140 inner amber swirl dots floating in the starfield (zero equatorial `gl.LINES` rings).
   - **Stage 1 (`galaxies` — Top-Level Galaxies):** Multiplies camera `defaultDist` by `portraitFactor = Math.max(1.0, (height / width) * 0.62)` and distributes Depth 1 galaxies in a portrait-safe `[-78, 78] × [-125, 125] × [-60, 60]` volume. Each galaxy renders ~200 additive particles (35 bright warm-white core particles at alpha `0.85` + 165 tinted 2-arm logarithmic spiral particles at alpha `0.55–0.80`).
   - **Stage 2 (`system` — Inside a Galaxy, Depth 2 Star Cluster):** Renders zero orbit rings and zero center sun; displays direct children as radiant twinkling 3D stars spaced across `[-75, 75] × [-115, 115] × [-65, 65]` with minimum 3D separation `>= 55`, scaled by `Math.min(descendantCount, 12)` using the exact additive Star Fragment Shader (`vSpike = 1.0`, crisp 4-point diffraction spikes; `vSpike = 0.0` on background starfield).
   - **Stage 3+ (`cluster` — Inside a Solar System, Depth >= 3):** Renders the parent as a radiant golden-white Central Star at `(0, 0, 0)` and orbits children along crisp tilted tracks (`r = 56 + i * 32`, even angular spread `2*PI/count`, `alpha: 0.14`). Entries use the procedural FBM 3D Textured Planet Fragment Shader with rotating bands/clouds seeded via `hashIdToSeed(node.id)`, view-space day/night terminator lighting cast from the central sun (`normalize(starViewPos - planetViewPos)`), Fresnel atmosphere limb, and `#C9C2B8` sandstone/lunar tint for unset-status entries.

2. **Pinch-Zoom Auto-Dive, Focal Steering & Auto-Exit (`src/screens/cosmos/cosmosEngineHtml.ts`):**
   - **Cooldown Lock (`zoomCooldownUntil`):** Applies a `750ms` cooldown on every warp start and completion so a continuous pinch never double-jumps two levels.
   - **Pinch Focal Steering:** During Stage 1/2 pinch-in (`pinchDelta > 0`), gently steers `cameraTarget` (`lerp 0.08`) toward the folder closest to the pinch midpoint within `140px`.
   - **Auto-Dive (`< 0.56 * defaultDist`) & Auto-Exit (`> 1.48 * defaultDist`):** Dives cleanly into `Me` (Stage 0) or centered folder nodes (Stages 1/2, and Stage 3+ if a sub-folder is within `160px` of center — never diving into leaf entries), and warps smoothly out toward the parent level on pinch-out or `-` zoom-out.

3. **Dive-In HUD, Breadcrumbs, BackHandler & Entry-Only Inspector (`src/screens/cosmos/CosmosScreen.tsx`):**
   - **Stage-Aware Top HUD:** Stage 0 shows `"Cosmos"`, `1 core`, and bottom hint `"Pinch in or tap Me to enter"`. Deeper stages switch to `arrow-back`, horizontally scrollable clickable breadcrumb (`Me > Category > Sub-folder`), dynamic count pill (`galaxies`, `systems`, `items`), `folder-open-outline` Explorer shortcut, and calm `"No items here yet"` + `"Open in Explorer"` pill for empty folders.
   - **Tactile Feedback & Back Navigation:** Triggers `hapticLight()` on every `LEVEL_CHANGED` warp, restricts `CosmosInspectorCard` strictly to Entry nodes (`SELECT_ENTRY`), recovers to `'core'` if the active folder is deleted while away, and handles Android `BackHandler` when focused (close inspector → warp out 1 level → default back at `core`).

---

## 2. File Changes

### Files Created
- `docs/walkthroughs/step-14.md` — This walkthrough report.

### Files Modified
- `src/screens/cosmos/cosmosEngineHtml.ts` — 4-stage visual overhaul (`core` ring removal, 200-particle additive logarithmic spiral galaxies + portrait framing, Depth 2 3D star cluster, exact diffraction Star & FBM Procedural Planet GLSL shaders, `#C9C2B8` unset tint, `hashIdToSeed`), plus pinch-focal steering and zoom threshold auto-dive/exit.
- `src/screens/cosmos/CosmosScreen.tsx` — Updated Stage 0 hint (`"Pinch in or tap Me to enter"`), `LEVEL_CHANGED` haptics, scrollable clickable breadcrumb HUD, compact back button, Explorer jump button, empty-folder pill, deleted-folder recovery, Entry-only `CosmosInspectorCard`, and scoped Android `BackHandler`.
- `PROJECT_STATE.md` — Recorded PR #13 merge (`652d9b0`) and Step 14 shaders, stages, and pinch-zoom navigation.

---

## 3. Git Commits in Step 14

| Commit Hash | Message | Scope |
|:---|:---|:---|
| `b132c70` | `feat(cosmos): refactor WebGL engine to 1-level-at-a-time fractal dive-in with spiral galaxies and warp transitions` | Initial 4-stage WebGL 1.0 refactor & warp bridge |
| `976f360` | `feat(cosmos): add dive-in breadcrumb HUD, Android back warp-out, and entry-only inspector card` | Breadcrumb HUD, `BackHandler` & Entry-only card |
| `db03215` | `docs: update PROJECT_STATE and add step-14 walkthrough` | Initial Step 14 documentation |
| `349339f` | `feat(cosmos): remove Me ring, brighten spiral galaxies, turn depth-2 into star cluster, and add procedural planet/star shaders` | Stage 0/1/2/3+ visual overhaul & exact Star/Planet GLSL shaders |
| `9e18574` | `feat(cosmos): add pinch-zoom auto-dive, pinch focal steering, and zoom-out level exit` | `zoomCooldownUntil`, focal steering & zoom auto-dive/exit |
| *(pending)* | `docs(cosmos): update stage-0 hint, step-14 walkthrough, and PROJECT_STATE` | Stage-0 copy update & final Step 14 docs |

---

## 4. Verification & Manual Testing Steps (Expo Go)

### Verification Commands
```bash
# Embedded <script> JS syntax & headless multi-stage + pinch auto-dive/exit smoke checks passed
npx tsc --noEmit
```
*Result:* `npx tsc --noEmit` passed with **0 errors**.

### Manual Expo Go QA Steps
1. Open **Cosmos**: verify **Stage 0 (`core`)** shows `"Me"` Fibonacci sphere floating cleanly in the starfield with zero equatorial circle rings and `"Pinch in or tap Me to enter"` at the bottom.
2. Pinch in (or tap `+` repeatedly / tap `"Me"`): verify haptic pulse and smooth warp into **Stage 1 (`galaxies`)** showing bright 200-particle spiral galaxies framed cleanly inside portrait screen margins with zero edge clipping.
3. Pinch in toward a Galaxy (or tap it): verify focal steering and warp into **Stage 2 (`system`)** showing an open 3D cluster of twinkling diffraction-spiked stars (no orbit rings, no central sun, larger systems brighter/bigger).
4. Pinch in toward a system star (or tap it): verify warp into **Stage 3+ (`cluster`)** with a radiant golden-white central star, ultra-thin elliptical orbits, and rotating FBM-textured 3D planets lit from the central star (`#C9C2B8` lunar/sandstone tint on unset entries).
5. Pinch out (or tap `-` repeatedly): verify smooth warp-out back toward Stage 2 → Stage 1 → Stage 0 without double-jumping two levels on a single pinch.
6. Verify tap Entry -> `CosmosInspectorCard` appears cleanly, Android hardware Back closes card then warps out level-by-level, clickable breadcrumbs jump directly to ancestors, and `folder-open-outline` opens Explorer at that folder.
