import { describe, expect, it } from 'vitest';
import { buildMultiSessionDag } from '../dagBuilder';
import type { SessionSnapshot, StepEvent } from '../../types/telemetry';

function makeFixtureSession(id: string, childId?: string, turnCount = 1): SessionSnapshot {
  const steps: StepEvent[] = [];
  let idx = 0;
  for (let t = 0; t < turnCount; t++) {
    steps.push({
      stepIndex: idx++,
      source: 'USER_EXPLICIT',
      stepType: 'USER_INPUT',
      status: 'DONE',
      createdAt: '2026-12-08T10:00:00Z',
      timestampMs: 990_000 + t * 2000,
      durationMs: null,
      model: null,
      tokens: null,
      thinking: null,
      content: `Turn prompt ${t + 1}`,
      toolCalls: [],
      truncatedFields: [],
    });
    steps.push({
      stepIndex: idx++,
      source: 'MODEL',
      stepType: 'PLANNER_RESPONSE',
      status: 'DONE',
      createdAt: '2026-12-08T10:00:02Z',
      timestampMs: 991_000 + t * 2000,
      durationMs: 1000,
      model: 'gemini-4',
      tokens: { inputTokens: 100, cacheReadTokens: 50, outputTokens: 25 },
      thinking: null,
      content: null,
      toolCalls:
        t === 0 && childId
          ? [
              { name: 'read_file', args: { Path: 'src/App.tsx' } },
              { name: 'invoke_subagent', args: { Role: 'Codebase Researcher' } },
            ]
          : [{ name: 'read_file', args: { Path: 'src/App.tsx' } }],
      truncatedFields: [],
    });
  }

  return {
    id,
    surface: 'cli',
    transcriptPath: 'transcript.jsonl',
    fullTranscriptPath: 'transcript_full.jsonl',
    status: 'running',
    lastActivityMs: 1_000_000,
    startedAtMs: 990_000,
    activeTool: 'read_file',
    model: 'gemini-4',
    totalTokens: { inputTokens: 500, cacheReadTokens: 200, outputTokens: 120 },
    subagentEdges: childId
      ? [
          {
            parentSessionId: id,
            childSessionId: childId,
            stepIndex: 1,
            role: 'Codebase Researcher',
            typeName: 'research',
          },
        ]
      : [],
    steps,
  };
}

describe('buildMultiSessionDag', () => {
  it('renders multiple sessions with straight edges and wires live children without duplicates', () => {
    const parent = makeFixtureSession('parent-001', 'child-999');
    const child = makeFixtureSession('child-999');
    const independent = makeFixtureSession('solo-777');

    const { nodes, edges, links } = buildMultiSessionDag({
      sessions: [parent, child, independent],
      focusedSessionId: parent.id,
      expandedClusters: new Set(),
      expandedEpochs: new Set(),
      statusFilter: 'all',
      toolQuery: '',
    });

    expect(nodes.filter((n) => n.data.kind === 'root')).toHaveLength(3);
    expect(nodes.filter((n) => n.data.kind === 'subagent')).toHaveLength(0);
    expect(edges.every((e) => e.type === 'straight')).toBe(true);
    expect(edges.some((e) => e.target === 'root-child-999')).toBe(true);
    expect(links).toHaveLength(edges.length);
  });

  it('buckets 150-turn sessions into Epoch Batch nodes + 16 live tail turns and unfolds on expand', () => {
    const huge = makeFixtureSession('huge-150', undefined, 150);

    const compacted = buildMultiSessionDag({
      sessions: [huge],
      focusedSessionId: huge.id,
      expandedClusters: new Set(),
      expandedEpochs: new Set(),
      statusFilter: 'all',
      toolQuery: '',
    });

    const epochs = compacted.nodes.filter((n) => n.data.kind === 'epoch');
    const tailClusters = compacted.nodes.filter((n) => n.data.kind === 'cluster');
    // 150 - 16 = 134 older turns -> ceil(134 / 20) = 7 epoch batch nodes
    expect(epochs).toHaveLength(7);
    expect(tailClusters).toHaveLength(16);

    // Expanding first epoch unfolds its 20 turns
    const expanded = buildMultiSessionDag({
      sessions: [huge],
      focusedSessionId: huge.id,
      expandedClusters: new Set(),
      expandedEpochs: new Set([epochs[0].id]),
      statusFilter: 'all',
      toolQuery: '',
    });

    expect(expanded.nodes.filter((n) => n.data.kind === 'epoch')).toHaveLength(6);
    expect(expanded.nodes.filter((n) => n.data.kind === 'cluster')).toHaveLength(36);
  });
});
