import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow, PhysicalPosition } from '@tauri-apps/api/window';
import { ArrowUpRight } from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';
import { SPRING_BOUNCY, SPRING_SNAPPY } from '../lib/motion';
import { OrbitalApexGlyph } from '../components/OrbitalApexGlyph';
import { StatusDot } from '../components/StatusDot';
import { useHudState } from '../hooks/useHudState';
import { useTheme } from '../hooks/useTheme';

const POS_STORAGE_KEY = 'apogee-hud-pos';

function formatElapsed(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function fmtTok(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export function HudPillWindow() {
  useTheme();
  const hud = useHudState();
  const [expanded, setExpanded] = useState(false);
  const isRunning = hud.status === 'running';

  useEffect(() => {
    const win = getCurrentWindow();
    try {
      const saved = localStorage.getItem(POS_STORAGE_KEY);
      if (saved) {
        const { x, y } = JSON.parse(saved) as { x: number; y: number };
        if (typeof x === 'number' && typeof y === 'number') {
          void win.setPosition(new PhysicalPosition(x, y));
        }
      }
    } catch {
      // ignore invalid saved position
    }

    const unlistenPromise = win.onMoved(({ payload }) => {
      try {
        localStorage.setItem(
          POS_STORAGE_KEY,
          JSON.stringify({ x: payload.x, y: payload.y })
        );
      } catch {
        // ignore storage errors
      }
    });

    return () => {
      void unlistenPromise.then((fn) => fn());
    };
  }, []);

  const handleHover = (next: boolean) => {
    setExpanded(next);
    void invoke('set_hud_expanded', { expanded: next });
  };

  const handleDragStart = () => {
    void getCurrentWindow().startDragging();
  };

  const handleOpenMain = (e: React.MouseEvent) => {
    e.stopPropagation();
    void invoke('open_main_window');
  };

  return (
    <div
      onMouseEnter={() => handleHover(true)}
      onMouseLeave={() => handleHover(false)}
      className="flex h-full w-full items-start justify-center p-1 select-none"
    >
      <motion.div
        layout
        transition={SPRING_BOUNCY}
        onMouseDown={handleDragStart}
        className={`flex w-full cursor-grab flex-col justify-between border bg-[var(--surface-tile)] px-3 text-[var(--text-primary)] shadow-[0_8px_24px_rgba(0,0,0,0.20)] active:cursor-grabbing ${
          expanded ? 'h-[98px] rounded-xl py-2.5' : 'h-8 rounded-full py-0'
        } ${
          hud.hasError ? 'border-[var(--status-failed)]' : 'border-[var(--border-ink)]'
        }`}
      >
        <div className="flex h-8 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <OrbitalApexGlyph size={16} active={isRunning} />
            {hud.status === 'idle' ? (
              <>
                <span className="font-mono-data text-xs font-medium tracking-tight">
                  // apOgee
                </span>
                <span className="font-mono-data text-[11px] text-[var(--text-muted)]">
                  · idle
                </span>
              </>
            ) : (
              <>
                <StatusDot status={hud.status} />
                <span className="font-mono-data truncate text-xs font-medium">
                  {hud.activeTool ?? hud.status}
                </span>
                {hud.subagentCount > 0 && (
                  <span className="font-mono-data shrink-0 text-[11px] text-[var(--text-muted)]">
                    · {hud.subagentCount} sub
                  </span>
                )}
                <span className="font-mono-data shrink-0 text-[11px] text-[var(--text-muted)]">
                  · {formatElapsed(hud.elapsedSecs)}
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={handleOpenMain}
            aria-label="Open apOgee main window"
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-box)] hover:text-[var(--text-primary)]"
          >
            <ArrowUpRight size={13} />
          </button>
        </div>

        <AnimatePresence>
          {expanded && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={SPRING_SNAPPY}
              className="font-mono-data flex items-center justify-between border-t border-[var(--border-grid)] pt-2 text-[10px] text-[var(--text-muted)]"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="truncate text-[var(--text-secondary)]">
                  {hud.activeSessionId
                    ? `${hud.activeSessionId.slice(0, 8)} · ${hud.model ?? 'agent'}`
                    : 'Ctrl+Shift+O to toggle HUD'}
                </div>
                <div>
                  {fmtTok(hud.totalTokens.inputTokens)} in ·{' '}
                  {fmtTok(hud.totalTokens.outputTokens)} out · hook:{' '}
                  {hud.hookConnected ? `ok (${hud.hookEventsCount})` : 'off'}
                </div>
              </div>

              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={handleOpenMain}
                className="shrink-0 rounded border border-[var(--border-strong)] bg-[var(--text-primary)] px-2 py-1 text-[10px] text-[var(--bg-canvas)] hover:opacity-90"
              >
                inspect →
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
