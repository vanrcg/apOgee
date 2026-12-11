import { useCallback, useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type {
  SessionMeta,
  SessionSnapshot,
  StepAppendedPayload,
} from '../types/telemetry';

const MAX_STEPS_IN_MEMORY = 500;

function sortSessions(list: SessionSnapshot[]): SessionSnapshot[] {
  return [...list].sort((a, b) => b.lastActivityMs - a.lastActivityMs);
}

function upsertMeta(
  prev: SessionSnapshot[],
  meta: SessionMeta
): SessionSnapshot[] {
  const existing = prev.find((item) => item.id === meta.id);
  const next: SessionSnapshot = {
    ...meta,
    steps: existing ? existing.steps : [],
  };
  return sortSessions([next, ...prev.filter((item) => item.id !== meta.id)]);
}

function appendStep(
  prev: SessionSnapshot[],
  payload: StepAppendedPayload
): SessionSnapshot[] {
  const idx = prev.findIndex((item) => item.id === payload.sessionId);
  if (idx === -1) return prev;
  const target = prev[idx];
  const exists = target.steps.some((s) => s.stepIndex === payload.step.stepIndex);
  if (exists) return prev;
  const combined = [...target.steps, payload.step];
  const bounded =
    combined.length > MAX_STEPS_IN_MEMORY
      ? combined.slice(combined.length - MAX_STEPS_IN_MEMORY)
      : combined;
  const updated: SessionSnapshot = { ...target, steps: bounded };
  const next = [...prev];
  next[idx] = updated;
  return next;
}

export function useLiveSessions() {
  const [sessions, setSessions] = useState<SessionSnapshot[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    invoke<SessionSnapshot[]>('get_live_sessions')
      .then((initial) => {
        if (!active) return;
        setSessions(initial);
        if (initial.length > 0) {
          setSelectedId((curr) => curr ?? initial[0].id);
        }
      })
      .catch(() => {});

    const unlistenMeta = listen<SessionMeta>('session:meta', (event) => {
      if (!active) return;
      const meta = event.payload;
      setSessions((prev) => upsertMeta(prev, meta));
      setSelectedId((curr) => curr ?? meta.id);
    });

    const unlistenStep = listen<StepAppendedPayload>('step:appended', (event) => {
      if (!active) return;
      setSessions((prev) => appendStep(prev, event.payload));
    });

    const unlistenRemoved = listen<string>('session:removed', (event) => {
      if (!active) return;
      const removedId = event.payload;
      setSessions((prev) => prev.filter((item) => item.id !== removedId));
      setSelectedId((curr) => (curr === removedId ? null : curr));
    });

    return () => {
      active = false;
      void unlistenMeta.then((fn) => fn());
      void unlistenStep.then((fn) => fn());
      void unlistenRemoved.then((fn) => fn());
    };
  }, []);

  const closeSession = useCallback((sessionId: string) => {
    setSessions((prev) => prev.filter((item) => item.id !== sessionId));
    setSelectedId((curr) => (curr === sessionId ? null : curr));
    void invoke('close_session', { sessionId }).catch(() => {});
  }, []);

  const selectedSession =
    sessions.find((s) => s.id === selectedId) ?? sessions[0] ?? null;

  return { sessions, selectedSession, selectedId, setSelectedId, closeSession };
}
