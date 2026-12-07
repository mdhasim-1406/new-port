import { Component, type ErrorInfo, type ReactNode, Suspense, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { CameraRail } from './CameraRail';
import { PostFX } from './PostFX';
import { RelicRotunda } from './RelicRotunda';
import { SanctuaryWorld } from './SanctuaryWorld';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class CanvasErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Graceful fallback rendered below; avoid noisy crashes on unsupported GPUs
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
    const gl =
      canvas.getContext('webgl2', { powerPreference: 'high-performance' }) ??
      canvas.getContext('webgl', { powerPreference: 'high-performance' });
    return Boolean(gl && !gl.isContextLost());
  } catch {
    return false;
  }
}

function SanctuaryStaticFallback() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none"
      style={{
        background:
          'radial-gradient(ellipse 80% 60% at 50% 32%, #16201B 0%, #111714 55%, #101312 100%)',
      }}
    />
  );
}

/**
 * Fixed full-viewport R3F Canvas for The Basalt Archive with graceful WebGL fallback
 * (ErrorBoundary, capability probe, and webglcontextlost recovery).
 */
export function SanctuaryCanvas() {
  const [webglSupported] = useState<boolean>(() => canCreateWebGLContext());
  const [contextLost, setContextLost] = useState(false);
  const cleanupContextListenersRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupContextListenersRef.current?.();
      cleanupContextListenersRef.current = null;
    };
  }, []);

  if (!webglSupported || contextLost) {
    return <SanctuaryStaticFallback />;
  }

  return (
    <div
      className="fixed inset-0 z-0 pointer-events-auto"
      style={{ touchAction: 'pan-y' }}
    >
      <CanvasErrorBoundary fallback={<SanctuaryStaticFallback />}>
        <Canvas
          shadows
          dpr={[1, 1.5]}
          camera={{ position: [0, 1.35, 14.5], fov: 42, near: 0.1, far: 140 }}
          gl={{
            antialias: true,
            powerPreference: 'high-performance',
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
            <RelicRotunda />
            <PostFX />
          </Suspense>
        </Canvas>
      </CanvasErrorBoundary>
    </div>
  );
}
