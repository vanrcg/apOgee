import { useState } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { CaretDown, CaretRight, Cpu, GitFork, Wrench } from '@phosphor-icons/react';
import type { DagNodeData } from '../../lib/dagBuilder';
import { OrbitalApexGlyph } from '../OrbitalApexGlyph';
import { StatusDot } from '../StatusDot';

export type ApogeeDagNode = Node<DagNodeData, 'dagNode'>;

interface DagNodeRenderProps extends NodeProps<ApogeeDagNode> {
  dimmed?: boolean;
  onToggleCluster?: (clusterId: string) => void;
}

export function DagNodeCard({
  data,
  selected,
  dimmed = false,
  onToggleCluster,
}: DagNodeRenderProps) {
  const [hovered, setHovered] = useState(false);
  const isRunning = data.status === 'running';
  const isError = data.status === 'failed';
  const isLR = data.direction === 'LR';

  const borderClass = selected
    ? 'border-[var(--border-strong)] ring-2 ring-[var(--border-strong)]/20'
    : isError
      ? 'border-[var(--status-failed)]'
      : data.isFocusedSession
        ? 'border-[var(--border-strong)]'
        : 'border-[var(--border-ink)]';

  const sizePx =
    data.kind === 'root'
      ? 48
      : data.kind === 'subagent'
        ? 44
        : data.kind === 'cluster'
          ? 40
          : 32;

  const shapeClass = data.kind === 'cluster' ? 'rounded-xl' : 'rounded-full';

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (data.clusterId && onToggleCluster) {
      onToggleCluster(data.clusterId);
    }
  };

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="dag-node-enter relative flex items-center justify-center transition-opacity duration-200"
      style={{
        width: sizePx,
        height: sizePx,
        opacity: dimmed && !hovered ? 0.22 : 1,
        zIndex: hovered ? 50 : 1,
      }}
    >
      {data.kind !== 'root' && (
        <Handle
          type="target"
          position={isLR ? Position.Left : Position.Top}
          className="!h-1.5 !w-1.5 !border-0 !bg-[var(--border-ink)]"
        />
      )}

      {isRunning && (
        <span
          className={`dag-sonar-ring pointer-events-none absolute inset-0 border border-[var(--status-running)] ${shapeClass}`}
        />
      )}

      <div
        className={`relative flex h-full w-full items-center justify-center border bg-[var(--surface-tile)] text-[var(--text-primary)] shadow-xs transition-transform duration-150 ${shapeClass} ${borderClass} ${
          hovered ? 'scale-110' : 'scale-100'
        }`}
      >
        {data.kind === 'subagent' && (
          <span className="pointer-events-none absolute inset-1 rounded-full border border-dashed border-[var(--border-ink)]" />
        )}

        {data.kind === 'root' && <OrbitalApexGlyph size={22} active={isRunning} />}
        {data.kind === 'cluster' && <Cpu size={16} />}
        {data.kind === 'tool' && <Wrench size={13} />}
        {data.kind === 'subagent' && <GitFork size={16} />}

        <span className="absolute -right-0.5 -bottom-0.5 flex h-3 w-3 items-center justify-center rounded-full border border-[var(--bg-canvas)] bg-[var(--surface-tile)]">
          <StatusDot status={data.status} />
        </span>

        {data.kind === 'cluster' && data.toolCount > 0 && (
          <span className="font-mono-data absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full border border-[var(--border-ink)] bg-[var(--surface-box)] px-1 text-[9px] font-medium text-[var(--text-primary)]">
            {data.toolCount}
          </span>
        )}
      </div>

      {hovered && (
        <div
          className="pointer-events-auto absolute bottom-full left-1/2 z-50 -translate-x-1/2 pb-2"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="dag-hover-card w-60 rounded border border-[var(--border-ink)] bg-[var(--surface-tile)] p-3 text-[var(--text-primary)] shadow-[0_12px_32px_rgba(0,0,0,0.22)]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-data truncate text-xs font-medium">
                {data.label}
              </span>
              <StatusDot status={data.status} />
            </div>

            <div className="font-mono-data mt-1 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
              <span className="truncate">{data.subtitle}</span>
              {data.durationMs !== null && (
                <span className="shrink-0">{data.durationMs}ms</span>
              )}
            </div>

            {data.tokens && (
              <div className="font-mono-data mt-2 border-t border-[var(--border-grid)] pt-1.5 text-[10px] text-[var(--text-secondary)]">
                {data.tokens.inputTokens} in · {data.tokens.cacheReadTokens} cache ·{' '}
                {data.tokens.outputTokens} out
              </div>
            )}

            {data.kind === 'cluster' && data.toolCount > 0 && (
              <button
                type="button"
                onClick={handleToggle}
                className="font-mono-data mt-2 flex w-full items-center justify-center gap-1 rounded border border-[var(--border-grid)] bg-[var(--surface-box)] px-2 py-1 text-[10px] text-[var(--text-primary)] transition-colors hover:border-[var(--border-ink)] hover:bg-[var(--surface-box-hover)]"
              >
                {data.expanded ? <CaretDown size={11} /> : <CaretRight size={11} />}
                <span>
                  {data.expanded
                    ? `Collapse ${data.toolCount} tools`
                    : `Expand ${data.toolCount} tools`}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {data.kind !== 'tool' && (
        <Handle
          type="source"
          position={isLR ? Position.Right : Position.Bottom}
          className="!h-1.5 !w-1.5 !border-0 !bg-[var(--border-ink)]"
        />
      )}
    </div>
  );
}
