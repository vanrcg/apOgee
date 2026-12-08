# `// apOgee` — Brand Identity & Design System Specification

> Inherits the **Crisp Swiss-Mono Architectural** design system from `vanrcg.tech` (`C:\Users\TUF\Projects\vanPf\src\index.css`), extended with **Surgical Restraint** semantic tokens for real-time AGY agent telemetry.

---

## 1. Core Identity

| Field | Specification |
| --- | --- |
| **Product Name** | apOgee |
| **In-App Wordmark** | `// apOgee` (capital `O` doubles as the Orbital Apex emblem) |
| **Tagline** | Live telemetry & forensic visualizer for AGY agents |
| **Windows Bundle ID** | `tech.vanrcg.apogee` |
| **Executable / Process** | `apOgee.exe` |
| **Repository** | `https://github.com/vanrcg/apOgee` |
| **Ecosystem / Author** | `// vanrcg` (`vanrcg.tech`) |
| **Primary Metaphor** | Precision orbital telemetry & architectural blueprint inspection |

---

## 2. Visual Philosophy

1. **Swiss-Mono Architectural Base**: Crisp `1px` hairline borders, flat layered surfaces, high-contrast ink/paper polarity, and a subtle dot-grid canvas (`--dot-base` / `--dot-active`) that naturally anchors the Interactive DAG.
2. **Surgical Restraint (95/5 Rule)**: 95% of the interface stays strictly monochrome (Slate Light / Obsidian Zinc Dark). Chromatic hues appear **only** on:
   - `6px` status indicator dots (`running`, `waiting`, `done`, `failed`)
   - Critical error borders/badges
   - Unified/split file diff `+/-` gutters and highlights
3. **OS-Adaptive Theme**: Follows Windows OS Light/Dark preference on first launch, with a manual Light (`#F8FAFC`) / Dark (`#09090B`) toggle persisted in `localStorage` (`apogee-theme`).
4. **Zero Visual Noise**: No decorative gradients, neon glows, or glassmorphic clutter. Motion is purposeful and snappy (`cubic-bezier(0.16, 1, 0.3, 1)`), respecting `prefers-reduced-motion`.

---

## 3. Design Tokens (Inherited from `vanrcg.tech` + Telemetry Extensions)

### 3.1 Typography & Iconography
- **Headings**: `'Plus Jakarta Sans', 'Geist', -apple-system, BlinkMacSystemFont, sans-serif`
- **UI Sans**: `'Geist', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`
- **Telemetry / Code / Timestamps**: `'JetBrains Mono', ui-monospace, SFMono-Regular, Consolas, monospace` with `font-variant-numeric: tabular-nums` (`.font-mono-data`)
- **Icons**: `@phosphor-icons/react` (`regular` weight `1.5px` stroke for UI chrome, `fill` for active indicators)

### 3.2 Base Surfaces, Text & Hairlines (`vanrcg.tech` exact match)

| Token | Light Mode (`:root`) | Dark Mode (`[data-theme="dark"]`) | Usage |
| --- | --- | --- | --- |
| `--bg-canvas` | `#F8FAFC` | `#09090B` | App shell & DAG canvas background |
| `--surface-tile` | `#FFFFFF` | `#111113` | Cards, DAG nodes, inspector panes, HUD pill |
| `--surface-box` | `#F1F5F9` | `#18181B` | Secondary controls, code blocks, pills |
| `--surface-box-hover` | `#E2E8F0` | `#27272A` | Interactive row/button hover |
| `--text-primary` | `#0F172A` | `#FAFAFA` | Primary labels, active tool names |
| `--text-secondary` | `#334155` | `#D4D4D8` | Secondary metadata, body text |
| `--text-muted` | `#64748B` | `#A1A1AA` | Timestamps, token counts, step indices |
| `--border-grid` | `#E2E8F0` | `#27272A` | Hairline dividers, inactive DAG edges |
| `--border-ink` | `#CBD5E1` | `#3F3F46` | Elevated borders, focused node outline |
| `--border-strong` | `#0F172A` | `#FAFAFA` | Selected node border, active tab rule |
| `--dot-base` | `rgba(15, 23, 42, 0.14)` | `rgba(250, 250, 250, 0.11)` | DAG dot-grid background |
| `--dot-active` | `rgba(15, 23, 42, 0.62)` | `rgba(250, 250, 250, 0.65)` | Active/focused dot accent |

