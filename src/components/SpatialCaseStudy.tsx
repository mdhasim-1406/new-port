import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { PROJECTS, type PortfolioProject } from '../data/portfolio';
import {
  exitInspection,
  inspectProject,
  sanctuaryStore,
  subscribeInspectedProject,
} from '../lib/sanctuaryStore';
import type { ProjectId } from '../types/sanctuary';

export interface SpatialCaseStudyProps {
  project?: PortfolioProject | null;
  onClose?: () => void;
}

function findProjectById(id: ProjectId | null): PortfolioProject | null {
  if (!id) return null;
  return PROJECTS.find((item) => item.id === id) ?? null;
}

/**
 * Bare architectural spatial case-study overlay docked to the right 50% over a
 * directional gradient on desktop (leaving the live zoomed 3D relic interactive on
 * the left) and to the lower 62% scrollable sheet on mobile.
 */
export function SpatialCaseStudy({ project: controlledProject, onClose }: SpatialCaseStudyProps) {
  const titleId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef(false);
  const desktopScrollRef = useRef<HTMLDivElement>(null);
  const mobileScrollRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = Boolean(useReducedMotion());

  const [inspectedId, setInspectedId] = useState<ProjectId | null>(
    () => sanctuaryStore.inspectedProjectId,
  );

  useEffect(() => {
    if (controlledProject !== undefined) return undefined;
    return subscribeInspectedProject(setInspectedId);
  }, [controlledProject]);

  const project =
    controlledProject !== undefined ? controlledProject : findProjectById(inspectedId);
  const isOpen = project !== null;

  const handleClose = () => {
    if (onClose) {
      onClose();
    } else {
      exitInspection();
    }
  };

  // Focus management: focus Close button only on open, restore previous focus on exit
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      wasOpenRef.current = true;
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const raf = window.requestAnimationFrame(() => {
        closeButtonRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(raf);
    }

    if (!isOpen && wasOpenRef.current) {
      wasOpenRef.current = false;
      if (previousFocusRef.current) {
        previousFocusRef.current.focus();
        previousFocusRef.current = null;
      }
    }

    return undefined;
  }, [isOpen]);

  // Reset scroll offset when switching relics inside macro view
  useEffect(() => {
    if (!project) return;
    if (desktopScrollRef.current) {
      desktopScrollRef.current.scrollTop = 0;
    }
    if (mobileScrollRef.current) {
      mobileScrollRef.current.scrollTop = 0;
    }
  }, [project]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (onClose) {
          onClose();
        } else {
          exitInspection();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const currentIdx = project ? PROJECTS.findIndex((item) => item.id === project.id) : 0;
  const safeIdx = currentIdx >= 0 ? currentIdx : 0;
  const prevProject = PROJECTS[(safeIdx - 1 + PROJECTS.length) % PROJECTS.length];
  const nextProject = PROJECTS[(safeIdx + 1) % PROJECTS.length];

  const handleSwitchProject = (targetId: ProjectId) => {
    inspectProject(targetId);
  };

  return (
    <AnimatePresence>
      {project && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className="pointer-events-none fixed inset-0 z-50 text-[var(--ink-primary)]"
        >
          {/* Desktop directional gradient backdrop: right 50% readable, left half open & interactive */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none fixed inset-0 hidden lg:block"
            style={{
              background:
                'linear-gradient(to left, rgba(16,19,18,0.94) 52%, rgba(16,19,18,0.0) 100%)',
            }}
          />

          {/* Top-right header controls cleanly aligned with SanctuaryFrame gutter */}
          <div className="pointer-events-none fixed inset-x-0 top-0 z-20 mx-auto flex max-w-[var(--rail-max-width)] items-center justify-end gap-3 px-[var(--gutter)] pt-5 md:pt-7">
            {/* Desktop relic switcher */}
            <div className="pointer-events-auto hidden items-center border border-[var(--hairline)] bg-[var(--bg-void)]/85 lg:flex">
              <button
                type="button"
                onClick={() => handleSwitchProject(prevProject.id)}
                aria-label={`Previous case study: ${prevProject.title}`}
                className="cursor-pointer border-r border-[var(--hairline)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-muted)] transition-colors hover:text-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-[var(--signal-brass)]"
              >
                ← PREV
              </button>
              <button
                type="button"
                onClick={() => handleSwitchProject(nextProject.id)}
                aria-label={`Next case study: ${nextProject.title}`}
                className="cursor-pointer px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-muted)] transition-colors hover:text-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-[var(--signal-brass)]"
              >
                NEXT →
              </button>
            </div>

            <button
              ref={closeButtonRef}
              type="button"
              onClick={handleClose}
              aria-label="Close case study"
              className="pointer-events-auto cursor-pointer border border-[var(--hairline)] bg-[var(--bg-void)]/90 px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--ink-primary)] transition-colors duration-200 hover:border-[var(--signal-brass)] hover:text-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-brass)] sm:text-[11px]"
            >
              CLOSE [ESC]
            </button>
          </div>

          {/* Desktop Right-50% Bare Architectural Typography Column */}
          <motion.div
            ref={desktopScrollRef}
            data-lenis-prevent
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 24 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 18 }}
            transition={{ duration: prefersReducedMotion ? 0.1 : 0.36, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto fixed inset-y-0 right-0 hidden overflow-y-auto overscroll-contain pr-[var(--gutter)] pl-8 pt-20 pb-14 lg:block lg:w-[50vw]"
          >
            <CaseStudyBody
              project={project}
              titleId={titleId}
              prevProject={prevProject}
              nextProject={nextProject}
              onSwitch={handleSwitchProject}
              showInlineSwitcher={false}
            />
          </motion.div>

          {/* Mobile / Tablet (< 1024px) Lower 62% Scrollable Architectural Sheet */}
          <motion.div
            ref={mobileScrollRef}
            data-lenis-prevent
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 20 }}
            transition={{ duration: prefersReducedMotion ? 0.1 : 0.34, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto fixed inset-x-0 bottom-0 max-h-[62svh] overflow-y-auto overscroll-contain border-t border-[var(--hairline)] bg-gradient-to-t from-[#101312] via-[#101312]/96 to-[#101312]/80 px-[var(--gutter)] pt-5 pb-10 lg:hidden"
          >
            <CaseStudyBody
              project={project}
              titleId={`${titleId}-mobile`}
              prevProject={prevProject}
              nextProject={nextProject}
              onSwitch={handleSwitchProject}
              showInlineSwitcher
            />
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function CaseStudyBody({
  project,
  titleId,
  prevProject,
  nextProject,
  onSwitch,
  showInlineSwitcher,
}: {
  project: PortfolioProject;
  titleId: string;
  prevProject: PortfolioProject;
  nextProject: PortfolioProject;
  onSwitch: (id: ProjectId) => void;
  showInlineSwitcher: boolean;
}) {
  return (
    <div className="mx-auto max-w-[560px]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hairline)] pb-3">
        <div className="flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.18em] sm:text-[11px]">
          <span className="text-[var(--signal-ember)]">{project.index} / 04</span>
          <span className="h-px w-4 bg-[var(--hairline)]" aria-hidden="true" />
          <span className="text-[var(--ink-muted)]">CASE STUDY</span>
        </div>

        {showInlineSwitcher ? (
          <div className="flex items-center border border-[var(--hairline)] bg-[var(--bg-void)]/75">
            <button
              type="button"
              onClick={() => onSwitch(prevProject.id)}
              aria-label={`Previous case study: ${prevProject.title}`}
              className="cursor-pointer border-r border-[var(--hairline)] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-muted)] transition-colors hover:text-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-[var(--signal-brass)]"
            >
              ← PREV
            </button>
            <button
              type="button"
              onClick={() => onSwitch(nextProject.id)}
              aria-label={`Next case study: ${nextProject.title}`}
              className="cursor-pointer px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-muted)] transition-colors hover:text-[var(--signal-brass)] focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-[var(--signal-brass)]"
            >
              NEXT →
            </button>
          </div>
        ) : (
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
            DRAG RELIC TO INSPECT
          </span>
        )}
      </div>

      <h2
        id={titleId}
        className="mt-5 font-sans text-[clamp(1.85rem,3.4vw,2.75rem)] font-medium leading-[1.04] tracking-[-0.035em] text-[var(--ink-primary)]"
      >
        {project.title}
      </h2>
      <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--signal-brass)]">
        {project.subtitle}
      </p>

      {/* 01 / Problem */}
      <section className="mt-7 border-t border-[var(--hairline)] pt-5">
        <h3 className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--signal-brass)]">
          01 / PROBLEM
        </h3>
        <p className="mt-2.5 text-[14px] leading-[1.68] text-[var(--ink-primary)]/95 sm:text-[15px]">
          {project.problem}
        </p>
      </section>

      {/* 02 / Architecture */}
      <section className="mt-7 border-t border-[var(--hairline)] pt-5">
        <h3 className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--signal-brass)]">
          02 / ARCHITECTURE
        </h3>
        <ul className="mt-3.5 divide-y divide-[var(--hairline)] border-b border-[var(--hairline)]">
          {project.architecture.map((step, idx) => (
            <li
              key={step}
              className="flex gap-4 py-3 text-[13px] leading-[1.6] text-[var(--ink-muted)] sm:text-[14px]"
            >
              <span className="shrink-0 font-mono text-[11px] text-[var(--signal-ember)]">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <span className="text-[var(--ink-primary)]/90">{step}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* 03 / Measured Outcomes */}
      <section className="mt-7 border-t border-[var(--hairline)] pt-5">
        <h3 className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--signal-brass)]">
          03 / MEASURED OUTCOMES
        </h3>
        <ul className="mt-3 space-y-2">
          {project.metrics.map((metric) => (
            <li
              key={metric}
              className="flex items-baseline gap-3 text-[13px] leading-[1.55] text-[var(--ink-primary)] sm:text-[14px]"
            >
              <span className="font-mono text-[11px] text-[var(--signal-brass)]" aria-hidden="true">
                —
              </span>
              <span>{metric}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* 04 / Tech Stack — hairline-delimited typographic list, ZERO pill badges */}
      <section className="mt-7 border-t border-[var(--hairline)] pt-5">
        <h3 className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--signal-brass)]">
          04 / TECH STACK
        </h3>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2 border-y border-[var(--hairline)] py-3 font-mono text-[11px] text-[var(--ink-primary)] sm:text-[12px]">
          {project.stack.map((tech, idx) => (
            <li key={tech} className="flex items-center gap-4">
              <span>{tech}</span>
              {idx < project.stack.length - 1 && (
                <span className="h-3 w-px bg-[var(--hairline)]" aria-hidden="true" />
              )}
            </li>
          ))}
        </ul>
      </section>

      {/* 05 / Repository & Deployment */}
      <section className="mt-7 border-t border-[var(--hairline)] pt-5">
        <h3 className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--signal-brass)]">
          05 / REPOSITORY &amp; DEPLOYMENT
        </h3>
        {project.links.length > 0 ? (
          <div className="mt-4 flex flex-wrap gap-3">
            {project.links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 border border-[var(--ink-primary)] px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-primary)] transition-colors hover:border-[var(--signal-brass)] hover:bg-[var(--signal-brass)] hover:text-[var(--bg-void)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-brass)]"
              >
                <span>{link.label}</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ))}
          </div>
        ) : (
          <p className="mt-3 border-l-2 border-[var(--signal-brass)] pl-3.5 font-mono text-[11px] leading-[1.6] text-[var(--ink-muted)]">
            {project.repoStatus ?? 'Architecture walkthrough available on request.'}
          </p>
        )}
      </section>
    </div>
  );
}
