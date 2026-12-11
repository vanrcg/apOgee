import { useCallback, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { motion } from 'motion/react';
import { SPRING_BOUNCY } from '../../lib/motion';
import {
  Check,
  EyeSlash,
  FileArrowDown,
  FolderOpen,
  Globe,
  Lightning,
  Palette,
  Sliders,
  Trash,
} from '@phosphor-icons/react';
import type {
  ConfigScope,
  ConfiguratorState,
  ExecutionMode,
} from '../../types/telemetry';

interface ConfiguratorViewProps {
  config: ConfiguratorState | null;
  onConfigChange: (next: ConfiguratorState) => void;
}

const MODE_OPTIONS: Array<{
  id: ExecutionMode;
  label: string;
  badge: string;
  summary: string;
}> = [
  {
    id: 'direct',
    label: 'Direct Implementation',
    badge: '0 subagents',
    summary:
      'Main-thread execution only. Skips autonomous-pipeline & brainstorming for lowest latency and token spend.',
  },
  {
    id: 'hybrid',
    label: 'Adaptive Hybrid',
    badge: 'default',
    summary:
      'Fast-path <=2-file deterministic edits on main thread; escalates >=3-file features to autonomous-pipeline.',
  },
  {
    id: 'pipeline',
    label: 'Agentic Pipeline',
    badge: 'full gates',
    summary:
      'Routes all implementation through autonomous-pipeline (Investigator -> Builder -> Reviewer) with review gates.',
  },
];

export function ConfiguratorView({
  config,
  onConfigChange,
}: ConfiguratorViewProps) {
  const [scope, setScope] = useState<ConfigScope>('global');
  const [workspacePath, setWorkspacePath] = useState<string>(
    config?.lastWorkspacePath ?? ''
  );
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const runAction = useCallback(
    async <T extends ConfiguratorState>(
      fn: () => Promise<T>,
      successMsg: string
    ) => {
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        const next = await fn();
        onConfigChange(next);
        setNotice(successMsg);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    },
    [onConfigChange]
  );

  const handleModeSelect = (mode: ExecutionMode) => {
    void runAction(
      () =>
        invoke<ConfiguratorState>('set_execution_mode', {
          scope,
          workspacePath: scope === 'workspace' ? workspacePath : null,
          mode,
        }),
      `Execution mode set to ${mode} (${scope}).`
    );
  };

  const handleActivateDesignSystem = (slug: string | null) => {
    void runAction(
      () =>
        invoke<ConfiguratorState>('set_active_design_system', {
          scope,
          workspacePath: scope === 'workspace' ? workspacePath : null,
          slug,
        }),
      slug ? `Activated design system: ${slug}` : 'Cleared active design system.'
    );
  };

  const handleToggleHudPill = () => {
    const nextEnabled = !(config?.hudPillEnabled ?? true);
    void runAction(
      () => invoke<ConfiguratorState>('set_hud_enabled', { enabled: nextEnabled }),
      nextEnabled ? 'HUD island pill enabled.' : 'HUD island pill disabled.'
    );
  };

  const importMarkdownFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const mdFiles = Array.from(files).filter((f) =>
      f.name.toLowerCase().endsWith('.md')
    );
    if (mdFiles.length === 0) {
      setError('Drop one or more .md files to install a design system.');
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      let latest: ConfiguratorState | null = null;
      for (const file of mdFiles) {
        const content = await file.text();
        latest = await invoke<ConfiguratorState>('import_design_system_md', {
          fileName: file.name,
          content,
        });
      }
      if (latest) {
        onConfigChange(latest);
        setNotice(
          `Imported ${mdFiles.length} design system ${mdFiles.length === 1 ? 'pack' : 'packs'}.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const activeMode = config?.executionMode ?? 'hybrid';
  const activeDesign = config?.activeDesignSystem ?? null;
  const hudEnabled = config?.hudPillEnabled ?? true;
  const packs = config?.designSystems ?? [];

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-grid)] pb-4">
          <div>
            <h1 className="font-heading flex items-center gap-2 text-base font-bold">
              <Sliders size={18} />
              <span>Antigravity Configurator</span>
            </h1>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Writes managed rule files without overwriting your existing{' '}
              <code className="font-mono-data">adaptive_hybrid.md</code> or{' '}
              <code className="font-mono-data">design_standards.md</code>.
            </p>
          </div>

          <div className="flex items-center gap-1 rounded border border-[var(--border-grid)] bg-[var(--surface-tile)] p-1">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setScope('global')}
              className={`font-mono-data relative flex items-center gap-1.5 rounded px-2.5 py-1 text-xs transition-colors ${
                scope === 'global'
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {scope === 'global' && (
                <motion.span
                  layoutId="config-scope-pill"
                  transition={SPRING_BOUNCY}
                  className="absolute inset-0 rounded bg-[var(--surface-box)]"
                />
              )}
              <Globe size={13} className="relative z-10" />
              <span className="relative z-10">Global (~/.gemini)</span>
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => setScope('workspace')}
              className={`font-mono-data relative flex items-center gap-1.5 rounded px-2.5 py-1 text-xs transition-colors ${
                scope === 'workspace'
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {scope === 'workspace' && (
                <motion.span
                  layoutId="config-scope-pill"
                  transition={SPRING_BOUNCY}
                  className="absolute inset-0 rounded bg-[var(--surface-box)]"
                />
              )}
              <FolderOpen size={13} className="relative z-10" />
              <span className="relative z-10">Workspace</span>
            </motion.button>
          </div>
        </div>

        {scope === 'workspace' && (
          <div className="rounded border border-[var(--border-grid)] bg-[var(--surface-tile)] p-3">
            <label className="font-mono-data block text-[11px] text-[var(--text-muted)]">
              Target workspace path (writes &lt;workspace&gt;/.gemini/rules/)
            </label>
            <input
              type="text"
              value={workspacePath}
              onChange={(e) => setWorkspacePath(e.target.value)}
              placeholder="C:\Users\...\Projects\my-app"
              className="font-mono-data mt-1.5 w-full rounded border border-[var(--border-grid)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
            />
          </div>
        )}

        {(error || notice) && (
          <div
            className={`font-mono-data rounded border px-3 py-2 text-xs ${
              error
                ? 'border-red-500/40 bg-red-500/10 text-red-400'
                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
            }`}
          >
            {error ?? notice}
          </div>
        )}

        {/* Execution Mode Switcher */}
        <section className="rounded border border-[var(--border-grid)] bg-[var(--surface-tile)] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-heading flex items-center gap-2 text-sm font-semibold">
              <Lightning size={15} />
              <span>Execution Mode</span>
            </h2>
            <span className="font-mono-data text-[11px] text-[var(--text-muted)]">
              active_mode.md
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {MODE_OPTIONS.map((opt) => {
              const selected = activeMode === opt.id;
              return (
                <motion.button
                  key={opt.id}
                  type="button"
                  disabled={busy}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  transition={SPRING_BOUNCY}
                  onClick={() => handleModeSelect(opt.id)}
                  className={`flex flex-col items-start rounded border p-3 text-left transition-colors ${
                    selected
                      ? 'border-[var(--border-strong)] bg-[var(--surface-box)]'
                      : 'border-[var(--border-grid)] bg-[var(--bg-canvas)] hover:border-[var(--border-ink)]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="font-heading text-xs font-semibold">
                      {opt.label}
                    </span>
                    <span className="font-mono-data rounded border border-[var(--border-grid)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                      {opt.badge}
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                    {opt.summary}
                  </p>
                </motion.button>
              );
            })}
          </div>
        </section>

        {/* Swappable Design Systems */}
        <section className="rounded border border-[var(--border-grid)] bg-[var(--surface-tile)] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-heading flex items-center gap-2 text-sm font-semibold">
              <Palette size={15} />
              <span>Swappable Design Systems</span>
            </h2>
            {activeDesign && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleActivateDesignSystem(null)}
                className="font-mono-data flex items-center gap-1 rounded border border-[var(--border-grid)] px-2 py-1 text-[11px] text-[var(--text-muted)] hover:border-[var(--border-ink)] hover:text-[var(--text-primary)]"
              >
                <Trash size={12} />
                <span>Clear active</span>
              </button>
            )}
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void importMarkdownFiles(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`mb-4 flex cursor-pointer flex-col items-center justify-center rounded border border-dashed p-5 text-center transition-colors ${
              dragging
                ? 'border-[var(--border-strong)] bg-[var(--surface-box)]'
                : 'border-[var(--border-grid)] bg-[var(--bg-canvas)] hover:border-[var(--border-ink)]'
            }`}
          >
            <FileArrowDown size={22} className="text-[var(--text-muted)]" />
            <p className="mt-2 text-xs font-medium text-[var(--text-primary)]">
              Drag & drop <code className="font-mono-data">.md</code> design system files here, or click to browse
            </p>
            <p className="font-mono-data mt-1 text-[11px] text-[var(--text-muted)]">
              Saved to ~/.gemini/config/design-systems/&lt;slug&gt;/design.md
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".md,text/markdown"
              multiple
              className="hidden"
              onChange={(e) => {
                void importMarkdownFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>

          {packs.length === 0 ? (
            <p className="font-mono-data text-xs text-[var(--text-muted)]">
              No design system packs installed yet. Drop a .md file above or add a folder under ~/.gemini/config/design-systems/.
            </p>
          ) : (
            <div className="grid gap-2.5 md:grid-cols-2">
              {packs.map((pack) => {
                const isActive = activeDesign === pack.slug;
                return (
                  <div
                    key={pack.slug}
                    className={`flex items-start justify-between gap-3 rounded border p-3 ${
                      isActive
                        ? 'border-[var(--border-strong)] bg-[var(--surface-box)]'
                        : 'border-[var(--border-grid)] bg-[var(--bg-canvas)]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-heading truncate text-xs font-semibold">
                          {pack.name}
                        </span>
                        <span className="font-mono-data text-[10px] text-[var(--text-muted)]">
                          {(pack.bytes / 1024).toFixed(1)} KB
                        </span>
                      </div>
                      <p className="font-mono-data mt-1 truncate text-[11px] text-[var(--text-muted)]">
                        {pack.preview || pack.slug}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleActivateDesignSystem(pack.slug)}
                      className={`font-mono-data flex shrink-0 items-center gap-1 rounded border px-2.5 py-1 text-[11px] transition-colors ${
                        isActive
                          ? 'border-[var(--border-strong)] bg-[var(--surface-tile)] text-[var(--text-primary)]'
                          : 'border-[var(--border-grid)] text-[var(--text-secondary)] hover:border-[var(--border-ink)]'
                      }`}
                    >
                      {isActive && <Check size={12} />}
                      <span>{isActive ? 'Active' : 'Activate'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* HUD Island Pill Toggle */}
        <section className="flex items-center justify-between rounded border border-[var(--border-grid)] bg-[var(--surface-tile)] p-4">
          <div className="flex items-start gap-3">
            <EyeSlash size={18} className="mt-0.5 text-[var(--text-muted)]" />
            <div>
              <h2 className="font-heading text-sm font-semibold">
                HUD Island Pill
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Disable the always-on-top floating pill window across sessions.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleToggleHudPill}
            className={`font-mono-data rounded border px-3 py-1.5 text-xs transition-colors ${
              hudEnabled
                ? 'border-[var(--border-strong)] bg-[var(--surface-box)] text-[var(--text-primary)]'
                : 'border-[var(--border-grid)] bg-[var(--bg-canvas)] text-[var(--text-muted)]'
            }`}
          >
            {hudEnabled ? 'Pill: Enabled' : 'Pill: Disabled'}
          </button>
        </section>
      </div>
    </div>
  );
}
