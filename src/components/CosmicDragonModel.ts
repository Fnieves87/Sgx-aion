/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Cosmic Galactic Dragon 3D Model Factory (Cloudflare R2 .GLB Only — Zero Procedural Placeholder)
 * Used across Dragon Flight Minigame, Sleeping in Observatory, Deep Space, Yellow Vortex, and Red Boss.
 */

import * as THREE from 'three';
import { ringProgression } from '../services/ring-progression';
import {
  CLOUDFLARE_DRAGON_MODEL,
  CLOUDFLARE_SLEEPER_DRAGON_MODEL
} from '../config/cloudflare-assets';
import {
  createConfiguredGlbLoader,
  deepDisposeObject,
  dragonModelStore
} from '../services/dragon-model-store';

export interface DragonFlightTelemetry {
  speedRatio?: number;
  turnRate?: number;
  isGliding?: boolean;
}

export interface DragonInstance {
  group: THREE.Group;
  crownGroup: THREE.Group;
  isReady: () => boolean;
  setVisible: (visible: boolean) => void;
  setCrownVisible: (visible: boolean) => void;
  updateAnimation: (
    time: number,
    isSleeping?: boolean,
    isBoosting?: boolean,
    delta?: number,
    telemetry?: DragonFlightTelemetry
  ) => void;
  dispose: () => void;
}

interface WingNodeEntry {
  node: THREE.Object3D;
  baseRotX: number;
  baseRotY: number;
  baseRotZ: number;
  side: number;
  isSecondary: boolean;
}

type ClipMode = 'flight' | 'boost' | 'glide' | 'sleep';

// 1.42x larger visual presence across flight, hub, minigame, and boss combat
const TARGET_DRAGON_EXTENT = 10.5;
const WING_NAME_REGEX = /wing|ala|pinion|feather/i;
const LEFT_SIDE_REGEX = /(^|[._\-\s])(l|left|izq|izquierda)($|[._\-\s\d])|left|izq/i;
const RIGHT_SIDE_REGEX = /(^|[._\-\s])(r|right|der|derecha)($|[._\-\s\d])|right|der/i;
const BOOST_CLIP_REGEX = /boost|fast|sprint|dash|turbo|rush|dive/i;
const GLIDE_CLIP_REGEX = /glide|soar|hover|planeo|float/i;
const FLIGHT_CLIP_REGEX = /fly|flight|flap|wing|aleteo|vuelo|swim/i;
const SLEEP_CLIP_REGEX = /sleep|rest|dorm|idle|sit|nap/i;

