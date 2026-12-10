/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * SGX Deep Space Scene (Espacio Exterior)
 * Features the Cosmic Galactic Dragon floating in space with responsive WASD navigation,
 * 3 distinct volumetric vortices:
 *   - 🔴 Red: SGX.Showcase (Planeta 3D)
 *   - 🔵 Blue: SGX.Spark (Videojuegos)
 *   - 🟢 Green: Bio (Fabian Nieves)
 * Flying into or interacting with any vortex initiates the 7-ring dragon flight challenge.
 */

import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import * as THREE from 'three';
import { createThreeStage } from '../services/three-stage';
import { createStarfieldFromGlb } from '../services/space-glb-cache';
import { soundEngine } from '../services/sound-effects';
import { useRingProgression } from '../services/ring-progression';
import { storageManager } from '../services/storage-manager';
import { createCosmicDragon, DragonInstance } from './CosmicDragonModel';
import { WebGLContextLostOverlay } from './WebGLContextLostOverlay';
import {
  createEmptyVirtualFlightInput,
  TouchFlightControls
} from './TouchFlightControls';
import { ArrowLeft } from 'lucide-react';

export type DeepSpaceOption =
  | 'SPARK'
  | 'SHOWCASE'
  | 'BIOGRAPHY'
  | 'YELLOW_MINIGAME'
  | 'RED_BOSS';

interface DeepSpaceSceneProps {
  onSelectOption: (option: DeepSpaceOption, bypassMinigame?: boolean) => void;
  onBackToObservatory: () => void;
}

interface VortexData {
  id: DeepSpaceOption;
  title: string;
  shortTitle: string;
  subtitle: string;
  colorHex: string;
  glowRgba: string;
  colorThree: number;
  darkCore?: boolean;
  position: THREE.Vector3;
}

type VortexTemplate = Omit<VortexData, 'position'>;

const CIRCLE_CENTER_Z = -172;
const CIRCLE_RADIUS = 148;
const CIRCLE_BASE_Y = 2.0;
const CIRCLE_Y_TILT = 6.5;
const DRAGON_SPAWN_Z = 14;

const BASE_VORTEX_TEMPLATES: VortexTemplate[] = [
  {
    id: 'SHOWCASE',
    title: 'SGX.Showcase',
    shortTitle: 'Showcase',
    subtitle: 'Planeta 3D & Modelos',
    colorHex: '#0C3FA5',
    glowRgba: 'rgba(12, 63, 165, 0.55)',
    colorThree: 0x0c3fa5
  },
  {
    id: 'SPARK',
    title: 'SGX.Spark',
    shortTitle: 'Spark',
    subtitle: 'Nexus de Videojuegos',
    colorHex: '#8800FF',
    glowRgba: 'rgba(136, 0, 255, 0.5)',
    colorThree: 0x8800ff
  },
  {
    id: 'BIOGRAPHY',
    title: 'Archivo Biográfico',
    shortTitle: 'Biografía',
    subtitle: '',
    colorHex: '#2600FF',
    glowRgba: 'rgba(38, 0, 255, 0.55)',
    colorThree: 0x2600ff
  }
];

const YELLOW_VORTEX_TEMPLATE: VortexTemplate = {
  id: 'YELLOW_MINIGAME',
  title: 'Vórtice Amarillo',
  shortTitle: 'V. Amarillo',
  subtitle: 'Arena 25 Anillos',
  colorHex: '#FDCC0D',
  glowRgba: 'rgba(253, 204, 13, 0.55)',
  colorThree: 0xfdcc0d
};

const RED_BOSS_VORTEX_TEMPLATE: VortexTemplate = {
  id: 'RED_BOSS',
  title: '???',
  shortTitle: '???',
  subtitle: '',
  colorHex: '#dc2626',
  glowRgba: 'rgba(220, 38, 38, 0.65)',
  colorThree: 0xff0022,
  darkCore: true
};

