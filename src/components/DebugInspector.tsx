import { useEffect, useState } from 'react';
import { ACT_LABELS, scrollStore, setStudioTheme, setViewMode } from '../lib/scrollStore';
import type { StudioTheme, ViewMode } from '../types/scene';

interface DebugSnapshot {
  fps: number;
  progress: number;
  activeAct: number;
  viewMode: ViewMode;
  triangles: number;
  morphTargets: number;
  fileSizeKb: number;
}

export interface DebugInspectorProps {
  theme: StudioTheme;
  onThemeChange: (theme: StudioTheme) => void;
  viewMode?: ViewMode;
  onViewModeChange?: (mode: ViewMode) => void;
}

export function DebugInspector({
  theme,
  onThemeChange,
  viewMode,
  onViewModeChange,
}: DebugInspectorProps) {
  const [expanded, setExpanded] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );
  const [snap, setSnap] = useState<DebugSnapshot>({
    fps: 60,
    progress: 0,
    activeAct: 0,
    viewMode: viewMode ?? 'assembled',
    triangles: 0,
    morphTargets: 0,
    fileSizeKb: 0,
  });

  useEffect(() => {
    const id = window.setInterval(() => {
      setSnap({
        fps: scrollStore.fps,
        progress: scrollStore.progress,
        activeAct: scrollStore.activeAct,
        viewMode: viewMode ?? scrollStore.viewMode,
        triangles: scrollStore.modelStats.triangles,
        morphTargets: scrollStore.modelStats.morphTargets,
        fileSizeKb: scrollStore.modelStats.fileSizeKb,
      });
    }, 120);

    return () => window.clearInterval(id);
  }, [viewMode]);

  const toggleTheme = (next: StudioTheme) => {
    setStudioTheme(next);
    onThemeChange(next);
  };

  const toggleViewMode = (next: ViewMode) => {
    setViewMode(next);
    onViewModeChange?.(next);
  };

  if (!expanded) {
    return (
      <aside
        aria-label="Studio Debug Inspector"
        className="fixed right-3 bottom-3 z-50 flex items-center gap-2 border border-[var(--hairline)] bg-[var(--bg-elevated)] px-2.5 py-1.5 font-mono text-[10px] text-[var(--ink-primary)]"
      >
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="cursor-pointer uppercase tracking-[0.12em] text-[var(--signal-accent)]"
        >
          Debug · {snap.fps} FPS
        </button>
        <span className="h-3 w-px bg-[var(--hairline)]" />
        <button
          type="button"
          onClick={() => toggleTheme(theme === 'travertine' ? 'basalt' : 'travertine')}
          className="cursor-pointer uppercase tracking-[0.08em] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
        >
          {theme === 'travertine' ? 'A: Trav' : 'B: Basalt'}
        </button>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Studio Debug Inspector"
      className="fixed right-3 bottom-3 z-50 w-[248px] border border-[var(--hairline)] bg-[var(--bg-elevated)] p-3.5 font-mono text-[11px] text-[var(--ink-primary)] md:right-4 md:bottom-4 md:w-[256px]"
    >
      <div className="mb-2.5 flex items-center justify-between border-b border-[var(--hairline)] pb-2">
        <span className="uppercase tracking-[0.14em] text-[var(--signal-accent)]">
          Studio Debug
        </span>
        <div className="flex items-center gap-2.5">
          <span className="text-[var(--ink-muted)]">{snap.fps} FPS</span>
          <button
            type="button"
            onClick={() => setExpanded(false)}
            aria-label="Collapse Debug Inspector"
            className="cursor-pointer text-[10px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
          >
            [–]
          </button>
        </div>
      </div>

      <dl className="space-y-1.5">
        <div className="flex justify-between">
          <dt className="text-[var(--ink-muted)]">Progress</dt>
          <dd>{(snap.progress * 100).toFixed(1)}%</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-[var(--ink-muted)]">Active Act</dt>
          <dd>{ACT_LABELS[snap.activeAct] ?? '01 / Hero'}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-[var(--ink-muted)]">Apparatus</dt>
          <dd className="uppercase">{snap.viewMode}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-[var(--ink-muted)]">Triangles</dt>
          <dd>{snap.triangles.toLocaleString()}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-[var(--ink-muted)]">Morph Keys</dt>
          <dd>{snap.morphTargets}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-[var(--ink-muted)]">GLB Size</dt>
          <dd>{snap.fileSizeKb > 0 ? `${snap.fileSizeKb} KB` : '—'}</dd>
        </div>
      </dl>

      <div className="mt-3 border-t border-[var(--hairline)] pt-2.5">
        <div className="mb-1.5 text-[10px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
          View Mode
        </div>
        <div className="mb-2.5 grid grid-cols-2 gap-1.5">
          {(['assembled', 'exploded'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => toggleViewMode(mode)}
              className={`cursor-pointer border px-2 py-1 text-[10px] uppercase tracking-[0.08em] transition-colors ${
                snap.viewMode === mode
                  ? 'border-[var(--signal-accent)] bg-[var(--signal-accent)] text-[var(--bg-canvas)]'
                  : 'border-[var(--hairline)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>

        <div className="mb-1.5 text-[10px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
          Theme Calibration
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => toggleTheme('travertine')}
            className={`cursor-pointer border px-2 py-1 text-[10px] uppercase tracking-[0.08em] transition-colors ${
              theme === 'travertine'
                ? 'border-[var(--signal-accent)] bg-[var(--signal-accent)] text-[var(--bg-canvas)]'
                : 'border-[var(--hairline)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            }`}
          >
            A: Travertine
          </button>
          <button
            type="button"
            onClick={() => toggleTheme('basalt')}
            className={`cursor-pointer border px-2 py-1 text-[10px] uppercase tracking-[0.08em] transition-colors ${
              theme === 'basalt'
                ? 'border-[var(--signal-accent)] bg-[var(--signal-accent)] text-[var(--bg-canvas)]'
                : 'border-[var(--hairline)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            }`}
          >
            B: Basalt
          </button>
        </div>
      </div>
    </aside>
  );
}
