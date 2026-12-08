<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/hero-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./assets/hero-light.svg" />
  <img alt="// apOgee — Live telemetry & forensic visualizer for AGY agents" src="./assets/hero-dark.svg" width="100%" />
</picture>

<br />

**`// apOgee`** (`tech.vanrcg.apogee`) is a lightweight, native Windows desktop visualizer for Google Antigravity (`agy`) agents. Built with **Tauri v2** (Rust backend + React 19 / TypeScript / Tailwind CSS v4 frontend) on the [`vanrcg.tech`](https://vanrcg.tech) Crisp Swiss-Mono Architectural design system.

---

## Core Modules

| Module | What It Does |
| --- | --- |
| **DAG** | Obsidian-style multi-session constellation with continuous `O(N)` spatial-hash gravity/spring physics, straight center-to-center links, hover telemetry cards, Smart Phase Bucketing for 100+ turn sessions, and live `Forces` tuning popover. |
| **Inspector** | Split-pane forensic console with 60fps virtualized step timeline (`@tanstack/react-virtual`), instant search & category filters, collapsible JSON tree, pure Unified/Split file diff viewer, lazy `transcript_full.jsonl` expansion, and one-click `open in VS Code`. |
| **Waterfall** | Zero-dependency wall-clock latency waterfall with parallel subagent swimlanes, P90 / `>= 5s` bottleneck highlighting, and click-to-inspect step jumps. |
| **Tokens** | Cumulative & per-turn token telemetry (`input`, `cache_read`, `output`, cache hit %), per-model & per-subagent rollups, and an editable `USD / 1M` pricing table persisted locally. |
| **HUD Pill & Tray** | Frameless always-on-top Dynamic-Island pill with hover-expand preview, remembered screen position, `Ctrl+Shift+O` global toggle, close-to-tray persistence, and optional `Start with Windows` tray toggle. |
| **AGY Hook Bridge** | Embedded pure-stdlib Rust localhost receiver (`127.0.0.1:47821`) with a One-Click Hook Setup Wizard showing an exact `~/.gemini/settings.json` diff preview while preserving existing hooks. |

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `1` / `2` / `3` / `4` | Switch between **DAG**, **Inspector**, **Waterfall**, and **Tokens** |
| `F11` | Toggle native Windows Fullscreen |
| `F` | Toggle **Zen Canvas Mode** (100% pure DAG constellation) |
| `Esc` | Exit Zen mode, close detail drawer, or close modals |
| `R` | Re-center DAG viewport |
| `/` | Focus tool filter input in DAG |
| `Double-click node` | Jump directly into **Inspector** at that step |
| `Ctrl + Shift + O` | Global Windows hotkey to show/hide the always-on-top HUD Pill |

---

## Architecture & Data Sources

- **Zero-DB Live-Only Ingestion**: Watches `~/.gemini/{antigravity-cli,antigravity,antigravity-ide}/brain/**/transcript.jsonl` incrementally using byte-offset tracking safe for Windows partial writes.
- **Lazy Forensic Expansion**: Compact `transcript.jsonl` stays in memory; heavy payloads from `transcript_full.jsonl` are read lazily on demand.
- **Optional Hook Bridge**: Click the `hook` status pill in the header to inspect the diff preview and install/uninstall `~/.gemini/hooks/apogee-hook.cmd` non-destructively.

---

## Local Development & Windows Packaging

### Prerequisites
- Node.js + `pnpm`
- Rust toolchain (`rustup`, `cargo`) + Visual Studio 2022 C++ Build Tools (`VCTools` + Windows SDK)

### Commands
```powershell
# Install dependencies
pnpm install

# Run live multi-window Tauri dev app
pnpm tauri dev

# Run frontend + Rust test suites
pnpm test
cargo test --manifest-path src-tauri/Cargo.toml

# Build Windows NSIS installer (apOgee_1.0.0_x64-setup.exe) + standalone apOgee.exe
pnpm tauri build
```

Output installers are written to `src-tauri/target/release/bundle/nsis/`.

---

## Documentation

- [ROADMAP.md](./ROADMAP.md) — Phased v1.0 architecture & verification gates
- [BRAND.md](./BRAND.md) — `// apOgee` Orbital Apex Glyph & `vanrcg.tech` CSS design tokens

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/footer-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./assets/footer-light.svg" />
  <img alt="// apOgee footer" src="./assets/footer-dark.svg" width="100%" />
</picture>
