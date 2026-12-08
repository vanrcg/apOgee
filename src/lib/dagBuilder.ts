import type { Edge, Node } from '@xyflow/react';
import type {
  SessionSnapshot,
  SessionStatus,
  StepEvent,
  TokenUsage,
  ToolCall,
} from '../types/telemetry';
import type { ForceLink } from './dagForce';

export type StatusFilter = 'all' | SessionStatus;
export type DagNodeKind = 'root' | 'epoch' | 'cluster' | 'tool' | 'subagent';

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
  turnCount?: number;
  isFocusedSession?: boolean;
  expanded?: boolean;
  clusterId?: string;
  epochId?: string;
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
  expandedEpochs: Set<string>;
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

const BUCKET_THRESHOLD = 24;
const LIVE_TAIL_COUNT = 16;
const EPOCH_SIZE = 20;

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

function radialOffset(index: number, total: number, radius: number, phase = 0) {
  const angle = phase + (index / Math.max(total, 1)) * Math.PI * 2;
  return {
    x: Math.round(Math.cos(angle) * radius),
    y: Math.round(Math.sin(angle) * radius),
  };
}

export function buildMultiSessionDag(options: BuildMultiSessionDagOptions): {
  nodes: Node<DagNodeData>[];
  edges: Edge[];
  links: ForceLink[];
  clusterIds: string[];
} {
  const {
    sessions,
    focusedSessionId,
    expandedClusters,
    expandedEpochs,
    statusFilter,
    toolQuery,
  } = options;
  const query = toolQuery.trim().toLowerCase();
  const liveById = new Map(sessions.map((s) => [s.id, s]));

  const nodes: Node<DagNodeData>[] = [];
  const edges: Edge[] = [];
  const links: ForceLink[] = [];
  const allClusterIds: string[] = [];
  const createdSubagentNodes = new Set<string>();

  const sessionOrbitRadius = sessions.length <= 1 ? 0 : 140 + sessions.length * 18;

  sessions.forEach((session, sIdx) => {
    const isFocused = session.id === focusedSessionId;
    const rootId = `root-${session.id}`;
    const anchor =
      sessions.length <= 1
        ? { x: 0, y: 0 }
        : radialOffset(sIdx, sessions.length, sessionOrbitRadius, -Math.PI / 2);

    nodes.push({
      id: rootId,
      type: 'dagNode',
      position: anchor,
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
        isFocusedSession: isFocused,
      },
    });

    const clusters = groupIntoClusters(session.id, session.steps);
    const shouldBucket = clusters.length > BUCKET_THRESHOLD;
    const olderClusters = shouldBucket
      ? clusters.slice(0, clusters.length - LIVE_TAIL_COUNT)
      : [];
    const tailClusters = shouldBucket
      ? clusters.slice(clusters.length - LIVE_TAIL_COUNT)
      : clusters;

    const addEdgeAndLink = (
      id: string,
      source: string,
      target: string,
      restLength: number,
      opts?: { animated?: boolean; dashed?: boolean; targetSessionId?: string }
    ) => {
      edges.push({
        id,
        source,
        target,
        type: 'straight',
        animated: opts?.animated,
        style: opts?.dashed ? { strokeDasharray: '4 3' } : undefined,
        data: { sessionId: session.id, targetSessionId: opts?.targetSessionId },
      });
      links.push({ source, target, restLength });
    };

    let prevSpineId = rootId;
    let spineOrder = 0;

    const emitCluster = (cluster: TurnCluster, parentId: string, spawnCenter: { x: number; y: number }) => {
      allClusterIds.push(cluster.id);
      const matchesStatus = statusFilter === 'all' || cluster.status === statusFilter;
      const matchesQuery =
        !query ||
        cluster.label.toLowerCase().includes(query) ||
        cluster.tools.some((t) => t.call.name.toLowerCase().includes(query));

      if (!matchesStatus || !matchesQuery) return parentId;

      spineOrder++;
      const off = radialOffset(spineOrder, 12, 72 + (spineOrder % 3) * 18, sIdx);
      const pos = { x: spawnCenter.x + off.x, y: spawnCenter.y + off.y };
      const expanded = expandedClusters.has(cluster.id);

      nodes.push({
        id: cluster.id,
        type: 'dagNode',
        position: pos,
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
          isFocusedSession: isFocused,
          expanded,
        },
      });

      addEdgeAndLink(`e-${parentId}-${cluster.id}`, parentId, cluster.id, 68, {
        animated: cluster.status === 'running',
      });

      if (expanded) {
        cluster.tools.forEach((tool, idx) => {
          if (query && !tool.call.name.toLowerCase().includes(query)) return;
          const toolId = `tool-${session.id}-${tool.stepIndex}-${idx}`;
          const tOff = radialOffset(idx, cluster.tools.length, 46, spineOrder);
          nodes.push({
            id: toolId,
            type: 'dagNode',
            position: { x: pos.x + tOff.x, y: pos.y + tOff.y },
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
              isFocusedSession: isFocused,
              toolName: tool.call.name,
              toolArgs: tool.call.args,
            },
          });
          addEdgeAndLink(`e-${cluster.id}-${toolId}`, cluster.id, toolId, 48, {
            animated: tool.status === 'running',
          });
        });
      }

      const clusterSubagents = session.subagentEdges.filter((edge) =>
        cluster.stepIndices.has(edge.stepIndex)
      );
      for (const sub of clusterSubagents) {
        const childLive = liveById.get(sub.childSessionId);
        if (childLive) {
          addEdgeAndLink(
            `e-${cluster.id}-root-${childLive.id}`,
            cluster.id,
            `root-${childLive.id}`,
            105,
            {
              animated: childLive.status === 'running',
              dashed: true,
              targetSessionId: childLive.id,
            }
          );
          continue;
        }

        if (statusFilter !== 'all' && statusFilter !== 'done') continue;
        const subId = `subagent-${sub.childSessionId}`;
        if (!createdSubagentNodes.has(subId)) {
          createdSubagentNodes.add(subId);
          nodes.push({
            id: subId,
            type: 'dagNode',
            position: { x: pos.x + 88, y: pos.y - 36 },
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
              isFocusedSession: isFocused,
              childSessionId: sub.childSessionId,
              isChildLive: false,
              role: sub.role,
            },
          });
        }
        addEdgeAndLink(`e-${cluster.id}-${subId}`, cluster.id, subId, 86, {
          dashed: true,
        });
      }

      return cluster.id;
    };

    // Smart Phase Bucketing for large sessions (>24 turns)
    for (let i = 0; i < olderClusters.length; i += EPOCH_SIZE) {
      const batch = olderClusters.slice(i, i + EPOCH_SIZE);
      const first = batch[0];
      const last = batch[batch.length - 1];
      const epochId = `epoch-${session.id}-${first.turnNumber}-${last.turnNumber}`;
      const isEpochExpanded = expandedEpochs.has(epochId);

      if (isEpochExpanded) {
        for (const c of batch) {
          prevSpineId = emitCluster(c, prevSpineId, anchor);
        }
        continue;
      }

      const epochTokens: TokenUsage = {
        inputTokens: 0,
        cacheReadTokens: 0,
        outputTokens: 0,
      };
      let totalTools = 0;
      let totalDuration = 0;
      let epochStatus: SessionStatus = 'done';
      for (const c of batch) {
        totalTools += c.tools.length;
        totalDuration += c.durationMs ?? 0;
        epochTokens.inputTokens += c.tokens.inputTokens;
        epochTokens.cacheReadTokens += c.tokens.cacheReadTokens;
        epochTokens.outputTokens += c.tokens.outputTokens;
        if (c.status === 'failed') epochStatus = 'failed';
      }

      const matchesStatus = statusFilter === 'all' || epochStatus === statusFilter;
      const matchesQuery =
        !query ||
        batch.some(
          (c) =>
            c.label.toLowerCase().includes(query) ||
            c.tools.some((t) => t.call.name.toLowerCase().includes(query))
        );
      if (!matchesStatus || !matchesQuery) continue;

      spineOrder++;
      const off = radialOffset(spineOrder, 10, 82, sIdx);
      nodes.push({
        id: epochId,
        type: 'dagNode',
        position: { x: anchor.x + off.x, y: anchor.y + off.y },
        data: {
          kind: 'epoch',
          sessionId: session.id,
          epochId,
          label: `Turns ${first.turnNumber}–${last.turnNumber}`,
          subtitle: `${batch.length} turns · ${totalTools} tools`,
          status: epochStatus,
          stepIndex: first.stepIndex,
          durationMs: totalDuration || null,
          tokens: epochTokens,
          toolCount: totalTools,
          turnCount: batch.length,
          isFocusedSession: isFocused,
          expanded: false,
        },
      });
      addEdgeAndLink(`e-${prevSpineId}-${epochId}`, prevSpineId, epochId, 74);
      prevSpineId = epochId;
    }

    for (const cluster of tailClusters) {
      prevSpineId = emitCluster(cluster, prevSpineId, anchor);
    }
  });

  return { nodes, edges, links, clusterIds: allClusterIds };
}
