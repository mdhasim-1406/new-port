import { useEffect, useMemo, useRef } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { sanctuaryStore, triggerQuantumCollapse } from '../lib/sanctuaryStore';
import { useReducedMotionRef } from './shaders/motionPreference';

const PYLON_URL = '/models/quantum-pylon.glb';
const CRYOSTAT_URL = '/models/quantum-cryostat.glb';
const PYLON_Z_STATIONS = [8.0, 4.6, 1.2, -2.2, -5.6, -9.0, -12.4, -15.8, -19.2, -22.6] as const;
const DECK_NAMES = ['Deck_01', 'Deck_02', 'Deck_03', 'Deck_04', 'Deck_05'] as const;
const DECK_ARTICULATE_OFFSETS = [0.16, 0.08, 0.0, -0.08, -0.16] as const;
const MOTE_COUNT = 600;
const SLIT_CYAN = new THREE.Color('#38BDF8');
const SLIT_BRASS = new THREE.Color('#C69B6D');

type ExtendGLTFLoader = NonNullable<Parameters<typeof useGLTF>[3]>;
const extendMeshoptLoader: ExtendGLTFLoader = (loader) => {
  loader.setMeshoptDecoder(MeshoptDecoder);
};

useGLTF.preload(PYLON_URL, true, false, extendMeshoptLoader);
useGLTF.preload(CRYOSTAT_URL, true, false, extendMeshoptLoader);

function hashUnit(index: number, salt: number): number {
  const x = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

const waveFloorVertexShader = /* glsl */ `
uniform float uTime;
uniform float uCollapseAge;
uniform vec2 uCoreXZ;

varying vec2 vWorldXZ;
varying float vCamDist;
varying float vCrest;
varying float vShock;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldXZ = wp.xz;

  float dCore = length(wp.xz - uCoreXZ);
  float w1 = sin(dCore * 1.15 - uTime * 1.15);
  float w2 = cos(wp.x * 0.42 + wp.z * 0.36 + uTime * 0.62);
  float w3 = sin((wp.x - wp.z) * 0.28 - uTime * 0.44);
  float wave = (w1 * 0.48 + w2 * 0.32 + w3 * 0.20) * 0.09;

  // Radial wave-collapse shockwave expanding smoothly outward over 1.6s
  float shock = 0.0;
  if (uCollapseAge >= 0.0 && uCollapseAge < 2.2) {
    float radius = uCollapseAge * 14.5;
    float band = exp(-pow((dCore - radius) / 1.45, 2.0));
    float env = smoothstep(0.0, 0.08, uCollapseAge) * (1.0 - smoothstep(0.85, 2.0, uCollapseAge));
    shock = band * env;
  }

  wp.y += wave + shock * 0.24 * sin((dCore - uCollapseAge * 14.5) * 2.8);
  vCrest = wave / 0.09;
  vShock = shock;

  vec4 mv = viewMatrix * wp;
  vCamDist = max(-mv.z, 0.1);
  gl_Position = projectionMatrix * mv;
}
`;

const waveFloorFragmentShader = /* glsl */ `
uniform vec3 uVoid;
uniform vec3 uTealNode;
uniform vec3 uCyan;
uniform vec3 uBrass;
uniform vec2 uCoreXZ;

varying vec2 vWorldXZ;
varying float vCamDist;
varying float vCrest;
varying float vShock;

void main() {
  float dCore = length(vWorldXZ - uCoreXZ);

  float gridX = 1.0 - smoothstep(0.0, 0.045, abs(fract(vWorldXZ.x * 0.25) - 0.5));
  float gridZ = 1.0 - smoothstep(0.0, 0.045, abs(fract(vWorldXZ.y * 0.25) - 0.5));
  float grid = max(gridX, gridZ) * 0.28;

  float radialRings = 1.0 - smoothstep(0.0, 0.05, abs(fract(dCore * 0.34) - 0.5));
  float nodeGlow = smoothstep(0.35, 1.0, vCrest) * 0.42;

  vec3 col = uVoid;
  col = mix(col, uTealNode, clamp(grid + radialRings * 0.36 + nodeGlow * 0.5, 0.0, 0.85));
  col += uBrass * (nodeGlow * 0.22 + radialRings * 0.08);
  col += (uCyan * 0.65 + uBrass * 0.5) * vShock * 0.85;

  float distFade = exp(-pow(vCamDist * 0.025, 2.0));
  col = mix(uVoid, col, distFade);

  float edgeMask = 1.0 - smoothstep(26.0, 38.0, length(vec2(vWorldXZ.x * 0.9, (vWorldXZ.y + 18.0) * 0.55)));
  gl_FragColor = vec4(col, clamp((0.78 + vShock * 0.22) * edgeMask, 0.0, 0.96));
}
`;

const veilVertexShader = /* glsl */ `
uniform float uTime;
uniform float uPhaseShift;
varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewDir;

void main() {
  vUv = uv;
  vec3 pos = position;
  float ripple = sin(pos.y * 2.4 - uTime * 1.4 + uPhaseShift) * 0.045;
  pos.x += normalize(vec2(pos.x, pos.z) + 1e-4).x * ripple;
  pos.z += normalize(vec2(pos.x, pos.z) + 1e-4).y * ripple;

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vNormalView = normalize(normalMatrix * normal);
  vViewDir = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;

const veilFragmentShader = /* glsl */ `
uniform float uTime;
uniform float uPhaseShift;
uniform float uHoverGain;
uniform vec3 uCyan;
uniform vec3 uBrass;

varying vec2 vUv;
varying vec3 vNormalView;
varying vec3 vViewDir;

void main() {
  float ndotv = clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0);
  float fresnel = pow(1.0 - ndotv, 2.2);
  float vFade = smoothstep(0.0, 0.18, vUv.y) * (1.0 - smoothstep(0.82, 1.0, vUv.y));
  float bands = 0.5 + 0.5 * sin(vUv.y * 22.0 - uTime * 1.9 + uPhaseShift);

  vec3 col = mix(uCyan, uBrass, clamp(0.28 + bands * 0.35 + uHoverGain * 0.42, 0.0, 1.0));
  float alpha = clamp((0.02 + fresnel * 0.10 + bands * 0.03) * vFade * (1.0 + uHoverGain * 0.45), 0.0, 0.12);
  gl_FragColor = vec4(col, alpha);
}
`;

const moteVertexShader = /* glsl */ `
uniform float uTime;
uniform float uPixelRatio;
uniform float uHoverGain;
uniform float uCollapseAge;

