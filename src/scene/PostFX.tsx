import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { DEVICE_TIER } from '../lib/deviceTier';
import { sanctuaryStore } from '../lib/sanctuaryStore';

interface PostFXProps {
  maxDpr: number;
  onDprChange: (nextDpr: number) => void;
}

declare global {
  interface Window {
    __sanctuaryPerf?: {
      drawCalls: number;
      triangles: number;
      fps: number;
    };
  }
}

/**
 * Zero-FBO Rolling FPS & Adaptive DPR Monitor:
 * R3F renders straight to the native hardware framebuffer in 1 single pass
 * (zero EffectComposer offscreen render targets). Checks rolling FPS every 1.0s
 * and steps DPR cleanly down to `DEVICE_TIER.minDpr` under sustained load (<45fps),
 * restoring up to `DEVICE_TIER.maxDpr` once headroom stabilizes (>57fps for 2s).
 */
export function PostFX({ maxDpr, onDprChange }: PostFXProps) {
  const framesRef = useRef(0);
  const windowElapsedRef = useRef(0);
  const currentDprRef = useRef(maxDpr);
  const highStreakSecRef = useRef(0);

  useFrame((state, delta) => {
    if (typeof window !== 'undefined') {
      window.__sanctuaryPerf = {
        drawCalls: state.gl.info.render.calls,
        triangles: state.gl.info.render.triangles,
        fps: sanctuaryStore.fps,
      };
    }

    const dt = Math.min(delta, 0.05);
    framesRef.current += 1;
    windowElapsedRef.current += dt;

    if (windowElapsedRef.current < 1.0) return;

    const avgFps = framesRef.current / windowElapsedRef.current;
    const clampedFps = Math.max(1, Math.round(avgFps));
    sanctuaryStore.fps = clampedFps;

    const windowSec = windowElapsedRef.current;
    framesRef.current = 0;
    windowElapsedRef.current = 0;

    const minDpr = DEVICE_TIER.minDpr;
    const targetMaxDpr = Math.min(maxDpr, DEVICE_TIER.maxDpr);

    if (avgFps < 45) {
      highStreakSecRef.current = 0;
      if (currentDprRef.current > minDpr + 0.01) {
        currentDprRef.current = minDpr;
        onDprChange(minDpr);
      }
      return;
    }

    if (avgFps > 57) {
      highStreakSecRef.current += windowSec;
      if (highStreakSecRef.current >= 2.0 && currentDprRef.current < targetMaxDpr - 0.01) {
        currentDprRef.current = targetMaxDpr;
        onDprChange(targetMaxDpr);
      }
    } else {
      highStreakSecRef.current = 0;
    }
  });

  return null;
}
