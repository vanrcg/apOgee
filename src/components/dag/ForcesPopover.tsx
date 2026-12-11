import { ArrowCounterClockwise } from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';
import type { ForceSettings } from '../../lib/dagForce';
import { SPRING_BOUNCY } from '../../lib/motion';

interface ForcesPopoverProps {
  open: boolean;
  settings: ForceSettings;
  onChange: (next: ForceSettings) => void;
  onReset: () => void;
}

export function ForcesPopover({
  open,
  settings,
  onChange,
  onReset,
}: ForcesPopoverProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: -8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.94, y: -6 }}
          transition={SPRING_BOUNCY}
          style={{ transformOrigin: 'top right' }}
          className="absolute top-11 right-3 z-30 w-60 rounded border border-[var(--border-ink)] bg-[var(--surface-tile)] p-3 text-[var(--text-primary)] shadow-[0_12px_32px_rgba(0,0,0,0.22)]"
        >
      <div className="mb-2.5 flex items-center justify-between border-b border-[var(--border-grid)] pb-2">
        <span className="font-mono-data text-[11px] font-medium">Forces</span>
        <button
          type="button"
          onClick={onReset}
          className="font-mono-data flex items-center gap-1 text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <ArrowCounterClockwise size={11} />
          <span>reset</span>
        </button>
      </div>

      <div className="space-y-3">
        <label className="block">
          <div className="font-mono-data mb-1 flex justify-between text-[10px] text-[var(--text-muted)]">
            <span>Gravity</span>
            <span>{(settings.gravity * 1000).toFixed(0)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={0.05}
            step={0.002}
            value={settings.gravity}
            onChange={(e) =>
              onChange({ ...settings, gravity: Number.parseFloat(e.target.value) })
            }
            className="w-full accent-[var(--text-primary)]"
          />
        </label>

        <label className="block">
          <div className="font-mono-data mb-1 flex justify-between text-[10px] text-[var(--text-muted)]">
            <span>Repulsion</span>
            <span>{Math.round(settings.repulsion)}</span>
          </div>
          <input
            type="range"
            min={600}
            max={4000}
            step={100}
            value={settings.repulsion}
            onChange={(e) =>
              onChange({ ...settings, repulsion: Number.parseFloat(e.target.value) })
            }
            className="w-full accent-[var(--text-primary)]"
          />
        </label>

        <label className="block">
          <div className="font-mono-data mb-1 flex justify-between text-[10px] text-[var(--text-muted)]">
            <span>Link Distance</span>
            <span>{settings.linkScale.toFixed(2)}x</span>
          </div>
          <input
            type="range"
            min={0.65}
            max={1.75}
            step={0.05}
            value={settings.linkScale}
            onChange={(e) =>
              onChange({ ...settings, linkScale: Number.parseFloat(e.target.value) })
            }
            className="w-full accent-[var(--text-primary)]"
          />
        </label>
      </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
