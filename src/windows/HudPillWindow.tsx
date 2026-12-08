import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { ArrowUpRight } from '@phosphor-icons/react';
import { OrbitalApexGlyph } from '../components/OrbitalApexGlyph';
import { useTheme } from '../hooks/useTheme';

export function HudPillWindow() {
  useTheme();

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
        className="flex h-8 w-full cursor-grab items-center justify-between rounded-full border border-[var(--border-ink)] bg-[var(--surface-tile)] px-3 text-[var(--text-primary)] shadow-[0_8px_24px_rgba(0,0,0,0.18)] active:cursor-grabbing"
      >
        <div className="flex items-center gap-2">
          <OrbitalApexGlyph size={16} />
          <span className="font-mono-data text-xs font-medium tracking-tight">
            // apOgee
          </span>
          <span className="font-mono-data text-[11px] text-[var(--text-muted)]">
            · idle
          </span>
        </div>

        <button
          type="button"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={handleOpenMain}
          aria-label="Open apOgee main window"
          className="flex h-5 w-5 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-box)] hover:text-[var(--text-primary)]"
        >
          <ArrowUpRight size={13} />
        </button>
      </div>
    </div>
  );
}
