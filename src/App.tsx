import { useEffect, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { MotionConfig } from 'motion/react';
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

  return (
    <MotionConfig reducedMotion="user">
      {label === 'hud' ? <HudPillWindow /> : <MainWindow />}
    </MotionConfig>
  );
}
