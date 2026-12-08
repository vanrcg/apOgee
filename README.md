# `// apOgee`

> Live telemetry & forensic visualizer for Google Antigravity (`agy`) agents on Windows.

Built with **Tauri v2** (Rust backend + React / TypeScript / Vite frontend) using the `vanrcg.tech` Crisp Swiss-Mono Architectural design system.

## Core Capabilities (v1)

- **Interactive Agent / Subagent DAG**: Live node-link graph of root agents, subagents, swarms, and tool invocations with real-time status badges.
- **Deep Forensic Inspector**: Virtualized step timeline, raw JSON payload tree, lazy `transcript_full.jsonl` expansion, file diff viewer, and full-text search.
- **Dynamic-Island HUD Pill + Tray**: Frameless, always-on-top ambient status pill with live tool activity, subagent count, and click-to-inspect.
- **Latency Waterfall & Token Telemetry**: Turn/tool latency flamegraph and per-turn / per-model / per-subagent token & cache breakdown.
- **Hybrid Ingestion**: Zero-DB in-memory session cache powered by a Rust `~/.gemini/*/brain` JSONL tailer + optional localhost AGY Hook bridge.

## Project Documentation

- [ROADMAP.md](./ROADMAP.md) — Phased development plan (Phases 0–6 + v2+ backlog), architecture, and verification gates.
- [BRAND.md](./BRAND.md) — Brand identity (`// apOgee`), Orbital Apex Glyph spec, and `vanrcg.tech` CSS design tokens.

## Workflow

- Each roadmap phase is tracked as a GitHub Issue on [`vanrcg/apOgee`](https://github.com/vanrcg/apOgee).
- Work happens on phase feature branches (`feat/phase-<n>-<slug>`) merged into `main` via PRs.
