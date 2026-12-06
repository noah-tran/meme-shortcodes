# Product Requirements Document (PRD)

> **Status:** Draft — Awaiting user approval before implementation begins.  
> **License:** MIT  
> **Platform:** Obsidian Desktop & Mobile (`isDesktopOnly: false`, `minAppVersion: "1.7.2"`)

---

## 1. Overview & Vision

This project is a standalone, unbranded, local-first Obsidian community plugin that brings Slack-style custom emoji and meme `:shortcode` insertion to Obsidian. Users maintain their own image library inside their vault (never bundled with the plugin) and insert items inline while typing, through a visual picker modal, or via commands and custom hotkeys.

### Core Principles
- **Local-first & offline-capable:** All meme/emoji assets live inside the user's Obsidian vault. The MVP makes zero network calls.
- **Unbranded & neutral:** No references to Slack, Discord, or other third-party brands in the plugin name, ID, UI, or commands, and no `"Obsidian"` in the plugin ID or command names.
- **Obsidian-native:** Follows official Obsidian plugin guidelines—Vault API over raw adapter calls, no `innerHTML`, sentence case UI, CSS variable theming, zero default hotkeys, and full mobile parity.
- **Fast at scale:** Designed to stay responsive with 1,000+ images using an incrementally updated in-memory index and lazy-loaded thumbnails.

---

## 2. Proposed Plugin Names (3 Neutral Options)

Per the project requirements, the plugin name and ID must be unbranded and must not contain `"Obsidian"` in the plugin ID. Selection is **awaiting user approval**.

| Option | Display Name | Plugin ID | Tagline | Pros | Cons |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1 (Recommended)** | **Meme Shortcodes** | `meme-shortcodes` | Insert custom memes and reaction images using `:shortcodes` and a visual picker. | Highest search discoverability; immediately communicates both the domain (memes) and mechanism (shortcodes). | Slightly narrower if a user only thinks of "stickers" or "emojis", though descriptions clarify both. |
| **2** | **Shortcode Stickers** | `shortcode-stickers` | Insert custom stickers, memes, and emojis inline with `:shortcodes`. | Broad, clean, and covers memes, reaction images, and custom emojis equally well. | Users searching specifically for "meme" may not find it first by title alone. |
| **3** | **Inline Reactions** | `inline-reactions` | Slack-style `:shortcode` reaction and meme picker for your vault. | Neutral and expressive; conveys inline reaction inserts without referencing any brand. | Less literal about `:shortcode` mechanics and local meme library management. |

---

## 3. Target Users & Jobs-to-be-Done

1. **Daily note & journal writers** who want fast, expressive reaction images without breaking typing flow.
2. **Team / personal knowledge base users** migrating habits from chat tools who expect `:doge:` or `:this-is-fine:` autocomplete.
3. **Mobile & desktop vault users** who sync their `_memes/` folder across devices and want consistent rendering, touch-friendly picking, and zero external dependencies.
4. **Power users** who want dedicated hotkeys for their top favorite reactions (`Insert favorite: <shortcode>`) and keyboard-only modal insertion.

---

## 4. MVP Scope (Local-Only)

### 4.1 Library & Storage
- **Library folder:** Configurable vault path, defaulting to `_memes/`.
- **Supported formats:** `png`, `jpg` / `jpeg`, `gif`, `webp`.
- **No bundled assets:** The plugin ships zero meme or emoji image files due to copyright and repo size constraints.
- **Shortcodes:** Derived from the filename (without extension), slugified (`lowercase`, ASCII-normalized, `[a-z0-9-]`).
- **Conflict handling:** Shortcodes must be unique across the library. Deterministic conflict resolution appends `-2`, `-3`, etc., based on sorted vault paths so shortcodes remain stable across restarts.
- **Metadata file:** Aliases, tags, and favorite flags are stored in `<libraryFolder>/_meta.json` (using the Vault API) so metadata travels with the vault folder across devices. Settings and recents live in `.obsidian/plugins/<plugin-id>/data.json`.

