import { ArrowRight, GitFork, X } from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';
import type { DagNodeData } from '../../lib/dagBuilder';
import { SPRING_BOUNCY } from '../../lib/motion';
import { StatusDot } from '../StatusDot';

interface DagDetailDrawerProps {
  node: DagNodeData | null;
  onClose: () => void;
  onInspectStep: (stepIndex: number) => void;
  onSelectSession?: (sessionId: string) => void;
}

export function DagDetailDrawer({
  node,
  onClose,
  onInspectStep,
  onSelectSession,
}: DagDetailDrawerProps) {
  return (
    <AnimatePresence>
      {node && (
        <motion.aside
          key={node.sessionId + '-' + node.stepIndex}
          initial={{ width: 0, opacity: 0, x: 24 }}
          animate={{ width: 320, opacity: 1, x: 0 }}
          exit={{ width: 0, opacity: 0, x: 24 }}
          transition={SPRING_BOUNCY}
          className="flex shrink-0 flex-col overflow-hidden border-l border-[var(--border-grid)] bg-[var(--surface-tile)]"
        >
      <div className="flex items-center justify-between border-b border-[var(--border-grid)] px-3.5 py-2.5">
        <div className="font-mono-data flex min-w-0 items-center gap-2 text-xs font-medium">
          <StatusDot status={node.status} />
          <span className="truncate">{node.label}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close detail drawer"
          className="flex h-6 w-6 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--surface-box)] hover:text-[var(--text-primary)]"
        >
          <X size={14} />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3.5 text-xs">
        <div className="font-mono-data grid grid-cols-2 gap-2 rounded border border-[var(--border-grid)] bg-[var(--surface-box)] p-2.5 text-[11px]">
          <div>
            <div className="text-[var(--text-muted)]">kind</div>
            <div className="mt-0.5 text-[var(--text-primary)]">{node.kind}</div>
          </div>
          <div>
            <div className="text-[var(--text-muted)]">status</div>
            <div className="mt-0.5 text-[var(--text-primary)]">{node.status}</div>
          </div>
          <div>
            <div className="text-[var(--text-muted)]">step</div>
            <div className="mt-0.5 text-[var(--text-primary)]">#{node.stepIndex}</div>
          </div>
          <div>
            <div className="text-[var(--text-muted)]">duration</div>
            <div className="mt-0.5 text-[var(--text-primary)]">
              {node.durationMs !== null ? `${node.durationMs}ms` : '—'}
            </div>
          </div>
        </div>

        {node.tokens && (
          <div className="font-mono-data rounded border border-[var(--border-grid)] bg-[var(--surface-box)] p-2.5 text-[11px]">
            <div className="text-[var(--text-muted)]">tokens</div>
            <div className="mt-1 text-[var(--text-primary)]">
              {node.tokens.inputTokens} in · {node.tokens.cacheReadTokens} cache ·{' '}
              {node.tokens.outputTokens} out
            </div>
          </div>
        )}

        {node.toolArgs && (
          <div>
            <div className="font-mono-data mb-1 text-[11px] text-[var(--text-muted)]">
              tool args
            </div>
            <pre className="font-mono-data max-h-56 overflow-auto rounded border border-[var(--border-grid)] bg-[var(--surface-box)] p-2.5 text-[11px] text-[var(--text-secondary)]">
              {JSON.stringify(node.toolArgs, null, 2)}
            </pre>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2 border-t border-[var(--border-grid)] p-3">
        {node.kind === 'subagent' && node.childSessionId && node.isChildLive && onSelectSession && (
          <button
            type="button"
            onClick={() => onSelectSession(node.childSessionId!)}
            className="font-mono-data flex w-full items-center justify-center gap-1.5 rounded border border-[var(--border-ink)] bg-[var(--surface-box)] px-3 py-1.5 text-xs text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-box-hover)]"
          >
            <GitFork size={13} />
            <span>switch to subagent session</span>
          </button>
        )}

        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={() => onInspectStep(node.stepIndex)}
          className="font-mono-data flex w-full items-center justify-center gap-1.5 rounded border border-[var(--border-strong)] bg-[var(--text-primary)] px-3 py-1.5 text-xs text-[var(--bg-canvas)] transition-opacity hover:opacity-90"
        >
          <span>Inspect in Inspector</span>
          <ArrowRight size={13} />
        </motion.button>
      </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
