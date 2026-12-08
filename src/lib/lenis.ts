import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { evaluateDwellCurve } from './dwellCurve';
import {
  registerLenis,
  resolveChamberForProgress,
  sanctuaryStore,
  setActiveChamber,
} from './sanctuaryStore';

gsap.registerPlugin(ScrollTrigger);

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function measureSpacerProgress(spacerEl: HTMLElement | null): number {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 0;

  if (spacerEl) {
    const rect = spacerEl.getBoundingClientRect();
    const scrollable = Math.max(1, spacerEl.offsetHeight - window.innerHeight);
    return clamp01(-rect.top / scrollable);
  }

  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  return clamp01(window.scrollY / maxScroll);
}

function applyScrollProgress(raw: number, velocity: number): void {
  const clamped = clamp01(raw);
  sanctuaryStore.rawProgress = clamped;
  sanctuaryStore.easedProgress = evaluateDwellCurve(clamped);
  sanctuaryStore.velocity = Number.isFinite(velocity) ? velocity : 0;
  setActiveChamber(resolveChamberForProgress(clamped));
}

function resolveScrollTargetY(target: string | number): number {
  if (typeof target === 'number') {
    return Number.isFinite(target) ? target : 0;
  }
  if (typeof document === 'undefined') return 0;
  const el = document.querySelector(target);
  if (!el) return 0;
  return el.getBoundingClientRect().top + window.scrollY;
}

/**
 * Initializes sanctuary scroll tracking over the 600vh spacer element,
 * syncing Lenis smooth scrolling with GSAP ScrollTrigger and updating
 * sanctuaryStore progress, dwell-eased progress, velocity, and active chamber.
 * Respects `prefers-reduced-motion: reduce` with a native scroll fallback.
 */
export function initSanctuaryScroll(spacerEl: HTMLElement | null): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  // Enforce deterministic Refresh-to-Threshold reset on every load/reload
  if ('scrollRestoration' in window.history) {
    window.history.scrollRestoration = 'manual';
  }
  window.scrollTo(0, 0);

  sanctuaryStore.rawProgress = 0;
  sanctuaryStore.easedProgress = 0;
  sanctuaryStore.velocity = 0;
  sanctuaryStore.diveIntensity = 0;
  sanctuaryStore.breachIntensity = 0;
  sanctuaryStore.breachFlash = 0;
  sanctuaryStore.activeRealm = 'sanctuary';
  sanctuaryStore.quantumBeat = 'capabilities';
  sanctuaryStore.hoveredCapabilityIndex = null;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let lenis: Lenis | null = null;
  let onTick: ((time: number) => void) | null = null;
  let trigger: ScrollTrigger | null = null;

  const triggerTarget = spacerEl ?? document.documentElement;

  if (!prefersReducedMotion) {
    lenis = new Lenis({
      duration: 1.25,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    lenis.scrollTo(0, { immediate: true });

    registerLenis({
      stop: () => lenis?.stop(),
      start: () => lenis?.start(),
      scrollTo: (target, opts) => {
        lenis?.scrollTo(target, opts);
      },
    });

    lenis.on('scroll', ({ progress, velocity }: { progress: number; velocity: number }) => {
      const nextProgress = spacerEl ? measureSpacerProgress(spacerEl) : progress;
      applyScrollProgress(nextProgress, velocity);
      ScrollTrigger.update();
    });

    onTick = (time: number) => {
      lenis?.raf(time * 1000);
    };
    gsap.ticker.add(onTick);
    gsap.ticker.lagSmoothing(0);
  } else {
    registerLenis({
      stop: () => {},
      start: () => {},
      scrollTo: (target) => {
        window.scrollTo({
          top: resolveScrollTargetY(target),
          behavior: 'auto',
        });
      },
    });
  }

  trigger = ScrollTrigger.create({
    trigger: triggerTarget,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => {
      const velocity = lenis ? lenis.velocity : 0;
      applyScrollProgress(self.progress, velocity);
    },
  });

  const onNativeScroll = () => {
    if (lenis) return;
    applyScrollProgress(measureSpacerProgress(spacerEl), 0);
    ScrollTrigger.update();
  };

  const onResize = () => {
    ScrollTrigger.refresh();
    applyScrollProgress(measureSpacerProgress(spacerEl), lenis ? lenis.velocity : 0);
  };

  window.addEventListener('scroll', onNativeScroll, { passive: true });
  window.addEventListener('resize', onResize, { passive: true });

  // Sync initial scroll position immediately at Threshold (0.00).
  applyScrollProgress(0, 0);
  ScrollTrigger.refresh();

  return () => {
    window.removeEventListener('scroll', onNativeScroll);
    window.removeEventListener('resize', onResize);
    trigger?.kill();
    trigger = null;
    if (onTick) {
      gsap.ticker.remove(onTick);
      onTick = null;
    }
    registerLenis(null);
    lenis?.destroy();
    lenis = null;
  };
}
