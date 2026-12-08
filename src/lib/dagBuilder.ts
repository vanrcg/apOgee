import dagre from '@dagrejs/dagre';
import type { Edge, Node } from '@xyflow/react';
import type {
  SessionSnapshot,
  SessionStatus,
  StepEvent,
  TokenUsage,
  ToolCall,
} from '../types/telemetry';

export type LayoutDirection = 'TB' | 'LR';
export type StatusFilter = 'all' | SessionStatus;
export type DagNodeKind = 'root' | 'cluster' | 'tool' | 'subagent';

export interface DagNodeData extends Record<string, unknown> {
  kind: DagNodeKind;
  sessionId: string;
  label: string;
  subtitle: string;
  status: SessionStatus;
  stepIndex: number;
  durationMs: number | null;
  tokens: TokenUsage | null;
  toolCount: number;
  direction: LayoutDirection;
  isFocusedSession?: boolean;
  expanded?: boolean;
  clusterId?: string;
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  childSessionId?: string;
  isChildLive?: boolean;
  role?: string | null;
}

export interface BuildMultiSessionDagOptions {
  sessions: SessionSnapshot[];
  focusedSessionId: string | null;
  expandedClusters: Set<string>;
  direction: LayoutDirection;
  statusFilter: StatusFilter;
  toolQuery: string;
}

interface TurnCluster {
  id: string;
  turnNumber: number;
  stepIndex: number;
  stepIndices: Set<number>;
  label: string;
  status: SessionStatus;
  durationMs: number | null;
  tokens: TokenUsage;
  tools: Array<{
    stepIndex: number;
    status: SessionStatus;
    call: ToolCall;
    durationMs: number | null;
  }>;
}

const NODE_SIZES: Record<DagNodeKind, { width: number; height: number }> = {
  root: { width: 52, height: 52 },
  cluster: { width: 44, height: 44 },
  tool: { width: 36, height: 36 },
  subagent: { width: 46, height: 46 },
};

function stepToStatus(step: StepEvent): SessionStatus {
  const s = step.status.toUpperCase();
  if (s === 'RUNNING') return 'running';
  if (s === 'FAILED' || s === 'ERROR' || s === 'CANCELED') return 'failed';
  return 'done';
}

function groupIntoClusters(sessionId: string, steps: StepEvent[]): TurnCluster[] {
  const clusters: TurnCluster[] = [];
  let current: TurnCluster | null = null;

  for (const step of steps) {
    if (
      !current ||
      step.stepType.toUpperCase() === 'USER_INPUT' ||
      (step.stepType.toUpperCase() === 'PLANNER_RESPONSE' &&
        current.tools.length > 0)
    ) {
      const turnNumber = clusters.length + 1;
      const preview = step.content?.trim().slice(0, 34);
      current = {
        id: `cluster-${sessionId}-${turnNumber}`,
        turnNumber,
        stepIndex: step.stepIndex,
        stepIndices: new Set([step.stepIndex]),
        label: preview ? `Turn ${turnNumber} · ${preview}` : `Turn ${turnNumber}`,
        status: stepToStatus(step),
        durationMs: step.durationMs,
        tokens: { inputTokens: 0, cacheReadTokens: 0, outputTokens: 0 },
        tools: [],
      };
      clusters.push(current);
    }

    current.stepIndices.add(step.stepIndex);
    const st = stepToStatus(step);
    if (st === 'failed') current.status = 'failed';
    else if (st === 'running' && current.status !== 'failed') current.status = 'running';

    if (step.durationMs !== null) {
      current.durationMs = (current.durationMs ?? 0) + step.durationMs;
    }
    if (step.tokens) {
      current.tokens.inputTokens += step.tokens.inputTokens;
      current.tokens.cacheReadTokens += step.tokens.cacheReadTokens;
      current.tokens.outputTokens += step.tokens.outputTokens;
    }

    for (const call of step.toolCalls) {
      current.tools.push({
        stepIndex: step.stepIndex,
        status: st,
        call,
        durationMs: step.durationMs,
      });
    }
  }

  return clusters;
}

