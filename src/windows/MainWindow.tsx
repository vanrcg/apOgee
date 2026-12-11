import { useCallback, useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import {
  ArrowsInSimple,
  ArrowsOutSimple,
  ChartBar,
  GitBranch,
  MagnifyingGlass,
  Moon,
  Pulse,
  SidebarSimple,
  SlidersHorizontal,
  Sun,
  X,
} from '@phosphor-icons/react';
import { ConfiguratorView } from '../components/configurator/ConfiguratorView';
import { DagCanvas } from '../components/dag/DagCanvas';
import { HookBridgeModal } from '../components/hooks/HookBridgeModal';
import { ForensicInspector } from '../components/inspector/ForensicInspector';
import { OpeningSequence } from '../components/OpeningSequence';
import { OrbitalApexGlyph } from '../components/OrbitalApexGlyph';
import { StatusDot } from '../components/StatusDot';
import { TokenTelemetryView } from '../components/telemetry/TokenTelemetryView';
import { WaterfallView } from '../components/telemetry/WaterfallView';
import { useHudState } from '../hooks/useHudState';
import { useLiveSessions } from '../hooks/useLiveSessions';
import { useTheme } from '../hooks/useTheme';
import type { ConfiguratorState } from '../types/telemetry';

type ViewId = 'dag' | 'inspector' | 'waterfall' | 'tokens' | 'config';

const SIDEBAR_STORAGE_KEY = 'apogee-sidebar';

const NAV_ITEMS: Array<{ id: ViewId; label: string; icon: typeof GitBranch }> = [
  { id: 'dag', label: 'DAG', icon: GitBranch },
  { id: 'inspector', label: 'Inspector', icon: MagnifyingGlass },
  { id: 'waterfall', label: 'Waterfall', icon: Pulse },
  { id: 'tokens', label: 'Tokens', icon: ChartBar },
  { id: 'config', label: 'Config', icon: SlidersHorizontal },
];

export function MainWindow() {
  const { theme, toggleTheme } = useTheme();
  const [activeView, setActiveView] = useState<ViewId>('dag');
  const [showIntro, setShowIntro] = useState(true);
  const [focusedStepIndex, setFocusedStepIndex] = useState<number | null>(null);
  const [hookModalOpen, setHookModalOpen] = useState(false);
  const [configState, setConfigState] = useState<ConfiguratorState | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) !== 'closed';
    } catch {
      return true;
    }
  });

  const { sessions, selectedSession, setSelectedId, closeSession } = useLiveSessions();
  const hud = useHudState();

  useEffect(() => {
    invoke<ConfiguratorState>('get_configurator_state')
      .then(setConfigState)
      .catch(() => {});
  }, []);

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? 'open' : 'closed');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      const win = getCurrentWindow();
      const current = await win.isFullscreen();
      await win.setFullscreen(!current);
      setIsFullscreen(!current);
    } catch {
      // fallback for browser preview
    }
  }, []);

  const handleInspectStep = useCallback((stepIndex: number) => {
    setZenMode(false);
    setFocusedStepIndex(stepIndex);
    setActiveView('inspector');
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F11') {
        e.preventDefault();
        void toggleFullscreen();
        return;
      }

      if (e.key === 'Escape') {
        if (hookModalOpen) {
          setHookModalOpen(false);
        } else if (zenMode) {
          setZenMode(false);
        }
        return;
      }

      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (inInput || e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === '1') {
        setActiveView('dag');
      } else if (e.key === '2') {
        setZenMode(false);
        setActiveView('inspector');
      } else if (e.key === '3') {
        setZenMode(false);
        setActiveView('waterfall');
      } else if (e.key === '4') {
        setZenMode(false);
        setActiveView('tokens');
      } else if (e.key === '5') {
        setZenMode(false);
        setActiveView('config');
      } else if ((e.key === 'f' || e.key === 'F') && activeView === 'dag') {
        e.preventDefault();
        setZenMode((z) => !z);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeView, hookModalOpen, toggleFullscreen, zenMode]);

  const showChrome = !(zenMode && activeView === 'dag');

  return (
    <div className="flex h-full flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {showChrome && (
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border-grid)] bg-[var(--surface-tile)] px-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label="Toggle sessions sidebar"
              title="Toggle sessions sidebar"
              className="flex h-7 w-7 items-center justify-center rounded border border-[var(--border-grid)] bg-[var(--surface-tile)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-ink)] hover:bg-[var(--surface-box)]"
            >
              <SidebarSimple size={14} weight={sidebarOpen ? 'fill' : 'regular'} />
            </button>

            <div className="flex items-center gap-2 select-none">
              <OrbitalApexGlyph
                size={20}
                active={sessions.some((s) => s.status === 'running')}
              />
              <span className="font-heading text-sm font-bold tracking-tight">
                // apOgee
              </span>
            </div>

            <nav className="ml-2 flex items-center gap-1" aria-label="Primary views">
              {NAV_ITEMS.map(({ id, label, icon: Icon }, idx) => {
                const selected = activeView === id;
                return (
                  <button
                    key={id}
                    type="button"
                    title={`${label} (${idx + 1})`}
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

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveView('config')}
              className="font-mono-data flex items-center gap-1.5 rounded border border-[var(--border-grid)] bg-[var(--surface-box)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-ink)]"
              title="Open Antigravity Configurator (5)"
            >
              <span>mode: {configState?.executionMode ?? 'hybrid'}</span>
              {configState?.activeDesignSystem && (
                <span className="text-[var(--text-muted)]">
                  · {configState.activeDesignSystem}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setHookModalOpen(true)}
              className="font-mono-data flex items-center gap-1.5 rounded border border-[var(--border-grid)] bg-[var(--surface-box)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-ink)]"
            >
              <StatusDot status={hud.hookConnected ? 'done' : 'idle'} />
              <span>
                hook: {hud.hookConnected ? `live (${hud.hookEventsCount})` : 'off'}
              </span>
            </button>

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
              onClick={() => void toggleFullscreen()}
              aria-label="Toggle fullscreen (F11)"
              title="Toggle fullscreen (F11)"
              className="flex h-8 w-8 items-center justify-center rounded border border-[var(--border-grid)] bg-[var(--surface-tile)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-ink)] hover:bg-[var(--surface-box)]"
            >
              {isFullscreen ? (
                <ArrowsInSimple size={15} />
              ) : (
                <ArrowsOutSimple size={15} />
              )}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              title="Toggle light/dark theme"
              className="flex h-8 w-8 items-center justify-center rounded border border-[var(--border-grid)] bg-[var(--surface-tile)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-ink)] hover:bg-[var(--surface-box)]"
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </div>
        </header>
      )}

      <div className="flex min-h-0 flex-1">
        {showChrome && sidebarOpen && (
          <aside className="flex w-64 shrink-0 flex-col border-r border-[var(--border-grid)] bg-[var(--surface-tile)]">
            <div className="font-mono-data border-b border-[var(--border-grid)] px-3 py-2 text-[11px] text-[var(--text-muted)]">
              Live Sessions ({sessions.length})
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
                    <div
                      key={session.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setSelectedId(session.id);
                        setFocusedStepIndex(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedId(session.id);
                          setFocusedStepIndex(null);
                        }
                      }}
                      className={`group flex w-full cursor-pointer flex-col gap-1 border-b border-[var(--border-grid)] px-3 py-2.5 text-left transition-colors ${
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
                        <span className="flex items-center gap-1.5 text-[10px] uppercase text-[var(--text-muted)]">
                          <span>{session.surface}</span>
                          <button
                            type="button"
                            aria-label={`Close session ${session.id.slice(0, 8)}`}
                            title="Close session from visualizer"
                            onClick={(e) => {
                              e.stopPropagation();
                              closeSession(session.id);
                            }}
                            className="rounded p-0.5 text-[var(--text-muted)] opacity-60 transition-opacity hover:bg-[var(--surface-tile)] hover:text-[var(--text-primary)] group-hover:opacity-100"
                          >
                            <X size={11} />
                          </button>
                        </span>
                      </div>
                      <div className="font-mono-data flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                        <span className="truncate">
                          {session.activeTool ?? session.status}
                        </span>
                        <span>{session.steps.length} steps</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        )}

        <main className="bg-dot-grid flex min-w-0 flex-1 flex-col overflow-hidden">
          {activeView === 'config' ? (
            <ConfiguratorView
              config={configState}
              onConfigChange={setConfigState}
            />
          ) : !selectedSession ? (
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
              sessions={sessions}
              focusedSessionId={selectedSession.id}
              theme={theme}
              zenMode={zenMode}
              onToggleZen={() => setZenMode((z) => !z)}
              onInspectStep={handleInspectStep}
              onSelectSession={(id) => {
                setSelectedId(id);
                setFocusedStepIndex(null);
              }}
            />
          ) : activeView === 'inspector' ? (
            <ForensicInspector
              session={selectedSession}
              focusedStepIndex={focusedStepIndex}
            />
          ) : activeView === 'waterfall' ? (
            <WaterfallView
              session={selectedSession}
              allSessions={sessions}
              onInspectStep={handleInspectStep}
              onSelectSession={(id) => {
                setSelectedId(id);
                setFocusedStepIndex(null);
              }}
            />
          ) : (
            <TokenTelemetryView
              session={selectedSession}
              allSessions={sessions}
              onInspectStep={handleInspectStep}
            />
          )}
        </main>
      </div>

      <HookBridgeModal
        open={hookModalOpen}
        hud={hud}
        onClose={() => setHookModalOpen(false)}
      />

      {showIntro && <OpeningSequence onComplete={() => setShowIntro(false)} />}
    </div>
  );
}
