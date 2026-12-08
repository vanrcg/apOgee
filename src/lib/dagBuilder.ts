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
  label: string;
  subtitle: string;
  status: SessionStatus;
  stepIndex: number;
  durationMs: number | null;
  tokens: TokenUsage | null;
  toolCount: number;
  expanded?: boolean;
  clusterId?: string;
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  childSessionId?: string;
  isChildLive?: boolean;
  role?: string | null;
}

export interface BuildDagOptions {
  session: SessionSnapshot;
  allSessions: SessionSnapshot[];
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
  tools: Array<{ stepIndex: number; status: SessionStatus; call: ToolCall; durationMs: number | null }>;
}

const NODE_SIZES: Record<DagNodeKind, { width: number; height: number }> = {
  root: { width: 248, height: 78 },
  cluster: { width: 236, height: 74 },
  tool: { width: 206, height: 56 },
  subagent: { width: 236, height: 78 },
};

function stepToStatus(step: StepEvent): SessionStatus {
  const s = step.status.toUpperCase();
  if (s === 'RUNNING') return 'running';
  if (s === 'FAILED' || s === 'ERROR' || s === 'CANCELED') return 'failed';
  return 'done';
}

function groupIntoClusters(steps: StepEvent[]): TurnCluster[] {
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
        id: `cluster-${turnNumber}`,
        turnNumber,
        stepIndex: step.stepIndex,
        stepIndices: new Set([step.stepIndex]),
        label: preview ? `turn ${turnNumber} · ${preview}` : `turn ${turnNumber}`,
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

export function buildSessionDag(options: BuildDagOptions): {
  nodes: Node<DagNodeData>[];
  edges: Edge[];
  clusterIds: string[];
} {
  const { session, allSessions, expandedClusters, direction, statusFilter, toolQuery } =
    options;
  const query = toolQuery.trim().toLowerCase();
  const liveById = new Map(allSessions.map((s) => [s.id, s]));

  const rawNodes: Node<DagNodeData>[] = [];
  const rawEdges: Edge[] = [];

  const rootId = `root-${session.id}`;
  rawNodes.push({
    id: rootId,
    type: 'dagNode',
    position: { x: 0, y: 0 },
    data: {
      kind: 'root',
      label: `// ${session.id.slice(0, 8)}`,
      subtitle: `${session.surface} · ${session.model ?? 'agent'}`,
      status: session.status,
      stepIndex: session.steps[0]?.stepIndex ?? 0,
      durationMs: null,
      tokens: session.totalTokens,
      toolCount: session.steps.reduce((acc, s) => acc + s.toolCalls.length, 0),
    },
  });

  const clusters = groupIntoClusters(session.steps);
  const clusterIds = clusters.map((c) => c.id);
  let prevSpineId = rootId;

  for (const cluster of clusters) {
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
        clusterId: cluster.id,
        label: cluster.label,
        subtitle: `${cluster.tools.length} tool${cluster.tools.length === 1 ? '' : 's'} · #${cluster.stepIndex}`,
        status: cluster.status,
        stepIndex: cluster.stepIndex,
        durationMs: cluster.durationMs,
        tokens: cluster.tokens,
        toolCount: cluster.tools.length,
        expanded,
      },
    });

    rawEdges.push({
      id: `e-${prevSpineId}-${cluster.id}`,
      source: prevSpineId,
      target: cluster.id,
      animated: cluster.status === 'running',
    });
    prevSpineId = cluster.id;

    if (expanded) {
      cluster.tools.forEach((tool, idx) => {
        if (query && !tool.call.name.toLowerCase().includes(query)) return;
        const toolId = `tool-${cluster.id}-${tool.stepIndex}-${idx}`;
        rawNodes.push({
          id: toolId,
          type: 'dagNode',
          position: { x: 0, y: 0 },
          data: {
            kind: 'tool',
            label: tool.call.name,
            subtitle: `step #${tool.stepIndex}`,
            status: tool.status,
            stepIndex: tool.stepIndex,
            durationMs: tool.durationMs,
            tokens: null,
            toolCount: 0,
            toolName: tool.call.name,
            toolArgs: tool.call.args,
          },
        });
        rawEdges.push({
          id: `e-${cluster.id}-${toolId}`,
          source: cluster.id,
          target: toolId,
          animated: tool.status === 'running',
        });
      });
    }

    const clusterSubagents = session.subagentEdges.filter((edge) =>
      cluster.stepIndices.has(edge.stepIndex)
    );
    for (const sub of clusterSubagents) {
      const childLive = liveById.get(sub.childSessionId);
      const subStatus: SessionStatus = childLive?.status ?? 'done';
      if (statusFilter !== 'all' && subStatus !== statusFilter) continue;

      const subId = `subagent-${sub.childSessionId}`;
      rawNodes.push({
        id: subId,
        type: 'dagNode',
        position: { x: 0, y: 0 },
        data: {
          kind: 'subagent',
          label: sub.role ?? sub.typeName ?? `subagent ${sub.childSessionId.slice(0, 6)}`,
          subtitle: `${sub.childSessionId.slice(0, 8)}${childLive ? ` · ${childLive.steps.length} steps` : ' · linked'}`,
          status: subStatus,
          stepIndex: sub.stepIndex,
          durationMs: null,
          tokens: childLive?.totalTokens ?? null,
          toolCount: childLive?.steps.reduce((a, s) => a + s.toolCalls.length, 0) ?? 0,
          childSessionId: sub.childSessionId,
          isChildLive: Boolean(childLive),
          role: sub.role,
        },
      });
      rawEdges.push({
        id: `e-${cluster.id}-${subId}`,
        source: cluster.id,
        target: subId,
        animated: subStatus === 'running',
        style: { strokeDasharray: '4 3' },
      });
    }
  }

  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({ rankdir: direction, nodesep: 42, ranksep: 58 });

  for (const node of rawNodes) {
    const size = NODE_SIZES[node.data.kind];
    graph.setNode(node.id, size);
  }
  for (const edge of rawEdges) {
    graph.setEdge(edge.source, edge.target);
  }

  dagre.layout(graph);

  const nodes = rawNodes.map((node) => {
    const pos = graph.node(node.id);
    const size = NODE_SIZES[node.data.kind];
    return {
      ...node,
      position: {
        x: Math.round(pos.x - size.width / 2),
        y: Math.round(pos.y - size.height / 2),
      },
    };
  });

  return { nodes, edges: rawEdges, clusterIds };
}
