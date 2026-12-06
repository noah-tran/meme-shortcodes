# Testing Guide

> **Status:** Draft — Test suites will be implemented alongside Phase 1–8 after doc approval.

---

## 1. Automated Unit Tests (`vitest`)

### Running Tests
- **macOS / Linux:** `npm test` (and `npm run build` / `npm run typecheck`)
- **Windows PowerShell:** If `npm.ps1` is blocked by execution policy, use `npm.cmd`:
  ```powershell
  npm.cmd test
  npm.cmd run build
  ```

### 1.1 Shortcode Slugify & Conflict Handling (`tests/slugify-conflicts.test.ts`)

| Case | Input | Expected Output |
| :--- | :--- | :--- |
| Basic filename | `"Doge_Wow.png"` | `"doge-wow"` |
| Spaces & punctuation | `"This Is Fine!!.gif"` | `"this-is-fine"` |
| Unicode diacritics | `"Café_Pepe.webp"` | `"cafe-pepe"` |
| Emoji-only / empty stem | `"😂🔥.png"` | `"meme"` |
| Duplicate stem in same folder | `["doge.png", "doge.gif"]` | `"doge"`, `"doge-2"` |
| Duplicate stem across subfolders | `["_memes/a/doge.png", "_memes/b/doge.png"]` | `"doge"`, `"doge-2"` (deterministic by sorted path) |
| Collision with existing `-2` file | `["doge.png", "doge.gif", "doge-2.png"]` | `"doge"`, `"doge-2"` (for `doge-2.png`), `"doge-3"` (for `doge.gif`) or deterministic sorted reservation without collisions |
| Case-insensitive stability | `["Doge.png", "doge.png"]` | Unique, deterministic regardless of FS scan order |

### 1.2 Popover Trigger Rules (`tests/trigger.test.ts`)

| Input (`lineBeforeCursor`) | Trigger | Excluded Context | Expected Result |
| :--- | :--- | :--- | :--- |
| `":do"` | `":"` | `false` | `{ kind: "suggest", query: "do", startCh: 0, endCh: 3 }` |
| `"hello :doge"` | `":"` | `false` | `{ kind: "suggest", query: "doge", startCh: 6, endCh: 11 }` |
| `"\t:cat"` | `":"` | `false` | `{ kind: "suggest", query: "cat", startCh: 1, endCh: 5 }` |
| `":doge:"` | `":"` | `false` | `{ kind: "exact-close", query: "doge", startCh: 0, endCh: 6 }` |
| `"look :doge:"` | `":"` | `false` | `{ kind: "exact-close", query: "doge", startCh: 5, endCh: 11 }` |
| `";;doge"` | `";;"` | `false` | `{ kind: "suggest", query: "doge", startCh: 0, endCh: 6 }` |
| `";;doge;;"` | `";;"` | `false` | `{ kind: "exact-close", query: "doge", startCh: 0, endCh: 8 }` |
| **`"10:30"`** | `":"` | `false` | `null` |
| **`"Meeting at 10:30pm"`** | `":"` | `false` | `null` |
| **`"https:"`** | `":"` | `false` | `null` |
| **`"https://example.com"`** | `":"` | `false` | `null` |
| **`"Label: text"`** | `":"` | `false` | `null` |
| **`"Label:text"`** | `":"` | `false` | `null` |
| `":a"` (1 char) | `":"` | `false` | `null` |
| `":"` or `"::"` | `":"` | `false` | `null` |
| `":doge"` inside code block | `":"` | `true` | `null` |

### 1.3 Incremental Vault Index Updates (`tests/index-updates.test.ts`)
- Initial build skips unsupported extensions (`.md`, `.txt`, `_meta.json`) and files outside `libraryFolder`.
- `onCreate`: adds new image, resolves conflicts, updates index count.
- `onDelete`: removes image, frees shortcode for future items, cleans up `_meta.json`.
- `onRename` (within library): updates path, recalculates shortcode, migrates `_meta.json` record (`aliases`, `tags`, `favorite`).
- `onRename` (moved out of library): removes from index without deleting user file.
- `onRename` (moved into library): adds to index.
- Dynamic favorite command diffing: toggling `favorite` emits exact `addCommand` / `removeCommand` operations; renaming a favorited meme removes old command ID and registers new one.

### 1.4 Zip Pack Import Parsing (`tests/zip-parser.test.ts`)
- Flat `.zip` (`doge.png`, `pepe.gif`) extracts all valid images.
- Nested `emoji.gg` / `slackmojis` folders (`pack/animated/blob.gif`) extracts valid images with sanitized filenames.
- Strips `__MACOSX/...`, `.DS_Store`, `._foo.png`, and non-image files (`README.txt`).
- Rejects path traversal entries (`../evil.png`, `/etc/passwd`).
- Rejects archives exceeding max file count (2,000) or max total size (150 MB).

### 1.5 Fuzzy Search Ranking & Insert Formatting (`tests/search-format.test.ts`)
- Exact shortcode beats prefix, prefix beats substring, substring beats subsequence.
- Favorites and recent items outrank non-favorite/non-recent items within comparable match tiers.
- Alias match returns matched alias metadata for row display; returns max 10 items.
- Wikilink format: `![[doge.png|64]]`, `![[doge.png]]` when size is `0`.
- Markdown format: `![doge|64](_memes/doge%201.png)` / `![doge](_memes/doge%201.png)`.

