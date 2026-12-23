/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * SGX 3D Showcase Planet (SGX.Showcase)
 * Monumental explorable planet in Three.js with:
 * - PBR Lighting via RoomEnvironment + PMREMGenerator + Soft Directional/Hemisphere fills
 * - Scaled planetary horizon with geodesic tech grid, beacons & pedestals
 * - First-Person Planetary Navigation aligned to radial gravity with collisions
 * - Box3-framed Inspection Camera with smooth interpolation and S / Mouse Wheel exit
 * - Seamless toggle between Dragon Exploration and Orbital Camera
 * - 6 Showcase Pillar Models loaded directly from Cloudflare R2 with DRACO & CORS anonymous
 */

import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createThreeStage } from '../services/three-stage';
import { createStarfieldFromGlb } from '../services/space-glb-cache';
import { soundEngine } from '../services/sound-effects';
import { storageManager } from '../services/storage-manager';
import { createConfiguredGlbLoader } from '../services/dragon-model-store';
import {
  CLOUDFLARE_SHOWCASE_MODELS,
  CloudflareShowcaseModelSpec
} from '../config/cloudflare-assets';
import { RingBurstPool } from '../services/ring-burst-pool';
import {
  checkRingCollisions,
  ringProgression,
  SHOWCASE_PLANET_RINGS,
  useRingProgression
} from '../services/ring-progression';
import { createCosmicDragon, DragonInstance } from './CosmicDragonModel';
import { SGXLockedNoticeHUD } from './SGXLockedNoticeHUD';
import { WebGLContextLostOverlay } from './WebGLContextLostOverlay';
import { OwnerAuthModal } from './OwnerAuthModal';
import {
  createEmptyVirtualFlightInput,
  TouchFlightControls
} from './TouchFlightControls';
import {
  Sparkles,
  ArrowLeft,
  Lock,
  Unlock,
  Globe
} from 'lucide-react';

interface ShowcaseGalleryViewProps {
  onBackToSpace: () => void;
  onGoToFlight: () => void;
  collectedRings?: number;
}

type CameraMode = 'dragon' | 'inspect' | 'orbital';

