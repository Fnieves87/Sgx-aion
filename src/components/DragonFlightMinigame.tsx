/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * SGX Dragon Flight Minigame (Star Fox Cosmic Flight)
 * Fly a cosmic dragon with galactic textures through deep space,
 * dodge asteroids, perform barrel rolls, and collect up to 5 celestial rings (on SPARK/SHOWCASE)
 * or fly directly through the portal (on OBSERVATORY/BIOGRAPHY).
 */

import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import * as THREE from 'three';
import { createThreeStage } from '../services/three-stage';
import { createStarfieldFromGlb, loadSpaceGlbParts } from '../services/space-glb-cache';
import { CLOUDFLARE_ASTEROID_MODEL } from '../config/cloudflare-assets';
import { soundEngine } from '../services/sound-effects';
import {
  checkRingCollisions,
  ringProgression,
  useRingProgression
} from '../services/ring-progression';
import { RingBurstPool } from '../services/ring-burst-pool';
import { createCosmicDragon, DragonInstance } from './CosmicDragonModel';
import { WebGLContextLostOverlay } from './WebGLContextLostOverlay';
import {
  createEmptyVirtualFlightInput,
  TouchFlightControls
} from './TouchFlightControls';
import { Sparkles, ArrowLeft } from 'lucide-react';

// Pre-allocated scratch math helpers for zero-GC asteroid rotation updates
const _astMat4 = new THREE.Matrix4();
const _astPos = new THREE.Vector3();
const _astQuat = new THREE.Quaternion();
const _astEuler = new THREE.Euler();
const _astScale = new THREE.Vector3();

interface DragonFlightMinigameProps {
  destination: 'OBSERVATORY' | 'SPARK' | 'SHOWCASE' | 'BIOGRAPHY';
  onComplete: (collectedRings: number) => void;
  onExit: () => void;
}

