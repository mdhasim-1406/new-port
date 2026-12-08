export interface DeviceTier {
  readonly isTouch: boolean;
  readonly isMobileViewport: boolean;
  readonly isConstrainedGPU: boolean;
  readonly maxDpr: number;
  readonly minDpr: number;
  readonly envResolution: 128 | 256;
  readonly rotundaParticleCount: number;
  readonly cryoMoteCount: number;
  readonly hologramTextureScale: number;
  readonly enableDesktopStreakInstancing: boolean;
  readonly reducedMotion: boolean;
}

let cachedTier: DeviceTier | null = null;

/**
 * Safely evaluates a CSS media query across Chrome, Brave Shields, Firefox, and Safari.
 */
export function safeMatchMedia(query: string): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return Boolean(window.matchMedia(query)?.matches);
  } catch {
    return false;
  }
}

/**
 * Safari/iOS-safe idle scheduler (falls back cleanly when `window.requestIdleCallback` is absent).
 */
export function scheduleIdleTask(
  callback: () => void,
  timeoutMs = 1200,
  fallbackDelayMs = 350,
): () => void {
  if (typeof window === 'undefined') return () => {};
  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };
  if (typeof win.requestIdleCallback === 'function') {
    const id = win.requestIdleCallback(callback, { timeout: timeoutMs });
    return () => {
      win.cancelIdleCallback?.(id);
    };
  }
  const timerId = window.setTimeout(callback, fallbackDelayMs);
  return () => {
    window.clearTimeout(timerId);
  };
}

function computeDeviceTier(): DeviceTier {
  if (typeof window === 'undefined') {
    return {
      isTouch: false,
      isMobileViewport: false,
      isConstrainedGPU: false,
      maxDpr: 1.45,
      minDpr: 1.0,
      envResolution: 256,
      rotundaParticleCount: 1800,
      cryoMoteCount: 240,
      hologramTextureScale: 1.0,
      enableDesktopStreakInstancing: true,
      reducedMotion: false,
    };
  }

  let touchPoints = 0;
  let cores = 8;
  let rawDpr = 1;
  let viewportW = 1280;

  try {
    touchPoints = navigator.maxTouchPoints ?? 0;
  } catch {
    touchPoints = 0;
  }

  try {
    cores = navigator.hardwareConcurrency ?? 8;
  } catch {
    cores = 8;
  }

  try {
    rawDpr = window.devicePixelRatio || 1;
    viewportW = window.innerWidth || 1280;
  } catch {
    rawDpr = 1;
    viewportW = 1280;
  }

  const isTouch = safeMatchMedia('(pointer: coarse)') || touchPoints > 0;
  const isMobileViewport = viewportW < 768;
  const isConstrainedGPU = isTouch || viewportW < 900 || cores <= 4;
  const maxDpr = isConstrainedGPU ? 1.0 : Math.min(rawDpr, 1.45);
  const minDpr = isConstrainedGPU ? 0.8 : 1.0;

  return {
    isTouch,
    isMobileViewport,
    isConstrainedGPU,
    maxDpr,
    minDpr,
    envResolution: isConstrainedGPU ? 128 : 256,
    rotundaParticleCount: isConstrainedGPU ? 420 : 1800,
    cryoMoteCount: isConstrainedGPU ? 90 : 240,
    hologramTextureScale: isConstrainedGPU ? 0.5 : 1.0,
    enableDesktopStreakInstancing: !isConstrainedGPU,
    reducedMotion: safeMatchMedia('(prefers-reduced-motion: reduce)'),
  };
}

/**
 * Memoized boot-time hardware & viewport capability tier (never sniffs WebGL vendor/renderer strings).
 */
export function getDeviceTier(): DeviceTier {
  if (!cachedTier) {
    cachedTier = computeDeviceTier();
  }
  return cachedTier;
}

export const DEVICE_TIER: DeviceTier = getDeviceTier();
