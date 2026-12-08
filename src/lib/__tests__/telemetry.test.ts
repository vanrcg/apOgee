import { describe, expect, it } from 'vitest';
import { computeTokenTelemetry, DEFAULT_PRICING } from '../tokenMetrics';
import { buildWaterfallModel } from '../waterfall';
import type { SessionSnapshot } from '../../types/telemetry';

function makeSession(id: string, startMs: number, childId?: string): SessionSnapshot {
  return {
    id,
    surface: 'cli',
    transcriptPath: 't.jsonl',
    fullTranscriptPath: 'tf.jsonl',
    status: 'done',
    lastActivityMs: startMs + 10_000,
    startedAtMs: startMs,
    activeTool: null,
    model: 'gemini-2.5-pro',
    totalTokens: { inputTokens: 1_000_000, cacheReadTokens: 500_000, outputTokens: 100_000 },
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
        createdAt: null,
        timestampMs: startMs,
        durationMs: null,
        model: null,
        tokens: null,
        thinking: null,
        content: 'go',
        toolCalls: [],
        truncatedFields: [],
      },
      {
        stepIndex: 1,
        source: 'MODEL',
        stepType: 'PLANNER_RESPONSE',
        status: 'DONE',
        createdAt: null,
        timestampMs: startMs + 6_000,
        durationMs: 6_000,
        model: 'gemini-2.5-pro',
        tokens: { inputTokens: 1_000_000, cacheReadTokens: 500_000, outputTokens: 100_000 },
        thinking: null,
        content: null,
        toolCalls: [{ name: 'run_command', args: {} }],
        truncatedFields: [],
      },
    ],
  };
}

describe('waterfall & tokenMetrics', () => {
  it('aligns parallel subagent spans against root wall-clock time and flags bottlenecks', () => {
    const root = makeSession('root-1', 100_000, 'child-1');
    const child = makeSession('child-1', 102_000);

    const model = buildWaterfallModel(root, [root, child]);
    expect(model.originMs).toBe(100_000);
    expect(model.totalWallMs).toBe(8_000);
    const childSpans = model.spans.filter((s) => s.isSubagent);
    expect(childSpans).toHaveLength(2);
    expect(childSpans[0].startMs).toBe(2_000);
    expect(model.topBottlenecks[0].durationMs).toBe(6_000);
    expect(model.topBottlenecks[0].isBottleneck).toBe(true);
  });

  it('matches raw step token totals and calculates accurate USD estimate', () => {
    const root = makeSession('root-1', 100_000, 'child-1');
    const child = makeSession('child-1', 102_000);

    const telemetry = computeTokenTelemetry(root, [root, child], DEFAULT_PRICING);
    expect(telemetry.totals).toEqual({
      inputTokens: 1_000_000,
      cacheReadTokens: 500_000,
      outputTokens: 100_000,
    });
    expect(telemetry.cacheHitRatio).toBe(0.5);
    // 0.5M non-cached * $1.25 + 0.5M cached * $0.31 + 0.1M output * $10.0 = 0.625 + 0.155 + 1.0 = $1.78
    expect(telemetry.estimatedUsd).toBeCloseTo(1.78, 4);
    expect(telemetry.bySubagent).toHaveLength(2);
  });
});
