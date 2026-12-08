import type { StepEvent, ToolCall } from '../types/telemetry';

export type DiffLineKind = 'context' | 'add' | 'del';

export interface DiffLine {
  kind: DiffLineKind;
  oldLine: number | null;
  newLine: number | null;
  text: string;
}

export interface FileDiffBlock {
  filePath: string;
  toolName: string;
  lines: DiffLine[];
  additions: number;
  deletions: number;
}

export function computeLineDiff(beforeText: string, afterText: string): DiffLine[] {
  const a = beforeText === '' ? [] : beforeText.split(/\r?\n/);
  const b = afterText === '' ? [] : afterText.split(/\r?\n/);
  const m = a.length;
  const n = b.length;

  // Guard against huge files by falling back to simple del+add block
  if (m * n > 250_000) {
    return [
      ...a.map((text, idx) => ({
        kind: 'del' as const,
        oldLine: idx + 1,
        newLine: null,
        text,
      })),
      ...b.map((text, idx) => ({
        kind: 'add' as const,
        oldLine: null,
        newLine: idx + 1,
        text,
      })),
    ];
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] =
        a[i] === b[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ kind: 'context', oldLine: i + 1, newLine: j + 1, text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ kind: 'del', oldLine: i + 1, newLine: null, text: a[i] });
      i++;
    } else {
      result.push({ kind: 'add', oldLine: null, newLine: j + 1, text: b[j] });
      j++;
    }
  }
  while (i < m) {
    result.push({ kind: 'del', oldLine: i + 1, newLine: null, text: a[i] });
    i++;
  }
  while (j < n) {
    result.push({ kind: 'add', oldLine: null, newLine: j + 1, text: b[j] });
    j++;
  }

  return result;
}

function getStringArg(args: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const val = args[key];
    if (typeof val === 'string' && val.length > 0) return val;
  }
  return null;
}

export function extractFilePaths(step: StepEvent): string[] {
  const paths = new Set<string>();
  for (const tc of step.toolCalls) {
    const p = getStringArg(tc.args, ['Path', 'path', 'TargetFile', 'filePath']);
    if (p) paths.add(p);
  }
  return [...paths];
}

function buildBlock(filePath: string, toolName: string, before: string, after: string): FileDiffBlock {
  const lines = computeLineDiff(before, after);
  let additions = 0;
  let deletions = 0;
  for (const line of lines) {
    if (line.kind === 'add') additions++;
    else if (line.kind === 'del') deletions++;
  }
  return { filePath, toolName, lines, additions, deletions };
}

function extractDiffsFromToolCall(tc: ToolCall): FileDiffBlock[] {
  const filePath = getStringArg(tc.args, ['Path', 'path', 'TargetFile']) ?? '(unknown file)';
  const name = tc.name.toLowerCase();

  if (name === 'edit_file' || name === 'replace_file_content') {
    const blocks: FileDiffBlock[] = [];
    const edits = tc.args.Edits;
    if (Array.isArray(edits)) {
      for (const edit of edits) {
        if (edit && typeof edit === 'object') {
          const rec = edit as Record<string, unknown>;
          const target = typeof rec.Target === 'string' ? rec.Target : '';
          const replacement = typeof rec.Replacement === 'string' ? rec.Replacement : '';
          blocks.push(buildBlock(filePath, tc.name, target, replacement));
        }
      }
      return blocks;
    }

    const target = getStringArg(tc.args, ['Target', 'TargetContent']) ?? '';
    const replacement = getStringArg(tc.args, ['Replacement', 'ReplacementContent']) ?? '';
    if (target || replacement) {
      return [buildBlock(filePath, tc.name, target, replacement)];
    }
  }

  if (name === 'write_file' || name === 'write_to_file') {
    const content = getStringArg(tc.args, ['Content', 'CodeContent']) ?? '';
    if (content) {
      return [buildBlock(filePath, tc.name, '', content)];
    }
  }

  return [];
}

export function extractStepDiffs(step: StepEvent): FileDiffBlock[] {
  return step.toolCalls.flatMap(extractDiffsFromToolCall);
}
