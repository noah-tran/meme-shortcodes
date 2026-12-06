# Technical Requirements Document (TRD)

> **Status:** Draft — Awaiting user approval before implementation begins.  
> **Target Runtime:** Obsidian Desktop & Mobile (`isDesktopOnly: false`, `minAppVersion: "1.7.2"`)  
> **Build Target:** ES2018 CommonJS (`main.js`) via official `obsidian-sample-plugin` `esbuild` pipeline

---

## 1. Architecture & Module Separation

To achieve fast, deterministic unit testing without mocking the Obsidian Electron/Capacitor runtime, the codebase is split into three strict layers:

```mermaid
flowchart LR
    subgraph UI["src/ui/ (Obsidian DOM & Modals)"]
        Suggest["EditorSuggest Popover"]
        Picker["Picker Modal"]
        Quick["Quick Shortcode Modal"]
        Add["Add & Zip Import Modal"]
        Manage["Manage & Confirm Modals"]
        SettingsTab["Settings Tab"]
    end

    subgraph Vault["src/vault/ (Obsidian API Adapters)"]
        Index["LibraryIndex"]
        Meta["MetadataStore (_meta.json)"]
        FileOps["VaultFileOps"]
        FavCmds["FavoriteCommandManager"]
    end

    subgraph Core["src/core/ (Pure TypeScript — Zero Obsidian Imports)"]
        Slug["slugify.ts"]
        Conflicts["conflicts.ts"]
        Trigger["trigger.ts"]
        Search["search.ts"]
        Format["format.ts"]
        Zip["zip-parser.ts"]
    end

    UI --> Vault
    UI --> Core
    Vault --> Core
```

- **`src/core/`**: Pure functions, zero `obsidian` or Node built-in imports. 100% unit-tested with `vitest`.
- **`src/vault/`**: Interacts with `app.vault`, `app.fileManager`, `app.metadataCache`, and `Plugin` command registration.
- **`src/ui/`**: Extends Obsidian `EditorSuggest`, `Modal`, `FuzzySuggestModal`, and `PluginSettingTab`. Uses Obsidian DOM helpers (`createEl`, `createDiv`, `setText`) exclusively—**never `innerHTML`**.

---

## 2. Toolchain, Dependencies & Compatibility

- **Manifest (`manifest.json`):**
  - `minAppVersion: "1.7.2"` — Required because `Plugin.prototype.removeCommand(id)` was introduced in Obsidian **1.7.2**. Using the official API avoids private internal registry hacks.
  - `isDesktopOnly: false` — Full iOS and Android compatibility.
- **Build Setup:**
  - `esbuild.config.mjs`, `tsconfig.json` (`strict: true`, `noImplicitAny: true`), `versions.json`, `styles.css`.
  - Bundle target: `es2018`, format: `cjs`, externals: `obsidian`, `electron`, `@codemirror/*`, `@lezer/*`, `builtin-modules`.
  - **Zero Node built-ins** (`fs`, `path`, `os`, `crypto`, `electron`) in runtime `src/` code so mobile WebViews never fail to load `main.js`.
- **Dependencies:**
  - **Runtime:** `fflate` (pure JS/TS, tiny, zero-dependency zip parser, mobile-safe).
  - **Dev:** `typescript`, `esbuild`, `builtin-modules`, `obsidian`, `vitest`, `@types/node` (for build/test scripts only).
- **Windows PowerShell Note:** On Windows environments where `npm.ps1` is blocked by PowerShell execution policy, run `npm.cmd test` and `npm.cmd run build`.

---

## 3. Proposed Directory Layout

```text
├── docs/
│   ├── PRD.md
│   ├── APP-FLOW.md
│   ├── TRD.md
│   ├── IMPLEMENTATION-PLAN.md
│   └── TESTING-GUIDE.md
├── src/
│   ├── main.ts                      # Plugin lifecycle, ribbon, static commands
│   ├── types.ts                     # Shared TypeScript interfaces
│   ├── settings.ts                  # Default settings & load/save helpers
│   ├── core/
│   │   ├── slugify.ts               # Filename -> slug normalization
│   │   ├── conflicts.ts             # Deterministic unique shortcode resolver
│   │   ├── trigger.ts               # EditorSuggest trigger & closing-colon parser
│   │   ├── search.ts                # Fuzzy matcher & favorite/recent ranker
│   │   ├── format.ts                # Wikilink & Markdown embed formatters
│   │   └── zip-parser.ts            # fflate zip extraction & security validation
│   ├── vault/
│   │   ├── library-index.ts         # Cached index + incremental vault listeners
│   │   ├── metadata-store.ts        # <libraryFolder>/_meta.json Vault API store
│   │   ├── file-ops.ts              # Safe create, rename, trash, folder ensure
│   │   └── favorite-commands.ts     # Dynamic addCommand/removeCommand reconciler
│   └── ui/
│       ├── suggest.ts               # Inline EditorSuggest popover
│       ├── picker-modal.ts          # Grid picker (All / Recent / Favorites)
│       ├── quick-shortcode-modal.ts # Keyboard-only FuzzySuggestModal
│       ├── add-modal.ts             # Drop / Paste / File / Zip import modal
│       ├── manage-modal.ts          # Rename, aliases, tags, favorite, delete
│       ├── confirm-modal.ts         # Reusable delete confirmation modal
│       └── settings-tab.ts          # PluginSettingTab (sentence case)
├── tests/
│   ├── slugify-conflicts.test.ts
│   ├── trigger.test.ts
│   ├── search-format.test.ts
│   ├── index-updates.test.ts
│   └── zip-parser.test.ts
├── AGENTS.md
├── LICENSE                          # AGPL-3.0-or-later
├── manifest.json
├── package.json
├── styles.css
├── tsconfig.json
├── esbuild.config.mjs
├── vitest.config.ts
├── versions.json
└── README.md
```

