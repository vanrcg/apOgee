import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  useReactFlow,
  type NodeMouseHandler,
  type NodeProps,
  type OnNodeDrag,
} from '@xyflow/react';
import { ArrowCounterClockwise, ArrowsOut, FlowArrow } from '@phosphor-icons/react';
import type { Theme } from '../../hooks/useTheme';
import {
  buildMultiSessionDag,
  type DagNodeData,
  type LayoutDirection,
  type StatusFilter,
} from '../../lib/dagBuilder';
import { applyElasticDrag } from '../../lib/dagForce';
import type { SessionSnapshot } from '../../types/telemetry';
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

  const pinnedPositions = useRef<Map<string, { x: number; y: number }>>(new Map());
  const lastDragPos = useRef<Map<string, { x: number; y: number }>>(new Map());

  const toggleCluster = useCallback((clusterId: string) => {
    setExpandedClusters((prev) => {
      const next = new Set(prev);
      if (next.has(clusterId)) next.delete(clusterId);
      else next.add(clusterId);
      return next;
    });
  }, []);

  const layoutResult = useMemo(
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

  const [nodes, setNodes, onNodesChange] = useNodesState<ApogeeDagNode>(
    layoutResult.nodes as ApogeeDagNode[]
  );

  // Sync incoming live updates while preserving user-dragged positions
  useEffect(() => {
    setNodes(
      (layoutResult.nodes as ApogeeDagNode[]).map((node) => {
        const pinned = pinnedPositions.current.get(node.id);
        return pinned ? { ...node, position: pinned } : node;
      })
    );
  }, [layoutResult.nodes, setNodes]);

  const handleNodeDragStart: OnNodeDrag<ApogeeDagNode> = useCallback((_, node) => {
    lastDragPos.current.set(node.id, { ...node.position });
  }, []);

  const handleNodeDrag: OnNodeDrag<ApogeeDagNode> = useCallback(
    (_, dragged) => {
      const prev = lastDragPos.current.get(dragged.id) ?? dragged.position;
      const dx = dragged.position.x - prev.x;
      const dy = dragged.position.y - prev.y;
      lastDragPos.current.set(dragged.id, { ...dragged.position });
      pinnedPositions.current.set(dragged.id, { ...dragged.position });

      if (dx === 0 && dy === 0) return;

      setNodes((curr) => {
        const relaxed = applyElasticDrag(curr, {
          draggedId: dragged.id,
          dx,
          dy,
          edges: layoutResult.edges,
          minDistance: 56,
        });
        for (const n of relaxed) {
          pinnedPositions.current.set(n.id, n.position);
        }
        return relaxed;
      });
    },
    [layoutResult.edges, setNodes]
  );

  const handleNodeDragStop: OnNodeDrag<ApogeeDagNode> = useCallback((_, node) => {
    pinnedPositions.current.set(node.id, { ...node.position });
  }, []);

  const handleResetLayout = () => {
    pinnedPositions.current.clear();
    setNodes(layoutResult.nodes as ApogeeDagNode[]);
    void fitView({ duration: 320, padding: 0.25 });
  };

  // Smoothly pan/zoom to the focused session when clicked in the sidebar
  useEffect(() => {
    if (!focusedSessionId) return;
    const sessionNodeIds = layoutResult.nodes
      .filter((n) => n.data.sessionId === focusedSessionId)
      .map((n) => ({ id: n.id }));
    if (sessionNodeIds.length > 0) {
      void fitView({ nodes: sessionNodeIds, duration: 380, padding: 0.35 });
    }
  }, [focusedSessionId, fitView]);

  const styledEdges = useMemo(() => {
    if (!hoveredSessionId) return layoutResult.edges;
    return layoutResult.edges.map((edge) => {
      const edgeSession = edge.data as
        | { sessionId?: string; targetSessionId?: string }
        | undefined;
      const related =
        edgeSession?.sessionId === hoveredSessionId ||
        edgeSession?.targetSessionId === hoveredSessionId;
      return {
        ...edge,
        style: {
          ...edge.style,
          opacity: related ? 1 : 0.14,
          transition: 'opacity 180ms ease-out',
        },
      };
    });
  }, [layoutResult.edges, hoveredSessionId]);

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

  const allExpanded =
    layoutResult.clusterIds.length > 0 &&
    expandedClusters.size >= layoutResult.clusterIds.length;

  const handleToggleAll = () => {
    setExpandedClusters(allExpanded ? new Set() : new Set(layoutResult.clusterIds));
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
              onClick={handleResetLayout}
              className="font-mono-data flex items-center gap-1 rounded border border-[var(--border-grid)] bg-[var(--surface-box)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-ink)]"
            >
              <ArrowCounterClockwise size={12} />
              <span>reset layout</span>
            </button>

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
              onClick={() => {
                pinnedPositions.current.clear();
                setDirection((d) => (d === 'TB' ? 'LR' : 'TB'));
              }}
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
            nodes={nodes}
            edges={styledEdges}
            nodeTypes={nodeTypes}
            nodesDraggable
            onNodesChange={onNodesChange}
            onNodeDragStart={handleNodeDragStart}
            onNodeDrag={handleNodeDrag}
            onNodeDragStop={handleNodeDragStop}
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
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--node-root)]" />
              Root
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[var(--node-cluster)]" />
              Turn
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--node-tool)]" />
              Tool
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[var(--node-subagent)]" />
              Subagent
            </span>
            <span className="h-3 w-px bg-[var(--border-grid)]" />
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[var(--status-failed)]" />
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
