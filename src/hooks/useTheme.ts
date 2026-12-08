import { useEffect, useState } from 'react';
import { emit, listen } from '@tauri-apps/api/event';

export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'apogee-theme';

function resolveInitialTheme(): Theme {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === 'light' || saved === 'dark') {
    return saved;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(resolveInitialTheme);

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
  }, [theme]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => {
      if (!localStorage.getItem(STORAGE_KEY)) {
        setTheme(e.matches ? 'dark' : 'light');
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && (e.newValue === 'light' || e.newValue === 'dark')) {
        setTheme(e.newValue);
      }
    };
    media.addEventListener('change', onChange);
    window.addEventListener('storage', onStorage);

    const unlistenPromise = listen<Theme>('theme:changed', (event) => {
      if (event.payload === 'light' || event.payload === 'dark') {
        setTheme(event.payload);
      }
    }).catch(() => undefined);

    return () => {
      media.removeEventListener('change', onChange);
      window.removeEventListener('storage', onStorage);
      void unlistenPromise.then((fn) => fn?.());
    };
  }, []);

  const toggleTheme = () => {
    setTheme((prev) => {
      const next: Theme = prev === 'dark' ? 'light' : 'dark';
      localStorage.setItem(STORAGE_KEY, next);
      void emit('theme:changed', next).catch(() => {});
      return next;
    });
  };

  return { theme, toggleTheme };
}
