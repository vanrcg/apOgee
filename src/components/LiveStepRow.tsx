import { useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import type { StepEvent } from '../types/telemetry';

interface LiveStepRowProps {
  sessionId: string;
  step: StepEvent;
}

export function LiveStepRow({ sessionId, step }: LiveStepRowProps) {
  const [fullPayload, setFullPayload] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleLoadFull = async () => {
    setLoading(true);
    try {
      const result = await invoke<unknown>('read_full_step', {
        sessionId,
        stepIndex: step.stepIndex,
      });
      setFullPayload(JSON.stringify(result, null, 2));
    } catch (err) {
      setFullPayload(String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="border-b border-[var(--border-grid)] px-4 py-3 text-xs">
      <div className="font-mono-data flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[var(--text-muted)]">#{step.stepIndex}</span>
          <span className="rounded border border-[var(--border-grid)] bg-[var(--surface-box)] px-1.5 py-0.5 text-[11px] text-[var(--text-primary)]">
            {step.source} / {step.stepType}
          </span>
          {step.toolCalls.map((tc, i) => (
            <span
              key={`${tc.name}-${i}`}
              className="rounded border border-[var(--border-ink)] bg-[var(--surface-tile)] px-1.5 py-0.5 text-[11px] font-medium"
            >
              {tc.name}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
          {step.durationMs !== null && <span>{step.durationMs}ms</span>}
          {step.tokens && (
            <span>
              {step.tokens.inputTokens} in · {step.tokens.outputTokens} out
            </span>
          )}
          <span>{step.status.toLowerCase()}</span>
        </div>
      </div>

      {step.content && (
        <p className="mt-2 line-clamp-2 text-[var(--text-secondary)]">
          {step.content}
        </p>
      )}

      {step.truncatedFields.length > 0 && (
        <div className="mt-2">
          <button
            type="button"
            onClick={() => void handleLoadFull()}
            disabled={loading}
            className="font-mono-data rounded border border-[var(--border-ink)] bg-[var(--surface-box)] px-2 py-0.5 text-[11px] text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-box-hover)]"
          >
            {loading
              ? 'loading transcript_full.jsonl...'
              : `load full payload (${step.truncatedFields.join(', ')})`}
          </button>
        </div>
      )}

      {fullPayload && (
        <pre className="font-mono-data mt-2 max-h-48 overflow-auto rounded border border-[var(--border-grid)] bg-[var(--surface-box)] p-2 text-[11px] text-[var(--text-secondary)]">
          {fullPayload}
        </pre>
      )}
    </div>
  );
}
