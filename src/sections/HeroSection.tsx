import { useSyncExternalStore } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowDown } from 'lucide-react';
import { CopyEmailButton } from '../components/CopyEmailButton';
import { PROFILE, PROOF_METRICS } from '../data/portfolio';
import { scrollStore, scrollToSection, subscribeViewMode } from '../lib/scrollStore';

const getViewModeSnapshot = () => scrollStore.viewMode;

export function HeroSection() {
  const viewMode = useSyncExternalStore(
    subscribeViewMode,
    getViewModeSnapshot,
    getViewModeSnapshot,
  );
  const prefersReducedMotion = useReducedMotion();

  return (
    <section
      id="hero"
      data-act-index={0}
      aria-labelledby="hero-heading"
      className="relative flex min-h-[100svh] flex-col justify-end border-b border-[var(--hairline)] pt-[48svh] pb-12 md:justify-center md:pt-28 md:pb-28"
    >
      <div className="w-full md:max-w-[46%] lg:max-w-[44%]">
        {/* Mobile/Tablet Exploded Legend (< 1024px only) */}
        <AnimatePresence>
          {viewMode === 'exploded' && (
            <motion.p
              key="mobile-exploded-legend"
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={{
                duration: prefersReducedMotion ? 0 : 0.22,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="mb-3 border-l border-[var(--signal-accent)] pl-2.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-[var(--ink-muted)] lg:hidden"
            >
              STONE: FULL STACK · BRASS: AI CORE · ARCS: GUARDRAILS
            </motion.p>
          )}
        </AnimatePresence>

        {/* Eyebrow */}
        <div className="mb-5 flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--ink-muted)]">
          <span className="text-[var(--signal-accent)]">01</span>
          <span className="h-px w-6 bg-[var(--hairline)]" aria-hidden="true" />
          <span>{PROFILE.eyebrow}</span>
        </div>

        {/* Display Headline */}
        <h1
          id="hero-heading"
          className="text-[clamp(2.25rem,4.3vw,3.9rem)] font-medium leading-[1.03] tracking-[-0.035em] text-[var(--ink-primary)]"
        >
          {PROFILE.headline}
        </h1>

        {/* Concise Subcopy */}
        <p className="mt-5 max-w-[46ch] text-[15px] leading-[1.62] text-[var(--ink-muted)]">
          {PROFILE.subcopy}
        </p>

        {/* Actions */}
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <a
            href="#work"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('#work');
            }}
            className="inline-flex items-center gap-2 border border-[var(--ink-primary)] bg-[var(--ink-primary)] px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--bg-canvas)] transition-colors duration-200 hover:border-[var(--signal-accent)] hover:bg-[var(--signal-accent)] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[var(--signal-accent)]"
          >
            <span>Selected work</span>
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          <CopyEmailButton email={PROFILE.email} />
        </div>

        {/* 2x2 Architectural Hairline Proof Grid */}
        <div
          aria-label="Key engineering metrics"
          className="mt-7 grid grid-cols-2 border-t border-l border-[var(--hairline)] md:mt-10"
        >
          {PROOF_METRICS.map((metric, idx) => (
            <div
              key={metric.value}
              className="border-r border-b border-[var(--hairline)] bg-[var(--bg-canvas)]/92 p-3.5 md:p-4"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-[20px] font-medium tracking-[-0.02em] text-[var(--ink-primary)]">
                  {metric.value}
                </span>
                <span className="font-mono text-[10px] text-[var(--signal-accent)]">
                  {String(idx + 1).padStart(2, '0')}
                </span>
              </div>
              <p className="mt-1.5 text-[12.5px] leading-[1.45] text-[var(--ink-muted)]">
                {metric.label}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
