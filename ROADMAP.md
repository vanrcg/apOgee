# `// apOgee` — Windows App Development Roadmap

**apOgee** (`tech.vanrcg.apogee`, repo: `vanrcg/apOgee`) is a lightweight, native Windows desktop visualizer for Google Antigravity (`agy`) agents. Combines an **Interactive Agent/Subagent DAG**, a **Deep Forensic Transcript Inspector**, and a **Dynamic-Island Always-on-Top HUD Pill** in one Tauri v2 application, built on the `vanrcg.tech` Swiss-Mono Architectural design system (see [BRAND.md](./BRAND.md)).

---

## 1. Locked Design Decisions

| Dimension | Decision |
| --- | --- |
| **Product & Brand** | **apOgee** (`// apOgee`), bundle ID `tech.vanrcg.apogee`, `vanrcg.tech` Swiss-Mono Architectural design system + Surgical Restraint telemetry tokens ([BRAND.md](./BRAND.md)) |
| **Git & Delivery** | `https://github.com/vanrcg/apOgee` — phase feature branches (`feat/phase-N-*`) merged into `main` via PRs linked to phase issues |
| **Core Views** | Interactive Graph/DAG + Always-on-Top HUD Pill + Deep Forensic Inspector |
| **AGY Surfaces & Ingestion** | Hybrid: filesystem watcher on `~/.gemini/*/brain` (`antigravity-cli`, `antigravity`, `antigravity-ide`) + optional AGY Hook bridge (localhost HTTP/WS) for sub-second live events |
| **Tech Stack** | Tauri v2 (Rust backend + React / TypeScript / Vite frontend, `pnpm`) |
| **Ambient Widget** | Minimal always-on-top HUD pill (Dynamic Island style) + system tray icon; shows live state, active tool, subagent count, click-to-expand |
| **Safety & Interaction** | Read-only observer + convenience actions (open edited file in editor, copy payload/trace, one-click hook setup wizard) |
| **Storage & Indexing** | Stateless in-memory cache (scan recent sessions on startup, zero local DB); lazy byte-offset reads of `transcript_full.jsonl` on demand |
| **v1 Must-Haves** | Live DAG + status badges, Forensic Inspector (timeline, raw JSON, file diffs, full-text search), HUD pill + tray, latency waterfall/flamegraph, token & cost telemetry |
| **Post-v1 (v2+)** | Session replay scrubber, trace export (JSON/Markdown/Mermaid), optional persistent index |

---

## 2. System Architecture

```mermaid
flowchart LR
    subgraph AGY["Local AGY Runtime (~/.gemini)"]
        T1["antigravity-cli/brain/**/transcript.jsonl"]
        T2["antigravity & antigravity-ide/brain/**"]
        HK["AGY Lifecycle Hooks (optional)"]
    end

    subgraph Rust["Tauri v2 Rust Backend"]
        FW["notify File Watcher + Tailer"]
        HS["Axum Localhost Hook Receiver (127.0.0.1)"]
        PR["JSONL Parser & Session Normalizer"]
        MC["In-Memory Session & DAG Cache"]
        LR["Lazy Byte-Offset Reader (transcript_full.jsonl)"]
    end

    subgraph UI["React + TypeScript Frontend (Multi-Window)"]
        W1["Main Window: DAG Canvas | Forensic Inspector | Waterfall | Token Telemetry"]
        W2["HUD Pill Window: Always-on-Top Frameless Overlay"]
        TY["Windows System Tray"]
    end

    T1 & T2 --> FW --> PR
    HK --> HS --> PR
    PR --> MC
    MC -->|"Tauri Events (IPC)"| W1 & W2 & TY
    W1 -->|"Invoke: read_full_step"| LR
```

---

## 3. Observed AGY Data Schema (Machine Baseline)

Verified against local `~/.gemini/antigravity-cli/brain/<conversation-id>/.system_generated/logs/transcript.jsonl`:

- **Common envelope**: `step_index`, `source`, `type`, `status`, `created_at`
- **Model / assistant turns**: `model`, `input_tokens`, `cache_read_tokens`, `output_tokens`, `thinking`, `tool_calls`
- **User / tool output turns**: `content` (plus `truncated_fields` pointer when full payload lives in `transcript_full.jsonl`)
- **Subagent linking**: `invoke_subagent` tool calls and `conversationId` references link parent sessions to child `brain/<child-id>` transcripts.
- **Directory discovery targets**:
  - `%USERPROFILE%\.gemini\antigravity-cli\brain\*\.system_generated\logs\transcript.jsonl`
  - `%USERPROFILE%\.gemini\antigravity\brain\*`
  - `%USERPROFILE%\.gemini\antigravity-ide\brain\*`