---

## 4. Data Schemas

### 4.1 `PluginSettings` (`.obsidian/plugins/<id>/data.json`)
```ts
export type InsertFormat = "wikilink" | "markdown";

export interface PluginSettings {
  libraryFolder: string;         // Default: "_memes"
  trigger: string;               // Default: ":"
  defaultSize: number;           // Default: 64 (0 = omit size)
  sizePresets: number[];         // Default: [32, 64, 128]
  insertFormat: InsertFormat;    // Default: "wikilink"
  recentLimit: number;           // Default: 30
  recentPaths: string[];         // MRU relative paths, newest first

  // Phase 2 reserved config (inactive in MVP)
  onlineSources?: {
    memegenEnabled: boolean;     // Default: false
    imgflipEnabled: boolean;     // Default: false
    klipyEnabled: boolean;       // Default: false
    klipyApiKey: string;         // Default: "" (user-supplied)
  };
}
```

### 4.2 `LibraryMetadata` (`<libraryFolder>/_meta.json`)
Stored via `app.vault.read` / `app.vault.create` / `app.vault.modify` (with `normalizePath`). Keys are **relative paths inside `libraryFolder`** (e.g., `"reactions/doge.png"`) so renaming `libraryFolder` in settings does not orphan metadata.

```ts
export interface MemeMetaRecord {
  aliases: string[];
  tags: string[];
  favorite: boolean;
  source?: {
    provider: "local" | "zip" | "url" | "memegen" | "imgflip" | "klipy";
    url?: string;
    attribution?: string;
    fetchedAt?: string;
  };
}

export interface LibraryMetadataFile {
  version: 1;
  items: Record<string, MemeMetaRecord>;
}
```

### 4.3 `MemeEntry` (In-Memory Index Item)
```ts
export interface MemeEntry {
  path: string;          // Full vault path: "_memes/doge.png"
  relativePath: string;  // Relative to libraryFolder: "doge.png"
  filename: string;      // "doge.png"
  ext: "png" | "jpg" | "jpeg" | "gif" | "webp";
  baseSlug: string;      // "doge"
  shortcode: string;     // Unique resolved shortcode: "doge" or "doge-2"
  hasConflict: boolean;  // True if suffix was needed
  aliases: string[];
  tags: string[];
  favorite: boolean;
  lastUsedRank: number;  // Index in recentPaths (-1 if not recent)
  searchTokens: string;  // Precomputed lowercase tokens for fast filtering
}
```

---

## 5. Core Algorithms

### 5.1 Shortcode Slugification (`src/core/slugify.ts`)
1. Strip file extension (`path.replace(/\.[^.]+$/, "")`), taking only the basename.
2. Normalize Unicode with `.normalize("NFKD")` and strip combining diacritics (`[\u0300-\u036f]`).
3. Lowercase (`toLowerCase()`).
4. Replace any non-`[a-z0-9]` sequence with `-`.
5. Collapse multiple `-` and trim leading/trailing `-`.
6. If the result is empty (e.g., filename was `"😀.png"`), fallback to `"meme"`.

### 5.2 Deterministic Conflict Resolution (`src/core/conflicts.ts`)
1. Collect all supported image files in `libraryFolder`.
2. Sort files deterministically by `relativePath.toLowerCase()` (tie-break on exact `relativePath` using UTF-16 code unit comparison).
3. Maintain `used = new Set<string>()` and a pre-pass or sequential reservation:
   - For each file in sorted order:
     - If `!used.has(baseSlug)`, assign `shortcode = baseSlug` and `hasConflict = false`.
     - Otherwise, increment `n = 2, 3, ...` until `${baseSlug}-${n}` is not in `used`; assign `shortcode = "${baseSlug}-${n}"`, `hasConflict = true`.
     - Add assigned `shortcode` to `used`.
