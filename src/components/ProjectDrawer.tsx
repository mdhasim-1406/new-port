import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, X } from 'lucide-react';
import type { PortfolioProject } from '../data/portfolio';
import { setScrollLocked } from '../lib/scrollStore';

export interface ProjectDrawerProps {
  project: PortfolioProject | null;
  onClose: () => void;
}

export function ProjectDrawer({ project, onClose }: ProjectDrawerProps) {
  const titleId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    const isOpen = project !== null;
    setScrollLocked(isOpen);

    if (isOpen) {
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const raf = window.requestAnimationFrame(() => {
        closeButtonRef.current?.focus();
      });
      return () => {
        window.cancelAnimationFrame(raf);
        setScrollLocked(false);
      };
    }

    if (previousFocusRef.current) {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }

    return () => {
      setScrollLocked(false);
    };
  }, [project]);

  useEffect(() => {
    if (!project) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [project, onClose]);

  const panelInitial = prefersReducedMotion
    ? { opacity: 0 }
    : isDesktop
      ? { x: '100%' }
      : { y: '100%' };

  const panelAnimate = prefersReducedMotion
    ? { opacity: 1 }
    : isDesktop
      ? { x: 0 }
      : { y: 0 };

  const panelExit = prefersReducedMotion
    ? { opacity: 0 }
    : isDesktop
      ? { x: '100%' }
      : { y: '100%' };

  return (
    <AnimatePresence>
      {project && (
        <div className="fixed inset-0 z-50">
          {/* Backdrop — crisp dim overlay, ZERO backdrop-blur */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-[var(--ink-primary)]/40"
          />

          {/* Slide-over Architectural Drawer */}
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            data-lenis-prevent
            initial={panelInitial}
            animate={panelAnimate}
            exit={panelExit}
            transition={{
              duration: prefersReducedMotion ? 0 : 0.34,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="fixed inset-x-0 bottom-0 flex max-h-[90svh] flex-col border-t border-[var(--hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] md:inset-y-0 md:right-0 md:left-auto md:max-h-none md:w-[min(620px,92vw)] md:border-t-0 md:border-l"
          >
            {/* Sticky Drawer Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-[var(--hairline)] bg-[var(--bg-elevated)] px-6 py-4 sm:px-8">
              <div className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.16em]">
                <span className="text-[var(--signal-accent)]">{project.index}</span>
                <span className="h-px w-5 bg-[var(--hairline)]" aria-hidden="true" />
                <span className="text-[var(--ink-muted)]">Case Study</span>
              </div>

              <button
                ref={closeButtonRef}
                type="button"
                onClick={onClose}
                aria-label="Close project details"
                className="inline-flex cursor-pointer items-center gap-2 border border-[var(--hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-primary)] transition-colors hover:border-[var(--ink-primary)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-accent)]"
              >
                <span>Close</span>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Scrollable Case Study Content */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-6 py-8 sm:px-8 sm:py-10">
              <h2
                id={titleId}
                className="text-[clamp(1.75rem,3vw,2.35rem)] font-medium leading-[1.08] tracking-[-0.03em] text-[var(--ink-primary)]"
              >
                {project.title}
              </h2>
              <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)]">
                {project.subtitle}
              </p>

              {/* Problem */}
              <section className="mt-8 border-t border-[var(--hairline)] pt-6">
                <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--signal-accent)]">
                  01 / Problem
                </h3>
                <p className="mt-3 text-[15px] leading-[1.65] text-[var(--ink-primary)]">
                  {project.problem}
                </p>
              </section>

              {/* Architecture */}
              <section className="mt-8 border-t border-[var(--hairline)] pt-6">
                <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--signal-accent)]">
                  02 / Architecture
                </h3>
                <ul className="mt-4 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
                  {project.architecture.map((step, idx) => (
                    <li key={step} className="flex gap-4 py-3.5 text-[14px] leading-[1.6] text-[var(--ink-muted)]">
                      <span className="shrink-0 font-mono text-[11px] text-[var(--ink-primary)]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Metrics */}
              <section className="mt-8 border-t border-[var(--hairline)] pt-6">
                <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--signal-accent)]">
                  03 / Measured Outcomes
                </h3>
                <ul className="mt-4 space-y-2.5">
                  {project.metrics.map((metric) => (
                    <li
                      key={metric}
                      className="flex items-baseline gap-3 text-[14px] leading-[1.55] text-[var(--ink-primary)]"
                    >
                      <span className="font-mono text-[11px] text-[var(--signal-accent)]" aria-hidden="true">
                        —
                      </span>
                      <span>{metric}</span>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Stack — clean typographic monospaced list, ZERO pill badges */}
              <section className="mt-8 border-t border-[var(--hairline)] pt-6">
                <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--signal-accent)]">
                  04 / Stack
                </h3>
                <p className="mt-3 font-mono text-[12px] leading-[1.8] text-[var(--ink-primary)]">
                  {project.stack.join(' · ')}
                </p>
              </section>

              {/* Links or Private Repo Note */}
              <section className="mt-8 border-t border-[var(--hairline)] pt-6 pb-4">
                <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--signal-accent)]">
                  05 / Repository & Deployment
                </h3>
                {project.links.length > 0 ? (
                  <div className="mt-4 flex flex-wrap gap-3">
                    {project.links.map((link) => (
                      <a
                        key={link.href}
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 border border-[var(--ink-primary)] bg-[var(--bg-elevated)] px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-primary)] transition-colors hover:border-[var(--signal-accent)] hover:bg-[var(--signal-accent)] hover:text-[var(--bg-canvas)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-accent)]"
                      >
                        <span>{link.label}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="mt-4 border border-[var(--hairline)] bg-[var(--bg-elevated)] px-4 py-3 font-mono text-[11px] leading-[1.6] text-[var(--ink-muted)]">
                    {project.repoStatus ?? 'Architecture walkthrough available on request.'}
                  </p>
                )}
              </section>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