attribute vec3 aOrbitMeta; // radius, speed, seed

varying float vSeed;
varying float vAlpha;

void main() {
  float r = aOrbitMeta.x;
  float spd = aOrbitMeta.y * (1.0 + uHoverGain * 0.85);
  float seed = aOrbitMeta.z;
  vSeed = seed;

  float collapseTighten = 1.0;
  if (uCollapseAge >= 0.0 && uCollapseAge < 1.4) {
    collapseTighten = 1.0 - 0.35 * sin(min(uCollapseAge / 1.4, 1.0) * 3.14159);
  }

  float angle = atan(position.z, position.x) + uTime * spd;
  vec3 pos = vec3(
    cos(angle) * r * collapseTighten,
    position.y + sin(uTime * 0.9 + seed * 6.283) * 0.08,
    sin(angle) * r * collapseTighten
  );

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vAlpha = (0.35 + 0.45 * seed) * (1.0 + uHoverGain * 0.3);
  gl_PointSize = clamp((1.5 + seed * 1.6) * (uPixelRatio * 24.0 / max(-mv.z, 1.0)), 1.5, 5.5);
  gl_Position = projectionMatrix * mv;
}
`;

const moteFragmentShader = /* glsl */ `
uniform vec3 uCyan;
uniform vec3 uBrass;

varying float vSeed;
varying float vAlpha;

