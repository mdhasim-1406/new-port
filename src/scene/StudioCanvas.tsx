import { Component, Suspense, useMemo, useState, type ReactNode } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  scrollStore,
  THEME_PALETTES,
  type StudioTheme,
  type ViewMode,
} from '../lib/scrollStore';
import { SculptureStage } from './SculptureStage';
import { StudioLights } from './StudioLights';

interface ErrorBoundaryState {
  hasError: boolean;
}

class SceneErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function TactileFallback({ theme }: { theme: StudioTheme }) {
  const palette = THEME_PALETTES[theme];
  return (
    <div
      className="fixed inset-0 z-0 pointer-events-none flex items-center justify-center"
      aria-hidden="true"
    >
      <div
        className="w-[46vmin] h-[58vmin] rounded-[46%_54%_48%_52%/42%_48%_52%_58%] opacity-40 transition-colors duration-300"
        style={{
          background: `radial-gradient(circle at 35% 30%, ${palette.sculptureBase}, transparent 75%)`,
        }}
      />
    </div>
  );
}

function canCreateWebGLContext(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

const SRGB_CUR = { r: 0, g: 0, b: 0 };
const SRGB_TARGET = { r: 0, g: 0, b: 0 };

function lerpPerceptualSrgb(
  current: THREE.Color,
  target: THREE.Color,
  alpha: number,
): void {
  current.getRGB(SRGB_CUR, THREE.SRGBColorSpace);
  target.getRGB(SRGB_TARGET, THREE.SRGBColorSpace);
  current.setRGB(
    THREE.MathUtils.lerp(SRGB_CUR.r, SRGB_TARGET.r, alpha),
    THREE.MathUtils.lerp(SRGB_CUR.g, SRGB_TARGET.g, alpha),
    THREE.MathUtils.lerp(SRGB_CUR.b, SRGB_TARGET.b, alpha),
    THREE.SRGBColorSpace,
  );
}

function ThemeAtmosphere({ theme }: { theme: StudioTheme }) {
  const [initialBg] = useState(() => THEME_PALETTES[theme].bgCanvas);
  const targetBgColor = useMemo(
    () => new THREE.Color(THEME_PALETTES[theme].bgCanvas),
    [theme],
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const alpha = Math.min(1, dt * 6);
    const isBasalt = theme === 'basalt';
    const { scene, gl, size } = state;

    if (scene.background instanceof THREE.Color) {
      lerpPerceptualSrgb(scene.background, targetBgColor, alpha);
    }

    const isMobile = size.width < 768;
    const mobileRecede = isMobile
      ? THREE.MathUtils.smoothstep(scrollStore.progress, 0.14, 0.34)
      : 0;
    const baseFog = isBasalt ? 0.072 : 0.065;
    const targetFogDensity = THREE.MathUtils.lerp(baseFog, 0.175, mobileRecede);

    if (scene.fog instanceof THREE.FogExp2) {
      lerpPerceptualSrgb(scene.fog.color, targetBgColor, alpha);
      scene.fog.density = THREE.MathUtils.damp(
        scene.fog.density,
        targetFogDensity,
        3.8,
        dt,
      );
    }

    const targetExposure = isBasalt ? 1.06 : 1.0;
    gl.toneMappingExposure = THREE.MathUtils.damp(
      gl.toneMappingExposure,
      targetExposure,
      5.0,
      dt,
    );
  });

  return (
    <>
      <color attach="background" args={[initialBg]} />
      <fogExp2 attach="fog" args={[initialBg, 0.072]} />
    </>
  );
}

interface StudioCanvasProps {
  theme: StudioTheme;
  viewMode: ViewMode;
}

export function StudioCanvas({ theme, viewMode }: StudioCanvasProps) {
  const [webglReady, setWebglReady] = useState<boolean>(() => canCreateWebGLContext());

  if (!webglReady) {
    return <TactileFallback theme={theme} />;
  }

  return (
    <SceneErrorBoundary fallback={<TactileFallback theme={theme} />}>
      <div
        className="fixed inset-0 z-0 pointer-events-auto"
        style={{ touchAction: 'pan-y' }}
        aria-hidden="true"
      >
        <Canvas
          dpr={[1, 2]}
          camera={{ position: [0, 0, 4.6], fov: 36, near: 0.1, far: 40 }}
          gl={{
            antialias: true,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: theme === 'basalt' ? 1.06 : 1.0,
          }}
          onCreated={({ gl }) => {
            gl.domElement.addEventListener('webglcontextlost', (e) => {
              e.preventDefault();
              setWebglReady(false);
            });
          }}
        >
          <ThemeAtmosphere theme={theme} />
          <StudioLights theme={theme} />
          <Suspense fallback={null}>
            <SculptureStage theme={theme} viewMode={viewMode} />
          </Suspense>
        </Canvas>
      </div>
    </SceneErrorBoundary>
  );
}
