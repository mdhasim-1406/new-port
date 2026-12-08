import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { CAPABILITIES, PROCESS_PRINCIPLES, PROFILE, PROJECTS } from '../data/portfolio';
import {
  cycleFinaleShape,
  flyToChamber,
  focusRotundaIndex,
  openProjectByIndex,
  sanctuaryStore,
  setHoveredContactAction,
  stepRotunda,
  subscribeActiveChamber,
  subscribeActiveProjectIndex,
  subscribeIndexOpen,
  subscribeInspectedProject,
  subscribeRotundaHovered,
  subscribeRotundaInteracted,
  triggerQuantumCollapse,
} from '../lib/sanctuaryStore';
import type { ChamberIndex, ProjectId, ProjectIndex } from '../types/sanctuary';
import { CopyEmailButton } from './CopyEmailButton';

const CHAMBER_TRANSITION = {
  duration: 0.38,
  ease: [0.22, 1, 0.36, 1] as const,
};

function ThresholdChamber({ prefersReducedMotion }: { prefersReducedMotion: boolean }) {
  const cueRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let rafId = 0;
    let hidden = sanctuaryStore.rawProgress > 0.05;

    const syncCueVisibility = () => {
      const nextHidden = sanctuaryStore.rawProgress > 0.05;
      if (cueRef.current && nextHidden !== hidden) {
        hidden = nextHidden;
        cueRef.current.style.opacity = nextHidden ? '0' : '1';
        cueRef.current.style.pointerEvents = nextHidden ? 'none' : 'auto';
      }
      rafId = window.requestAnimationFrame(syncCueVisibility);
    };

    if (cueRef.current) {
      cueRef.current.style.opacity = hidden ? '0' : '1';
      cueRef.current.style.pointerEvents = hidden ? 'none' : 'auto';
    }

    rafId = window.requestAnimationFrame(syncCueVisibility);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <motion.section
      key="chamber-00"
      aria-label="Threshold"
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
      transition={prefersReducedMotion ? { duration: 0.15 } : CHAMBER_TRANSITION}
      className="pointer-events-none relative flex h-full w-full items-center justify-center px-[var(--gutter)]"
    >
      <div className="mx-auto max-w-[680px] text-center [text-shadow:0_2px_20px_rgba(16,19,18,0.88)]">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--signal-brass)] sm:text-[11px]">
          AI &amp; FULL-STACK SYSTEMS · CHENNAI
        </p>
        <h1 className="mt-4 font-sans text-[clamp(2rem,4.8vw,4.1rem)] font-medium leading-[1.04] tracking-[-0.035em] text-[var(--ink-primary)]">
          AI engineer who ships the whole stack.
        </h1>
      </div>

      <div
        ref={cueRef}
        className="fixed bottom-7 left-1/2 -translate-x-1/2 transition-opacity duration-300 sm:bottom-9"
      >
        <motion.button
          type="button"
          onClick={() => flyToChamber(1)}
          animate={prefersReducedMotion ? undefined : { opacity: [0.45, 0.92, 0.45] }}
          transition={
            prefersReducedMotion
              ? undefined
              : { duration: 2.6, repeat: Number.POSITIVE_INFINITY, ease: 'easeInOut' }
          }
          className="cursor-pointer font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)] focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-[var(--signal-brass)] sm:text-[11px]"
        >
          SCROLL TO ENTER ↓
        </motion.button>
      </div>
    </motion.section>
  );
}

