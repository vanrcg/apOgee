import type { SessionSnapshot, StepEvent } from '../types/telemetry';

export interface WaterfallSpan {
  id: string;
  sessionId: string;
  swimlane: string;
  isSubagent: boolean;
  stepIndex: number;
  label: string;
  hasTools: boolean;
  startMs: number;
  durationMs: number;
  isBottleneck: boolean;
  isError: boolean;
}

export interface WaterfallModel {
  originMs: number;
  totalWallMs: number;
  p90Ms: number;
  spans: WaterfallSpan[];
  topBottlenecks: WaterfallSpan[];
}

function stepLabel(step: StepEvent): string {
  if (step.toolCalls.length > 0) {
    return step.toolCalls.map((tc) => tc.name).join(', ');
  }
  if (step.thinking) return `${step.stepType} (thinking)`;
  return step.stepType || step.source;
}

function isErrorStatus(status: string): boolean {
  const s = status.toUpperCase();
  return s === 'FAILED' || s === 'ERROR' || s === 'CANCELED';
}

function buildSessionSpans(
  session: SessionSnapshot,
  swimlane: string,
  isSubagent: boolean,
  fallbackOriginMs: number
): WaterfallSpan[] {
  const spans: WaterfallSpan[] = [];
  let cursorMs = session.startedAtMs ?? fallbackOriginMs;

  for (const step of session.steps) {
    const durationMs = step.durationMs ?? 0;
    const endMs = step.timestampMs ?? cursorMs + durationMs;
    const startMs = Math.max(0, endMs - durationMs);
    cursorMs = endMs;

    spans.push({
      id: `${session.id}-${step.stepIndex}`,
      sessionId: session.id,
      swimlane,
      isSubagent,
      stepIndex: step.stepIndex,
      label: stepLabel(step),
      hasTools: step.toolCalls.length > 0,
      startMs,
      durationMs: step.durationMs ?? 0,
      isBottleneck: false,
      isError: isErrorStatus(step.status),
    });
  }

  return spans;
}

export function buildWaterfallModel(
  session: SessionSnapshot,
  allSessions: SessionSnapshot[]
): WaterfallModel {
  const liveById = new Map(allSessions.map((s) => [s.id, s]));
  const firstStepTs = session.steps.find((s) => s.timestampMs !== null)?.timestampMs;
  const fallbackOrigin = session.startedAtMs ?? firstStepTs ?? 0;

  const allSpans: WaterfallSpan[] = [
    ...buildSessionSpans(session, `root (${session.id.slice(0, 8)})`, false, fallbackOrigin),
  ];

  const seenChildren = new Set<string>();
  for (const edge of session.subagentEdges) {
    if (seenChildren.has(edge.childSessionId)) continue;
    seenChildren.add(edge.childSessionId);
    const child = liveById.get(edge.childSessionId);
    if (!child) continue;
    const laneName = edge.role
      ? `sub: ${edge.role}`
      : `sub: ${edge.childSessionId.slice(0, 8)}`;
    allSpans.push(...buildSessionSpans(child, laneName, true, fallbackOrigin));
  }

  if (allSpans.length === 0) {
    return {
      originMs: 0,
      totalWallMs: 0,
      p90Ms: 0,
      spans: [],
      topBottlenecks: [],
    };
  }

  const originMs = Math.min(...allSpans.map((s) => s.startMs));
  const maxEndMs = Math.max(...allSpans.map((s) => s.startMs + Math.max(s.durationMs, 1)));
  const totalWallMs = Math.max(maxEndMs - originMs, 1);

  const durations = allSpans
    .map((s) => s.durationMs)
    .filter((d) => d > 0)
    .sort((a, b) => a - b);
  const p90Ms =
    durations.length > 0
      ? durations[Math.min(durations.length - 1, Math.floor(durations.length * 0.9))]
      : 0;

  const spans = allSpans.map((s) => ({
    ...s,
    startMs: s.startMs - originMs,
    isBottleneck: s.durationMs >= 5000 || (s.durationMs >= 1000 && s.durationMs >= p90Ms),
  }));

  const topBottlenecks = [...spans]
    .filter((s) => s.durationMs > 0)
    .sort((a, b) => b.durationMs - a.durationMs)
    .slice(0, 3);

  return {
    originMs,
    totalWallMs,
    p90Ms,
    spans,
    topBottlenecks,
  };
}
