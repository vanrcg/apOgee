import { useEffect, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { HudPillWindow } from './windows/HudPillWindow';
import { MainWindow } from './windows/MainWindow';

function resolveWindowLabel(): string {
  try {
    return getCurrentWindow().label;
  } catch {
    return 'main';
  }
}

export function App() {
  const [label] = useState<string>(resolveWindowLabel);

  useEffect(() => {
    document.documentElement.setAttribute('data-window', label);
  }, [label]);

  return label === 'hud' ? <HudPillWindow /> : <MainWindow />;
}