### 4.2 Insert Format & Editor Behavior
- **Default format:** Wikilink image embed `![[file.ext|SIZE]]` (using Obsidian link resolution so nested folders in `_memes/` resolve cleanly).
- **Configurable size:** Default size is configurable in settings with quick presets (`32`, `64`, `128`) and custom numeric size support (set `0` to omit `|SIZE`).
- **Standard Markdown option:** Setting to insert standard Markdown image syntax `![shortcode](encoded/vault/path.ext)` (or with optional `|SIZE` alt text for Obsidian-compatible Markdown resizing).
- **Selection replacement:** If text is selected in the editor when inserting (from picker, quick modal, or command), the selection is replaced with the formatted embed.

### 4.3 Inline Popover (`EditorSuggest`)
- **Trigger:** Configurable trigger string (default `:`; users can change to e.g. `;;` to avoid conflicts with other plugins).
- **Trigger rules:**
  - Must start with `<trigger>` followed by **2 or more** non-whitespace query characters.
  - `<trigger>` must be at the **start of a line** or **immediately preceded by whitespace**.
  - **Negative cases (must NOT trigger):**
    - Timestamps like `10:30` or `12:45pm`
    - URLs like `https:` or `https://example.com`
    - Prose labels like `Label: text` or `Note:`
    - Single-character queries (`:a`), bare trigger (`:`), or repeated triggers (`::`)
    - Inside YAML frontmatter, fenced code blocks, or inline code spans
- **Row presentation:** Thumbnail + shortcode + matched alias (if matched via alias).
- **Matching & ranking:** Fuzzy match across `shortcode` and `aliases`; rank **favorites** and **recently used** items first; return up to **10** results.
- **Keyboard & touch interaction:**
  - `↑` / `↓` to navigate, `Enter` or `Tab` to insert, `Esc` to close.
  - Typing a closing trigger (e.g. `:doge:`) inserts immediately when there is an exact match on shortcode or alias.
  - On insert, replace the typed `:query` (or `:query:`) with the configured insert format.
  - **Mobile:** Tapping a suggestion row inserts it cleanly without breaking virtual keyboard focus.

### 4.4 Picker Modal
- Opened via the **Insert meme** command and a **ribbon icon**.
- **Views & filters:** Responsive grid view with live search input and tabs/filters for **All**, **Recent**, and **Favorites**.
- **Actions:** Click/tap to insert at cursor; secondary action (e.g., context button/icon) to open **Manage meme**; header button to open **Add meme**.
- **Scale:** Lazy-loaded thumbnails and windowed/chunked rendering for smooth scrolling with 1,000+ items.

### 4.5 Commands & Hotkeys
All commands use sentence case, omit the plugin name, and **ship with zero default hotkeys** per Obsidian guidelines. Users bind hotkeys in **Settings → Hotkeys**.

1. **`Insert meme`** — Opens the Picker modal and inserts the selected item at the cursor.
2. **`Insert last used meme`** — Immediately inserts the most recently used item with no UI. Shows a helpful Notice if no recent item exists or no Markdown editor is active.
3. **`Insert favorite: <shortcode>`** — Dynamically registers one command per favorited item so each favorite can be bound to its own hotkey. Automatically added and removed via `addCommand` / `removeCommand` when favorites change.
4. **`Insert meme by shortcode`** — Opens a keyboard-only fuzzy-search modal (`FuzzySuggestModal` style: type to filter, `Enter` to insert).
5. **`Add meme from clipboard`** — Reads an image from the system clipboard, saves it to the library folder, and prompts for a shortcode (with graceful fallback to an interactive paste zone inside the Add modal on platforms/mobile WebViews that restrict programmatic clipboard reads).