4. Result is 100% deterministic across restarts and platforms.

### 5.3 Popover Trigger & Closing-Trigger Parser (`src/core/trigger.ts`)
Inputs: `lineBeforeCursor: string`, `trigger: string`, `inExcludedContext: boolean`.

1. **Guards:**
   - If `inExcludedContext` (YAML frontmatter, fenced code block ```` ``` ```` / `~~~`, or inside inline `` `...` ``), return `null`.
   - If `trigger.trim().length === 0`, return `null`.
2. **Escape trigger** for RegExp (`escapeRegExp(trigger)`).
3. **Closing-trigger exact match check (Slack-style `:doge:`):**
   - Match `(^|\s)(<T>)([^\s]{2,})\2$` where the inner query does **not** contain `<T>`.
   - If matched, return `{ kind: "exact-close", startCh, endCh, query }`.
   - In `EditorSuggest.onTrigger`, if `kind === "exact-close"` and `index.findExact(query)` returns a match:
     - Perform replacement via a non-reentrant `queueMicrotask` guard using `editor.replaceRange(formatted, start, end)` and return `null` so the popover closes cleanly without fighting CodeMirror's input transaction.
4. **Open-popover trigger check:**
   - Match `(^|\s)(<T>)([^\s]{2,})$` where the query does **not** contain `<T>`.
   - Return `{ kind: "suggest", startCh, endCh, query }`.
5. **Verified Negative Cases (must return `null`):**
   - `10:30` → `:` is preceded by `0` (not start-of-line or whitespace).
   - `https:` / `https://example.com` → `:` is preceded by `s`.
   - `Label: text` → `:` is followed by space, and preceded by `l`.
   - `:a` → query length is `1` (< 2).
   - `:` or `::` → query length is `0` or contains trigger.

### 5.4 Fuzzy Search & Ranking (`src/core/search.ts`)
Scoring tiers (higher wins):
1. Exact `shortcode` match (1000)
2. Exact `alias` match (900)
3. `shortcode` starts with query (700)
4. `alias` starts with query (600)
5. `shortcode` substring match (450)
6. `alias` substring match (350)
7. Ordered character subsequence fuzzy match on `shortcode` / `aliases` / `tags` (150 + compactness bonus)

**Modifiers:**
- `+120` if `entry.favorite === true`
- `+max(0, 80 - lastUsedRank * 2)` if `lastUsedRank >= 0`
- Tie-break: shorter `shortcode` first, then alphabetical `shortcode`.
- Popover slices top **10** results.

### 5.5 Insert Formatter (`src/core/format.ts`)
- **Wikilink mode:**
  - `linkTarget` from `app.metadataCache.fileToLinktext(file, activeFilePath)` (or `relativePath` fallback).
  - If `size > 0`: `![[${linkTarget}|${size}]]`; else `![[${linkTarget}]]`.
- **Markdown mode:**
  - `encodedPath = encodeURI(file.path)`.
  - If `size > 0`: `![${shortcode}|${size}](${encodedPath})`; else `![${shortcode}](${encodedPath})`.
- **Selection replacement:**
  - Commands / modals call `editor.replaceSelection(formatted)`.
  - `EditorSuggest` calls `editor.replaceRange(formatted, context.start, context.end)`.

### 5.6 Zip Pack Parser (`src/core/zip-parser.ts`)
- Uses `fflate.unzip` (async) on `Uint8Array` from the selected `.zip` `ArrayBuffer`.
- Security & hygiene filters:
  - Ignore directory entries (`name.endsWith("/")`).
  - Ignore `__MACOSX/` and dotfiles (`.DS_Store`, `._*`).
  - Reject any entry containing `..` path segments or leading `/` (path traversal protection).
  - Keep only supported extensions (`png`, `jpg`, `jpeg`, `gif`, `webp`).
  - Enforce safety caps to protect mobile memory: max **15 MB** per uncompressed image, max **150 MB** total uncompressed payload, max **2,000** files per archive.

---

## 6. Vault Indexing, Caching & 1,000+ Item Performance

1. **Initial Build:** Runs inside `app.workspace.onLayoutReady(...)` by scanning `app.vault.getFiles()` filtered to `normalizePath(libraryFolder) + "/"` and supported extensions. Reads `_meta.json` once.
2. **Incremental Updates:**
   - `vault.on("create", file)` → if inside `libraryFolder` and supported image, insert into index & recompute conflicts only if `baseSlug` collides (or fast O(N) map rebuild, which takes <2ms for 1,000 items).
   - `vault.on("delete", file)` → remove from index, prune `_meta.json` entry if deleted externally.
   - `vault.on("rename", file, oldPath)` → handle moves into, within, and out of `libraryFolder`; migrate `_meta.json` and `recentPaths`.
   - `vault.on("modify", file)` → if `file.path === metaPath` and not caused by our own recent write (self-write nonce/timestamp guard), reload `_meta.json`.
3. **Thumbnail & Grid Performance:**
   - Never read image bytes or base64-encode for thumbnails; use `app.vault.getResourcePath(file)` directly as `<img src>`.
   - Set `loading="lazy"` and `decoding="async"` on `<img>`.
   - Render Picker modal grid in **batches of 60** using `IntersectionObserver` sentinel at the bottom of the scroll container so opening the modal with 1,000+ items renders in <16ms.

---

## 7. Dynamic Favorite Commands Lifecycle

`FavoriteCommandManager` maintains `registered: Map<string, string>` (`relativePath -> commandId`):
- Command ID format: `insert-favorite-${shortcode}` (Obsidian automatically prefixes `<plugin-id>:`).
- Command display name: `Insert favorite: ${shortcode}` (sentence case, no plugin name).
- On index load, favorite toggle, rename, or delete:
  1. Compute desired map of `relativePath -> { commandId, shortcode }` for all `favorite: true` items.
  2. For any ID in `registered` not in desired (or whose shortcode changed): call `plugin.removeCommand(oldCommandId)` (supported since Obsidian `1.7.2`).
  3. For any ID in desired not in `registered`: call `plugin.addCommand({ id, name, editorCallback })`.
- Note: Because Obsidian binds hotkeys to `commandId`, renaming a favorited shortcode changes its `commandId`; document this behavior clearly in the UI/README.

---

## 8. Obsidian Guidelines Compliance Matrix

| Guideline | Implementation |
| :--- | :--- |
| Vault API over adapter | All image & `_meta.json` reads/writes use `app.vault` and `app.fileManager` (`renameFile`, `trashFile`, `createBinary`, `read`, `modify`). |
| No `innerHTML` | All DOM built with `createEl`, `createDiv`, `createSpan`, `setText`. |
| Sentence case UI | All headings, labels, descriptions, commands, and notices use sentence case. |
| CSS variables | `styles.css` uses `--background-primary`, `--background-secondary`, `--background-modifier-hover`, `--interactive-accent`, `--text-normal`, `--text-muted`, `--text-error`, `--radius-m`. |
| No default hotkeys | `hotkeys: []` omitted on all `addCommand` calls. |
| Clean console | No `console.log` spam in production; only `console.error` on unexpected failures. |
| Mobile compatibility | `isDesktopOnly: false`, no Node built-ins, `>=44px` touch targets, virtual keyboard safe popover `max-height`. |
| No bundled copyrighted assets | Zero images shipped in repo or release zip. |

---

## 9. Phase 2 Architecture Design (Design Only — Do Not Build in MVP)

### 9.1 Provider Interface & Registry
```ts
export interface OnlineSearchResult {
  id: string;
  provider: "memegen" | "imgflip" | "klipy";
  title: string;
  previewUrl: string;
  downloadUrl: string;
  suggestedSlug: string;
  attribution?: string;
}

export interface OnlineSourceProvider {
  readonly id: "memegen" | "imgflip" | "klipy";
  readonly displayName: string;
  readonly requiresApiKey: boolean;
  isEnabled(settings: PluginSettings): boolean;
  search(query: string, signal?: AbortSignal): Promise<OnlineSearchResult[]>;
}
```
- **Default state:** Every online source is **OFF by default** (`false`).
- **Offline durability:** Selecting an online result downloads the image via Obsidian's `requestUrl` and saves it directly into `<libraryFolder>/` with `source` metadata recorded in `_meta.json`. Once saved, the item is a normal local file and works offline.
- **Explicit Exclusion:** **Tenor API** is NOT supported and must never be added (shut down 2026-06-30).

### 9.2 Planned Sources
1. **memegen.link** (`https://api.memegen.link/templates/`): No API key. Browse templates; optionally enter top/bottom text to fetch `https://api.memegen.link/images/<template_id>/<top>/<bottom>.png`.
2. **Imgflip** (`https://api.imgflip.com/get_memes`): No API key. Fetches top meme templates; client-side title filter; downloads selected template image to `<libraryFolder>/`.
3. **KLIPY** (`https://api.klipy.com/v2/search`, trending): Requires user-supplied API key in Settings (`klipyApiKey`, never bundled). Must display required KLIPY attribution in the Phase 2 online browser UI.
   - *Pre-implementation ToS check:* Before shipping KLIPY in Phase 2, verify KLIPY's developer terms regarding local vault saving vs. direct URL streaming.

### 9.3 Mandatory Phase 2 README Network Disclosure
When Phase 2 ships, `README.md` must include a dedicated **Network usage** section listing each opt-in service (`api.memegen.link`, `api.imgflip.com`, `api.klipy.com`), what data is sent (search query and user-provided API key for KLIPY), and confirming zero background requests when disabled.
