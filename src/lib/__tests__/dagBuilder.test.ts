import { describe, expect, it } from 'vitest';
import { buildSessionDag } from '../dagBuilder';
import type { SessionSnapshot } from '../../types/telemetry';

function makeFixtureSession(): SessionSnapshot {
  return {
    id: 'parent-session-001',
    surface: 'cli',
    transcriptPath: 'transcript.jsonl',
    fullTranscriptPath: 'transcript_full.jsonl',
    status: 'running',
    lastActivityMs: 1_000_000,
    startedAtMs: 990_000,
    activeTool: 'read_file',
    model: 'gemini-4',
    totalTokens: { inputTokens: 500, cacheReadTokens: 200, outputTokens: 120 },
    subagentEdges: [
      {
        parentSessionId: 'parent-session-001',
        childSessionId: 'child-sub-999',
        stepIndex: 1,
        role: 'Codebase Researcher',
        typeName: 'research',
      },
    ],
    steps: [
      {
        stepIndex: 0,
        source: 'USER_EXPLICIT',
        stepType: 'USER_INPUT',
        status: 'DONE',
        createdAt: '2026-12-08T10:00:00Z',
        timestampMs: 990_000,
        durationMs: null,
        model: null,
        tokens: null,
        thinking: null,
        content: 'Inspect architecture',
        toolCalls: [],
        truncatedFields: [],
      },
      {
        stepIndex: 1,
        source: 'MODEL',
        stepType: 'PLANNER_RESPONSE',
        status: 'DONE',
        createdAt: '2026-12-08T10:00:02Z',
        timestampMs: 992_000,
        durationMs: 2000,
        model: 'gemini-4',
        tokens: { inputTokens: 500, cacheReadTokens: 200, outputTokens: 120 },
        thinking: null,
        content: null,
        toolCalls: [
          { name: 'read_file', args: { Path: 'src/App.tsx' } },
          { name: 'invoke_subagent', args: { Role: 'Codebase Researcher' } },
        ],
        truncatedFields: [],
      },
    ],
  };
}

describe('buildSessionDag', () => {
  it('builds root, cluster, and subagent nodes with non-overlapping coordinates', () => {
    const session = makeFixtureSession();
    const { nodes, edges, clusterIds } = buildSessionDag({
      session,
      allSessions: [session],
      expandedClusters: new Set(),
      direction: 'TB',
      statusFilter: 'all',
      toolQuery: '',
    });

    expect(clusterIds).toEqual(['cluster-1']);
    expect(nodes.map((n) => n.data.kind)).toEqual(['root', 'cluster', 'subagent']);
    expect(edges).toHaveLength(2);
    expect(edges[1].target).toBe('subagent-child-sub-999');

    const coords = new Set(nodes.map((n) => `${n.position.x},${n.position.y}`));
    expect(coords.size).toBe(nodes.length);
  });

  it('expands cluster into individual tool nodes and filters by toolQuery', () => {
    const session = makeFixtureSession();
    const expanded = buildSessionDag({
      session,
      allSessions: [session],
      expandedClusters: new Set(['cluster-1']),
      direction: 'LR',
      statusFilter: 'all',
      toolQuery: 'read_file',
    });

    const toolNodes = expanded.nodes.filter((n) => n.data.kind === 'tool');
    expect(toolNodes).toHaveLength(1);
    expect(toolNodes[0].data.label).toBe('read_file');
  });
});
