/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * SGX Galaxy Nexus View (Destination for SGX.Spark)
 * Renders the 3 milestone-unlockable games from Cloudflare R2 inside colored vortices
 * with their corresponding central .glb models (15 / 30 / 50 ring milestones).
 */

import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as THREE from 'three';
import { createThreeStage } from '../services/three-stage';
import { createStarfieldFromGlb } from '../services/space-glb-cache';
import { soundEngine } from '../services/sound-effects';
import { storageManager } from '../services/storage-manager';
import { createConfiguredGlbLoader, deepDisposeObject } from '../services/dragon-model-store';
import {
  CLOUDFLARE_SPARK_GAMES,
  CloudflareSparkGameSpec
} from '../config/cloudflare-assets';
import { RingBurstPool } from '../services/ring-burst-pool';
import {
  checkRingCollisions,
  ringProgression,
  SPARK_ZONE_RINGS,
  useRingProgression
} from '../services/ring-progression';
import { createCosmicDragon, DragonInstance } from './CosmicDragonModel';
import { SGXLockedNoticeHUD } from './SGXLockedNoticeHUD';
import { WebGLContextLostOverlay } from './WebGLContextLostOverlay';
import {
  createEmptyVirtualFlightInput,
  TouchFlightControls
} from './TouchFlightControls';
import {
  ExternalLink,
  Sparkles,
  ArrowLeft,
  Play,
  X,
  Box,
  AlertTriangle
} from 'lucide-react';

export type GalaxyGame = CloudflareSparkGameSpec;

interface GalaxyNexusViewProps {
  onBackToSpace: () => void;
  onGoToFlight: () => void;
  onGoToBio?: () => void;
  collectedRings?: number;
}

