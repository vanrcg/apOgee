import { useState } from 'react';
import { CaretDown, CaretRight, Check, Copy } from '@phosphor-icons/react';

interface JsonTreeProps {
  data: unknown;
  label?: string;
  defaultOpen?: boolean;
}

function JsonNode({
  name,
  value,
  depth,
}: {
  name?: string;
  value: unknown;
  depth: number;
}) {
  const [open, setOpen] = useState(depth < 2);

  if (value === null || typeof value !== 'object') {
    const formatted = typeof value === 'string' ? JSON.stringify(value) : String(value);
    return (
      <div className="font-mono-data flex gap-1.5 py-0.5 text-[11px] leading-relaxed">
        {name !== undefined && (
          <span className="shrink-0 text-[var(--text-muted)]">{name}:</span>
        )}
        <span className="break-all text-[var(--text-primary)]">{formatted}</span>
      </div>
    );
  }

  const isArray = Array.isArray(value);
  const entries = isArray
    ? value.map((item, idx) => [String(idx), item] as const)
    : Object.entries(value as Record<string, unknown>);

  return (
    <div className="font-mono-data text-[11px]">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1 py-0.5 text-left text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        {open ? <CaretDown size={10} /> : <CaretRight size={10} />}
        {name !== undefined && <span className="text-[var(--text-muted)]">{name}:</span>}
        <span className="text-[var(--text-muted)]">
          {isArray ? `[${entries.length}]` : `{${entries.length}}`}
        </span>
      </button>

      {open && (
        <div className="ml-3 border-l border-[var(--border-grid)] pl-2.5">
          {entries.map(([k, v]) => (
            <JsonNode key={k} name={k} value={v} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

export function JsonTree({ data, label, defaultOpen = true }: JsonTreeProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="rounded border border-[var(--border-grid)] bg-[var(--surface-box)]">
      <div className="flex items-center justify-between border-b border-[var(--border-grid)] px-2.5 py-1.5">
        <span className="font-mono-data text-[11px] text-[var(--text-muted)]">
          {label ?? 'payload'}
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="font-mono-data flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)] hover:bg-[var(--surface-box-hover)]"
        >
          {copied ? <Check size={11} /> : <Copy size={11} />}
          <span>{copied ? 'copied' : 'copy'}</span>
        </button>
      </div>
      <div className="max-h-96 overflow-auto p-2.5">
        <JsonNode value={data} depth={defaultOpen ? 0 : 2} />
      </div>
    </div>
  );
}
