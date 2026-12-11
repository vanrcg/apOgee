import { useMemo, useState } from 'react';
import { Warning } from '@phosphor-icons/react';
import { motion } from 'motion/react';
import { SPRING_BOUNCY, SPRING_GENTLE } from '../../lib/motion';
import { buildWaterfallModel } from '../../lib/waterfall';
import type { SessionSnapshot } from '../../types/telemetry';

interface WaterfallViewProps {
  session: SessionSnapshot;
  allSessions: SessionSnapshot[];
  onInspectStep: (stepIndex: number) => void;
  onSelectSession: (sessionId: string) => void;
}

type LaneFilter = 'all' | 'slow' | 'tools';

function fmtMs(ms: number): string {
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  return `${ms}ms`;
}

export function WaterfallView({
  session,
  allSessions,
  onInspectStep,
  onSelectSession,
}: WaterfallViewProps) {
  const [filter, setFilter] = useState<LaneFilter>('all');
  const model = useMemo(
    () => buildWaterfallModel(session, allSessions),
    [session, allSessions]
  );

  const visibleSpans = useMemo(() => {
    return model.spans.filter((span) => {
      if (filter === 'slow') return span.isBottleneck;
      if (filter === 'tools') return span.hasTools;
      return true;
    });
  }, [model.spans, filter]);

  const handleClickSpan = (sessionId: string, stepIndex: number) => {
    if (sessionId !== session.id) {
      onSelectSession(sessionId);
    }
    onInspectStep(stepIndex);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[var(--surface-tile)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-grid)] px-4 py-2">
        <div className="flex items-center gap-1.5">
          {(['all', 'slow', 'tools'] as const).map((f) => {
            const active = filter === f;
            return (
              <motion.button
                key={f}
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => setFilter(f)}
                className={`font-mono-data relative rounded px-2 py-1 text-[11px] transition-colors ${
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:bg-[var(--surface-box)]/60'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="waterfall-filter-pill"
                    transition={SPRING_BOUNCY}
                    className="absolute inset-0 rounded border border-[var(--border-strong)] bg-[var(--surface-box)]"
                  />
                )}
                <span className="relative z-10">{f}</span>
              </motion.button>
            );
          })}
        </div>

        <div className="font-mono-data flex items-center gap-4 text-[11px] text-[var(--text-muted)]">
          <span>wall: {fmtMs(model.totalWallMs)}</span>
          <span>p90: {fmtMs(model.p90Ms)}</span>
          <span>spans: {visibleSpans.length}</span>
        </div>
      </div>

      {model.topBottlenecks.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border-grid)] bg-[var(--surface-box)] px-4 py-2">
          <span className="font-mono-data flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
            <Warning size={12} className="text-[var(--status-waiting)]" />
            slowest:
          </span>
          {model.topBottlenecks.map((span) => (
            <button
              key={span.id}
              type="button"
              onClick={() => handleClickSpan(span.sessionId, span.stepIndex)}
              className="font-mono-data rounded border border-[var(--border-grid)] bg-[var(--surface-tile)] px-2 py-0.5 text-[11px] text-[var(--text-primary)] hover:border-[var(--border-ink)]"
            >
              #{span.stepIndex} {span.label.slice(0, 24)} · {fmtMs(span.durationMs)}
            </button>
          ))}
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        {visibleSpans.length === 0 ? (
          <div className="p-6 text-center font-mono-data text-xs text-[var(--text-muted)]">
            No spans match the current filter.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-grid)]">
            {visibleSpans.map((span) => {
              const leftPct = (span.startMs / model.totalWallMs) * 100;
              const widthPct = Math.max(
                (Math.max(span.durationMs, 1) / model.totalWallMs) * 100,
                0.8
              );
              const barColor = span.isError
                ? 'var(--status-failed)'
                : span.isBottleneck
                  ? 'var(--status-waiting)'
                  : span.isSubagent
                    ? 'var(--text-secondary)'
                    : 'var(--text-primary)';

              return (
                <button
                  key={span.id}
                  type="button"
                  onClick={() => handleClickSpan(span.sessionId, span.stepIndex)}
                  className="grid w-full grid-cols-[220px_1fr_76px] items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-[var(--surface-box)]/70"
                >
                  <div className="min-w-0">
                    <div className="font-mono-data flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-primary)]">
                      {span.isBottleneck && (
                        <span className="h-2.5 w-0.5 shrink-0 bg-[var(--status-waiting)]" />
                      )}
                      <span className="text-[var(--text-muted)]">#{span.stepIndex}</span>
                      <span className="truncate">{span.label}</span>
                    </div>
                    <div className="font-mono-data truncate text-[10px] text-[var(--text-muted)]">
                      {span.swimlane}
                    </div>
                  </div>

                  <div className="relative h-4 w-full overflow-hidden rounded-xs bg-[var(--surface-box)]">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={SPRING_GENTLE}
                      className="absolute top-0.5 bottom-0.5 rounded-xs"
                      style={{
                        left: `${Math.min(leftPct, 99)}%`,
                        width: `${Math.min(widthPct, 100 - leftPct)}%`,
                        backgroundColor: barColor,
                        transformOrigin: 'left center',
                      }}
                    />
                  </div>

                  <div className="font-mono-data text-right text-[11px] text-[var(--text-secondary)]">
                    {span.durationMs > 0 ? fmtMs(span.durationMs) : '—'}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
