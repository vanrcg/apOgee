import { useEffect, useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  filterSteps,
  isErrorStep,
  type StepFilterCategory,
} from '../../lib/stepFilter';
import type { SessionSnapshot } from '../../types/telemetry';
import { StatusDot } from '../StatusDot';
import { StepDetailPane } from './StepDetailPane';

interface ForensicInspectorProps {
  session: SessionSnapshot;
  focusedStepIndex: number | null;
}

const CATEGORIES: StepFilterCategory[] = ['all', 'tools', 'errors', 'thinking'];

export function ForensicInspector({
  session,
  focusedStepIndex,
}: ForensicInspectorProps) {
  const [category, setCategory] = useState<StepFilterCategory>('all');
  const [query, setQuery] = useState('');
  const [selectedStepIndex, setSelectedStepIndex] = useState<number | null>(
    focusedStepIndex ?? session.steps[session.steps.length - 1]?.stepIndex ?? null
  );

  const filteredSteps = useMemo(
    () => filterSteps(session.steps, category, query),
    [session.steps, category, query]
  );

  const parentRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: filteredSteps.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 58,
    overscan: 8,
  });

  useEffect(() => {
    if (focusedStepIndex === null) return;
    setCategory('all');
    setQuery('');
    setSelectedStepIndex(focusedStepIndex);
    const idx = session.steps.findIndex((s) => s.stepIndex === focusedStepIndex);
    if (idx >= 0) {
      virtualizer.scrollToIndex(idx, { align: 'center' });
    }
  }, [focusedStepIndex, session.steps, virtualizer]);

  const selectedStep =
    session.steps.find((s) => s.stepIndex === selectedStepIndex) ??
    filteredSteps[filteredSteps.length - 1] ??
    null;

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-[var(--surface-tile)]">
      <div className="flex w-96 shrink-0 flex-col border-r border-[var(--border-grid)]">
        <div className="space-y-2 border-b border-[var(--border-grid)] p-3">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="search tool, file, error, content..."
            className="font-mono-data w-full rounded border border-[var(--border-grid)] bg-[var(--surface-box)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
          />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`font-mono-data rounded px-2 py-0.5 text-[11px] ${
                    category === cat
                      ? 'border border-[var(--border-strong)] bg-[var(--surface-box)] text-[var(--text-primary)]'
                      : 'border border-transparent text-[var(--text-muted)] hover:bg-[var(--surface-box)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <span className="font-mono-data text-[10px] text-[var(--text-muted)]">
              {filteredSteps.length}/{session.steps.length}
            </span>
          </div>
        </div>

        <div ref={parentRef} className="flex-1 overflow-y-auto">
          <div
            style={{
              height: `${virtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative',
            }}
          >
            {virtualizer.getVirtualItems().map((vRow) => {
              const step = filteredSteps[vRow.index];
              const isSelected = selectedStep?.stepIndex === step.stepIndex;
              const status = isErrorStep(step)
                ? 'failed'
                : step.status.toUpperCase() === 'RUNNING'
                  ? 'running'
                  : 'done';

              return (
                <button
                  key={step.stepIndex}
                  type="button"
                  onClick={() => setSelectedStepIndex(step.stepIndex)}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: `${vRow.size}px`,
                    transform: `translateY(${vRow.start}px)`,
                  }}
                  className={`flex flex-col justify-center border-b border-[var(--border-grid)] px-3 text-left transition-colors ${
                    isSelected
                      ? 'bg-[var(--surface-box)] ring-1 ring-inset ring-[var(--border-strong)]'
                      : 'hover:bg-[var(--surface-box)]/60'
                  }`}
                >
                  <div className="font-mono-data flex items-center justify-between gap-2 text-[11px]">
                    <span className="flex min-w-0 items-center gap-1.5 font-medium text-[var(--text-primary)]">
                      <StatusDot status={status} />
                      <span>#{step.stepIndex}</span>
                      <span className="truncate text-[var(--text-secondary)]">
                        {step.toolCalls.length > 0
                          ? step.toolCalls.map((t) => t.name).join(', ')
                          : step.stepType}
                      </span>
                    </span>
                    {step.durationMs !== null && (
                      <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                        {step.durationMs}ms
                      </span>
                    )}
                  </div>
                  <div className="font-mono-data mt-0.5 truncate text-[10px] text-[var(--text-muted)]">
                    {step.content?.slice(0, 72) ?? step.source}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <StepDetailPane sessionId={session.id} step={selectedStep} />
    </div>
  );
}