### Local Toolchain Check (Pre-Flight)

- **Ready**: `node`, `pnpm`, `npm`, `gh`
- **Missing (Phase 0 prerequisite)**: `rustc`, `cargo` (install via `rustup` + Visual Studio C++ Build Tools for Tauri v2 on Windows; WebView2 is built into Windows 11).

---

## 4. Phased Development Roadmap

### Phase 0 — Environment & Tauri v2 Scaffold
**Goal**: Working multi-window Tauri v2 skeleton on Windows with hot reload and CI-ready checks.

- Install Rust toolchain (`rustup`, `cargo`, MSVC linker) and verify `cargo tauri info`.
- Initialize git repo and scaffold Tauri v2 + React + TypeScript + Vite (`pnpm`).
- Configure two Tauri windows in `tauri.conf.json`:
  - `main`: standard resizable window (Graph / Forensic / Telemetry views).
  - `hud`: frameless, transparent, always-on-top, skip-taskbar pill window.
- Wire Windows system tray icon with menu (`Open Visualizer`, `Toggle HUD Pill`, `Quit`).
- **Verification Gate**: `pnpm tauri dev` launches both main window + draggable HUD pill + tray icon; `pnpm typecheck` and `cargo check` pass cleanly.

---

### Phase 1 — Ingestion Engine & In-Memory Session Store (Rust)
**Goal**: Discover, parse, and live-tail AGY sessions across `~/.gemini/*/brain` with zero database overhead.

- Implement directory scanner discovering recent sessions across `antigravity-cli`, `antigravity`, and `antigravity-ide`.
- Build streaming JSONL parser + incremental file tailer (`notify` crate + file-offset tracking so appended lines parse in O(delta)).
- Normalize parsed records into a unified event model:
  - `Session`, `Turn`, `ToolCall`, `SubagentEdge`, `TokenUsage`, `StepTiming`.
- Implement lazy `read_full_step(session_id, step_index)` Tauri command reading only the requested line from `transcript_full.jsonl` when `truncated_fields` is present.
- Emit throttled Tauri IPC delta events (`session:updated`, `step:appended`, `hud:state`) to frontend windows.
- **Verification Gate**: Rust unit tests against fixture `transcript.jsonl` + `transcript_full.jsonl`; live-tail test detects a newly appended JSONL line within `<250ms` and emits normalized IPC event.

---

### Phase 2 — Interactive Agent / Subagent DAG Canvas
**Goal**: Visual real-time node graph of agents, subagents, swarms, and tool invocations.

- Integrate graph canvas (`@xyflow/react` + `dagre` / `elkjs` auto-layout).
- Render hierarchical nodes:
  - **Root Agent** -> **Subagents / Swarm Workers** (linked via `invoke_subagent` / `conversationId`) -> **Tool Call Clusters** (expandable/collapsible per turn).
- Visual status indicators: `running` (pulse), `waiting`, `done`, `failed` (red badge), plus active tool label and elapsed timer.
- Support graph filtering (by status, tool type, subagent) and click-to-focus selection synced with the Forensic Inspector.
- **Verification Gate**: Multi-subagent transcript renders accurate parent->child edges without layout overlap; clicking any node opens its exact step in the inspector.

---

### Phase 3 — Deep Forensic Inspector & Convenience Actions
**Goal**: High-signal debugging view for turns, tool arguments/results, file diffs, and search.

- Build synchronized split-pane inspector:
  - Virtualized step timeline (user prompt, thinking block, tool call, tool result, errors).
  - Collapsible JSON tree viewer for raw tool args/results with on-demand "Load Full Payload" (`transcript_full.jsonl`).
  - Side-by-side / unified file diff viewer for `edit_file` / `write_file` tool calls.
  - Instant in-memory full-text search across active/loaded sessions (filter by tool name, error, file path, keyword).
- Convenience actions (strictly non-destructive to AGY state):
  - Open referenced file in default editor (`code` / VS Code / shell open).
  - Copy raw JSON payload, step summary, or error trace to clipboard.