export const ShowcaseGalleryView: React.FC<ShowcaseGalleryViewProps> = ({
  onBackToSpace,
  onGoToFlight
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const [activePedestalModel, setActivePedestalModel] =
    useState<CloudflareShowcaseModelSpec | null>(null);

  // Camera & Navigation UI States
  const [cameraMode, setCameraMode] = useState<CameraMode>('dragon');
  const [contextLost, setContextLost] = useState<boolean>(false);

  // Imperative bridge refs between React HUD buttons and Three.js animation loop
  const setModeBridgeRef = useRef<((mode: CameraMode, pedestalId?: string) => void) | null>(null);
  const modalsOpenRef = useRef<boolean>(false);
  const virtualInputRef = useRef(createEmptyVirtualFlightInput());

  // Owner Admin Preview State (unlocks all pedestals for inspection)
  const [isOwner, setIsOwner] = useState<boolean>(() => storageManager.isOwnerAuthenticated());
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);

  // Feedback notifications
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3500);
  }, []);
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    modalsOpenRef.current = isAuthModalOpen;
  }, [isAuthModalOpen]);

  // Global Milestone Progress (20 / 40 / 50 rings)
  const { totalRings, unlockedMilestones } = useRingProgression();
  const isM20 = isOwner || unlockedMilestones.includes(20) || totalRings >= 20;
  const isM40 = isOwner || unlockedMilestones.includes(40) || totalRings >= 40;
  const isM50 = isOwner || unlockedMilestones.includes(50) || totalRings >= 50;

  // Permanent Milestone Unlock Logic for the 6 Cloudflare Showcase models:
  // - Admin Mode (isOwner): all 6 models
  // - App Mode (!isOwner):
  //   < 20 rings -> 0 models
  //   20+ rings -> 1st model
  //   40+ rings -> 4 models
  //   50+ rings -> all 6 models
  const visibleModels = useMemo<CloudflareShowcaseModelSpec[]>(() => {
    if (isOwner) return CLOUDFLARE_SHOWCASE_MODELS;
    if (!isM20) return [];
    if (!isM40) return CLOUDFLARE_SHOWCASE_MODELS.slice(0, 1);
    if (!isM50) return CLOUDFLARE_SHOWCASE_MODELS.slice(0, 4);
    return CLOUDFLARE_SHOWCASE_MODELS;
  }, [isOwner, isM20, isM40, isM50]);

  useEffect(() => {
    if (activePedestalModel && !visibleModels.some((m) => m.id === activePedestalModel.id)) {
      setActivePedestalModel(null);
    }
  }, [visibleModels, activePedestalModel]);

  // -------------------------------------------------------------
  // THREE.JS MONUMENTAL PLANET & FIRST-PERSON / INSPECT / ORBITAL SCENE
  // -------------------------------------------------------------
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let isDisposed = false;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x02050f, 0.0022);

    const camera = new THREE.PerspectiveCamera(
      68,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      2200
    );

    const { renderer, dispose: disposeStage } = createThreeStage(container, scene, camera, {
      exposure: 1.25,
      onContextLost: () => setContextLost(true),
      onContextRestored: () => setContextLost(false)
    });

    const sunLight = new THREE.DirectionalLight(0xfff8eb, 2.0);
    sunLight.position.set(140, 180, 120);
    scene.add(sunLight);

    const rimFillLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
    rimFillLight.position.set(-140, -60, -130);
    scene.add(rimFillLight);

    const hemiLight = new THREE.HemisphereLight(0x7dd3fc, 0x0b1528, 0.75);
    scene.add(hemiLight);

    // Deep Space Starfield (Star.glb InstancedMesh)
    const starCount = 3600;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 240 + Math.random() * 680;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      starPos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th);
      starPos[i * 3 + 2] = r * Math.cos(ph);
    }
    const starField = createStarfieldFromGlb({
      scene,
      positions: starPos,
      baseScale: 1.9,
      tintHex: 0x7dd3fc,
      opacity: 0.9,
      fog: false
    });

    // -------------------------------------------------------------
    // 2. MONUMENTAL PLANET (3x Scale: radius = 78)
    // -------------------------------------------------------------
    const planetRadius = 78;
    const planetGroup = new THREE.Group();
    scene.add(planetGroup);

    const planetGeo = new THREE.SphereGeometry(planetRadius, 96, 96);
    const planetMat = new THREE.MeshStandardMaterial({
      color: 0x111f36,
      roughness: 0.68,
      metalness: 0.32
    });
    const planetMesh = new THREE.Mesh(planetGeo, planetMat);
    planetGroup.add(planetMesh);

    // Geodesic surface wireframe for motion cues & monumental horizon perspective
    const gridGeo = new THREE.IcosahedronGeometry(planetRadius + 0.08, 5);
    const gridMat = new THREE.MeshBasicMaterial({
      color: 0x00ffff,
      wireframe: true,
      transparent: true,
      opacity: 0.1
    });
    const gridMesh = new THREE.Mesh(gridGeo, gridMat);
    planetGroup.add(gridMesh);

    // Equatorial gold guide ring embedded flush on terrain
    const equatorGeo = new THREE.TorusGeometry(planetRadius + 0.14, 0.12, 8, 128);
    const equatorMat = new THREE.MeshBasicMaterial({
      color: 0xfdcc0d,
      transparent: true,
      opacity: 0.35
    });
    const equatorMesh = new THREE.Mesh(equatorGeo, equatorMat);
    equatorMesh.rotation.x = Math.PI / 2;
    planetGroup.add(equatorMesh);

    // Atmospheric Glow Rim
    const atmoGeo = new THREE.SphereGeometry(planetRadius + 3.2, 48, 48);
    const atmoMat = new THREE.MeshBasicMaterial({
      color: 0x00ffff,
      transparent: true,
      opacity: 0.1,
      side: THREE.BackSide
    });
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    planetGroup.add(atmoMesh);

    // Planetary Orbital Halo Ring
    const ringGeo = new THREE.RingGeometry(planetRadius + 20, planetRadius + 28, 96);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfdcc0d,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.2
    });
    const planetRing = new THREE.Mesh(ringGeo, ringMat);
    planetRing.rotation.x = Math.PI / 2.45;
    planetGroup.add(planetRing);

    // -------------------------------------------------------------
    // 3. PEDESTALS, CLOUDFLARE DRACO GLB LOADER & COLLIDERS
    // -------------------------------------------------------------
    interface PedestalInstance {
      modelData: CloudflareShowcaseModelSpec;
      position: THREE.Vector3;
      normal: THREE.Vector3;
      group: THREE.Group;
      auraMesh: THREE.Mesh;
      hitboxMesh: THREE.Mesh;
      modelMeshGroup: THREE.Group;
      collisionRadius: number;
      modelRadius: number;
      mixer: THREE.AnimationMixer | null;
    }

    interface SurfaceCollider {
      position: THREE.Vector3;
      radius: number;
    }

    const pedestals: PedestalInstance[] = [];
    const surfaceColliders: SurfaceCollider[] = [];
    const mixers: THREE.AnimationMixer[] = [];

    // Chapter 2.4 SGX Grimoire: Deep disposal of geometries, materials & textures
    const disposeObjectResources = (root: THREE.Object3D) => {
      root.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.geometry) {
          mesh.geometry.dispose();
        }
        if (mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((mat) => {
            Object.values(mat).forEach((val) => {
              if (val && typeof val === 'object' && 'isTexture' in val && (val as THREE.Texture).isTexture) {
                (val as THREE.Texture).dispose();
              }
            });
            mat.dispose();
          });
        }
      });
    };

    const { gltfLoader, dracoLoader } = createConfiguredGlbLoader();

    const createLoadingPlaceholder = (targetGroup: THREE.Group) => {
      const geo = new THREE.OctahedronGeometry(1.4, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x00ffff,
        wireframe: true,
        emissive: 0x005577,
        emissiveIntensity: 0.65
      });
      targetGroup.add(new THREE.Mesh(geo, mat));
    };

    const buildModelMesh = (ped: PedestalInstance) => {
      const m = ped.modelData;
      const targetGroup = ped.modelMeshGroup;
      disposeObjectResources(targetGroup);
      while (targetGroup.children.length > 0) {
        targetGroup.remove(targetGroup.children[0]);
      }

      const updateBoundsAfterLoad = () => {
        targetGroup.updateWorldMatrix(true, true);
        const box = new THREE.Box3().setFromObject(targetGroup);
        if (!box.isEmpty()) {
          const size = box.getSize(new THREE.Vector3());
          const horizRadius = Math.max(size.x, size.z) * 0.5;
          ped.modelRadius = Math.max(1.8, Math.max(size.x, size.y, size.z) * 0.5);
          ped.collisionRadius = Math.max(3.6, Math.min(7.5, horizRadius + 1.8));
          const colliderEntry = surfaceColliders.find((c) => c.position === ped.position);
          if (colliderEntry) colliderEntry.radius = ped.collisionRadius;
        }
      };

      // Holographic wireframe while Cloudflare GLB streams
      createLoadingPlaceholder(targetGroup);

      gltfLoader.load(
        m.glbUrl,
        (gltf) => {
          if (isDisposed || !ped.group.parent) {
            disposeObjectResources(gltf.scene);
            return;
          }

          disposeObjectResources(targetGroup);
          while (targetGroup.children.length > 0) {
            targetGroup.remove(targetGroup.children[0]);
          }

          const loadedScene = gltf.scene;
          loadedScene.traverse((child) => {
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
                  mat.envMapIntensity = Math.max(mat.envMapIntensity ?? 1, 1.3);
                  mat.needsUpdate = true;
                }
              });
            }
          });

          // Normalize oversized/tiny GLBs softly while respecting preset scale
          const rawBox = new THREE.Box3().setFromObject(loadedScene);
          const rawSize = rawBox.getSize(new THREE.Vector3());
          const maxAxis = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.001);
          const autoNorm = maxAxis > 8 || maxAxis < 0.8 ? 3.5 / maxAxis : 1.0;
          const finalScale = autoNorm * (m.scale || 1.0);
          loadedScene.scale.setScalar(finalScale);

          // Re-center horizontally and rest above pedestal surface
          loadedScene.updateMatrixWorld(true);
          const scaledBox = new THREE.Box3().setFromObject(loadedScene);
          const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
          loadedScene.position.sub(scaledCenter);

          targetGroup.add(loadedScene);

          if (gltf.animations && gltf.animations.length > 0) {
            const mixer = new THREE.AnimationMixer(loadedScene);
            mixer.clipAction(gltf.animations[0]).play();
            ped.mixer = mixer;
            mixers.push(mixer);
          }
          updateBoundsAfterLoad();
        },
        undefined,
        () => {
          if (isDisposed) return;
          updateBoundsAfterLoad();
          showToastRef.current(`No se pudo cargar «${m.glbFileName}». Mostrando malla de respaldo.`);
        }
      );
    };

    const currentModels = visibleModels;
    const worldUp = new THREE.Vector3(0, 1, 0);

    currentModels.forEach((modelItem, idx) => {
      const angle = (idx / Math.max(currentModels.length, 1)) * Math.PI * 2;
      const lat = idx % 2 === 0 ? 0.14 : -0.14;

      const x = planetRadius * Math.cos(angle) * Math.cos(lat);
      const y = planetRadius * Math.sin(lat);
      const z = planetRadius * Math.sin(angle) * Math.cos(lat);

      const surfaceNormal = new THREE.Vector3(x, y, z).normalize();
      const pedPos = surfaceNormal.clone().multiplyScalar(planetRadius);

      const pedGroup = new THREE.Group();
      pedGroup.position.copy(pedPos);
      pedGroup.quaternion.setFromUnitVectors(worldUp, surfaceNormal);

      // Scaled Cylindrical Pedestal Stand
      const standGeo = new THREE.CylinderGeometry(2.1, 3.0, 1.5, 24);
      const standMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        metalness: 0.82,
        roughness: 0.28
      });
      const stand = new THREE.Mesh(standGeo, standMat);
      stand.position.y = 0.7;
      pedGroup.add(stand);

      // Glowing Aura Ring
      const auraGeo = new THREE.RingGeometry(2.4, 3.5, 36);
      const auraMat = new THREE.MeshBasicMaterial({
        color: 0x00ffff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.4
      });
      const auraMesh = new THREE.Mesh(auraGeo, auraMat);
      auraMesh.rotation.x = Math.PI / 2;
      auraMesh.position.y = 1.48;
      pedGroup.add(auraMesh);

      // Beacon vertical light column (visible over wide horizon)
      const beamGeo = new THREE.CylinderGeometry(0.06, 0.06, 13, 8);
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0x00ffff,
        transparent: true,
        opacity: 0.28
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.y = 7.2;
      pedGroup.add(beam);

      // Invisible Raycaster Hitbox for click-to-inspect
      const hitboxGeo = new THREE.CylinderGeometry(3.4, 3.4, 7.0, 12);
      const hitboxMat = new THREE.MeshBasicMaterial({ visible: false });
      const hitboxMesh = new THREE.Mesh(hitboxGeo, hitboxMat);
      hitboxMesh.position.y = 3.5;
      hitboxMesh.userData.pedestalId = modelItem.id;
      pedGroup.add(hitboxMesh);

      // Model Holder
      const modelMeshGroup = new THREE.Group();
      modelMeshGroup.position.y = 3.8;
      pedGroup.add(modelMeshGroup);

      planetGroup.add(pedGroup);

      const pedInstance: PedestalInstance = {
        modelData: modelItem,
        position: pedPos,
        normal: surfaceNormal,
        group: pedGroup,
        auraMesh,
        hitboxMesh,
        modelMeshGroup,
        collisionRadius: 3.6,
        modelRadius: 2.2,
        mixer: null
      };

      pedestals.push(pedInstance);
      surfaceColliders.push({ position: pedPos, radius: 3.6 });
      buildModelMesh(pedInstance);
    });

    // Decorative monumental crystal monoliths scattered away from pedestals for scale & parallax
    for (let i = 0; i < 18; i++) {
      const mAngle = (i / 18) * Math.PI * 2 + 0.22;
      const mLat = ((i % 5) - 2) * 0.28;
      const mDir = new THREE.Vector3(
        Math.cos(mAngle) * Math.cos(mLat),
        Math.sin(mLat),
        Math.sin(mAngle) * Math.cos(mLat)
      ).normalize();
      const mPos = mDir.clone().multiplyScalar(planetRadius);

      if (pedestals.some((p) => p.position.distanceTo(mPos) < 12)) continue;

      const h = 2.4 + (i % 4) * 1.1;
      const rockGeo = new THREE.ConeGeometry(1.1 + (i % 2) * 0.45, h, 5);
      const rockMat = new THREE.MeshStandardMaterial({
        color: 0x1e3a5f,
        metalness: 0.6,
        roughness: 0.45
      });
      const rock = new THREE.Mesh(rockGeo, rockMat);
      rock.position.copy(mPos).addScaledVector(mDir, h * 0.42);
      rock.quaternion.setFromUnitVectors(worldUp, mDir);
      planetGroup.add(rock);

      surfaceColliders.push({ position: mPos, radius: 1.6 });
    }

    // -------------------------------------------------------------
    // 3B. 10 PERSISTENT TRAVERSABLE PLANET RINGS + GUIDE LINES & BEACONS
    // -------------------------------------------------------------
    interface PlanetRingObj {
      id: string;
      group: THREE.Group;
      spinner: THREE.Group;
      surfacePos: THREE.Vector3;
      guideLine: THREE.Line;
      guidePosAttr: THREE.BufferAttribute;
      collected: boolean;
      colorHex: number;
    }

    const burstPool = new RingBurstPool(planetGroup, 4, 18, 4.8, 0.75);
    const planetRings: PlanetRingObj[] = [];
    const planetRingGroups: THREE.Group[] = [];
    const pRingTorusGeo = new THREE.TorusGeometry(2.35, 0.22, 12, 36);
    const pRingHaloGeo = new THREE.TorusGeometry(2.95, 0.06, 8, 28);
    const pRingBeaconGeo = new THREE.CylinderGeometry(0.07, 0.07, 16, 6);

    SHOWCASE_PLANET_RINGS.forEach((ringId, idx) => {
      if (ringProgression.hasCollectedRing(ringId)) return;

      let angle = (idx / SHOWCASE_PLANET_RINGS.length) * Math.PI * 2 + 0.31;
      const lat = idx % 3 === 0 ? 0.42 : idx % 3 === 1 ? -0.42 : 0.05;
      const candidateSurface = new THREE.Vector3();

      for (let attempt = 0; attempt < 12; attempt++) {
        candidateSurface
          .set(
            Math.cos(angle) * Math.cos(lat),
            Math.sin(lat),
            Math.sin(angle) * Math.cos(lat)
          )
          .normalize()
          .multiplyScalar(planetRadius);

        const clearOfPedestals = pedestals.every(
          (p) => p.position.distanceTo(candidateSurface) > 13.5
        );
        const clearOfMonoliths = surfaceColliders.every(
          (c) => c.position.distanceTo(candidateSurface) > 6.5
        );
        if (clearOfPedestals && clearOfMonoliths) break;
        angle += 0.24;
      }

      const normal = candidateSurface.clone().normalize();
      const ringGroup = new THREE.Group();
      ringGroup.position.copy(candidateSurface).addScaledVector(normal, 3.0);
      ringGroup.quaternion.setFromUnitVectors(worldUp, normal);

      const spinner = new THREE.Group();
      const isGold = idx % 2 === 0;
      const colorHex = isGold ? 0xfdcc0d : 0x00ffff;
      const torusMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.9,
        metalness: 0.85,
        roughness: 0.18
      });
      spinner.add(new THREE.Mesh(pRingTorusGeo, torusMat));

      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        wireframe: true,
        transparent: true,
        opacity: 0.45
      });
      spinner.add(new THREE.Mesh(pRingHaloGeo, haloMat));

      ringGroup.add(spinner);

      const beaconMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.38
      });
      const beaconMesh = new THREE.Mesh(pRingBeaconGeo, beaconMat);
      beaconMesh.position.y = 8.5;
      ringGroup.add(beaconMesh);

      planetGroup.add(ringGroup);

      const guidePosArray = new Float32Array(6);
      const guideGeo = new THREE.BufferGeometry();
      const guidePosAttr = new THREE.BufferAttribute(guidePosArray, 3);
      guideGeo.setAttribute('position', guidePosAttr);
      const guideMat = new THREE.LineBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.48,
        depthTest: false
      });
      const guideLine = new THREE.Line(guideGeo, guideMat);
      guideLine.frustumCulled = false;
      guideLine.renderOrder = 6;
      scene.add(guideLine);

      ringGroup.userData = {
        id: ringId,
        collected: false,
        colorHex,
        guideLine
      };

      planetRingGroups.push(ringGroup);
      planetRings.push({
        id: ringId,
        group: ringGroup,
        spinner,
        surfacePos: candidateSurface.clone(),
        guideLine,
        guidePosAttr,
        collected: false,
        colorHex
      });
    });

    // -------------------------------------------------------------
    // 4. COSMIC DRAGON PLANETARY RIG (RADIAL GRAVITY) + ORBITAL
    // -------------------------------------------------------------
    const minDragonAltitude = 2.6;
    const maxDragonAltitude = 36.0;
    let dragonAltitude = 3.2;
    const playerRig = new THREE.Group();
    scene.add(playerRig);

    const dragonMount = new THREE.Group();
    dragonMount.rotation.order = 'YXZ';
    playerRig.add(dragonMount);

    const dragon: DragonInstance = createCosmicDragon();
    dragon.group.scale.setScalar(0.75);
    dragon.group.rotation.y = Math.PI;
    dragonMount.add(dragon.group);

    const spawnPed = pedestals[0];
    const startAngle = -0.19;
    const startLat = 0.08;
    const playerSurfacePos = new THREE.Vector3(
      planetRadius * Math.cos(startAngle) * Math.cos(startLat),
      planetRadius * Math.sin(startLat),
      planetRadius * Math.sin(startAngle) * Math.cos(startLat)
    );
    let prevNormal = playerSurfacePos.clone().normalize();
    playerRig.position.copy(playerSurfacePos).addScaledVector(prevNormal, dragonAltitude);
    playerRig.quaternion.setFromUnitVectors(worldUp, prevNormal);

    let dragonLocalYaw = 0;
    let dragonYawVel = 0;
    let dragonSpeed = 0;
    let dragonBankRoll = 0;
    let dragonPitch = 0;

    if (spawnPed) {
      const toPedWorld = spawnPed.position
        .clone()
        .addScaledVector(spawnPed.normal, 3.0)
        .sub(playerRig.position);
      const invRigQuat = playerRig.quaternion.clone().invert();
      const toPedLocal = toPedWorld.applyQuaternion(invRigQuat);
      dragonLocalYaw = Math.atan2(-toPedLocal.x, -toPedLocal.z);
      dragonMount.rotation.y = dragonLocalYaw;
    }

    const initDummyCam = new THREE.PerspectiveCamera();
    {
      const camBackLocal = new THREE.Vector3(
        Math.sin(dragonLocalYaw) * 14.5,
        4.4,
        Math.cos(dragonLocalYaw) * 14.5
      );
      playerRig.updateMatrixWorld(true);
      camera.position.copy(camBackLocal).applyMatrix4(playerRig.matrixWorld);
      const initLookTarget = new THREE.Vector3(
        -Math.sin(dragonLocalYaw) * 8,
        1.2,
        -Math.cos(dragonLocalYaw) * 8
      ).applyMatrix4(playerRig.matrixWorld);
      initDummyCam.position.copy(camera.position);
      initDummyCam.up.copy(prevNormal);
      initDummyCam.lookAt(initLookTarget);
      camera.quaternion.copy(initDummyCam.quaternion);
    }

    const orbitControls = new OrbitControls(camera, renderer.domElement);
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.06;
    orbitControls.minDistance = planetRadius + 12;
    orbitControls.maxDistance = planetRadius + 240;
    orbitControls.target.set(0, 0, 0);
    orbitControls.enabled = false;

    let activeMode: CameraMode = 'dragon';
    let preInspectMode: 'dragon' | 'orbital' = 'dragon';
    let inspectedPedestal: PedestalInstance | null = null;
    let inspectZoomOffset = 0;
    let inspectOrbitYawOffset = 0;
    let lastDismissedPedestalId: string | null = null;
    let dismissTimestamp = 0;
    let activeReactPedestalId: string | null = null;
    let isTransitioningCamera = false;

    const dummyLookCam = new THREE.PerspectiveCamera();

    const syncModeToReact = (mode: CameraMode, ped: PedestalInstance | null) => {
      activeMode = mode;
      setCameraMode(mode);
      const nextId = ped ? ped.modelData.id : null;
      if (nextId !== activeReactPedestalId) {
        activeReactPedestalId = nextId;
        setActivePedestalModel(ped ? ped.modelData : null);
      }
    };

    const enterInspectionMode = (ped: PedestalInstance) => {
      if (activeMode !== 'inspect') {
        preInspectMode = activeMode === 'orbital' ? 'orbital' : 'dragon';
      }
      inspectedPedestal = ped;
      inspectZoomOffset = 0;
      inspectOrbitYawOffset = 0;
      orbitControls.enabled = false;
      isTransitioningCamera = true;
      syncModeToReact('inspect', ped);
      soundEngine.playClickSound();
    };

    const exitInspectionMode = (targetOverride?: 'dragon' | 'orbital') => {
      const targetMode = targetOverride || preInspectMode;
      if (inspectedPedestal) {
        lastDismissedPedestalId = inspectedPedestal.modelData.id;
        dismissTimestamp = performance.now();
      }
      inspectedPedestal = null;
      isTransitioningCamera = true;
      orbitControls.enabled = false;
      if (targetMode === 'orbital') {
        syncModeToReact('orbital', null);
      } else {
        syncModeToReact('dragon', null);
      }
    };

    const switchPrimaryMode = (targetMode: CameraMode, pedestalId?: string) => {
      if (targetMode === 'inspect' && pedestalId) {
        const ped = pedestals.find((p) => p.modelData.id === pedestalId);
        if (ped) enterInspectionMode(ped);
        return;
      }

      if (activeMode === 'inspect') {
        exitInspectionMode(targetMode === 'orbital' ? 'orbital' : 'dragon');
        return;
      }

      if (targetMode === 'orbital') {
        inspectedPedestal = null;
        isTransitioningCamera = true;
        orbitControls.enabled = false;
        syncModeToReact('orbital', null);
      } else {
        inspectedPedestal = null;
        orbitControls.enabled = false;
        isTransitioningCamera = true;
        syncModeToReact('dragon', null);
      }
    };

    setModeBridgeRef.current = switchPrimaryMode;

    // -------------------------------------------------------------
    // INPUT LISTENERS (Unified W/S/A/D + Mouse Pitch Up/Down + Inspect Orbit + Raycast)
    // -------------------------------------------------------------
    const keys = { w: false, s: false, a: false, d: false, shift: false };
    renderer.domElement.style.touchAction = 'none';

    const clearKeys = () => {
      keys.w = false;
      keys.s = false;
      keys.a = false;
      keys.d = false;
      keys.shift = false;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') keys.w = true;
      if (k === 's' || e.key === 'ArrowDown') {
        keys.s = true;
        if (activeMode === 'inspect') {
          exitInspectionMode();
        }
      }
      if (k === 'a' || e.key === 'ArrowLeft') keys.a = true;
      if (k === 'd' || e.key === 'ArrowRight') keys.d = true;
      if (e.key === 'Shift') keys.shift = true;
      if (k === 'c' && !modalsOpenRef.current) {
        if (activeMode === 'inspect') {
          exitInspectionMode(preInspectMode === 'orbital' ? 'dragon' : 'orbital');
        } else {
          switchPrimaryMode(activeMode === 'dragon' ? 'orbital' : 'dragon');
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'w' || e.key === 'ArrowUp') keys.w = false;
      if (k === 's' || e.key === 'ArrowDown') keys.s = false;
      if (k === 'a' || e.key === 'ArrowLeft') keys.a = false;
      if (k === 'd' || e.key === 'ArrowRight') keys.d = false;
      if (e.key === 'Shift') keys.shift = false;
    };

    let isMouseDragging = false;
    let activeDragPointerId: number | null = null;
    let dragDistance = 0;
    let lastMouseX = 0;
    let lastMouseY = 0;
    let mouseNormY = 0;
    let lastTouchTime = 0;
    let pendingTouchYaw = 0;
    let touchTargetPitch = 0;
    let hasTouchPitch = false;

    const handlePointerDown = (e: PointerEvent) => {
      if (modalsOpenRef.current) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (activeDragPointerId !== null) return;
      activeDragPointerId = e.pointerId;
      isMouseDragging = true;
      dragDistance = 0;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      if (e.pointerType !== 'mouse') {
        lastTouchTime = performance.now();
        mouseNormY = 0;
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && activeMode === 'dragon') {
        if (performance.now() - lastTouchTime >= 800) {
          hasTouchPitch = false;
          const rect = container.getBoundingClientRect();
          mouseNormY = -(((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1);
        }
      }

      if (!isMouseDragging || activeMode === 'orbital' || e.pointerId !== activeDragPointerId) return;
      const dx = e.clientX - lastMouseX;
      const dy = e.clientY - lastMouseY;
      dragDistance += Math.abs(dx) + Math.abs(dy);
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;

      if (activeMode === 'dragon') {
        if (e.pointerType !== 'mouse') {
          lastTouchTime = performance.now();
          pendingTouchYaw -= dx * 0.0055;
          touchTargetPitch = THREE.MathUtils.clamp(touchTargetPitch - dy * 0.0045, -0.78, 0.78);
          hasTouchPitch = true;
        }
      } else if (activeMode === 'inspect') {
        inspectOrbitYawOffset -= dx * 0.006;
      }
    };

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    const handlePointerUp = (e: PointerEvent) => {
      if (!isMouseDragging || e.pointerId !== activeDragPointerId) return;
      activeDragPointerId = null;
      isMouseDragging = false;
      if (e.pointerType !== 'mouse') lastTouchTime = performance.now();
      if (e.type === 'pointercancel' || modalsOpenRef.current) return;
      const tapThreshold = e.pointerType === 'touch' ? 12 : 6;
      if (dragDistance > tapThreshold) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hitboxes = pedestals.map((p) => p.hitboxMesh);
      const hits = raycaster.intersectObjects(hitboxes, false);

      if (hits.length > 0 && hits[0].distance < 180) {
        const pedId = hits[0].object.userData.pedestalId as string;
        const ped = pedestals.find((p) => p.modelData.id === pedId);
        if (ped) {
          enterInspectionMode(ped);
        }
      }
    };

    const handleWheel = (e: WheelEvent) => {
      if (modalsOpenRef.current) return;
      if (activeMode === 'inspect') {
        e.preventDefault();
        inspectZoomOffset += e.deltaY * 0.015;
        if (inspectZoomOffset > 5.5) {
          exitInspectionMode();
        } else {
          inspectZoomOffset = Math.max(-2.5, inspectZoomOffset);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', clearKeys);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    renderer.domElement.addEventListener('wheel', handleWheel, { passive: false });

    // -------------------------------------------------------------
    // 5. ANIMATION & PHYSICS / CAMERA INTERPOLATION LOOP
    // -------------------------------------------------------------
    let animationFrameId = 0;
    const timer = new THREE.Timer();
    timer.connect(document);

    const localForward = new THREE.Vector3();
    const localMove = new THREE.Vector3();
    const worldMoveDir = new THREE.Vector3();
    const newNormal = new THREE.Vector3();
    const deltaRot = new THREE.Quaternion();
    const targetCamPos = new THREE.Vector3();
    const camLookTarget = new THREE.Vector3();
    const boxScratch = new THREE.Box3();
    const sizeScratch = new THREE.Vector3();
    const centerScratch = new THREE.Vector3();
    const approachDir = new THREE.Vector3();
    const tangentNorth = new THREE.Vector3();
    const tangentEast = new THREE.Vector3();
    const inspectLookTarget = new THREE.Vector3();
    const desiredOrbitPos = new THREE.Vector3();
    const orbitOffsetY = new THREE.Vector3();

    const orbitalOverviewPos = new THREE.Vector3(0, planetRadius * 0.55, planetRadius * 2.25);

    const animate = (timestamp?: number) => {
      animationFrameId = requestAnimationFrame(animate);
      timer.update(timestamp);
      const delta = Math.min(Math.max(timer.getDelta(), 0), 0.1);
      const time = timer.getElapsed();

      starField.group.rotation.y += 0.011 * delta;
      planetRing.rotation.z += 0.036 * delta;

      for (let i = 0; i < mixers.length; i++) {
        mixers[i].update(delta);
      }

      for (let i = 0; i < pedestals.length; i++) {
        pedestals[i].modelMeshGroup.rotation.y += 0.55 * delta;
      }

      const vInput = virtualInputRef.current;
      if (activeMode === 'dragon') {
        const turnRate = 2.05;
        let targetYawVel = 0;
        if (keys.a || vInput.a) targetYawVel += turnRate;
        if (keys.d || vInput.d) targetYawVel -= turnRate;
        dragonYawVel = THREE.MathUtils.damp(dragonYawVel, targetYawVel, 8.5, delta);
        dragonLocalYaw += dragonYawVel * delta;

        if (Math.abs(pendingTouchYaw) > 0.0001) {
          const yawStep = pendingTouchYaw * (1 - Math.exp(-15 * delta));
          dragonLocalYaw += yawStep;
          pendingTouchYaw -= yawStep;
        }

        const touchVertInput = (vInput.up ? 1 : 0) - (vInput.down ? 1 : 0);
        const effectivePitch =
          touchVertInput !== 0
            ? touchVertInput * 0.55
            : hasTouchPitch
            ? touchTargetPitch
            : THREE.MathUtils.clamp(mouseNormY * 0.72, -0.78, 0.78);
        dragonPitch = THREE.MathUtils.damp(dragonPitch, effectivePitch, 7.2, delta);

        const isTurbo = keys.shift || vInput.boost;
        const maxFlySpeed = isTurbo ? 34 : 22;
        let targetSpeed = 0;
        if (keys.w || vInput.w) targetSpeed = maxFlySpeed;
        else if (keys.s || vInput.s) targetSpeed = -maxFlySpeed * 0.55;
        dragonSpeed = THREE.MathUtils.damp(dragonSpeed, targetSpeed, 4.8, delta);

        const cosPitch = Math.cos(dragonPitch);
        const sinPitch = Math.sin(dragonPitch);
        localForward.set(-Math.sin(dragonLocalYaw), 0, -Math.cos(dragonLocalYaw)).normalize();
        const tangentialSpeed = dragonSpeed * cosPitch;
        if (Math.abs(tangentialSpeed) > 0.05) {
          localMove.copy(localForward).multiplyScalar(tangentialSpeed * delta);
          worldMoveDir.copy(localMove).applyQuaternion(playerRig.quaternion);
          playerSurfacePos.add(worldMoveDir);
          playerSurfacePos.normalize().multiplyScalar(planetRadius);

          if (dragonAltitude < 8.5) {
            const dragonBodyRadius = 1.6;
            for (let i = 0; i < surfaceColliders.length; i++) {
              const col = surfaceColliders[i];
              const minSep = col.radius + dragonBodyRadius;
              const diffX = playerSurfacePos.x - col.position.x;
              const diffY = playerSurfacePos.y - col.position.y;
              const diffZ = playerSurfacePos.z - col.position.z;
              const distSq = diffX * diffX + diffY * diffY + diffZ * diffZ;
              if (distSq < minSep * minSep && distSq > 1e-6) {
                const dist = Math.sqrt(distSq);
                const inv = minSep / dist;
                playerSurfacePos.set(
                  col.position.x + diffX * inv,
                  col.position.y + diffY * inv,
                  col.position.z + diffZ * inv
                );
                playerSurfacePos.normalize().multiplyScalar(planetRadius);
              }
            }
          }
        }

        // Radial altitude change along dragon's 3D pitch + mobile climb/dive buttons
        const radialStep = (dragonSpeed * sinPitch + touchVertInput * 16) * delta;
        dragonAltitude = THREE.MathUtils.clamp(
          dragonAltitude + radialStep,
          minDragonAltitude,
          maxDragonAltitude
        );

        newNormal.copy(playerSurfacePos).normalize();
        deltaRot.setFromUnitVectors(prevNormal, newNormal);
        playerRig.quaternion.premultiply(deltaRot).normalize();
        const hoverBob = Math.sin(time * 2.2) * 0.22;
        playerRig.position.copy(playerSurfacePos).addScaledVector(newNormal, dragonAltitude + hoverBob);
        prevNormal.copy(newNormal);

        dragonBankRoll = THREE.MathUtils.damp(dragonBankRoll, dragonYawVel * 0.18, 8.5, delta);
        // dragonMount faces -Z locally (dragon.group has rotation.y = Math.PI), so +dragonPitch lifts nose up
        dragonMount.rotation.set(dragonPitch, dragonLocalYaw, dragonBankRoll, 'YXZ');
      } else {
        newNormal.copy(prevNormal);
      }

      dragon.setVisible(activeMode === 'dragon');
      if (activeMode === 'dragon') {
        const speedRatio = Math.abs(dragonSpeed) / 21;
        dragon.updateAnimation(time, false, keys.shift || vInput.boost || Math.abs(dragonSpeed) > 16, delta, {
          speedRatio,
          turnRate: dragonYawVel,
          isGliding: speedRatio < 0.08 && !keys.w && !vInput.w
        });
      }

      const showGuideLines = activeMode !== 'inspect';
      const lineStartY = playerRig.position.y;
      const lineStartX = playerRig.position.x;
      const lineStartZ = playerRig.position.z;

      if (activeMode === 'dragon') {
        checkRingCollisions(playerRig.position, planetRingGroups, 25.0, (ringId, pos) => {
          const matched = planetRings.find((r) => r.id === ringId);
          if (matched) {
            matched.collected = true;
            matched.guideLine.visible = false;
          }
          burstPool.trigger(pos, matched?.colorHex ?? 0xfdcc0d);
          const res = ringProgression.collectRing(ringId);
          soundEngine.playRingCollectSound(res.added ? 4 : 1);
        });
      }

      for (let i = 0; i < planetRings.length; i++) {
        const pr = planetRings[i];
        if (!pr.group.visible || pr.group.userData.collected) continue;

        pr.spinner.rotation.y += 1.5 * delta;
        pr.guideLine.visible = showGuideLines;
        if (showGuideLines) {
          pr.guidePosAttr.setXYZ(0, lineStartX, lineStartY, lineStartZ);
          pr.guidePosAttr.setXYZ(1, pr.group.position.x, pr.group.position.y, pr.group.position.z);
          pr.guidePosAttr.needsUpdate = true;
        }
      }

      burstPool.update(delta);

      let nearestPedestal: PedestalInstance | null = null;
      let minDist = Infinity;
      const now = performance.now();

      for (let i = 0; i < pedestals.length; i++) {
        const p = pedestals[i];
        const dist = playerSurfacePos.distanceTo(p.position);
        const isHighlighted =
          (inspectedPedestal && inspectedPedestal === p) || dist < 11.0;

        (p.auraMesh.material as THREE.MeshBasicMaterial).color.setHex(
          isHighlighted ? 0xfdcc0d : 0x00ffff
        );
        (p.auraMesh.material as THREE.MeshBasicMaterial).opacity = isHighlighted ? 0.9 : 0.38;

        if (dist < minDist) {
          minDist = dist;
          nearestPedestal = p;
        }
      }

      if (lastDismissedPedestalId) {
        const dismissedPed = pedestals.find((p) => p.modelData.id === lastDismissedPedestalId);
        if (!dismissedPed || playerSurfacePos.distanceTo(dismissedPed.position) > 12.5) {
          lastDismissedPedestalId = null;
        }
      }

      if (
        activeMode === 'dragon' &&
        nearestPedestal &&
        minDist < 9.0 &&
        dragonAltitude < 10.0 &&
        (nearestPedestal as PedestalInstance).modelData.id !== lastDismissedPedestalId &&
        now - dismissTimestamp > 1400 &&
        !modalsOpenRef.current
      ) {
        enterInspectionMode(nearestPedestal as PedestalInstance);
      }

      if (activeMode === 'dragon') {
        playerRig.updateMatrixWorld(true);
        const cosPitch = Math.cos(dragonPitch);
        const sinPitch = Math.sin(dragonPitch);
        const fwdLocalX = -Math.sin(dragonLocalYaw) * cosPitch;
        const fwdLocalY = sinPitch;
        const fwdLocalZ = -Math.cos(dragonLocalYaw) * cosPitch;
        const chaseDist = 14.5;

        targetCamPos.set(
          -fwdLocalX * chaseDist,
          -fwdLocalY * chaseDist + 4.4,
          -fwdLocalZ * chaseDist
        ).applyMatrix4(playerRig.matrixWorld);

        if (targetCamPos.length() < planetRadius + 2.2) {
          targetCamPos.normalize().multiplyScalar(planetRadius + 2.2);
        }

        camLookTarget.set(
          fwdLocalX * 8,
          fwdLocalY * 8 + 1.2,
          fwdLocalZ * 8
        ).applyMatrix4(playerRig.matrixWorld);

        dummyLookCam.position.copy(targetCamPos);
        dummyLookCam.up.copy(newNormal);
        dummyLookCam.lookAt(camLookTarget);

        const dampAlpha = isTransitioningCamera
          ? 1 - Math.exp(-7.5 * delta)
          : 1 - Math.exp(-10.5 * delta);
        camera.position.lerp(targetCamPos, dampAlpha);
        camera.quaternion.slerp(dummyLookCam.quaternion, dampAlpha);
        if (isTransitioningCamera && camera.position.distanceTo(targetCamPos) < 0.2) {
          isTransitioningCamera = false;
        }
      } else if (activeMode === 'inspect' && inspectedPedestal) {
        inspectedPedestal.modelMeshGroup.updateWorldMatrix(true, true);
        boxScratch.setFromObject(inspectedPedestal.modelMeshGroup);

        if (boxScratch.isEmpty()) {
          centerScratch
            .copy(inspectedPedestal.position)
            .addScaledVector(inspectedPedestal.normal, 3.6);
          sizeScratch.set(3, 3, 3);
        } else {
          boxScratch.getCenter(centerScratch);
          boxScratch.getSize(sizeScratch);
        }

        const maxDim = Math.max(sizeScratch.x, sizeScratch.y, sizeScratch.z, 2.4);
        const fovRad = THREE.MathUtils.degToRad(camera.fov);
        const fitDist = (maxDim / (2 * Math.tan(fovRad / 2))) * 1.85;
        const optimalDist = THREE.MathUtils.clamp(
          fitDist + inspectZoomOffset,
          maxDim * 1.1 + 2.8,
          28
        );

        approachDir.copy(playerSurfacePos).sub(inspectedPedestal.position);
        approachDir.addScaledVector(
          inspectedPedestal.normal,
          -approachDir.dot(inspectedPedestal.normal)
        );
        if (approachDir.lengthSq() < 0.05) {
          tangentNorth
            .set(0, 1, 0)
            .cross(inspectedPedestal.normal);
          if (tangentNorth.lengthSq() < 0.01) tangentNorth.set(1, 0, 0);
          tangentNorth.normalize();
          approachDir.copy(tangentNorth);
        } else {
          approachDir.normalize();
        }

        if (Math.abs(inspectOrbitYawOffset) > 0.001) {
          approachDir.applyAxisAngle(inspectedPedestal.normal, inspectOrbitYawOffset).normalize();
        }

        tangentEast.crossVectors(inspectedPedestal.normal, approachDir).normalize();

        targetCamPos
          .copy(centerScratch)
          .addScaledVector(approachDir, optimalDist)
          .addScaledVector(inspectedPedestal.normal, maxDim * 0.16 + 0.5);

        if (targetCamPos.length() < planetRadius + 1.8) {
          targetCamPos.normalize().multiplyScalar(planetRadius + 1.8);
        }

        inspectLookTarget.copy(centerScratch).addScaledVector(tangentEast, -maxDim * 0.25);

        dummyLookCam.position.copy(targetCamPos);
        dummyLookCam.up.copy(inspectedPedestal.normal);
        dummyLookCam.lookAt(inspectLookTarget);

        const dampAlpha = 1 - Math.exp(-6.5 * delta);
        camera.position.lerp(targetCamPos, dampAlpha);
        camera.quaternion.slerp(dummyLookCam.quaternion, dampAlpha);
      } else if (activeMode === 'orbital') {
        if (isTransitioningCamera) {
          orbitOffsetY.set(0, planetRadius * 0.45, 0);
          desiredOrbitPos
            .copy(playerSurfacePos)
            .normalize()
            .multiplyScalar(planetRadius * 2.15)
            .add(orbitOffsetY);
          if (desiredOrbitPos.length() < planetRadius + 30) {
            desiredOrbitPos.copy(orbitalOverviewPos);
          }

          dummyLookCam.position.copy(desiredOrbitPos);
          dummyLookCam.up.set(0, 1, 0);
          dummyLookCam.lookAt(0, 0, 0);

          const dampAlpha = 1 - Math.exp(-5.0 * delta);
          camera.position.lerp(desiredOrbitPos, dampAlpha);
          camera.quaternion.slerp(dummyLookCam.quaternion, dampAlpha);

          if (camera.position.distanceTo(desiredOrbitPos) < 1.2) {
            isTransitioningCamera = false;
            camera.up.set(0, 1, 0);
            orbitControls.target.set(0, 0, 0);
            orbitControls.enabled = true;
            orbitControls.update();
          }
        } else {
          orbitControls.update();
        }
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      isDisposed = true;
      cancelAnimationFrame(animationFrameId);
      timer.dispose();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', clearKeys);
      window.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      renderer.domElement.removeEventListener('wheel', handleWheel);

      orbitControls.dispose();
      dracoLoader.dispose();
      dragon.dispose();

      mixers.forEach((m) => m.stopAllAction());
      burstPool.dispose();
      pRingTorusGeo.dispose();
      pRingHaloGeo.dispose();
      pRingBeaconGeo.dispose();
      starField.dispose();
      disposeObjectResources(scene);

      disposeStage();
    };
  }, [visibleModels]);

  return (
    <div className="relative w-full h-full overflow-hidden select-none bg-[#02050f]">
      {/* 3D Planet Viewport */}
      <div ref={containerRef} className="absolute inset-0 z-0" />
      <WebGLContextLostOverlay visible={contextLost} />

      {/* Atmospheric Vignette */}
      <div className="absolute inset-0 pointer-events-none bg-radial from-transparent via-[#02050f]/15 to-[#02050f]/65" />

      {/* Top Header Navigation & Camera / Owner Controls */}
      <div className="absolute top-12 md:top-3 left-2.5 right-2.5 sm:left-4 sm:right-4 z-20 flex items-center justify-between gap-2 pointer-events-none">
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

          {/* Camera Mode Switcher: Dragon Flight <-> Orbital */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playClickSound();
              if (cameraMode === 'orbital') {
                setModeBridgeRef.current?.('dragon');
              } else {
                setModeBridgeRef.current?.('orbital');
              }
            }}
            className={`sgx-hud-btn pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border font-mono-telemetry shadow-md transition-transform active:scale-95 ${
              cameraMode === 'orbital'
                ? 'bg-amber-500/20 border-[#FDCC0D]/70 text-[#FDCC0D] hover:bg-amber-500/30'
                : 'bg-[#05080F]/88 border-[#00FFFF]/50 text-[#00FFFF] hover:bg-[#122238]'
            }`}
            title="Alternar entre Vuelo del Dragón y Cámara Orbital [Tecla C]"
          >
            {cameraMode === 'orbital' ? (
              <>
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline">Dragón [C]</span>
                <span className="md:hidden">Dragón</span>
              </>
            ) : (
              <>
                <Globe className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden md:inline">Orbital [C]</span>
                <span className="md:hidden">Orbital</span>
              </>
            )}
          </button>
        </div>

        {/* Owner Admin Preview Controls (No file upload controls) */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          {isOwner ? (
            <div className="flex items-center gap-1.5">
              <span className="hidden md:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-950/85 border border-emerald-500/60 text-emerald-400 font-mono-telemetry text-[10px] font-bold whitespace-nowrap">
                <Unlock className="w-3 h-3 shrink-0" />
                <span>ADMIN</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  storageManager.logoutOwner();
                  setIsOwner(false);
                  showToast('Sesión de propietario cerrada.');
                }}
                className="sgx-hud-btn rounded-lg bg-[#05080F]/88 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white font-mono-telemetry"
                title="Cerrar sesión de administrador"
              >
                Salir
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              className="sgx-hud-btn inline-flex items-center gap-1.5 rounded-lg bg-[#05080F]/88 hover:bg-slate-800 border border-slate-700 text-slate-300 font-mono-telemetry transition-colors hover:text-white"
            >
              <Lock className="w-3 h-3 text-amber-400 shrink-0" />
              <span>Admin</span>
            </button>
          )}
        </div>
      </div>

      {/* Discreet Bottom-Left Controls Tag (Desktop only, hidden while inspecting a model) */}
      {!activePedestalModel && (
        <div
          className="hidden sm:block fixed bottom-3 left-3 z-20 px-2.5 py-1 rounded-lg bg-[#05080f]/88 border border-[#32527B]/50 text-[10px] font-mono-telemetry text-slate-300 shadow-md whitespace-nowrap"
          style={{ pointerEvents: 'none' }}
        >
          W/S: Avanzar/Atrás · A/D: Rotar · Mouse: Subir/Bajar · [C]: Orbital
        </div>
      )}

      {/* Empty Showcase Milestone Notice (< 20 rings & not Admin) */}
      {visibleModels.length === 0 && (
        <div
          className="fixed bottom-28 sm:bottom-3 right-3 z-20 max-w-[230px] p-2.5 rounded-xl bg-[#05080f]/88 border border-[#FDCC0D]/60 text-[10.5px] font-mono-telemetry text-slate-200 shadow-xl space-y-1"
          style={{ pointerEvents: 'none' }}
        >
          <div className="text-[#FDCC0D] font-bold whitespace-nowrap">
            PEDESTALES ({totalRings}/20 ANILLOS)
          </div>
          <p className="text-[10px] text-slate-300 font-sans leading-snug">
            Recoge anillos en el planeta: 20 para el 1er modelo, 40 para 4 y 50 para todos.
          </p>
        </div>
      )}

      {/* Virtual Touch Planetary Flight Controls */}
      {cameraMode === 'dragon' && !isAuthModalOpen && (
        <TouchFlightControls inputRef={virtualInputRef} mode="nexus" />
      )}

      {/* COMPACT INSPECTION OVERLAY: Model Name Only + Compact Exit Button (Center 100% Clear) */}
      {activePedestalModel && (
        <div
          className="fixed bottom-3 left-3 right-3 sm:bottom-4 sm:left-4 sm:right-4 z-30 flex items-center justify-between gap-2"
          style={{ pointerEvents: 'none' }}
        >
          <div
            className="inline-flex items-center gap-2 bg-[#05080F]/88 backdrop-blur-md border border-[#FDCC0D]/65 shadow-[0_0_18px_rgba(0,255,255,0.16)] max-w-[min(62vw,280px)]"
            style={{
              pointerEvents: 'none',
              padding: 'clamp(5px, 0.85vw, 8px) clamp(10px, 1.5vw, 14px)',
              clipPath:
                'polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 10px 100%, 0 calc(100% - 10px))'
            }}
          >
            <span className="w-2 h-2 rounded-full bg-[#00FFFF] shadow-[0_0_8px_#00ffff] shrink-0" />
            <h2
              className="font-heading font-bold text-white tracking-wide whitespace-nowrap truncate"
              style={{ fontSize: 'clamp(11px, 1.4vw, 14px)' }}
            >
              {activePedestalModel.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClickSound();
              setModeBridgeRef.current?.('dragon');
            }}
            className="sgx-hud-btn inline-flex items-center gap-1.5 bg-[#05080F]/90 hover:bg-[#122238] border border-[#00FFFF]/65 text-[#00FFFF] font-mono-telemetry font-semibold shadow-[0_0_16px_rgba(0,255,255,0.18)] transition-transform active:scale-95 shrink-0"
            style={{
              pointerEvents: 'auto',
              clipPath:
                'polygon(0 0, calc(100% - 8px) 0, 100% 8px, 100% 100%, 8px 100%, 0 calc(100% - 8px))'
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>Alejarse</span>
          </button>
        </div>
      )}

      {/* OWNER AUTHENTICATION MODAL */}
      <OwnerAuthModal
        isOpen={isAuthModalOpen}
        subtitle="Modo Admin · Vista completa de hitos"
        onClose={() => setIsAuthModalOpen(false)}
        onAuthenticated={() => {
          setIsOwner(true);
          showToast('¡Modo Propietario Desbloqueado! Mostrando los 6 pilares de SGX.Showcase.');
        }}
      />

      {/* Tactical Locked-Content Notification (App Mode with < 50 rings) */}
      <SGXLockedNoticeHUD
        isAdmin={isOwner}
        totalRings={totalRings}
        requiredFullRings={50}
        onRetryRoute={onGoToFlight}
      />

      {/* TOAST FEEDBACK NOTIFICATION */}
      {toastMsg && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 pointer-events-none px-4 py-2.5 rounded-xl bg-[#0a121e]/95 border border-[#32527B] text-slate-200 text-xs font-mono-telemetry shadow-2xl flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#FDCC0D]" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
};
