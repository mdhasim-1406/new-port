import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { PROFILE, PROJECTS } from '../data/portfolio';
import {
  CHAMBER_BANDS,
  flyToChamber,
  inspectProject,
  sanctuaryStore,
  setIndexOpen,
  subscribeActiveChamber,
  subscribeActiveProjectIndex,
  subscribeIndexOpen,
} from '../lib/sanctuaryStore';
import type { ChamberIndex, ProjectId, ProjectIndex } from '../types/sanctuary';

export function IndexOverlay() {
  const titleId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const prefersReducedMotion = Boolean(useReducedMotion());

  const [isOpen, setIsOpenState] = useState<boolean>(() => sanctuaryStore.isIndexOpen);
  const [activeChamber, setActiveChamberState] = useState<ChamberIndex>(
    () => sanctuaryStore.activeChamber,
  );
  const [activeProjectIndex, setActiveProjectIndexState] = useState<ProjectIndex>(
    () => sanctuaryStore.activeProjectIndex,
  );

  useEffect(() => {
    const unsubOpen = subscribeIndexOpen(setIsOpenState);
    const unsubChamber = subscribeActiveChamber(setActiveChamberState);
    const unsubProject = subscribeActiveProjectIndex(setActiveProjectIndexState);
    return () => {
      unsubOpen();
      unsubChamber();
      unsubProject();
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const raf = window.requestAnimationFrame(() => {
        closeButtonRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(raf);
    }

    if (previousFocusRef.current) {
      if (sanctuaryStore.inspectedProjectId === null) {
        previousFocusRef.current.focus();
      }
      previousFocusRef.current = null;
    }
    return undefined;
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIndexOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const handleClose = () => {
    setIndexOpen(false);
  };

  const handleSelectChamber = (chamberIndex: ChamberIndex) => {
    setIndexOpen(false);
    flyToChamber(chamberIndex);
  };

  const handleVisitRelic = (projectIndex: number) => {
    setIndexOpen(false);
    flyToChamber(1, projectIndex);
  };

  const handleOpenCaseStudy = (projectId: ProjectId) => {
    setIndexOpen(false);
    inspectProject(projectId);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          data-lenis-prevent
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
          onClick={handleClose}
          className="pointer-events-auto fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-[#111714] text-[var(--ink-primary)]"
        >
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="mx-auto flex min-h-full w-full max-w-[var(--rail-max-width)] flex-col justify-between px-[var(--gutter)] py-6 md:py-9"
          >
            {/* Overlay Top Bar */}
            <div className="flex items-center justify-between border-b border-[var(--hairline)] pb-5">
              <div className="flex items-center gap-3">
                <span className="h-2 w-2 bg-[var(--signal-ember)]" aria-hidden="true" />
                <h2
                  id={titleId}
                  className="font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--ink-primary)] sm:text-[12px]"
                >
                  ARCHIVE INDEX · {PROFILE.monogram}
                </h2>
              </div>

              <button
                ref={closeButtonRef}
                type="button"
                onClick={handleClose}
                aria-label="Close archive index"
                className="cursor-pointer border border-[var(--hairline)] bg-[var(--bg-void)] px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--ink-primary)] transition-colors duration-200 hover:border-[var(--signal-brass)] hover:text-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-brass)] sm:text-[11px]"
              >
                CLOSE [ESC]
              </button>
            </div>

            {/* Main Two-Column Directory: Chambers & Exhibition Relics */}
            <div className="my-auto grid grid-cols-1 gap-10 py-8 lg:grid-cols-12 lg:gap-14 lg:py-12">
              {/* Left Column: 4 Spatial Chambers */}
              <section aria-label="Chambers" className="lg:col-span-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--signal-brass)]">
                  01 / SPATIAL CHAMBERS
                </p>

                <ul className="mt-4 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
                  {CHAMBER_BANDS.map((band) => {
                    const isActive = activeChamber === band.index;
                    return (
                      <li key={band.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectChamber(band.index)}
                          className="group flex w-full cursor-pointer items-center justify-between py-4 text-left transition-colors focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-brass)]"
                        >
                          <div className="flex items-baseline gap-4">
                            <span
                              className={`font-mono text-[11px] tracking-[0.14em] ${
                                isActive ? 'text-[var(--signal-ember)]' : 'text-[var(--ink-muted)]'
                              }`}
                            >
                              {band.code}
                            </span>
                            <span className="font-sans text-[clamp(1.2rem,2.2vw,1.65rem)] font-medium tracking-[-0.025em] text-[var(--ink-primary)] transition-colors group-hover:text-[var(--signal-brass)]">
                              {band.title}
                            </span>
                          </div>

                          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-muted)] transition-colors group-hover:text-[var(--signal-brass)]">
                            {isActive ? 'ACTIVE · ENTER →' : 'ENTER →'}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>

              {/* Right Column: 4 Rotunda Projects */}
              <section aria-label="Project Relics" className="lg:col-span-7">
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--signal-brass)]">
                  02 / EXHIBITION ROTUNDA RELICS
                </p>

                <ul className="mt-4 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
                  {PROJECTS.map((project, idx) => {
                    const typedIndex = idx as ProjectIndex;
                    const isFocused = activeChamber === 1 && activeProjectIndex === typedIndex;
                    return (
                      <li
                        key={project.id}
                        className="flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-3">
                            <span
                              className={`font-mono text-[11px] tracking-[0.14em] ${
                                isFocused ? 'text-[var(--signal-ember)]' : 'text-[var(--signal-brass)]'
                              }`}
                            >
                              {project.index}
                            </span>
                            <h3 className="font-sans text-[clamp(1.15rem,2vw,1.45rem)] font-medium tracking-[-0.02em] text-[var(--ink-primary)]">
                              {project.title}
                            </h3>
                          </div>
                          <p className="mt-1 pl-7 text-[13px] leading-[1.45] text-[var(--ink-muted)]">
                            {project.subtitle}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2 pl-7 sm:pl-0">
                          <button
                            type="button"
                            onClick={() => handleVisitRelic(idx)}
                            className="cursor-pointer border border-[var(--hairline)] bg-[var(--bg-void)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-primary)] transition-colors duration-200 hover:border-[var(--signal-brass)] hover:text-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-brass)]"
                          >
                            VISIT RELIC ↗
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenCaseStudy(project.id)}
                            className="cursor-pointer border border-[var(--ink-primary)] bg-[var(--ink-primary)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--bg-void)] transition-colors duration-200 hover:border-[var(--signal-brass)] hover:bg-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-brass)]"
                          >
                            CASE STUDY →
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            </div>

            {/* Footer Meta */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--hairline)] pt-4 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
              <span>{PROFILE.eyebrow}</span>
              <div className="flex items-center gap-5">
                <a
                  href={PROFILE.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition-colors hover:text-[var(--signal-brass)]"
                >
                  GITHUB ↗
                </a>
                <a
                  href={PROFILE.linkedinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition-colors hover:text-[var(--signal-brass)]"
                >
                  LINKEDIN ↗
                </a>
                <a
                  href={PROFILE.resumeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition-colors hover:text-[var(--signal-brass)]"
                >
                  RÉSUMÉ ↗
                </a>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
