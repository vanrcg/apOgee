import { useCallback, useMemo, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  type NodeMouseHandler,
  type NodeProps,
} from '@xyflow/react';
import { ArrowsOut, FlowArrow } from '@phosphor-icons/react';
import {
  buildSessionDag,
  type DagNodeData,
  type LayoutDirection,
  type StatusFilter,
} from '../../lib/dagBuilder';
import type { SessionSnapshot } from '../../types/telemetry';
import { DagDetailDrawer } from './DagDetailDrawer';
import { DagNodeCard, type ApogeeDagNode } from './DagNodes';

interface DagCanvasProps {
  session: SessionSnapshot;
  allSessions: SessionSnapshot[];
  onInspectStep: (stepIndex: number) => void;
  onSelectSession: (sessionId: string) => void;
}

const STATUS_OPTIONS: StatusFilter[] = ['all', 'running', 'done', 'failed'];

export function DagCanvas({
  session,
  allSessions,
  onInspectStep,
  onSelectSession,
}: DagCanvasProps) {
  const [direction, setDirection] = useState<LayoutDirection>('TB');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [toolQuery, setToolQuery] = useState('');
  const [expandedClusters, setExpandedClusters] = useState<Set<string>>(() => new Set());
  const [selectedNode, setSelectedNode] = useState<DagNodeData | null>(null);

  const toggleCluster = useCallback((clusterId: string) => {
    setExpandedClusters((prev) => {
      const next = new Set(prev);
      if (next.has(clusterId)) next.delete(clusterId);
      else next.add(clusterId);
      return next;
    });
  }, []);

  const { nodes, edges, clusterIds } = useMemo(
    () =>
      buildSessionDag({
        session,
        allSessions,
        expandedClusters,
        direction,
        statusFilter,
        toolQuery,
      }),
    [session, allSessions, expandedClusters, direction, statusFilter, toolQuery]
  );

  const nodeTypes = useMemo(
    () => ({
      dagNode: (props: NodeProps<ApogeeDagNode>) => (
        <DagNodeCard {...props} onToggleCluster={toggleCluster} />
      ),
    }),
    [toggleCluster]
  );

  const handleNodeClick: NodeMouseHandler<ApogeeDagNode> = useCallback((_, node) => {
    setSelectedNode(node.data);
  }, []);

  const allExpanded = clusterIds.length > 0 && expandedClusters.size >= clusterIds.length;
  const handleToggleAll = () => {
    setExpandedClusters(allExpanded ? new Set() : new Set(clusterIds));
  };

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      <div className="relative flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-grid)] bg-[var(--surface-tile)] px-3 py-2">
          <div className="flex items-center gap-1.5">
            {STATUS_OPTIONS.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`font-mono-data rounded px-2 py-1 text-[11px] transition-colors ${
                  statusFilter === st
                    ? 'border border-[var(--border-strong)] bg-[var(--surface-box)] text-[var(--text-primary)]'
                    : 'border border-transparent text-[var(--text-muted)] hover:bg-[var(--surface-box)]'
                }`}
              >
                {st}
              </button>
            ))}

            <input
              type="text"
              value={toolQuery}
              onChange={(e) => setToolQuery(e.target.value)}
              placeholder="filter tool..."
              className="font-mono-data ml-1 w-36 rounded border border-[var(--border-grid)] bg-[var(--surface-box)] px-2 py-1 text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleAll}
              className="font-mono-data flex items-center gap-1 rounded border border-[var(--border-grid)] bg-[var(--surface-box)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-ink)]"
            >
              <ArrowsOut size={12} />
              <span>{allExpanded ? 'collapse tools' : 'expand tools'}</span>
            </button>

            <button
              type="button"
              onClick={() => setDirection((d) => (d === 'TB' ? 'LR' : 'TB'))}
              className="font-mono-data flex items-center gap-1 rounded border border-[var(--border-grid)] bg-[var(--surface-box)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-ink)]"
            >
              <FlowArrow size={12} />
              <span>layout: {direction}</span>
            </button>
          </div>
        </div>

        <div className="flex-1">
          <ReactFlow
            nodes={nodes as ApogeeDagNode[]}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodeClick={handleNodeClick}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            proOptions={{ hideAttribution: true }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={24}
              size={1.25}
              color="var(--dot-base)"
            />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
      </div>

      <DagDetailDrawer
        node={selectedNode}
        onClose={() => setSelectedNode(null)}
        onInspectStep={onInspectStep}
        onSelectSession={onSelectSession}
      />
    </div>
  );
}
