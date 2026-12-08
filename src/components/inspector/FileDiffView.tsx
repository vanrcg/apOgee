import { useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { ArrowSquareOut } from '@phosphor-icons/react';
import type { FileDiffBlock } from '../../lib/lineDiff';

interface FileDiffViewProps {
  blocks: FileDiffBlock[];
}

export function FileDiffView({ blocks }: FileDiffViewProps) {
  const [mode, setMode] = useState<'unified' | 'split'>('unified');
  const [openError, setOpenError] = useState<string | null>(null);

  const handleOpenFile = async (filePath: string) => {
    setOpenError(null);
    try {
      await invoke('open_file_in_editor', { path: filePath });
    } catch (err) {
      setOpenError(String(err));
    }
  };

  if (blocks.length === 0) {
    return (
      <p className="font-mono-data text-xs text-[var(--text-muted)]">
        No edit_file or write_file diffs in this step.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="font-mono-data text-[11px] text-[var(--text-muted)]">
          {blocks.length} file diff{blocks.length > 1 ? 's' : ''}
        </span>
        <div className="flex items-center gap-1">
          {(['unified', 'split'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`font-mono-data rounded px-2 py-0.5 text-[11px] ${
                mode === m
                  ? 'border border-[var(--border-strong)] bg-[var(--surface-box)] text-[var(--text-primary)]'
                  : 'border border-transparent text-[var(--text-muted)] hover:bg-[var(--surface-box)]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {openError && (
        <div className="font-mono-data rounded border border-[var(--status-failed)] bg-[var(--diff-del-bg)] px-2.5 py-1.5 text-[11px] text-[var(--diff-del-ink)]">
          {openError}
        </div>
      )}

      {blocks.map((block, idx) => (
        <div
          key={`${block.filePath}-${idx}`}
          className="overflow-hidden rounded border border-[var(--border-grid)] bg-[var(--surface-tile)]"
        >
          <div className="font-mono-data flex items-center justify-between border-b border-[var(--border-grid)] bg-[var(--surface-box)] px-3 py-1.5 text-[11px]">
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate font-medium text-[var(--text-primary)]">
                {block.filePath}
              </span>
              <span className="text-[var(--diff-add-ink)]">+{block.additions}</span>
              <span className="text-[var(--diff-del-ink)]">-{block.deletions}</span>
            </div>
            <button
              type="button"
              onClick={() => void handleOpenFile(block.filePath)}
              className="flex shrink-0 items-center gap-1 rounded border border-[var(--border-grid)] bg-[var(--surface-tile)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)] hover:border-[var(--border-ink)]"
            >
              <ArrowSquareOut size={11} />
              <span>open</span>
            </button>
          </div>

          {mode === 'unified' ? (
            <div className="font-mono-data max-h-96 overflow-auto text-[11px]">
              {block.lines.map((line, i) => (
                <div
                  key={i}
                  className="flex whitespace-pre"
                  style={{
                    backgroundColor:
                      line.kind === 'add'
                        ? 'var(--diff-add-bg)'
                        : line.kind === 'del'
                          ? 'var(--diff-del-bg)'
                          : undefined,
                  }}
                >
                  <span className="w-8 shrink-0 select-none border-r border-[var(--border-grid)] px-1 text-right text-[var(--text-muted)]">
                    {line.oldLine ?? ''}
                  </span>
                  <span className="w-8 shrink-0 select-none border-r border-[var(--border-grid)] px-1 text-right text-[var(--text-muted)]">
                    {line.newLine ?? ''}
                  </span>
                  <span
                    className="w-5 shrink-0 select-none text-center"
                    style={{
                      color:
                        line.kind === 'add'
                          ? 'var(--diff-add-ink)'
                          : line.kind === 'del'
                            ? 'var(--diff-del-ink)'
                            : 'var(--text-muted)',
                    }}
                  >
                    {line.kind === 'add' ? '+' : line.kind === 'del' ? '-' : ' '}
                  </span>
                  <span className="px-1 text-[var(--text-primary)]">{line.text}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="font-mono-data grid max-h-96 grid-cols-2 overflow-auto text-[11px]">
              <div className="border-r border-[var(--border-grid)]">
                {block.lines
                  .filter((l) => l.kind !== 'add')
                  .map((line, i) => (
                    <div
                      key={i}
                      className="flex whitespace-pre"
                      style={{
                        backgroundColor:
                          line.kind === 'del' ? 'var(--diff-del-bg)' : undefined,
                      }}
                    >
                      <span className="w-8 shrink-0 select-none border-r border-[var(--border-grid)] px-1 text-right text-[var(--text-muted)]">
                        {line.oldLine ?? ''}
                      </span>
                      <span className="px-1.5 text-[var(--text-primary)]">{line.text}</span>
                    </div>
                  ))}
              </div>
              <div>
                {block.lines
                  .filter((l) => l.kind !== 'del')
                  .map((line, i) => (
                    <div
                      key={i}
                      className="flex whitespace-pre"
                      style={{
                        backgroundColor:
                          line.kind === 'add' ? 'var(--diff-add-bg)' : undefined,
                      }}
                    >
                      <span className="w-8 shrink-0 select-none border-r border-[var(--border-grid)] px-1 text-right text-[var(--text-muted)]">
                        {line.newLine ?? ''}
                      </span>
                      <span className="px-1.5 text-[var(--text-primary)]">{line.text}</span>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
