import type { SessionStatus } from '../types/telemetry';

interface StatusDotProps {
  status: SessionStatus;
}

const COLOR_MAP: Record<SessionStatus, string> = {
  running: 'bg-[var(--status-running)] animate-apex-pulse',
  waiting: 'bg-[var(--status-waiting)]',
  done: 'bg-[var(--status-done)]',
  failed: 'bg-[var(--status-failed)]',
  idle: 'bg-[var(--text-muted)]',
};

export function StatusDot({ status }: StatusDotProps) {
  return (
    <span
      className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${COLOR_MAP[status]}`}
      aria-label={status}
    />
  );
}
