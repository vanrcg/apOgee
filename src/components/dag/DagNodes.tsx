import { useState } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { CaretDown, CaretRight } from '@phosphor-icons/react';
import type { DagNodeData, DagNodeKind } from '../../lib/dagBuilder';
import { StatusDot } from '../StatusDot';

export type ApogeeDagNode = Node<DagNodeData, 'dagNode'>;

interface DagNodeRenderProps extends NodeProps<ApogeeDagNode> {
  dimmed?: boolean;
  onToggleCluster?: (clusterId: string) => void;
  onToggleEpoch?: (epochId: string) => void;
}

const SIZE_MAP: Record<DagNodeKind, number> = {
  root: 26,
  epoch: 24,
  subagent: 22,
  cluster: 18,
  tool: 12,
};

const COLOR_VAR_MAP: Record<DagNodeKind, string> = {
  root: 'var(--node-root)',
  epoch: 'var(--node-cluster)',
  cluster: 'var(--node-cluster)',
  tool: 'var(--node-tool)',
  subagent: 'var(--node-subagent)',
};

const CENTER_HANDLE_STYLE: React.CSSProperties = {
  top: '50%',
  left: '50%',
  transform: 'translate(-50%, -50%)',
  width: 2,
  height: 2,
  opacity: 0,
  border: 0,
  pointerEvents: 'none',
};

export function DagNodeCard({
  data,
  selected,
  dimmed = false,
  onToggleCluster,
  onToggleEpoch,
}: DagNodeRenderProps) {
  const [hovered, setHovered] = useState(false);
  const isRunning = data.status === 'running';
  const isError = data.status === 'failed';

  const sizePx = SIZE_MAP[data.kind];
  const nodeColor = isError ? 'var(--status-failed)' : COLOR_VAR_MAP[data.kind];

  const handleToggleCluster = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (data.clusterId && onToggleCluster) {
      onToggleCluster(data.clusterId);
    }
  };

  const handleToggleEpoch = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (data.epochId && onToggleEpoch) {
      onToggleEpoch(data.epochId);
    }
  };

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="dag-node-enter relative flex cursor-grab items-center justify-center transition-opacity duration-200 active:cursor-grabbing"
      style={{
        width: sizePx,
        height: sizePx,
        opacity: dimmed && !hovered ? 0.2 : 1,
        zIndex: hovered ? 50 : 1,
      }}
    >
      <Handle type="target" position={Position.Top} style={CENTER_HANDLE_STYLE} />
      <Handle type="source" position={Position.Bottom} style={CENTER_HANDLE_STYLE} />

      {isRunning && (
        <span
          className="dag-sonar-ring pointer-events-none absolute inset-0 rounded-full border-2"
          style={{ borderColor: nodeColor }}
        />
      )}

      <div
        className={`relative flex h-full w-full items-center justify-center rounded-full transition-transform duration-150 ${
          hovered ? 'scale-125' : 'scale-100'
        }`}
        style={{
          backgroundColor:
            data.kind === 'epoch' || data.kind === 'subagent'
              ? 'var(--surface-tile)'
              : nodeColor,
          border:
            data.kind === 'epoch'
              ? `1.5px solid ${nodeColor}`
              : data.kind === 'subagent'
                ? `2px solid ${nodeColor}`
                : undefined,
          boxShadow: selected
            ? `0 0 0 2px var(--bg-canvas), 0 0 0 3.5px ${nodeColor}`
            : data.isFocusedSession && data.kind === 'root'
              ? `0 0 0 2px var(--bg-canvas), 0 0 0 3px ${nodeColor}`
              : hovered
                ? `0 0 0 2px var(--bg-canvas), 0 0 0 3px ${nodeColor}`
                : '0 0 0 2px var(--bg-canvas)',
        }}
      >
        {data.kind === 'subagent' && (
          <span
            className="pointer-events-none h-2 w-2 rounded-full"
            style={{ backgroundColor: nodeColor }}
          />
        )}
        {data.kind === 'cluster' && data.toolCount > 0 && (
          <span className="font-mono-data pointer-events-none absolute -top-2 -right-2 flex h-3.5 min-w-3.5 items-center justify-center rounded-full border border-[var(--border-ink)] bg-[var(--surface-tile)] px-1 text-[8px] font-semibold text-[var(--text-primary)]">
            {data.toolCount}
          </span>
        )}

        {data.kind === 'epoch' && data.turnCount && (
          <span className="font-mono-data pointer-events-none absolute inset-0 flex items-center justify-center text-[9px] font-bold text-[var(--text-primary)]">
            {data.turnCount}
          </span>
        )}
      </div>

      {hovered && (
        <div
          className="pointer-events-auto absolute bottom-full left-1/2 z-50 -translate-x-1/2 pb-2.5"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="dag-hover-card w-60 rounded border border-[var(--border-ink)] bg-[var(--surface-tile)] p-3 text-[var(--text-primary)] shadow-[0_12px_32px_rgba(0,0,0,0.22)]">
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5">
                <span
                  className="inline-block h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: nodeColor }}
                />
                <span className="font-mono-data truncate text-xs font-medium">
                  {data.label}
                </span>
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
                onClick={handleToggleCluster}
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

            {data.kind === 'epoch' && data.turnCount && (
              <button
                type="button"
                onClick={handleToggleEpoch}
                className="font-mono-data mt-2 flex w-full items-center justify-center gap-1 rounded border border-[var(--border-grid)] bg-[var(--surface-box)] px-2 py-1 text-[10px] text-[var(--text-primary)] transition-colors hover:border-[var(--border-ink)] hover:bg-[var(--surface-box-hover)]"
              >
                <CaretRight size={11} />
                <span>Expand {data.turnCount} turns</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
