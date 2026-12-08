import { describe, expect, it } from 'vitest';
import { computeLineDiff, extractFilePaths, extractStepDiffs } from '../lineDiff';
import { filterSteps } from '../stepFilter';
import type { StepEvent } from '../../types/telemetry';

function makeStep(overrides: Partial<StepEvent>): StepEvent {
  return {
    stepIndex: 0,
    source: 'MODEL',
    stepType: 'PLANNER_RESPONSE',
    status: 'DONE',
    createdAt: null,
    timestampMs: null,
    durationMs: null,
    model: 'gemini-4',
    tokens: null,
    thinking: null,
    content: null,
    toolCalls: [],
    truncatedFields: [],
    ...overrides,
  };
}

describe('lineDiff & stepFilter', () => {
  it('computes added, deleted, and context lines accurately', () => {
    const diff = computeLineDiff('alpha\nbeta\ngamma', 'alpha\nbeta2\ngamma\ndelta');
    expect(diff.map((d) => `${d.kind}:${d.text}`)).toEqual([
      'context:alpha',
      'del:beta',
      'add:beta2',
      'context:gamma',
      'add:delta',
    ]);
  });

  it('extracts edit_file and write_file diffs and file paths', () => {
    const step = makeStep({
      stepIndex: 3,
      toolCalls: [
        {
          name: 'edit_file',
          args: {
            Path: 'C:/proj/a.ts',
            Target: 'const x = 1;',
            Replacement: 'const x = 2;',
          },
        },
        {
          name: 'write_file',
          args: {
            Path: 'C:/proj/b.ts',
            Content: 'export const ok = true;',
          },
        },
      ],
    });

    const diffs = extractStepDiffs(step);
    expect(diffs).toHaveLength(2);
    expect(diffs[0].deletions).toBe(1);
    expect(diffs[0].additions).toBe(1);
    expect(diffs[1].additions).toBe(1);
    expect(extractFilePaths(step)).toEqual(['C:/proj/a.ts', 'C:/proj/b.ts']);
  });

  it('filters steps by category and full-text query', () => {
    const steps = [
      makeStep({ stepIndex: 1, status: 'FAILED', content: 'linker error' }),
      makeStep({
        stepIndex: 2,
        thinking: 'Checking cargo lock',
        toolCalls: [{ name: 'read_file', args: { Path: 'Cargo.toml' } }],
      }),
    ];

    expect(filterSteps(steps, 'errors', '').map((s) => s.stepIndex)).toEqual([1]);
    expect(filterSteps(steps, 'tools', 'Cargo.toml').map((s) => s.stepIndex)).toEqual([2]);
    expect(filterSteps(steps, 'thinking', '').map((s) => s.stepIndex)).toEqual([2]);
  });
});
