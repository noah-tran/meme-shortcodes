# Application Flow (APP-FLOW)

> **Status:** Draft — Awaiting user approval before implementation begins.

---

## 1. High-Level User Flow

```mermaid
flowchart TD
    User(["User in Obsidian"]) --> Inline["Type :query in Markdown Editor"]
    User --> Ribbon["Click Ribbon Icon"]
    User --> CmdPalette["Run Command / Hotkey"]
    User --> Settings["Open Plugin Settings"]

    Inline -->|"Valid trigger (2+ chars)"| Suggest["Inline EditorSuggest Popover"]
    Inline -->|"Closing trigger (:shortcode:)"| ExactCheck{"Exact match?"}
    ExactCheck -->|"Yes"| InsertEditor["Insert Formatted Meme at Cursor"]
    ExactCheck -->|"No"| Suggest
    Suggest -->|"Enter / Tab / Tap"| InsertEditor

    Ribbon --> Picker["Picker Modal (Grid / Search / Recent / Favorites)"]
    CmdPalette -->|"Insert meme"| Picker
    CmdPalette -->|"Insert meme by shortcode"| QuickModal["Quick Shortcode Fuzzy Modal"]
    CmdPalette -->|"Insert last used meme"| LastUsed{"Recent item exists?"}
    CmdPalette -->|"Insert favorite: shortcode"| InsertEditor
    CmdPalette -->|"Add meme from clipboard"| ClipRead["Save Clipboard Image -> Prompt Shortcode"]

    LastUsed -->|"Yes"| InsertEditor
    LastUsed -->|"No"| NoticeEmpty["Show Notice: No recent meme"]

    Picker -->|"Click / Tap item"| InsertEditor
    Picker -->|"Click Manage"| ManageModal["Manage Meme Modal"]
    Picker -->|"Click Add / Import"| AddModal["Add Meme & Zip Import Modal"]

    ManageModal -->|"Rename / Aliases / Tags / Favorite"| UpdateIndex["Update Vault File / _meta.json / Index"]
    ManageModal -->|"Delete"| ConfirmModal["Delete Confirmation Modal"]
    ConfirmModal -->|"Confirm"| TrashFile["Trash Vault File & Update Index"]

    AddModal -->|"Drop / Paste / File / Zip"| SaveVault["Save Image(s) to Library Folder"]
    ClipRead --> SaveVault
    SaveVault --> UpdateIndex
```

---

## 2. Detailed User Flows

### 2.1 First-Run & Empty Library Onboarding
1. Plugin loads on `app.workspace.onLayoutReady()`.
2. If the configured library folder (default `_memes/`) does not exist yet:
   - Plugin does **not** silently clutter the vault on startup unless needed, or creates `_memes/` on first Add/Import (configurable/automatic on first write).
   - Indexing an absent folder returns an empty library (`0` items).
3. If the user opens the **Picker modal** or **Quick Shortcode modal** while the library is empty:
   - Displays a clean empty state: *"No memes in your library yet."*
   - Primary CTA button: **Add meme** (opens Add Meme modal) and secondary hint showing the configured library folder path (e.g., `_memes/`).
4. Inline `:shortcode` typing with an empty library returns no suggestions (popover stays closed).

---

### 2.2 Inline `:shortcode` Popover (`EditorSuggest`)
1. User types in a Markdown editor (Live Preview or Source Mode).
2. `onTrigger(cursor, editor, file)` inspects text on the current line up to `cursor.ch`:
   - Checks that cursor is not inside YAML frontmatter, a fenced code block, or inline code.
   - Checks that `<trigger>` (default `:`) is preceded by start-of-line or whitespace (`\s`).
   - **Negative cases (popover does NOT open):** `10:30`, `https:`, `https://foo`, `Label: text`, `:a`, `: `, `::`.
3. **Closing-trigger instant insert (Slack-style):**
   - If the user types `<trigger><query><trigger>` (e.g., `:doge:`) where `<query>` has 2+ non-whitespace chars:
   - Check for an exact case-insensitive match on `shortcode` or `aliases`.
   - If an exact match exists, immediately replace `:doge:` with the formatted embed (e.g., `![[doge.png|64]]`), record usage in recents, and close the popover.
   - If no exact match exists, return `null` so normal typing is uninterrupted.
4. **Open popover (`EditorSuggest`):**
   - `getSuggestions` fuzzy-matches `query` against `shortcode` and `aliases`, ranks favorites and recents first, and returns up to **10** items.
   - If 0 items match, popover hides automatically.
5. **Row rendering:**
   - Each row renders: `[Thumbnail (24x24 or 28x28)]` + `:<shortcode>:` + `(matched alias badge if matched via alias)` + `[★ indicator if favorite]`.
6. **Selection & Insertion:**
   - **Desktop:** `↑` / `↓` moves selection; `Enter` or `Tab` inserts; `Esc` closes popover.
   - **Mobile:** Tapping a row fires `selectSuggestion`, replaces `:query` with the formatted embed, and keeps editor focus intact.

---

### 2.3 Picker Modal
- **Entry points:** Ribbon icon (smile/image icon) or command `Insert meme`.
- **Layout:**
  - **Header:** Search input (auto-focused on desktop; optional focus on mobile to avoid unwanted keyboard pop-up if browsing) + **Add meme** button.
  - **Filter tabs:** `All` | `Recent` | `Favorites` (with item counts).
  - **Grid:** Responsive CSS grid (`repeat(auto-fill, minmax(96px, 1fr))` on desktop, `>=88px` cells with `>=44px` tap targets on mobile).