### 3.3 Telemetry Semantic Extensions (Surgical Restraint)

| Token | Light Mode | Dark Mode | Usage |
| --- | --- | --- | --- |
| `--status-running` | `#0F172A` | `#FAFAFA` | High-contrast ink/white pulsing dot + active edge |
| `--status-done` | `#059669` | `#34D399` | `6px` completed dot |
| `--status-waiting` | `#D97706` | `#FBBF24` | `6px` waiting/blocked dot |
| `--status-failed` | `#DC2626` | `#F87171` | `6px` failed dot + `1px` error node border |
| `--diff-add-bg` | `rgba(5, 150, 105, 0.08)` | `rgba(52, 211, 153, 0.10)` | Added line background in diff viewer |
| `--diff-add-ink` | `#047857` | `#6EE7B7` | Added line `+` marker |
| `--diff-del-bg` | `rgba(220, 38, 38, 0.08)` | `rgba(248, 113, 113, 0.10)` | Removed line background in diff viewer |
| `--diff-del-ink` | `#B91C1C` | `#FCA5A5` | Removed line `-` marker |

### 3.4 Motion Tokens
- `--ease-blueprint: cubic-bezier(0.16, 1, 0.3, 1)` — panel reveals, HUD pill expand/collapse
- `--ease-snappy: cubic-bezier(0.16, 1, 0.3, 1)` — node focus, card swaps, button nudges
- `--ease-editorial: cubic-bezier(0.22, 1, 0.36, 1)` — hairline draws, sheen sweeps

---

## 4. Logo & Icon System — Orbital Apex Glyph

### Geometry
- **Concept**: A minimal tilted hairline elliptical orbit (`-28°` tilt, `1.5px` stroke) with a single solid circular node anchored at its highest point — the **apogee**. In the wordmark `// apOgee`, the capital `O` doubles as this Orbital Apex emblem.
- **Color**: Monochrome `currentColor` (`#0F172A` on light, `#FAFAFA` on dark).
- **App Icon (`256x256` / `.ico`)**: Obsidian Zinc `#09090B` rounded-square tile with `1px` `#27272A` hairline border and crisp `#FAFAFA` Orbital Apex Glyph centered at `60%` canvas width.
- **Windows System Tray (`16x16` / `32x32`)**: Pixel-aligned simplified glyph (`2px` orbit arc + `4px` apex dot). Switches to a subtle error badge dot only if an active session fails.
- **Live Indicator**: Inside the HUD pill, the apex node pulses softly (`opacity 1 -> 0.35 -> 1`, `1.8s`) while an agent turn is actively executing.

---

## 5. Dynamic-Island HUD Pill Spec

- **Window Properties**: Frameless, transparent, always-on-top, non-focus-stealing, snap-to-edge (default top-center).
- **Surface**: `--surface-tile` with `1px solid var(--border-ink)` hairline border and crisp `9999px` pill radius; subtle `0 8px 24px rgba(0,0,0,0.16)` shadow for separation over IDEs/terminals.
- **Compact Idle State** (`~160px × 32px`): `[Orbital Glyph] // apOgee · idle`
- **Compact Active State** (`~280px × 34px`): `[Pulsing Dot] <tool_name> · <subagent_count> sub · 00:14` (tabular mono)
- **Hover / Expanded Preview** (`~340px × 96px`): Adds active session title, current model/token counter, and single-click `Inspect ->` button opening the main window focused on the live step.

---

## 6. Voice & Micro-Copy Guidelines

- **Style**: Terse, technical, engineering-first (matches `// vanrcg` and `Headless Core`).
- **Headers**: Use `// ` prefix for top-level views (`// dag`, `// inspector`, `// waterfall`, `// tokens`).
- **Labels**: Lowercase or crisp title-case mono tags (`running`, `waiting`, `done`, `failed`, `14.2k in · 82% cache`).
- **Empty States**: Actionable, zero fluff (e.g., `No active AGY sessions detected in ~/.gemini/*/brain. Start an agy run or configure the Hook Bridge.`).
