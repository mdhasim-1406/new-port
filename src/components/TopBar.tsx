import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Menu, X } from 'lucide-react';
import { PROFILE } from '../data/portfolio';
import {
  scrollStore,
  scrollToSection,
  setScrollLocked,
  setStudioTheme,
  setViewMode,
} from '../lib/scrollStore';
import type { StudioTheme, ViewMode } from '../types/scene';

export interface TopBarProps {
  theme: StudioTheme;
  onThemeChange: (theme: StudioTheme) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
}

const NAV_LINKS = [
  { index: '01', label: 'Capabilities', href: '#capabilities' },
  { index: '02', label: 'Work', href: '#work' },
  { index: '03', label: 'Process', href: '#process' },
  { index: '04', label: 'Contact', href: '#contact' },
] as const;

const VIEW_MODE_OPTIONS: { id: ViewMode; label: string }[] = [
  { id: 'assembled', label: 'ASSEMBLED' },
  { id: 'exploded', label: 'EXPLODED' },
];

const THEME_OPTIONS: { id: StudioTheme; label: string }[] = [
  { id: 'basalt', label: 'BASALT' },
  { id: 'travertine', label: 'TRAVERTINE' },
];

export function TopBar({ theme, onThemeChange, viewMode, onViewModeChange }: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    let rafId = 0;
    const syncProgress = () => {
      if (progressBarRef.current) {
        const clamped = Math.max(0, Math.min(1, scrollStore.progress));
        progressBarRef.current.style.transform = `scaleX(${clamped.toFixed(4)})`;
      }
      rafId = window.requestAnimationFrame(syncProgress);
    };

    rafId = window.requestAnimationFrame(syncProgress);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    setScrollLocked(menuOpen);
    return () => {
      setScrollLocked(false);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const handleJump = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault();
    setMenuOpen(false);
    scrollToSection(href);
  };

  const handleViewMode = (next: ViewMode) => {
    setViewMode(next);
    onViewModeChange(next);
  };

  const handleTheme = (next: StudioTheme) => {
    setStudioTheme(next);
    onThemeChange(next);
  };

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-30 border-b border-[var(--hairline)] bg-[var(--bg-canvas)]">
        <div className="mx-auto flex max-w-[var(--rail-max-width)] items-center justify-between gap-4 px-[var(--gutter)] py-3.5">
          {/* Left: Monogram */}
          <a
            href="#hero"
            onClick={(e) => handleJump(e, '#hero')}
            className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[var(--ink-primary)] transition-colors hover:text-[var(--signal-accent)] focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-[var(--signal-accent)]"
          >
            {PROFILE.monogram}
          </a>

          {/* Center: Quiet editorial jump links */}
          <nav aria-label="Primary navigation" className="hidden items-center gap-7 md:flex">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={(e) => handleJump(e, item.href)}
                className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)] focus-visible:outline-1 focus-visible:outline-offset-4 focus-visible:outline-[var(--signal-accent)]"
              >
                {item.label}
              </a>
            ))}
          </nav>

          {/* Right: Monochrome architectural view mode & theme toggles */}
          <div className="hidden items-center gap-2.5 md:flex">
            <div
              role="group"
              aria-label="Apparatus view mode"
              className="flex items-center border border-[var(--hairline)]"
            >
              {VIEW_MODE_OPTIONS.map((opt, idx) => {
                const active = viewMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleViewMode(opt.id)}
                    className={`cursor-pointer px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-[var(--signal-accent)] ${
                      idx > 0 ? 'border-l border-[var(--hairline)]' : ''
                    } ${
                      active
                        ? 'bg-[var(--ink-primary)] text-[var(--bg-canvas)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div
              role="group"
              aria-label="Studio theme"
              className="flex items-center border border-[var(--hairline)]"
            >
              {THEME_OPTIONS.map((opt, idx) => {
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleTheme(opt.id)}
                    className={`cursor-pointer px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-[var(--signal-accent)] ${
                      idx > 0 ? 'border-l border-[var(--hairline)]' : ''
                    } ${
                      active
                        ? 'bg-[var(--ink-primary)] text-[var(--bg-canvas)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mobile Menu Trigger */}
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="mobile-editorial-drawer"
            aria-label="Open navigation menu"
            onClick={() => setMenuOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 border border-[var(--hairline)] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-primary)] transition-colors hover:border-[var(--ink-primary)] md:hidden"
          >
            <span>Menu</span>
            <Menu className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* 1px Scroll Progress Hairline */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 bottom-[-1px] left-0 h-px overflow-hidden"
        >
          <div
            ref={progressBarRef}
            className="h-full w-full origin-left bg-[var(--signal-accent)]"
            style={{ transform: 'scaleX(0)' }}
          />
        </div>
      </header>

      {/* Mobile Full-Screen Editorial Drawer */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            id="mobile-editorial-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Site navigation"
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -12 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-40 flex flex-col justify-between bg-[var(--bg-canvas)] px-[var(--gutter)] py-4 md:hidden"
          >
            <div>
              <div className="flex items-center justify-between border-b border-[var(--hairline)] pb-3.5">
                <span className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[var(--ink-primary)]">
                  {PROFILE.monogram}
                </span>
                <button
                  type="button"
                  aria-label="Close navigation menu"
                  onClick={() => setMenuOpen(false)}
                  className="inline-flex cursor-pointer items-center gap-1.5 border border-[var(--hairline)] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-primary)]"
                >
                  <span>Close</span>
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <nav aria-label="Mobile navigation" className="mt-8 border-t border-[var(--hairline)]">
                {NAV_LINKS.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={(e) => handleJump(e, item.href)}
                    className="flex items-baseline justify-between border-b border-[var(--hairline)] py-5 text-[24px] font-medium tracking-[-0.025em] text-[var(--ink-primary)] transition-colors active:text-[var(--signal-accent)]"
                  >
                    <span>{item.label}</span>
                    <span className="font-mono text-[11px] text-[var(--signal-accent)]">{item.index}</span>
                  </a>
                ))}
              </nav>
            </div>

            {/* Bottom Controls */}
            <div className="space-y-4 border-t border-[var(--hairline)] pt-5 pb-4">
              <div>
                <div className="mb-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                  Apparatus View
                </div>
                <div role="group" aria-label="Apparatus view mode" className="grid grid-cols-2 border border-[var(--hairline)]">
                  {VIEW_MODE_OPTIONS.map((opt, idx) => {
                    const active = viewMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleViewMode(opt.id)}
                        className={`cursor-pointer py-2.5 font-mono text-[10px] uppercase tracking-[0.12em] ${
                          idx > 0 ? 'border-l border-[var(--hairline)]' : ''
                        } ${
                          active
                            ? 'bg-[var(--ink-primary)] text-[var(--bg-canvas)]'
                            : 'text-[var(--ink-muted)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                  Studio Surface
                </div>
                <div role="group" aria-label="Studio theme" className="grid grid-cols-2 border border-[var(--hairline)]">
                  {THEME_OPTIONS.map((opt, idx) => {
                    const active = theme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleTheme(opt.id)}
                        className={`cursor-pointer py-2.5 font-mono text-[10px] uppercase tracking-[0.12em] ${
                          idx > 0 ? 'border-l border-[var(--hairline)]' : ''
                        } ${
                          active
                            ? 'bg-[var(--ink-primary)] text-[var(--bg-canvas)]'
                            : 'text-[var(--ink-muted)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