void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float r2 = dot(uv, uv);
  if (r2 > 0.25) discard;
  float soft = smoothstep(0.25, 0.02, r2);
  vec3 col = mix(uCyan, uBrass, smoothstep(0.35, 0.85, vSeed));
  gl_FragColor = vec4(col, soft * vAlpha);
}
`;

interface PylonPairState {
  leftGroup: THREE.Group;
  rightGroup: THREE.Group;
  slitMaterials: THREE.MeshStandardMaterial[];
  baseZ: number;
}

interface CryoRigState {
  decks: (THREE.Object3D | null)[];
  deckBaseY: number[];
  deckSlitMaterials: THREE.MeshStandardMaterial[];
  core: THREE.Object3D | null;
  ring: THREE.Object3D | null;
}

/**
 * Realm B — Quantum Dimension (`easedProgress >= 0.52`, zero GPU work while in Sanctuary Realm A):
 * - Continuous Standing-Wave Interference Floor with radial wave-collapse shockwave
 * - Chamber 02: 10 pairs (20 Blender pylons) forming an interactive Waveguide Corridor
 *   with live traveling cyan/brass pulses + parting forward sanctuary doors in Beat 02-B
 * - Chamber 03: Blender 5-Deck Quantum Cryostat Monolith + paired GLSL standing-wave veils +
 *   CTA deck articulation + COPY EMAIL wave collapse
 */
export function QuantumRealm() {
  const { size, viewport } = useThree();
  const reducedMotionRef = useReducedMotionRef();
  const pylonGltf = useGLTF(PYLON_URL, true, false, extendMeshoptLoader);
  const cryoGltf = useGLTF(CRYOSTAT_URL, true, false, extendMeshoptLoader);

  const corridorRootRef = useRef<THREE.Group>(null);
  const cryostatGroupRef = useRef<THREE.Group>(null);
  const floorMatRef = useRef<THREE.ShaderMaterial | null>(null);
  const veilMatARef = useRef<THREE.ShaderMaterial | null>(null);
  const veilMatBRef = useRef<THREE.ShaderMaterial | null>(null);
  const motesMatRef = useRef<THREE.ShaderMaterial | null>(null);

  const pylonPairsRef = useRef<PylonPairState[]>([]);
  const cryoRigRef = useRef<CryoRigState | null>(null);

  const elapsedRef = useRef(0);
  const lastCollapseTokenRef = useRef(sanctuaryStore.quantumCollapseTime);
  const collapseStartShaderTimeRef = useRef(-100);
  const deckArticulateRef = useRef(0);
  const pulseSpeedRef = useRef(1.0);
  const doorSlideRef = useRef(0);
  const scratchCorePosRef = useRef(new THREE.Vector3(2.15, 0.35, -34.0));

  const floorGeo = useMemo(() => new THREE.PlaneGeometry(76, 84, 64, 64), []);
  const veilGeoA = useMemo(
    () => new THREE.CylinderGeometry(1.18, 0.56, 2.2, 48, 24, true),
    [],
  );
  const veilGeoB = useMemo(
    () => new THREE.CylinderGeometry(1.06, 0.48, 2.0, 48, 24, true),
    [],
  );

  const motesGeo = useMemo(() => {
    const positions = new Float32Array(MOTE_COUNT * 3);
    const orbitMeta = new Float32Array(MOTE_COUNT * 3);
    for (let i = 0; i < MOTE_COUNT; i++) {
      const a = hashUnit(i, 1.3) * Math.PI * 2;
      const r = 0.52 + hashUnit(i, 2.7) * 0.88;
      const y = -1.55 + hashUnit(i, 4.1) * 1.15;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(a) * r;
      orbitMeta[i * 3] = r;
      orbitMeta[i * 3 + 1] = (hashUnit(i, 5.9) > 0.5 ? 1 : -1) * (0.18 + hashUnit(i, 7.1) * 0.28);
      orbitMeta[i * 3 + 2] = hashUnit(i, 9.3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aOrbitMeta', new THREE.BufferAttribute(orbitMeta, 3));
    return geo;
  }, []);

  const materials = useMemo(() => {
    const floorMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCollapseAge: { value: -10 },
        uCoreXZ: { value: new THREE.Vector2(2.15, -34.0) },
        uVoid: { value: new THREE.Color('#070B0E') },
        uTealNode: { value: new THREE.Color('#142733') },
        uCyan: { value: new THREE.Color('#38BDF8') },
        uBrass: { value: new THREE.Color('#C69B6D') },
      },
      vertexShader: waveFloorVertexShader,
      fragmentShader: waveFloorFragmentShader,
      transparent: true,
      depthWrite: true,
    });

    const makeVeilMat = (phase: number) =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uPhaseShift: { value: phase },
          uHoverGain: { value: 0 },
          uCyan: { value: new THREE.Color('#38BDF8') },
          uBrass: { value: new THREE.Color('#C69B6D') },
        },
        vertexShader: veilVertexShader,
        fragmentShader: veilFragmentShader,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      });

    const motesMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
        uHoverGain: { value: 0 },
        uCollapseAge: { value: -10 },
        uCyan: { value: new THREE.Color('#38BDF8') },
        uBrass: { value: new THREE.Color('#C69B6D') },
      },
      vertexShader: moteVertexShader,
      fragmentShader: moteFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });

    return {
      floorMat,
      veilMatA: makeVeilMat(0.0),
      veilMatB: makeVeilMat(Math.PI * 0.85),
      motesMat,
    };
  }, []);

  // Build 10 Waveguide Pylon pairs (20 instances) + isolate Cryostat materials in mount effect
  const cryoScene = useMemo(() => cryoGltf.scene.clone(true), [cryoGltf.scene]);

  useEffect(() => {
    floorMatRef.current = materials.floorMat;
    veilMatARef.current = materials.veilMatA;
    veilMatBRef.current = materials.veilMatB;
    motesMatRef.current = materials.motesMat;

    const corridorRoot = corridorRootRef.current;
    const createdPairs: PylonPairState[] = [];
    const disposablePylonMats: THREE.Material[] = [];

    if (corridorRoot) {
      corridorRoot.clear();
      for (const zStation of PYLON_Z_STATIONS) {
        const leftGroup = new THREE.Group();
        leftGroup.position.set(-4.6, -2.4, zStation);
        const rightGroup = new THREE.Group();
        rightGroup.position.set(4.6, -2.4, zStation);
        rightGroup.rotation.y = Math.PI;

        const slitMaterials: THREE.MeshStandardMaterial[] = [];

        for (const host of [leftGroup, rightGroup]) {
          const clone = pylonGltf.scene.clone(true);
          clone.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              const clonedMats = mats.map((m) => {
                const c = m.clone();
                disposablePylonMats.push(c);
                if (
                  obj.name.includes('WaveguideSlit') &&
                  c instanceof THREE.MeshStandardMaterial
                ) {
                  slitMaterials.push(c);
                }
                return c;
              });
              obj.material = Array.isArray(obj.material) ? clonedMats : clonedMats[0];
            }
          });
          host.add(clone);
        }

        corridorRoot.add(leftGroup, rightGroup);
        createdPairs.push({ leftGroup, rightGroup, slitMaterials, baseZ: zStation });
      }
    }
    pylonPairsRef.current = createdPairs;

    // Prepare Cryostat isolated material clones and node refs
    const disposableCryoMats: THREE.Material[] = [];
    const deckSlitMaterials: THREE.MeshStandardMaterial[] = [];
    cryoScene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const clonedMats = mats.map((m) => {
          const c = m.clone();
          disposableCryoMats.push(c);
          if (
            c instanceof THREE.MeshStandardMaterial &&
            c.name.includes('CyanSlit')
          ) {
            deckSlitMaterials.push(c);
          }
          return c;
        });
        obj.material = Array.isArray(obj.material) ? clonedMats : clonedMats[0];
      }
    });

    const decks = DECK_NAMES.map((name) => cryoScene.getObjectByName(name) ?? null);
    const deckBaseY = decks.map((d) => (d ? d.position.y : 0));
    cryoRigRef.current = {
      decks,
      deckBaseY,
      deckSlitMaterials,
      core: cryoScene.getObjectByName('Cryo_Core') ?? null,
      ring: cryoScene.getObjectByName('Cryo_Ring') ?? null,
    };

    return () => {
      floorGeo.dispose();
      veilGeoA.dispose();
      veilGeoB.dispose();
      motesGeo.dispose();
      materials.floorMat.dispose();
      materials.veilMatA.dispose();
      materials.veilMatB.dispose();
      materials.motesMat.dispose();
      for (const m of disposablePylonMats) m.dispose();
      for (const m of disposableCryoMats) m.dispose();
      corridorRoot?.clear();
      pylonPairsRef.current = [];
      cryoRigRef.current = null;
    };
  }, [
    cryoScene,
    floorGeo,
    materials,
    motesGeo,
    pylonGltf.scene,
    veilGeoA,
    veilGeoB,
  ]);

  useFrame((_state, delta) => {
    // Strictly zero GPU uniform / animation work while in Sanctuary Realm A
    if (sanctuaryStore.easedProgress < 0.52) return;

    const dt = Math.min(delta, 0.05);
    const reduced = reducedMotionRef.current;
    if (!reduced) {
      elapsedRef.current += dt;
    }

    // Track COPY EMAIL / Core Click collapse event
    if (sanctuaryStore.quantumCollapseTime !== lastCollapseTokenRef.current) {
      lastCollapseTokenRef.current = sanctuaryStore.quantumCollapseTime;
      collapseStartShaderTimeRef.current = elapsedRef.current;
    }
    const collapseAge =
      collapseStartShaderTimeRef.current >= 0
        ? elapsedRef.current - collapseStartShaderTimeRef.current
        : -10;

    // Responsive Cryostat positioning: right 52% on desktop vs upper 42% on mobile
    const desktopWeight = smoothstep(768, 1024, size.width);
    const corePos = scratchCorePosRef.current;
    corePos.set(
      THREE.MathUtils.lerp(0.0, 2.15, desktopWeight),
      THREE.MathUtils.lerp(1.75, 0.35, desktopWeight),
      -34.0,
    );
    if (cryostatGroupRef.current) {
      cryostatGroupRef.current.position.copy(corePos);
      cryostatGroupRef.current.scale.setScalar(THREE.MathUtils.lerp(0.88, 1.28, desktopWeight));
    }

    // Update continuous standing-wave floor
    const fMat = floorMatRef.current;
    if (fMat) {
      fMat.uniforms.uTime.value = elapsedRef.current;
      fMat.uniforms.uCollapseAge.value = collapseAge;
      fMat.uniforms.uCoreXZ.value.set(corePos.x, corePos.z);
    }

    // Chamber 02 Pylon Pulse Choreography & Beat 02-B Parting Doors
    const capHovered = sanctuaryStore.hoveredCapabilityIndex !== null;
    pulseSpeedRef.current = THREE.MathUtils.damp(
      pulseSpeedRef.current,
      capHovered ? 3.2 : 1.0,
      5.0,
      dt,
    );
    const targetDoorSlide = smoothstep(0.67, 0.77, sanctuaryStore.easedProgress);
    doorSlideRef.current = THREE.MathUtils.damp(
      doorSlideRef.current,
      targetDoorSlide,
      reduced ? 24 : 5.5,
      dt,
    );

    const pairs = pylonPairsRef.current;
    for (let i = 0; i < pairs.length; i++) {
      const pair = pairs[i];
      const slideOut = i >= 8 ? doorSlideRef.current * 1.8 : 0;
      pair.leftGroup.position.x = -4.6 - slideOut;
      pair.rightGroup.position.x = 4.6 + slideOut;

      const phaseWave =
        0.5 +
        0.5 *
          Math.sin(elapsedRef.current * 2.2 * pulseSpeedRef.current - i * 0.72);
      const slitIntensity = capHovered ? 1.4 + phaseWave * 2.6 : 0.85 + phaseWave * 1.35;

      for (const slitMat of pair.slitMaterials) {
        Reflect.set(slitMat, 'emissiveIntensity', slitIntensity);
        if (capHovered) {
          slitMat.emissive.copy(SLIT_CYAN).lerp(SLIT_BRASS, phaseWave * 0.65);
        } else {
          slitMat.emissive.copy(SLIT_CYAN);
        }
      }
    }

    // Chamber 03 Cryostat Articulation & Kinetic Motion
    const hoveredContact = sanctuaryStore.hoveredContactAction;
    const isContactHover =
      hoveredContact === 'email' ||
      hoveredContact === 'github' ||
      hoveredContact === 'linkedin' ||
      hoveredContact === 'resume';
    const isCollapsing = collapseAge >= 0 && collapseAge < 0.55;
    const targetArticulate = isCollapsing ? 0.0 : isContactHover ? 1.0 : 0.0;
    deckArticulateRef.current = THREE.MathUtils.damp(
      deckArticulateRef.current,
      targetArticulate,
      isCollapsing ? 16.0 : 6.5,
      dt,
    );
    const articulate = deckArticulateRef.current;

    const rig = cryoRigRef.current;
    if (rig) {
      for (let i = 0; i < rig.decks.length; i++) {
        const deck = rig.decks[i];
        if (!deck) continue;
        const hoverBreath = reduced ? 0 : Math.sin(elapsedRef.current * 1.1 + i * 0.45) * 0.008;
        deck.position.y =
          rig.deckBaseY[i] + DECK_ARTICULATE_OFFSETS[i] * articulate + hoverBreath;
      }

      if (rig.core && !reduced) {
        rig.core.rotation.y = elapsedRef.current * 0.16;
        rig.core.rotation.x = Math.sin(elapsedRef.current * 0.42) * 0.12;
      }
      if (rig.ring && !reduced) {
        rig.ring.rotation.y = -elapsedRef.current * 0.22;
        rig.ring.rotation.z = Math.sin(elapsedRef.current * 0.55) * 0.08;
      }
      for (const slitMat of rig.deckSlitMaterials) {
        Reflect.set(slitMat, 'emissiveIntensity', 1.8 + articulate * 1.6);
        slitMat.emissive.copy(isContactHover ? SLIT_BRASS : SLIT_CYAN);
      }
    }

    // Subtle pointer lean on Cryostat ensemble
    if (cryostatGroupRef.current && !reduced) {
      const targetTiltX = THREE.MathUtils.clamp(sanctuaryStore.pointer.y * -0.05, -0.06, 0.06);
      const targetTiltY = THREE.MathUtils.clamp(sanctuaryStore.pointer.x * 0.08, -0.09, 0.09);
      cryostatGroupRef.current.rotation.x = THREE.MathUtils.damp(
        cryostatGroupRef.current.rotation.x,
        targetTiltX,
        4.5,
        dt,
      );
      cryostatGroupRef.current.rotation.y = THREE.MathUtils.damp(
        cryostatGroupRef.current.rotation.y,
        targetTiltY,
        4.5,
        dt,
      );
    }

    // Standing wave curtains & confined core motes
    const vA = veilMatARef.current;
    if (vA) {
      vA.uniforms.uTime.value = elapsedRef.current;
      vA.uniforms.uHoverGain.value = articulate;
    }
    const vB = veilMatBRef.current;
    if (vB) {
      vB.uniforms.uTime.value = elapsedRef.current;
      vB.uniforms.uHoverGain.value = articulate;
    }
    const mMat = motesMatRef.current;
    if (mMat) {
      mMat.uniforms.uTime.value = elapsedRef.current;
      mMat.uniforms.uPixelRatio.value = Math.min(viewport.dpr || 1, 1.5);
      mMat.uniforms.uHoverGain.value = articulate;
      mMat.uniforms.uCollapseAge.value = collapseAge;
    }
  });

  return (
    <group name="quantum-realm">
      {/* Standing-Wave Interference Floor (z = +16 down to z = -56) */}
      <mesh
        name="quantum-interference-floor"
        geometry={floorGeo}
        material={materials.floorMat}
        position={[0, -2.4, -20]}
        rotation={[-Math.PI / 2, 0, 0]}
        frustumCulled={false}
      />

      {/* Ambient Waveguide Corridor Illumination */}
      <pointLight position={[0, 2.8, -4.0]} color="#38BDF8" intensity={5.2} distance={26} decay={2} />
      <pointLight position={[0, 2.4, -17.5]} color="#C69B6D" intensity={4.8} distance={24} decay={2} />

      {/* Chamber 02: 10 Pairs (20 instanced/cloned) Blender Waveguide Pylons */}
      <group ref={corridorRootRef} name="quantum-waveguide-corridor" />

      {/* Chamber 03: Blender 5-Deck Quantum Cryostat Monolith */}
      <group
        ref={cryostatGroupRef}
        position={[2.15, 0.35, -34.0]}
        name="quantum-cryostat-stage"
      >
        <primitive object={cryoScene} />

        {/* Dedicated 3-Point Cryostat Architectural Studio Rig */}
        <pointLight position={[-2.6, 2.2, 3.2]} color="#E8C59B" intensity={24} distance={14} decay={2} />
        <pointLight position={[2.8, 1.4, -2.8]} color="#38BDF8" intensity={20} distance={14} decay={2} />
        <pointLight position={[0.0, -2.4, 2.2]} color="#2B3B46" intensity={8} distance={10} decay={2} />

        {/* Paired Translucent Standing-Wave Interference Veils around Cryostat envelope */}
        <mesh
          name="cryostat-wave-veil-a"
          geometry={veilGeoA}
          material={materials.veilMatA}
          position={[0, 0.55, 0]}
          frustumCulled={false}
        />
        <mesh
          name="cryostat-wave-veil-b"
          geometry={veilGeoB}
          material={materials.veilMatB}
          position={[0, 0.45, 0]}
          rotation={[0, 0.45, 0]}
          frustumCulled={false}
        />

        {/* Subtle slow-orbiting subatomic motes confined strictly around Cryo_Core */}
        <points
          name="cryostat-core-motes"
          geometry={motesGeo}
          material={materials.motesMat}
          frustumCulled={false}
        />

        {/* Clickable Cryostat hit volume triggering radial wave collapse */}
        <mesh
          name="cryostat-collapse-hit"
          position={[0, 0.1, 0]}
          onClick={(e) => {
            e.stopPropagation();
            triggerQuantumCollapse();
          }}
        >
          <cylinderGeometry args={[1.25, 0.65, 3.3, 16]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
    </group>
  );
}
