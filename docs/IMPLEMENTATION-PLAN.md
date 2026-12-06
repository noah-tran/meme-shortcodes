# Implementation Plan

> **Status:** Draft — **STOP after docs.** Do not begin Phase 0 until the user approves the docs and resolves the Open Decisions in `docs/PRD.md`.

---

## Milestones Overview

| Phase | Scope | Key Outputs |
| :--- | :--- | :--- |
| **0** | Project scaffold & build setup | `package.json`, `tsconfig.json`, `esbuild.config.mjs`, `manifest.json`, `versions.json`, `vitest.config.ts`, `LICENSE`, `.gitignore`, `styles.css`, `README.md` |
| **1** | Pure core logic & unit tests | `src/core/*`, `tests/*.test.ts` (slugify, conflicts, trigger, search, format, zip-parser) |
| **2** | Vault index & metadata store | `src/vault/library-index.ts`, `metadata-store.ts`, `file-ops.ts`, `tests/index-updates.test.ts` |
| **3** | Inline popover (`EditorSuggest`) | `src/ui/suggest.ts`, closing-trigger exact insert, mobile touch styles |
| **4** | Commands & dynamic favorites | `src/main.ts`, `src/vault/favorite-commands.ts`, `src/ui/quick-shortcode-modal.ts` |
| **5** | Picker modal & ribbon icon | `src/ui/picker-modal.ts`, lazy/chunked grid, All/Recent/Favorites tabs |
| **6** | Add, Manage, Delete & Zip Import | `src/ui/add-modal.ts`, `manage-modal.ts`, `confirm-modal.ts` (+ conditional URL import) |
| **7** | Settings, theming & docs | `src/ui/settings-tab.ts`, `styles.css` (light/dark + mobile), full `README.md` |
| **8** | QA, 1,000-item benchmark & push | Full `vitest` + `esbuild` pass, manual desktop/mobile QA, commit & push feature branch (no PR) |

---

## Detailed Phase Breakdown

### Phase 0: Project Scaffold
- Initialize `package.json` matching `obsidian-sample-plugin` scripts (`dev`, `build`, `test`, `typecheck`).
- Install `fflate` (runtime) and `typescript`, `esbuild`, `builtin-modules`, `obsidian`, `vitest`, `@types/node` (dev).
- Create `manifest.json` using the user-approved plugin ID/name, `minAppVersion: "1.7.2"`, `isDesktopOnly: false`.
- Create AGPL-3.0-or-later `LICENSE` and `.gitignore` (`node_modules/`, `main.js`, `*.zip`, `.DS_Store`).
- **Exit criteria:** `npm.cmd run build` and `npm.cmd test` execute cleanly with a smoke test.

### Phase 1: Pure Core Logic (`src/core/`)
- Implement `slugify.ts`, `conflicts.ts`, `trigger.ts`, `search.ts`, `format.ts`, and `zip-parser.ts`.
- Write unit tests covering every edge case listed in `docs/TESTING-GUIDE.md`.
- **Exit criteria:** `npm.cmd test` passes 100% of core tests with zero Obsidian imports in `src/core/`.

### Phase 2: Vault Index & Metadata Store (`src/vault/`)
- Implement `metadata-store.ts` (`<libraryFolder>/_meta.json` via Vault API + self-write guard).
- Implement `library-index.ts` (initial scan on `onLayoutReady`, incremental `create`/`delete`/`rename`/`modify` handlers).
- Implement `file-ops.ts` (ensure library folder, safe unique file creation, `fileManager.renameFile`, `fileManager.trashFile`).
- Write `tests/index-updates.test.ts` with a lightweight in-memory mock of Vault events.
- **Exit criteria:** Incremental index updates and metadata preservation pass all unit tests.

### Phase 3: Inline Popover (`src/ui/suggest.ts`)
- Implement `MemeEditorSuggest extends EditorSuggest<MemeEntry>`.
- Wire `trigger.ts` parser including YAML frontmatter / code block / inline code exclusions.
- Implement non-reentrant `queueMicrotask` exact closing-trigger replacement (`:doge:`).
- Render thumbnail (`vault.getResourcePath`), `:shortcode:`, matched alias badge, and favorite star using Obsidian DOM helpers.
- **Exit criteria:** Typing `:do` opens popover, `Enter`/`Tab`/tap inserts, `:doge:` auto-inserts, `10:30` / `https:` / `Label: text` do not trigger.