export function buildMultiSessionDag(options: BuildMultiSessionDagOptions): {
  nodes: Node<DagNodeData>[];
  edges: Edge[];
  clusterIds: string[];
} {
  const {
    sessions,
    focusedSessionId,
    expandedClusters,
    direction,
    statusFilter,
    toolQuery,
  } = options;
  const query = toolQuery.trim().toLowerCase();
  const liveById = new Map(sessions.map((s) => [s.id, s]));

  const rawNodes: Node<DagNodeData>[] = [];
  const rawEdges: Edge[] = [];
  const allClusterIds: string[] = [];
  const createdSubagentNodes = new Set<string>();

  for (const session of sessions) {
    const isFocused = session.id === focusedSessionId;
    const rootId = `root-${session.id}`;

    rawNodes.push({
      id: rootId,
      type: 'dagNode',
      position: { x: 0, y: 0 },
      data: {
        kind: 'root',
        sessionId: session.id,
        label: session.id.slice(0, 8),
        subtitle: `${session.surface.toUpperCase()} · ${session.model ?? 'agent'}`,
        status: session.status,
        stepIndex: session.steps[0]?.stepIndex ?? 0,
        durationMs: null,
        tokens: session.totalTokens,
        toolCount: session.steps.reduce((acc, s) => acc + s.toolCalls.length, 0),
        direction,
        isFocusedSession: isFocused,
      },
    });

    const clusters = groupIntoClusters(session.id, session.steps);
    let prevSpineId = rootId;

    for (const cluster of clusters) {
      allClusterIds.push(cluster.id);
      const matchesStatus = statusFilter === 'all' || cluster.status === statusFilter;
      const matchesQuery =
        !query ||
        cluster.label.toLowerCase().includes(query) ||
        cluster.tools.some((t) => t.call.name.toLowerCase().includes(query));

      if (!matchesStatus || !matchesQuery) continue;

      const expanded = expandedClusters.has(cluster.id);
      rawNodes.push({
        id: cluster.id,
        type: 'dagNode',
        position: { x: 0, y: 0 },
        data: {
          kind: 'cluster',
          sessionId: session.id,
          clusterId: cluster.id,
          label: cluster.label,
          subtitle: `${cluster.tools.length} tool${cluster.tools.length === 1 ? '' : 's'} · #${cluster.stepIndex}`,
          status: cluster.status,
          stepIndex: cluster.stepIndex,
          durationMs: cluster.durationMs,
          tokens: cluster.tokens,
          toolCount: cluster.tools.length,
          direction,
          isFocusedSession: isFocused,
          expanded,
        },
      });

      rawEdges.push({
        id: `e-${prevSpineId}-${cluster.id}`,
        source: prevSpineId,
        target: cluster.id,
        type: 'smoothstep',
        animated: cluster.status === 'running',
        data: { sessionId: session.id },
      });
      prevSpineId = cluster.id;

      if (expanded) {
        cluster.tools.forEach((tool, idx) => {
          if (query && !tool.call.name.toLowerCase().includes(query)) return;
          const toolId = `tool-${session.id}-${tool.stepIndex}-${idx}`;
          rawNodes.push({
            id: toolId,
            type: 'dagNode',
            position: { x: 0, y: 0 },
            data: {
              kind: 'tool',
              sessionId: session.id,
              label: tool.call.name,
              subtitle: `Step #${tool.stepIndex}`,
              status: tool.status,
              stepIndex: tool.stepIndex,
              durationMs: tool.durationMs,
              tokens: null,
              toolCount: 0,
              direction,
              isFocusedSession: isFocused,
              toolName: tool.call.name,
              toolArgs: tool.call.args,
            },
          });
          rawEdges.push({
            id: `e-${cluster.id}-${toolId}`,
            source: cluster.id,
            target: toolId,
            type: 'smoothstep',
            animated: tool.status === 'running',
            data: { sessionId: session.id },
          });
        });
      }

      const clusterSubagents = session.subagentEdges.filter((edge) =>
        cluster.stepIndices.has(edge.stepIndex)
      );
      for (const sub of clusterSubagents) {
        const childLive = liveById.get(sub.childSessionId);
        if (childLive) {
          // Wire directly to the live child session's root node (zero duplicate node!)
          rawEdges.push({
            id: `e-${cluster.id}-root-${childLive.id}`,
            source: cluster.id,
            target: `root-${childLive.id}`,
            type: 'smoothstep',
            animated: childLive.status === 'running',
            style: { strokeDasharray: '4 3' },
            data: { sessionId: session.id, targetSessionId: childLive.id },
          });
          continue;
        }

        if (statusFilter !== 'all' && statusFilter !== 'done') continue;
        const subId = `subagent-${sub.childSessionId}`;
        if (!createdSubagentNodes.has(subId)) {
          createdSubagentNodes.add(subId);
          rawNodes.push({
            id: subId,
            type: 'dagNode',
            position: { x: 0, y: 0 },
            data: {
              kind: 'subagent',
              sessionId: session.id,
              label:
                sub.role ??
                sub.typeName ??
                `Subagent ${sub.childSessionId.slice(0, 6)}`,
              subtitle: `${sub.childSessionId.slice(0, 8)} · linked`,
              status: 'done',
              stepIndex: sub.stepIndex,
              durationMs: null,
              tokens: null,
              toolCount: 0,
              direction,
              isFocusedSession: isFocused,
              childSessionId: sub.childSessionId,
              isChildLive: false,
              role: sub.role,
            },
          });
        }
        rawEdges.push({
          id: `e-${cluster.id}-${subId}`,
          source: cluster.id,
          target: subId,
          type: 'smoothstep',
          style: { strokeDasharray: '4 3' },
          data: { sessionId: session.id },
        });
      }
    }
  }

  // Partition into connected components so independent session constellations never overlap
  const adj = new Map<string, string[]>();
  for (const node of rawNodes) adj.set(node.id, []);
  for (const edge of rawEdges) {
    adj.get(edge.source)?.push(edge.target);
    adj.get(edge.target)?.push(edge.source);
  }

  const visited = new Set<string>();
  const nodeById = new Map(rawNodes.map((n) => [n.id, n]));
  const positioned = new Map<string, { x: number; y: number }>();
  let offsetPrimary = 0;
  const COMPONENT_GAP = 110;

  for (const seed of rawNodes) {
    if (visited.has(seed.id)) continue;
    const compIds: string[] = [];
    const queue = [seed.id];
    visited.add(seed.id);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      compIds.push(curr);
      for (const nxt of adj.get(curr) ?? []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }

    const compSet = new Set(compIds);
    const graph = new dagre.graphlib.Graph();
    graph.setDefaultEdgeLabel(() => ({}));
    graph.setGraph({ rankdir: direction, nodesep: 58, ranksep: 68, edgesep: 28 });

    for (const id of compIds) {
      const node = nodeById.get(id)!;
      graph.setNode(id, { ...NODE_SIZES[node.data.kind] });
    }
    for (const edge of rawEdges) {
      if (compSet.has(edge.source) && compSet.has(edge.target)) {
        graph.setEdge(edge.source, edge.target);
      }
    }

    dagre.layout(graph);

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const localPos = new Map<string, { x: number; y: number }>();

    for (const id of compIds) {
      const node = nodeById.get(id)!;
      const size = NODE_SIZES[node.data.kind];
      const p = graph.node(id);
      const x = Math.round(p.x - size.width / 2);
      const y = Math.round(p.y - size.height / 2);
      localPos.set(id, { x, y });
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + size.width);
      maxY = Math.max(maxY, y + size.height);
    }

    const compWidth = Math.max(1, maxX - minX);
    const compHeight = Math.max(1, maxY - minY);

    for (const [id, p] of localPos.entries()) {
      const shifted =
        direction === 'TB'
          ? { x: p.x - minX + offsetPrimary, y: p.y - minY }
          : { x: p.x - minX, y: p.y - minY + offsetPrimary };
      positioned.set(id, shifted);
    }

    offsetPrimary += (direction === 'TB' ? compWidth : compHeight) + COMPONENT_GAP;
  }

  const nodes = rawNodes.map((node) => ({
    ...node,
    position: positioned.get(node.id) ?? { x: 0, y: 0 },
  }));

  return { nodes, edges: rawEdges, clusterIds: allClusterIds };
}
