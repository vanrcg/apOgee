import type { SessionSnapshot, TokenUsage } from '../types/telemetry';

export interface ModelPricing {
  prefix: string;
  inputPer1M: number;
  cacheReadPer1M: number;
  outputPer1M: number;
}

export interface TurnTokenPoint {
  stepIndex: number;
  model: string;
  inputTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
  cumulativeTotal: number;
}

export interface ModelRollup {
  model: string;
  tokens: TokenUsage;
  cacheHitRatio: number;
  estimatedUsd: number;
}

export interface SubagentRollup {
  sessionId: string;
  label: string;
  isRoot: boolean;
  tokens: TokenUsage;
  estimatedUsd: number;
}

export interface TokenTelemetry {
  totals: TokenUsage;
  cacheHitRatio: number;
  estimatedUsd: number;
  turns: TurnTokenPoint[];
  byModel: ModelRollup[];
  bySubagent: SubagentRollup[];
}

const PRICING_STORAGE_KEY = 'apogee-pricing';

export const DEFAULT_PRICING: ModelPricing[] = [
  { prefix: 'gemini-2.5-pro', inputPer1M: 1.25, cacheReadPer1M: 0.31, outputPer1M: 10.0 },
  { prefix: 'gemini-2.5-flash', inputPer1M: 0.15, cacheReadPer1M: 0.0375, outputPer1M: 0.6 },
  { prefix: 'gemini', inputPer1M: 1.25, cacheReadPer1M: 0.31, outputPer1M: 5.0 },
  { prefix: 'claude', inputPer1M: 3.0, cacheReadPer1M: 0.3, outputPer1M: 15.0 },
  { prefix: '*', inputPer1M: 1.0, cacheReadPer1M: 0.25, outputPer1M: 4.0 },
];

export function loadPricing(): ModelPricing[] {
  try {
    const raw = localStorage.getItem(PRICING_STORAGE_KEY);
    if (!raw) return DEFAULT_PRICING;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed as ModelPricing[];
    return DEFAULT_PRICING;
  } catch {
    return DEFAULT_PRICING;
  }
}

export function savePricing(pricing: ModelPricing[]): void {
  try {
    localStorage.setItem(PRICING_STORAGE_KEY, JSON.stringify(pricing));
  } catch {
    // ignore storage errors
  }
}

export function resetPricing(): ModelPricing[] {
  try {
    localStorage.removeItem(PRICING_STORAGE_KEY);
  } catch {
    // ignore
  }
  return DEFAULT_PRICING;
}

export function estimateCostUsd(
  model: string,
  tokens: TokenUsage,
  pricing: ModelPricing[]
): number {
  const lower = model.toLowerCase();
  const rule =
    pricing.find((p) => p.prefix !== '*' && lower.includes(p.prefix.toLowerCase())) ??
    pricing.find((p) => p.prefix === '*') ??
    DEFAULT_PRICING[DEFAULT_PRICING.length - 1];

  const nonCachedInput = Math.max(0, tokens.inputTokens - tokens.cacheReadTokens);
  return (
    (nonCachedInput / 1_000_000) * rule.inputPer1M +
    (tokens.cacheReadTokens / 1_000_000) * rule.cacheReadPer1M +
    (tokens.outputTokens / 1_000_000) * rule.outputPer1M
  );
}

function calcCacheRatio(tokens: TokenUsage): number {
  const denom = tokens.inputTokens + tokens.cacheReadTokens;
  if (denom === 0) return 0;
  return Math.min(1, tokens.cacheReadTokens / Math.max(tokens.inputTokens, tokens.cacheReadTokens));
}

function sumSessionSteps(session: SessionSnapshot, pricing: ModelPricing[]) {
  const totals: TokenUsage = { inputTokens: 0, cacheReadTokens: 0, outputTokens: 0 };
  const modelMap = new Map<string, TokenUsage>();
  const turns: TurnTokenPoint[] = [];
  let cumulative = 0;

  for (const step of session.steps) {
    if (!step.tokens) continue;
    const model = step.model ?? session.model ?? 'unknown';
    totals.inputTokens += step.tokens.inputTokens;
    totals.cacheReadTokens += step.tokens.cacheReadTokens;
    totals.outputTokens += step.tokens.outputTokens;
    cumulative += step.tokens.inputTokens + step.tokens.outputTokens;

    const bucket = modelMap.get(model) ?? {
      inputTokens: 0,
      cacheReadTokens: 0,
      outputTokens: 0,
    };
    bucket.inputTokens += step.tokens.inputTokens;
    bucket.cacheReadTokens += step.tokens.cacheReadTokens;
    bucket.outputTokens += step.tokens.outputTokens;
    modelMap.set(model, bucket);

    turns.push({
      stepIndex: step.stepIndex,
      model,
      inputTokens: step.tokens.inputTokens,
      cacheReadTokens: step.tokens.cacheReadTokens,
      outputTokens: step.tokens.outputTokens,
      cumulativeTotal: cumulative,
    });
  }

  let estimatedUsd = 0;
  const byModel: ModelRollup[] = [];
  for (const [model, tokens] of modelMap.entries()) {
    const usd = estimateCostUsd(model, tokens, pricing);
    estimatedUsd += usd;
    byModel.push({
      model,
      tokens,
      cacheHitRatio: calcCacheRatio(tokens),
      estimatedUsd: usd,
    });
  }
  byModel.sort((a, b) => b.estimatedUsd - a.estimatedUsd);

  return { totals, turns, byModel, estimatedUsd };
}

export function computeTokenTelemetry(
  session: SessionSnapshot,
  allSessions: SessionSnapshot[],
  pricing: ModelPricing[]
): TokenTelemetry {
  const root = sumSessionSteps(session, pricing);
  const liveById = new Map(allSessions.map((s) => [s.id, s]));

  const bySubagent: SubagentRollup[] = [
    {
      sessionId: session.id,
      label: `root (${session.id.slice(0, 8)})`,
      isRoot: true,
      tokens: root.totals,
      estimatedUsd: root.estimatedUsd,
    },
  ];

  const seen = new Set<string>();
  for (const edge of session.subagentEdges) {
    if (seen.has(edge.childSessionId)) continue;
    seen.add(edge.childSessionId);
    const child = liveById.get(edge.childSessionId);
    if (!child) continue;
    const childStats = sumSessionSteps(child, pricing);
    bySubagent.push({
      sessionId: child.id,
      label: edge.role ?? `sub (${child.id.slice(0, 8)})`,
      isRoot: false,
      tokens: childStats.totals,
      estimatedUsd: childStats.estimatedUsd,
    });
  }

  return {
    totals: root.totals,
    cacheHitRatio: calcCacheRatio(root.totals),
    estimatedUsd: root.estimatedUsd,
    turns: root.turns,
    byModel: root.byModel,
    bySubagent,
  };
}
