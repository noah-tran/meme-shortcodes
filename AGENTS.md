# AGENTS.md — AI Coding Agent Instructions

## 1. Project Overview
Standalone, unbranded, local-first, AGPL-3.0-or-later licensed Obsidian community plugin for Slack-style `:shortcode` meme and custom emoji insertion on Desktop and Mobile (`isDesktopOnly: false`, `minAppVersion: "1.7.2"`).

## 2. Lifecycle Gate (Docs-First)
- **Read these docs before making changes:**
  - [PRD](docs/PRD.md) — Scope, 3 proposed plugin names, Phase 2 scope, and **Open Decisions**.
  - [APP-FLOW](docs/APP-FLOW.md) — User flows, UI states, keyboard/mobile interactions.
  - [TRD](docs/TRD.md) — Architecture, schemas, algorithms, Obsidian compliance, Phase 2 design.
  - [IMPLEMENTATION-PLAN](docs/IMPLEMENTATION-PLAN.md) — Phased build order and commit plan.
  - [TESTING-GUIDE](docs/TESTING-GUIDE.md) — Unit test specs and manual QA checklist.
- **Do not write application code** until the user has approved the docs and resolved the Open Decisions in `docs/PRD.md`.

## 3. Hard Constraints
1. **Zero bundled meme images:** Never commit `.png`, `.jpg`, `.gif`, or `.webp` meme assets to the repository.
2. **AGPL-3.0-or-later License:** Keep the project licensed under GNU AGPL v3.0 or later (`AGPL-3.0-or-later`).
3. **No network calls in MVP** (unless Open Decision #2 Option B is explicitly approved by the user, in which case `README.md` must disclose network usage).
4. **No Tenor API:** Never implement Tenor (shut down 2026-06-30). Phase 2 online sources (memegen.link, Imgflip, KLIPY) are design-only for now.
5. **Obsidian Plugin Guidelines:**
   - Use `app.vault` and `app.fileManager` APIs rather than `vault.adapter` wherever possible.
   - **Never** use `innerHTML` / `outerHTML` / `insertAdjacentHTML`; use `createEl`, `createDiv`, `createSpan`, `setText`.
   - Use **sentence case** in all UI labels, headings, descriptions, notices, and command names.
   - Theme exclusively via Obsidian CSS variables (`--background-primary`, `--interactive-accent`, etc.).
   - Ship **zero default hotkeys**; register dynamic favorite commands via `addCommand` / `removeCommand` (`minAppVersion: "1.7.2"`).
   - `isDesktopOnly: false` — zero Node built-ins (`fs`, `path`, `os`, `electron`) in `src/`.
   - Keep console output clean (no `console.log` noise in production).

## 4. Architecture & Testing Rules
- Keep pure domain logic in `src/core/` with **zero `obsidian` imports** so `vitest` runs fast in Node without mocking Obsidian.
- Keep Vault API and DOM code in `src/vault/` and `src/ui/`.
- Use `fflate` for `.zip` pack parsing (lightweight, mobile-safe, no Node streams).

## 5. Shell & Toolchain Notes (Windows)
- On Windows PowerShell 5.1, use `;` instead of `&&` for command chaining.
- If PowerShell execution policy blocks `npm.ps1`, run `npm.cmd test` and `npm.cmd run build`.

## 6. Git Workflow
- Work on a feature branch (e.g., `feat/docs-and-mvp`).
- Commit in logical steps with clear commit messages.
- Push the feature branch when done (if a remote is configured), and **do NOT open a Pull Request**.
