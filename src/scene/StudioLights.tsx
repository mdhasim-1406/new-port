import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { scrollStore, type StudioTheme } from '../lib/scrollStore';

interface StudioLightsProps {
  theme: StudioTheme;
}

const TRAVERTINE_AMBIENT = new THREE.Color('#f7f4ee');
const BASALT_AMBIENT = new THREE.Color('#d2ccc1');
const TRAVERTINE_KEY = new THREE.Color('#FFF3E2'); // Neutral warm daylight for pale alabaster
const BASALT_KEY = new THREE.Color('#ffdcb3');
const TRAVERTINE_RIM = new THREE.Color('#f8fafd');
const BASALT_RIM = new THREE.Color('#e6eff9');
const TRAVERTINE_EDGE = new THREE.Color('#e2e8f0');
const BASALT_EDGE = new THREE.Color('#c2d6ed');
const TRAVERTINE_FRONT_FILL = new THREE.Color('#e5ecf4');
const BASALT_FRONT_FILL = new THREE.Color('#cad9eb');
const TRAVERTINE_CATCH = new THREE.Color('#ffcf94');
const BASALT_CATCH = new THREE.Color('#e8b878');
const TRAVERTINE_DUST = new THREE.Color('#cec4b4');
const BASALT_DUST = new THREE.Color('#e5dccd');

const MOTE_COUNT = 54;

function createDustMoteTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.45)');
  grad.addColorStop(0.75, 'rgba(255, 255, 255, 0.08)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function deterministicSeed(index: number, salt: number): number {
  const x = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function StudioDustMotes({ theme }: { theme: StudioTheme }) {
  const pointsRef = useRef<THREE.Points>(null);
  const materialRef = useRef<THREE.PointsMaterial>(null);

  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const moteData = useMemo(() => {
    const positions = new Float32Array(MOTE_COUNT * 3);
    const phases = new Float32Array(MOTE_COUNT);
    const speeds = new Float32Array(MOTE_COUNT);

    for (let i = 0; i < MOTE_COUNT; i++) {
      positions[i * 3 + 0] = -1.8 + deterministicSeed(i, 1) * 4.8;
      positions[i * 3 + 1] = -1.9 + deterministicSeed(i, 2) * 3.8;
      positions[i * 3 + 2] = -1.4 + deterministicSeed(i, 3) * 3.2;
      phases[i] = deterministicSeed(i, 4) * Math.PI * 2;
      speeds[i] = 0.018 + deterministicSeed(i, 5) * 0.026;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return { geometry, phases, speeds };
  }, []);

  const spriteTexture = useMemo(() => createDustMoteTexture(), []);

  useEffect(() => {
    return () => {
      moteData.geometry.dispose();
      spriteTexture?.dispose();
    };
  }, [moteData, spriteTexture]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    if (materialRef.current) {
      const targetColor = theme === 'basalt' ? BASALT_DUST : TRAVERTINE_DUST;
      const targetAlpha = theme === 'basalt' ? 0.11 : 0.13;
      materialRef.current.color.lerp(targetColor, Math.min(1, dt * 5));
      materialRef.current.opacity = THREE.MathUtils.damp(
        materialRef.current.opacity,
        targetAlpha,
        4.0,
        dt,
      );
    }

    if (reducedMotion || !pointsRef.current) return;

    const attr = pointsRef.current.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;

    for (let i = 0; i < MOTE_COUNT; i++) {
      const idx = i * 3;
      const phase = moteData.phases[i];
      const speed = moteData.speeds[i];

      arr[idx + 0] += Math.sin(t * 0.25 + phase) * 0.008 * dt;
      arr[idx + 1] += speed * dt;
      arr[idx + 2] += Math.cos(t * 0.2 + phase * 1.3) * 0.006 * dt;

      if (arr[idx + 1] > 1.95) {
        arr[idx + 1] = -1.95;
      }
    }
    attr.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} geometry={moteData.geometry} frustumCulled={false}>
      <pointsMaterial
        ref={materialRef}
        map={spriteTexture ?? undefined}
        size={0.038}
        sizeAttenuation
        transparent
        opacity={0.12}
        color="#cec4b4"
        depthWrite={false}
        blending={THREE.NormalBlending}
      />
    </points>
  );
}

export function StudioLights({ theme }: StudioLightsProps) {
  const ambientRef = useRef<THREE.AmbientLight>(null);
  const keyRef = useRef<THREE.DirectionalLight>(null);
  const frontFillRef = useRef<THREE.DirectionalLight>(null);
  const rimRef = useRef<THREE.DirectionalLight>(null);
  const edgeFillRef = useRef<THREE.DirectionalLight>(null);
  const catchRef = useRef<THREE.PointLight>(null);

  const isBasalt = theme === 'basalt';

  useFrame((_state, delta) => {
    const dt = Math.min(delta, 0.05);
    const colorAlpha = Math.min(1, dt * 6);

    if (ambientRef.current) {
      ambientRef.current.color.lerp(
        isBasalt ? BASALT_AMBIENT : TRAVERTINE_AMBIENT,
        colorAlpha,
      );
      ambientRef.current.intensity = THREE.MathUtils.damp(
        ambientRef.current.intensity,
        isBasalt ? 0.16 : 0.26,
        5.0,
        dt,
      );
    }

    if (keyRef.current) {
      keyRef.current.color.lerp(isBasalt ? BASALT_KEY : TRAVERTINE_KEY, colorAlpha);
      keyRef.current.intensity = THREE.MathUtils.damp(
        keyRef.current.intensity,
        isBasalt ? 1.58 : 1.72,
        5.0,
        dt,
      );
    }

    // Subtle cool front studio softbox fill (+12% in Basalt for crisp chamfered stone front edges)
    if (frontFillRef.current) {
      frontFillRef.current.color.lerp(
        isBasalt ? BASALT_FRONT_FILL : TRAVERTINE_FRONT_FILL,
        colorAlpha,
      );
      frontFillRef.current.intensity = THREE.MathUtils.damp(
        frontFillRef.current.intensity,
        isBasalt ? 0.44 : 0.26,
        5.0,
        dt,
      );
    }

    // Basalt Rim Boost: carve dark basalt silhouette sharply against #141312
    if (rimRef.current) {
      rimRef.current.color.lerp(isBasalt ? BASALT_RIM : TRAVERTINE_RIM, colorAlpha);
      rimRef.current.intensity = THREE.MathUtils.damp(
        rimRef.current.intensity,
        isBasalt ? 3.55 : 1.35,
        5.0,
        dt,
      );
    }

    if (edgeFillRef.current) {
      edgeFillRef.current.color.lerp(isBasalt ? BASALT_EDGE : TRAVERTINE_EDGE, colorAlpha);
      edgeFillRef.current.intensity = THREE.MathUtils.damp(
        edgeFillRef.current.intensity,
        isBasalt ? 1.52 : 0.42,
        5.0,
        dt,
      );
    }

    if (catchRef.current) {
      const activeProject = scrollStore.selectedProjectId ?? scrollStore.hoveredProjectId;
      const isCoreHover =
        scrollStore.hoveredPart === 'Core_Lens' ||
        scrollStore.hoveredPart === 'Core_Ring' ||
        scrollStore.hoveredToolboxTarget === 'core';
      const isWarmCatch =
        activeProject === 'fraudshield' || activeProject === 'aegis' || isCoreHover;
      const targetCatch = isWarmCatch ? (isBasalt ? 2.75 : 1.75) : 0;

      catchRef.current.color.lerp(isBasalt ? BASALT_CATCH : TRAVERTINE_CATCH, colorAlpha);
      catchRef.current.intensity = THREE.MathUtils.damp(
        catchRef.current.intensity,
        targetCatch,
        6.5,
        dt,
      );
    }
  });

  return (
    <>
      {/* Low flat ambient for genuine chiaroscuro sculptural depth */}
      <ambientLight ref={ambientRef} intensity={0.16} color="#d2ccc1" />

      {/* Warm daylight / 3400K key light at 45° front-left-top */}
      <directionalLight
        ref={keyRef}
        position={[-4.4, 5.2, 4.4]}
        intensity={1.58}
        color="#ffdcb3"
      />

      {/* Cool front studio softbox fill (+12% Basalt front-edge chamfer readability) */}
      <directionalLight
        ref={frontFillRef}
        position={[3.4, 1.8, 5.2]}
        intensity={0.44}
        color="#cad9eb"
      />

      {/* Strong crisp grazing rim light behind silhouette (back-right at 140°) */}
      <directionalLight
        ref={rimRef}
        position={[4.2, 2.8, -4.6]}
        intensity={3.55}
        color="#e6eff9"
      />

      {/* Cool edge fill (boosted in Basalt to separate silhouette from #141312) */}
      <directionalLight
        ref={edgeFillRef}
        position={[-3.6, 1.6, -3.8]}
        intensity={1.52}
        color="#c2d6ed"
      />

      {/* Warm specular catch for FraudShield Core_Lens tilt, Aegis & Core spotlight */}
      <pointLight
        ref={catchRef}
        position={[1.9, 0.85, 2.4]}
        intensity={0}
        distance={7.5}
        decay={1.8}
        color="#e8b878"
      />

      <StudioDustMotes theme={theme} />

      {/* Re-bakes static studio IBL only when theme toggles — never per frame */}
      <Environment key={theme} resolution={256} frames={1}>
        {/* Cool overhead diffuser (+12% lift on Basalt front-top readability) */}
        <Lightformer
          form="rect"
          intensity={isBasalt ? 0.64 : 0.94}
          color="#e8eef5"
          position={[0, 6.2, 0.8]}
          rotation={[Math.PI / 2, 0, 0]}
          scale={[8.5, 8.5, 1]}
        />
        {/* Cool front-right softbox fill (+12% Basalt chamfer readability) */}
        <Lightformer
          form="rect"
          intensity={isBasalt ? 1.18 : 0.72}
          color="#dce7f4"
          position={[4.0, 1.5, 5.4]}
          rotation={[0, -Math.PI / 5, 0]}
          scale={[4.5, 5.0, 1]}
        />
        {/* Key panel at 45° front-left (neutral warm daylight #FFF1DC for alabaster Travertine) */}
        <Lightformer
          form="rect"
          intensity={isBasalt ? 2.15 : 2.35}
          color={isBasalt ? '#ffe0b8' : '#FFF1DC'}
          position={[-5.2, 3.6, 4.8]}
          rotation={[0, Math.PI / 4, 0]}
          scale={[5.2, 4.4, 1]}
        />
        {/* Grazing rim strip at 140° back-right (strong boost on Basalt) */}
        <Lightformer
          form="rect"
          intensity={isBasalt ? 4.3 : 2.45}
          color={isBasalt ? '#eef4fc' : '#fff8ef'}
          position={[4.8, 2.2, -5.2]}
          rotation={[0, -(3 * Math.PI) / 4, 0]}
          scale={[2.0, 8.0, 1]}
        />
        {/* Cool secondary silhouette strip at back-left */}
        <Lightformer
          form="rect"
          intensity={isBasalt ? 2.1 : 0.85}
          color="#cbdcf0"
          position={[-4.5, 1.8, -4.8]}
          rotation={[0, (3 * Math.PI) / 4, 0]}
          scale={[1.8, 6.5, 1]}
        />
      </Environment>
    </>
  );
}
