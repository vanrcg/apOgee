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
import { ArrowCounterClockwise, ArrowsOut, Crosshair } from '@phosphor-icons/react';
import type { Theme } from '../../hooks/useTheme';
import {
  buildMultiSessionDag,
  type DagNodeData,
  type StatusFilter,
} from '../../lib/dagBuilder';
import { stepForceSimulation, type ForceBody } from '../../lib/dagForce';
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
const SLEEP_THRESHOLD = 0.14;

function DagCanvasInner({
  sessions,
  focusedSessionId,
  theme,
  onInspectStep,
  onSelectSession,
}: DagCanvasProps) {
  const { fitView } = useReactFlow();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [toolQuery, setToolQuery] = useState('');
  const [expandedClusters, setExpandedClusters] = useState<Set<string>>(() => new Set());
  const [expandedEpochs, setExpandedEpochs] = useState<Set<string>>(() => new Set());
  const [selectedNode, setSelectedNode] = useState<DagNodeData | null>(null);
  const [hoveredSessionId, setHoveredSessionId] = useState<string | null>(null);

  const bodiesRef = useRef<Map<string, ForceBody>>(new Map());
  const rafRef = useRef<number | null>(null);
  const draggingIdRef = useRef<string | null>(null);

  const toggleCluster = useCallback((clusterId: string) => {
    setExpandedClusters((prev) => {
      const next = new Set(prev);
      if (next.has(clusterId)) next.delete(clusterId);
      else next.add(clusterId);
      return next;
    });
  }, []);

  const toggleEpoch = useCallback((epochId: string) => {
    setExpandedEpochs((prev) => {
      const next = new Set(prev);
      if (next.has(epochId)) next.delete(epochId);
      else next.add(epochId);
      return next;
    });
  }, []);

  const layoutResult = useMemo(
    () =>
      buildMultiSessionDag({
        sessions,
        focusedSessionId,
        expandedClusters,
        expandedEpochs,
        statusFilter,
        toolQuery,
      }),
    [sessions, focusedSessionId, expandedClusters, expandedEpochs, statusFilter, toolQuery]
  );

  const linksRef = useRef(layoutResult.links);
  linksRef.current = layoutResult.links;

  const [nodes, setNodes, onNodesChange] = useNodesState<ApogeeDagNode>(
    layoutResult.nodes as ApogeeDagNode[]
  );

  const wakePhysics = useCallback(() => {
    if (rafRef.current !== null) return;

    const tick = () => {
      const bodies = Array.from(bodiesRef.current.values());
      const maxSpeed = stepForceSimulation(bodies, linksRef.current);

      setNodes((prev) =>
        prev.map((node) => {
          const body = bodiesRef.current.get(node.id);
          if (!body) return node;
          return {
            ...node,
            position: { x: Math.round(body.x), y: Math.round(body.y) },
          };
        })
      );

      if (draggingIdRef.current !== null || maxSpeed > SLEEP_THRESHOLD) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [setNodes]);

  // Sync physics bodies whenever graph topology changes & assign per-session gravity anchors
  useEffect(() => {
    const sessionAnchors = new Map<string, { x: number; y: number }>();
    for (const node of layoutResult.nodes) {
      if (node.data.kind === 'root') {
        sessionAnchors.set(node.data.sessionId, {
          x: node.position.x,
          y: node.position.y,
        });
      }
    }

    const nextBodies = new Map<string, ForceBody>();
    for (const node of layoutResult.nodes) {
      const anchor = sessionAnchors.get(node.data.sessionId) ?? { x: 0, y: 0 };
      const existing = bodiesRef.current.get(node.id);
      if (existing) {
        existing.anchorX = anchor.x;
        existing.anchorY = anchor.y;
        nextBodies.set(node.id, existing);
      } else {
        nextBodies.set(node.id, {
          id: node.id,
          x: node.position.x,
          y: node.position.y,
          vx: 0,
          vy: 0,
          anchorX: anchor.x,
          anchorY: anchor.y,
        });
      }
    }
    bodiesRef.current = nextBodies;

    setNodes(
      (layoutResult.nodes as ApogeeDagNode[]).map((node) => {
        const b = nextBodies.get(node.id)!;
        return { ...node, position: { x: Math.round(b.x), y: Math.round(b.y) } };
      })
    );

    wakePhysics();
  }, [layoutResult.nodes, setNodes, wakePhysics]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  const handleNodeDragStart: OnNodeDrag<ApogeeDagNode> = useCallback(
    (_, node) => {
      draggingIdRef.current = node.id;
      const body = bodiesRef.current.get(node.id);
      if (body) {
        body.pinned = true;
        body.x = node.position.x;
        body.y = node.position.y;
        body.vx = 0;
        body.vy = 0;
      }
      wakePhysics();
    },
    [wakePhysics]
  );

  const handleNodeDrag: OnNodeDrag<ApogeeDagNode> = useCallback(
    (_, node) => {
      const body = bodiesRef.current.get(node.id);
      if (body) {
        body.pinned = true;
        body.x = node.position.x;
        body.y = node.position.y;
        body.vx = 0;
        body.vy = 0;
      }
      wakePhysics();
    },
    [wakePhysics]
  );

  const handleNodeDragStop: OnNodeDrag<ApogeeDagNode> = useCallback(
    (_, node) => {
      draggingIdRef.current = null;
      const body = bodiesRef.current.get(node.id);
      if (body) {
        body.pinned = false;
        body.x = node.position.x;
        body.y = node.position.y;
      }
      wakePhysics();
    },
    [wakePhysics]
  );

  const handleResetLayout = () => {
    const sessionAnchors = new Map<string, { x: number; y: number }>();
    for (const node of layoutResult.nodes) {
      if (node.data.kind === 'root') {
        sessionAnchors.set(node.data.sessionId, {
          x: node.position.x,
          y: node.position.y,
        });
      }
    }
    bodiesRef.current.clear();
    for (const node of layoutResult.nodes) {
      const anchor = sessionAnchors.get(node.data.sessionId) ?? { x: 0, y: 0 };
      bodiesRef.current.set(node.id, {
        id: node.id,
        x: node.position.x,
        y: node.position.y,
        vx: 0,
        vy: 0,
        anchorX: anchor.x,
        anchorY: anchor.y,
      });
    }
    wakePhysics();
    void fitView({ duration: 360, padding: 0.25 });
  };

  // Smoothly pan/zoom to focused session when clicked in sidebar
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
          onToggleEpoch={toggleEpoch}
        />
      ),
    }),
    [hoveredSessionId, toggleCluster, toggleEpoch]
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
              onClick={() => void fitView({ duration: 360, padding: 0.25 })}
              className="font-mono-data flex items-center gap-1 rounded border border-[var(--border-grid)] bg-[var(--surface-box)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-ink)]"
            >
              <Crosshair size={12} />
              <span>re-center</span>
            </button>

            <button
              type="button"
              onClick={handleResetLayout}
              className="font-mono-data flex items-center gap-1 rounded border border-[var(--border-grid)] bg-[var(--surface-box)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-ink)]"
            >
              <ArrowCounterClockwise size={12} />
              <span>reset physics</span>
            </button>

            <button
              type="button"
              onClick={handleToggleAll}
              className="font-mono-data flex items-center gap-1 rounded border border-[var(--border-grid)] bg-[var(--surface-box)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-ink)]"
            >
              <ArrowsOut size={12} />
              <span>{allExpanded ? 'collapse tools' : 'expand tools'}</span>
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
              <span className="h-2.5 w-2.5 rounded-full border-2 border-[var(--node-cluster)] bg-[var(--surface-tile)]" />
              Batch
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--node-tool)]" />
              Tool
            </span>
            <span className="flex items-center gap-1.5">
              <span className="flex h-2.5 w-2.5 items-center justify-center rounded-full border border-[var(--node-subagent)] bg-[var(--surface-tile)]">
                <span className="h-1 w-1 rounded-full bg-[var(--node-subagent)]" />
              </span>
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
