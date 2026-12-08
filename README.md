# Meme Shortcodes

[![GitHub release](https://img.shields.io/github/v/release/noah-tran/meme-shortcodes)](https://github.com/noah-tran/meme-shortcodes/releases/latest)
[![License: GPL-3.0-or-later](https://img.shields.io/badge/License-GPL--3.0--or--later-blue.svg)](LICENSE)
![Platform: Desktop & Mobile](https://img.shields.io/badge/Platform-Desktop%20%26%20Mobile-purple)

An unbranded, local-first Obsidian community plugin for inserting custom memes, stickers, and reaction images using `:shortcodes`, a visual picker, or custom hotkeys—on both Desktop and Mobile (`minAppVersion: 1.7.2`).

## Features

- **Local-first & offline:** All images live inside your Obsidian vault (default `_memes/`). Zero bundled copyrighted images and zero network calls.
- **Inline `:shortcode` popover & size override:** Type `:` followed by 2+ characters to fuzzy-search by shortcode, alias, or tag. Add `|SIZE` (for example `:doge|32:` or `:doge|0:`) to override the width for a single insertion.
- **Instant closing-colon insert:** Type `:doge:` (or `:doge|32:`) and it immediately expands when there is an exact shortcode or alias match.
- **Smart trigger rules:** Ignores timestamps (`10:30`), URLs (`https:`), prose labels (`Label: text`), YAML frontmatter, and code blocks. The trigger string is configurable (e.g., `;;`), and embeds inserted inside Markdown tables automatically escape `\|`.
- **Visual Picker modal:** Responsive grid with live search, quick size selector, **Random** button, subfolder/tag filter chips, and **All**, **Recent**, **Most used**, and **Favorites** tabs, plus lazy-loaded thumbnails designed for 1,000+ items.
- **Offline creator & `.zip` pack import/export:** Add images via drag-and-drop, clipboard paste, file picker, or `.zip` packs (with SHA-256 duplicate-content skipping). Create captioned memes offline with HTML5 Canvas, export filtered `.zip` packs with `_meta.json`, rename shortcodes, edit aliases/tags, toggle favorites, and move items to trash.
- **Dynamic favorite hotkeys:** Favorited memes automatically register `Insert favorite: <shortcode>` commands so you can bind dedicated hotkeys in **Settings → Hotkeys**.

---

## Installation

### Community Plugins (after listing approval)
1. Open **Settings → Community plugins** in Obsidian.
2. Search for **Meme Shortcodes**, then click **Install** and **Enable**.

### Using BRAT (beta / pre-listing)
1. Install the [BRAT](https://github.com/TfTHacker/obsidian42-brat) plugin.
2. Click **Add Beta plugin** and enter `noah-tran/meme-shortcodes`.
3. Enable **Meme Shortcodes** in **Settings → Community plugins**.

### Manual installation
1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest GitHub Release](https://github.com/noah-tran/meme-shortcodes/releases/latest).
2. Create `<YourVault>/.obsidian/plugins/meme-shortcodes/` and copy those three files into it.
3. Reload Obsidian and enable **Meme Shortcodes** in **Settings → Community plugins**.

---

## Quick start

1. Add images (`png`, `jpg`/`jpeg`, `gif`, `webp`) to your library folder (`_memes/` by default), or click the ribbon icon → **Add meme** (supports drag-and-drop, clipboard paste, file picker, and `.zip` packs).
2. In any Markdown note, type `:do` to open the inline popover and press `Enter` or `Tab` (or tap on mobile) to insert—or type `:doge:` to expand immediately on an exact match.
3. Open **Settings → Meme Shortcodes** to customize your library folder, trigger characters, embed format, and default width.

---

## Commands

No default hotkeys are shipped. You can bind your own hotkeys in **Settings → Hotkeys**:

| Command | Description |
| :--- | :--- |
| **Insert meme** | Opens the visual Picker modal and inserts the selected meme at the cursor (replacing any active selection). |
| **Insert last used meme** | Immediately inserts your most recently used meme with no modal. |
| **Insert meme by shortcode** | Opens a keyboard-only fuzzy search modal (type to filter, press `Enter` to insert). |
| **Add meme from clipboard** | Opens the Add meme paste dialog — press `Ctrl+V` / `Cmd+V` (or paste on mobile) to save an image and choose a shortcode. |
| **Insert random meme** | Inserts a random meme from your library at the cursor. |
| **Create captioned meme** | Opens the offline Canvas caption creator to add top/bottom text to any library meme and save as a new PNG. |
| **Export meme pack** | Exports all memes, favorites, a folder, or a tag into a portable `.zip` archive (optionally including `_meta.json`). |
| **Insert favorite: `<shortcode>`** | Dynamically registered for every meme marked as a favorite, allowing per-meme custom hotkeys. |

---

## Settings

| Setting | Default | Description |
| :--- | :--- | :--- |
| **Library folder** | `_memes` | Vault folder containing your `png`, `jpg`/`jpeg`, `gif`, and `webp` files. |
| **Inline trigger** | `:` | Trigger characters for the inline popover (e.g. `:` or `;;`). Must not contain spaces. |
| **Insert format** | `Wikilink` | Choose between Obsidian wikilinks (`![[file.ext\|64]]`) or standard Markdown (`![shortcode\|64](path)`). |
| **Display memes inline with text** | `Off` | Render sized image embeds inline with surrounding text, like custom emoji. |
| **Default size** | `64px` | Default image width in pixels (`32`, `64`, `128`, `Custom`, or `Original (no size)`). |
| **Recent items limit** | `30` | Maximum number of recently used memes remembered (`5–100`). |

---

## Shortcodes, conflicts & metadata

- Shortcodes are generated by slugifying each filename (lowercase, ASCII-normalized, hyphens).
- Duplicate filenames across subfolders are resolved deterministically (`doge`, `doge-2`, `doge-3`).
- Aliases, tags, and favorite flags are stored in `<libraryFolder>/_meta.json` inside your vault so they sync with your library across devices.

---

## Privacy & network usage

This release makes **zero network requests**, collects zero telemetry, and bundles zero copyrighted meme images. All image files and metadata remain local to your Obsidian vault.

---

## Development & testing

```bash
npm install
npm test
npm run build
```

> **Windows PowerShell note:** If `npm.ps1` is blocked by execution policy, use `npm.cmd test` and `npm.cmd run build`.

---

## License

Copyright (c) 2026 [noah-tran](https://github.com/noah-tran)

This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version (`GPL-3.0-or-later`). See [LICENSE](LICENSE) for the full text.
