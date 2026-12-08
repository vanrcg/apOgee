import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type NodeMouseHandler,
  type NodeProps,
} from '@xyflow/react';
import { ArrowsOut, Cpu, FlowArrow, GitFork, Wrench } from '@phosphor-icons/react';
import type { Theme } from '../../hooks/useTheme';
import {
  buildMultiSessionDag,
  type DagNodeData,
  type LayoutDirection,
  type StatusFilter,
} from '../../lib/dagBuilder';
import type { SessionSnapshot } from '../../types/telemetry';
import { OrbitalApexGlyph } from '../OrbitalApexGlyph';
import { StatusDot } from '../StatusDot';
import { DagDetailDrawer } from './DagDetailDrawer';
import { DagNodeCard, type ApogeeDagNode } from './DagNodes';

interface DagCanvasProps {
  sessions: SessionSnapshot[];
  focusedSessionId: string | null;
  theme: Theme;
  onInspectStep: (stepIndex: number) => void;
  onSelectSession: (sessionId: string) => void;
}

const STATUS_OPTIONS: StatusFilter[] = ['all', 'running', 'done', 'failed'];

function DagCanvasInner({
  sessions,
  focusedSessionId,
  theme,
  onInspectStep,
  onSelectSession,
}: DagCanvasProps) {
  const { fitView } = useReactFlow();
  const [direction, setDirection] = useState<LayoutDirection>('TB');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [toolQuery, setToolQuery] = useState('');
  const [expandedClusters, setExpandedClusters] = useState<Set<string>>(() => new Set());
  const [selectedNode, setSelectedNode] = useState<DagNodeData | null>(null);
  const [hoveredSessionId, setHoveredSessionId] = useState<string | null>(null);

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
      buildMultiSessionDag({
        sessions,
        focusedSessionId,
        expandedClusters,
        direction,
        statusFilter,
        toolQuery,
      }),
    [sessions, focusedSessionId, expandedClusters, direction, statusFilter, toolQuery]
  );

  // Smoothly pan/zoom to the focused session when clicked in the sidebar
  useEffect(() => {
    if (!focusedSessionId) return;
    const sessionNodeIds = nodes
      .filter((n) => n.data.sessionId === focusedSessionId)
      .map((n) => ({ id: n.id }));
    if (sessionNodeIds.length > 0) {
      void fitView({ nodes: sessionNodeIds, duration: 380, padding: 0.35 });
    }
  }, [focusedSessionId, fitView]);

  const styledEdges = useMemo(() => {
    if (!hoveredSessionId) return edges;
    return edges.map((edge) => {
      const edgeSession = (edge.data as { sessionId?: string; targetSessionId?: string } | undefined);
      const related =
        edgeSession?.sessionId === hoveredSessionId ||
        edgeSession?.targetSessionId === hoveredSessionId;
      return {
        ...edge,
        style: {
          ...edge.style,
          opacity: related ? 1 : 0.16,
          transition: 'opacity 180ms ease-out',
        },
      };
    });
  }, [edges, hoveredSessionId]);

  const nodeTypes = useMemo(
    () => ({
      dagNode: (props: NodeProps<ApogeeDagNode>) => (
        <DagNodeCard
          {...props}
          dimmed={
            hoveredSessionId !== null && props.data.sessionId !== hoveredSessionId
          }
          onToggleCluster={toggleCluster}
        />
      ),
    }),
    [hoveredSessionId, toggleCluster]
  );

  const handleNodeClick: NodeMouseHandler<ApogeeDagNode> = useCallback(
    (_, node) => {
      setSelectedNode(node.data);
      if (node.data.sessionId !== focusedSessionId) {
        onSelectSession(node.data.sessionId);
      }
    },
    [focusedSessionId, onSelectSession]
  );

  const handleNodeMouseEnter: NodeMouseHandler<ApogeeDagNode> = useCallback((_, node) => {
    setHoveredSessionId(node.data.sessionId);
  }, []);

  const handleNodeMouseLeave: NodeMouseHandler<ApogeeDagNode> = useCallback(() => {
    setHoveredSessionId(null);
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
            <span className="font-mono-data mr-1 text-[11px] text-[var(--text-muted)]">
              {sessions.length} session{sessions.length === 1 ? '' : 's'}
            </span>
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

        <div className="relative flex-1 bg-[var(--bg-canvas)]">
          <ReactFlow
            className={theme}
            nodes={nodes as ApogeeDagNode[]}
            edges={styledEdges}
            nodeTypes={nodeTypes}
            onNodeClick={handleNodeClick}
            onNodeMouseEnter={handleNodeMouseEnter}
            onNodeMouseLeave={handleNodeMouseLeave}
            fitView
            fitViewOptions={{ padding: 0.25 }}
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

          <div className="font-mono-data pointer-events-none absolute bottom-3 left-14 z-10 flex items-center gap-3 rounded border border-[var(--border-grid)] bg-[var(--surface-tile)]/95 px-2.5 py-1.5 text-[10px] text-[var(--text-muted)]">
            <span className="flex items-center gap-1">
              <OrbitalApexGlyph size={11} />
              Root
            </span>
            <span className="flex items-center gap-1">
              <Cpu size={11} />
              Turn
            </span>
            <span className="flex items-center gap-1">
              <Wrench size={11} />
              Tool
            </span>
            <span className="flex items-center gap-1">
              <GitFork size={11} />
              Subagent
            </span>
            <span className="h-3 w-px bg-[var(--border-grid)]" />
            <span className="flex items-center gap-1">
              <StatusDot status="running" />
              Running
            </span>
            <span className="flex items-center gap-1">
              <StatusDot status="done" />
              Done
            </span>
            <span className="flex items-center gap-1">
              <StatusDot status="failed" />
              Failed
            </span>
          </div>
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

export function DagCanvas(props: DagCanvasProps) {
  return (
    <ReactFlowProvider>
      <DagCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