export function createCosmicDragon(
  forceCrown?: boolean,
  modelUrlOverride?: string
): DragonInstance {
  const dragonGroup = new THREE.Group();
  // Keep container strictly hidden until Cloudflare .GLB finishes downloading & decoding off-scene
  dragonGroup.visible = false;

  const visualPivot = new THREE.Group();
  visualPivot.visible = false;
  dragonGroup.add(visualPivot);

  const isSleeperModel = modelUrlOverride === CLOUDFLARE_SLEEPER_DRAGON_MODEL.url;
  const canonicalCloudflareUrl = isSleeperModel
    ? CLOUDFLARE_SLEEPER_DRAGON_MODEL.url
    : CLOUDFLARE_DRAGON_MODEL.url;

  let desiredGroupVisible = true;
  let desiredCrownVisible = isSleeperModel
    ? false
    : forceCrown !== undefined
    ? forceCrown
    : ringProgression.hasBossCrown();

  // Persistent Royal Cosmic Crown (attached & shown only after Aion Flyer.glb mounts)
  const crownGroup = new THREE.Group();
  crownGroup.position.set(0, 0.56, -0.15);
  crownGroup.visible = false;

  const crownGoldMat = new THREE.MeshStandardMaterial({
    color: 0xfdcc0d,
    metalness: 0.95,
    roughness: 0.14,
    emissive: 0xb45309,
    emissiveIntensity: 0.45
  });
  const crownGemCyanMat = new THREE.MeshBasicMaterial({ color: 0x00ffff });
  const crownGemCrimsonMat = new THREE.MeshBasicMaterial({ color: 0xff2244 });

  const crownBandGeo = new THREE.TorusGeometry(0.34, 0.065, 10, 24);
  crownBandGeo.rotateX(Math.PI / 2);
  const crownBand = new THREE.Mesh(crownBandGeo, crownGoldMat);
  crownGroup.add(crownBand);

  const spikeCount = 5;
  const spikeGeo = new THREE.ConeGeometry(0.085, 0.38, 4);
  const gemGeo = new THREE.OctahedronGeometry(0.065, 0);
  for (let i = 0; i < spikeCount; i++) {
    const angle = (i / spikeCount) * Math.PI * 2;
    const sx = Math.sin(angle) * 0.32;
    const sz = Math.cos(angle) * 0.32;

    const spike = new THREE.Mesh(spikeGeo, crownGoldMat);
    spike.position.set(sx, 0.2, sz);
    spike.scale.y = i === 0 ? 1.35 : 1.0;
    crownGroup.add(spike);

    const gem = new THREE.Mesh(gemGeo, i === 0 ? crownGemCrimsonMat : crownGemCyanMat);
    gem.position.set(sx * 1.06, 0.08, sz * 1.06);
    crownGroup.add(gem);
  }

  // GLB runtime & animation state
  let isModelReady = false;
  let activeLoadToken = 0;
  let customMixer: THREE.AnimationMixer | null = null;
  let customClips: THREE.AnimationClip[] = [];
  let flightAction: THREE.AnimationAction | null = null;
  let boostAction: THREE.AnimationAction | null = null;
  let glideAction: THREE.AnimationAction | null = null;
  let sleepAction: THREE.AnimationAction | null = null;
  let activeAction: THREE.AnimationAction | null = null;
  let activeClipMode: ClipMode = 'flight';
  let hasWingAnimatingClip = false;
  let primaryClipIsSleep = false;
  let wingNodes: WingNodeEntry[] = [];
  let customFlapPhase = 0;
  let smoothedTimeScale = 1.0;
  let smoothedFlapRate = 7.8;
  let smoothedWingAmp = 0.32;
  let smoothedPivotAmp = 0.18;
  let smoothedPivotRoll = 0;
  let smoothedPivotPitch = 0;
  let smoothedPivotY = 0;
  const customCrownBasePos = new THREE.Vector3(0, 2.8, 1.8);
  let activeBlobUrlLoaded: string | null = null;
  let isDisposed = false;
  let lastAnimTime = 0;

  // Scratch helpers used strictly on load (never allocated per frame)
  const scratchCenter = new THREE.Vector3();
  const scratchSize = new THREE.Vector3();
  const scratchNodePos = new THREE.Vector3();
  const scratchBox = new THREE.Box3();

  const { gltfLoader, dracoLoader } = createConfiguredGlbLoader();

  const disposeActiveMixer = () => {
    if (!customMixer) return;
    const root = customMixer.getRoot();
    customMixer.stopAllAction();
    for (let i = 0; i < customClips.length; i++) {
      customMixer.uncacheClip(customClips[i]);
    }
    if (root) {
      customMixer.uncacheRoot(root);
    }
    customMixer = null;
    customClips = [];
    flightAction = null;
    boostAction = null;
    glideAction = null;
    sleepAction = null;
    activeAction = null;
    activeClipMode = 'flight';
    hasWingAnimatingClip = false;
    primaryClipIsSleep = false;
  };

  const clearVisualPivot = () => {
    if (crownGroup.parent) {
      crownGroup.parent.remove(crownGroup);
    }
    crownGroup.visible = false;

    disposeActiveMixer();
    wingNodes = [];
    customFlapPhase = 0;
    smoothedTimeScale = 1.0;
    smoothedFlapRate = 7.8;
    smoothedWingAmp = 0.32;
    smoothedPivotAmp = 0.18;
    smoothedPivotRoll = 0;
    smoothedPivotPitch = 0;
    smoothedPivotY = 0;

    deepDisposeObject(visualPivot);
    while (visualPivot.children.length > 0) {
      visualPivot.remove(visualPivot.children[0]);
    }
    visualPivot.position.set(0, 0, 0);
    visualPivot.rotation.set(0, 0, 0);
    visualPivot.scale.set(1, 1, 1);
  };

  const detectWingRigNodes = (root: THREE.Object3D, modelCenterX: number): WingNodeEntry[] => {
    const detected: WingNodeEntry[] = [];
    const matchedNodes = new Set<THREE.Object3D>();

    root.traverse((obj) => {
      if (obj === root) return;
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) return;
      const name = obj.name || '';
      if (!WING_NAME_REGEX.test(name)) return;

      let isSecondary = false;
      let parent = obj.parent;
      while (parent) {
        if (matchedNodes.has(parent)) {
          isSecondary = true;
          break;
        }
        parent = parent.parent;
      }

      let side = 1;
      if (LEFT_SIDE_REGEX.test(name)) {
        side = -1;
      } else if (RIGHT_SIDE_REGEX.test(name)) {
        side = 1;
      } else {
        obj.getWorldPosition(scratchNodePos);
        side = scratchNodePos.x < modelCenterX ? -1 : 1;
      }

      matchedNodes.add(obj);
      detected.push({
        node: obj,
        baseRotX: obj.rotation.x,
        baseRotY: obj.rotation.y,
        baseRotZ: obj.rotation.z,
        side,
        isSecondary
      });
    });

    return detected;
  };

  const configureLoopAction = (mixer: THREE.AnimationMixer, clip: THREE.AnimationClip) => {
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopRepeat, Infinity);
    return action;
  };

  const loadDragonGlb = (blobUrl: string) => {
    const requestToken = ++activeLoadToken;
    const previousUrl = activeBlobUrlLoaded;

    try {
      gltfLoader.load(
        blobUrl,
        (gltf) => {
          if (isDisposed || requestToken !== activeLoadToken || !gltf?.scene) {
            if (gltf?.scene) deepDisposeObject(gltf.scene);
            return;
          }

          const modelRoot = gltf.scene;
          modelRoot.updateMatrixWorld(true);

          let hasMesh = false;
          modelRoot.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              hasMesh = true;
              const mesh = child as THREE.Mesh;
              mesh.castShadow = true;
              mesh.receiveShadow = true;
              // Prevent skinned extremities (wings/tail) from clipping out on tight turns
              if ((child as THREE.SkinnedMesh).isSkinnedMesh) {
                mesh.frustumCulled = false;
              }

              const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              for (let m = 0; m < mats.length; m++) {
                const mat = mats[m];
                if (!mat) continue;
                if (
                  mat instanceof THREE.MeshStandardMaterial ||
                  mat instanceof THREE.MeshPhysicalMaterial
                ) {
                  mat.envMapIntensity = Math.max(mat.envMapIntensity ?? 1, 1.25);
                  mat.needsUpdate = true;
                }
              }
            }
          });

          scratchBox.setFromObject(modelRoot);
          if (!hasMesh || scratchBox.isEmpty()) {
            deepDisposeObject(modelRoot);
            return;
          }

          // Deep-purge any previous content inside dragonGroup before mounting the new GLB
          clearVisualPivot();

          // Box3 size normalization & exact centering via normWrapper
          scratchBox.getSize(scratchSize);
          scratchBox.getCenter(scratchCenter);
          const maxDim = Math.max(scratchSize.x, scratchSize.y, scratchSize.z, 0.001);
          const normScale = TARGET_DRAGON_EXTENT / maxDim;

          const normWrapper = new THREE.Group();
          normWrapper.scale.setScalar(normScale);
          modelRoot.position.sub(scratchCenter);
          normWrapper.add(modelRoot);

          visualPivot.add(normWrapper);
          normWrapper.updateMatrixWorld(true);

          activeBlobUrlLoaded = blobUrl;

          // Keep Royal Cosmic Crown anchored cleanly atop Aion Flyer.glb (never on Sleeper.glb)
          const normHeight = scratchSize.y * normScale;
          const normDepth = scratchSize.z * normScale;
          customCrownBasePos.set(0, normHeight * 0.5 + 0.44, normDepth * 0.22);
          crownGroup.position.copy(customCrownBasePos);
          crownGroup.scale.setScalar(1.42);
          if (!isSleeperModel) {
            dragonGroup.add(crownGroup);
            crownGroup.visible = desiredCrownVisible;
          } else {
            crownGroup.visible = false;
          }

          // Detect rigged wing bones/nodes for subtle wing-beat reinforcement if clip lacks wing tracks
          wingNodes = detectWingRigNodes(modelRoot, 0);

          // Setup AnimationMixer with multi-clip detection & smooth crossFadeTo transitions
          if (gltf.animations && gltf.animations.length > 0) {
            customMixer = new THREE.AnimationMixer(modelRoot);
            customClips = gltf.animations.slice();

            const explicitFlightClip =
              customClips.find((c) => FLIGHT_CLIP_REGEX.test(c.name || '')) ||
              customClips.find((c) =>
                c.tracks.some((t) => WING_NAME_REGEX.test(t.name || ''))
              );

            hasWingAnimatingClip = Boolean(explicitFlightClip);
            const primaryFlightClip = explicitFlightClip || customClips[0];
            primaryClipIsSleep =
              Boolean(modelUrlOverride && customClips.length > 0) ||
              SLEEP_CLIP_REGEX.test(primaryFlightClip.name || '');

            const foundBoostClip = customClips.find(
              (c) => c !== primaryFlightClip && BOOST_CLIP_REGEX.test(c.name || '')
            );
            const foundGlideClip = customClips.find(
              (c) =>
                c !== primaryFlightClip &&
                c !== foundBoostClip &&
                GLIDE_CLIP_REGEX.test(c.name || '')
            );
            const foundSleepClip = customClips.find(
              (c) =>
                c !== primaryFlightClip &&
                c !== foundBoostClip &&
                c !== foundGlideClip &&
                SLEEP_CLIP_REGEX.test(c.name || '')
            );

            flightAction = configureLoopAction(customMixer, primaryFlightClip);
            flightAction.play();
            activeAction = flightAction;
            activeClipMode = 'flight';

            boostAction = foundBoostClip ? configureLoopAction(customMixer, foundBoostClip) : null;
            glideAction = foundGlideClip ? configureLoopAction(customMixer, foundGlideClip) : null;
            sleepAction = foundSleepClip ? configureLoopAction(customMixer, foundSleepClip) : null;
          } else {
            hasWingAnimatingClip = false;
            primaryClipIsSleep = false;
          }

          // Reveal dragonGroup only after GLB is fully decoded, scaled, and configured
          isModelReady = true;
          visualPivot.visible = true;
          dragonGroup.visible = desiredGroupVisible;

          // Revoke previous Blob URL only after safe transactional swap
          if (previousUrl && previousUrl !== blobUrl) {
            dragonModelStore.revokeStaleUrl(previousUrl);
          }
        },
        undefined,
        () => {
          if (isDisposed || requestToken !== activeLoadToken) return;
          if (blobUrl !== canonicalCloudflareUrl) {
            loadDragonGlb(canonicalCloudflareUrl);
          }
        }
      );
    } catch {
      if (!isDisposed && requestToken === activeLoadToken && blobUrl !== canonicalCloudflareUrl) {
        loadDragonGlb(canonicalCloudflareUrl);
      }
    }
  };

  // Mount Cloudflare .GLB directly with zero procedural dragon placeholder
  const initialCustomUrl =
    modelUrlOverride || dragonModelStore.getCurrentBlobUrl() || canonicalCloudflareUrl;
  loadDragonGlb(initialCustomUrl);

  const unsubStore = dragonModelStore.subscribeModel((nextBlobUrl) => {
    if (isDisposed || modelUrlOverride) return;
    loadDragonGlb(nextBlobUrl || canonicalCloudflareUrl);
  });

  const transitionToMode = (nextMode: ClipMode, nextAction: THREE.AnimationAction, fadeDuration: number) => {
    if (nextMode === activeClipMode) return;
    const prevAction = activeAction;
    activeClipMode = nextMode;
    activeAction = nextAction;
    nextAction.reset().play();
    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction, fadeDuration, true);
    }
  };

  const updateAnimation = (
    time: number,
    isSleeping: boolean = false,
    isBoosting: boolean = false,
    delta?: number,
    telemetry?: DragonFlightTelemetry
  ) => {
    // Strictly bounded frame delta (Grimorio Cap. VIII & IX)
    const dt =
      delta !== undefined
        ? Math.min(Math.max(delta, 0), 0.1)
        : Math.min(Math.max(time - lastAnimTime, 0), 0.1);
    lastAnimTime = time;

    if (!isModelReady) return;

    const speedRatio =
      telemetry?.speedRatio !== undefined ? Math.max(0, telemetry.speedRatio) : isBoosting ? 1 : 0.45;
    const turnRate = telemetry?.turnRate ?? 0;
    const isGliding = Boolean(telemetry?.isGliding);

    if (customMixer && flightAction) {
      let targetMode: ClipMode = 'flight';
      let targetAction: THREE.AnimationAction = flightAction;
      let fadeSeconds = 0.38;

      if (isSleeping && sleepAction) {
        targetMode = 'sleep';
        targetAction = sleepAction;
        fadeSeconds = 0.45;
      } else if (!isSleeping && isBoosting && boostAction) {
        targetMode = 'boost';
        targetAction = boostAction;
        fadeSeconds = 0.28;
      } else if (!isSleeping && isGliding && glideAction) {
        targetMode = 'glide';
        targetAction = glideAction;
        fadeSeconds = 0.42;
      }

      transitionToMode(targetMode, targetAction, fadeSeconds);

      const targetTimeScale = isSleeping
        ? sleepAction || primaryClipIsSleep
          ? 0.92
          : 0.36
        : isBoosting
        ? 1.48
        : isGliding
        ? 0.78
        : 0.92 + Math.min(speedRatio, 1.2) * 0.26;

      smoothedTimeScale = THREE.MathUtils.damp(smoothedTimeScale, targetTimeScale, 5.5, dt);
      customMixer.update(dt * smoothedTimeScale);
    }

    // Smoothly damp flapping rate & amplitudes so transitions feel organic (zero abrupt jumps)
    const targetFlapRate = isSleeping
      ? 1.8
      : isBoosting
      ? 13.8
      : isGliding
      ? 4.8
      : 6.4 + Math.min(speedRatio, 1.0) * 3.0;
    smoothedFlapRate = THREE.MathUtils.damp(smoothedFlapRate, targetFlapRate, 6.0, dt);
    customFlapPhase += dt * smoothedFlapRate;

    const targetWingAmp = isSleeping ? 0.05 : isBoosting ? 0.44 : isGliding ? 0.16 : 0.32;
    smoothedWingAmp = THREE.MathUtils.damp(smoothedWingAmp, targetWingAmp, 6.0, dt);

    const targetPivotAmp = isSleeping ? 0.045 : isBoosting ? 0.24 : isGliding ? 0.12 : 0.18;
    smoothedPivotAmp = THREE.MathUtils.damp(smoothedPivotAmp, targetPivotAmp, 6.0, dt);

    // Wing-beat reinforcement whenever no wing/sleep clip drives the bones
    let targetRoll = 0;
    let targetPitch = 0;
    const isDrivenBySleepClip = isSleeping && (Boolean(sleepAction) || primaryClipIsSleep);

    if (!hasWingAnimatingClip && !isDrivenBySleepClip) {
      if (wingNodes.length > 0) {
        for (let i = 0; i < wingNodes.length; i++) {
          const w = wingNodes[i];
          const phase = w.isSecondary ? customFlapPhase - 0.65 : customFlapPhase;
          const amp = w.isSecondary ? smoothedWingAmp * 0.55 : smoothedWingAmp;
          w.node.rotation.z = w.baseRotZ + Math.sin(phase) * amp * w.side;
        }
        targetRoll = isSleeping ? 0.04 : Math.sin(customFlapPhase * 0.55) * 0.032 - turnRate * 0.04;
      } else if (!isSleeping) {
        targetRoll = Math.sin(customFlapPhase * 0.75) * (isBoosting ? 0.085 : 0.05) - turnRate * 0.04;
        targetPitch = Math.cos(customFlapPhase * 0.75) * 0.028;
      } else {
        targetRoll = 0.04;
      }
    } else {
      targetRoll = isSleeping
        ? isDrivenBySleepClip
          ? 0
          : 0.04
        : Math.sin(customFlapPhase * 0.55) * 0.032 - turnRate * 0.035;
      targetPitch = isSleeping ? 0 : Math.cos(customFlapPhase * 0.5) * 0.015;
    }

    const targetY = isSleeping
      ? Math.sin(customFlapPhase) * smoothedPivotAmp
      : Math.sin(customFlapPhase * 0.72) * smoothedPivotAmp;

    smoothedPivotY = THREE.MathUtils.damp(smoothedPivotY, targetY, 10.0, dt);
    smoothedPivotRoll = THREE.MathUtils.damp(smoothedPivotRoll, targetRoll, 8.5, dt);
    smoothedPivotPitch = THREE.MathUtils.damp(smoothedPivotPitch, targetPitch, 8.5, dt);

    visualPivot.position.y = smoothedPivotY;
    visualPivot.rotation.z = smoothedPivotRoll;
    visualPivot.rotation.x = smoothedPivotPitch;

    if (!isSleeperModel) {
      crownGroup.position.set(
        customCrownBasePos.x,
        customCrownBasePos.y + smoothedPivotY,
        customCrownBasePos.z
      );
    }
  };

  const setVisible = (visible: boolean) => {
    desiredGroupVisible = visible;
    dragonGroup.visible = isModelReady && desiredGroupVisible;
  };

  const setCrownVisible = (visible: boolean) => {
    desiredCrownVisible = isSleeperModel ? false : visible;
    crownGroup.visible = isModelReady && !isSleeperModel && desiredCrownVisible;
  };

  const dispose = () => {
    isDisposed = true;
    activeLoadToken++;
    unsubStore();
    disposeActiveMixer();
    wingNodes = [];
    deepDisposeObject(dragonGroup);
    if (crownGroup.parent !== dragonGroup) {
      deepDisposeObject(crownGroup);
    }
    dracoLoader.dispose();
  };

  return {
    group: dragonGroup,
    crownGroup,
    isReady: () => isModelReady,
    setVisible,
    setCrownVisible,
    updateAnimation,
    dispose
  };
}
