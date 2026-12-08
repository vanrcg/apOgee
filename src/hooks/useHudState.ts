import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import type { HudState } from '../types/telemetry';

const INITIAL_HUD: HudState = {
  activeSessionId: null,
  surface: null,
  status: 'idle',
  activeTool: null,
  model: null,
  totalTokens: { inputTokens: 0, cacheReadTokens: 0, outputTokens: 0 },
  subagentCount: 0,
  liveSessionCount: 0,
  elapsedSecs: 0,
  hasError: false,
  hookConnected: false,
  hookEventsCount: 0,
};

export function useHudState(): HudState {
  const [hud, setHud] = useState<HudState>(INITIAL_HUD);

  useEffect(() => {
    let active = true;

    invoke<HudState>('get_hud_state')
      .then((initial) => {
        if (active) setHud(initial);
      })
      .catch(() => {});

    const unlistenPromise = listen<HudState>('hud:state', (event) => {
      if (active) setHud(event.payload);
    });

    return () => {
      active = false;
      void unlistenPromise.then((fn) => fn());
    };
  }, []);

  return hud;
}
