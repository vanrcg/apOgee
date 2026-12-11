import { useEffect, useMemo, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { ArrowSquareOut, Check, Copy } from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';
import { extractFilePaths, extractStepDiffs } from '../../lib/lineDiff';
import { SPRING_BOUNCY, SPRING_SNAPPY } from '../../lib/motion';
import type { StepEvent } from '../../types/telemetry';
import { FileDiffView } from './FileDiffView';
import { JsonTree } from './JsonTree';

type DetailTab = 'overview' | 'json' | 'diff' | 'thinking';

interface StepDetailPaneProps {
  sessionId: string;
  step: StepEvent | null;
}

function hydrateStepFromDisk(base: StepEvent, raw: unknown): StepEvent {
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;
  const rawCalls = Array.isArray(obj.tool_calls)
    ? obj.tool_calls
    : Array.isArray(obj.toolCalls)
      ? obj.toolCalls
      : null;

  const toolCalls = rawCalls
    ? rawCalls
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .map((c) => ({
          name: typeof c.name === 'string' ? c.name : 'unknown',
          args:
            c.args && typeof c.args === 'object' && !Array.isArray(c.args)
              ? (c.args as Record<string, unknown>)
              : {},
        }))
    : base.toolCalls;

  return {
    ...base,
    thinking: typeof obj.thinking === 'string' ? obj.thinking : base.thinking,
    content: typeof obj.content === 'string' ? obj.content : base.content,
    toolCalls,
  };
}

export function StepDetailPane({ sessionId, step }: StepDetailPaneProps) {
  const [tab, setTab] = useState<DetailTab>('overview');
  const [fullPayload, setFullPayload] = useState<unknown | null>(null);
  const [loadingFull, setLoadingFull] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setFullPayload(null);
    if (!step) return;
    let cancelled = false;
    setLoadingFull(true);
    invoke<unknown>('read_full_step', {
      sessionId,
      stepIndex: step.stepIndex,
    })
      .then((res) => {
        if (!cancelled) setFullPayload(res);
      })
      .catch(() => {
        // Keep lightweight step metadata if disk read fails
      })
      .finally(() => {
        if (!cancelled) setLoadingFull(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId, step?.stepIndex]);

  const resolvedStep = useMemo(
    () => (step ? hydrateStepFromDisk(step, fullPayload) : null),
    [step, fullPayload]
  );

  const diffs = useMemo(() => (resolvedStep ? extractStepDiffs(resolvedStep) : []), [resolvedStep]);
  const filePaths = useMemo(
    () => (resolvedStep ? extractFilePaths(resolvedStep) : []),
    [resolvedStep]
  );

  useEffect(() => {
    if (diffs.length > 0) setTab('diff');
    else setTab('overview');
  }, [step?.stepIndex, diffs.length]);

  if (!step) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <span className="font-mono-data text-xs text-[var(--text-muted)]">
          Select a step on the left to inspect payloads, diffs, and thinking.
        </span>
      </div>
    );
  }

  const handleCopyStep = async () => {
    await navigator.clipboard.writeText(JSON.stringify(fullPayload ?? step, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  const tabs: Array<{ id: DetailTab; label: string }> = [
    { id: 'overview', label: 'overview' },
    { id: 'json', label: 'json tree' },
    { id: 'diff', label: `diff (${diffs.length})` },
    { id: 'thinking', label: 'thinking' },
  ];

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-[var(--surface-tile)]">
      <div className="flex items-center justify-between border-b border-[var(--border-grid)] px-4 py-2">
        <div className="flex items-center gap-1">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <motion.button
                key={t.id}
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={() => setTab(t.id)}
                className={`font-mono-data relative rounded px-2 py-1 text-[11px] transition-colors ${
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:bg-[var(--surface-box)]/60'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="detail-tab-pill"
                    transition={SPRING_BOUNCY}
                    className="absolute inset-0 rounded border border-[var(--border-strong)] bg-[var(--surface-box)]"
                  />
                )}
                <span className="relative z-10">{t.label}</span>
              </motion.button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => void handleCopyStep()}
          className="font-mono-data flex items-center gap-1 rounded border border-[var(--border-grid)] bg-[var(--surface-box)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-ink)]"
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
          <span>{copied ? 'copied' : 'copy step'}</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 text-xs">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${step.stepIndex}-${tab}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={SPRING_SNAPPY}
            className="space-y-4"
          >
            {tab === 'overview' && (
              <>
                <div className="font-mono-data grid grid-cols-4 gap-2 rounded border border-[var(--border-grid)] bg-[var(--surface-box)] p-3 text-[11px]">
                  <div>
                    <div className="text-[var(--text-muted)]">step</div>
                    <div className="mt-0.5">#{step.stepIndex}</div>
                  </div>
                  <div>
                    <div className="text-[var(--text-muted)]">type</div>
                    <div className="mt-0.5 truncate">{step.stepType}</div>
                  </div>
                  <div>
                    <div className="text-[var(--text-muted)]">duration</div>
                    <div className="mt-0.5">
                      {step.durationMs !== null ? `${step.durationMs}ms` : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--text-muted)]">status</div>
                    <div className="mt-0.5">{step.status.toLowerCase()}</div>
                  </div>
                </div>

                {filePaths.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {filePaths.map((fp) => (
                      <button
                        key={fp}
                        type="button"
                        onClick={() => void invoke('open_file_in_editor', { path: fp })}
                        className="font-mono-data flex items-center gap-1 rounded border border-[var(--border-ink)] bg-[var(--surface-box)] px-2 py-1 text-[11px] text-[var(--text-primary)] hover:bg-[var(--surface-box-hover)]"
                      >
                        <ArrowSquareOut size={12} />
                        <span>{fp}</span>
                      </button>
                    ))}
                  </div>
                )}

                {resolvedStep?.content && (
                  <pre className="font-mono-data whitespace-pre-wrap rounded border border-[var(--border-grid)] bg-[var(--surface-box)] p-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                    {resolvedStep.content}
                  </pre>
                )}

                {(resolvedStep?.toolCalls ?? step.toolCalls).map((tc, i) => (
                  <JsonTree key={`${tc.name}-${i}`} label={`tool_call: ${tc.name}`} data={tc.args} />
                ))}

                {loadingFull && (
                  <div className="font-mono-data text-[11px] text-[var(--text-muted)]">
                    loading full step payload from disk...
                  </div>
                )}
              </>
            )}

            {tab === 'json' && <JsonTree label={`step #${step.stepIndex}`} data={fullPayload ?? step} />}
            {tab === 'diff' && <FileDiffView blocks={diffs} />}
            {tab === 'thinking' && (
              <pre className="font-mono-data whitespace-pre-wrap rounded border border-[var(--border-grid)] bg-[var(--surface-box)] p-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                {resolvedStep?.thinking ?? 'No thinking block recorded for this step.'}
              </pre>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
