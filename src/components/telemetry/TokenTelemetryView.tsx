import { useMemo, useState } from 'react';
import { ArrowCounterClockwise, SlidersHorizontal } from '@phosphor-icons/react';
import { motion } from 'motion/react';
import { SPRING_BOUNCY, SPRING_GENTLE } from '../../lib/motion';
import {
  computeTokenTelemetry,
  loadPricing,
  resetPricing,
  savePricing,
  type ModelPricing,
} from '../../lib/tokenMetrics';
import type { SessionSnapshot } from '../../types/telemetry';

interface TokenTelemetryViewProps {
  session: SessionSnapshot;
  allSessions: SessionSnapshot[];
  onInspectStep: (stepIndex: number) => void;
}

function fmtNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export function TokenTelemetryView({
  session,
  allSessions,
  onInspectStep,
}: TokenTelemetryViewProps) {
  const [pricing, setPricing] = useState<ModelPricing[]>(loadPricing);
  const [showPricing, setShowPricing] = useState(false);

  const telemetry = useMemo(
    () => computeTokenTelemetry(session, allSessions, pricing),
    [session, allSessions, pricing]
  );

  const profileRows = useMemo(() => {
    const groups = new Map<
      string,
      {
        mode: string;
        designSystem: string;
        sessions: number;
        totalTokens: number;
        totalDurationMs: number;
        durationCount: number;
        failedCount: number;
      }
    >();

    for (const s of allSessions) {
      const mode = s.profileTag?.executionMode ?? 'untagged';
      const ds = s.profileTag?.designSystem ?? '—';
      const key = `${mode}::${ds}`;
      const cur = groups.get(key) ?? {
        mode,
        designSystem: ds,
        sessions: 0,
        totalTokens: 0,
        totalDurationMs: 0,
        durationCount: 0,
        failedCount: 0,
      };
      cur.sessions += 1;
      cur.totalTokens += s.totalTokens.inputTokens + s.totalTokens.outputTokens;
      if (s.startedAtMs && s.lastActivityMs >= s.startedAtMs) {
        cur.totalDurationMs += s.lastActivityMs - s.startedAtMs;
        cur.durationCount += 1;
      }
      if (s.status === 'failed') cur.failedCount += 1;
      groups.set(key, cur);
    }

    return Array.from(groups.values()).sort((a, b) => b.sessions - a.sessions);
  }, [allSessions]);

  const maxTurnTokens = Math.max(
    1,
    ...telemetry.turns.map((t) => t.inputTokens + t.outputTokens)
  );

  const handleRateChange = (
    idx: number,
    field: 'inputPer1M' | 'cacheReadPer1M' | 'outputPer1M',
    value: string
  ) => {
    const parsed = Number.parseFloat(value);
    if (Number.isNaN(parsed) || parsed < 0) return;
    const next = pricing.map((row, i) => (i === idx ? { ...row, [field]: parsed } : row));
    setPricing(next);
    savePricing(next);
  };

  const handleResetPricing = () => {
    setPricing(resetPricing());
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[var(--surface-tile)] p-4">
      <div className="grid grid-cols-5 gap-3">
        {[
          { label: 'input tokens', value: fmtNum(telemetry.totals.inputTokens) },
          { label: 'cache read', value: fmtNum(telemetry.totals.cacheReadTokens) },
          { label: 'output tokens', value: fmtNum(telemetry.totals.outputTokens) },
          { label: 'cache hit', value: `${Math.round(telemetry.cacheHitRatio * 100)}%` },
          { label: 'est. cost', value: `$${telemetry.estimatedUsd.toFixed(4)}` },
        ].map((kpi, idx) => (
          <motion.div
            key={kpi.label}
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ ...SPRING_BOUNCY, delay: idx * 0.04 }}
            whileHover={{ y: -2 }}
            className="rounded border border-[var(--border-grid)] bg-[var(--surface-box)] p-3"
          >
            <div className="font-mono-data text-[10px] text-[var(--text-muted)]">
              {kpi.label}
            </div>
            <div className="font-mono-data mt-1 text-base font-semibold text-[var(--text-primary)]">
              {kpi.value}
            </div>
          </motion.div>
        ))}
      </div>

      <div className="mt-4 rounded border border-[var(--border-grid)] bg-[var(--surface-tile)] p-3">
        <div className="font-mono-data mb-3 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
          <span>Per-Turn Token Usage ({telemetry.turns.length} turns)</span>
          <span>click any bar to inspect step</span>
        </div>

        {telemetry.turns.length === 0 ? (
          <p className="font-mono-data py-6 text-center text-xs text-[var(--text-muted)]">
            No token counts recorded yet for this session.
          </p>
        ) : (
          <div className="flex h-36 items-end gap-1.5 overflow-x-auto pb-1">
            {telemetry.turns.map((turn) => {
              const total = turn.inputTokens + turn.outputTokens;
              const heightPct = Math.max(4, (total / maxTurnTokens) * 100);
              const outPct = total > 0 ? (turn.outputTokens / total) * 100 : 0;

              return (
                <button
                  key={turn.stepIndex}
                  type="button"
                  onClick={() => onInspectStep(turn.stepIndex)}
                  title={`#${turn.stepIndex}: ${turn.inputTokens} in, ${turn.cacheReadTokens} cache, ${turn.outputTokens} out`}
                  className="group flex h-full w-6 shrink-0 flex-col justify-end"
                >
                  <motion.div
                    initial={{ scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={SPRING_GENTLE}
                    className="flex w-full flex-col justify-end overflow-hidden rounded-xs border border-[var(--border-ink)] bg-[var(--surface-box)] transition-opacity group-hover:opacity-80"
                    style={{ height: `${heightPct}%`, transformOrigin: 'bottom center' }}
                  >
                    <div
                      style={{ height: `${outPct}%`, backgroundColor: 'var(--text-primary)' }}
                    />
                    <div
                      className="flex-1"
                      style={{ backgroundColor: 'var(--border-ink)' }}
                    />
                  </motion.div>
                  <span className="font-mono-data mt-1 text-center text-[9px] text-[var(--text-muted)]">
                    {turn.stepIndex}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-4">
        <div className="rounded border border-[var(--border-grid)]">
          <div className="font-mono-data border-b border-[var(--border-grid)] bg-[var(--surface-box)] px-3 py-2 text-[11px] text-[var(--text-muted)]">
            By Model
          </div>
          <div className="divide-y divide-[var(--border-grid)]">
            {telemetry.byModel.map((row) => (
              <div
                key={row.model}
                className="font-mono-data flex items-center justify-between px-3 py-2 text-[11px]"
              >
                <span className="truncate font-medium">{row.model}</span>
                <span className="text-[var(--text-muted)]">
                  {fmtNum(row.tokens.inputTokens)} in · {fmtNum(row.tokens.outputTokens)} out · $
                  {row.estimatedUsd.toFixed(4)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded border border-[var(--border-grid)]">
          <div className="font-mono-data border-b border-[var(--border-grid)] bg-[var(--surface-box)] px-3 py-2 text-[11px] text-[var(--text-muted)]">
            By Agent &amp; Subagents
          </div>
          <div className="divide-y divide-[var(--border-grid)]">
            {telemetry.bySubagent.map((row) => (
              <div
                key={row.sessionId}
                className="font-mono-data flex items-center justify-between px-3 py-2 text-[11px]"
              >
                <span className="truncate font-medium">{row.label}</span>
                <span className="text-[var(--text-muted)]">
                  {fmtNum(row.tokens.inputTokens + row.tokens.outputTokens)} tok · $
                  {row.estimatedUsd.toFixed(4)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 rounded border border-[var(--border-grid)] bg-[var(--surface-tile)] p-3">
        <div className="font-mono-data mb-2 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
          <span>Profile-Tagged Comparison ({allSessions.length} sessions)</span>
          <span>mode · design system</span>
        </div>
        <div className="divide-y divide-[var(--border-grid)]">
          {profileRows.map((row) => {
            const avgSecs =
              row.durationCount > 0
                ? `${(row.totalDurationMs / row.durationCount / 1000).toFixed(1)}s`
                : '—';
            return (
              <div
                key={`${row.mode}-${row.designSystem}`}
                className="font-mono-data grid grid-cols-[110px_1fr_70px_90px_70px_60px] items-center gap-2 py-1.5 text-[11px]"
              >
                <span className="font-semibold text-[var(--text-primary)]">{row.mode}</span>
                <span className="truncate text-[var(--text-secondary)]">{row.designSystem}</span>
                <span className="text-right text-[var(--text-muted)]">{row.sessions} sess</span>
                <span className="text-right text-[var(--text-primary)]">{fmtNum(row.totalTokens)} tok</span>
                <span className="text-right text-[var(--text-muted)]">{avgSecs}</span>
                <span className="text-right text-[var(--text-muted)]">{row.failedCount} err</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-4 rounded border border-[var(--border-grid)]">
        <div className="flex items-center justify-between border-b border-[var(--border-grid)] bg-[var(--surface-box)] px-3 py-2">
          <button
            type="button"
            onClick={() => setShowPricing((v) => !v)}
            className="font-mono-data flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <SlidersHorizontal size={12} />
            <span>pricing table (USD / 1M tokens) — {showPricing ? 'hide' : 'edit'}</span>
          </button>

          {showPricing && (
            <button
              type="button"
              onClick={handleResetPricing}
              className="font-mono-data flex items-center gap-1 text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <ArrowCounterClockwise size={11} />
              <span>reset defaults</span>
            </button>
          )}
        </div>

        {showPricing && (
          <div className="divide-y divide-[var(--border-grid)] p-2">
            {pricing.map((rule, idx) => (
              <div
                key={rule.prefix}
                className="font-mono-data grid grid-cols-[1fr_90px_90px_90px] items-center gap-2 py-1.5 text-[11px]"
              >
                <span className="text-[var(--text-primary)]">{rule.prefix}</span>
                <input
                  type="number"
                  step="0.01"
                  value={rule.inputPer1M}
                  onChange={(e) => handleRateChange(idx, 'inputPer1M', e.target.value)}
                  aria-label={`${rule.prefix} input rate`}
                  className="rounded border border-[var(--border-grid)] bg-[var(--surface-box)] px-1.5 py-0.5 text-right"
                />
                <input
                  type="number"
                  step="0.01"
                  value={rule.cacheReadPer1M}
                  onChange={(e) => handleRateChange(idx, 'cacheReadPer1M', e.target.value)}
                  aria-label={`${rule.prefix} cache read rate`}
                  className="rounded border border-[var(--border-grid)] bg-[var(--surface-box)] px-1.5 py-0.5 text-right"
                />
                <input
                  type="number"
                  step="0.01"
                  value={rule.outputPer1M}
                  onChange={(e) => handleRateChange(idx, 'outputPer1M', e.target.value)}
                  aria-label={`${rule.prefix} output rate`}
                  className="rounded border border-[var(--border-grid)] bg-[var(--surface-box)] px-1.5 py-0.5 text-right"
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