export const GalaxyNexusView: React.FC<GalaxyNexusViewProps> = ({
  onBackToSpace,
  onGoToFlight
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  // Clear legacy localStorage galaxy overrides so Cloudflare R2 catalog is always active
  useEffect(() => {
    try {
      localStorage.removeItem('sgx_galaxy_games_v3');
      localStorage.removeItem('sgx_galaxy_games');
    } catch {}
  }, []);

  const [isOwner] = useState<boolean>(() => storageManager.isOwnerAuthenticated());

  const [selectedGalaxyId, setSelectedGalaxyId] = useState<string>(
    CLOUDFLARE_SPARK_GAMES[0].id
  );
  const [isCardOpen, setIsCardOpen] = useState<boolean>(false);

  // Toast notifications
  const [toastMsg, setToastMsg] = useState<{ text: string; kind: 'info' | 'error' } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showToast = (text: string, kind: 'info' | 'error' = 'info') => {
    setToastMsg({ text, kind });
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToastMsg(null);
    }, 4000);
  };
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const [navMode, setNavMode] = useState<'ORBIT' | 'DRAGON_FLIGHT'>('ORBIT');
  const [hoveredGalaxyTitle, setHoveredGalaxyTitle] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState<boolean>(false);

  const selectedGalaxyIdRef = useRef<string>(selectedGalaxyId);
  useEffect(() => {
    selectedGalaxyIdRef.current = selectedGalaxyId;
  }, [selectedGalaxyId]);

  const navModeRef = useRef<'ORBIT' | 'DRAGON_FLIGHT'>(navMode);
  const galaxiesRef = useRef<GalaxyGame[]>(CLOUDFLARE_SPARK_GAMES);
  const switchNavModeRef = useRef<((targetMode: 'ORBIT' | 'DRAGON_FLIGHT') => void) | null>(null);
  const virtualInputRef = useRef(createEmptyVirtualFlightInput());

  // Global Milestone Progress (15 / 30 / 50 rings)
  const { totalRings, unlockedMilestones } = useRingProgression();
  const isM15 = isOwner || unlockedMilestones.includes(15) || totalRings >= 15;
  const isM30 = isOwner || unlockedMilestones.includes(30) || totalRings >= 30;
  const isM50 = isOwner || unlockedMilestones.includes(50) || totalRings >= 50;

  // Milestone Unlock Logic:
  // - Admin Mode (isOwner): all 3 games
  // - < 15 rings -> 0 games
  // - 15+ rings -> 1st game (Judgement cat · Violet · cartoon_skull.glb)
  // - 30+ rings -> 2 games (+ Bogo Gift Sort · Red · gift_box.glb)
  // - 50+ rings -> all 3 games (+ Thalassophobia · Blue · Jen Icon.glb)
  const visibleGalaxies = useMemo<GalaxyGame[]>(() => {
    if (isOwner) return CLOUDFLARE_SPARK_GAMES;
    if (!isM15) return [];
    if (!isM30) return CLOUDFLARE_SPARK_GAMES.slice(0, 1);
    if (!isM50) return CLOUDFLARE_SPARK_GAMES.slice(0, 2);
    return CLOUDFLARE_SPARK_GAMES;
  }, [isOwner, isM15, isM30, isM50]);

  useEffect(() => {
    galaxiesRef.current = visibleGalaxies;
  }, [visibleGalaxies]);

  useEffect(() => {
    if (
      visibleGalaxies.length > 0 &&
      !visibleGalaxies.some((g) => g.id === selectedGalaxyId)
    ) {
      setSelectedGalaxyId(visibleGalaxies[0].id);
    }
  }, [visibleGalaxies, selectedGalaxyId]);

  const handleToggleNavMode = () => {
    const nextMode = navModeRef.current === 'ORBIT' ? 'DRAGON_FLIGHT' : 'ORBIT';
    switchNavModeRef.current?.(nextMode);
  };

  const selectedGalaxy = useMemo(() => {
    return visibleGalaxies.find((g) => g.id === selectedGalaxyId) || visibleGalaxies[0];
  }, [visibleGalaxies, selectedGalaxyId]);

  // Three.js Interactive 3D Galaxy Canvas
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let isDisposed = false;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x020617, 0.005);

    const camera = new THREE.PerspectiveCamera(
      60,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      1500
    );
    camera.position.set(0, 35, 65);

    const { renderer, dispose: disposeStage } = createThreeStage(container, scene, camera, {
      exposure: 1.25,
      onContextLost: () => setContextLost(true),
      onContextRestored: () => setContextLost(false)
    });

    const { gltfLoader, dracoLoader } = createConfiguredGlbLoader();
    const mixers: THREE.AnimationMixer[] = [];

    // Luminous SGX Nexus Core at Center
    const centerNexusGroup = new THREE.Group();
    const coreGeo = new THREE.OctahedronGeometry(3.2, 2);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xfdcc0d,
      emissive: 0xff9900,
      emissiveIntensity: 0.9,
      roughness: 0.15,
      metalness: 0.9
    });
    const centerStar = new THREE.Mesh(coreGeo, coreMat);
    centerNexusGroup.add(centerStar);

    const coreRingGeo = new THREE.TorusGeometry(5.2, 0.14, 16, 64);
    const coreRingMat = new THREE.MeshStandardMaterial({
      color: 0x00ffff,
      emissive: 0x00aaff,
      emissiveIntensity: 0.8,
      metalness: 0.85,
      roughness: 0.2
    });
    const centerRingA = new THREE.Mesh(coreRingGeo, coreRingMat);
    centerRingA.rotation.x = Math.PI / 3;
    const centerRingB = new THREE.Mesh(coreRingGeo, coreRingMat);
    centerRingB.rotation.y = Math.PI / 3;
    centerNexusGroup.add(centerRingA, centerRingB);
    scene.add(centerNexusGroup);

    const centerGlow = new THREE.PointLight(0xfff5cc, 4.0, 150);
    scene.add(centerGlow);

    // Deep Starfield (Star.glb InstancedMesh)
    const starCount = 3000;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 80 + Math.random() * 300;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(ph) * Math.cos(th);
      starPositions[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th);
      starPositions[i * 3 + 2] = r * Math.cos(ph);
    }
    const starField = createStarfieldFromGlb({
      scene,
      positions: starPositions,
      baseScale: 1.05,
      tintHex: 0xcbd5e1,
      opacity: 0.9,
      fog: false
    });

    const clearModelGroup = (targetGroup: THREE.Group) => {
      deepDisposeObject(targetGroup);
      while (targetGroup.children.length > 0) {
        targetGroup.remove(targetGroup.children[0]);
      }
    };

    const attachFallbackModel = (g: GalaxyGame, modelGroup: THREE.Group) => {
      clearModelGroup(modelGroup);
      const gColor = new THREE.Color(g.galaxyColor);
      const beaconCoreGeo = new THREE.OctahedronGeometry(1.1, 1);
      const beaconCoreMat = new THREE.MeshStandardMaterial({
        color: gColor,
        roughness: 0.2,
        metalness: 0.85,
        emissive: gColor,
        emissiveIntensity: 0.45
      });
      modelGroup.add(new THREE.Mesh(beaconCoreGeo, beaconCoreMat));

      const gyroGeo = new THREE.TorusGeometry(1.75, 0.12, 12, 36);
      const gyroMat = new THREE.MeshStandardMaterial({
        color: 0xfdcc0d,
        metalness: 0.9,
        roughness: 0.15
      });
      const gyro = new THREE.Mesh(gyroGeo, gyroMat);
      gyro.rotation.x = Math.PI / 2.4;
      modelGroup.add(gyro);
    };

    const attachGalaxyModel = (g: GalaxyGame, modelGroup: THREE.Group) => {
      attachFallbackModel(g, modelGroup);

      gltfLoader.load(
        g.customModelUrl,
        (gltf) => {
          if (isDisposed) {
            deepDisposeObject(gltf.scene);
            return;
          }
          clearModelGroup(modelGroup);

          const root = gltf.scene;
          root.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const mesh = child as THREE.Mesh;
              mesh.castShadow = true;
              mesh.receiveShadow = true;
              const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              mats.forEach((mat) => {
                if (!mat) return;
                if (
                  mat instanceof THREE.MeshStandardMaterial ||
                  mat instanceof THREE.MeshPhysicalMaterial
                ) {
                  mat.envMapIntensity = Math.max(mat.envMapIntensity ?? 1, 1.35);
                  mat.needsUpdate = true;
                }
              });
            }
          });

          const box = new THREE.Box3().setFromObject(root);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);

          const maxDim = Math.max(size.x, size.y, size.z) || 1;
          const targetScale = 4.2 / maxDim;
          root.scale.setScalar(targetScale);
          root.position.set(
            -center.x * targetScale,
            -center.y * targetScale,
            -center.z * targetScale
          );

          modelGroup.add(root);

          if (gltf.animations && gltf.animations.length > 0) {
            const mixer = new THREE.AnimationMixer(root);
            gltf.animations.forEach((clip) => mixer.clipAction(clip).play());
            mixers.push(mixer);
          }
        },
        undefined,
        () => {
          if (!isDisposed) {
            attachFallbackModel(g, modelGroup);
            showToastRef.current(
              `No se pudo cargar «${g.customModelFileName}» de "${g.title}". Se muestra el modelo de respaldo.`,
              'error'
            );
          }
        }
      );
    };

    interface GalaxyMeshRef {
      id: string;
      group: THREE.Group;
      orbitRing: THREE.Mesh;
      radius: number;
      speed: number;
      angle: number;
      particles: THREE.Points;
      modelGroup: THREE.Group;
      selectionHalo: THREE.Mesh;
    }

    const galaxyMeshes: GalaxyMeshRef[] = [];
    const hitboxes: THREE.Mesh[] = [];

    visibleGalaxies.forEach((g, index) => {
      const gGroup = new THREE.Group();
      const vortexColor = new THREE.Color(g.galaxyColor);

      // Orbital Path Ring
      const orbitGeo = new THREE.RingGeometry(g.orbitRadius - 0.14, g.orbitRadius + 0.14, 80);
      const orbitMat = new THREE.MeshBasicMaterial({
        color: vortexColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.25
      });
      const orbitRing = new THREE.Mesh(orbitGeo, orbitMat);
      orbitRing.rotation.x = Math.PI / 2;
      scene.add(orbitRing);

      // Vortex Spiral Arms Particles
      const pCount = 750;
      const pGeo = new THREE.BufferGeometry();
      const pPos = new Float32Array(pCount * 3);
      for (let p = 0; p < pCount; p++) {
        const arm = p % 2;
        const armAngle = (p / pCount) * Math.PI * 4 + arm * Math.PI;
        const dist = (p / pCount) * 6.4 + 0.8;
        pPos[p * 3] = Math.cos(armAngle) * dist + (Math.random() - 0.5) * 0.7;
        pPos[p * 3 + 1] = (Math.random() - 0.5) * 0.45;
        pPos[p * 3 + 2] = Math.sin(armAngle) * dist + (Math.random() - 0.5) * 0.7;
      }
      pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
      const pMat = new THREE.PointsMaterial({
        color: vortexColor,
        size: 0.7,
        transparent: true,
        opacity: 0.9
      });
      const spiralParticles = new THREE.Points(pGeo, pMat);
      gGroup.add(spiralParticles);

      // Vortex Core Halo Ring
      const haloGeo = new THREE.RingGeometry(3.8, 4.5, 48);
      const haloMat = new THREE.MeshBasicMaterial({
        color: vortexColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.3
      });
      const selectionHalo = new THREE.Mesh(haloGeo, haloMat);
      selectionHalo.rotation.x = Math.PI / 2;
      gGroup.add(selectionHalo);

      // Local colored PointLight illuminating the central GLB inside the vortex
      const vortexLight = new THREE.PointLight(vortexColor, 2.8, 20);
      vortexLight.position.set(0, 3.2, 0);
      gGroup.add(vortexLight);

      // Central 3D GLB Model Holder positioned at the heart of the colored vortex
      const modelGroup = new THREE.Group();
      modelGroup.position.set(0, 1.8, 0);
      gGroup.add(modelGroup);
      attachGalaxyModel(g, modelGroup);

      // Invisible Hitbox Sphere for Raycaster selection
      const hitboxGeo = new THREE.SphereGeometry(6.5, 16, 16);
      const hitboxMat = new THREE.MeshBasicMaterial({ visible: false });
      const hitboxMesh = new THREE.Mesh(hitboxGeo, hitboxMat);
      hitboxMesh.userData = { galaxyId: g.id, isGalaxyHitbox: true };
      gGroup.add(hitboxMesh);
      hitboxes.push(hitboxMesh);

      scene.add(gGroup);

      galaxyMeshes.push({
        id: g.id,
        group: gGroup,
        orbitRing,
        radius: g.orbitRadius,
        speed: g.rotationSpeed,
        angle: (index * Math.PI * 2) / Math.max(visibleGalaxies.length, 1),
        particles: spiralParticles,
        modelGroup,
        selectionHalo
      });
    });

    // 5 Exploratory Traversable Rings in SGX.Spark
    interface ZoneRingObj {
      id: string;
      group: THREE.Group;
      position: THREE.Vector3;
      collected: boolean;
      colorHex: number;
    }

    const burstPool = new RingBurstPool(scene, 4, 20, 6.5, 0.9);
    const sparkRingCoords: [number, number, number][] = [
      [28, 12, 18],
      [-34, -14, -24],
      [0, 32, -45],
      [58, 6, -54],
      [-54, 18, 42]
    ];

    const zoneRings: ZoneRingObj[] = [];
    const zoneRingGroups: THREE.Group[] = [];
    const zoneRingTorusGeo = new THREE.TorusGeometry(3.4, 0.3, 14, 40);
    const zoneRingHaloGeo = new THREE.TorusGeometry(4.3, 0.09, 8, 32);

    SPARK_ZONE_RINGS.forEach((ringId, idx) => {
      if (ringProgression.hasCollectedRing(ringId)) return;
      const [rx, ry, rz] = sparkRingCoords[idx];
      const rGroup = new THREE.Group();
      rGroup.position.set(rx, ry, rz);

      const colorHex = idx % 2 === 0 ? 0xfdcc0d : 0x00ffff;
      const torusMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.9,
        metalness: 0.85,
        roughness: 0.2
      });
      rGroup.add(new THREE.Mesh(zoneRingTorusGeo, torusMat));

      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        wireframe: true,
        transparent: true,
        opacity: 0.45
      });
      rGroup.add(new THREE.Mesh(zoneRingHaloGeo, haloMat));

      rGroup.userData = {
        id: ringId,
        collected: false,
        colorHex
      };

      scene.add(rGroup);
      zoneRingGroups.push(rGroup);
      zoneRings.push({
        id: ringId,
        group: rGroup,
        position: new THREE.Vector3(rx, ry, rz),
        collected: false,
        colorHex
      });
    });

    const ambientLight = new THREE.AmbientLight(0x162442, 1.4);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 2.2);
    dirLight.position.set(20, 50, 20);
    scene.add(dirLight);

    const dragon: DragonInstance = createCosmicDragon();
    dragon.group.scale.setScalar(1.05);
    dragon.group.rotation.order = 'YXZ';
    dragon.setVisible(navModeRef.current === 'DRAGON_FLIGHT');
    scene.add(dragon.group);

    const raycaster = new THREE.Raycaster();
    const pointerVec = new THREE.Vector2();

    let isDragging = false;
    let downX = 0;
    let downY = 0;
    let prevMouseX = 0;
    let prevMouseY = 0;
    let sphericalPhi = Math.PI / 3;
    let sphericalTheta = 0;
    let sphericalRadius = 75;
    let lastHoverCheck = 0;

    const dragonPos = new THREE.Vector3(0, 12, 48);
    let dragonYaw = 0;
    let dragonPitch = -0.12;
    let dragonYawVel = 0;
    let dragonRoll = 0;
    let dragonSpeed = 0;
    const dragonForward = new THREE.Vector3();
    const dragonCamTarget = new THREE.Vector3();
    const dragonLookTarget = new THREE.Vector3();
    const tempCamDir = new THREE.Vector3();

    const flightKeys = {
      w: false,
      s: false,
      a: false,
      d: false,
      space: false,
      q: false,
      shift: false
    };

    const clearFlightKeys = () => {
      flightKeys.w = false;
      flightKeys.s = false;
      flightKeys.a = false;
      flightKeys.d = false;
      flightKeys.space = false;
      flightKeys.q = false;
      flightKeys.shift = false;
    };

    const selectGalaxyById = (clickedId?: string) => {
      if (!clickedId) return false;
      soundEngine.playClickSound();
      setSelectedGalaxyId(clickedId);
      setIsCardOpen(true);
      return true;
    };

    const updateHoverTitleFromRay = (ndc: THREE.Vector2) => {
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(hitboxes, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData?.galaxyId as string | undefined;
        const found = galaxiesRef.current.find((g) => g.id === hitId);
        setHoveredGalaxyTitle(found ? found.title : null);
        return true;
      }
      setHoveredGalaxyTitle(null);
      return false;
    };

    const switchNavMode = (targetMode: 'ORBIT' | 'DRAGON_FLIGHT') => {
      if (targetMode === navModeRef.current) return;

      isDragging = false;
      clearFlightKeys();
      dragonYawVel = 0;
      dragonSpeed = 0;

      if (targetMode === 'DRAGON_FLIGHT') {
        tempCamDir
          .set(
            Math.sin(sphericalPhi) * Math.sin(sphericalTheta),
            Math.cos(sphericalPhi),
            Math.sin(sphericalPhi) * Math.cos(sphericalTheta)
          )
          .normalize();
        const spawnDist = Math.min(sphericalRadius * 0.72, 54);
        dragonPos.copy(tempCamDir).multiplyScalar(spawnDist);
        dragonPos.y = THREE.MathUtils.clamp(dragonPos.y, 4, 38);
        dragonYaw = sphericalTheta;
        dragonPitch = -0.14;
        dragonRoll = 0;
        dragon.group.position.copy(dragonPos);
        dragon.group.rotation.set(-dragonPitch, dragonYaw + Math.PI, 0);
        dragon.setVisible(true);

        camera.rotation.order = 'XYZ';
        navModeRef.current = 'DRAGON_FLIGHT';
        setNavMode('DRAGON_FLIGHT');
        if (typeof window !== 'undefined' && window.innerWidth < 768) {
          setIsCardOpen(false);
        }
        renderer.domElement.style.cursor = 'grab';
      } else {
        dragon.setVisible(false);

        const dist = camera.position.length();
        sphericalRadius = THREE.MathUtils.clamp(dist || 75, 28, 130);
        if (dist > 0.001) {
          const yRatio = THREE.MathUtils.clamp(camera.position.y / dist, 0.05, Math.cos(0.12));
          sphericalPhi = THREE.MathUtils.clamp(Math.acos(yRatio), 0.12, Math.PI / 2 - 0.05);
          sphericalTheta = Math.atan2(camera.position.x, camera.position.z);
        }
        camera.rotation.order = 'XYZ';

        navModeRef.current = 'ORBIT';
        setNavMode('ORBIT');
        setHoveredGalaxyTitle(null);
        renderer.domElement.style.cursor = 'grab';
      }
    };

    switchNavModeRef.current = switchNavMode;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if (isTyping) return;

      if (e.code === 'KeyF' && !e.repeat) {
        e.preventDefault();
        soundEngine.playClickSound();
        switchNavMode(navModeRef.current === 'ORBIT' ? 'DRAGON_FLIGHT' : 'ORBIT');
        return;
      }

      if (navModeRef.current !== 'DRAGON_FLIGHT') return;

      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          flightKeys.w = true;
          break;
        case 'KeyS':
        case 'ArrowDown':
          flightKeys.s = true;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          flightKeys.a = true;
          break;
        case 'KeyD':
        case 'ArrowRight':
          flightKeys.d = true;
          break;
        case 'Space':
        case 'KeyE':
          if (e.code === 'Space') e.preventDefault();
          flightKeys.space = true;
          break;
        case 'KeyQ':
        case 'ControlLeft':
        case 'ControlRight':
          flightKeys.q = true;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          flightKeys.shift = true;
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          flightKeys.w = false;
          break;
        case 'KeyS':
        case 'ArrowDown':
          flightKeys.s = false;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          flightKeys.a = false;
          break;
        case 'KeyD':
        case 'ArrowRight':
          flightKeys.d = false;
          break;
        case 'Space':
        case 'KeyE':
          flightKeys.space = false;
          break;
        case 'KeyQ':
        case 'ControlLeft':
        case 'ControlRight':
          flightKeys.q = false;
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          flightKeys.shift = false;
          break;
      }
    };

    renderer.domElement.style.touchAction = 'none';
    let activeDragPointerId: number | null = null;
    let mouseNormY = 0;
    let lastTouchTime = 0;
    let pendingTouchYaw = 0;
    let touchTargetPitch = -0.12;
    let hasTouchPitch = false;

    const onPointerDown = (e: PointerEvent) => {
      if (activeDragPointerId !== null) return;
      activeDragPointerId = e.pointerId;
      isDragging = true;
      downX = e.clientX;
      downY = e.clientY;
      prevMouseX = e.clientX;
      prevMouseY = e.clientY;
      if (e.pointerType !== 'mouse') {
        lastTouchTime = performance.now();
        mouseNormY = 0;
      }
      if (navModeRef.current === 'ORBIT') {
        renderer.domElement.style.cursor = 'grabbing';
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && navModeRef.current === 'DRAGON_FLIGHT') {
        if (performance.now() - lastTouchTime >= 800) {
          hasTouchPitch = false;
          const rect = container.getBoundingClientRect();
          mouseNormY = -(((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1);
        }
      }

      if (isDragging) {
        if (e.pointerId !== activeDragPointerId) return;
        const deltaX = e.clientX - prevMouseX;
        const deltaY = e.clientY - prevMouseY;
        prevMouseX = e.clientX;
        prevMouseY = e.clientY;

        if (navModeRef.current === 'DRAGON_FLIGHT') {
          if (e.pointerType !== 'mouse') {
            lastTouchTime = performance.now();
            pendingTouchYaw -= deltaX * 0.0055;
            touchTargetPitch = THREE.MathUtils.clamp(touchTargetPitch - deltaY * 0.0045, -0.78, 0.78);
            hasTouchPitch = true;
          }
        } else {
          sphericalTheta -= deltaX * 0.006;
          sphericalPhi = Math.max(0.12, Math.min(Math.PI / 2 - 0.05, sphericalPhi + deltaY * 0.006));
        }
        return;
      }

      if (e.pointerType !== 'mouse') return;

      const now = performance.now();
      if (now - lastHoverCheck < 45) return;
      lastHoverCheck = now;

      const rect = renderer.domElement.getBoundingClientRect();
      pointerVec.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerVec.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      const isOver = updateHoverTitleFromRay(pointerVec);
      renderer.domElement.style.cursor = isOver ? 'pointer' : navModeRef.current === 'ORBIT' ? 'grab' : 'default';
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging || e.pointerId !== activeDragPointerId) return;
      activeDragPointerId = null;
      isDragging = false;

      const moveDist = Math.hypot(e.clientX - downX, e.clientY - downY);
      const tapThreshold = e.pointerType === 'touch' ? 12 : 6;
      if (e.type !== 'pointercancel' && moveDist < tapThreshold) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerVec.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerVec.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerVec, camera);
        const intersects = raycaster.intersectObjects(hitboxes, false);

        if (intersects.length > 0) {
          const clickedId = intersects[0].object.userData?.galaxyId as string | undefined;
          selectGalaxyById(clickedId);
        }
      }

      renderer.domElement.style.cursor = 'grab';
    };

    const onWheel = (e: WheelEvent) => {
      if (navModeRef.current !== 'ORBIT') return;
      sphericalRadius = Math.max(28, Math.min(130, sphericalRadius + e.deltaY * 0.05));
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearFlightKeys);

    let animationFrameId: number;
    const timer = new THREE.Timer();
    timer.connect(document);

    const dragonCamCurrentLook = new THREE.Vector3(0, 12, 30);

    const animate = (timestamp?: number) => {
      animationFrameId = requestAnimationFrame(animate);
      timer.update(timestamp);
      const delta = Math.min(Math.max(timer.getDelta(), 0), 0.1);
      const time = timer.getElapsed();

      for (let i = 0; i < mixers.length; i++) {
        mixers[i].update(delta);
      }

      const vInput = virtualInputRef.current;

      if (navModeRef.current === 'DRAGON_FLIGHT') {
        const turnInput =
          (flightKeys.a || vInput.a ? 1 : 0) -
          (flightKeys.d || vInput.d ? 1 : 0);
        const targetYawVel = turnInput * 2.05;
        dragonYawVel = THREE.MathUtils.damp(dragonYawVel, targetYawVel, 8.5, delta);
        dragonYaw += dragonYawVel * delta;

        if (Math.abs(pendingTouchYaw) > 0.0001) {
          const yawStep = pendingTouchYaw * (1 - Math.exp(-15 * delta));
          dragonYaw += yawStep;
          pendingTouchYaw -= yawStep;
        }

        const vertInput =
          (flightKeys.space || vInput.up ? 1 : 0) - (flightKeys.q || vInput.down ? 1 : 0);
        const effectivePitch =
          vertInput !== 0
            ? vertInput * 0.55
            : hasTouchPitch
            ? touchTargetPitch
            : THREE.MathUtils.clamp(mouseNormY * 0.72, -0.78, 0.78);
        dragonPitch = THREE.MathUtils.damp(dragonPitch, effectivePitch, 7.2, delta);

        const isTurbo = flightKeys.shift || vInput.boost;
        const maxFlightSpeed = isTurbo ? 48 : 36;
        let targetSpeed = 0;
        if (flightKeys.w || vInput.w) targetSpeed = maxFlightSpeed;
        else if (flightKeys.s || vInput.s) targetSpeed = -maxFlightSpeed * 0.55;
        dragonSpeed = THREE.MathUtils.damp(dragonSpeed, targetSpeed, 4.8, delta);

        const cosPitch = Math.cos(dragonPitch);
        dragonForward
          .set(
            -Math.sin(dragonYaw) * cosPitch,
            Math.sin(dragonPitch),
            -Math.cos(dragonYaw) * cosPitch
          )
          .normalize();

        dragonPos.addScaledVector(dragonForward, dragonSpeed * delta);

        if (vertInput !== 0) {
          dragonPos.y += vertInput * 24 * delta;
        }

        if (dragonPos.length() > 210) {
          dragonPos.setLength(210);
        }

        const targetRoll = -dragonYawVel * 0.18;
        dragonRoll = THREE.MathUtils.damp(dragonRoll, targetRoll, 8.5, delta);

        dragon.group.position.copy(dragonPos);
        dragon.group.rotation.set(-dragonPitch, dragonYaw + Math.PI, dragonRoll);

        const speedRatio = Math.abs(dragonSpeed) / 36;
        dragon.updateAnimation(time, false, (flightKeys.w || vInput.w) && isTurbo, delta, {
          speedRatio,
          turnRate: dragonYawVel,
          isGliding: speedRatio < 0.08 && !flightKeys.w && !vInput.w
        });

        dragonCamTarget.set(
          dragonPos.x - dragonForward.x * 18,
          dragonPos.y - dragonForward.y * 18 + 5.2,
          dragonPos.z - dragonForward.z * 18
        );
        camera.position.lerp(dragonCamTarget, 1 - Math.exp(-8.0 * delta));

        dragonLookTarget.set(
          dragonPos.x + dragonForward.x * 8,
          dragonPos.y + dragonForward.y * 8 + 1.2,
          dragonPos.z + dragonForward.z * 8
        );
        dragonCamCurrentLook.lerp(dragonLookTarget, 1 - Math.exp(-10.5 * delta));
        camera.lookAt(dragonCamCurrentLook);
      } else {
        camera.position.x = sphericalRadius * Math.sin(sphericalPhi) * Math.sin(sphericalTheta);
        camera.position.y = sphericalRadius * Math.cos(sphericalPhi);
        camera.position.z = sphericalRadius * Math.sin(sphericalPhi) * Math.cos(sphericalTheta);
        camera.lookAt(0, 0, 0);
      }

      const activeId = selectedGalaxyIdRef.current;
      for (let i = 0; i < galaxyMeshes.length; i++) {
        const gMesh = galaxyMeshes[i];
        gMesh.angle += gMesh.speed * 60 * delta;
        gMesh.group.position.x = Math.cos(gMesh.angle) * gMesh.radius;
        gMesh.group.position.z = Math.sin(gMesh.angle) * gMesh.radius;

        gMesh.particles.rotation.y += 0.9 * delta;
        gMesh.modelGroup.rotation.y += 1.08 * delta;
        gMesh.modelGroup.rotation.x = Math.sin(time * 2) * 0.08;

        const isActive = gMesh.id === activeId;
        (gMesh.orbitRing.material as THREE.MeshBasicMaterial).opacity = isActive ? 0.65 : 0.22;
        (gMesh.selectionHalo.material as THREE.MeshBasicMaterial).opacity = isActive
          ? 0.55 + Math.sin(time * 4) * 0.2
          : 0.16;
      }

      centerStar.rotation.y += 0.48 * delta;
      centerRingA.rotation.z += 0.6 * delta;
      centerRingB.rotation.x -= 0.48 * delta;

      for (let i = 0; i < zoneRings.length; i++) {
        const zr = zoneRings[i];
        if (!zr.group.visible || zr.group.userData.collected) continue;
        zr.group.rotation.y += 1.4 * delta;
        zr.group.rotation.z += 0.6 * delta;
      }

      if (navModeRef.current === 'DRAGON_FLIGHT') {
        checkRingCollisions(dragonPos, zoneRingGroups, 42.25, (ringId, pos) => {
          const matched = zoneRings.find((z) => z.id === ringId);
          if (matched) matched.collected = true;
          burstPool.trigger(pos, matched?.colorHex ?? 0xfdcc0d);
          const res = ringProgression.collectRing(ringId);
          soundEngine.playRingCollectSound(res.added ? 5 : 1);
        });
      }

      burstPool.update(delta);

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      isDisposed = true;
      switchNavModeRef.current = null;
      cancelAnimationFrame(animationFrameId);
      timer.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearFlightKeys);

      dragon.dispose();
      mixers.forEach((m) => m.stopAllAction());
      starField.dispose();
      deepDisposeObject(scene);
      burstPool.dispose();
      zoneRingTorusGeo.dispose();
      zoneRingHaloGeo.dispose();
      dracoLoader.dispose();
      disposeStage();
    };
  }, [visibleGalaxies]);

  return (
    <div className="relative w-full h-full overflow-hidden select-none bg-[#020617] text-slate-100">
      {/* 3D Interactive Canvas */}
      <div ref={containerRef} className="absolute inset-0 z-0 cursor-grab active:cursor-grabbing" />
      <WebGLContextLostOverlay visible={contextLost} />

      {/* Full-viewport HUD Wrapper with pointer-events: none so Canvas receives mouse/raycaster events */}
      <div className="relative z-10 flex flex-col w-full h-full pointer-events-none">
        {/* Compact Top Controls: Back to Space + Explorar */}
        <div className="absolute top-12 md:top-3 left-2.5 right-2.5 sm:left-4 sm:right-4 flex items-center justify-between gap-2 pointer-events-none">
          <div className="flex items-center gap-1.5 pointer-events-none">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClickSound();
                onBackToSpace();
              }}
              className="sgx-hud-btn pointer-events-auto inline-flex items-center gap-1.5 rounded-lg bg-[#05080F]/88 hover:bg-[#0e1b2f] border border-[#32527B]/60 text-slate-200 font-mono-telemetry shadow-md transition-transform active:scale-95"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#FDCC0D] shrink-0" />
              <span className="hidden sm:inline">← Espacio</span>
              <span className="sm:hidden">Espacio</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                (e.currentTarget as HTMLElement).blur();
                soundEngine.playClickSound();
                handleToggleNavMode();
              }}
              className={`sgx-hud-btn pointer-events-auto inline-flex items-center justify-center rounded-lg border font-mono-telemetry font-bold transition-transform active:scale-95 shadow-md ${
                navMode === 'DRAGON_FLIGHT'
                  ? 'bg-[#00F5A0]/20 hover:bg-[#00F5A0]/30 border-[#00F5A0]/80 text-[#00F5A0]'
                  : 'bg-[#05080F]/88 hover:bg-[#0e1b2f] border-[#00FFFF]/55 text-[#00FFFF]'
              }`}
              title="Alternar vuelo de exploración con el dragón (F)"
            >
              Explorar
            </button>
          </div>
        </div>

        {/* Hover hint during dragon flight */}
        {navMode === 'DRAGON_FLIGHT' && hoveredGalaxyTitle && (
          <div className="mx-auto mt-22 md:mt-13 px-2.5 py-1 rounded bg-[#05080F]/90 border border-[#FDCC0D]/60 text-[10.5px] font-mono-telemetry text-[#FDCC0D] shadow-md pointer-events-none whitespace-nowrap">
            Clic: {hoveredGalaxyTitle}
          </div>
        )}

        {/* Discreet Bottom-Right Controls Tag during Dragon Flight */}
        {navMode === 'DRAGON_FLIGHT' && (
          <div
            className="hidden sm:block fixed bottom-3 right-3 z-10 px-2.5 py-1 rounded-lg bg-[#05080F]/88 border border-[#32527B]/50 text-[10px] font-mono-telemetry text-slate-300 shadow-md whitespace-nowrap"
            style={{ pointerEvents: 'none' }}
          >
            W/S: Avanzar/Atrás · A/D: Rotar · Mouse: Subir/Bajar · Clic: Vórtice
          </div>
        )}

        {/* On-Click Active Vortex Inspection Card (opened only when clicking a 3D vortex) */}
        {isCardOpen && selectedGalaxy && (
          <div className="mt-auto p-3 sm:p-5 flex items-end justify-start pointer-events-none">
            <div
              style={{
                clipPath:
                  'polygon(0 0, calc(100% - 14px) 0, 100% 14px, 100% 100%, 14px 100%, 0 calc(100% - 14px))'
              }}
              className="pointer-events-auto max-w-sm w-full p-4 bg-[#05080F]/95 border border-[#00FFFF]/50 shadow-2xl space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] font-mono-telemetry uppercase tracking-wider font-bold truncate" style={{ color: selectedGalaxy.galaxyColor }}>
                    {selectedGalaxy.genre} · {selectedGalaxy.platform}
                  </div>
                  <h2 className="text-lg font-heading font-black text-white truncate">
                    {selectedGalaxy.title}
                  </h2>
                </div>

                <button
                  type="button"
                  aria-label="Cerrar tarjeta de juego"
                  onClick={() => setIsCardOpen(false)}
                  className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                {selectedGalaxy.tagline}
              </p>

              <div className="flex items-center gap-1.5 text-[10.5px] font-mono-telemetry text-cyan-300">
                <Box className="w-3 h-3 shrink-0" />
                <span className="truncate">{selectedGalaxy.customModelFileName}</span>
              </div>

              <a
                href={selectedGalaxy.gameUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => soundEngine.playClickSound()}
                className="w-full py-2 px-3 rounded-lg bg-gradient-to-r from-[#FDCC0D] to-amber-500 hover:brightness-110 text-black font-heading font-black text-xs flex items-center justify-center gap-1.5 transition-transform active:scale-95 shadow-md"
              >
                <Play className="w-3.5 h-3.5 fill-black" />
                <span>Jugar</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        )}
      </div>

      {/* Tactical Locked-Content Notification (App Mode with < 50 rings) */}
      <SGXLockedNoticeHUD
        isAdmin={isOwner}
        totalRings={totalRings}
        requiredFullRings={50}
        onRetryRoute={onGoToFlight}
      />

      {/* Virtual Touch Flight Controls for Galaxy Nexus Dragon Flight */}
      {navMode === 'DRAGON_FLIGHT' && !isCardOpen && (
        <TouchFlightControls
          inputRef={virtualInputRef}
          mode="nexus"
          bottomOffsetClass="bottom-4"
        />
      )}

      {/* Non-blocking Toast Feedback */}
      {toastMsg && (
        <div
          role={toastMsg.kind === 'error' ? 'alert' : 'status'}
          className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 pointer-events-none px-4 py-2.5 rounded-xl border text-xs font-mono-telemetry shadow-2xl flex items-center gap-2 max-w-[calc(100vw-2rem)] ${
            toastMsg.kind === 'error'
              ? 'bg-[#1a070b]/95 border-rose-500/80 text-rose-200'
              : 'bg-[#0a121e]/95 border-[#32527B] text-slate-200'
          }`}
        >
          {toastMsg.kind === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <Sparkles className="w-4 h-4 text-[#FDCC0D] shrink-0" />
          )}
          <span>{toastMsg.text}</span>
        </div>
      )}
    </div>
  );
};
