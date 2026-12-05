# Second Brain — Living Project State

> **Last Updated:** Step 19 (`v1.3.0` — 360° Star Atlas Cosmos Overhaul & Cosmos-First Tab Order) Completed  
> **Active Branch:** `feat/v1.3.0-star-atlas-cosmos`  
> **Base Branch (`dev`):** Synced with GitHub `origin/dev` at commit `d6b07f2` (Step 18 / `v1.2.0` merged via PR #20)

---

## 1. Roadmap & Step Status

| Step | Scope | Branch | Status |
|:---:|:---|:---|:---:|
| **1** | Project Setup, Tooling & Placeholder Tabs | `feat/step-1-project-setup` | ✅ **Merged to `dev`** (`c5c7a0c`) |
| **2** | Rules, Obsidian Theme Tokens & Thin Routes | `feat/step-2-state-and-theme` | ✅ **Merged to `dev`** (`ddaae58`) |
| **3** | Database Schema, Migration & Provider | `feat/step-3-database-schema` | ✅ **Merged to `dev`** (`3e52f1d`) |
| **4** | TypeScript Types & Constants | `feat/step-4-types-and-constants` | ✅ **Merged to `dev`** (`dc36859`) |
| **5** | Repository Layer (CRUD, CTEs, Search) | `feat/step-5-repository-layer` | ✅ **Merged to `dev`** (`4850df1`) |
| **6** | Shared UI Primitives & Explorer Atoms | `feat/step-6-ui-components` | ✅ **Merged to `dev`** (`6366201`) |
| **7** | Custom Data Hooks | `feat/step-7-custom-hooks` | ✅ **Merged to `dev`** (`2e271db`) |
| **8** | Explorer Screen (Drill-Down Universe) | `feat/step-8-explorer-screen` | ✅ **Merged to `dev`** (`a2840ad`) |
| **9** | Entry Detail & Editor Screen | `feat/step-9-detail-editor` | ✅ **Merged to `dev`** (`1bc3d46`) |
| **10** | Global Search Screen | `feat/step-10-search-screen` | ✅ **Merged to `dev`** (`53b188f`) |
| **11** | Settings Screen (Stats, Seed, Backup) | `feat/step-11-settings-screen` | ✅ **Merged to `dev`** (`4932b81`) |
| **12** | Phase 1 Polish, Haptics & Release Prep | `feat/step-12-phase1-polish` | ✅ **Merged to `dev`** (`e4ba5b4`, Phase 1 v1.0.0) |
| **13** | Phase 2: Interactive Obsidian Cosmos View | `feat/step-13-cosmos-view` | ✅ **Merged to `dev`** (`652d9b0`) |
| **14** | Phase 2: Hierarchical Dive-In Cosmos View | `feat/step-14-cosmos-drilldown` | ✅ **Merged to `dev`** (`74b17e8`) |
| **15** | Explorer Daily-Driver Polish (Status Pills, Sort, Edit Folder) | `feat/step-15-explorer-polish` | ✅ **Merged to `dev`** (`b278077`) |
| **16** | Android APK Size Optimization & GitHub Actions CI/CD | `feat/step-16-apk-ci-optimization` | ✅ **Merged to `dev`** (`246ed20`) |
| **16b** | Pre-Release Version Bump (`1.0.0` → `1.1.0`) & SemVer Policy | `chore/bump-v1.1.0` | ✅ **Merged to `dev`** (`6392b2d`) |
| **17** | Dark Android Bottom Bar & Cosmos Cold-Start Tap Fix (`v1.1.1`) | `fix/v1.1.1-navbar-cosmos-tap` | ✅ **Merged to `dev`** (`055b833`) |
| **18** | Smart Fuzzy Search + Live Duplicate Preview & Guard (`v1.2.0`) | `feat/v1.2.0-fuzzy-search-duplicate-guard` | ✅ **Merged to `dev`** (`d6b07f2`) |
| **19** | 360° Star Atlas Cosmos Overhaul & Cosmos-First Tab Order (`v1.3.0`) | `feat/v1.3.0-star-atlas-cosmos` | 🟡 **Completed (PR Pending)** |

---

## 2. Current Project File Tree

```
second-brain/
├── .github/
│   ├── commands/
│   │   └── create_feature_pr.md           # Standardized PR workflow template for all roadmap steps
│   └── workflows/
│       ├── eas-release-apk.yml            # Release-published EAS Android preview APK build & release asset upload
│       └── pr-checks.yml                  # Node 22 PR workflow running TypeScript checks
├── .gitignore
├── AGENT_RULES.md                         # 8 permanent rules (thin routes, obsidian theme, manual PRs, inline SemVer)
├── IMPLEMENTATION_PLAN.md                 # Master blueprint with 8 architectural corrections
├── LICENSE
├── PROJECT_STATE.md                       # This living state document
├── README.md
├── app.json                               # Expo config (v1.3.0, com.eranga.secondbrain, expo-navigation-bar, arm64-v8a + R8)
├── babel.config.js                        # babel-preset-expo + inline-import for .sql
├── drizzle.config.ts                      # schema: ./src/db/schema.ts, out: ./drizzle, driver: expo
├── eas.json                               # EAS build profiles (development, internal preview APK, production)
├── metro.config.js                        # Extends sourceExts with 'sql'
├── package.json                           # Dependencies & scripts ("typecheck", "db:generate")
├── package-lock.json
├── tsconfig.json                          # strict: true, noUncheckedIndexedAccess: true
│
├── assets/
│   └── images/                            # App icons, splash screens
│
├── docs/
│   └── walkthroughs/
│       ├── step-2.md                      # Step 2 walkthrough report
│       ├── step-3.md                      # Step 3 walkthrough report
│       ├── step-4.md                      # Step 4 walkthrough report
│       ├── step-5.md                      # Step 5 walkthrough report
│       ├── step-6.md                      # Step 6 walkthrough report
│       ├── step-7.md                      # Step 7 walkthrough report
│       ├── step-8.md                      # Step 8 walkthrough report
│       ├── step-9.md                      # Step 9 walkthrough report
│       ├── step-10.md                     # Step 10 walkthrough report
│       ├── step-11.md                     # Step 11 walkthrough report
│       ├── step-12.md                     # Step 12 Phase 1 polish & QA checklist
│       ├── step-13.md                     # Step 13 interactive Cosmos view walkthrough
│       ├── step-14.md                     # Step 14 hierarchical dive-in Cosmos walkthrough
│       ├── step-15.md                     # Step 15 Explorer polish & folder editing walkthrough
│       ├── step-16.md                     # Step 16 APK optimization & GitHub Actions walkthrough
│       ├── step-17.md                     # Step 17 (v1.1.1) Android bottom bar & Cosmos cold-start tap fix walkthrough
│       ├── step-18.md                     # Step 18 (v1.2.0) fuzzy search & duplicate guard walkthrough
│       └── step-19.md                     # Step 19 (v1.3.0) Star Atlas Cosmos overhaul & tab order walkthrough
│
├── drizzle/                               # Auto-generated by drizzle-kit generate
│   ├── 0000_ambitious_falcon.sql          # Initial SQLite schema migration for nodes table
│   ├── migrations.js                      # Generated migration bundle for expo-sqlite
│   └── meta/
│       ├── 0000_snapshot.json             # Drizzle migration snapshot
│       └── _journal.json                  # Drizzle journal
│
├── scripts/
│   └── reset-project.js
│
└── src/
    ├── app/                               # STRICTLY thin Expo Router route wrappers (5-10 lines)
    │   ├── _layout.tsx                    # Root Stack with GestureHandlerRootView, ObsidianTheme, NavigationBar & DatabaseProvider
    │   ├── node/                          # Node Detail Stack routes
    │   │   ├── _layout.tsx                # Stack layout (headerShown: false, void background)
    │   │   └── [nodeId].tsx               # Thin route -> NodeDetailScreen (forwards edit param)
    │   └── (tabs)/                        # Bottom tab navigator (Cosmos → Explorer → Search → Settings)
    │       ├── _layout.tsx                # Tab bar (4 tabs, safe-area inset padding, #04050A void background, Ionicons)
    │       ├── index.tsx                  # Thin route -> CosmosScreen (default landing tab)
    │       ├── explorer.tsx               # Thin route -> ExplorerScreen (forwards optional nodeId param)
    │       ├── search.tsx                 # Thin route -> SearchScreen
    │       └── settings.tsx               # Thin route -> SettingsScreen
    │
    ├── components/
    │   ├── common/                        # Shared UI atoms
    │   │   ├── ConfirmDialog.tsx          # Modal dialog with normal/destructive actions
    │   │   ├── EmptyState.tsx             # Hairline circular ring icon, copy & CTA button
    │   │   └── TextInputField.tsx         # Obsidian input with amber active border & inline errors
    │   ├── detail/                        # Entry detail & inspector primitives
    │   │   ├── MetadataEditor.tsx         # Key-value rows with keyboard-safe modal add/edit
    │   │   ├── RatingStars.tsx            # Tactile 1–10 dot row with monospace rating display
    │   │   ├── StatusChip.tsx             # Semantic status chip with preset selection modal
    │   │   └── TagsRow.tsx                # Monospace #tag chips with keyboard-safe modal input
    │   ├── explorer/                      # Core hierarchy & navigation atoms
    │   │   ├── AddNodeFAB.tsx             # Frictionless Folder/Entry modal with live sibling preview & duplicate guard
    │   │   ├── Breadcrumb.tsx             # Monospace ancestor breadcrumb with auto-scroll
    │   │   ├── MoveNodeModal.tsx          # Scrollable folder picker with depth dots & paths
    │   │   ├── NodeCard.tsx               # Obsidian list & grid card with status pills, ratings & tier accents
    │   │   └── TierBadge.tsx              # Cosmic tier indicator dot and monospace name
    │   ├── layout/                        # Screen layout primitives
    │   │   └── ScreenContainer.tsx        # SafeAreaView + KeyboardAvoidingView wrapper
    │   ├── providers/
    │   │   └── DatabaseProvider.tsx       # useMigrations hook with loading & error screens
    │   └── search/                        # Search atoms
    │       └── SearchResultCard.tsx       # Search hit card with full breadcrumb & status
    │
    ├── constants/
    │   ├── starterTemplates.ts            # Obsidian-themed template trees with Ionicons names
    │   └── statuses.ts                    # Universal status presets (Planned, In Progress, Completed, Dropped)
    │
    ├── db/
    │   ├── client.ts                      # openDatabaseSync, PRAGMA foreign_keys = ON, drizzle()
    │   ├── migrations.ts                  # Re-exporting drizzle/migrations
    │   ├── repository.ts                  # CRUD, getAllNodes, recursive CTEs, moveNode, getMoveTargets, fuzzy search, export/import
    │   └── schema.ts                      # nodes table with self-referencing foreign key
    │
    ├── hooks/                             # Reactive custom data hooks with race-condition safety
    │   ├── index.ts                       # Clean barrel export for all hooks
    │   ├── useAllNodes.ts                 # Whole-universe node list loader for Cosmos view (ensures root "Me" on cold launch)
    │   ├── useAncestors.ts                # Ancestor chain mapped to BreadcrumbItem[]
    │   ├── useChildren.ts                 # Direct children of a parent folder
    │   ├── useDatabaseStats.ts            # Live node & tier count aggregates
    │   ├── useDescendantCount.ts          # Recursive subtree mass counter with refreshKey
    │   ├── useNode.ts                     # Single node lookup by ID
    │   ├── useRootNode.ts                 # Root "Me" node bootstrap & state
    │   └── useSearch.ts                   # Debounced full-text query with request ID guard
    │
    ├── screens/                           # Real feature screen implementations
    │   ├── cosmos/
    │   │   ├── cosmosEngineHtml.ts        # Offline 60fps WebGL 1.0 engine with 360° quaternion Star Atlas Observatory
    │   │   ├── CosmosInspectorCard.tsx    # Floating inspector card for Stage 2 sub-folder/entry views
    │   │   └── CosmosScreen.tsx           # WebGL host, Spotlight filter, Star Inspect strip, breadcrumb HUD & focus sync
    │   ├── explorer/
    │   │   ├── ExplorerNodeItem.tsx       # Wrapper calling useDescendantCount per folder card
    │   │   ├── ExplorerScreen.tsx         # Drill-down Explorer with sorting, CRUD modals & folder editing
    │   │   ├── NodeActionsModal.tsx       # Long-press Edit Folder / Rename / Move / Delete menu modal
    │   │   └── RenameNodeModal.tsx        # Keyboard-safe Rename Entry / Edit Folder modal with exact duplicate guard
    │   ├── node-detail/
    │   │   └── NodeDetailScreen.tsx       # Complete View & Edit inspector for entries and folders
    │   ├── search/
    │   │   └── SearchScreen.tsx           # Full Global Search with weighted fuzzy matching & deep jump
    │   └── settings/
    │       └── SettingsScreen.tsx         # Live stats, starter seeding, backup engine & version footer
    │
    ├── theme/
    │   └── tokens.ts                      # Obsidian black-hole palette, typography, spacing, tier helpers
    │
    ├── types/
    │   ├── declarations.d.ts              # Ambient typings for .sql files and drizzle/migrations
    │   └── index.ts                       # Core domain types, parsed node shapes, repository contracts
    │
    └── utils/
        ├── backup.ts                      # SDK 58 File/Paths JSON export & validated DocumentPicker import
        ├── cosmosLayout.ts                # O(N) descendant counts, color resolution & 3D engine payload builder
        ├── fuzzySearch.ts                 # Pure-TypeScript normalization, fuzzy scoring & sequel-aware duplicate guard
        └── haptics.ts                     # Safe Platform/try-catch wrappers around expo-haptics (including hapticSelection)
```

---

## 3. Installed Packages & Versions

- **Expo SDK:** `~58.0.26` (React 19.3.0, React Native 0.88.1, Expo Router `~58.0.32`)
- **Native Modules:**
  - `expo-sqlite`: `~58.0.18` (Local SQLite database engine)
  - `expo-crypto`: `~58.0.8` (UUID v4 generation via `Crypto.randomUUID()`)
  - `expo-file-system`: `~58.0.14` (JSON backup file I/O using SDK 58 `File` & `Paths` API)
  - `expo-document-picker`: `~58.0.5` (Cross-platform JSON backup picker)
  - `expo-haptics`: `~58.0.8` (Tactile feedback safely wrapped in `src/utils/haptics.ts`)
  - `expo-linking`: `~58.0.17` (Deep link scheme handling)
  - `expo-navigation-bar`: `~58.0.4` (Android edge-to-edge light nav style & `enforceContrast: false` config plugin)
  - `expo-sharing`: `~58.0.23` (Native share sheet for backup exports)
  - `expo-status-bar`: `~58.0.5` (Root light-content status bar configuration)
  - `expo-build-properties`: `~58.0.12` (Android `arm64-v8a` ABI, R8 minification, resource shrinking & `.so` packaging plugin)
  - `@expo/vector-icons`: `^15.0.2` (Standardized vector glyphs: Ionicons)
  - `react-native-gesture-handler`: `~3.3.0` (Root gesture view & navigation gestures)
  - `react-native-safe-area-context`: `~5.11.1` (Safe status bar and device insets)
  - `react-native-webview`: `14.0.1` (Hardware-accelerated offline 3D Canvas host for Cosmos view)
- **Database ORM & Tooling:**
  - `drizzle-orm`: `^0.45.4` (Type-safe SQL query builder + Expo SQLite migrator)
  - `drizzle-kit`: `^0.31.11` (Migration generation CLI via `npm run db:generate`)
  - `babel-plugin-inline-import`: `^3.0.0` (Inlines `.sql` migration files into bundle)

---

## 4. Key Architectural & Design Decisions

1. **Thin Routes Pattern:** `src/app/` files contain only 5–10 lines re-exporting real screens from `src/screens/`. Zero business logic or layout styling in routes.
2. **Obsidian Deep-Space Instrument Aesthetic:**
   - Backgrounds: True void black (`#04050A`), deep surface (`#0B0D14`), elevated surface (`#131622`).
   - Hairline borders: `rgba(255, 255, 255, 0.08)`.
   - Core Accent: Event Horizon Amber (`#F5A623`) for depth 0 ("Me").
   - Cosmic Tiers:
     - Depth 0 (Core): `#F5A623` (Event Horizon Amber)
     - Depth 1 (Galaxy): `#818CF8` (Nebula Indigo)
     - Depth 2 (Solar System): `#38BDF8` (Stellar Sky)
     - Depth 3 (Planet): `#2DD4BF` (Orbital Teal)
     - Depth 4+ (Moon): `#94A3B8` (Lunar Silver)
   - Platform monospace font (`Menlo` on iOS, `monospace` on Android) for technical metadata and paths.
3. **Database Architecture & Migration Flow:**
   - SQLite self-referencing hierarchy (`parent_id REFERENCES nodes(id) ON DELETE CASCADE`).
   - Foreign keys enforced explicitly via `expoDb.execSync('PRAGMA foreign_keys = ON;');` immediately on connection in `src/db/client.ts`.
   - Shared `getDescendantIds()` helper powers both circular move protection in `moveNode()` and safe target filtering in `getMoveTargets()`.
4. **Zero Emoji Chrome & Pure Vector Icons (Rule 7):**
   - Bottom tab bar uses `@expo/vector-icons` (`Ionicons` `planet`, `search`, `settings`).
   - All 3 tabs (`index`, `search`, `settings`) set `headerShown: false` to prevent duplicate headers and render cleanly inside `ScreenContainer`.
5. **Streamlined Creation & Entry Detail Editor (Step 9 Delivered):**
   - **Root Level Locked to Folders:** Depth 0 (`Me`) is reserved strictly for categories/folders: `AddNodeFAB` hides the Folder/Entry switch and titles the modal `"New Category"` at root, while `repository.ts` (`createNode`, `moveNode`, `getMoveTargets`) prevents creating or moving entries directly under depth 0.
   - **Frictionless Creation (`AddNodeFAB`):** Removed the 12-icon picker grid in favor of clean type defaults (`folder-outline` / `document-text-outline`). Defaults `nodeType` to `'entry'` when `parentDepth >= 2` (`'folder'` at depth 1), wraps the modal in `KeyboardAvoidingView`, and auto-navigates newly created entries directly into `/node/${id}?edit=1`.
   - **Universal Status Presets:** Streamlined `NodeStatus` and `STATUS_PRESETS` to 4 universal states: `Planned`, `In Progress`, `Completed`, and `Dropped`.
   - **Entry vs. Folder Separation (`NodeDetailScreen`):** Entry nodes display Status (`StatusChip`), Rating (`RatingStars`), Tags (`TagsRow` with edit-mode search hint), Details (`MetadataEditor` with clean `"No details added"` view text and edit-mode example hints), and Notes & Thoughts (`Text` / multiline `TextInputField`). Folder nodes stay minimal (Title, Description, nested item count).
   - **Null-Safe Field Clearing:** Clearing `status`, `rating`, `notes`, or `description` passes explicit `null` (never `undefined`) inside `UpdateNodePatch` so SQLite cleanly clears columns on Save.
   - **Dirty Detection & Safe Navigation:** Compares draft state against persisted `node`, prompting a dark `ConfirmDialog` (`"Discard Unsaved Changes?"`) on top bar Back, breadcrumb jump, or Android hardware `BackHandler` when unsaved edits exist.
6. **Global Search & Instant Life Lists (Step 10 Delivered):**
   - **Metadata & Filtered Search (`searchNodes` + `useSearch`):** Matches across `title`, `notes`, `status`, `tags`, and `metadata` JSON, supports `nodeType` and `status` filtering, queries matching entries instantly when a status pill is selected with empty text, and exposes `refresh()` for focus sync.
   - **Keyboard-Friendly UX (`SearchScreen`):** `headerShown: false` tab bar layout inside `<ScreenContainer avoidKeyboard>`, gentle `useFocusEffect` auto-focus (skipping when browsing a status list), `keyboardShouldPersistTaps="handled"` + `keyboardDismissMode="on-drag"` on `<FlatList>`, horizontal filter pills (`All`, `Entries`, `Folders`, plus 4 statuses), and deep navigation (entry -> `/node/${id}`, folder -> Explorer tab jumped to `nodeId`).
7. **Settings & Backup System (Step 11 Delivered):**
   - **Modern SDK 58 File API + Android Fallback Chain (`src/utils/backup.ts`):** Uses `File` & `Paths.cache` from `expo-file-system` alongside `expo-sharing` and `expo-document-picker` (`['application/json', 'text/plain', '*/*']`, `copyToCacheDirectory: true`). Import file reading uses a resilient 3-stage `readBackupUriAsText()` helper (`File.text()` across raw/encoded/decoded URIs -> `readAsStringAsync()` from `expo-file-system/legacy` -> `fetch(uri).text()`) and strips any UTF-8 BOM before JSON parsing.
   - **Strict Backup Validation:** Validates `version === 1`, non-empty `nodes[]`, required node types (`id`, `title`, `'folder' | 'entry'`, non-negative integer `depth`), root parent invariants (`depth === 0` <-> `parentId === null`), and exactly 1 folder root before triggering destructive replacement confirmation.
   - **Pinned Feedback & Decluttered Overview (`SettingsScreen` + `ExplorerScreen`):** Header and feedback banner stay pinned above `<ScrollView>` so Export/Import banners remain immediately visible when scrolled down; Starter Structure card hides automatically once `stats.galaxies > 0`. `ExplorerScreen` tracks `prevRootIdRef` to snap directly to a newly restored root UUID when switching back to Explorer.
8. **Phase 1 Polish, Safe Haptics & Release Hardening (Step 12 Delivered):**
   - **Safe Tactile Haptics (`src/utils/haptics.ts`):** `hapticLight()`, `hapticMedium()`, `hapticSuccess()`, and `hapticWarning()` guard against `Platform.OS === 'web'` and catch rejected promises/unavailable hardware quietly across rating dots, Search filter pills, view mode toggles, long-press actions, node creation, saves, backups, and destructive confirmations.
   - **Settled Node Lookup & Post-Restore Recovery (`useNode` + `ExplorerScreen`):** `useNode` tracks `settledId` so transitioning node IDs report `loading: true` without 1-frame stale null races, enabling `ExplorerScreen` to recover back to `rootNode.id` automatically whenever `!rootLoading && !nodeLoading && currentNode === null`.
   - **Dark Boot & Production Cleanup (`app.json`, `_layout.tsx`, `SettingsScreen.tsx`):** `app.json` locks `userInterfaceStyle: "dark"` with `#04050A` root/splash/adaptiveIcon background colors, root `_layout.tsx` wraps `<Stack>` in an Obsidian `DarkTheme` (`ThemeProvider`) + `#04050A` view + `<StatusBar style="light" />`, `(tabs)/_layout.tsx` sets `sceneStyle: { backgroundColor: '#04050A' }`, temporary dev scaffolding (`src/app/dev-gallery.tsx`, `src/screens/dev/ComponentGalleryScreen.tsx`, `src/db/selfTest.ts`) and Settings' Developer Tools section were removed, and Settings now renders a subtle `Second Brain · v1.0.0` footer.
9. **Phase 2 Interactive 3D WebGL Obsidian Cosmos View (Step 13 Delivered):**
   - **Gesture Root & Whole-Universe Query (`_layout.tsx`, `getAllNodes`, `useAllNodes`, `cosmosLayout.ts`):** Wrapped the app root in `<GestureHandlerRootView>` with `#04050A` background, added `getAllNodes()` ordered by `depth ASC, title COLLATE NOCASE ASC`, added race-safe `useAllNodes()`, and shared O(N) descendant mass + status-color payload formatting via `buildCosmosGraphData()`.
   - **Offline 60 FPS WebGL 1.0 Shader Engine (`src/screens/cosmos/cosmosEngineHtml.ts`):** Zero-dependency WebGL 1.0 scene (`dpr <= 2`, zero 2D canvas redraws/gradients/shadows) in 4 batched GPU draw calls: (1) 380-star deep spherical starfield (`gl.POINTS`), (2) rotating ~650-dot Fibonacci 3D central `"Me"` globe (`radius = 44`) with view-depth front/back fade, (3) 96-segment tilted concentric astrolabe orbital tracks (`r = 92 + idx * 42`, `±0.28 rad` inclination) + hierarchy filaments (`gl.LINES`), and (4) back-to-front sorted procedural ray-sphere lit 3D planets (`gl.POINTS`) shaded toward `"Me"` with Fresnel rim highlights in a muted monochrome & sand-obsidian palette.
   - **Pooled HTML Labels, Tap Picking & Blur Pause (`CosmosScreen.tsx` + `CosmosInspectorCard.tsx`):** Positions a fixed pool of `translate3d` HTML `<div>` labels with screen-space collision avoidance, supports 1-finger spherical orbit + inertia, 2-finger pinch-zoom, double-tap reset, `36px` MVP-matched tap fly-in with unrelated branch dimming (`0.22`), pauses `requestAnimationFrame` on tab blur (`SET_ACTIVE: false`), and auto-resets camera + clears selection on tab focus (`RESET_CAMERA`).
10. **Hierarchical Dive-In Cosmos Visualization (Step 14 Delivered):**
    - **4-Stage Shader Overhaul, Portrait Framing & Procedural Worlds (`cosmosEngineHtml.ts`):** Keeps the batched 60 FPS WebGL 1.0 shader pipeline (`dpr <= 2`, zero 2D canvas blurs/gradients) across four distinct cosmic stages: Stage 0 (`core`: pure rotating 850-dot Fibonacci dotted globe + 140 inner amber swirl dots, zero rings), Stage 1 (`galaxies`: bright 200-particle additive logarithmic spiral galaxies in a portrait-framed `X in [-78, 78], Y in [-125, 125], Z in [-60, 60]` volume scaled by `portraitFactor`), Stage 2 (`system`: open 3D Star Cluster only inside galaxies — zero orbit rings, zero center sun — spacing depth-2 systems at `>= 55` units with `descendantCount` star scaling via the exact Star Fragment Shader with 4-point diffraction spikes), and Stage 3+ (`cluster`: radiant central sun star + crisp elliptical tracks `r = 56 + i * 32` + procedural FBM-textured 3D planets shaded by real view-space terminator lighting from `(0, 0, 0)`, deterministic `hashIdToSeed` spin, and warm sandstone `#C9C2B8` tint for unset entries).
    - **Pinch-Zoom Auto-Dive, Pinch Focal Steering & Zoom-Out Exit (`cosmosEngineHtml.ts`):** Adds a `750ms` `zoomCooldownUntil` lock preventing double-jumps, steers `cameraTarget` (`lerp 0.08`) toward folders within `140px` of pinch midpoint during Stage 1/2 pinch-in, auto-dives into `Me` or centered folder nodes below `0.56 * defaultDist` (never into leaf entries), and auto-exits to the parent level above `1.48 * defaultDist`.
    - **Breadcrumb HUD, Scoped BackHandler & Entry-Only Card (`CosmosScreen.tsx`):** Displays Stage 0 `"Cosmos"` pill + `"Pinch in or tap Me to enter"` hint, triggers `hapticLight()` on `LEVEL_CHANGED`, provides Depth >= 1 `arrow-back` / clickable scrollable breadcrumb / Explorer jump controls, calm empty-folder guidance, Entry-only `CosmosInspectorCard`, deleted-folder recovery, and scoped Android hardware `BackHandler`.
11. **Explorer Daily-Driver Polish (Step 15 Delivered):**
    - **Entry Status Pills Across Views (`NodeCard.tsx`):** Matches non-null entry `node.status` against `STATUS_PRESETS` and renders compact tinted pills (`Completed`, `In Progress`, `Planned`, `Dropped`) validated by a 6-digit `#RRGGBB` hex guard (`withHexAlpha`). List view stacks status above the rating badge cleanly in the right column; 2-column Grid view wraps status + rating smoothly inside `gridBottom` without overflowing or clipping titles. Folder cards continue displaying descendant counts.
    - **Adaptive Folder Sorting (`ExplorerScreen.tsx`):** Tracks `sortMode: 'alpha' | 'rating' | 'recent'`, automatically resetting back to `'alpha'` on folder changes. Uses immutable `[...children].sort(...)` inside `useMemo` that always places folders before entries (`A–Z` alphabetical, `Top Rated` rating descending with unrated entries last, `Recent` by `updatedAt` descending). Sort bar hides when `children.length <= 1`, hides `Top Rated` on folder-only views, and highlights active selections with `Colors.tier.core` (`#F5A623`) + `hapticLight()`.
    - **Edit Folder Title & Description (`NodeActionsModal.tsx`, `RenameNodeModal.tsx`, `ExplorerScreen.tsx`):** Labels long-press primary action `"Edit Folder"` on folders (retaining `"Rename"` on entries), adds an optional compact multiline Description field (`88–96px` height, synced every modal open) inside `RenameNodeModal`, preserves `KeyboardAvoidingView`, triggers `hapticSuccess()` on save, and persists `{ title, description: trimmed || null }` cleanly to SQLite.
12. **Android APK Size Optimization & GitHub Actions CI/CD (Step 16 Delivered):**
    - **Unused Native Dependency Pruning:** Audited all `src/` files, configs, and peer/runtime trees; uninstalled verified-unused heavy native packages (`react-native-svg`, `react-native-reanimated`, `react-native-worklets`) while preserving core Expo Router navigation dependencies and confirming clean TypeScript + Android Metro bundle compilation.
    - **Android Build Shrinking (`app.json`, `eas.json`, `expo-build-properties`):** Preserved `android.package` (`com.eranga.secondbrain`) and EAS `projectId` (`99e43910-86a1-4f71-af5d-0934a359ec54`), added `expo-build-properties` Android optimization flags (`buildArchs: ["arm64-v8a"]`, `enableMinifyInReleaseBuilds: true`, `enableShrinkResourcesInReleaseBuilds: true`, `useLegacyPackaging: true`), and configured `eas.json` `preview` profile for internal APK builds (`distribution: "internal"`, `android.buildType: "apk"`).
    - **Node 22 PR Checks & Release APK CI/CD (`.github/workflows/`):** Added `"typecheck": "tsc --noEmit"` to `package.json`, created `.github/workflows/pr-checks.yml` (Node 22, PR concurrency cancellation, `npm ci` + `npm run typecheck`), and created `.github/workflows/eas-release-apk.yml` (Node 22, triggered strictly on `release: types: [published]`, builds preview APK on EAS via `secrets.EXPO_TOKEN`, and uploads `second-brain-<tag>.apk` to the GitHub Release).

13. **Android Dark Edge-to-Edge Bottom Bar & Cosmos Cold-Start Tap Fix (Step 17 / `v1.1.1` Delivered):**
    - **Android 15/16 Edge-to-Edge Obsidian Navigation Bar (`app.json`, `_layout.tsx`, `(tabs)/_layout.tsx`):** Installed `expo-navigation-bar` (`~58.0.4`) and configured `["expo-navigation-bar", { "enforceContrast": false, "style": "light" }]` plus `android.backgroundColor: "#04050A"` in `app.json` (omitting SDK 58-deprecated `edgeToEdgeEnabled` and unsupported `androidNavigationBar` keys so `expo config --type prebuild --json` passes with zero warnings). Rendered declarative `<NavigationBar style="light" />` alongside `<StatusBar style="light" />` in `src/app/_layout.tsx`, and updated `src/app/(tabs)/_layout.tsx` to read `useSafeAreaInsets()` so the `#04050A` tab bar extends seamlessly behind the Android gesture bar (`height: 58 + bottomPadding`, `paddingBottom: Math.max(insets.bottom, 8)`).
    - **Cosmos Cold-Start `"Me"` Tap Fix (`CosmosScreen.tsx`, `cosmosEngineHtml.ts`):** Reset `webViewReadyRef.current = false` on `<WebView onLoadStart>` to guard reloads while keeping the `READY` → `SET_DATA` handshake; normalized canvas dimensions and touch coordinates via `canvas.getBoundingClientRect()`; added `syncCameraMatrices()` on startup, resize, and `applyActiveLevel()` plus initial Stage 0 `baseFitDist` camera snap; and replaced the undersized `68px` hit check and `180ms` double-tap delay on Stage 0 with dynamic `Math.max(meScreenRadius * 1.25, 95)` + `"Me"` label hit-testing and immediate dive transitions for taps (`< 14px`, `< 400ms`).
    - **Inline SemVer Policy (`v1.1.1`):** Bumped `app.json` and `package.json` to `1.1.1` and updated `AGENT_RULES.md` Section 8 so version bumps happen directly inside each feature/fix PR.

14. **Smart Fuzzy Search & Live Duplicate Guard (Step 18 / `v1.2.0` Delivered):**
    - **Pure-TypeScript Fuzzy Engine (`src/utils/fuzzySearch.ts`):** Zero-dependency normalization (`normalizeText`, `compactText`), multi-tier `scoreFuzzyMatch` (exact, normalized/compact prefix, substring, out-of-order multi-token matching, and bounded Levenshtein typo tolerance with length bail-out), and sequel-aware `detectDuplicateKind` checking numeric (`\d+`) and trailing/prefixed Roman numeral (`II`, `III`, `IV`, `Part I`) sequences before `'exact'`/`'similar'` checks.
    - **Weighted Global Search (`repository.ts`, `SearchScreen.tsx`):** Upgraded `searchNodes` to score `depth > 0` candidates across `title` (`1.0x`), parsed `tags` (`0.75x`), `description` (`0.6x`), parsed `metadata` keys/values (`0.55x`), and `notes` (`0.5x`), rank by score descending, and build breadcrumbs in O(N) memory while preserving type/status pills.
    - **Live Sibling Preview & Duplicate Guard (`AddNodeFAB.tsx`, `RenameNodeModal.tsx`, `ExplorerScreen.tsx`):** Displays up to 4 matching siblings under Title (`>= 2` chars) inside `keyboardShouldPersistTaps="handled"` `<ScrollView>` with one-tap navigation, blocks `'exact'` duplicates on Create and Rename with `"Open Existing"`, and guards `'similar'` titles with an amber warning and explicit `"Create Anyway"` confirmation step.

15. **Cosmos-First Tab Order & 360° Star Atlas Observatory (Step 19 / `v1.3.0` Delivered):**
    - **Cosmos-First Bottom Bar (`(tabs)/_layout.tsx`, `index.tsx`, `explorer.tsx`, `useAllNodes.ts`):** Reordered tabs to `Cosmos` (1st, `index.tsx`) → `Explorer` (2nd, `explorer.tsx`) → `Search` (3rd) → `Settings` (4th). Updated every Explorer link across `CosmosScreen`, `SearchScreen`, `SettingsScreen`, and `NodeDetailScreen` to target `/(tabs)/explorer`, ensured `useAllNodes()` bootstraps root `"Me"` via `ensureRootNode()` if the DB is empty on cold launch, and wired `useIsFocused()` in `CosmosScreen` for immediate Stage 0 hydration.
    - **360° Quaternion Observatory Engine (`cosmosEngineHtml.ts`):** Replaced Stage 3+ orbiting lit-sphere planets and rings with an inside-the-dome (`R = 500`) quaternion camera (`skyQuat`) supporting endless 360° spherical swiping with zero gimbal lock and `~0.92` inertial damping. Added a 320-star + 220-point tilted Milky Way background dome, `deriveFranchiseStem()` automatic franchise grouping (`>= 2` entries, `stem.length >= 4`, colon-prefix guard for `Re:Zero`), deterministic Golden-Angle Fibonacci sphere anchors, `3.5°–9°` tangent-plane constellation arcs drawn via `GL_LINES`, rating-driven star magnitude with 4-point diffraction spikes strictly on `9–10★` stars, natural status star temperatures (`in_progress` breathing `#7DD3FC`, `9–10★ completed` `#FDE68A`, `completed` `#E2E8F0`, `planned` `#C4B5FD`, `dropped` `#8B5E66`), mixed child-folder nebula diamond markers, `72°` (`1.0x`) → `18°` (`4.0x`) telescope pinch-zoom with deliberate outward-pinch exit threshold, `1px` concentric WebGL target reticle (`28px` pick radius), and zoom-gated non-overlapping labels (0 labels below `1.55x`, max 6 collision-free labels `>= 1.55x`).
    - **Minimal Observatory HUD (`CosmosScreen.tsx`, `cosmosLayout.ts`, `haptics.ts`):** Added `metadata` forwarding to `CosmosEngineNode`, `hapticSelection()` wrapper, hairline Obsidian Spotlight filter (`All` · `Active` · `Top`) wired to `SET_FILTER`, sleek single-bar bottom Star Inspect strip (`Status · Rating/Progress` + `Open >`) safely offset left of the `+`/`-`/Recenter column, and auto-hiding `"Drag 360° to explore · Pinch to reveal stars"` hint.

---

## 5. Next Immediate Step

**Review & Merge Step 19 (`v1.3.0`) PR (`feat/v1.3.0-star-atlas-cosmos`)**:
- Verify PR Checks pass on GitHub and run manual QA checks across cold launch onto Cosmos Stage 0, the 389-item `Anime` folder, the 12-item `TV Series` folder, 360° quaternion swiping, franchise constellations, zoom-gated labels, Spotlight filters, Star Inspect strip, and Explorer route transitions.
- Merge the PR into `dev` on GitHub, then merge `dev` → `main` and cut Release `v1.3.0` when ready.
