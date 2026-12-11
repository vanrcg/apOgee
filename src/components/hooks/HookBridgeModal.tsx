import { useEffect, useMemo, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Lightning, PlugsConnected, X } from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';
import { computeLineDiff } from '../../lib/lineDiff';
import { SPRING_BOUNCY } from '../../lib/motion';
import type { HookPreview, HudState } from '../../types/telemetry';

interface HookBridgeModalProps {
  open: boolean;
  hud: HudState;
  onClose: () => void;
}

export function HookBridgeModal({ open, hud, onClose }: HookBridgeModalProps) {
  const [preview, setPreview] = useState<HookPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    invoke<HookPreview>('preview_hook_install')
      .then(setPreview)
      .catch((e) => setError(String(e)));
  }, [open]);

  const diffLines = useMemo(() => {
    if (!preview) return [];
    return computeLineDiff(preview.beforeJson, preview.afterJson);
  }, [preview]);

  const handleToggleInstall = async () => {
    if (!preview) return;
    setBusy(true);
    setError(null);
    try {
      const next = await invoke<HookPreview>(
        preview.installed ? 'uninstall_hook' : 'install_hook'
      );
      setPreview(next);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleTestPing = async () => {
    try {
      await invoke('send_test_hook_ping');
    } catch (e) {
      setError(String(e));
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.93, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={SPRING_BOUNCY}
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded border border-[var(--border-ink)] bg-[var(--surface-tile)] text-[var(--text-primary)]"
          >
        <div className="flex items-center justify-between border-b border-[var(--border-grid)] px-4 py-3">
          <div className="font-mono-data flex items-center gap-2 text-xs font-medium">
            <PlugsConnected size={14} />
            <span>AGY Hook Bridge (127.0.0.1:{preview?.port ?? 47821})</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close hook bridge modal"
            className="flex h-6 w-6 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--surface-box)]"
          >
            <X size={14} />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
          <div className="font-mono-data flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--border-grid)] bg-[var(--surface-box)] p-3 text-[11px]">
            <div className="space-y-0.5">
              <div>
                server:{' '}
                <span className="text-[var(--text-primary)]">
                  {hud.hookConnected ? 'listening' : 'offline'}
                </span>{' '}
                · events received: {hud.hookEventsCount}
              </div>
              {preview && (
                <div className="text-[var(--text-muted)]">
                  target: {preview.settingsPath}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleTestPing()}
              className="flex items-center gap-1 rounded border border-[var(--border-ink)] bg-[var(--surface-tile)] px-2.5 py-1 text-[11px] text-[var(--text-primary)] hover:bg-[var(--surface-box-hover)]"
            >
              <Lightning size={12} />
              <span>test ping</span>
            </button>
          </div>

          {error && (
            <div className="font-mono-data rounded border border-[var(--status-failed)] bg-[var(--diff-del-bg)] p-2.5 text-[11px] text-[var(--diff-del-ink)]">
              {error}
            </div>
          )}

          {preview && (
            <div>
              <div className="font-mono-data mb-1.5 text-[11px] text-[var(--text-muted)]">
                settings.json diff preview ({preview.installed ? 'uninstall' : 'install'} —
                preserves existing hooks):
              </div>
              <div className="font-mono-data max-h-72 overflow-auto rounded border border-[var(--border-grid)] bg-[var(--surface-box)] text-[11px]">
                {diffLines.map((line, i) => (
                  <div
                    key={i}
                    className="flex whitespace-pre px-2"
                    style={{
                      backgroundColor:
                        line.kind === 'add'
                          ? 'var(--diff-add-bg)'
                          : line.kind === 'del'
                            ? 'var(--diff-del-bg)'
                            : undefined,
                    }}
                  >
                    <span
                      className="w-4 shrink-0 select-none"
                      style={{
                        color:
                          line.kind === 'add'
                            ? 'var(--diff-add-ink)'
                            : line.kind === 'del'
                              ? 'var(--diff-del-ink)'
                              : 'var(--text-muted)',
                      }}
                    >
                      {line.kind === 'add' ? '+' : line.kind === 'del' ? '-' : ' '}
                    </span>
                    <span>{line.text}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-grid)] px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="font-mono-data rounded border border-[var(--border-grid)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-box)]"
          >
            close
          </button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            disabled={!preview || busy}
            onClick={() => void handleToggleInstall()}
            className="font-mono-data rounded border border-[var(--border-strong)] bg-[var(--text-primary)] px-3 py-1.5 text-xs text-[var(--bg-canvas)] hover:opacity-90 disabled:opacity-50"
          >
            {busy
              ? 'applying...'
              : preview?.installed
                ? 'uninstall hook'
                : 'install hook'}
          </motion.button>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
