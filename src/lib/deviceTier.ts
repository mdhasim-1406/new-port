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

  const isTouch =
    window.matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints ?? 0) > 0;
  const isMobileViewport = window.innerWidth < 768;
  const isConstrainedGPU =
    isTouch || window.innerWidth < 900 || (navigator.hardwareConcurrency ?? 8) <= 4;
  const rawDpr = window.devicePixelRatio || 1;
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
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  };
}

/**
 * Memoized boot-time hardware & viewport capability tier for 60fps desktop/mobile scaling.
 */
export function getDeviceTier(): DeviceTier {
  if (!cachedTier) {
    cachedTier = computeDeviceTier();
  }
  return cachedTier;
}

export const DEVICE_TIER: DeviceTier = getDeviceTier();
