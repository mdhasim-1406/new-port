import { useEffect, useRef, type RefObject } from 'react';
import { safeMatchMedia } from '../../lib/deviceTier';

/**
 * Tracks `(prefers-reduced-motion: reduce)` inside a ref so WebGL `useFrame`
 * loops can pause ambient drift safely across Chrome, Brave, Firefox, and Safari.
 */
export function useReducedMotionRef(): RefObject<boolean> {
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    reducedMotionRef.current = safeMatchMedia('(prefers-reduced-motion: reduce)');
    try {
      if (typeof window.matchMedia !== 'function') return undefined;
      const media = window.matchMedia('(prefers-reduced-motion: reduce)');
      const onChange = (event: MediaQueryListEvent) => {
        reducedMotionRef.current = event.matches;
      };
      if (typeof media.addEventListener === 'function') {
        media.addEventListener('change', onChange);
        return () => media.removeEventListener('change', onChange);
      }
      media.addListener?.(onChange);
      return () => media.removeListener?.(onChange);
    } catch {
      return undefined;
    }
  }, []);

  return reducedMotionRef;
}
