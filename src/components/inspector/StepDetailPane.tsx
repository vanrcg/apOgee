import { useEffect, useMemo, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { ArrowSquareOut, Check, Copy } from '@phosphor-icons/react';
import { extractFilePaths, extractStepDiffs } from '../../lib/lineDiff';
import type { StepEvent } from '../../types/telemetry';
import { FileDiffView } from './FileDiffView';
import { JsonTree } from './JsonTree';

type DetailTab = 'overview' | 'json' | 'diff' | 'thinking';

interface StepDetailPaneProps {
  sessionId: string;
  step: StepEvent | null;
}

export function StepDetailPane({ sessionId, step }: StepDetailPaneProps) {
  const [tab, setTab] = useState<DetailTab>('overview');
  const [fullPayload, setFullPayload] = useState<unknown | null>(null);
  const [loadingFull, setLoadingFull] = useState(false);
  const [copied, setCopied] = useState(false);

  const diffs = useMemo(() => (step ? extractStepDiffs(step) : []), [step]);
  const filePaths = useMemo(() => (step ? extractFilePaths(step) : []), [step]);

  useEffect(() => {
    setFullPayload(null);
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

  const handleLoadFull = async () => {
    setLoadingFull(true);
    try {
      const res = await invoke<unknown>('read_full_step', {
        sessionId,
        stepIndex: step.stepIndex,
      });
      setFullPayload(res);
    } catch (err) {
      setFullPayload({ error: String(err) });
    } finally {
      setLoadingFull(false);
    }
  };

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
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`font-mono-data rounded px-2 py-1 text-[11px] transition-colors ${
                tab === t.id
                  ? 'border border-[var(--border-strong)] bg-[var(--surface-box)] text-[var(--text-primary)]'
                  : 'border border-transparent text-[var(--text-muted)] hover:bg-[var(--surface-box)]'
              }`}
            >
              {t.label}
            </button>
          ))}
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

      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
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

            {step.content && (
              <pre className="font-mono-data whitespace-pre-wrap rounded border border-[var(--border-grid)] bg-[var(--surface-box)] p-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                {step.content}
              </pre>
            )}

            {step.toolCalls.map((tc, i) => (
              <JsonTree key={`${tc.name}-${i}`} label={`tool_call: ${tc.name}`} data={tc.args} />
            ))}

            {step.truncatedFields.length > 0 && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => void handleLoadFull()}
                  disabled={loadingFull}
                  className="font-mono-data rounded border border-[var(--border-strong)] bg-[var(--surface-box)] px-2.5 py-1 text-[11px] text-[var(--text-primary)] hover:bg-[var(--surface-box-hover)]"
                >
                  {loadingFull
                    ? 'reading transcript_full.jsonl...'
                    : `load full payload (${step.truncatedFields.join(', ')})`}
                </button>
                {fullPayload !== null && (
                  <JsonTree label="transcript_full.jsonl" data={fullPayload} />
                )}
              </div>
            )}
          </>
        )}

        {tab === 'json' && <JsonTree label={`step #${step.stepIndex}`} data={fullPayload ?? step} />}
        {tab === 'diff' && <FileDiffView blocks={diffs} />}
        {tab === 'thinking' && (
          <pre className="font-mono-data whitespace-pre-wrap rounded border border-[var(--border-grid)] bg-[var(--surface-box)] p-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
            {step.thinking ?? 'No thinking block recorded for this step.'}
          </pre>
        )}
      </div>
    </div>
  );
}