function RotundaPlaqueChamber({
  activeProjectIndex,
  isRotundaHovered,
  hasInteractedWithRotunda,
  prefersReducedMotion,
}: {
  activeProjectIndex: ProjectIndex;
  isRotundaHovered: boolean;
  hasInteractedWithRotunda: boolean;
  prefersReducedMotion: boolean;
}) {
  const project = PROJECTS[activeProjectIndex] ?? PROJECTS[0];
  const hideHint = isRotundaHovered || hasInteractedWithRotunda;
  const [isCoarseOrNarrow, setIsCoarseOrNarrow] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(pointer: coarse), (max-width: 767px)').matches
      : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia('(pointer: coarse), (max-width: 767px)');
    const sync = () => setIsCoarseOrNarrow(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  return (
    <motion.section
      key="chamber-01"
      aria-label="Exhibition Rotunda"
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 14 }}
      animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
      transition={prefersReducedMotion ? { duration: 0.15 } : CHAMBER_TRANSITION}
      className="pointer-events-none relative h-full w-full"
    >
      {/* Prominent Flanking Desktop Rotunda Arrows (44x44px architectural triggers) */}
      <button
        type="button"
        onClick={() => stepRotunda(-1)}
        aria-label="Previous relic"
        className="pointer-events-auto fixed top-1/2 left-[var(--gutter)] hidden h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center border border-[var(--hairline)] bg-[var(--bg-void)]/85 font-mono text-[18px] leading-none text-[var(--ink-primary)] transition-colors duration-200 hover:border-[var(--signal-brass)] hover:text-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-brass)] lg:flex"
      >
        <span aria-hidden="true">‹</span>
      </button>

      <button
        type="button"
        onClick={() => stepRotunda(1)}
        aria-label="Next relic"
        className="pointer-events-auto fixed top-1/2 right-[calc(var(--gutter)+4.5rem)] hidden h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center border border-[var(--hairline)] bg-[var(--bg-void)]/85 font-mono text-[18px] leading-none text-[var(--ink-primary)] transition-colors duration-200 hover:border-[var(--signal-brass)] hover:text-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-brass)] lg:flex"
      >
        <span aria-hidden="true">›</span>
      </button>

      {/* Museum Plaque: bare typography over dark mist, lower-left on md+, lower 45% on mobile */}
      <div className="pointer-events-auto fixed inset-x-5 bottom-5 max-h-[45svh] border-t border-[var(--hairline)] pt-3.5 [text-shadow:0_2px_18px_rgba(16,19,18,0.92)] md:inset-x-auto md:bottom-8 md:left-[var(--gutter)] md:max-h-none md:w-full md:max-w-[400px] md:pt-4">
        <AnimatePresence mode="wait">
          <motion.div
            key={project.id}
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: prefersReducedMotion ? 0.1 : 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--signal-ember)]">
                {project.index} / 04
              </span>
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                RELIC SPECIMEN
              </span>
            </div>

            <h2 className="mt-2 font-sans text-[clamp(1.5rem,2.8vw,2.15rem)] font-medium leading-[1.08] tracking-[-0.03em] text-[var(--ink-primary)]">
              {project.title}
            </h2>

            <p className="mt-1.5 text-[13px] leading-[1.45] text-[var(--ink-primary)]/90 sm:text-[14px]">
              {project.subtitle}
            </p>

            <p className="mt-2 font-mono text-[11px] leading-[1.5] text-[var(--signal-brass)]">
              — {project.metrics[0]}
            </p>
          </motion.div>
        </AnimatePresence>

        {/* Primary CTA + Stepper + Clickable 01..04 Ticks */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hairline)] pt-3">
          <button
            type="button"
            onClick={() => openProjectByIndex(activeProjectIndex)}
            className="inline-flex cursor-pointer items-center gap-2 border border-[var(--ink-primary)] bg-[var(--ink-primary)] px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--bg-void)] transition-colors duration-200 hover:border-[var(--signal-brass)] hover:bg-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-brass)] sm:text-[11px]"
          >
            <span>INSPECT CASE STUDY →</span>
          </button>

          <div className="flex items-center gap-2">
            <div className="flex items-center border border-[var(--hairline)] bg-[var(--bg-void)]/85">
              <button
                type="button"
                onClick={() => stepRotunda(-1)}
                aria-label="Previous project relic"
                className="cursor-pointer border-r border-[var(--hairline)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)] focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-[var(--signal-brass)]"
              >
                ←
              </button>
              <button
                type="button"
                onClick={() => stepRotunda(1)}
                aria-label="Next project relic"
                className="cursor-pointer px-2.5 py-1.5 font-mono text-[11px] text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)] focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-[var(--signal-brass)]"
              >
                →
              </button>
            </div>

            <div role="tablist" aria-label="Select project relic" className="flex items-center gap-1">
              {PROJECTS.map((item, idx) => {
                const isSelected = idx === activeProjectIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-label={`Focus ${item.title}`}
                    onClick={() => focusRotundaIndex(idx)}
                    className={`cursor-pointer border-b px-1.5 py-1 font-mono text-[10px] tracking-[0.12em] transition-colors duration-200 focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-brass)] ${
                      isSelected
                        ? 'border-[var(--signal-ember)] text-[var(--signal-brass)]'
                        : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {item.index}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Quiet Hover/Drag or Mobile Swipe Hint */}
        <p
          aria-hidden={hideHint}
          className={`mt-2.5 font-mono text-[9px] uppercase tracking-[0.16em] text-[var(--ink-muted)] transition-opacity duration-500 sm:text-[10px] ${
            hideHint ? 'opacity-0' : 'opacity-80'
          }`}
        >
          {isCoarseOrNarrow
            ? 'SWIPE OR TAP TICKS TO EXPLORE'
            : 'HOVER RELIC TO PAUSE · DRAG OR CLICK TO EXPLORE'}
        </p>
      </div>
    </motion.section>
  );
}

function QuantumFieldChamber({ prefersReducedMotion }: { prefersReducedMotion: boolean }) {
  return (
    <motion.section
      key="chamber-02"
      aria-label="Quantum Field"
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
      transition={prefersReducedMotion ? { duration: 0.15 } : CHAMBER_TRANSITION}
      className="pointer-events-none relative h-full w-full"
    >
      {/* Positioned cleanly above the standing-wave horizon with gentle radial contrast mist */}
      <div className="fixed inset-x-0 top-[9%] mx-auto w-full max-w-[820px] bg-[radial-gradient(ellipse_74%_70%_at_50%_48%,rgba(8,12,16,0.68)_0%,rgba(8,12,16,0.3)_64%,rgba(8,12,16,0)_100%)] px-[var(--gutter)] py-6 [text-shadow:0_2px_20px_rgba(8,12,16,0.95)] md:top-[12%]">
        <div className="flex items-center justify-between border-b border-[var(--hairline)] pb-2.5">
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--signal-brass)] sm:text-[11px]">
            02 / QUANTUM FIELD · CAPABILITIES &amp; DISCIPLINE
          </span>
          <span className="hidden font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-primary)]/70 sm:inline">
            PRODUCTION ARCHITECTURE
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-8">
          {/* Left: 4 Capability Pillars */}
          <div>
            <h2 className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[var(--signal-ember)]">
              CAPABILITIES
            </h2>
            <ul className="mt-2.5 divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
              {CAPABILITIES.map((pillar) => (
                <li key={pillar.index} className="py-2">
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-mono text-[10px] text-[var(--signal-brass)]">
                      {pillar.index}
                    </span>
                    <span className="text-[13px] font-medium tracking-[-0.01em] text-[var(--ink-primary)] sm:text-[14px]">
                      {pillar.title}
                    </span>
                  </div>
                  <p className="mt-0.5 pl-6 font-mono text-[10px] leading-[1.45] text-[var(--ink-primary)]/75">
                    {pillar.tools.slice(0, 4).join(' · ')}
                  </p>
                </li>
              ))}
            </ul>
          </div>

          {/* Right: 5 Engineering Principles */}
          <div>
            <h2 className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[var(--signal-ember)]">
              5 ENGINEERING PRINCIPLES
            </h2>
            <ul className="mt-2.5 divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
              {PROCESS_PRINCIPLES.map((principle) => (
                <li key={principle.index} className="flex items-baseline gap-2.5 py-2">
                  <span className="shrink-0 font-mono text-[10px] text-[var(--signal-brass)]">
                    {principle.index}
                  </span>
                  <span className="text-[12px] leading-[1.4] text-[var(--ink-primary)]/95 sm:text-[13px]">
                    {principle.title}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </motion.section>
  );
}

function ContactRealmChamber({ prefersReducedMotion }: { prefersReducedMotion: boolean }) {
  const [signalCopied, setSignalCopied] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      setHoveredContactAction(null);
    };
  }, []);

  const handleCopyEmailCollapse = () => {
    triggerQuantumCollapse();
    setSignalCopied(true);
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
    }
    copiedTimerRef.current = window.setTimeout(() => {
      setSignalCopied(false);
    }, 2400);
  };

  return (
    <motion.section
      key="chamber-03"
      aria-label="Contact Realm"
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
      transition={prefersReducedMotion ? { duration: 0.15 } : CHAMBER_TRANSITION}
      className="pointer-events-none relative flex h-full w-full flex-col justify-end px-[var(--gutter)] pb-14 md:justify-center md:pb-0"
    >
      <div className="mx-auto flex w-full max-w-[520px] flex-col items-center bg-[radial-gradient(ellipse_68%_60%_at_50%_50%,rgba(8,12,16,0.72)_0%,rgba(8,12,16,0.3)_64%,rgba(8,12,16,0)_100%)] px-4 py-5 text-center [text-shadow:0_2px_20px_rgba(8,12,16,0.92)] md:mx-0 md:w-[46%] md:items-start md:px-0 md:py-8 md:text-left">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--signal-brass)] sm:text-[11px]">
          03 / CONTACT REALM · {PROFILE.location.toUpperCase()}
        </p>

        <h2 className="mt-4 font-sans text-[clamp(1.5rem,3.3vw,2.7rem)] font-medium leading-[1.1] tracking-[-0.03em] text-[var(--ink-primary)] md:mt-5">
          Available for AI Engineering &amp; Full-Stack Software Engineering roles.
        </h2>

        <p className="mt-3 font-mono text-[11px] tracking-[0.06em] text-[var(--ink-muted)] md:mt-4">
          {PROFILE.email}
        </p>

        <div className="pointer-events-auto mt-5 flex flex-wrap items-center justify-center gap-2.5 md:mt-7 md:justify-start sm:gap-3">
          <div
            onMouseEnter={() => setHoveredContactAction('email')}
            onMouseLeave={() => setHoveredContactAction(null)}
            onClick={handleCopyEmailCollapse}
          >
            <CopyEmailButton email={PROFILE.email} variant="primary" />
          </div>

          <a
            href={PROFILE.githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            onMouseEnter={() => setHoveredContactAction('github')}
            onMouseLeave={() => setHoveredContactAction(null)}
            className="inline-flex items-center gap-1.5 border border-[var(--hairline)] bg-[var(--bg-void)]/90 px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-primary)] transition-colors duration-200 hover:border-[var(--signal-brass)] hover:text-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-brass)]"
          >
            <span>GITHUB</span>
            <span aria-hidden="true">↗</span>
          </a>

          <a
            href={PROFILE.linkedinUrl}
            target="_blank"
            rel="noopener noreferrer"
            onMouseEnter={() => setHoveredContactAction('linkedin')}
            onMouseLeave={() => setHoveredContactAction(null)}
            className="inline-flex items-center gap-1.5 border border-[var(--hairline)] bg-[var(--bg-void)]/90 px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-primary)] transition-colors duration-200 hover:border-[var(--signal-brass)] hover:text-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-brass)]"
          >
            <span>LINKEDIN</span>
            <span aria-hidden="true">↗</span>
          </a>

          <a
            href={PROFILE.resumeUrl}
            target="_blank"
            rel="noopener noreferrer"
            onMouseEnter={() => setHoveredContactAction('resume')}
            onMouseLeave={() => setHoveredContactAction(null)}
            className="inline-flex items-center gap-1.5 border border-[var(--hairline)] bg-[var(--bg-void)]/90 px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-primary)] transition-colors duration-200 hover:border-[var(--signal-brass)] hover:text-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-brass)]"
          >
            <span>RÉSUMÉ</span>
            <span aria-hidden="true">↗</span>
          </a>
        </div>

        <div className="mt-4 flex min-h-[18px] items-center">
          {signalCopied && (
            <span
              role="status"
              className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#38BDF8]"
            >
              SIGNAL COPIED ✓
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => flyToChamber(0)}
          onMouseEnter={() => setHoveredContactAction('return')}
          onMouseLeave={() => setHoveredContactAction(null)}
          className="pointer-events-auto mt-5 cursor-pointer border-b border-[var(--hairline)] pb-1 font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--ink-muted)] transition-colors duration-200 hover:border-[var(--signal-brass)] hover:text-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-[var(--signal-brass)] md:mt-7 sm:text-[11px]"
        >
          RETURN TO THRESHOLD ↑
        </button>

        <button
          type="button"
          onClick={() => cycleFinaleShape()}
          className="pointer-events-auto mt-3 cursor-pointer font-mono text-[9px] uppercase tracking-[0.16em] text-[var(--ink-muted)]/80 transition-colors duration-200 hover:text-[var(--ink-primary)] focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-[var(--signal-brass)] sm:text-[10px]"
        >
          MOVE CURSOR TO DISTURB · CLICK TO COLLAPSE WAVE
        </button>
      </div>
    </motion.section>
  );
}

export function ChamberOverlays() {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [activeChamber, setActiveChamberState] = useState<ChamberIndex>(
    () => sanctuaryStore.activeChamber,
  );
  const [activeProjectIndex, setActiveProjectIndexState] = useState<ProjectIndex>(
    () => sanctuaryStore.activeProjectIndex,
  );
  const [isRotundaHovered, setIsRotundaHoveredState] = useState<boolean>(
    () => sanctuaryStore.isRotundaHovered,
  );
  const [hasInteractedWithRotunda, setHasInteractedState] = useState<boolean>(
    () => sanctuaryStore.hasInteractedWithRotunda,
  );
  const [inspectedProjectId, setInspectedProjectIdState] = useState<ProjectId | null>(
    () => sanctuaryStore.inspectedProjectId,
  );
  const [isIndexOpen, setIsIndexOpenState] = useState<boolean>(
    () => sanctuaryStore.isIndexOpen,
  );
  const [quantumFieldReady, setQuantumFieldReady] = useState<boolean>(
    () => sanctuaryStore.easedProgress >= 0.64,
  );
  const [transitionSilenced, setTransitionSilenced] = useState<boolean>(
    () => sanctuaryStore.easedProgress > 0.52 && sanctuaryStore.easedProgress < 0.64,
  );

  useEffect(() => {
    const unsubs = [
      subscribeActiveChamber(setActiveChamberState),
      subscribeActiveProjectIndex(setActiveProjectIndexState),
      subscribeRotundaHovered(setIsRotundaHoveredState),
      subscribeRotundaInteracted(setHasInteractedState),
      subscribeInspectedProject(setInspectedProjectIdState),
      subscribeIndexOpen(setIsIndexOpenState),
    ];
    return () => {
      for (const unsub of unsubs) {
        unsub();
      }
    };
  }, []);

  // Strict transition silence during the 0.52..0.64 Quantum Portal breach window
  useEffect(() => {
    let rafId = 0;
    let lastReady = sanctuaryStore.easedProgress >= 0.64;
    let lastSilenced =
      sanctuaryStore.easedProgress > 0.52 && sanctuaryStore.easedProgress < 0.64;

    const watchThreshold = () => {
      const p = sanctuaryStore.easedProgress;
      const nextReady = p >= 0.64;
      const nextSilenced = p > 0.52 && p < 0.64;
      if (nextReady !== lastReady) {
        lastReady = nextReady;
        setQuantumFieldReady(nextReady);
      }
      if (nextSilenced !== lastSilenced) {
        lastSilenced = nextSilenced;
        setTransitionSilenced(nextSilenced);
      }
      rafId = window.requestAnimationFrame(watchThreshold);
    };

    rafId = window.requestAnimationFrame(watchThreshold);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const isOverlayHidden = inspectedProjectId !== null || isIndexOpen || transitionSilenced;

  return (
    <div className="pointer-events-none fixed inset-0 z-20">
      <AnimatePresence mode="wait">
        {!isOverlayHidden && activeChamber === 0 && (
          <ThresholdChamber prefersReducedMotion={prefersReducedMotion} />
        )}
        {!isOverlayHidden && activeChamber === 1 && (
          <RotundaPlaqueChamber
            activeProjectIndex={activeProjectIndex}
            isRotundaHovered={isRotundaHovered}
            hasInteractedWithRotunda={hasInteractedWithRotunda}
            prefersReducedMotion={prefersReducedMotion}
          />
        )}
        {!isOverlayHidden && activeChamber === 2 && quantumFieldReady && (
          <QuantumFieldChamber prefersReducedMotion={prefersReducedMotion} />
        )}
        {!isOverlayHidden && activeChamber === 3 && (
          <ContactRealmChamber prefersReducedMotion={prefersReducedMotion} />
        )}
      </AnimatePresence>
    </div>
  );
}
