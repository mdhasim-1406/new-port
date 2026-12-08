import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { DEVICE_TIER, getDeviceTier, safeMatchMedia } from './deviceTier';
import { evaluateDwellCurve } from './dwellCurve';
import {
  registerLenis,
  resolveChamberForProgress,
  sanctuaryStore,
  setActiveChamber,
} from './sanctuaryStore';

gsap.registerPlugin(ScrollTrigger);

let activeSpacerEl: HTMLElement | null = null;
let activeDesktopLenis: Lenis | null = null;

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

/**
 * Smoothly scrolls to a normalized progress target (0..1) on both
 * native-touch mobile (`window.scrollTo`) and desktop Lenis (`lenis.scrollTo`).
 */
export function scrollToProgress(targetProgress: number, duration = 1.15): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const clamped = clamp01(targetProgress);
  const maxScroll = activeSpacerEl
    ? Math.max(1, activeSpacerEl.offsetHeight - window.innerHeight)
    : Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const targetY = clamped * maxScroll;

  if (activeDesktopLenis) {
    activeDesktopLenis.start();
    activeDesktopLenis.scrollTo(targetY, { duration });
    return;
  }

  const reduced =
    DEVICE_TIER.reducedMotion ||
    safeMatchMedia('(prefers-reduced-motion: reduce)');
  try {
    window.scrollTo({
      top: targetY,
      behavior: reduced ? 'auto' : 'smooth',
    });
  } catch {
    window.scrollTo(0, targetY);
  }
}

/**
 * Initializes sanctuary scroll tracking over the 780vh spacer element.
 * - On touch / coarse-pointer devices (`DEVICE_TIER.isTouch`) or reduced motion:
 *   uses zero-friction native browser scrolling via a single passive `scroll` listener.
 * - On desktop fine-pointer devices: initializes Lenis smooth wheel momentum
 *   synced with GSAP ScrollTrigger.
 */
export function initSanctuaryScroll(spacerEl: HTMLElement | null): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  activeSpacerEl = spacerEl;

  // Enforce deterministic Refresh-to-Threshold reset on every load/reload
  try {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  } catch {
    // Ignore read-only history restrictions in strict browser sandboxes
  }
  try {
    window.scrollTo(0, 0);
  } catch {
    // No-op if initial scroll is blocked
  }

  sanctuaryStore.rawProgress = 0;
  sanctuaryStore.easedProgress = 0;
  sanctuaryStore.visualProgress = 0;
  sanctuaryStore.velocity = 0;
  sanctuaryStore.diveIntensity = 0;
  sanctuaryStore.breachIntensity = 0;
  sanctuaryStore.breachFlash = 0;
  sanctuaryStore.activeRealm = 'sanctuary';
  sanctuaryStore.quantumBeat = 'capabilities';
  sanctuaryStore.hoveredCapabilityIndex = null;

  const tier = getDeviceTier();
  const prefersReducedMotion =
    tier.reducedMotion || safeMatchMedia('(prefers-reduced-motion: reduce)');

  // Zero-friction native scroll path for touch / coarse-pointer devices & reduced motion
  if (tier.isTouch || prefersReducedMotion) {
    registerLenis(null);

    const onScroll = () => {
      applyScrollProgress(measureSpacerProgress(spacerEl), 0);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    applyScrollProgress(0, 0);

    return () => {
      window.removeEventListener('scroll', onScroll);
      registerLenis(null);
      if (activeSpacerEl === spacerEl) {
        activeSpacerEl = null;
      }
    };
  }

  // Desktop fine-pointer smooth wheel momentum via Lenis + GSAP ScrollTrigger
  const lenis = new Lenis({
    lerp: 0.105,
    wheelMultiplier: 1.08,
    smoothWheel: true,
  });
  activeDesktopLenis = lenis;
  lenis.scrollTo(0, { immediate: true });

  registerLenis({
    stop: () => lenis.stop(),
    start: () => lenis.start(),
    scrollTo: (target, opts) => {
      lenis.scrollTo(target, opts);
    },
  });

  lenis.on('scroll', ({ progress, velocity }: { progress: number; velocity: number }) => {
    const nextProgress = spacerEl ? measureSpacerProgress(spacerEl) : progress;
    applyScrollProgress(nextProgress, velocity);
    ScrollTrigger.update();
  });

  const onTick = (time: number) => {
    lenis.raf(time * 1000);
  };
  gsap.ticker.add(onTick);
  gsap.ticker.lagSmoothing(0);

  const triggerTarget = spacerEl ?? document.documentElement;
  const trigger = ScrollTrigger.create({
    trigger: triggerTarget,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => {
      applyScrollProgress(self.progress, lenis.velocity);
    },
  });

  const onResize = () => {
    ScrollTrigger.refresh();
    applyScrollProgress(measureSpacerProgress(spacerEl), lenis.velocity);
  };

  window.addEventListener('resize', onResize, { passive: true });

  // Sync initial scroll position immediately at Threshold (0.00).
  applyScrollProgress(0, 0);
  ScrollTrigger.refresh();

  return () => {
    window.removeEventListener('resize', onResize);
    trigger.kill();
    gsap.ticker.remove(onTick);
    registerLenis(null);
    lenis.destroy();
    if (activeDesktopLenis === lenis) {
      activeDesktopLenis = null;
    }
    if (activeSpacerEl === spacerEl) {
      activeSpacerEl = null;
    }
  };
}
