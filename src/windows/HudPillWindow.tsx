import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { ArrowUpRight } from '@phosphor-icons/react';
import { OrbitalApexGlyph } from '../components/OrbitalApexGlyph';
import { StatusDot } from '../components/StatusDot';
import { useHudState } from '../hooks/useHudState';
import { useTheme } from '../hooks/useTheme';

function formatElapsed(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function HudPillWindow() {
  useTheme();
  const hud = useHudState();
  const isRunning = hud.status === 'running';

  const handleDragStart = () => {
    void getCurrentWindow().startDragging();
  };

  const handleOpenMain = (e: React.MouseEvent) => {
    e.stopPropagation();
    void invoke('open_main_window');
  };

  return (
    <div className="flex h-full w-full items-center justify-center p-1 select-none">
      <div
        onMouseDown={handleDragStart}
        className={`flex h-8 w-full cursor-grab items-center justify-between rounded-full border bg-[var(--surface-tile)] px-3 text-[var(--text-primary)] shadow-[0_8px_24px_rgba(0,0,0,0.18)] active:cursor-grabbing ${
          hud.hasError ? 'border-[var(--status-failed)]' : 'border-[var(--border-ink)]'
        }`}
      >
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
    </div>
  );
}