### 4.6 Add, Manage & Zip Pack Import
- **Add meme:**
  - Drag-and-drop image file(s)
  - Paste image from clipboard
  - File picker (`<input type="file">`)
  - *(Subject to Open Decision #2)* User-triggered URL download into the library folder
- **Manage meme:**
  - Rename shortcode (renames the underlying vault file via `fileManager.renameFile` and updates `_meta.json` key)
  - Add / remove aliases and tags
  - Toggle favorite (immediately syncs dynamic `Insert favorite: <shortcode>` command)
  - Delete item with confirmation modal (uses `fileManager.trashFile` to respect user's Obsidian trash preference)
- **Import pack from `.zip`:**
  - Supports emoji.gg / slackmojis style `.zip` archives (flat or nested folders) using `fflate`.
  - Strips OS metadata (`__MACOSX/`, `.DS_Store`), validates supported image extensions, prevents path traversal, and handles shortcode conflicts cleanly.

### 4.7 Performance Requirements
- In-memory cached index built on workspace layout ready.
- Incremental index updates on `vault` `create`, `delete`, `rename`, and `modify` events.
- Lazy-loaded thumbnails using `vault.getResourcePath(file)` (no base64 bloat in memory).
- Smooth interaction (target <16ms typing/filter response, smooth grid scroll) with **1,000+ items** on both desktop and mobile.

---

## 5. Phase 2 Scope (Out of MVP — Designed in TRD)

Online meme/GIF sources will be added in Phase 2. All online sources are **OFF by default** and enabled individually in Settings:
1. **memegen.link** — Meme templates (no API key required).
2. **Imgflip** (`/get_memes`) — Top meme templates (no API key required).
3. **KLIPY** — GIFs, stickers, and memes (requires user-supplied API key).

> **Explicit Exclusion:** The **Tenor API** must NOT be used; it was shut down on **2026-06-30**.

**Offline guarantee:** Any asset fetched from an online source is downloaded and saved into the local library folder so the vault remains 100% functional offline. When Phase 2 ships, the `README.md` must explicitly disclose all network endpoints and data sent per Obsidian developer policies.

---

## 6. Hard Constraints & Obsidian Compliance

- **Zero bundled meme images** in the repository or release artifacts.
- **MIT License** (`LICENSE` file at repo root).
- **Zero network calls in MVP** (pending resolution of Open Decision #2 regarding URL import).
- **Obsidian Guidelines:**
  - Use `app.vault` and `app.fileManager` APIs rather than `vault.adapter` wherever possible.
  - Zero `innerHTML` / `outerHTML` / unsafe HTML string injection; use Obsidian's `createEl`, `createDiv`, `setText`.
  - Sentence case for all UI headings, settings labels, descriptions, notices, and command names.
  - Theme exclusively via Obsidian CSS variables (`--background-primary`, `--interactive-accent`, `--text-muted`, etc.).
  - `isDesktopOnly: false` in `manifest.json`; verify all features on mobile.
  - Official `obsidian-sample-plugin` TypeScript + `esbuild` build setup; no heavy UI frameworks (no React/Vue/Svelte).

---

## 7. Open Decisions Requiring User Approval

Before any code is written, please confirm or decide the following:

1. **Plugin Name & ID:**
   - Select one of the 3 proposed options in Section 2 (`meme-shortcodes` [Recommended], `shortcode-stickers`, or `inline-reactions`), or provide an alternative name/ID.
2. **MVP "Add from URL" vs. Strict Zero-Network MVP:**
   - There is a direct tension between *"Add meme: ... or a URL that gets downloaded into the library (only runs when user triggers it)"* and *"No network calls in the MVP; README network disclosure when Phase 2 lands."*
   - **Option A (Recommended):** Defer URL download to Phase 2 so the MVP has literally zero network code and requires zero network disclosure.
   - **Option B:** Include user-triggered URL download in the MVP (via Obsidian's `requestUrl`) and add the required network-usage disclosure to the MVP `README.md`.
3. **Metadata Storage Location:**
   - Confirm storing per-item aliases, tags, and favorites in `<libraryFolder>/_meta.json` (synced with the vault folder) while storing plugin settings and recents in `.obsidian/plugins/<id>/data.json`.
