import { useEffect, useState } from 'react';
import {
  ChartBar,
  GitBranch,
  MagnifyingGlass,
  Moon,
  Pulse,
  Sun,
} from '@phosphor-icons/react';
import { DagCanvas } from '../components/dag/DagCanvas';
import { LiveStepRow } from '../components/LiveStepRow';
import { OrbitalApexGlyph } from '../components/OrbitalApexGlyph';
import { StatusDot } from '../components/StatusDot';
import { useLiveSessions } from '../hooks/useLiveSessions';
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
  const [focusedStepIndex, setFocusedStepIndex] = useState<number | null>(null);
  const { sessions, selectedSession, setSelectedId } = useLiveSessions();

  const handleInspectStep = (stepIndex: number) => {
    setFocusedStepIndex(stepIndex);
    setActiveView('inspector');
  };

  useEffect(() => {
    if (activeView !== 'inspector' || focusedStepIndex === null) return;
    const el = document.getElementById(`step-row-${focusedStepIndex}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [activeView, focusedStepIndex]);

  return (
    <div className="flex h-full flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border-grid)] bg-[var(--surface-tile)] px-4">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2 select-none">
            <OrbitalApexGlyph
              size={20}
              active={sessions.some((s) => s.status === 'running')}
            />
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
            <StatusDot status={sessions.length > 0 ? 'running' : 'done'} />
            <span>
              {sessions.length > 0
                ? `live: ${sessions.length} session${sessions.length > 1 ? 's' : ''}`
                : 'watcher: live'}
            </span>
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

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-64 shrink-0 flex-col border-r border-[var(--border-grid)] bg-[var(--surface-tile)]">
          <div className="font-mono-data border-b border-[var(--border-grid)] px-3 py-2 text-[11px] text-[var(--text-muted)]">
            // live sessions ({sessions.length})
          </div>
          <div className="flex-1 overflow-y-auto">
            {sessions.length === 0 ? (
              <p className="p-3 text-xs leading-relaxed text-[var(--text-muted)]">
                Listening to{' '}
                <code className="font-mono-data text-[var(--text-secondary)]">
                  ~/.gemini/*/brain
                </code>
                . Trigger any AGY turn to stream live telemetry here.
              </p>
            ) : (
              sessions.map((session) => {
                const isSelected = selectedSession?.id === session.id;
                return (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(session.id);
                      setFocusedStepIndex(null);
                    }}
                    className={`flex w-full flex-col gap-1 border-b border-[var(--border-grid)] px-3 py-2.5 text-left transition-colors ${
                      isSelected
                        ? 'bg-[var(--surface-box)]'
                        : 'hover:bg-[var(--surface-box)]/60'
                    }`}
                  >
                    <div className="font-mono-data flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 font-medium">
                        <StatusDot status={session.status} />
                        {session.id.slice(0, 8)}
                      </span>
                      <span className="text-[10px] uppercase text-[var(--text-muted)]">
                        {session.surface}
                      </span>
                    </div>
                    <div className="font-mono-data flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span className="truncate">
                        {session.activeTool ?? session.status}
                      </span>
                      <span>{session.steps.length} steps</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        <main className="bg-dot-grid flex min-w-0 flex-1 flex-col overflow-hidden">
          {!selectedSession ? (
            <div className="flex flex-1 items-center justify-center p-8">
              <div className="w-full max-w-lg rounded border border-[var(--border-ink)] bg-[var(--surface-tile)] p-6">
                <div className="font-mono-data flex items-center justify-between border-b border-[var(--border-grid)] pb-3 text-xs">
                  <span>{NAV_ITEMS.find((i) => i.id === activeView)?.label}</span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    watcher active
                  </span>
                </div>
                <p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
                  No live AGY activity captured since launch. Send a prompt in{' '}
                  <code className="font-mono-data rounded bg-[var(--surface-box)] px-1.5 py-0.5 text-xs">
                    agy
                  </code>{' '}
                  CLI, IDE, or App to stream turns, tools, and subagent graphs in real time.
                </p>
              </div>
            </div>
          ) : activeView === 'dag' ? (
            <DagCanvas
              session={selectedSession}
              allSessions={sessions}
              onInspectStep={handleInspectStep}
              onSelectSession={(id) => {
                setSelectedId(id);
                setFocusedStepIndex(null);
              }}
            />
          ) : (
            <div className="flex min-h-0 flex-1 flex-col bg-[var(--surface-tile)]/95">
              <div className="font-mono-data flex items-center justify-between border-b border-[var(--border-grid)] px-4 py-2 text-xs">
                <span className="flex items-center gap-2">
                  <StatusDot status={selectedSession.status} />
                  <span>{selectedSession.id}</span>
                  {selectedSession.model && (
                    <span className="text-[var(--text-muted)]">
                      · {selectedSession.model}
                    </span>
                  )}
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  {selectedSession.totalTokens.inputTokens} in ·{' '}
                  {selectedSession.totalTokens.cacheReadTokens} cache ·{' '}
                  {selectedSession.totalTokens.outputTokens} out ·{' '}
                  {selectedSession.subagentEdges.length} sub
                </span>
              </div>
              <div className="flex-1 overflow-y-auto">
                {[...selectedSession.steps].reverse().map((step) => (
                  <div
                    key={`${selectedSession.id}-${step.stepIndex}`}
                    id={`step-row-${step.stepIndex}`}
                    className={
                      focusedStepIndex === step.stepIndex
                        ? 'bg-[var(--surface-box)] ring-1 ring-inset ring-[var(--border-strong)]'
                        : undefined
                    }
                  >
                    <LiveStepRow sessionId={selectedSession.id} step={step} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
