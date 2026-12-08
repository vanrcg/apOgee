import type { StepEvent } from '../types/telemetry';

export type StepFilterCategory = 'all' | 'tools' | 'errors' | 'thinking';

export function isErrorStep(step: StepEvent): boolean {
  const status = step.status.toUpperCase();
  return status === 'FAILED' || status === 'ERROR' || status === 'CANCELED';
}

export function filterSteps(
  steps: StepEvent[],
  category: StepFilterCategory,
  query: string
): StepEvent[] {
  const q = query.trim().toLowerCase();

  return steps.filter((step) => {
    if (category === 'tools' && step.toolCalls.length === 0) return false;
    if (category === 'errors' && !isErrorStep(step)) return false;
    if (category === 'thinking' && !step.thinking) return false;

    if (!q) return true;

    if (String(step.stepIndex).includes(q)) return true;
    if (step.source.toLowerCase().includes(q)) return true;
    if (step.stepType.toLowerCase().includes(q)) return true;
    if (step.status.toLowerCase().includes(q)) return true;
    if (step.content?.toLowerCase().includes(q)) return true;
    if (step.thinking?.toLowerCase().includes(q)) return true;

    for (const tc of step.toolCalls) {
      if (tc.name.toLowerCase().includes(q)) return true;
      if (JSON.stringify(tc.args).toLowerCase().includes(q)) return true;
    }

    return false;
  });
}
