export type Surface = 'cli' | 'app' | 'ide' | 'unknown';

export type SessionStatus = 'running' | 'waiting' | 'done' | 'failed' | 'idle';

export interface TokenUsage {
  inputTokens: number;
  cacheReadTokens: number;
  outputTokens: number;
}

export interface ToolCall {
  name: string;
  args: Record<string, unknown>;
}

export interface StepEvent {
  stepIndex: number;
  source: string;
  stepType: string;
  status: string;
  createdAt: string | null;
  timestampMs: number | null;
  durationMs: number | null;
  model: string | null;
  tokens: TokenUsage | null;
  thinking: string | null;
  content: string | null;
  toolCalls: ToolCall[];
  truncatedFields: string[];
}

export interface SubagentEdge {
  parentSessionId: string;
  childSessionId: string;
  stepIndex: number;
  role: string | null;
  typeName: string | null;
}

export interface ProfileTag {
  executionMode: ExecutionMode;
  designSystem: string | null;
}

export type ExecutionMode = 'direct' | 'hybrid' | 'pipeline';
export type ConfigScope = 'global' | 'workspace';

export interface DesignSystemPack {
  slug: string;
  name: string;
  path: string;
  preview: string;
  bytes: number;
}

export interface ConfiguratorState {
  executionMode: ExecutionMode;
  activeDesignSystem: string | null;
  hudPillEnabled: boolean;
  lastWorkspacePath: string | null;
  designSystems: DesignSystemPack[];
}

export interface SessionSnapshot {
  id: string;
  surface: Surface;
  transcriptPath: string;
  fullTranscriptPath: string;
  status: SessionStatus;
  lastActivityMs: number;
  startedAtMs: number | null;
  activeTool: string | null;
  model: string | null;
  totalTokens: TokenUsage;
  subagentEdges: SubagentEdge[];
  profileTag?: ProfileTag | null;
  steps: StepEvent[];
}

export interface SessionMeta {
  id: string;
  surface: Surface;
  transcriptPath: string;
  fullTranscriptPath: string;
  status: SessionStatus;
  lastActivityMs: number;
  startedAtMs: number | null;
  activeTool: string | null;
  model: string | null;
  totalTokens: TokenUsage;
  subagentEdges: SubagentEdge[];
  profileTag?: ProfileTag | null;
}

export interface StepAppendedPayload {
  sessionId: string;
  step: StepEvent;
}

export interface HudState {
  activeSessionId: string | null;
  surface: Surface | null;
  status: SessionStatus;
  activeTool: string | null;
  model: string | null;
  totalTokens: TokenUsage;
  subagentCount: number;
  liveSessionCount: number;
  elapsedSecs: number;
  hasError: boolean;
  hookConnected: boolean;
  hookEventsCount: number;
}

export interface HookPreview {
  installed: boolean;
  port: number;
  settingsPath: string;
  hookScriptPath: string;
  beforeJson: string;
  afterJson: string;
}