### Phase 4: Commands, Dynamic Favorites & Quick Modal
- Register static commands (`Insert meme`, `Insert last used meme`, `Insert meme by shortcode`, `Add meme from clipboard`) with **no default hotkeys**.
- Implement `FavoriteCommandManager` using `addCommand` / `removeCommand` (`1.7.2+`) synced to index changes.
- Implement `QuickShortcodeModal` (`FuzzySuggestModal`).
- **Exit criteria:** Favorites dynamically appear/disappear in Command Palette & Settings → Hotkeys.

### Phase 5: Picker Modal & Ribbon Icon
- Add ribbon icon opening `PickerModal`.
- Build responsive grid with search bar, `All` / `Recent` / `Favorites` tabs, chunked `IntersectionObserver` rendering (60 items/batch), and `loading="lazy"` thumbnails.
- Add per-card manage button and empty-state CTA.
- **Exit criteria:** Smooth scrolling and instant search with 1,000+ synthetic items.

### Phase 6: Add, Manage, Delete & Zip Import Modals
- Implement `AddMemeModal`: drag-drop, file picker, clipboard paste zone, `.zip` pack import (`fflate`) with conflict strategy (`auto-suffix` vs `skip`), and live slug/conflict preview. *(Include URL download tab only if Option B is chosen in Open Decision #2.)*
- Implement `ManageMemeModal`: rename shortcode, edit aliases/tags, toggle favorite, delete button.
- Implement `ConfirmDeleteModal` calling `fileManager.trashFile`.
- **Exit criteria:** End-to-end add, rename, alias, favorite, delete, and `.zip` import work without errors.

### Phase 7: Settings Tab, CSS Variables & README
- Implement `MemeSettingsTab` (all labels in sentence case, validation for library folder & trigger, size presets, insert format, recent limit, Hotkeys guidance).
- Finalize `styles.css` using Obsidian CSS variables for light/dark themes and `>=44px` mobile touch targets.
- Write comprehensive `README.md` documenting all commands, settings, and hotkey setup.
- **Exit criteria:** `tsc --noEmit` passes; UI looks clean in both Light and Dark themes on desktop and mobile widths.

### Phase 8: Verification, Benchmark & Push
- Run full `vitest` suite and `npm.cmd run build` (production bundle).
- Execute manual checklist in `docs/TESTING-GUIDE.md` (including 1,000-item synthetic vault).
- Audit against Obsidian Plugin Guidelines (zero `innerHTML`, zero Node built-ins, zero default hotkeys, clean console).
- Commit in logical steps on the feature branch and push to remote (do **not** open a PR).

---

## Logical Commit Plan
1. `chore: scaffold obsidian plugin build and test setup` (Phase 0)
2. `feat(core): implement slugify, conflict resolution, trigger parser, search, format, and zip parser` (Phase 1)
3. `feat(vault): implement cached library index, metadata store, and file ops` (Phase 2)
4. `feat(ui): add inline EditorSuggest popover with closing-trigger insert` (Phase 3)
5. `feat(commands): add static commands, dynamic favorite commands, and quick modal` (Phase 4)
6. `feat(ui): add picker modal with lazy grid, search, recent, and favorites` (Phase 5)
7. `feat(ui): add meme upload, zip pack import, manage, and delete modals` (Phase 6)
8. `feat(settings): add settings tab, theme styles, and complete README` (Phase 7–8)

---

## Risk Register

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| CodeMirror 6 transaction conflict when replacing `:doge:` inside `onTrigger` | High (cursor jump or crash) | Defer replacement via `queueMicrotask` with a re-entrancy guard flag; return `null` from `onTrigger`. |
| Mobile WebView restricts `navigator.clipboard.read()` | Medium | Catch permission error gracefully and open `AddMemeModal` focused on the interactive Paste zone. |
| Large `.zip` pack exhausts mobile WebView memory | Medium | Enforce 15 MB/file, 150 MB total, and 2,000 file caps in `zip-parser.ts`; process writes sequentially. |
| `_meta.json` self-write triggers `vault.on('modify')` loop | Medium | Track `lastSelfWriteAt` / content hash in `MetadataStore` to ignore self-triggered modify events. |
| PowerShell `npm.ps1` execution policy blocks `npm` on Windows | Low | Use `npm.cmd` in scripts/docs. |
