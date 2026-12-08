import { useEffect, useRef, useState } from 'react';
import { PROJECTS, PROFILE } from '../data/portfolio';
import {
  CHAMBER_BANDS,
  flyToChamber,
  resolveChamberForProgress,
  sanctuaryStore,
  setIndexOpen,
  subscribeActiveProjectIndex,
  subscribeIndexOpen,
  subscribeInspectedProject,
} from '../lib/sanctuaryStore';
import type { ChamberIndex, ProjectId, ProjectIndex } from '../types/sanctuary';

export function SanctuaryFrame() {
  const [activeChamber, setActiveChamberState] = useState<ChamberIndex>(() =>
    resolveChamberForProgress(sanctuaryStore.visualProgress),
  );
  const [activeProjectIndex, setActiveProjectIndexState] = useState<ProjectIndex>(
    () => sanctuaryStore.activeProjectIndex,
  );
  const [isIndexOpen, setIsIndexOpenState] = useState<boolean>(
    () => sanctuaryStore.isIndexOpen,
  );
  const [inspectedProjectId, setInspectedProjectIdState] = useState<ProjectId | null>(
    () => sanctuaryStore.inspectedProjectId,
  );
  const [isBreaching, setIsBreaching] = useState<boolean>(
    () => sanctuaryStore.visualProgress >= 0.44 && sanctuaryStore.visualProgress < 0.52,
  );
  const progressBarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unsubProject = subscribeActiveProjectIndex(setActiveProjectIndexState);
    const unsubIndex = subscribeIndexOpen(setIsIndexOpenState);
    const unsubInspect = subscribeInspectedProject(setInspectedProjectIdState);
    return () => {
      unsubProject();
      unsubIndex();
      unsubInspect();
    };
  }, []);

  useEffect(() => {
    let rafId = 0;
    let lastProgress = -1;
    let lastBreaching =
      sanctuaryStore.visualProgress >= 0.44 && sanctuaryStore.visualProgress < 0.52;
    let lastChamber = resolveChamberForProgress(sanctuaryStore.visualProgress);

    const updateProgressSpine = () => {
      const next = Math.min(1, Math.max(0, sanctuaryStore.rawProgress));
      if (Math.abs(next - lastProgress) > 0.0004 && progressBarRef.current) {
        lastProgress = next;
        progressBarRef.current.style.transform = `scaleY(${next})`;
      }
      const visual = sanctuaryStore.visualProgress;
      const breachingNow = visual >= 0.44 && visual < 0.52;
      if (breachingNow !== lastBreaching) {
        lastBreaching = breachingNow;
        setIsBreaching(breachingNow);
      }
      const chamberNow = resolveChamberForProgress(visual);
      if (chamberNow !== lastChamber) {
        lastChamber = chamberNow;
        setActiveChamberState(chamberNow);
      }
      rafId = window.requestAnimationFrame(updateProgressSpine);
    };

    rafId = window.requestAnimationFrame(updateProgressSpine);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const isHidden = isIndexOpen || inspectedProjectId !== null;
  if (isHidden) {
    return null;
  }

  const currentProject = PROJECTS[activeProjectIndex] ?? PROJECTS[0];
  const chamberCoordinate = isBreaching
    ? '01 / QUANTUM BREACH'
    : activeChamber === 1
      ? `${CHAMBER_BANDS[1].label} · ${currentProject.title.toUpperCase()}`
      : (CHAMBER_BANDS[activeChamber]?.label ?? CHAMBER_BANDS[0].label);

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-30 h-[100svh]">
      {/* Top Architectural Header */}
      <header className="mx-auto flex w-full max-w-[var(--rail-max-width)] items-start justify-between px-[var(--gutter)] pt-[max(1.25rem,env(safe-area-inset-top))] md:pt-[max(1.75rem,env(safe-area-inset-top))]">
        {/* Top-left: Monogram + Discrete Chamber Coordinate */}
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => flyToChamber(0)}
            aria-label="Return to Threshold"
            className="w-fit cursor-pointer text-left font-sans text-[12px] font-medium uppercase tracking-[0.22em] text-[var(--ink-primary)] transition-colors duration-200 hover:text-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-[var(--signal-brass)] sm:text-[13px]"
          >
            {PROFILE.monogram}
          </button>

          <div
            aria-live="polite"
            className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--ink-muted)] sm:text-[11px]"
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 shrink-0 ${
                isBreaching
                  ? 'bg-[var(--quantum-cyan)]'
                  : activeChamber === 1
                    ? 'bg-[var(--signal-ember)]'
                    : activeChamber >= 2
                      ? 'bg-[var(--quantum-cyan)]'
                      : 'bg-[var(--signal-brass)]'
              }`}
            />
            <span>{chamberCoordinate}</span>
          </div>
        </div>

        {/* Top-right: Razor-clean Index & Résumé Controls */}
        <nav aria-label="Primary controls" className="pointer-events-auto flex items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={() => setIndexOpen(true)}
            className="inline-flex min-h-[36px] cursor-pointer items-center border border-[var(--hairline)] bg-[var(--bg-void)]/90 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--ink-primary)] transition-colors duration-200 hover:border-[var(--signal-brass)] hover:text-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-brass)] sm:min-h-[38px] sm:px-3.5 sm:py-2 sm:text-[11px]"
          >
            INDEX
          </button>

          <a
            href={PROFILE.resumeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[36px] items-center gap-1.5 border border-[var(--hairline)] bg-[var(--bg-void)]/90 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--ink-primary)] transition-colors duration-200 hover:border-[var(--signal-brass)] hover:text-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-brass)] sm:min-h-[38px] sm:px-3.5 sm:py-2 sm:text-[11px]"
          >
            <span>RÉSUMÉ</span>
            <span aria-hidden="true">↗</span>
          </a>
        </nav>
      </header>

      {/* Right-Edge Spine (Desktop lg+ >= 1024px) */}
      <aside
        aria-label="Chamber scroll spine"
        className="pointer-events-auto fixed top-1/2 right-[var(--gutter)] hidden -translate-y-1/2 lg:flex"
      >
        <div className="relative h-52 w-14">
          {/* 1px Vertical Scroll Hairline */}
          <div
            aria-hidden="true"
            className="absolute top-0 right-0 h-full w-px bg-[var(--hairline)]"
          >
            <div
              ref={progressBarRef}
              className="h-full w-px origin-top bg-[var(--signal-brass)] will-change-transform"
              style={{ transform: 'scaleY(0)' }}
            />
          </div>

          {/* 4 Clickable Chamber Ticks */}
          {CHAMBER_BANDS.map((band) => {
            const isActive = activeChamber === band.index;
            return (
              <button
                key={band.id}
                type="button"
                onClick={() => flyToChamber(band.index)}
                aria-label={`Jump to ${band.code} ${band.title}`}
                aria-current={isActive ? 'step' : undefined}
                style={{ top: `${band.dwellCenter * 100}%` }}
                className="group absolute right-0 flex -translate-y-1/2 cursor-pointer items-center gap-2 py-1 pl-2 focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-brass)]"
              >
                <span
                  className={`font-mono text-[10px] tracking-[0.14em] transition-colors duration-200 ${
                    isActive
                      ? 'text-[var(--signal-brass)]'
                      : 'text-[var(--ink-muted)] group-hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {band.code}
                </span>
                <span
                  aria-hidden="true"
                  className={`h-px transition-all duration-200 ${
                    isActive
                      ? 'w-4 bg-[var(--signal-ember)]'
                      : 'w-2 bg-[var(--hairline)] group-hover:w-3 group-hover:bg-[var(--ink-muted)]'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
}