export const DeepSpaceScene: React.FC<DeepSpaceSceneProps> = ({
  onSelectOption,
  onBackToObservatory
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const { isMilestoneUnlocked, bossCrownUnlocked } = useRingProgression();
  const isAdmin = storageManager.isOwnerAuthenticated();
  const isYellowUnlocked = isAdmin || isMilestoneUnlocked(25);
  const isRedBossUnlocked = isAdmin || isMilestoneUnlocked(60);

  const activeVortices = useMemo<VortexData[]>(() => {
    const templates: VortexTemplate[] = [...BASE_VORTEX_TEMPLATES];
    if (isYellowUnlocked) templates.push(YELLOW_VORTEX_TEMPLATE);
    if (isRedBossUnlocked) templates.push(RED_BOSS_VORTEX_TEMPLATE);

    const count = templates.length;
    return templates.map((tpl, i) => {
      const theta = (i / count) * Math.PI * 2;
      const x = Math.sin(theta) * CIRCLE_RADIUS;
      const z = CIRCLE_CENTER_Z - Math.cos(theta) * CIRCLE_RADIUS;
      const y = CIRCLE_BASE_Y + Math.cos(theta) * CIRCLE_Y_TILT + Math.sin(theta * 2) * 2.2;
      return {
        ...tpl,
        position: new THREE.Vector3(x, y, z)
      };
    });
  }, [isYellowUnlocked, isRedBossUnlocked]);

  const labelRefs = useRef<Record<DeepSpaceOption, HTMLDivElement | null>>({
    SHOWCASE: null,
    SPARK: null,
    BIOGRAPHY: null,
    YELLOW_MINIGAME: null,
    RED_BOSS: null
  });
  const [warpTransition, setWarpTransition] = useState<DeepSpaceOption | null>(null);
  const [contextLost, setContextLost] = useState<boolean>(false);

  const isTransitioningRef = useRef<boolean>(false);
  const transitionTimerRef = useRef<number | null>(null);
  const virtualInputRef = useRef(createEmptyVirtualFlightInput());

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = null;
      }
    };
  }, []);

  const triggerVortexEnter = useCallback((destination: DeepSpaceOption) => {
    if (isTransitioningRef.current) return;
    isTransitioningRef.current = true;
    setWarpTransition(destination);
    soundEngine.playDragonRoar();

    const bypass = destination === 'YELLOW_MINIGAME' || destination === 'RED_BOSS';
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
    }
    transitionTimerRef.current = window.setTimeout(() => {
      transitionTimerRef.current = null;
      onSelectOption(destination, bypass);
    }, 1100);
  }, [onSelectOption]);

  useEffect(() => {
    soundEngine.playPartTwoMusic();

    const container = containerRef.current;
    if (!container) return;

    // Three.js Scene Setup
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x02050f, 0.0017);

    const camera = new THREE.PerspectiveCamera(68, container.clientWidth / Math.max(container.clientHeight, 1), 0.1, 2400);
    camera.position.set(0, 14.0, DRAGON_SPAWN_Z + 25);

    const { renderer, dispose: disposeStage } = createThreeStage(container, scene, camera, {
      exposure: 1.3,
      onContextLost: () => setContextLost(true),
      onContextRestored: () => setContextLost(false)
    });

    // Deep Cosmic Starfield (4000 Star.glb instances centered around expanded circular arena)
    const starCount = 4000;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);

    for (let i = 0; i < starCount; i++) {
      const radius = 220 + Math.random() * 480;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
      starPositions[i * 3 + 2] = CIRCLE_CENTER_Z + radius * Math.cos(phi);

      const colorRoll = Math.random();
      if (colorRoll > 0.75) {
        starColors[i * 3] = 0.99; starColors[i * 3 + 1] = 0.8; starColors[i * 3 + 2] = 0.1; // Gold
      } else if (colorRoll > 0.5) {
        starColors[i * 3] = 0.0; starColors[i * 3 + 1] = 0.95; starColors[i * 3 + 2] = 1.0; // Cyan
      } else if (colorRoll > 0.3) {
        starColors[i * 3] = 0.0; starColors[i * 3 + 1] = 0.96; starColors[i * 3 + 2] = 0.6; // Emerald
      } else if (colorRoll > 0.15) {
        starColors[i * 3] = 1.0; starColors[i * 3 + 1] = 0.25; starColors[i * 3 + 2] = 0.4; // Crimson
      } else {
        starColors[i * 3] = 0.7; starColors[i * 3 + 1] = 0.4; starColors[i * 3 + 2] = 1.0; // Violet
      }
    }
    const starField = createStarfieldFromGlb({
      scene,
      positions: starPositions,
      colors: starColors,
      baseScale: 1.75,
      opacity: 0.95,
      fog: false
    });

    // Distant Galaxy Spiral (2200 Star.glb instances)
    const galaxyPointsCount = 2200;
    const galaxyPos = new Float32Array(galaxyPointsCount * 3);
    const galaxyCols = new Float32Array(galaxyPointsCount * 3);
    for (let i = 0; i < galaxyPointsCount; i++) {
      const arm = i % 3;
      const angle = (i / galaxyPointsCount) * Math.PI * 6 + (arm * (Math.PI * 2) / 3);
      const dist = (i / galaxyPointsCount) * 45 + 3;
      galaxyPos[i * 3] = Math.cos(angle) * dist + (Math.random() - 0.5) * 3;
      galaxyPos[i * 3 + 1] = (Math.random() - 0.5) * 2;
      galaxyPos[i * 3 + 2] = Math.sin(angle) * dist + (Math.random() - 0.5) * 3;

      galaxyCols[i * 3] = 0.6 + Math.random() * 0.4;
      galaxyCols[i * 3 + 1] = 0.2 + Math.random() * 0.5;
      galaxyCols[i * 3 + 2] = 0.9;
    }
    const spiralGalaxy = createStarfieldFromGlb({
      scene,
      positions: galaxyPos,
      colors: galaxyCols,
      baseScale: 1.25,
      opacity: 0.8,
      fog: false
    });
    spiralGalaxy.group.position.set(0, 56, -395);
    spiralGalaxy.group.scale.set(2.2, 2.2, 2.2);
    spiralGalaxy.group.rotation.x = Math.PI / 3.2;

    // Lighting
    const ambientLight = new THREE.AmbientLight(0x101b33, 1.4);
    scene.add(ambientLight);

    const cosmicLight = new THREE.DirectionalLight(0xfffaed, 2.0);
    cosmicLight.position.set(30, 40, 20);
    scene.add(cosmicLight);

    // -------------------------------------------------------------
    // CREATE THE COSMIC DRAGON (Floating in Space)
    // -------------------------------------------------------------
    const dragon: DragonInstance = createCosmicDragon();
    dragon.group.position.set(0, 0, DRAGON_SPAWN_Z);
    dragon.group.scale.set(1.4, 1.4, 1.4);
    dragon.group.rotation.order = 'YXZ';
    scene.add(dragon.group);

    // Dragon flight state
    const dragonPos = new THREE.Vector3(0, 0, DRAGON_SPAWN_Z);
    const forwardVector = new THREE.Vector3(0, 0, -1);
    const cameraTargetPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();
    const camLookCurrent = new THREE.Vector3(0, 0.4, DRAGON_SPAWN_Z - 24);
    let dragonYaw = 0;
    let yawVelocity = 0;
    let dragonPitch = 0;
    let dragonRoll = 0;
    let currentSpeed = 0;
    const maxSpeed = 44;
    const turnSpeed = 1.9;

    // -------------------------------------------------------------
    // CREATE THE 3 VORTICES (Showcase 🔴, Spark 🔵, Bio 🟢)
    // -------------------------------------------------------------
    interface VortexObject {
      data: VortexData;
      group: THREE.Group;
      torusRings: THREE.Mesh[];
      particleSpiral: THREE.Points;
      core: THREE.Mesh;
    }

    const vortexObjects: VortexObject[] = [];
    const baseVortexDiameter = 24.8; // Outer ring diameter (12.2 * 2 + 0.4)
    const refDragonBox = new THREE.Box3();
    const refDragonSize = new THREE.Vector3();
    let dragonReferenceMaxDim = 10.5 * 1.4; // Initial baseline matching CosmicDragonModel TARGET_DRAGON_EXTENT * 1.4
    let currentVortexScale = (dragonReferenceMaxDim * 3) / baseVortexDiameter;
    let vortexCollisionRadius = (dragonReferenceMaxDim * 3) * 0.42;
    let vortexLabelYOffset = (baseVortexDiameter * 0.58) * currentVortexScale + 3.2;
    let dragonBoxSynced = false;

    activeVortices.forEach((v) => {
      const vGroup = new THREE.Group();
      vGroup.position.copy(v.position);
      vGroup.scale.setScalar(currentVortexScale);

      // Core Glowing Sphere (or obsidian void core for Red Boss)
      const coreGeo = new THREE.SphereGeometry(v.darkCore ? 4.4 : 3.5, 24, 24);
      const coreMat = new THREE.MeshBasicMaterial({
        color: v.darkCore ? 0x0a0104 : v.colorThree,
        wireframe: false
      });
      const core = new THREE.Mesh(coreGeo, coreMat);
      vGroup.add(core);

      // Point Light from Vortex
      const vLight = new THREE.PointLight(v.colorThree, v.darkCore ? 5.5 : 4.0, 130);
      vGroup.add(vLight);

      // Concentric Torus Rings
      const torusRings: THREE.Mesh[] = [];
      const ringRadii = [6.5, 9.2, 12.2];
      ringRadii.forEach((r, idx) => {
        const ringGeo = new THREE.TorusGeometry(r, 0.28 - idx * 0.05, 16, 64);
        const ringMat = new THREE.MeshStandardMaterial({
          color: v.colorThree,
          emissive: v.colorThree,
          emissiveIntensity: 0.8,
          roughness: 0.2,
          metalness: 0.8,
          wireframe: idx === 1
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.rotation.x = Math.PI / 2 + (idx * 0.2);
        vGroup.add(ringMesh);
        torusRings.push(ringMesh);
      });

      // Swirling Stardust Particle Spiral
      const pCount = 900;
      const pGeo = new THREE.BufferGeometry();
      const pPos = new Float32Array(pCount * 3);
      for (let i = 0; i < pCount; i++) {
        const pAngle = (i / pCount) * Math.PI * 10;
        const pRad = 2.0 + Math.pow(i / pCount, 1.2) * 12;
        pPos[i * 3] = Math.cos(pAngle) * pRad;
        pPos[i * 3 + 1] = (Math.random() - 0.5) * 2;
        pPos[i * 3 + 2] = Math.sin(pAngle) * pRad;
      }
      pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
      const pMat = new THREE.PointsMaterial({
        color: v.colorThree,
        size: 0.8,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending
      });
      const particleSpiral = new THREE.Points(pGeo, pMat);
      vGroup.add(particleSpiral);

      // Floating Holographic Beacon Marker
      const beaconGeo = new THREE.CylinderGeometry(0.08, 0.08, 14, 8);
      const beaconMat = new THREE.MeshBasicMaterial({
        color: v.colorThree,
        transparent: true,
        opacity: 0.35
      });
      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.y = 8;
      vGroup.add(beacon);

      scene.add(vGroup);
      vortexObjects.push({
        data: v,
        group: vGroup,
        torusRings,
        particleSpiral,
        core
      });
    });

    // -------------------------------------------------------------
    // KEYBOARD INPUT (WASD CONTROLS)
    // -------------------------------------------------------------
    const keys: Record<string, boolean> = {
      w: false,
      s: false,
      a: false,
      d: false
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
      const key = e.key.toLowerCase();
      if (key in keys) {
        keys[key] = true;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key in keys) {
        keys[key] = false;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    // Mouse Parallax & Aim
    let mouseX = 0;
    let mouseY = 0;
    const handleMouseMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      mouseX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouseY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    };
    window.addEventListener('mousemove', handleMouseMove);

    // -------------------------------------------------------------
    // RENDER LOOP & WASD PHYSICS
    // -------------------------------------------------------------
    let animationFrameId: number;
    const timer = new THREE.Timer();
    timer.connect(document);

    let cachedViewW = container.clientWidth || window.innerWidth;
    let cachedViewH = container.clientHeight || window.innerHeight;
    const syncViewportSize = () => {
      cachedViewW = container.clientWidth || window.innerWidth;
      cachedViewH = container.clientHeight || window.innerHeight;
    };
    const resizeObs =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncViewportSize) : null;
    resizeObs?.observe(container);
    window.addEventListener('resize', syncViewportSize, { passive: true });

    const labelProjVec = new THREE.Vector3();
    const labelScreenX = new Float64Array(5);
    const labelScreenY = new Float64Array(5);
    const labelScale = new Float64Array(5);
    const labelVisible = new Uint8Array(5);
    const showcaseVortex = activeVortices.find((v) => v.id === 'SHOWCASE');
    const sparkVortex = activeVortices.find((v) => v.id === 'SPARK');
    const bioVortex = activeVortices.find((v) => v.id === 'BIOGRAPHY');
    const yellowVortex = activeVortices.find((v) => v.id === 'YELLOW_MINIGAME');
    const redBossVortex = activeVortices.find((v) => v.id === 'RED_BOSS');

    const animate = (timestamp?: number) => {
      animationFrameId = requestAnimationFrame(animate);
      timer.update(timestamp);
      const delta = Math.min(Math.max(timer.getDelta(), 0), 0.1);
      const time = timer.getElapsed();

      // Ambient celestial rotations (delta-timed)
      starField.group.rotation.y += 0.018 * delta;
      spiralGalaxy.group.rotation.z += 0.036 * delta;

      // Sync exact 3x dragon Box3 scale for Hub vortices once Aion Flyer.glb finishes loading
      if (!dragonBoxSynced && dragon.isReady()) {
        dragonBoxSynced = true;
        dragon.group.updateMatrixWorld(true);
        refDragonBox.setFromObject(dragon.group);
        if (!refDragonBox.isEmpty()) {
          refDragonBox.getSize(refDragonSize);
          const measuredMax = Math.max(refDragonSize.x, refDragonSize.y, refDragonSize.z);
          if (measuredMax > 0.5) {
            dragonReferenceMaxDim = measuredMax;
            currentVortexScale = (dragonReferenceMaxDim * 3) / baseVortexDiameter;
            vortexCollisionRadius = (dragonReferenceMaxDim * 3) * 0.42;
            vortexLabelYOffset = (baseVortexDiameter * 0.58) * currentVortexScale + 3.2;
            for (let idx = 0; idx < vortexObjects.length; idx++) {
              vortexObjects[idx].group.scale.setScalar(currentVortexScale);
            }
          }
        }
      }

      // Animate Vortices (indexed loops, zero allocations)
      for (let idx = 0; idx < vortexObjects.length; idx++) {
        const vObj = vortexObjects[idx];
        vObj.particleSpiral.rotation.y += 1.2 * delta * (idx % 2 === 0 ? 1 : -1);
        const rings = vObj.torusRings;
        for (let rIdx = 0; rIdx < rings.length; rIdx++) {
          const r = rings[rIdx];
          r.rotation.z += (0.9 + rIdx * 0.3) * delta * (rIdx % 2 === 0 ? 1 : -1);
          r.rotation.x += Math.sin(time + rIdx) * 0.3 * delta;
        }
        const pulse = 1.0 + Math.sin(time * 3 + idx) * 0.08;
        vObj.core.scale.set(pulse, pulse, pulse);
      }

      if (!isTransitioningRef.current) {
        const vInput = virtualInputRef.current;
        // WASD + touch joystick Physics & Exponentially Damped Yaw/Roll/Speed
        let targetYawVel = 0;
        if (keys.a) targetYawVel += turnSpeed;
        if (keys.d) targetYawVel -= turnSpeed;
        if (Math.abs(vInput.joyX) > 0.08) targetYawVel -= vInput.joyX * turnSpeed;
        yawVelocity = THREE.MathUtils.damp(yawVelocity, targetYawVel, 8.5, delta);
        dragonYaw += yawVelocity * delta;

        // Acceleration (W / S / virtual stick & impulse)
        let targetSpeed = 0;
        if (keys.w) {
          targetSpeed = maxSpeed;
        } else if (vInput.w) {
          targetSpeed = maxSpeed * (Math.abs(vInput.joyY) > 0.1 ? Math.min(1, Math.abs(vInput.joyY) * 1.15) : 1);
        } else if (keys.s || vInput.s) {
          targetSpeed = -maxSpeed * 0.6;
        }

        currentSpeed = THREE.MathUtils.damp(currentSpeed, targetSpeed, 4.2, delta);

        // Forward direction along global-Y yaw (at yaw=0 dragon faces -Z)
        forwardVector.set(
          -Math.sin(dragonYaw),
          0,
          -Math.cos(dragonYaw)
        );

        dragonPos.addScaledVector(forwardVector, currentSpeed * delta);
        dragonPos.x = THREE.MathUtils.clamp(dragonPos.x, -215, 215);
        dragonPos.z = THREE.MathUtils.clamp(dragonPos.z, -385, 85);

        // Smoothly glide dragon altitude toward nearby vortex height so all Y-staggered portals remain effortlessly reachable
        let targetFlightY = 0;
        let closestHorizDist = 46;
        for (let i = 0; i < activeVortices.length; i++) {
          const vp = activeVortices[i].position;
          const hDist = Math.hypot(dragonPos.x - vp.x, dragonPos.z - vp.z);
          if (hDist < closestHorizDist) {
            closestHorizDist = hDist;
            targetFlightY = vp.y * (1 - hDist / 46);
          }
        }
        dragonPos.y = THREE.MathUtils.damp(dragonPos.y, targetFlightY, 4.0, delta);

        // Gentle floating vertical oscillation & banking roll on turns
        const floatY = Math.sin(time * 1.8) * 0.8;
        const movingFwd = keys.w || vInput.w;
        const movingBack = keys.s || vInput.s;
        const targetPitch = movingFwd ? -0.065 : movingBack ? 0.05 : 0;
        dragonPitch = THREE.MathUtils.damp(dragonPitch, targetPitch, 5.5, delta);
        dragonRoll = THREE.MathUtils.damp(dragonRoll, -yawVelocity * 0.2, 8.0, delta);

        // Apply transforms to dragon model (order = 'YXZ')
        dragon.group.position.set(dragonPos.x, dragonPos.y + floatY, dragonPos.z);
        dragon.group.rotation.set(dragonPitch, dragonYaw + Math.PI, dragonRoll);

        // Update dragon wing/spine flapping or custom GLB mixer with flight telemetry
        const speedRatio = Math.abs(currentSpeed) / maxSpeed;
        dragon.updateAnimation(time, false, movingFwd || Math.abs(currentSpeed) > 12, delta, {
          speedRatio,
          turnRate: yawVelocity,
          isGliding: speedRatio < 0.08 && !movingFwd
        });

        // Camera smoothly follows behind dragon along global-Y yaw heading
        const cameraBehindDist = 24;
        const cameraHeight = 13.5;
        const behindX = Math.sin(dragonYaw) * cameraBehindDist;
        const behindZ = Math.cos(dragonYaw) * cameraBehindDist;
        const rightX = Math.cos(dragonYaw);
        const rightZ = -Math.sin(dragonYaw);

        cameraTargetPos.set(
          dragonPos.x + behindX + rightX * (mouseX * 1.5),
          dragonPos.y + cameraHeight + mouseY * 1.2,
          dragonPos.z + behindZ + rightZ * (mouseX * 1.5)
        );

        const camAlpha = 1 - Math.exp(-7.5 * delta);
        camera.position.lerp(cameraTargetPos, camAlpha);
        lookTarget.set(
          dragonPos.x + forwardVector.x * 24,
          dragonPos.y + floatY * 0.4 + 0.4,
          dragonPos.z + forwardVector.z * 24
        );
        camLookCurrent.lerp(lookTarget, 1 - Math.exp(-10.0 * delta));
        camera.lookAt(camLookCurrent);

        // Proximity-only Vortex Activation: Dragon must physically fly inside vortex collision radius
        const dShowcase = showcaseVortex ? dragonPos.distanceTo(showcaseVortex.position) : Infinity;
        const dSpark = sparkVortex ? dragonPos.distanceTo(sparkVortex.position) : Infinity;
        const dBio = bioVortex ? dragonPos.distanceTo(bioVortex.position) : Infinity;
        const dYellow = yellowVortex ? dragonPos.distanceTo(yellowVortex.position) : Infinity;
        const dRedBoss = redBossVortex ? dragonPos.distanceTo(redBossVortex.position) : Infinity;

        if (dShowcase < vortexCollisionRadius) {
          triggerVortexEnter('SHOWCASE');
        } else if (dSpark < vortexCollisionRadius) {
          triggerVortexEnter('SPARK');
        } else if (dBio < vortexCollisionRadius) {
          triggerVortexEnter('BIOGRAPHY');
        } else if (yellowVortex && dYellow < vortexCollisionRadius) {
          triggerVortexEnter('YELLOW_MINIGAME');
        } else if (redBossVortex && dRedBoss < vortexCollisionRadius) {
          triggerVortexEnter('RED_BOSS');
        }
      } else {
        // Warp transition sequence: dragon rushes into vortex along current heading
        dragonPos.addScaledVector(forwardVector, 45 * delta);
        dragon.group.position.set(dragonPos.x, dragonPos.y, dragonPos.z);
        dragon.updateAnimation(time, false, true, delta, { speedRatio: 1.2, turnRate: 0 });
        camera.fov = THREE.MathUtils.damp(camera.fov, 110, 5.5, delta);
        camera.updateProjectionMatrix();
      }

      renderer.render(scene, camera);

      // Update 3D World-to-Screen floating spatial labels using cached viewport dimensions (zero layout reads/allocs)
      const viewW = cachedViewW;
      const viewH = cachedViewH;
      const isNarrow = viewW < 768;
      const minLabelY = isNarrow ? 112 : 84;
      const maxLabelY = Math.max(minLabelY + 24, viewH - (isNarrow ? 128 : 48));
      const marginX = isNarrow ? Math.max(70, viewW * 0.2) : Math.max(104, viewW * 0.11);
      const minDx = isNarrow ? 112 : 152;
      const minDy = isNarrow ? 30 : 42;

      for (let i = 0; i < activeVortices.length; i++) {
        const v = activeVortices[i];
        labelProjVec.set(v.position.x, v.position.y + vortexLabelYOffset, v.position.z);
        labelProjVec.project(camera);

        if (labelProjVec.z > 1 || labelProjVec.z < -1) {
          labelVisible[i] = 0;
        } else {
          labelVisible[i] = 1;
          const rawX = (labelProjVec.x * 0.5 + 0.5) * viewW;
          const rawY = (-labelProjVec.y * 0.5 + 0.5) * viewH;
          const dist = camera.position.distanceTo(v.position);
          labelScreenX[i] = THREE.MathUtils.clamp(rawX, marginX, Math.max(marginX, viewW - marginX));
          labelScreenY[i] = THREE.MathUtils.clamp(rawY, minLabelY, maxLabelY);
          labelScale[i] = THREE.MathUtils.clamp(
            140 / Math.max(dist, 40),
            isNarrow ? 0.72 : 0.78,
            isNarrow ? 0.94 : 1.08
          );
        }
      }

      // Light 2D collision separation so labels never stack on top of each other
      for (let i = 0; i < activeVortices.length; i++) {
        if (!labelVisible[i]) continue;
        for (let j = 0; j < i; j++) {
          if (!labelVisible[j]) continue;
          const dx = Math.abs(labelScreenX[i] - labelScreenX[j]);
          const dy = labelScreenY[i] - labelScreenY[j];
          if (dx < minDx && Math.abs(dy) < minDy) {
            const shifted = dy >= 0 ? labelScreenY[j] + (minDy + 4) : labelScreenY[j] - (minDy + 4);
            labelScreenY[i] = THREE.MathUtils.clamp(shifted, minLabelY, maxLabelY);
          }
        }
      }

      for (let i = 0; i < activeVortices.length; i++) {
        const el = labelRefs.current[activeVortices[i].id];
        if (!el) continue;
        if (!labelVisible[i]) {
          el.style.opacity = '0';
        } else {
          el.style.opacity = '1';
          el.style.transform = `translate3d(${labelScreenX[i].toFixed(1)}px, ${labelScreenY[i].toFixed(1)}px, 0) translate(-50%, -100%) scale(${labelScale[i].toFixed(3)})`;
        }
      }
    };

    animate();

    return () => {
      cancelAnimationFrame(animationFrameId);
      timer.dispose();
      resizeObs?.disconnect();
      window.removeEventListener('resize', syncViewportSize);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('mousemove', handleMouseMove);
      starField.dispose();
      spiralGalaxy.dispose();
      dragon.dispose();
      vortexObjects.forEach((v) => {
        v.torusRings.forEach((r) => {
          r.geometry.dispose();
          if (Array.isArray(r.material)) r.material.forEach((m) => m.dispose());
          else r.material.dispose();
        });
        v.particleSpiral.geometry.dispose();
        (v.particleSpiral.material as THREE.Material).dispose();
        v.core.geometry.dispose();
        (v.core.material as THREE.Material).dispose();
      });
      disposeStage();
    };
  }, [triggerVortexEnter, activeVortices, isYellowUnlocked, isRedBossUnlocked, bossCrownUnlocked]);

  return (
    <div className="relative w-full h-full overflow-hidden select-none bg-[#02050f]">
      {/* 3D Cosmos Canvas */}
      <div ref={containerRef} className="absolute inset-0 z-0" />
      <WebGLContextLostOverlay visible={contextLost} />

      {/* 3D World-to-Screen Floating Spatial Labels above each Vortex */}
      <div
        className="absolute inset-0 z-10 overflow-hidden"
        style={{ pointerEvents: 'none' }}
      >
        {activeVortices.map((v) => (
          <div
            key={v.id}
            ref={(el) => {
              labelRefs.current[v.id] = el;
            }}
            style={{
              pointerEvents: 'none',
              fontFamily: "'Orbitron', sans-serif",
              borderColor: v.colorHex,
              boxShadow: `0 0 16px ${v.glowRgba}, inset 0 0 10px rgba(5, 8, 15, 0.5)`,
              clipPath: 'polygon(0 0, calc(100% - 8px) 0, 100% 8px, 100% 100%, 8px 100%, 0 calc(100% - 8px))',
              opacity: 0
            }}
            className="sgx-vortex-label absolute top-0 left-0 will-change-transform bg-[#05080f]/92 border text-center select-none transition-opacity duration-150"
          >
            <div className="flex items-center justify-center gap-1.5 min-w-0">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{
                  backgroundColor: v.colorHex,
                  boxShadow: `0 0 8px ${v.colorHex}`
                }}
              />
              <span className="sgx-vortex-label-title font-bold tracking-wider text-white whitespace-nowrap truncate">
                <span className="hidden sm:inline">{v.title}</span>
                <span className="sm:hidden">{v.shortTitle}</span>
              </span>
            </div>
            {v.subtitle && (
              <div
                className="sgx-vortex-label-sub tracking-widest uppercase mt-0.5 whitespace-nowrap opacity-85 truncate"
                style={{ color: v.colorHex }}
              >
                {v.subtitle}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Atmospheric Vignette */}
      <div className="absolute inset-0 pointer-events-none bg-radial from-transparent via-[#02050f]/20 to-[#02050f]/75" />

      {/* Top HUD: Compact Return Navigation (aligned with Spark & Showcase) */}
      <div className="absolute top-12 md:top-3 left-2.5 right-2.5 sm:left-4 sm:right-4 z-20 flex items-center justify-between pointer-events-none">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClickSound();
            soundEngine.playPartOneMusic();
            onBackToObservatory();
          }}
          className="sgx-hud-btn pointer-events-auto inline-flex items-center gap-1.5 rounded-lg bg-[#05080F]/88 hover:bg-[#0e1b2f] border border-[#32527B]/60 text-slate-200 font-mono-telemetry shadow-md transition-transform active:scale-95"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[#FDCC0D] shrink-0" />
          <span className="hidden sm:inline">← Observatorio</span>
          <span className="sm:hidden">Observatorio</span>
        </button>
      </div>

      {/* Discreet Bottom-Right Controls Tag (hidden on mobile where touch pads appear) */}
      <div
        className="hidden sm:block fixed bottom-3 right-3 z-10 px-2.5 py-1 rounded-lg bg-[#05080f]/88 border border-[#32527B]/50 text-[10px] font-mono-telemetry text-slate-300 shadow-md whitespace-nowrap"
        style={{ pointerEvents: 'none' }}
      >
        W: Avanzar · S: Frenar · A/D: Girar
      </div>

      {/* Virtual Touch Flight Controls */}
      <TouchFlightControls inputRef={virtualInputRef} mode="space" />

      {/* Hyperdrive Warp Transition Flash Overlay */}
      {warpTransition && (
        <div className="absolute inset-0 z-50 pointer-events-none flex items-center justify-center bg-radial from-white via-cyan-400/80 to-[#02050f] animate-fade-in transition-all">
          <div className="text-center font-heading text-white space-y-2">
            <div className="text-sm font-mono-telemetry uppercase tracking-widest text-[#FDCC0D]">
              CONVERGENCIA DE VÓRTICE CÓSMICO
            </div>
            <div className="text-3xl md:text-5xl font-black tracking-wider drop-shadow-[0_0_20px_rgba(255,255,255,0.8)]">
              {warpTransition === 'SHOWCASE'
                ? 'SALTO A SGX.SHOWCASE'
                : warpTransition === 'SPARK'
                ? 'SALTO A SGX.SPARK'
                : warpTransition === 'YELLOW_MINIGAME'
                ? 'VÓRTICE AMARILLO · ARENA DE ANILLOS'
                : warpTransition === 'RED_BOSS'
                ? 'VÓRTICE ROJO · ???'
                : 'SALTO AL ARCHIVO BIOGRÁFICO'}
            </div>
            <div className="text-xs text-cyan-200 font-mono-telemetry">
              {warpTransition === 'RED_BOSS'
                ? 'Adentrándote en lo desconocido...'
                : warpTransition === 'YELLOW_MINIGAME'
                ? 'Desplegando arena abierta de 25 anillos...'
                : 'Iniciando travesía de vuelo hacia el portal...'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
