import { useEffect, useRef, type RefObject } from 'react';

/**
 * Tracks `(prefers-reduced-motion: reduce)` inside a ref so WebGL `useFrame`
 * loops can pause ambient drift without triggering React re-renders.
 */
export function useReducedMotionRef(): RefObject<boolean> {
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = media.matches;

    const onChange = (event: MediaQueryListEvent) => {
      reducedMotionRef.current = event.matches;
    };
    media.addEventListener('change', onChange);
    return () => {
      media.removeEventListener('change', onChange);
    };
  }, []);

  return reducedMotionRef;
}
