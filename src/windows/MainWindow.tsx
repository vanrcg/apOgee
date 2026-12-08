import { useState } from 'react';
import {
  ChartBar,
  GitBranch,
  MagnifyingGlass,
  Moon,
  Pulse,
  Sun,
} from '@phosphor-icons/react';
import { OrbitalApexGlyph } from '../components/OrbitalApexGlyph';
import { useTheme } from '../hooks/useTheme';

type ViewId = 'dag' | 'inspector' | 'waterfall' | 'tokens';

const NAV_ITEMS: Array<{ id: ViewId; label: string; icon: typeof GitBranch }> = [
  { id: 'dag', label: '// dag', icon: GitBranch },
  { id: 'inspector', label: '// inspector', icon: MagnifyingGlass },
  { id: 'waterfall', label: '// waterfall', icon: Pulse },
  { id: 'tokens', label: '// tokens', icon: ChartBar },
];

export function MainWindow() {
  const { theme, toggleTheme } = useTheme();
  const [activeView, setActiveView] = useState<ViewId>('dag');

  return (
    <div className="flex h-full flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border-grid)] bg-[var(--surface-tile)] px-4">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2 select-none">
            <OrbitalApexGlyph size={20} />
            <span className="font-heading text-sm font-bold tracking-tight">
              // apOgee
            </span>
          </div>

          <nav className="flex items-center gap-1" aria-label="Primary views">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const selected = activeView === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveView(id)}
                  className={`font-mono-data flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs transition-colors ${
                    selected
                      ? 'border border-[var(--border-strong)] bg-[var(--surface-box)] text-[var(--text-primary)]'
                      : 'border border-transparent text-[var(--text-muted)] hover:bg-[var(--surface-box)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon size={14} weight={selected ? 'bold' : 'regular'} />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <div className="font-mono-data flex items-center gap-2 rounded border border-[var(--border-grid)] bg-[var(--surface-box)] px-2.5 py-1 text-[11px] text-[var(--text-muted)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-done)]" />
            <span>watcher: standby</span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="flex h-8 w-8 items-center justify-center rounded border border-[var(--border-grid)] bg-[var(--surface-tile)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-ink)] hover:bg-[var(--surface-box)]"
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </header>

      <main className="bg-dot-grid flex flex-1 items-center justify-center p-8">
        <div className="w-full max-w-lg rounded border border-[var(--border-ink)] bg-[var(--surface-tile)] p-6">
          <div className="flex items-center justify-between border-b border-[var(--border-grid)] pb-3">
            <span className="font-mono-data text-xs font-medium text-[var(--text-primary)]">
              {NAV_ITEMS.find((item) => item.id === activeView)?.label}
            </span>
            <span className="font-mono-data text-[11px] text-[var(--text-muted)]">
              phase-0 scaffold
            </span>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
            No active AGY sessions indexed yet. Phase 1 wires the Rust JSONL watcher across{' '}
            <code className="font-mono-data rounded bg-[var(--surface-box)] px-1.5 py-0.5 text-xs text-[var(--text-primary)]">
              ~/.gemini/*/brain
            </code>{' '}
            into this live telemetry surface.
          </p>
        </div>
      </main>
    </div>
  );
}
