import { useEffect, useState } from 'react';
import { PROJECTS } from '../data/portfolio';
import { CHAMBER_BANDS, flyToChamber, sanctuaryStore } from '../lib/sanctuaryStore';
import type {
  ChamberIndex,
  FinaleShapeIndex,
  ProjectId,
  ProjectIndex,
} from '../types/sanctuary';

interface DebugSnapshot {
  fps: number;
  rawProgress: number;
  easedProgress: number;
  activeChamber: ChamberIndex;
  activeProjectIndex: ProjectIndex;
  inspectedProjectId: ProjectId | null;
  finaleShapeIndex: FinaleShapeIndex;
  rotundaAngularVelocity: number;
  isRotundaHovered: boolean;
}

function readSnapshot(): DebugSnapshot {
  return {
    fps: sanctuaryStore.fps,
    rawProgress: sanctuaryStore.rawProgress,
    easedProgress: sanctuaryStore.easedProgress,
    activeChamber: sanctuaryStore.activeChamber,
    activeProjectIndex: sanctuaryStore.activeProjectIndex,
    inspectedProjectId: sanctuaryStore.inspectedProjectId,
    finaleShapeIndex: sanctuaryStore.finaleShapeIndex,
    rotundaAngularVelocity: sanctuaryStore.rotundaAngularVelocity,
    isRotundaHovered: sanctuaryStore.isRotundaHovered,
  };
}

export function DebugInspector() {
  const [expanded, setExpanded] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );
  const [snap, setSnap] = useState<DebugSnapshot>(() => readSnapshot());

  useEffect(() => {
    const id = window.setInterval(() => {
      setSnap(readSnapshot());
    }, 100);

    return () => window.clearInterval(id);
  }, []);

  const currentChamberLabel =
    CHAMBER_BANDS[snap.activeChamber]?.label ?? CHAMBER_BANDS[0].label;
  const currentProject = PROJECTS[snap.activeProjectIndex] ?? PROJECTS[0];

  if (!expanded) {
    return (
      <aside
        aria-label="Sanctuary Debug Inspector"
        className="pointer-events-auto fixed right-3 bottom-3 z-50 flex items-center gap-2 border border-[var(--hairline)] bg-[var(--bg-pine-mist)] px-2.5 py-1.5 font-mono text-[10px] text-[var(--ink-primary)]"
      >
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="cursor-pointer uppercase tracking-[0.12em] text-[var(--signal-brass)]"
        >
          Debug · {snap.fps} FPS
        </button>
        <span className="h-3 w-px bg-[var(--hairline)]" aria-hidden="true" />
        <span className="text-[var(--ink-muted)]">
          ω {snap.rotundaAngularVelocity.toFixed(2)}
        </span>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Sanctuary Debug Inspector"
      className="pointer-events-auto fixed right-3 bottom-3 z-50 w-[264px] border border-[var(--hairline)] bg-[var(--bg-pine-mist)] p-3.5 font-mono text-[11px] text-[var(--ink-primary)] md:right-4 md:bottom-4 md:w-[276px]"
    >
      <div className="mb-2.5 flex items-center justify-between border-b border-[var(--hairline)] pb-2">
        <span className="uppercase tracking-[0.14em] text-[var(--signal-brass)]">
          Sanctuary Debug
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
        <div className="flex justify-between gap-2">
          <dt className="text-[var(--ink-muted)]">rawProgress</dt>
          <dd>{snap.rawProgress.toFixed(4)}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-[var(--ink-muted)]">easedProgress</dt>
          <dd>{snap.easedProgress.toFixed(4)}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-[var(--ink-muted)]">activeChamber</dt>
          <dd className="text-right text-[var(--signal-brass)]">{currentChamberLabel}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-[var(--ink-muted)]">activeProjectIndex</dt>
          <dd className="text-right">
            {snap.activeProjectIndex} ({currentProject.title})
          </dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-[var(--ink-muted)]">inspectedProjectId</dt>
          <dd className="text-right text-[var(--signal-brass)]">
            {snap.inspectedProjectId ?? 'null'}
          </dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-[var(--ink-muted)]">finaleShapeIndex</dt>
          <dd className="text-right">{snap.finaleShapeIndex}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-[var(--ink-muted)]">rotundaAngularVel</dt>
          <dd
            className={
              snap.isRotundaHovered && Math.abs(snap.rotundaAngularVelocity) < 0.005
                ? 'text-[var(--signal-ember)]'
                : 'text-[var(--ink-primary)]'
            }
          >
            {snap.rotundaAngularVelocity.toFixed(2)}
            {snap.isRotundaHovered ? ' (BRAKE)' : ''}
          </dd>
        </div>
      </dl>

      <div className="mt-3 border-t border-[var(--hairline)] pt-2.5">
        <div className="mb-1.5 text-[10px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
          Chamber Jump
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {CHAMBER_BANDS.map((band) => {
            const isActive = snap.activeChamber === band.index;
            return (
              <button
                key={band.id}
                type="button"
                onClick={() => flyToChamber(band.index)}
                aria-label={`Jump to chamber ${band.code}`}
                className={`cursor-pointer border px-2 py-1 text-[10px] uppercase tracking-[0.1em] transition-colors ${
                  isActive
                    ? 'border-[var(--signal-ember)] bg-[var(--signal-ember)] text-[var(--ink-primary)]'
                    : 'border-[var(--hairline)] bg-[var(--bg-void)] text-[var(--ink-muted)] hover:border-[var(--signal-brass)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {band.code}
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
}
