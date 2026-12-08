import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  PROFILE,
  PROJECTS,
} from '../data/portfolio';
import {
  flyToChamber,
  focusRotundaIndex,
  openProjectByIndex,
  resolveChamberForProgress,
  sanctuaryStore,
  setHoveredCapabilityIndex,
  setHoveredContactAction,
  stepRotunda,
  subscribeActiveProjectIndex,
  subscribeIndexOpen,
  subscribeInspectedProject,
  subscribeRotundaHovered,
  subscribeRotundaInteracted,
  triggerQuantumCollapse,
} from '../lib/sanctuaryStore';
import type { ChamberIndex, ProjectId, ProjectIndex, QuantumBeatId } from '../types/sanctuary';
import { CopyEmailButton } from './CopyEmailButton';
import { QuantumAIConsole } from './QuantumAIConsole';

const CHAMBER_TRANSITION = {
  duration: 0.38,
  ease: [0.22, 1, 0.36, 1] as const,
};

function ThresholdChamber({ prefersReducedMotion }: { prefersReducedMotion: boolean }) {
  const heroBlockRef = useRef<HTMLDivElement>(null);
  const cueRef = useRef<HTMLDivElement>(null);
  const pointerCueRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    let rafId = 0;
    let pointerMoved = false;

    const syncThresholdFade = () => {
      const p = sanctuaryStore.visualProgress;
      // Smoothly fade headline & enter cue out across 0.005 -> 0.032 BEFORE iris opens wide
      const fadeT = Math.min(1, Math.max(0, (p - 0.005) / (0.032 - 0.005)));
      const smoothFade = fadeT * fadeT * (3 - 2 * fadeT);
      const opacity = 1 - smoothFade;

      if (heroBlockRef.current) {
        heroBlockRef.current.style.opacity = opacity.toFixed(3);
      }
      if (cueRef.current) {
        cueRef.current.style.opacity = opacity.toFixed(3);
        cueRef.current.style.pointerEvents = opacity > 0.25 ? 'auto' : 'none';
      }
      if (pointerCueRef.current) {
        pointerCueRef.current.style.opacity = pointerMoved || p > 0.01 ? '0' : '0.8';
      }
      rafId = window.requestAnimationFrame(syncThresholdFade);
    };

    const onFirstPointerMove = () => {
      pointerMoved = true;
      if (pointerCueRef.current) {
        pointerCueRef.current.style.opacity = '0';
      }
    };

    window.addEventListener('pointermove', onFirstPointerMove, { passive: true, once: true });
    rafId = window.requestAnimationFrame(syncThresholdFade);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onFirstPointerMove);
    };
  }, []);

  return (
    <motion.section
      key="chamber-00"
      aria-label="Threshold"
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
      transition={prefersReducedMotion ? { duration: 0.15 } : CHAMBER_TRANSITION}
      className="pointer-events-none relative flex h-[100svh] w-full items-center justify-center px-3 pt-12 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-[var(--gutter)] md:pt-0 md:pb-0"
    >
      <div
        ref={heroBlockRef}
        className="mx-auto max-w-[680px] bg-[radial-gradient(ellipse_68%_56%_at_50%_50%,rgba(12,16,15,0.68)_0%,rgba(12,16,15,0.28)_64%,rgba(12,16,15,0)_100%)] px-6 py-8 text-center [text-shadow:0_2px_24px_rgba(12,16,15,0.98)]"
      >
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--signal-brass)] sm:text-[11px]">
          AI &amp; FULL-STACK SYSTEMS · CHENNAI
        </p>
        <h1 className="mt-4 font-sans text-[clamp(2rem,4.8vw,4.1rem)] font-medium leading-[1.04] tracking-[-0.035em] text-[var(--ink-primary)]">
          AI engineer who ships the whole stack.
        </h1>
      </div>

      <div
        ref={cueRef}
        className="fixed bottom-0 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:bottom-4"
      >
        <p
          ref={pointerCueRef}
          className="font-mono text-[9px] uppercase tracking-[0.2em] text-[var(--ink-muted)]/75 transition-opacity duration-500"
        >
          MOVE CURSOR TO ILLUMINATE
        </p>
        <motion.button
          type="button"
          onClick={() => flyToChamber(1)}
          animate={prefersReducedMotion ? undefined : { opacity: [0.45, 0.92, 0.45] }}
          transition={
            prefersReducedMotion
              ? undefined
              : { duration: 2.6, repeat: Number.POSITIVE_INFINITY, ease: 'easeInOut' }
          }
          className="inline-flex min-h-[36px] cursor-pointer items-center px-3 font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)] focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-[var(--signal-brass)] sm:text-[11px]"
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
  const [isCoarseOrNarrow, setIsCoarseOrNarrow] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    try {
      return Boolean(window.matchMedia('(pointer: coarse), (max-width: 767px)')?.matches);
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    try {
      const mq = window.matchMedia('(pointer: coarse), (max-width: 767px)');
      const sync = () => setIsCoarseOrNarrow(Boolean(mq?.matches));
      sync();
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', sync);
        return () => mq.removeEventListener('change', sync);
      }
      mq.addListener?.(sync);
      return () => mq.removeListener?.(sync);
    } catch {
      return undefined;
    }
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

      {/* Museum Plaque: bare typography over dark mist, lower-left on md+, lower 48svh on mobile */}
      <div className="pointer-events-auto fixed inset-x-5 bottom-0 max-h-[48svh] touch-pan-y overscroll-contain overflow-y-auto border-t border-[var(--hairline)] pt-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] [text-shadow:0_2px_18px_rgba(16,19,18,0.92)] md:inset-x-auto md:bottom-8 md:left-[var(--gutter)] md:max-h-none md:w-full md:max-w-[400px] md:overflow-visible md:pt-4 md:pb-0">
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
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 border border-[var(--ink-primary)] bg-[var(--ink-primary)] px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--bg-void)] transition-colors duration-200 hover:border-[var(--signal-brass)] hover:bg-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-brass)] sm:text-[11px]"
          >
            <span>INSPECT CASE STUDY →</span>
          </button>

          <div className="flex items-center gap-2">
            <div className="flex items-center border border-[var(--hairline)] bg-[var(--bg-void)]/85">
              <button
                type="button"
                onClick={() => stepRotunda(-1)}
                aria-label="Previous project relic"
                className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center border-r border-[var(--hairline)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)] focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-[var(--signal-brass)]"
              >
                ←
              </button>
              <button
                type="button"
                onClick={() => stepRotunda(1)}
                aria-label="Next project relic"
                className="inline-flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center px-2.5 py-1.5 font-mono text-[11px] text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)] focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-[var(--signal-brass)]"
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
                    className={`inline-flex min-h-[36px] min-w-[28px] cursor-pointer items-center justify-center border-b px-1.5 py-1 font-mono text-[10px] tracking-[0.12em] transition-colors duration-200 focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-brass)] ${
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

function QuantumFieldChamber({
  quantumBeat,
  prefersReducedMotion,
}: {
  quantumBeat: QuantumBeatId;
  prefersReducedMotion: boolean;
}) {
  useEffect(() => {
    return () => setHoveredCapabilityIndex(null);
  }, []);

  return (
    <motion.section
      key="chamber-02"
      aria-label="Quantum Field"
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
      transition={prefersReducedMotion ? { duration: 0.15 } : CHAMBER_TRANSITION}
      className="pointer-events-none relative flex h-[100svh] w-full items-center justify-center px-3 pt-12 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-[var(--gutter)] md:pt-0 md:pb-0"
    >
      <QuantumAIConsole
        quantumBeat={quantumBeat}
        prefersReducedMotion={prefersReducedMotion}
      />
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
      className="pointer-events-none relative flex h-[100svh] w-full flex-col justify-end px-[var(--gutter)] pt-16 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:justify-center md:pt-0 md:pb-0"
    >
      <div className="mx-auto flex max-h-[calc(100svh-5.5rem)] w-full max-w-[500px] touch-pan-y overscroll-contain flex-col items-center overflow-y-auto bg-[radial-gradient(ellipse_68%_60%_at_50%_50%,rgba(7,11,14,0.72)_0%,rgba(7,11,14,0.3)_64%,rgba(7,11,14,0)_100%)] px-4 py-5 text-center [text-shadow:0_2px_20px_rgba(7,11,14,0.92)] md:mx-0 md:max-h-none md:w-[48%] md:items-start md:overflow-visible md:px-0 md:py-8 md:text-left">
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
            className="inline-flex min-h-[40px] items-center gap-1.5 border border-[var(--hairline)] bg-[var(--bg-void)]/90 px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-primary)] transition-colors duration-200 hover:border-[var(--signal-brass)] hover:text-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-brass)]"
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
            className="inline-flex min-h-[40px] items-center gap-1.5 border border-[var(--hairline)] bg-[var(--bg-void)]/90 px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-primary)] transition-colors duration-200 hover:border-[var(--signal-brass)] hover:text-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-brass)]"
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
            className="inline-flex min-h-[40px] items-center gap-1.5 border border-[var(--hairline)] bg-[var(--bg-void)]/90 px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-primary)] transition-colors duration-200 hover:border-[var(--signal-brass)] hover:text-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-brass)]"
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
          className="pointer-events-auto mt-5 inline-flex min-h-[36px] cursor-pointer items-center border-b border-[var(--hairline)] pb-1 font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--ink-muted)] transition-colors duration-200 hover:border-[var(--signal-brass)] hover:text-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-[var(--signal-brass)] md:mt-7 sm:text-[11px]"
        >
          RETURN TO THRESHOLD ↑
        </button>

        <button
          type="button"
          onClick={() => triggerQuantumCollapse()}
          className="pointer-events-auto mt-2 inline-flex min-h-[36px] cursor-pointer items-center font-mono text-[9px] uppercase tracking-[0.13em] text-[var(--ink-muted)]/80 transition-colors duration-200 hover:text-[var(--ink-primary)] focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-[var(--signal-brass)] sm:text-[9.5px]"
        >
          HOVER ACTIONS TO ARTICULATE CRYOSTAT · CLICK CORE TO COLLAPSE WAVE
        </button>
      </div>
    </motion.section>
  );
}

export function ChamberOverlays() {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [activeChamber, setActiveChamberState] = useState<ChamberIndex>(() =>
    resolveChamberForProgress(sanctuaryStore.visualProgress),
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
    () => sanctuaryStore.visualProgress >= 0.52,
  );
  const [quantumBeat, setQuantumBeat] = useState<QuantumBeatId>(() =>
    sanctuaryStore.visualProgress >= 0.67 ? 'principles' : 'capabilities',
  );
  const [transitionSilenced, setTransitionSilenced] = useState<boolean>(
    () => sanctuaryStore.visualProgress > 0.44 && sanctuaryStore.visualProgress < 0.52,
  );

  useEffect(() => {
    const unsubs = [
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

  // Strict phase-lock to visualProgress during the 0.44..0.52 Quantum Breach Event Horizon
  // plus continuous Chamber 00..03 & Beat 02-A (0.52-0.67) <-> Beat 02-B (0.67-0.82) tracking
  useEffect(() => {
    let rafId = 0;
    let lastChamber = resolveChamberForProgress(sanctuaryStore.visualProgress);
    let lastReady = sanctuaryStore.visualProgress >= 0.52;
    let lastSilenced =
      sanctuaryStore.visualProgress > 0.44 && sanctuaryStore.visualProgress < 0.52;
    let lastBeat: QuantumBeatId =
      sanctuaryStore.visualProgress >= 0.67 ? 'principles' : 'capabilities';

    const watchThreshold = () => {
      const p = sanctuaryStore.visualProgress;
      const nextChamber = resolveChamberForProgress(p);
      const nextReady = p >= 0.52;
      const nextSilenced = p > 0.44 && p < 0.52;
      const nextBeat: QuantumBeatId = p >= 0.67 ? 'principles' : 'capabilities';
      if (nextChamber !== lastChamber) {
        lastChamber = nextChamber;
        setActiveChamberState(nextChamber);
      }
      if (nextReady !== lastReady) {
        lastReady = nextReady;
        setQuantumFieldReady(nextReady);
      }
      if (nextSilenced !== lastSilenced) {
        lastSilenced = nextSilenced;
        setTransitionSilenced(nextSilenced);
      }
      if (nextBeat !== lastBeat) {
        lastBeat = nextBeat;
        setQuantumBeat(nextBeat);
      }
      rafId = window.requestAnimationFrame(watchThreshold);
    };

    rafId = window.requestAnimationFrame(watchThreshold);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const isOverlayHidden = inspectedProjectId !== null || isIndexOpen || transitionSilenced;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-20 h-[100svh]">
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
          <QuantumFieldChamber
            quantumBeat={quantumBeat}
            prefersReducedMotion={prefersReducedMotion}
          />
        )}
        {!isOverlayHidden && activeChamber === 3 && (
          <ContactRealmChamber prefersReducedMotion={prefersReducedMotion} />
        )}
      </AnimatePresence>
    </div>
  );
}
