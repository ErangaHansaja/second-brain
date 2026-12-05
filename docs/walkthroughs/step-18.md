# Walkthrough — Step 18 (`v1.2.0`): Smart Fuzzy Search + Live Duplicate Preview & Guard

> **Branch:** `feat/v1.2.0-fuzzy-search-duplicate-guard`  
> **Base:** `dev` (at `055b833` — Step 17 / `v1.1.1` merged via PR #19)  
> **Status:** Completed & Typechecked (PR Pending)

---

## 1. Overview & Architecture

Step 18 (`v1.2.0`) makes finding existing entries effortless and prevents accidental duplicate items inside folders — all in pure TypeScript with **zero** new npm dependencies (keeping the APK footprint lean) and without touching `src/screens/cosmos/`:

1. **Pure-TypeScript Fuzzy Matching & Duplicate Engine (`src/utils/fuzzySearch.ts`):**
   - `normalizeText(input)`: NFD diacritic stripping, lowercasing, Unicode punctuation-to-space conversion (`/[^\p{L}\p{N}\s]+/gu`), whitespace collapsing, and trimming.
   - `compactText(input)`: Removes all whitespace (`"Re:Zero"` → `"rezero"`, `"Spider-Man"` → `"spiderman"`).
   - `scoreFuzzyMatch(query, target)`: Scores matches across:
     - Exact normalized/compact match (`100`)
     - Prefix match on normalized (`95`), compact (`90`), or word start (`86`)
     - Substring match on normalized (`80`) or compact (`74`)
     - Multi-token in-any-order matching (`58–68`, e.g. `"zero re"`, `"estate developer"`)
     - Light typo tolerance via bounded O(min(m, n)) Levenshtein distance with `Math.abs(a.length - b.length) > maxEdits` fast bail-out (`<= 1` edit for 4–6 chars, `<= 2` edits for 7+ chars) against compact title and target words (`40–62`).
   - `detectDuplicateKind(inputTitle, existingTitle)`:
     - **Sequel / Number Guard:** Extracts numeric tokens (`\d+`) and trailing/prefixed Roman numerals (`II`, `III`, `IV`, `Part I`, etc.). Whenever sequel sequences differ (`"Iron Man"` vs `"Iron Man 2"`, `"Iron Man 2"` vs `"Iron Man 3"`, `"Deadpool"` vs `"Deadpool 2"`, `"Date A Live II"` vs `"Date A Live III"`), immediately returns `null` so sequels never trigger false duplicate warnings while still appearing in live prefix preview.
     - Returns `'exact'` on identical compact normalized text (same sequel sequence).
     - Returns `'similar'` when `minLen >= 4` and bounded Levenshtein distance is `<= 2` (`>= 5` chars) or `<= 1` (`4` chars), catching slips like `"Transformer One"` vs `"Transformers One"`.

2. **Weighted Fuzzy Global Search (`src/db/repository.ts`, `src/screens/search/SearchScreen.tsx`):**
   - Upgraded `searchNodes` to score `depth > 0` nodes across parsed fields: `title` (`1.0x`), individual/joined `tags` (`0.75x`), `description` (`0.6x`), individual `metadata` keys & values (`0.55x`), and `notes` (`0.5x`) — never matching raw JSON blobs.
   - Filters `score > 0`, sorts by score descending (alphabetical tie-breaker), caps at 50 hits, and constructs `BreadcrumbItem[]` in O(N) memory from a single query.
   - Preserves all type (`All`, `Entries`, `Folders`) and status (`Planned`, `In Progress`, `Completed`, `Dropped`) pills with a snappy `150ms` debounce.

3. **Live Sibling Preview & Smart Duplicate Guard (`AddNodeFAB.tsx`, `RenameNodeModal.tsx`, `ExplorerScreen.tsx`):**
   - `ExplorerScreen` passes `existingSiblings` and `onSelectExisting` (`handleNodePress`) into `AddNodeFAB`, and filtered `renameSiblings` into `RenameNodeModal`.
   - In `AddNodeFAB`, typing `>= 2` characters renders up to **4** matching siblings in a compact `"Already in this folder"` Obsidian card with type icon, status pill, and rating pill. The modal `<ScrollView>` uses `keyboardShouldPersistTaps="handled"` so tapping a preview row or `"Open Existing"` navigates directly on the first tap even while the Android keyboard is open.
   - `'exact'` duplicates render an Obsidian danger banner (`"Already exists in this folder: <title>"`) with `"Open Existing"` and disable Create.
   - `'similar'` near-duplicates render an amber warning banner (`"Similar to '<title>' already in this folder"`) with `"Open Existing"` and require an explicit `"Create Anyway"` confirmation step (armed on first Create tap with `hapticWarning()`, reset on any title edit).
   - `RenameNodeModal` blocks exact normalized sibling collisions with an inline error and disabled Save button.

---

## 2. File Changes

### Files Created
- `src/utils/fuzzySearch.ts` — Pure-TypeScript normalization, fuzzy scoring, and sequel-aware duplicate detection.
- `docs/walkthroughs/step-18.md` — This walkthrough report.

### Files Modified
- `src/db/repository.ts` — Weighted fuzzy ranking across parsed fields + O(N) breadcrumb resolution in `searchNodes`.
- `src/screens/search/SearchScreen.tsx` — Tuned `useSearch` debounce to `150ms`.
- `src/components/explorer/AddNodeFAB.tsx` — Live sibling preview (`<= 4` rows), `keyboardShouldPersistTaps="handled"`, exact duplicate block, and amber near-duplicate `"Create Anyway"` override.
- `src/screens/explorer/RenameNodeModal.tsx` — Exact sibling duplicate detection with inline error and disabled Save.
- `src/screens/explorer/ExplorerScreen.tsx` — Wired `existingSiblings` and `onSelectExisting` into `AddNodeFAB` and `RenameNodeModal`.
- `app.json` & `package.json` — Bumped `"version"` from `"1.1.1"` to `"1.2.0"`.
- `PROJECT_STATE.md` — Marked Step 17 (`055b833`) merged and documented Step 18 (`v1.2.0`).

---

## 3. Git Commits in Step 18

| Order | Message | Scope |
|:---:|:---|:---|
| 1 | `feat(search): add shared pure-TypeScript fuzzy matching and duplicate detection utility` | `src/utils/fuzzySearch.ts` |
| 2 | `feat(search): upgrade Global Search to fuzzy matching with weighted relevance ranking` | `src/db/repository.ts`, `src/screens/search/SearchScreen.tsx` |
| 3 | `feat(explorer): add live sibling preview and smart duplicate guard to Create and Rename modals` | `AddNodeFAB.tsx`, `RenameNodeModal.tsx`, `ExplorerScreen.tsx` |
| 4 | `chore(release): bump version to 1.2.0 and add step-18 fuzzy search and duplicate guard docs` | `app.json`, `package.json`, `PROJECT_STATE.md`, `step-18.md` |

---

## 4. Verification & Manual QA Checklist

### Automated Checks
- `npm run typecheck` (`tsc --noEmit`) — passed with **0 errors**.
- Verified `fuzzySearch.ts` test cases directly:
  - `scoreFuzzyMatch("rezero", "Re:Zero kara Hajimeru Isekai Seikatsu")` → `90`
  - `scoreFuzzyMatch("tra", "Transformers (1 & 2)")` → `95`
  - `scoreFuzzyMatch("spiderman", "Spider-Man: Across the Spider-Verse")` → `90`
  - `scoreFuzzyMatch("frieeren", "Sousou no Frieren")` → `48`
  - `scoreFuzzyMatch("zero re", "Re:Zero kara Hajimeru")` → `68`
  - `detectDuplicateKind("transformers one", "Transformers One")` → `'exact'`
  - `detectDuplicateKind("Transformer One", "Transformers One")` → `'similar'`
  - `detectDuplicateKind("Iron Man", "Iron Man 2")` / `("Iron Man 2", "Iron Man 3")` / `("Deadpool", "Deadpool 2")` / `("Date A Live II", "Date A Live III")` → `null`

### Manual QA on Android / Expo Go
1. **Fuzzy Global Search:**
   - Search `"rezero"` → `Re:Zero kara Hajimeru Isekai Seikatsu` ranks at top.
   - Search `"spiderman"` → `Spider-Man` matches cleanly.
   - Search `"frieeren"` → `Frieren` matches with typo tolerance.
   - Verify type (`Entries`, `Folders`) and status pills combine cleanly with fuzzy queries.
2. **Live Sibling Preview & Duplicate Guard (Create Modal):**
   - Inside a folder containing `"Transformers (1 & 2)"` and `"Transformers One"`, tap `+` and type `"tra"` → `"Already in this folder"` preview lists matching items; tapping a row opens it on the first tap while keyboard is open.
   - Type `"transformers one"` → danger banner blocks Create and offers `"Open Existing"`.
   - Type `"Transformer One"` → amber warning offers `"Open Existing"`; first Create tap switches button to `"Create Anyway"` (resets if title is edited).
   - Type `"Iron Man 2"` when `"Iron Man"` or `"Iron Man 3"` exists (or `"Date A Live III"` when `"Date A Live II"` exists) → no duplicate warning shown, Create remains enabled.
3. **Rename Exact Guard:**
   - Long-press an item → Rename → enter an existing sibling's normalized title → inline error shown and Save disabled.
4. **Settings Version:**
   - Open Settings and confirm footer reads `Second Brain · v1.2.0`.
