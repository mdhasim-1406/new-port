import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { sanctuaryStore } from '../../lib/sanctuaryStore';
import type { ProjectId, ProjectIndex } from '../../types/sanctuary';
import { useReducedMotionRef } from '../shaders/motionPreference';
import {
  type AegisBadgeKey,
  type FraudShieldCardKey,
  getRelicTextures,
} from './relicTextures';

export interface RelicAttachmentsProps {
  projectId: ProjectId;
  clonedScene: THREE.Object3D;
  isFront: boolean;
  isHovered: boolean;
}

const PROJECT_INDEX_BY_ID: Record<ProjectId, ProjectIndex> = {
  aircast: 0,
  fraudshield: 1,
  helpdesk: 2,
  aegis: 3,
};

// Orient India (79 deg E) directly toward +Z on Three.js SphereGeometry UV layout
const INDIA_INITIAL_YAW = (0.25 - (79 + 180) / 360) * Math.PI * 2;

const FRESNEL_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FRESNEL_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uIntensity;

  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    float ndotv = clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.8);
    float pulse = 0.92 + 0.08 * sin(uTime * 1.6);
    float alpha = clamp((fresnel * 0.78 + 0.06) * uIntensity * pulse, 0.0, 0.92);
    vec3 col = uColor * (0.85 + fresnel * 0.75) * uIntensity;
    gl_FragColor = vec4(col, alpha);
  }
`;

const FINGERPRINT_SCAN_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FINGERPRINT_SCAN_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uIntensity;

  varying vec2 vUv;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    if (tex.a < 0.01) discard;

    float scanPos = 0.5 + 0.42 * sin(uTime * 1.85);
    float dist = abs(vUv.y - scanPos);
    float beam = smoothstep(0.08, 0.0, dist);

    vec3 baseCol = tex.rgb * (1.25 + 0.35 * uIntensity);
    vec3 scanCol = vec3(1.0, 0.58, 0.68) * beam * 0.95;
    float alpha = clamp(tex.a * (0.95 + 0.15 * uIntensity) + beam * tex.a * 0.3, 0.0, 1.0);

    gl_FragColor = vec4(baseCol + scanCol, alpha);
  }
`;

interface MountedAttachmentRig {
  disposables: Array<{ dispose: () => void }>;
  mountedGroups: Array<{ parent: THREE.Object3D; child: THREE.Object3D }>;
  // Animated references
  aegisGimbals: {
    outer: THREE.Object3D | null;
    mid: THREE.Object3D | null;
    inner: THREE.Object3D | null;
    core: THREE.Object3D | null;
    coreBaseY: number;
    coreBaseRotY: number;
  } | null;
  aircastRotor: THREE.Object3D | null;
  aircastIndiaSphere: THREE.Mesh | null;
  aircastFresnelMat: THREE.ShaderMaterial | null;
  aircastPm25Card: THREE.Mesh | null;
  fraudFingerprintMat: THREE.ShaderMaterial | null;
  fraudOrbitPanes: THREE.Mesh[];
  fraudRingA: THREE.Mesh | null;
  fraudRingB: THREE.Mesh | null;
  helpdeskWorkflowCard: THREE.Mesh | null;
  glowMaterials: THREE.MeshBasicMaterial[];
}

function mountToAnchor(
  rig: MountedAttachmentRig,
  parent: THREE.Object3D,
  child: THREE.Object3D,
): void {
  parent.add(child);
  rig.mountedGroups.push({ parent, child });
}

function createHologramPlane(
  rig: MountedAttachmentRig,
  width: number,
  height: number,
  texture: THREE.Texture,
  opacity = 0.94,
): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(width, height);
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  rig.disposables.push(geometry, material);
  rig.glowMaterials.push(material);
  return new THREE.Mesh(geometry, material);
}

/**
 * Null-safe holographic attachment and kinetic sub-part animation rig mounted
 * directly into each relic GLB's Anchor_* empties and animated hardware nodes.
 */
