import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { SessionSnapshot } from '../types/telemetry';

function upsertSession(
  prev: SessionSnapshot[],
  next: SessionSnapshot
): SessionSnapshot[] {
  const filtered = prev.filter((item) => item.id !== next.id);
  return [next, ...filtered].sort((a, b) => b.lastActivityMs - a.lastActivityMs);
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

    const unlistenPromise = listen<SessionSnapshot>('session:updated', (event) => {
      if (!active) return;
      const updated = event.payload;
      setSessions((prev) => upsertSession(prev, updated));
      setSelectedId((curr) => curr ?? updated.id);
    });

    return () => {
      active = false;
      void unlistenPromise.then((fn) => fn());
    };
  }, []);

  const selectedSession =
    sessions.find((s) => s.id === selectedId) ?? sessions[0] ?? null;

  return { sessions, selectedSession, selectedId, setSelectedId };
}
