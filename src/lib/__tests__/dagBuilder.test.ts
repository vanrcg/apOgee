import { describe, expect, it } from 'vitest';
import { buildMultiSessionDag } from '../dagBuilder';
import type { SessionSnapshot } from '../../types/telemetry';

function makeFixtureSession(id: string, childId?: string): SessionSnapshot {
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

describe('buildMultiSessionDag', () => {
  it('renders multiple sessions simultaneously and wires live child sessions directly without duplicates', () => {
    const parent = makeFixtureSession('parent-001', 'child-999');
    const child = makeFixtureSession('child-999');
    const independent = makeFixtureSession('solo-777');

    const { nodes, edges } = buildMultiSessionDag({
      sessions: [parent, child, independent],
      focusedSessionId: parent.id,
      expandedClusters: new Set(),
      direction: 'TB',
      statusFilter: 'all',
      toolQuery: '',
    });

    const roots = nodes.filter((n) => n.data.kind === 'root');
    expect(roots).toHaveLength(3);
    // Zero duplicate offline subagent nodes when child-999 is already live
    expect(nodes.filter((n) => n.data.kind === 'subagent')).toHaveLength(0);
    expect(edges.some((e) => e.target === 'root-child-999')).toBe(true);

    const coords = new Set(nodes.map((n) => `${n.position.x},${n.position.y}`));
    expect(coords.size).toBe(nodes.length);
  });

  it('expands cluster into individual tool nodes and filters by toolQuery', () => {
    const parent = makeFixtureSession('parent-001', 'offline-sub-123');
    const expanded = buildMultiSessionDag({
      sessions: [parent],
      focusedSessionId: parent.id,
      expandedClusters: new Set(['cluster-parent-001-1']),
      direction: 'LR',
      statusFilter: 'all',
      toolQuery: 'read_file',
    });

    const toolNodes = expanded.nodes.filter((n) => n.data.kind === 'tool');
    expect(toolNodes).toHaveLength(1);
    expect(toolNodes[0].data.label).toBe('read_file');
    expect(expanded.nodes.some((n) => n.id === 'subagent-offline-sub-123')).toBe(true);
  });
});
