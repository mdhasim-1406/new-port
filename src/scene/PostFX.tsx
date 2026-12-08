import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { sanctuaryStore } from '../lib/sanctuaryStore';
import { useReducedMotionRef } from './shaders/motionPreference';

const IDLE_ABERRATION = 0.0003;
const MAX_ABERRATION = 0.002;
const VELOCITY_FOR_MAX_ABERRATION = 0.065;
const MAX_POST_DPR = 1.5;

const BasaltPostShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uAberration: { value: IDLE_ABERRATION },
    uTime: { value: 0 },
    uVignetteStrength: { value: 0.4 },
    uVignetteColor: { value: new THREE.Color('#131110') },
    uBreachWarp: { value: 0 },
    uBreachFlash: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uAberration;
    uniform float uTime;
    uniform float uVignetteStrength;
    uniform vec3 uVignetteColor;
    uniform float uBreachWarp;
    uniform float uBreachFlash;

    varying vec2 vUv;

    float filmHash(vec2 p, float t) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031 + vec3(t * 0.13, t * 0.17, t * 0.23));
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float radialDist = length(centered);
      vec2 warpedUv = vUv - centered * (uBreachWarp * 0.14 * (0.35 + radialDist));
      float breachDispersion = uBreachWarp * 0.0008 * (0.4 + radialDist * 0.8);
      vec2 offset = centered * clamp(uAberration * (0.45 + radialDist * 1.1) + breachDispersion, 0.0, 0.0026);

      float r = texture2D(tDiffuse, clamp(warpedUv + offset, 0.001, 0.999)).r;
      vec4 baseSample = texture2D(tDiffuse, clamp(warpedUv, 0.001, 0.999));
      float b = texture2D(tDiffuse, clamp(warpedUv - offset, 0.001, 0.999)).b;
      vec3 color = vec3(r, baseSample.g, b);

      // Subtle 1.8% anti-banding film grain in linear space
      float grain = (filmHash(gl_FragCoord.xy, uTime) - 0.5) * 0.018;
      color = max(color + grain * (0.35 + clamp(dot(color, vec3(0.333)), 0.0, 1.0)), 0.0);

      // Warm edge vignette melting softly into realm void
      float vig = smoothstep(0.46, 1.28, radialDist * 1.45) * uVignetteStrength;
      color = mix(color, uVignetteColor, vig);

      // Event-horizon portal veil at t = 0.60 masking the instant realm swap
      color = mix(color, vec3(0.92, 0.88, 0.80), clamp(uBreachFlash, 0.0, 1.0) * 0.92);

      gl_FragColor = vec4(color, baseSample.a);
    }
  `,
};

interface ComposerPipeline {
  composer: EffectComposer;
  renderTarget: THREE.WebGLRenderTarget;
  renderPass: RenderPass;
  aberrationPass: ShaderPass;
  outputPass: OutputPass;
}

/**
 * Lean native Three.js post-processing pipeline (60fps, bloom-free):
 * RenderPass -> single ShaderPass (velocity + diveIntensity chromatic aberration,
 * warm vignette, 1.8% anti-banding film grain) -> OutputPass.
 * Bypasses composer rendering cleanly under prefers-reduced-motion.
 */
export function PostFX() {
  const { gl, scene, camera, size, viewport } = useThree();
  const reducedMotionRef = useReducedMotionRef();
  const pipelineRef = useRef<ComposerPipeline | null>(null);
  const dampedAberrationRef = useRef(IDLE_ABERRATION);
  const grainClockRef = useRef(0);

  useEffect(() => {
    const initialSize = gl.getSize(new THREE.Vector2());
    const dpr = Math.min(gl.getPixelRatio(), MAX_POST_DPR);
    const width = Math.max(1, initialSize.width);
    const height = Math.max(1, initialSize.height);

    const renderTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(width * dpr)),
      Math.max(1, Math.floor(height * dpr)),
      {
        type: THREE.HalfFloatType,
        samples: gl.capabilities.isWebGL2 ? 4 : 0,
      },
    );

    const composer = new EffectComposer(gl, renderTarget);
    composer.setPixelRatio(dpr);
    composer.setSize(width, height);

    const renderPass = new RenderPass(scene, camera);
    const aberrationPass = new ShaderPass(BasaltPostShader);
    const outputPass = new OutputPass();

    composer.addPass(renderPass);
    composer.addPass(aberrationPass);
    composer.addPass(outputPass);

    pipelineRef.current = {
      composer,
      renderTarget,
      renderPass,
      aberrationPass,
      outputPass,
    };

    return () => {
      pipelineRef.current = null;
      renderPass.dispose();
      aberrationPass.dispose();
      outputPass.dispose();
      composer.dispose();
      renderTarget.dispose();
    };
  }, [gl, scene, camera]);

  useEffect(() => {
    const pipeline = pipelineRef.current;
    if (!pipeline) return;
    const dpr = Math.min(viewport.dpr || gl.getPixelRatio(), MAX_POST_DPR);
    pipeline.composer.setPixelRatio(dpr);
    pipeline.composer.setSize(size.width, size.height);
  }, [gl, size.width, size.height, viewport.dpr]);

  useFrame((_state, delta) => {
    if (reducedMotionRef.current) {
      gl.render(scene, camera);
      return;
    }

    const pipeline = pipelineRef.current;
    if (!pipeline) return;

    const dt = Math.min(delta, 0.05);

    const speedNorm = THREE.MathUtils.clamp(
      Math.abs(sanctuaryStore.velocity) / VELOCITY_FOR_MAX_ABERRATION,
      0,
      1,
    );
    const velocityCurve = speedNorm * speedNorm * (3 - 2 * speedNorm);
    const diveBoost = THREE.MathUtils.clamp(
      Math.max(sanctuaryStore.diveIntensity, sanctuaryStore.breachIntensity),
      0,
      1,
    );
    const combinedDrive = Math.min(1, Math.max(velocityCurve, diveBoost * 0.95));

    const targetAberration = THREE.MathUtils.lerp(
      IDLE_ABERRATION,
      MAX_ABERRATION,
      combinedDrive,
    );

    dampedAberrationRef.current = THREE.MathUtils.damp(
      dampedAberrationRef.current,
      targetAberration,
      8.0,
      dt,
    );
    grainClockRef.current = (grainClockRef.current + dt) % 100;

    const { uniforms } = pipeline.aberrationPass;
    uniforms.uAberration.value = dampedAberrationRef.current;
    uniforms.uTime.value = grainClockRef.current;
    uniforms.uBreachWarp.value = sanctuaryStore.breachIntensity;
    uniforms.uBreachFlash.value = sanctuaryStore.breachFlash;
    uniforms.uVignetteColor.value.set(
      sanctuaryStore.activeRealm === 'quantum' ? '#070B0E' : '#0C100F',
    );

    pipeline.renderPass.camera = camera;
    pipeline.composer.render(dt);
  }, 1);

  return null;
}