- **Verification Gate**: Large session (500+ steps) scrolls smoothly (60fps virtualized); `truncated_fields` expands via lazy Rust read; file diff accurately renders `Target` vs `Replacement`.

---

### Phase 4 — Timing Waterfall, Flamegraph & Token/Cost Telemetry
**Goal**: Performance bottleneck analysis and token/cost visibility per turn, model, and subagent.

- Compute step and tool durations from `created_at` deltas (and exact start/end pairs when Hook bridge is active).
- Build interactive **Latency Waterfall / Flamegraph** view highlighting slow tool calls, long thinking steps, and parallel subagent execution overlap.
- Build **Token & Cost Telemetry** panel:
  - Per-turn and cumulative `input_tokens`, `cache_read_tokens`, `output_tokens`, cache hit ratio.
  - Per-model and per-subagent rollup breakdown.
  - Configurable local pricing table (JSON) for estimated USD cost.
- **Verification Gate**: Token totals match sum of raw `transcript.jsonl` fields; waterfall renders parallel subagent spans accurately against root session wall-clock time.

---

### Phase 5 — Always-on-Top HUD Pill & Optional AGY Hook Bridge
**Goal**: Sub-second ambient awareness while working in other apps.

- Polish the frameless `hud` window (Dynamic Island style):
  - Compact idle/active states: active agent badge, current tool/action, active subagent count, error dot, live elapsed counter.
  - Smooth expand-on-hover or click-to-open-main-window directly to the active session.
  - Remember screen position; snap to top/bottom edge; toggle via tray or global hotkey.
- Add optional **AGY Hook Bridge**:
  - Embedded lightweight localhost HTTP server (`127.0.0.1:<port>`) in Rust receiving `PreToolUse` / `PostToolUse` / `Stop` hook events for true millisecond-accurate start/end timings.
  - Built-in **One-Click Hook Setup Wizard** (shows exact diff preview before writing/removing hook entry in `~/.gemini/hooks`, with dry-run & uninstall support).
- **Verification Gate**: HUD stays above fullscreen/maximized IDE windows without stealing focus; hook events merge cleanly with transcript events without duplicate nodes.

---

### Phase 6 — Windows Packaging, Polish & Release (v1.0)
**Goal**: Clean, installable single Windows app.

- Configure Tauri bundler for Windows (`NSIS` `.exe` installer and/or `MSI`), bundle ID `tech.vanrcg.apogee`, Orbital Apex Glyph `.ico` app/tray icons, version metadata, and optional "Start with Windows" toggle (`tauri-plugin-autostart`).
- Run performance & memory audit (target `<60MB` idle RAM, `<1%` idle CPU).
- Write `README.md` with architecture overview, screenshots, and hook setup instructions.
- **Verification Gate**: Clean install on Windows from built `.exe`; app starts, detects active AGY session, shows live HUD pill, DAG, Inspector, Waterfall, and Token Telemetry with zero console errors.

---

## 5. Post-v1 Backlog (v2+)

- **Session Replay Scrubber**: Time-travel playback slider reconstructing DAG state at any historical `step_index`.
- **Trace Export**: Export selected session or subgraph as JSON, Markdown report, or Mermaid diagram.
- **Optional SQLite Index**: Opt-in `%LOCALAPPDATA%` index if cross-month archive search becomes needed.
- **Multi-Workspace / Pipeline Runs**: Dedicated view for `~/.gemini/pipeline-runs` multi-agent runs.

---

## 6. Key Risks & Mitigations

| Risk | Mitigation |
| --- | --- |
| AGY `transcript.jsonl` schema evolves across versions | Defensive serde deserialization (`#[serde(default)]`, capture unknown fields in `extra: Value`); never crash on new event types. |
| Large `transcript_full.jsonl` files causing memory spikes | Never eagerly load `transcript_full.jsonl`; only index compact `transcript.jsonl` in memory and byte-seek full lines on user click. |
| File locking / partial line writes on Windows while AGY appends | Read incrementally up to last `\n`, buffer incomplete trailing bytes until next watcher tick, and open files with shared read access. |
| Duplicate events when both File Watcher and Hook Bridge are active | Correlate by `(conversation_id, step_index / tool_call_id)` and treat Hook events as live ephemeral overlays reconciled by transcript commit. |