export function RelicAttachments({
  projectId,
  clonedScene,
  isFront,
  isHovered,
}: RelicAttachmentsProps) {
  const reducedMotionRef = useReducedMotionRef();
  const rigRef = useRef<MountedAttachmentRig | null>(null);
  const propsRef = useRef({ isFront, isHovered });
  const intensityRef = useRef(0.9);

  useEffect(() => {
    propsRef.current.isFront = isFront;
    propsRef.current.isHovered = isHovered;
  }, [isFront, isHovered]);

  useEffect(() => {
    const textures = getRelicTextures();
    const rig: MountedAttachmentRig = {
      disposables: [],
      mountedGroups: [],
      aegisGimbals: null,
      aircastRotor: null,
      aircastIndiaSphere: null,
      aircastFresnelMat: null,
      aircastPm25Card: null,
      fraudFingerprintMat: null,
      fraudOrbitPanes: [],
      fraudRingA: null,
      fraudRingB: null,
      helpdeskWorkflowCard: null,
      glowMaterials: [],
    };

    if (projectId === 'aegis') {
      const outer = clonedScene.getObjectByName('Gimbal_Outer') ?? null;
      const mid = clonedScene.getObjectByName('Gimbal_Mid') ?? null;
      const inner = clonedScene.getObjectByName('Gimbal_Inner') ?? null;
      const core = clonedScene.getObjectByName('Core_Faceted') ?? null;

      rig.aegisGimbals = {
        outer,
        mid,
        inner,
        core,
        coreBaseY: core ? core.position.y : 0,
        coreBaseRotY: core ? core.rotation.y : 0,
      };

      const coreAnchor = clonedScene.getObjectByName('Anchor_CoreA');
      if (coreAnchor) {
        const emblem = createHologramPlane(rig, 0.24, 0.24, textures.aegisEmblem, 0.96);
        emblem.position.set(0, 0, 0.01);
        mountToAnchor(rig, coreAnchor, emblem);
      }

      const badgeSpecs: readonly {
        anchorName: string;
        key: AegisBadgeKey;
        offset: [number, number, number];
      }[] = [
        { anchorName: 'Anchor_Context', key: 'context', offset: [0, 0.015, 0.04] },
        { anchorName: 'Anchor_Tool', key: 'tool', offset: [-0.04, 0, 0.042] },
        { anchorName: 'Anchor_State', key: 'state', offset: [0.04, 0, 0.042] },
        { anchorName: 'Anchor_Recovery', key: 'recovery', offset: [0, 0.045, 0.045] },
      ];

      for (const spec of badgeSpecs) {
        const anchor = clonedScene.getObjectByName(spec.anchorName);
        if (!anchor) continue;
        const plaque = createHologramPlane(
          rig,
          0.42,
          0.1575,
          textures.aegisBadges[spec.key],
          0.94,
        );
        plaque.position.set(...spec.offset);
        plaque.renderOrder = 3;
        mountToAnchor(rig, anchor, plaque);
      }
    } else if (projectId === 'aircast') {
      rig.aircastRotor = clonedScene.getObjectByName('Anemometer_Rotor') ?? null;

      const globeAnchor = clonedScene.getObjectByName('Anchor_Globe');
      if (globeAnchor) {
        const globeGroup = new THREE.Group();

        // Inner slowly rotating India vector map sphere
        const innerGeo = new THREE.SphereGeometry(0.39, 48, 32);
        const innerMat = new THREE.MeshBasicMaterial({
          map: textures.aircastIndiaMap,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.FrontSide,
          toneMapped: false,
        });
        const innerSphere = new THREE.Mesh(innerGeo, innerMat);
        innerSphere.rotation.set(0.22, INDIA_INITIAL_YAW, 0);
        innerSphere.renderOrder = 1;
        rig.disposables.push(innerGeo, innerMat);
        rig.glowMaterials.push(innerMat);
        rig.aircastIndiaSphere = innerSphere;
        globeGroup.add(innerSphere);

        // Outer custom cyan Fresnel glass globe sphere
        const fresnelGeo = new THREE.SphereGeometry(0.43, 48, 32);
        const fresnelMat = new THREE.ShaderMaterial({
          uniforms: {
            uColor: { value: new THREE.Color('#38BDF8') },
            uTime: { value: 0 },
            uIntensity: { value: 1.0 },
          },
          vertexShader: FRESNEL_VERTEX_SHADER,
          fragmentShader: FRESNEL_FRAGMENT_SHADER,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        });
        const fresnelSphere = new THREE.Mesh(fresnelGeo, fresnelMat);
        fresnelSphere.renderOrder = 2;
        rig.disposables.push(fresnelGeo, fresnelMat);
        rig.aircastFresnelMat = fresnelMat;
        globeGroup.add(fresnelSphere);

        mountToAnchor(rig, globeAnchor, globeGroup);
      }

      const pm25Anchor = clonedScene.getObjectByName('Anchor_PM25Card');
      if (pm25Anchor) {
        const pm25Card = createHologramPlane(rig, 0.46, 0.288, textures.aircastPm25Card, 0.88);
        pm25Card.position.set(0.2, 0.12, 0.12);
        pm25Card.rotation.set(0, -0.32, 0);
        pm25Card.renderOrder = 4;
        rig.aircastPm25Card = pm25Card;
        mountToAnchor(rig, pm25Anchor, pm25Card);
      }
    } else if (projectId === 'fraudshield') {
      const fpAnchor = clonedScene.getObjectByName('Anchor_Fingerprint');
      if (fpAnchor) {
        const fpGeo = new THREE.PlaneGeometry(0.44, 0.44);
        const fpMat = new THREE.ShaderMaterial({
          uniforms: {
            uMap: { value: textures.fraudshieldFingerprint },
            uTime: { value: 0 },
            uIntensity: { value: 1.0 },
          },
          vertexShader: FINGERPRINT_SCAN_VERTEX_SHADER,
          fragmentShader: FINGERPRINT_SCAN_FRAGMENT_SHADER,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          toneMapped: false,
        });
        const fpMesh = new THREE.Mesh(fpGeo, fpMat);
        fpMesh.position.set(0, 0.02, 0.045);
        fpMesh.renderOrder = 3;
        rig.disposables.push(fpGeo, fpMat);
        rig.fraudFingerprintMat = fpMat;
        mountToAnchor(rig, fpAnchor, fpMesh);
      }

      const orbitAnchor = clonedScene.getObjectByName('Anchor_OrbitCenter');
      if (orbitAnchor) {
        const orbitGroup = new THREE.Group();
        const cardKeys: readonly FraudShieldCardKey[] = ['chart', 'card', 'rupee', 'alert'];

        cardKeys.forEach((key, idx) => {
          const pane = createHologramPlane(
            rig,
            0.28,
            0.28,
            textures.fraudshieldCards[key],
            0.93,
          );
          const angle = (idx * Math.PI) / 2;
          pane.position.set(Math.cos(angle) * 0.62, 0, Math.sin(angle) * 0.62);
          pane.rotation.y = -angle + Math.PI / 2;
          rig.fraudOrbitPanes.push(pane);
          orbitGroup.add(pane);
        });

        const ringGeoA = new THREE.TorusGeometry(0.58, 0.0055, 10, 72);
        const ringGeoB = new THREE.TorusGeometry(0.66, 0.0045, 10, 72);
        const ringMat = new THREE.MeshBasicMaterial({
          color: '#F43F5E',
          transparent: true,
          opacity: 0.68,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        });
        rig.disposables.push(ringGeoA, ringGeoB, ringMat);
        rig.glowMaterials.push(ringMat);

        const ringA = new THREE.Mesh(ringGeoA, ringMat);
        ringA.rotation.set(Math.PI / 2 + 0.42, 0, 0.28);
        const ringB = new THREE.Mesh(ringGeoB, ringMat);
        ringB.rotation.set(Math.PI / 2 - 0.38, 0, -0.32);

        rig.fraudRingA = ringA;
        rig.fraudRingB = ringB;
        orbitGroup.add(ringA, ringB);

        mountToAnchor(rig, orbitAnchor, orbitGroup);
      }
    } else if (projectId === 'helpdesk') {
      const headsetAnchor = clonedScene.getObjectByName('Anchor_HeadsetIcon');
      if (headsetAnchor) {
        const headset = createHologramPlane(rig, 0.28, 0.28, textures.helpdeskHeadset, 0.96);
        headset.position.set(0, 0, 0.01);
        mountToAnchor(rig, headsetAnchor, headset);
      }

      const workflowAnchor = clonedScene.getObjectByName('Anchor_WorkflowCard');
      if (workflowAnchor) {
        const workflowCard = createHologramPlane(
          rig,
          0.48,
          0.48,
          textures.helpdeskWorkflow,
          0.94,
        );
        rig.helpdeskWorkflowCard = workflowCard;
        mountToAnchor(rig, workflowAnchor, workflowCard);
      }
    }

    rigRef.current = rig;

    return () => {
      rigRef.current = null;
      for (const { parent, child } of rig.mountedGroups) {
        parent.remove(child);
      }
      for (const item of rig.disposables) {
        item.dispose();
      }
    };
  }, [clonedScene, projectId]);

  useFrame((state, delta) => {
    const rig = rigRef.current;
    if (!rig) return;

    const dt = Math.min(delta, 0.05);
    const elapsed = state.clock.elapsedTime;
    const reduced = reducedMotionRef.current;

    const isStoreFront = sanctuaryStore.activeProjectIndex === PROJECT_INDEX_BY_ID[projectId];
    const isActive = propsRef.current.isFront || isStoreFront;
    const targetIntensity = propsRef.current.isHovered ? 1.18 : isActive ? 1.04 : 0.78;
    intensityRef.current = THREE.MathUtils.damp(
      intensityRef.current,
      targetIntensity,
      8.0,
      dt,
    );

    if (rig.aircastFresnelMat) {
      rig.aircastFresnelMat.uniforms.uTime.value = reduced ? 0 : elapsed;
      rig.aircastFresnelMat.uniforms.uIntensity.value = intensityRef.current;
    }

    if (rig.fraudFingerprintMat) {
      rig.fraudFingerprintMat.uniforms.uTime.value = reduced ? 0 : elapsed;
      rig.fraudFingerprintMat.uniforms.uIntensity.value = intensityRef.current;
    }

    const glowOpacity = THREE.MathUtils.clamp(
      0.86 * intensityRef.current * (reduced ? 1 : 0.96 + 0.04 * Math.sin(elapsed * 2.1)),
      0.55,
      1.0,
    );
    rig.glowMaterials.forEach((mat) => {
      Reflect.set(mat, 'opacity', glowOpacity);
    });

    if (reduced) return;

    // AEGIS kinetic gimbals & levitating faceted core
    if (rig.aegisGimbals) {
      const { outer, mid, inner, core, coreBaseY, coreBaseRotY } = rig.aegisGimbals;
      if (outer) {
        outer.rotation.y = elapsed * 0.42;
        outer.rotation.x = Math.sin(elapsed * 0.35) * 0.14;
      }
      if (mid) {
        mid.rotation.x = -elapsed * 0.58;
        mid.rotation.z = Math.cos(elapsed * 0.4) * 0.12;
      }
      if (inner) {
        inner.rotation.z = elapsed * 0.74;
        inner.rotation.y = -elapsed * 0.32;
      }
      if (core) {
        core.position.y = coreBaseY + Math.sin(elapsed * 1.45) * 0.025;
        core.rotation.y = coreBaseRotY + elapsed * 0.35;
      }
    }

    // AirCast anemometer spin, rotating India sphere, & floating PM2.5 card
    if (rig.aircastRotor) {
      rig.aircastRotor.rotation.y += dt * 2.2;
    }
    if (rig.aircastIndiaSphere) {
      rig.aircastIndiaSphere.rotation.y += dt * 0.18;
    }
    if (rig.aircastPm25Card) {
      rig.aircastPm25Card.position.y = 0.12 + Math.sin(elapsed * 1.6) * 0.024;
    }

    // FraudShield orbiting telemetry panes & counter-rotating inclined torus rings
    if (rig.fraudOrbitPanes.length > 0) {
      const radius = 0.62;
      rig.fraudOrbitPanes.forEach((pane, idx) => {
        const angle = (idx * Math.PI) / 2 + elapsed * 0.48;
        pane.position.set(
          Math.cos(angle) * radius,
          Math.sin(elapsed * 1.4 + idx * 1.57) * 0.035,
          Math.sin(angle) * radius,
        );
        pane.rotation.y = -angle + Math.PI / 2;
      });
    }
    if (rig.fraudRingA) {
      rig.fraudRingA.rotation.z += dt * 0.42;
    }
    if (rig.fraudRingB) {
      rig.fraudRingB.rotation.z -= dt * 0.36;
    }

    // HelpDesk Pro floating workflow card
    if (rig.helpdeskWorkflowCard) {
      rig.helpdeskWorkflowCard.position.y = Math.sin(elapsed * 1.45) * 0.024;
      rig.helpdeskWorkflowCard.rotation.y = Math.sin(elapsed * 0.85) * 0.06;
    }
  });

  return null;
}