---

## 2. Manual QA Checklist

### 2.1 Synthetic 1,000-Item Test Vault Setup
> Never use copyrighted memes in test fixtures. Generate 1,000 tiny valid 1x1 or 16x16 PNG files with a local script (e.g., Node buffer PNG generator) inside a temporary test vault's `_memes/` folder before running performance checks.

### 2.2 Desktop & Mobile Environments
- [ ] **Desktop (Windows / macOS / Linux):** Plugin loads cleanly with zero console errors.
- [ ] **Mobile (iOS and/or Android):** Plugin loads cleanly (`isDesktopOnly: false`); no Node built-in errors.
- [ ] **Mobile inline popover:** Typing `:do` opens `EditorSuggest` above/below cursor without being covered by the virtual keyboard; tapping a row inserts the meme and preserves editor focus.
- [ ] **Mobile picker modal:** Grid scrolls smoothly; tap targets are `>= 44px`; Add/Manage modals fit mobile viewport without horizontal overflow.
- [ ] **Mobile clipboard fallback:** Running `Add meme from clipboard` on restricted WebView falls back gracefully to the Add modal Paste zone.

### 2.3 Light & Dark Theme Verification
- [ ] **Default Light theme:** Popover rows, picker cards, active tabs, favorite stars, and buttons have clear contrast.
- [ ] **Default Dark theme:** No hardcoded light backgrounds or unreadable text; uses Obsidian CSS variables.
- [ ] **Community theme spot-check:** Switch to a popular community theme (e.g., Minimal) and verify no broken borders or colors.

### 2.4 1,000-Item Library Performance
- [ ] Initial index build on layout ready completes smoothly without UI freeze.
- [ ] Typing `:a` → `:ab` in inline popover feels instantaneous (`< 16ms` perceived lag).
- [ ] Opening Picker modal renders first batch immediately; scrolling through all 1,000 items lazy-loads thumbnails without jank or memory spike.
- [ ] Adding, renaming, or deleting 1 item updates the index incrementally without full UI stutter.

### 2.5 Every Command & Feature Verification
- [ ] **Inline popover:**
  - [ ] `:do` shows up to 10 results with thumbnail + shortcode + matched alias.
  - [ ] Favorites and recents appear at top.
  - [ ] `↑`/`↓`, `Enter`, `Tab`, `Esc` all work.
  - [ ] Typing `:doge:` inserts immediately on exact match.
  - [ ] `10:30`, `https:`, `https://foo.com`, `Label: text`, `:a` do NOT trigger popover.
  - [ ] Custom trigger (e.g., `;;`) works when changed in Settings.
- [ ] **Picker modal (`Insert meme` command & ribbon icon):**
  - [ ] Search filters across shortcodes, aliases, and tags.
  - [ ] `All`, `Recent`, and `Favorites` tabs filter accurately.
  - [ ] Clicking/tapping replaces active editor selection if text is selected.
- [ ] **`Insert last used meme`:** Inserts most recent item immediately with no UI; shows Notice if none exists.
- [ ] **`Insert favorite: <shortcode>`:**
  - [ ] Toggling favorite ON registers `Insert favorite: <shortcode>` in Command Palette & Settings → Hotkeys.
  - [ ] Toggling favorite OFF removes the command immediately.
  - [ ] Renaming a favorited meme updates the dynamic command.
- [ ] **`Insert meme by shortcode`:** Keyboard-only fuzzy modal; type + `Enter` inserts.
- [ ] **`Add meme from clipboard`:** Saves clipboard image to `_memes/`, prompts for shortcode, updates index.
- [ ] **Add & Manage:**
  - [ ] Drag-and-drop image into Add modal works.
  - [ ] File picker adds image and handles shortcode conflict (`-2`).
  - [ ] Zip pack import (`.zip` with folders + `__MACOSX`) imports valid images cleanly.
  - [ ] Manage modal: rename shortcode renames file + updates `_meta.json`; add/remove aliases works; delete moves file to trash after confirmation.
- [ ] **Settings:**
  - [ ] Changing library folder re-indexes from new folder.
  - [ ] Changing default size (`32` / `64` / `128`) and insert format (`wikilink` / `markdown`) updates newly inserted embeds.

### 2.6 Hotkey Binding Verification
- [ ] Confirm **zero default hotkeys** are shipped by the plugin.
- [ ] Open **Settings → Hotkeys**, filter by plugin commands, bind a custom hotkey to `Insert last used meme` and a dynamic `Insert favorite: <shortcode>` command.
- [ ] Verify both hotkeys trigger insertion in a note and persist across Obsidian reload.

### 2.7 Pre-Submission Obsidian Guidelines Audit
- [ ] Zero `innerHTML` / `outerHTML` in `src/`.
- [ ] Zero `fs` / `path` / `os` / `electron` imports in `src/`.
- [ ] Zero network requests in MVP (unless Option B was approved and disclosed in `README.md`).
- [ ] Zero bundled meme images in repo.
- [ ] All UI text in sentence case; no `"Obsidian"` in plugin ID or command names.
- [ ] All commands and settings documented in `README.md`.