- **States:**
  - **Loading / large library:** Renders first batch immediately and loads remaining chunks/thumbnails lazily via `IntersectionObserver` + `loading="lazy"`.
  - **No search results:** Shows *"No matching memes found."* with a button to clear search.
  - **Hover / long-press / secondary action:** Small gear/pencil icon on each card opens **Manage meme** without triggering insert.
- **Insert action:** Clicking/tapping a card closes the modal, inserts the formatted meme at the active Markdown editor cursor (replacing any active selection), and updates `recentPaths`.
  - *Edge case:* If no Markdown editor is active (e.g., user clicked ribbon icon while viewing Canvas/Graph/Settings), show a Notice: *"Open a Markdown note to insert a meme."* (or offer a "Copy embed to clipboard" fallback).

---

### 2.4 Quick Shortcode Modal (`Insert meme by shortcode`)
- **Entry point:** Command `Insert meme by shortcode`.
- **Behavior:** Uses Obsidian's `FuzzySuggestModal` pattern—keyboard-first, single-line text input, list rows with small thumbnail + `:shortcode:` + aliases.
- **Interaction:** Type query → `↑`/`↓` → `Enter` inserts at cursor (replacing selection) and closes modal.

---

### 2.5 Direct Commands
1. **`Insert last used meme`:**
   - Checks `recentPaths[0]` in settings.
   - Verifies active Markdown editor exists and file still exists in library index.
   - Inserts formatted embed immediately with no modal.
   - If no recent item exists → Notice: *"No recently used meme yet."*
2. **`Insert favorite: <shortcode>`:**
   - Registered dynamically for every item with `favorite: true`.
   - Triggering via Command Palette or custom hotkey inserts that specific meme immediately at the active cursor (replacing selection).

---

### 2.6 Add Meme & Zip Pack Import Modal
- **Entry points:** Command `Add meme from clipboard`, **Add meme** button in Picker modal, or **Add / Import** button in Settings.
- **Tabs / Modes:**
  1. **Drop or pick file:** Drag-and-drop zone + **Choose file** button (`png`, `jpg`, `jpeg`, `gif`, `webp`).
  2. **Paste from clipboard:** Paste listener (`Ctrl+V` / `Cmd+V` or mobile paste button).
     - When triggered via `Add meme from clipboard` command: attempts `navigator.clipboard.read()` first; if an image is found, pre-loads it into the modal with a focused shortcode input so the user just confirms/edits the name and hits `Enter`. If clipboard read is blocked (common on some mobile WebViews) or contains no image, opens the Add modal on the Paste tab with a clear prompt.
  3. **Import `.zip` pack:**
     - Pick a `.zip` file (`emoji.gg` / `slackmojis` style archives).
     - Scans archive with `fflate`, shows count of valid images found and skipped non-image/OS files.
     - User chooses conflict behavior: **Auto-suffix (`-2`, `-3`)** (default) or **Skip duplicates**.
     - Shows progress indicator and final summary Notice (e.g., *"Imported 42 memes (3 skipped)."*).
  4. *(Conditional on Open Decision #2)* **From URL:** Input field + **Download** button (only runs on explicit user click).
- **Shortcode Preview:** As the user types the desired shortcode, show live slugified preview (e.g., `My Cool Meme!` → `my-cool-meme`) and warn if a conflict suffix will be applied (`my-cool-meme-2`).

---

### 2.7 Manage Meme Modal
- **Entry point:** Secondary edit button on any card in the Picker modal.
- **Displays:** Full preview thumbnail, file path, current resolved `:shortcode:`, and file size/format.
- **Editable fields:**
  - **Shortcode (filename):** Text input; live-validates slugification and conflict status. Saving renames the file via `app.fileManager.renameFile` and migrates `_meta.json` and `recentPaths`.
  - **Aliases:** Comma-separated or chip-based list (slugified tokens) for alternative `:triggers`.
  - **Tags:** Optional organizational tags for search filtering.
  - **Favorite toggle:** Immediately updates `_meta.json` and adds/removes the corresponding `Insert favorite: <shortcode>` command.
- **Delete action:** Red **Delete meme** button → opens **Confirm Delete Modal** (*"Move `<filename>` to trash?"*). Confirming calls `app.fileManager.trashFile(file)` and cleans up metadata.

---

### 2.8 Settings Tab
All labels use strict **sentence case**:
- **Library folder:** Text input (default `_memes`). Validates/normalizes path; triggers index rebuild on change.
- **Inline trigger:** Text input (default `:`). Rejects whitespace-only values; warns if empty.
- **Insert format:** Dropdown (`Wikilink (![[file.ext|size]])` | `Markdown (![shortcode](path))`).
- **Default size:** Dropdown/numeric control with presets (`32`, `64`, `128`, `Custom`, `Original (no size)`).
- **Recent items limit:** Numeric input (default `30`, range `5–100`).
- **Hotkeys note:** Read-only setting item with a button/instruction directing users to **Settings → Hotkeys** to bind commands (including `Insert favorite: <shortcode>`).
- **Library actions:** Quick buttons to **Open add meme modal** and **Rebuild index**.
- *(Phase 2 placeholder section, hidden or marked "Coming in Phase 2" until implemented.)*
