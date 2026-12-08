import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { CaretDown, CaretRight, Cpu, GitFork, Wrench } from '@phosphor-icons/react';
import type { DagNodeData } from '../../lib/dagBuilder';
import { OrbitalApexGlyph } from '../OrbitalApexGlyph';
import { StatusDot } from '../StatusDot';

export type ApogeeDagNode = Node<DagNodeData, 'dagNode'>;

interface DagNodeRenderProps extends NodeProps<ApogeeDagNode> {
  onToggleCluster?: (clusterId: string) => void;
}

export function DagNodeCard({ data, selected, onToggleCluster }: DagNodeRenderProps) {
  const isError = data.status === 'failed';
  const borderClass = selected
    ? 'border-[var(--border-strong)]'
    : isError
      ? 'border-[var(--status-failed)]'
      : 'border-[var(--border-ink)]';

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (data.clusterId && onToggleCluster) {
      onToggleCluster(data.clusterId);
    }
  };

  return (
    <div
      className={`rounded border bg-[var(--surface-tile)] px-3 py-2 text-[var(--text-primary)] shadow-xs transition-colors ${borderClass}`}
      style={{
        width: data.kind === 'tool' ? 206 : data.kind === 'root' ? 248 : 236,
      }}
    >
      {data.kind !== 'root' && (
        <Handle
          type="target"
          position={Position.Top}
          className="!h-1.5 !w-1.5 !border-0 !bg-[var(--border-ink)]"
        />
      )}

      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {data.kind === 'root' && (
            <OrbitalApexGlyph size={14} active={data.status === 'running'} />
          )}
          {data.kind === 'cluster' && <Cpu size={13} className="shrink-0 text-[var(--text-muted)]" />}
          {data.kind === 'tool' && <Wrench size={13} className="shrink-0 text-[var(--text-muted)]" />}
          {data.kind === 'subagent' && (
            <GitFork size={13} className="shrink-0 text-[var(--text-muted)]" />
          )}
          <span className="font-mono-data truncate text-xs font-medium">
            {data.label}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <StatusDot status={data.status} />
          {data.kind === 'cluster' && data.toolCount > 0 && (
            <button
              type="button"
              onClick={handleToggle}
              aria-label={data.expanded ? 'Collapse tools' : 'Expand tools'}
              className="flex h-4 w-4 items-center justify-center rounded border border-[var(--border-grid)] bg-[var(--surface-box)] text-[var(--text-secondary)] hover:border-[var(--border-ink)]"
            >
              {data.expanded ? <CaretDown size={10} /> : <CaretRight size={10} />}
            </button>
          )}
        </div>
      </div>

      <div className="font-mono-data mt-1.5 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
        <span className="truncate">{data.subtitle}</span>
        {data.durationMs !== null && <span className="shrink-0">{data.durationMs}ms</span>}
      </div>

      {data.kind !== 'tool' && (
        <Handle
          type="source"
          position={Position.Bottom}
          className="!h-1.5 !w-1.5 !border-0 !bg-[var(--border-ink)]"
        />
      )}
    </div>
  );
}
