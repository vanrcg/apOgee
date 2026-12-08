<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/hero-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./assets/hero-light.svg" />
  <img alt="// apOgee — Live telemetry & forensic visualizer for AGY agents" src="./assets/hero-dark.svg" width="100%" />
</picture>

<br />

**`// apOgee`** is a native Windows desktop visualizer for Google Antigravity (`agy`) agents. Watch live agent runs unfold across an Obsidian-style physics constellation, inspect diffs and raw tool payloads, profile latency bottlenecks, track token usage, and monitor activity from a floating always-on-top HUD pill.

---

## Quick Start

### 1. Download & Install (Windows 10 / 11 x64)
Grab the latest release from [**Releases (`v1.0.0`)**](https://github.com/vanrcg/apOgee/releases/latest):

- **Recommended (Installer)**: Run `apOgee_1.0.0_x64-setup.exe` — installs per-user with no administrator UAC prompt.
- **Portable**: Download and launch `apOgee.exe` directly from any folder.

### 2. Launch `// apOgee`
- On startup, the Orbital Apex opening sequence plays — click **`Start Observing →`** (or press `Enter` / `Space`) to enter the workspace.
- Both the **Main Window** and the frameless always-on-top **HUD Pill** start automatically.

### 3. Trigger Any AGY Turn
- Run any prompt in **Antigravity CLI (`agy`)**, **Antigravity IDE**, or **Antigravity App**.
- `// apOgee` automatically tails `~/.gemini/{antigravity-cli,antigravity,antigravity-ide}/brain/**/transcript.jsonl` in real time — zero configuration required.

---

## Using Each Module

### DAG (`1`)
- **Multi-Session Constellation**: Every live session appears simultaneously as its own naturally separated Swiss-Mono constellation. Live subagent sessions wire directly to their parent Turn node with dashed animated lines.
- **Hover & Drag**: Hover any dot to reveal its telemetry card (status, duration, tokens, and inline **Expand / Collapse** controls). Drag any node freely to swing connected nodes organically with gravity/spring physics.
- **100+ Turn Sessions**: Sessions exceeding 24 turns automatically group older turns into compact ringed **Batch** nodes (`Turns 1–20`, etc.) while keeping the latest 16 turns live and individual.
- **Physics & Focus**: Open **`forces`** in the toolbar to tune *Gravity*, *Repulsion*, and *Link Distance*, or click **`zen`** (`F`) for 100% full-canvas focus. Double-click any node to jump directly into **Inspector**.

### Inspector (`2`)
- **Virtualized Timeline**: Smoothly browse 500+ steps with instant search and category filters (`all`, `tools`, `errors`, `thinking`).
- **Forensic Detail Tabs**: Inspect `overview`, collapsible `json tree`, `diff` (Unified + Split side-by-side diffs for `edit_file` and `write_file`), and `thinking` blocks.
- **Lazy Full Payloads & Editor Jump**: Click **`load full payload`** on truncated steps to stream the complete record from `transcript_full.jsonl`, or click any file path / **`open`** button to open it directly in VS Code.

### Waterfall (`3`)
- View root and parallel subagent execution spans aligned to wall-clock time.
- Slowest spans (`>= 5s` or P90) are highlighted in the bottleneck strip — click any span to jump straight to that step in **Inspector**.

### Tokens (`4`)
- Track cumulative and per-turn `input`, `cache read`, `output` tokens, cache hit ratio, and estimated USD cost across models and subagents.
- Click **`pricing table — edit`** to customize `USD / 1M` rates per model prefix (saved locally).

### Always-on-Top HUD Pill
- Floats cleanly above IDEs and terminals without stealing focus.
- **Hover** to expand into a live summary card (session ID, model, tokens, hook status, **`inspect →`**).
- **Drag** anywhere on screen — its position is remembered automatically. Press **`Ctrl + Shift + O`** anytime to show or hide it.

### Optional AGY Hook Bridge
- Click the **`hook`** pill in the top bar to enable sub-second `BeforeTool` / `AfterTool` live events over `127.0.0.1:47821`.
- Review the exact `settings.json` diff preview (existing hooks such as `rtk-hook-gemini.sh` are preserved), click **`install hook`**, and verify with **`test ping`**. Click **`uninstall hook`** anytime to revert cleanly.

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `1` / `2` / `3` / `4` | Switch between **DAG**, **Inspector**, **Waterfall**, and **Tokens** |
| `F11` | Toggle native Windows Fullscreen |
| `F` | Toggle **Zen Canvas Mode** inside **DAG** |
| `Esc` | Exit Zen mode, close detail drawer, or close modals |
| `R` | Re-center DAG viewport |
| `/` | Focus tool filter input in **DAG** |
| `Double-click node` | Jump directly into **Inspector** at that step |
| `Ctrl + Shift + O` | Global Windows hotkey to toggle the floating HUD Pill |

---

## System Tray & Autostart

- Closing the main window (`X`) minimizes `// apOgee` to the **Windows System Tray** so the HUD Pill and live watcher keep running in the background.
- Right-click the Orbital Apex tray icon to:
  - **Open Visualizer** (or left-click the tray icon)
  - **Toggle HUD Pill (`Ctrl+Shift+O`)**
  - **Start with Windows** (optional autostart toggle, off by default)
  - **Quit // apOgee** (exits cleanly)

---

## Troubleshooting & FAQ

- **Windows SmartScreen says "Windows protected your PC"**: `apOgee` is an independent unsigned release. Click **More info → Run anyway** (you can verify the file against the SHA-256 checksums published on the [Releases](https://github.com/vanrcg/apOgee/releases) page).
- **Why is the session list empty right after launch?**: `// apOgee` uses zero-DB live-only watching so startup stays instant and idle RAM stays minimal. Send any prompt in `agy` CLI, IDE, or App and the session streams in immediately.
- **Light & Dark Mode**: Follows your Windows OS theme on first launch; click the Sun/Moon icon in the header to toggle both the Main Window and HUD Pill together.

---

## License & Attribution

Licensed under the [Apache License 2.0](./LICENSE) — Copyright 2026 Mark Ivan B. Arciga (`vanrcg`). See [NOTICE](./NOTICE) for required redistribution attribution and trademark terms (`// apOgee` and the Orbital Apex Glyph are reserved under Section 6).

## Project Docs

- [ROADMAP.md](./ROADMAP.md) · [BRAND.md](./BRAND.md)

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/footer-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./assets/footer-light.svg" />
  <img alt="// apOgee footer" src="./assets/footer-dark.svg" width="100%" />
</picture>
