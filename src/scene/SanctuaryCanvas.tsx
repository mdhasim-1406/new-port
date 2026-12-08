import { Component, type ErrorInfo, type ReactNode, Suspense, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { SanctuaryFallback } from '../components/SanctuaryFallback';
import { DEVICE_TIER } from '../lib/deviceTier';
import { sanctuaryStore } from '../lib/sanctuaryStore';
import { CameraRail } from './CameraRail';
import { PostFX } from './PostFX';
import { SanctuaryWorld } from './SanctuaryWorld';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class WebGLErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Graceful architectural 2D fallback rendered below; avoid noisy crashes on unsupported GPUs
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function canCreateWebGLContext(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const contextAttrs: WebGLContextAttributes = {
      powerPreference: DEVICE_TIER.isTouch ? 'default' : 'high-performance',
      failIfMajorPerformanceCaveat: false,
    };
    const gl =
      canvas.getContext('webgl2', contextAttrs) ??
      canvas.getContext('webgl', contextAttrs);
    const available = Boolean(gl && !gl.isContextLost());
    try {
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      // Ignore browsers where lose_context extension is disabled
    }
    return available;
  } catch {
    return false;
  }
}

/**
 * Single-pass native WebGL <Canvas> (zero FBO post-processing) paired with
 * zero-GPU CSS edge vignette and compositor-driven `breachFlash` portal veil.
 */
export function SanctuaryCanvas() {
  const [webglSupported] = useState<boolean>(() => canCreateWebGLContext());
  const [contextLost, setContextLost] = useState(false);
  const [forceFallback, setForceFallback] = useState(false);
  const [canvasKey, setCanvasKey] = useState(0);
  const [maxDpr] = useState<number>(() => DEVICE_TIER.maxDpr);
  const [dpr, setDpr] = useState<number>(maxDpr);
  const breachVeilRef = useRef<HTMLDivElement>(null);
  const cleanupContextListenersRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let rafId = 0;
    let lastFlash = -1;

    const syncBreachVeil = () => {
      const next = Math.min(1, Math.max(0, sanctuaryStore.breachFlash));
      if (Math.abs(next - lastFlash) > 0.002 && breachVeilRef.current) {
        lastFlash = next;
        breachVeilRef.current.style.opacity = next.toFixed(3);
      }
      rafId = window.requestAnimationFrame(syncBreachVeil);
    };

    rafId = window.requestAnimationFrame(syncBreachVeil);
    return () => {
      window.cancelAnimationFrame(rafId);
      cleanupContextListenersRef.current?.();
      cleanupContextListenersRef.current = null;
    };
  }, []);

  if (!webglSupported || forceFallback) {
    return <SanctuaryFallback />;
  }

  return (
    <div
      className="fixed inset-0 z-0 pointer-events-auto sanctuary-viewport-lock"
      style={{ width: '100vw', height: '100vh', touchAction: 'pan-y' }}
    >
      <WebGLErrorBoundary fallback={<SanctuaryFallback />}>
        <Canvas
          key={canvasKey}
          shadows={false}
          dpr={dpr}
          camera={{ position: [0, 1.35, 14.5], fov: 42, near: 0.1, far: 140 }}
          gl={{
            antialias: !DEVICE_TIER.isConstrainedGPU,
            alpha: false,
            depth: true,
            stencil: false,
            powerPreference: DEVICE_TIER.isTouch ? 'default' : 'high-performance',
            failIfMajorPerformanceCaveat: false,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.08,
          }}
          onCreated={({ gl }) => {
            cleanupContextListenersRef.current?.();
            const domEl = gl.domElement;
            const handleContextLost = (event: Event) => {
              event.preventDefault();
              setContextLost(true);
            };
            const handleContextRestored = () => {
              setContextLost(false);
            };
            domEl.addEventListener('webglcontextlost', handleContextLost);
            domEl.addEventListener('webglcontextrestored', handleContextRestored);
            cleanupContextListenersRef.current = () => {
              domEl.removeEventListener('webglcontextlost', handleContextLost);
              domEl.removeEventListener('webglcontextrestored', handleContextRestored);
            };
          }}
        >
          <Suspense fallback={null}>
            <SanctuaryWorld />
            <CameraRail />
            <PostFX maxDpr={maxDpr} onDprChange={setDpr} />
          </Suspense>
        </Canvas>
      </WebGLErrorBoundary>

      {contextLost && (
        <div
          role="status"
          className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-[#0C100F]/95 px-6 text-center"
        >
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-[var(--signal-brass)]">
            WebGL Context Paused
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setContextLost(false);
                setCanvasKey((k) => k + 1);
              }}
              className="border border-[var(--signal-brass)] bg-[#111714] px-4 py-2 font-mono text-xs uppercase tracking-[0.18em] text-[#EAE6DF] transition-colors hover:bg-[var(--signal-brass)] hover:text-[#0C100F]"
            >
              RENDERING ENGINE PAUSED · TAP TO RESTORE
            </button>
            <button
              type="button"
              onClick={() => setForceFallback(true)}
              className="border border-[var(--hairline)] px-4 py-2 font-mono text-xs uppercase tracking-[0.16em] text-[var(--ink-muted)] transition-colors hover:border-[var(--signal-brass)] hover:text-[#EAE6DF]"
            >
              OPEN 2D ARCHIVE
            </button>
          </div>
        </div>
      )}

      {/* Zero-GPU edge vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10"
        style={{
          background:
            'radial-gradient(ellipse 84% 78% at 50% 50%, rgba(12,16,15,0) 56%, rgba(12,16,15,0.44) 100%)',
        }}
      />

      {/* Lightweight GPU-composited Quantum Breach flash veil driven directly via RAF */}
      <div
        ref={breachVeilRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-10"
        style={{
          opacity: 0,
          willChange: 'opacity',
          background:
            'radial-gradient(circle, rgba(235,226,210,0.92) 0%, rgba(56,189,248,0.28) 55%, rgba(7,11,14,0) 100%)',
        }}
      />
    </div>
  );
}