export const DragonFlightMinigame: React.FC<DragonFlightMinigameProps> = ({
  destination,
  onComplete,
  onExit
}) => {
  const { collectedIds, bossCrownUnlocked } = useRingProgression();
  const routeRingIds = useMemo(
    () => ringProgression.getTravelRingIdsForRoute(destination),
    [destination]
  );
  const routeCollectedCount = useMemo(
    () => routeRingIds.filter((id) => collectedIds.includes(id)).length,
    [routeRingIds, collectedIds]
  );
  const totalRings = routeRingIds.length;
  const hasRemainingRingsOnMount = routeCollectedCount < totalRings;

  const containerRef = useRef<HTMLDivElement>(null);
  const [ringsCollected, setRingsCollected] = useState<number>(routeCollectedCount);
  const [speed, setSpeed] = useState<number>(38);
  const [isBoosting, setIsBoosting] = useState<boolean>(false);
  const [distanceToTarget, setDistanceToTarget] = useState<number>(hasRemainingRingsOnMount ? 75 : 460);
  const [isWarpingOut, setIsWarpingOut] = useState<boolean>(false);
  const [isLanding, setIsLanding] = useState<boolean>(false);
  const [contextLost, setContextLost] = useState<boolean>(false);

  // Keep refs to avoid stale state or scene re-initialization inside render loop
  const ringsCollectedRef = useRef<number>(routeCollectedCount);
  const isBoostingRef = useRef<boolean>(false);
  const isBarrelRollingRef = useRef<boolean>(false);
  const isLandingRef = useRef<boolean>(false);
  const isCompletingRef = useRef<boolean>(false);
  const virtualInputRef = useRef(createEmptyVirtualFlightInput());
  const barrelRollTimerRef = useRef<number | null>(null);
  const completeTimerRef = useRef<number | null>(null);
  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const destinationTitle =
    destination === 'OBSERVATORY'
      ? 'Observatorio Astral'
      : destination === 'SPARK'
      ? 'SGX.Spark (Juegos)'
      : destination === 'SHOWCASE'
      ? 'SGX.Showcase (Planeta 3D)'
      : 'Biografía de Fabian Nieves';

  const triggerBarrelRoll = useCallback(() => {
    if (isBarrelRollingRef.current) return;
    isBarrelRollingRef.current = true;
    soundEngine.playDragonBoost();
    if (barrelRollTimerRef.current !== null) {
      window.clearTimeout(barrelRollTimerRef.current);
    }
    barrelRollTimerRef.current = window.setTimeout(() => {
      barrelRollTimerRef.current = null;
      isBarrelRollingRef.current = false;
    }, 650);
  }, []);

  const triggerBoost = useCallback((active: boolean) => {
    isBoostingRef.current = active;
    setIsBoosting(active);
    if (active) soundEngine.playDragonBoost();
  }, []);

  useEffect(() => {
    // PartThree music plays during ring flight minigame
    soundEngine.playPartThreeMusic();

    const container = containerRef.current;
    if (!container) return;

    // Three.js Scene Setup
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x030712, 0.0035);

    const camera = new THREE.PerspectiveCamera(65, container.clientWidth / Math.max(container.clientHeight, 1), 0.1, 2000);

    const { renderer, dispose: disposeStage } = createThreeStage(container, scene, camera, {
      exposure: 1.35,
      onContextLost: () => setContextLost(true),
      onContextRestored: () => setContextLost(false)
    });

    // Cosmic Dragon Instance (Supports Admin Custom .GLB Swap + Crown Preservation)
    const dragon: DragonInstance = createCosmicDragon(bossCrownUnlocked);
    const dragonGroup = dragon.group;
    scene.add(dragonGroup);

    // Dragon Particle Thruster / Stardust Trail
    const trailCount = 120;
    const trailGeo = new THREE.BufferGeometry();
    const trailPos = new Float32Array(trailCount * 3);
    const trailColors = new Float32Array(trailCount * 3);
    for (let i = 0; i < trailCount; i++) {
      trailPos[i * 3] = (Math.random() - 0.5) * 0.8;
      trailPos[i * 3 + 1] = (Math.random() - 0.5) * 0.8;
      trailPos[i * 3 + 2] = -i * 0.1 - Math.random() * 8;

      trailColors[i * 3] = 0.0;
      trailColors[i * 3 + 1] = 0.9;
      trailColors[i * 3 + 2] = 1.0;
    }
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
    trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
    const trailMat = new THREE.PointsMaterial({
      size: 0.45,
      vertexColors: true,
      transparent: true,
      opacity: 0.8
    });
    const trailPoints = new THREE.Points(trailGeo, trailMat);
    scene.add(trailPoints);

    // ==========================================
    // PERSISTENT CELESTIAL RINGS (5 UNIQUE IDS PER ROUTE)
    // ==========================================
    interface RingObject {
      id: string;
      group: THREE.Group;
      torus: THREE.Mesh;
      collected: boolean;
      position: THREE.Vector3;
      ringIndex: number;
      colorHex: number;
    }

    const burstPool = new RingBurstPool(scene, 4, 20, 7.5, 0.95);
    const sharedRingTorusGeo = new THREE.TorusGeometry(4.2, 0.35, 16, 48);
    const sharedRingHaloGeo = new THREE.TorusGeometry(5.4, 0.1, 8, 36);

    let rings: RingObject[] = [];
    let ringGroups: THREE.Group[] = [];
    const routeRingList = ringProgression.getTravelRingIdsForRoute(destination);
    const anyUncollectedAtStart = routeRingList.some((id) => !ringProgression.hasCollectedRing(id));
    const portalZ = anyUncollectedAtStart ? 640 : 460;
    ringsCollectedRef.current = routeRingList.filter((id) => ringProgression.hasCollectedRing(id)).length;
    setRingsCollected(ringsCollectedRef.current);
    isCompletingRef.current = false;
    isLandingRef.current = false;

    const disposeRing = (ring: RingObject) => {
      scene.remove(ring.group);
      ring.group.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else if (mesh.material) {
            mesh.material.dispose();
          }
        }
      });
    };

    const clearAllRings = () => {
      rings.forEach((ring) => {
        disposeRing(ring);
      });
      rings = [];
      ringGroups = [];
    };

    const spawnRings = () => {
      clearAllRings();

      for (let r = 0; r < routeRingList.length; r++) {
        const ringId = routeRingList[r];
        // Persistent check: never spawn already collected ring IDs
        if (ringProgression.hasCollectedRing(ringId)) continue;

        const ringGroup = new THREE.Group();

        // Curved cosmic spline path with dynamic spread (up to 5 persistent rings along corridor)
        const ringZ = 75 + r * 105;
        const ringX = Math.sin(r * 1.1) * 18 + (Math.random() - 0.5) * 5;
        const ringY = Math.cos(r * 0.9) * 11 + (Math.random() - 0.5) * 4;
        ringGroup.position.set(ringX, ringY, ringZ);

        const colorHex = r % 2 === 0 ? 0xfdcc0d : 0x00ffff;

        // Torus geometry (shared to avoid redundant GPU buffers)
        const torusMat = new THREE.MeshStandardMaterial({
          color: colorHex,
          emissive: colorHex,
          emissiveIntensity: 0.8,
          roughness: 0.2,
          metalness: 0.9
        });
        const torus = new THREE.Mesh(sharedRingTorusGeo, torusMat);
        ringGroup.add(torus);

        // Rotating Outer Gyro Halo
        const haloMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          wireframe: true,
          transparent: true,
          opacity: 0.5
        });
        const halo = new THREE.Mesh(sharedRingHaloGeo, haloMat);
        ringGroup.add(halo);

        ringGroup.userData = {
          id: ringId,
          collected: false,
          colorHex,
          ringIndex: r
        };

        scene.add(ringGroup);
        ringGroups.push(ringGroup);
        rings.push({
          id: ringId,
          group: ringGroup,
          torus,
          collected: false,
          position: new THREE.Vector3(ringX, ringY, ringZ),
          ringIndex: r,
          colorHex
        });
      }
    };

    spawnRings();

    // Destination Warp Portal Gate at end of corridor
    const portalColorHex =
      destination === 'SHOWCASE'
        ? 0xff3b30
        : destination === 'SPARK'
        ? 0x00ffff
        : destination === 'BIOGRAPHY'
        ? 0x00f5a0
        : 0xfdcc0d;
    const portalGroup = new THREE.Group();
    portalGroup.position.set(0, 0, portalZ);

    const portalOuterGeo = new THREE.TorusGeometry(13, 0.75, 16, 64);
    const portalOuterMat = new THREE.MeshStandardMaterial({
      color: portalColorHex,
      emissive: portalColorHex,
      emissiveIntensity: 1.0,
      metalness: 0.85,
      roughness: 0.2
    });
    const portalOuter = new THREE.Mesh(portalOuterGeo, portalOuterMat);
    portalGroup.add(portalOuter);

    const portalInnerGeo = new THREE.TorusGeometry(9.5, 0.3, 12, 48);
    const portalInnerMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.65,
      wireframe: true
    });
    const portalInner = new THREE.Mesh(portalInnerGeo, portalInnerMat);
    portalGroup.add(portalInner);

    const portalCoreGeo = new THREE.CircleGeometry(9.2, 48);
    const portalCoreMat = new THREE.MeshBasicMaterial({
      color: portalColorHex,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide
    });
    const portalCore = new THREE.Mesh(portalCoreGeo, portalCoreMat);
    portalGroup.add(portalCore);

    const portalLight = new THREE.PointLight(portalColorHex, 5.0, 90);
    portalGroup.add(portalLight);
    scene.add(portalGroup);

    // Space Asteroids (Asteroid.glb InstancedMesh) with wide central flight corridor & high spacing
    let isSceneDisposed = false;
    const asteroidCount = 36;
    const asteroidGroup = new THREE.Group();
    scene.add(asteroidGroup);

    const astPosX = new Float32Array(asteroidCount);
    const astPosY = new Float32Array(asteroidCount);
    const astPosZ = new Float32Array(asteroidCount);
    const astRotX = new Float32Array(asteroidCount);
    const astRotY = new Float32Array(asteroidCount);
    const astRotZ = new Float32Array(asteroidCount);
    const astSpinX = new Float32Array(asteroidCount);
    const astSpinY = new Float32Array(asteroidCount);
    const astScaleArr = new Float32Array(asteroidCount);

    let placedAsteroids = 0;
    let attempts = 0;
    while (placedAsteroids < asteroidCount && attempts < 2400) {
      attempts++;
      const ax = (Math.random() - 0.5) * 310;
      const ay = (Math.random() - 0.5) * 190;
      const az = 35 + Math.random() * 790;

      // Wide clear central corridor so dragon never accidentally collides while advancing
      const corridorNorm = Math.hypot(ax / 44, ay / 30);
      if (corridorNorm < 1.08) continue;

      // Clear buffer around portal at end of corridor
      if (Math.hypot(ax, ay, az - portalZ) < 42) continue;

      // Clear buffer around all spawned celestial rings
      let nearRing = false;
      for (let r = 0; r < rings.length; r++) {
        const rp = rings[r].position;
        if (Math.hypot(ax - rp.x, ay - rp.y, az - rp.z) < 32) {
          nearRing = true;
          break;
        }
      }
      if (nearRing) continue;

      // Enforce wide spatial separation between neighboring asteroids
      let tooClose = false;
      for (let prev = 0; prev < placedAsteroids; prev++) {
        if (Math.hypot(ax - astPosX[prev], ay - astPosY[prev], az - astPosZ[prev]) < 32) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      astPosX[placedAsteroids] = ax;
      astPosY[placedAsteroids] = ay;
      astPosZ[placedAsteroids] = az;
      astRotX[placedAsteroids] = Math.random() * Math.PI * 2;
      astRotY[placedAsteroids] = Math.random() * Math.PI * 2;
      astRotZ[placedAsteroids] = Math.random() * Math.PI * 2;
      astSpinX[placedAsteroids] = (Math.random() - 0.5) * 0.22;
      astSpinY[placedAsteroids] = (Math.random() >= 0 ? 1 : -1) * (0.08 + Math.random() * 0.16);
      // Scale proportional to previous asteroid radius (~2.4 to ~5.6 -> ~4.8 to ~11.2 diameter)
      astScaleArr[placedAsteroids] = 4.8 + Math.random() * 6.4;
      placedAsteroids++;
    }

    const asteroidMeshes: THREE.InstancedMesh[] = [];
    const asteroidGeometries: THREE.BufferGeometry[] = [];
    const asteroidMaterials: THREE.Material[] = [];

    void loadSpaceGlbParts(CLOUDFLARE_ASTEROID_MODEL.url).then((parts) => {
      if (isSceneDisposed || !parts || parts.length === 0 || placedAsteroids === 0) return;

      for (let p = 0; p < parts.length; p++) {
        const part = parts[p];
        const geo = part.geometry.clone();
        const mat = part.material.clone();
        if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
          mat.envMapIntensity = Math.max(mat.envMapIntensity ?? 1, 1.3);
          mat.needsUpdate = true;
        }

        const inst = new THREE.InstancedMesh(geo, mat, placedAsteroids);
        inst.frustumCulled = false;

        for (let a = 0; a < placedAsteroids; a++) {
          _astPos.set(astPosX[a], astPosY[a], astPosZ[a]);
          _astEuler.set(astRotX[a], astRotY[a], astRotZ[a]);
          _astQuat.setFromEuler(_astEuler);
          _astScale.setScalar(astScaleArr[a]);
          _astMat4.compose(_astPos, _astQuat, _astScale);
          inst.setMatrixAt(a, _astMat4);
        }
        inst.instanceMatrix.needsUpdate = true;

        asteroidMeshes.push(inst);
        asteroidGeometries.push(geo);
        asteroidMaterials.push(mat);
        asteroidGroup.add(inst);
      }
    });

    // Starfield Background (Star.glb InstancedMesh)
    const starCount = 3000;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 600;
      starPos[i * 3 + 1] = (Math.random() - 0.5) * 400;
      starPos[i * 3 + 2] = Math.random() * 1200;
    }
    const starField = createStarfieldFromGlb({
      scene,
      positions: starPos,
      baseScale: 1.35,
      tintHex: 0xe2e8f0,
      opacity: 0.92,
      fog: true
    });

    // Cosmic Lighting
    const hemiLight = new THREE.HemisphereLight(0x88ccff, 0x1e1b4b, 1.0);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfffbeb, 2.0);
    sunLight.position.set(100, 200, 100);
    scene.add(sunLight);

    const ambLight = new THREE.AmbientLight(0x1e1b4b, 1.0);
    scene.add(ambLight);

    // ==========================================
    // FLIGHT PHYSICS & CONTROLS STATE
    // ==========================================
    let dragonPos = new THREE.Vector3(0, 0, 0);
    let targetX = 0;
    let targetY = 0;
    let currentFlightSpeed = 42;
    let smoothedRoll = 0;
    let smoothedPitch = 0;
    let smoothedYaw = 0;
    let barrelRollAngle = 0;
    const camTargetPos = new THREE.Vector3();
    const camLookTarget = new THREE.Vector3();
    const camCurrentLook = new THREE.Vector3(0, 0.5, 20);
    let camInitialized = false;

    const resetFlightLoop = () => {
      if (isCompletingRef.current) return;
      dragonPos.set(0, 0, 0);
      targetX = 0;
      targetY = 0;
      currentFlightSpeed = 42;
      smoothedRoll = 0;
      smoothedPitch = 0;
      smoothedYaw = 0;
      barrelRollAngle = 0;
      camInitialized = false;
      const persistedCount = routeRingList.filter((id) => ringProgression.hasCollectedRing(id)).length;
      ringsCollectedRef.current = persistedCount;
      setRingsCollected(persistedCount);
      spawnRings();
      soundEngine.playPillarSwitchSound();
    };

    const keys: Record<string, boolean> = {};
    renderer.domElement.style.touchAction = 'none';

    let lookPointerId: number | null = null;
    let prevLookX = 0;
    let prevLookY = 0;
    let lastTouchTime = 0;
    let touchCamYawOffset = 0;
    let touchCamPitchOffset = 0;
    let targetTouchCamYaw = 0;
    let targetTouchCamPitch = 0;

    const handleKeyDown = (e: KeyboardEvent) => {
      keys[e.code] = true;
      keys[e.key] = true;
      if (e.code === 'Space') {
        e.preventDefault();
        triggerBoost(true);
      } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyZ') {
        e.preventDefault();
        triggerBarrelRoll();
      } else if (e.code === 'KeyR' || e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        resetFlightLoop();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
      keys[e.key] = false;
      if (e.code === 'Space') {
        triggerBoost(false);
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (performance.now() - lastTouchTime < 800) return;
      const rect = container.getBoundingClientRect();
      const normX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const normY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      // Camera looks along +Z from behind, so screen-right is -X and screen-left is +X
      targetX = -normX * 18;
      targetY = normY * 12;
    };

    const handleTouchLookDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || lookPointerId !== null) return;
      lookPointerId = e.pointerId;
      prevLookX = e.clientX;
      prevLookY = e.clientY;
      lastTouchTime = performance.now();
    };

    const handleTouchLookMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || e.pointerId !== lookPointerId) return;
      const dx = e.clientX - prevLookX;
      const dy = e.clientY - prevLookY;
      prevLookX = e.clientX;
      prevLookY = e.clientY;
      lastTouchTime = performance.now();

      targetX = THREE.MathUtils.clamp(targetX - dx * 0.085, -28, 28);
      targetY = THREE.MathUtils.clamp(targetY - dy * 0.065, -18, 18);
      targetTouchCamYaw = THREE.MathUtils.clamp(targetTouchCamYaw - dx * 0.035, -7, 7);
      targetTouchCamPitch = THREE.MathUtils.clamp(targetTouchCamPitch - dy * 0.025, -4.5, 4.5);
    };

    const handleTouchLookUp = (e: PointerEvent) => {
      if (e.pointerId !== lookPointerId) return;
      lookPointerId = null;
      lastTouchTime = performance.now();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('mousemove', handleMouseMove);
    renderer.domElement.addEventListener('pointerdown', handleTouchLookDown);
    window.addEventListener('pointermove', handleTouchLookMove);
    window.addEventListener('pointerup', handleTouchLookUp);
    window.addEventListener('pointercancel', handleTouchLookUp);

    // ==========================================
    // GAME ANIMATION LOOP
    // ==========================================
    let animationFrameId: number;
    const timer = new THREE.Timer();
    timer.connect(document);
    let lastSpeed = -1;
    let lastDist = -1;

    const animate = (timestamp?: number) => {
      animationFrameId = requestAnimationFrame(animate);
      timer.update(timestamp);
      const delta = Math.min(Math.max(timer.getDelta(), 0), 0.1);
      const time = timer.getElapsed();

      // Fluid WASD + virtual D-Pad touch controls: W (Up), S (Down), A (Left -> +X), D (Right -> -X)
      const vInput = virtualInputRef.current;
      const keyDeltaSpeed = (isBoostingRef.current ? 52 : 38) * delta;
      if (keys['KeyW'] || keys['Keyw'] || keys['w'] || keys['W'] || keys['ArrowUp'] || vInput.w) targetY += keyDeltaSpeed;
      if (keys['KeyS'] || keys['Keys'] || keys['s'] || keys['S'] || keys['ArrowDown'] || vInput.s) targetY -= keyDeltaSpeed;
      if (keys['KeyA'] || keys['Keya'] || keys['a'] || keys['A'] || keys['ArrowLeft'] || vInput.a) targetX += keyDeltaSpeed;
      if (keys['KeyD'] || keys['Keyd'] || keys['d'] || keys['D'] || keys['ArrowRight'] || vInput.d) targetX -= keyDeltaSpeed;

      targetX = Math.max(-28, Math.min(28, targetX));
      targetY = Math.max(-18, Math.min(18, targetY));

      // Smoothly damped flight speed (standard 42 units/sec, boosted 75 units/sec)
      const targetFlightSpeed = isBoostingRef.current ? 75 : 42;
      currentFlightSpeed = THREE.MathUtils.damp(currentFlightSpeed, targetFlightSpeed, 5.5, delta);
      const displaySpeed = Math.round(currentFlightSpeed);
      if (displaySpeed !== lastSpeed) {
        lastSpeed = displaySpeed;
        setSpeed(displaySpeed);
      }

      dragonPos.z += currentFlightSpeed * delta;
      dragonPos.x = THREE.MathUtils.damp(dragonPos.x, targetX, 6.2, delta);
      dragonPos.y = THREE.MathUtils.damp(dragonPos.y, targetY, 6.2, delta);

      dragonGroup.position.copy(dragonPos);

      // Exponentially damped bank, pitch & yaw tilt based on steering delta
      const lateralError = targetX - dragonPos.x;
      const verticalError = targetY - dragonPos.y;
      const rollTarget = THREE.MathUtils.clamp(-lateralError * 0.08, -0.75, 0.75);
      const pitchTarget = THREE.MathUtils.clamp(verticalError * 0.06, -0.55, 0.55);
      const yawTarget = THREE.MathUtils.clamp(lateralError * 0.032, -0.35, 0.35);

      smoothedRoll = THREE.MathUtils.damp(smoothedRoll, rollTarget, 9.0, delta);
      smoothedPitch = THREE.MathUtils.damp(smoothedPitch, pitchTarget, 8.5, delta);
      smoothedYaw = THREE.MathUtils.damp(smoothedYaw, yawTarget, 8.5, delta);

      if (isBarrelRollingRef.current) {
        barrelRollAngle += delta * 12;
      } else if (Math.abs(barrelRollAngle) > 0.001) {
        const nearestTurn = Math.round(barrelRollAngle / (Math.PI * 2)) * (Math.PI * 2);
        barrelRollAngle = THREE.MathUtils.damp(barrelRollAngle, nearestTurn, 10.0, delta);
        if (Math.abs(barrelRollAngle - nearestTurn) < 0.002) {
          barrelRollAngle = 0;
        }
      }

      dragonGroup.rotation.z = smoothedRoll + barrelRollAngle;
      dragonGroup.rotation.x = smoothedPitch;
      dragonGroup.rotation.y = smoothedYaw;

      // Dragon Wing / Body / Custom GLB Mixer Animation with telemetry
      dragon.updateAnimation(time, false, isBoostingRef.current, delta, {
        speedRatio: currentFlightSpeed / 75,
        turnRate: lateralError * 0.1
      });

      // Smooth damped third-person follow camera behind dragon (zero allocations)
      if (lookPointerId === null) {
        targetTouchCamYaw = THREE.MathUtils.damp(targetTouchCamYaw, 0, 2.2, delta);
        targetTouchCamPitch = THREE.MathUtils.damp(targetTouchCamPitch, 0, 2.2, delta);
      }
      touchCamYawOffset = THREE.MathUtils.damp(touchCamYawOffset, targetTouchCamYaw, 9.0, delta);
      touchCamPitchOffset = THREE.MathUtils.damp(touchCamPitchOffset, targetTouchCamPitch, 9.0, delta);

      const camOffsetZ = isBoostingRef.current ? -16 : -12;
      camTargetPos.set(
        dragonPos.x * 0.65,
        dragonPos.y * 0.65 + 3.2,
        dragonPos.z + camOffsetZ
      );
      camLookTarget.set(
        dragonPos.x + touchCamYawOffset,
        dragonPos.y + 0.5 + touchCamPitchOffset,
        dragonPos.z + 20
      );

      if (!camInitialized) {
        camera.position.copy(camTargetPos);
        camCurrentLook.copy(camLookTarget);
        camInitialized = true;
      } else {
        const camAlpha = 1 - Math.exp(-11.0 * delta);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, camTargetPos.x, 9.5, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, camTargetPos.y, 9.5, delta);
        // Z moves forward continuously with dragon so keep tight exponential follow
        camera.position.z = THREE.MathUtils.damp(camera.position.z, camTargetPos.z, 18.0, delta);
        camCurrentLook.lerp(camLookTarget, camAlpha);
      }
      camera.lookAt(camCurrentLook);

      const completeRouteTransition = (finalRings: number) => {
        if (isCompletingRef.current) return;
        isCompletingRef.current = true;
        soundEngine.playDragonRoar();
        if (completeTimerRef.current !== null) {
          window.clearTimeout(completeTimerRef.current);
        }
        if (destination === 'OBSERVATORY') {
          soundEngine.playPillarSwitchSound();
          setIsLanding(true);
          isLandingRef.current = true;
          completeTimerRef.current = window.setTimeout(() => {
            completeTimerRef.current = null;
            onCompleteRef.current(finalRings);
          }, 1200);
        } else {
          soundEngine.playWarpJump();
          setIsWarpingOut(true);
          completeTimerRef.current = window.setTimeout(() => {
            completeTimerRef.current = null;
            onCompleteRef.current(finalRings);
          }, 1000);
        }
      };

      portalOuter.rotation.z += 0.9 * delta;
      portalInner.rotation.z -= 1.5 * delta;

      // Slow asteroid rotation (zero per-frame allocations)
      if (asteroidMeshes.length > 0 && placedAsteroids > 0) {
        for (let a = 0; a < placedAsteroids; a++) {
          astRotX[a] += astSpinX[a] * delta;
          astRotY[a] += astSpinY[a] * delta;
          _astPos.set(astPosX[a], astPosY[a], astPosZ[a]);
          _astEuler.set(astRotX[a], astRotY[a], astRotZ[a]);
          _astQuat.setFromEuler(_astEuler);
          _astScale.setScalar(astScaleArr[a]);
          _astMat4.compose(_astPos, _astQuat, _astScale);
          for (let m = 0; m < asteroidMeshes.length; m++) {
            asteroidMeshes[m].setMatrixAt(a, _astMat4);
          }
        }
        for (let m = 0; m < asteroidMeshes.length; m++) {
          asteroidMeshes[m].instanceMatrix.needsUpdate = true;
        }
      }

      // ==========================================
      // PERSISTENT RING COLLISION & COLLECTION CHECK (ZERO-LAG)
      // ==========================================
      let nextUncollected: RingObject | null = null;

      for (let r = 0; r < rings.length; r++) {
        const ring = rings[r];
        if (!ring.group.visible || ring.group.userData.collected) continue;
        ring.group.rotation.z += 1.2 * delta;
        ring.group.rotation.x = Math.sin(time + ring.ringIndex) * 0.15;
        if (!nextUncollected) nextUncollected = ring;
      }

      checkRingCollisions(dragonPos, ringGroups, 33.64, (ringId, ringPos) => {
        const matched = rings.find((r) => r.id === ringId);
        if (matched) matched.collected = true;
        burstPool.trigger(ringPos, matched?.colorHex ?? 0xfdcc0d);

        const res = ringProgression.collectRing(ringId);
        const routeNow = Math.min(totalRings, ringsCollectedRef.current + (res.added ? 1 : 0));
        ringsCollectedRef.current = routeNow;
        setRingsCollected(routeNow);

        soundEngine.playRingCollectSound(res.added ? Math.min(7, routeNow) : routeNow);
      });

      burstPool.update(delta);

      // Update distance telemetry only when integer value changes
      const nextDist = nextUncollected
        ? Math.round(dragonPos.distanceTo(nextUncollected.position))
        : Math.max(0, Math.round(portalZ - dragonPos.z));
      if (nextDist !== lastDist) {
        lastDist = nextDist;
        setDistanceToTarget(nextDist);
      }

      // ==========================================
      // PORTAL ARRIVAL CHECK (AUTOMATIC LOAD ON CROSSING PORTAL)
      // ==========================================
      if (dragonPos.z >= portalZ - 12 && !isCompletingRef.current) {
        completeRouteTransition(ringsCollectedRef.current);
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      if (barrelRollTimerRef.current !== null) {
        window.clearTimeout(barrelRollTimerRef.current);
        barrelRollTimerRef.current = null;
      }
      if (completeTimerRef.current !== null) {
        window.clearTimeout(completeTimerRef.current);
        completeTimerRef.current = null;
      }
      cancelAnimationFrame(animationFrameId);
      timer.dispose();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('mousemove', handleMouseMove);
      renderer.domElement.removeEventListener('pointerdown', handleTouchLookDown);
      window.removeEventListener('pointermove', handleTouchLookMove);
      window.removeEventListener('pointerup', handleTouchLookUp);
      window.removeEventListener('pointercancel', handleTouchLookUp);
      clearAllRings();
      burstPool.dispose();
      sharedRingTorusGeo.dispose();
      sharedRingHaloGeo.dispose();
      portalOuterGeo.dispose();
      portalOuterMat.dispose();
      portalInnerGeo.dispose();
      portalInnerMat.dispose();
      portalCoreGeo.dispose();
      portalCoreMat.dispose();
      isSceneDisposed = true;
      for (let m = 0; m < asteroidMeshes.length; m++) {
        asteroidMeshes[m].dispose();
        asteroidGroup.remove(asteroidMeshes[m]);
      }
      for (let g = 0; g < asteroidGeometries.length; g++) {
        asteroidGeometries[g].dispose();
      }
      for (let m = 0; m < asteroidMaterials.length; m++) {
        asteroidMaterials[m].dispose();
      }
      scene.remove(asteroidGroup);
      starField.dispose();
      trailGeo.dispose();
      trailMat.dispose();
      dragon.dispose();
      disposeStage();
    };
  }, [destination, bossCrownUnlocked, triggerBarrelRoll, triggerBoost]);

  return (
    <div className="relative w-full h-full overflow-hidden select-none bg-[#030712]">
      {/* 3D Canvas */}
      <div ref={containerRef} className="absolute inset-0 z-0" />
      <WebGLContextLostOverlay visible={contextLost} />

      {/* Warp Flash Overlay */}
      {isWarpingOut && (
        <div className="absolute inset-0 z-50 pointer-events-none bg-gradient-to-r from-amber-400 via-white to-cyan-400 animate-pulse transition-opacity duration-1000" />
      )}

      {/* Landing Descent & Fade Overlay towards Observatory */}
      {isLanding && (
        <div className="absolute inset-0 z-50 pointer-events-none bg-[#030712] transition-opacity duration-1000 flex flex-col items-center justify-center gap-3">
          <div className="p-3.5 rounded-2xl bg-[#0e213b]/90 border border-[#00FFFF]/70 shadow-[0_0_35px_rgba(0,255,255,0.4)] text-[#00FFFF] animate-bounce">
            <Sparkles className="w-8 h-8" />
          </div>
          <div className="text-base font-heading font-black text-white tracking-widest uppercase">
            Aterrizando en el Observatorio Astral
          </div>
          <div className="text-xs font-mono-telemetry text-emerald-400">
            Portal estelar alcanzado • Conexión con el domo astronómico
          </div>
        </div>
      )}

      {/* Speed Lines on Boost */}
      {isBoosting && (
        <div className="absolute inset-0 pointer-events-none z-10 opacity-40 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-transparent via-cyan-500/20 to-indigo-900/40" />
      )}

      {/* Top HUD: Ring Counter (only SPARK/SHOWCASE), Destination, Exit */}
      <div className="absolute top-12 md:top-3 left-2.5 right-2.5 sm:left-4 sm:right-4 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        {/* Left: Destination & Exit */}
        <div className="flex items-center gap-1.5 pointer-events-none">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClickSound();
              onExit();
            }}
            className="sgx-hud-btn pointer-events-auto inline-flex items-center gap-1.5 rounded-lg bg-[#05080F]/88 hover:bg-[#0e1b2f] border border-[#32527B]/60 text-slate-200 font-mono-telemetry shadow-md transition-transform active:scale-95"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#FDCC0D] shrink-0" />
            <span>Salir</span>
          </button>

          <div className="px-2.5 py-1 min-h-[32px] sm:min-h-[34px] rounded-lg bg-[#05080F]/88 border border-slate-700/80 text-[10.5px] sm:text-[11px] font-mono-telemetry flex items-center gap-1.5">
            <span className="text-[#00FFFF] font-bold truncate max-w-[140px] sm:max-w-[220px] whitespace-nowrap">
              {destinationTitle}
            </span>
          </div>
        </div>

        {/* Right: 5 Persistent Route Ring Slots */}
        <div className="pointer-events-auto flex items-center gap-1.5 bg-[#05080F]/88 border border-[#32527B]/60 px-2.5 py-1 rounded-lg shadow-md">
          {ringsCollected < totalRings ? (
            <div className="flex items-center gap-1">
              {routeRingIds.map((ringId, idx) => {
                const isCollected = collectedIds.includes(ringId);
                return (
                  <div
                    key={ringId}
                    className={`w-5 h-5 sm:w-6 sm:h-6 rounded flex items-center justify-center font-mono-telemetry text-[10px] font-bold transition-transform duration-200 ${
                      isCollected
                        ? 'bg-gradient-to-tr from-[#FDCC0D] to-amber-300 text-black shadow-[0_0_10px_rgba(253,204,13,0.75)] scale-105'
                        : 'bg-slate-900 border border-slate-700 text-slate-500'
                    }`}
                  >
                    {isCollected ? <Sparkles className="w-3 h-3" /> : idx + 1}
                  </div>
                );
              })}
            </div>
          ) : (
            <span className="text-[10.5px] font-mono-telemetry text-[#00F5A0] font-bold uppercase tracking-wider whitespace-nowrap">
              5/5 · PORTAL
            </span>
          )}
        </div>
      </div>

      {/* Compact Flight Telemetry HUD (Desktop Only, clears mobile/tablet D-Pad) */}
      <div className="hidden lg:block fixed bottom-3 left-3 z-20 pointer-events-none bg-[#05080F]/88 border border-[#32527B]/60 px-3 py-2 rounded-lg shadow-lg space-y-1 min-w-[180px]">
        <div className="flex items-center justify-between gap-3 text-[10.5px] font-mono-telemetry whitespace-nowrap">
          <span className="text-slate-400">VELOCIDAD</span>
          <span className="text-[#00FFFF] font-bold tabular-nums">{speed} KTS</span>
        </div>
        <div className="flex items-center justify-between gap-3 text-[10.5px] font-mono-telemetry whitespace-nowrap">
          <span className="text-slate-400">
            {ringsCollected < totalRings ? 'ANILLO' : 'PORTAL'}
          </span>
          <span className="text-[#FDCC0D] font-bold tabular-nums">{distanceToTarget} M</span>
        </div>
        <div className="flex items-center justify-between gap-3 text-[10.5px] font-mono-telemetry whitespace-nowrap">
          <span className="text-slate-400">BOOST</span>
          <span className={isBoosting ? 'text-amber-400 font-bold' : 'text-slate-500'}>
            {isBoosting ? 'ACTIVO' : 'LISTO'}
          </span>
        </div>
      </div>

      {/* Virtual Touch Flight Controls */}
      <TouchFlightControls
        inputRef={virtualInputRef}
        mode="corridor"
        onBoostChange={triggerBoost}
        onBarrelRoll={triggerBarrelRoll}
      />
    </div>
  );
};
